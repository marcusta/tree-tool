// Twig sprays assembled from single leaves by a species' rules, and drawn straight down into an atlas.
// Every leaf is a small bent sheet with a known place and pose, so the atlas gets what a photograph cannot give:
// a normal from each leaf's real pose, a depth, a thickness that adds up where leaves overlap, and occlusion computed
// from the geometry. No sunlight is baked in.
//
// Spray space: x to the right, y along the shoot (the sprite's up), z toward the viewer; metres.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Provenance, provenanceJson } from './check';
import { linearToSrgb, type Picture, type Plane, plane, resizePlane, srgbToLinear, writePng } from './image';
import type { LeafSet } from './leaf';
import { occlusion } from './maps';
import { bleed } from './mask';
import { strip } from './render';
import { mulberry32 } from './synth';

export interface SpraySpec {
    id: string;
    /** How often the generator picks this sprite against the others. */
    weight: number;
    /** Shoots on the spray: 1 is a single shoot, more are side shoots off a main one. */
    shoots: number;
    /** Length of the main shoot in metres. */
    length: number;
}

export interface SprayRules {
    name: string;
    /** One leaf at a node, or a pair. */
    arrangement: 'alternate' | 'opposite';
    /** Degrees a leaf stands round the twig from the one before: 180 for two rows, 144 for an oak's spiral. */
    spiral: number;
    /** How far the leaves are turned back into the spray's plane, 0 (all round the twig) to 1 (flat). */
    flatten: number;
    /** Metres between nodes at the shoot's foot; at its tip the spacing is this times `tipCrowding`. */
    spacing: number;
    tipCrowding: number;
    /** Leaves in the tuft at the shoot's tip. */
    tipLeaves: number;
    /** Degrees between a leaf and its twig, and how much that varies. */
    angle: number;
    angleSpread: number;
    /** Degrees a leaf points below the spray's plane (its hang), and how much that varies. */
    hang: number;
    hangSpread: number;
    /** Degrees a leaf may be turned about its own midrib. */
    roll: number;
    /** Degrees the blade bends down from stalk to tip. */
    droop: number;
    /** A leaf's size varies by this share; leaves at the shoot's tip are `tipSize` of those at its foot. */
    sizeSpread: number;
    tipSize: number;
    /** The share of leaves seen from their under side. */
    underShare: number;
    /** Degrees a side shoot leaves the main shoot at. */
    fork: number;
    twig: { colour: [number, number, number]; radius: number; wander: number };
    sprays: SpraySpec[];
}

const sprays4: SpraySpec[] = [
    { id: 'shoot', weight: 2, shoots: 1, length: 0.16 },
    { id: 'branchlet', weight: 3, shoots: 4, length: 0.3 },
    { id: 'bough', weight: 4, shoots: 9, length: 0.55 },
    { id: 'branchlet-b', weight: 3, shoots: 5, length: 0.34 },
];

export const RULES: Record<string, SprayRules> = {
    // English oak: leaves in a 2/5 spiral, crowded toward the shoot's tip, short stalks, blades held fairly flat.
    oak: {
        name: 'oak', arrangement: 'alternate', spiral: 144, flatten: 0.55, spacing: 0.028, tipCrowding: 0.3, tipLeaves: 4,
        angle: 52, angleSpread: 14, hang: 12, hangSpread: 12, roll: 18, droop: 14, sizeSpread: 0.18, tipSize: 0.85, underShare: 0.06, fork: 48,
        twig: { colour: [96, 84, 62], radius: 0.0022, wander: 0.16 }, sprays: sprays4,
    },
    // Beech, lime, elm: two rows in one plane, evenly spaced, the spray flat.
    beech: {
        name: 'beech', arrangement: 'alternate', spiral: 180, flatten: 0.9, spacing: 0.03, tipCrowding: 0.75, tipLeaves: 1,
        angle: 58, angleSpread: 8, hang: 8, hangSpread: 8, roll: 10, droop: 10, sizeSpread: 0.12, tipSize: 0.8, underShare: 0.04, fork: 42,
        twig: { colour: [88, 76, 60], radius: 0.0016, wander: 0.22 }, sprays: sprays4,
    },
    // Maple, ash: pairs, each pair turned from the last, long stalks, leaves hanging.
    maple: {
        name: 'maple', arrangement: 'opposite', spiral: 90, flatten: 0.6, spacing: 0.05, tipCrowding: 0.6, tipLeaves: 2,
        angle: 60, angleSpread: 10, hang: 22, hangSpread: 12, roll: 14, droop: 18, sizeSpread: 0.2, tipSize: 0.7, underShare: 0.05, fork: 50,
        twig: { colour: [104, 86, 66], radius: 0.002, wander: 0.12 }, sprays: sprays4,
    },
    // Ash: the "leaves" are leaflets and a shoot is one compound leaf: pairs of leaflets in one plane along a green
    // middle stalk, one leaflet at its end. A branchlet is several such leaves off a twig.
    ash: {
        name: 'ash', arrangement: 'opposite', spiral: 180, flatten: 1, spacing: 0.045, tipCrowding: 0.9, tipLeaves: 1,
        angle: 58, angleSpread: 6, hang: 6, hangSpread: 6, roll: 8, droop: 8, sizeSpread: 0.1, tipSize: 0.9, underShare: 0.03, fork: 55,
        twig: { colour: [98, 112, 62], radius: 0.0013, wander: 0.08 },
        sprays: [
            { id: 'leaf', weight: 2, shoots: 1, length: 0.26 },
            { id: 'branchlet', weight: 3, shoots: 3, length: 0.36 },
            { id: 'bough', weight: 4, shoots: 7, length: 0.62 },
            { id: 'branchlet-b', weight: 3, shoots: 4, length: 0.42 },
        ],
    },
};

export type Vec = [number, number, number];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec): Vec => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
};
/** `v` turned about the unit axis `k` by `angle` radians. */
export const turn = (v: Vec, k: Vec, angle: number): Vec => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
};
export const rad = (deg: number): number => (deg * Math.PI) / 180;

export interface Vertex {
    p: Vec;
    /** Leaf: the square's u, v. Twig: across (-1..1) and unused. */
    u: number;
    v: number;
    /** The surface frame here: tangent (the picture's right), bitangent (its up), normal (the upper side). */
    t: Vec;
    b: Vec;
    n: Vec;
}

export interface Triangle {
    a: Vertex;
    b: Vertex;
    c: Vertex;
    /** Index of the leaf set, or -1 for twig wood. */
    leaf: number;
    /** Leaf: metres the leaf's square covers here (for the choice of mip). Twig: its radius. */
    size: number;
    /** Leaf: its colour times this (an older needle is darker). */
    tint?: number;
    /** Leaf: its colour times this, red, green and blue in linear light (a yellowing or a dry needle). */
    cast?: Vec;
    /** Twig: its colour (sRGB, 0..255) in place of the rules' (a bud, green new wood). */
    colour?: [number, number, number];
}

export interface PlacedLeaf {
    leaf: number;
    at: Vec;
    /** Unit vectors: along the midrib, the upper side's normal. */
    along: Vec;
    normal: Vec;
    scale: number;
    under: boolean;
}

export interface SprayGeometry {
    triangles: Triangle[];
    leaves: PlacedLeaf[];
}

/** The extent of a leaf picture's alpha, as shares of its square (u0, v0, u1, v1; v up). */
export function alphaBox(set: LeafSet): [number, number, number, number] {
    const a = set.albedo.ch[3]!;
    const S = set.size;
    let x0 = S;
    let y0 = S;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            if (a.d[y * S + x]! < 0.5) continue;
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
        }
    }
    return [Math.max(0, x0 - 2) / S, Math.max(0, S - 1 - y1 - 2) / S, Math.min(S, x1 + 3) / S, Math.min(S, S - y0 + 2) / S];
}

/** Builds one spray: the shoots' wood and every leaf, by the rules. Same rules and seed, same spray. */
export function buildSpray(sets: LeafSet[], rules: SprayRules, spec: SpraySpec, seed: number): SprayGeometry {
    const rand = mulberry32(seed);
    const jitter = (spread: number): number => (rand() * 2 - 1) * spread;
    const boxes = sets.map(alphaBox);
    const triangles: Triangle[] = [];
    const leaves: PlacedLeaf[] = [];
    const Z: Vec = [0, 0, 1];

    const addLeaf = (at: Vec, along: Vec, normal: Vec, scale: number, under: boolean): void => {
        const li = Math.floor(rand() * sets.length);
        const set = sets[li]!;
        const box = boxes[li]!;
        const m = unit(along);
        let n = unit(add(normal, mul(m, -dot(normal, m))));
        if (under) n = mul(n, -1);
        const X = cross(m, n); // the picture's right: X x m = n
        const size = set.metres * scale;
        const L = set.lengthMetres * scale;
        const kappa = rad(rules.droop * (0.6 + rand() * 0.8)) / L;
        const cols = 2;
        const rows = 6;
        const grid: Vertex[][] = [];
        for (let r = 0; r <= rows; r++) {
            const v = box[1] + ((box[3] - box[1]) * r) / rows;
            const ly = (v - set.base[1]) * size;
            // the blade bends away from its upper side along its length
            const yy = Math.abs(kappa) > 1e-6 ? Math.sin(kappa * ly) / kappa : ly;
            const zz = Math.abs(kappa) > 1e-6 ? -(1 - Math.cos(kappa * ly)) / kappa : 0;
            const bDir = unit(add(mul(m, Math.cos(kappa * ly)), mul(n, -Math.sin(kappa * ly))));
            const nDir = unit(add(mul(m, Math.sin(kappa * ly)), mul(n, Math.cos(kappa * ly))));
            const row: Vertex[] = [];
            for (let c = 0; c <= cols; c++) {
                const u = box[0] + ((box[2] - box[0]) * c) / cols;
                const lx = (u - set.base[0]) * size;
                row.push({ p: add(add(add(at, mul(X, lx)), mul(m, yy)), mul(n, zz)), u, v, t: X, b: bDir, n: nDir });
            }
            grid.push(row);
        }
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const a = grid[r]![c]!;
                const b = grid[r]![c + 1]!;
                const d = grid[r + 1]![c]!;
                const e = grid[r + 1]![c + 1]!;
                triangles.push({ a, b, c: e, leaf: li, size }, { a, b: e, c: d, leaf: li, size });
            }
        }
        leaves.push({ leaf: li, at, along: m, normal: n, scale, under });
    };

    const addShoot = (origin: Vec, dir: Vec, length: number, radius: number): void => {
        // the shoot's line: it wanders a little in the plane and rises, then sags, out of it
        const segs = 10;
        const pts: Vec[] = [origin];
        let d = unit(dir);
        for (let i = 1; i <= segs; i++) {
            const side = unit(cross(Z, d));
            d = unit(add(add(d, mul(side, jitter(rules.twig.wander) * 0.35)), mul(Z, (0.5 - i / segs) * 0.05)));
            pts.push(add(pts[i - 1]!, mul(d, length / segs)));
        }
        const at = (s: number): { p: Vec; d: Vec } => {
            const f = Math.min(segs - 1e-6, Math.max(0, (s / length) * segs));
            const i = Math.floor(f);
            const a = pts[i]!;
            const b = pts[i + 1]!;
            return { p: add(a, mul(add(b, mul(a, -1)), f - i)), d: unit(add(b, mul(a, -1))) };
        };
        // wood: a ribbon facing the viewer, shaded as a round twig
        for (let i = 0; i < segs; i++) {
            const a = pts[i]!;
            const b = pts[i + 1]!;
            const dirSeg = unit(add(b, mul(a, -1)));
            const side = unit(cross(dirSeg, Z));
            const ra = radius * (1 - 0.7 * (i / segs));
            const rb = radius * (1 - 0.7 * ((i + 1) / segs));
            const vert = (p: Vec, across: number, r: number): Vertex => ({ p: add(p, mul(side, across * r)), u: across, v: 0, t: side, b: dirSeg, n: Z });
            const v0 = vert(a, -1, ra);
            const v1 = vert(a, 1, ra);
            const v2 = vert(b, -1, rb);
            const v3 = vert(b, 1, rb);
            triangles.push({ a: v0, b: v1, c: v3, leaf: -1, size: (ra + rb) / 2 }, { a: v0, b: v3, c: v2, leaf: -1, size: (ra + rb) / 2 });
        }
        const place = (s: number, azimuth: number, toTwig: number, tipShare: number): void => {
            const { p, d: axis } = at(s);
            const inPlane = unit(cross(Z, axis)); // across the shoot, in the spray's plane
            const out = unit(cross(axis, inPlane)); // out of the plane
            // round the twig at the azimuth, then turned back toward the plane
            const radial = unit(add(mul(inPlane, Math.cos(azimuth)), mul(out, Math.sin(azimuth) * (1 - rules.flatten))));
            let m = unit(add(mul(axis, Math.cos(toTwig)), mul(radial, Math.sin(toTwig))));
            // hang: the leaf points below the plane
            const hang = rad(Math.max(0, rules.hang + jitter(rules.hangSpread)));
            const acrossLeaf = unit(cross(m, Z));
            m = turn(m, acrossLeaf, hang);
            let n = unit(add(Z, mul(m, -dot(Z, m))));
            n = turn(n, m, rad(jitter(rules.roll)));
            const scale = (1 - (1 - rules.tipSize) * tipShare) * (1 + jitter(rules.sizeSpread));
            addLeaf(add(p, mul(radial, radius * 0.6)), m, n, scale, rand() < rules.underShare);
        };
        let s = length * 0.2;
        let azimuth = rand() * Math.PI * 2;
        while (s < length * 0.97) {
            const share = s / length;
            const toTwig = rad(rules.angle + jitter(rules.angleSpread));
            if (rules.arrangement === 'opposite') {
                place(s, azimuth, toTwig, share);
                place(s, azimuth + Math.PI, toTwig, share);
            } else place(s, azimuth + rad(jitter(10)), toTwig, share);
            azimuth += rad(rules.spiral);
            s += rules.spacing * (1 - (1 - rules.tipCrowding) * share) * (1 + jitter(0.15));
        }
        for (let i = 0; i < rules.tipLeaves; i++) {
            const az = azimuth + (i / Math.max(1, rules.tipLeaves)) * Math.PI * 2;
            place(length, az, rad(rules.angle * (rules.tipLeaves > 1 ? 0.6 : 0.1) + jitter(rules.angleSpread)), 1);
        }
    };

    const up: Vec = [0, 1, 0];
    if (spec.shoots <= 1) addShoot([0, 0, 0], up, spec.length, rules.twig.radius);
    else {
        // a main shoot with side shoots left and right, shorter toward its tip
        const main = spec.length;
        const mainRadius = rules.twig.radius * (1 + 0.25 * spec.shoots);
        const sides = spec.shoots - 1;
        const segs = 10;
        const pts: Vec[] = [[0, 0, 0]];
        let d: Vec = up;
        for (let i = 1; i <= segs; i++) {
            d = unit(add(d, [jitter(rules.twig.wander) * 0.25, 0, 0]));
            pts.push(add(pts[i - 1]!, mul(d, main / segs)));
        }
        const at = (share: number): { p: Vec; d: Vec } => {
            const f = Math.min(segs - 1e-6, Math.max(0, share * segs));
            const i = Math.floor(f);
            const a = pts[i]!;
            const b = pts[i + 1]!;
            return { p: add(a, mul(add(b, mul(a, -1)), f - i)), d: unit(add(b, mul(a, -1))) };
        };
        // the main shoot's bare lower part as wood, its upper part as a leafy shoot
        const bareTo = 0.55;
        for (let i = 0; i < Math.round(segs * bareTo); i++) {
            const a = pts[i]!;
            const b = pts[i + 1]!;
            const dirSeg = unit(add(b, mul(a, -1)));
            const side = unit(cross(dirSeg, Z));
            const r = mainRadius * (1 - 0.4 * (i / segs));
            const vert = (p: Vec, across: number): Vertex => ({ p: add(p, mul(side, across * r)), u: across, v: 0, t: side, b: dirSeg, n: Z });
            const v0 = vert(a, -1);
            const v1 = vert(a, 1);
            const v2 = vert(b, -1);
            const v3 = vert(b, 1);
            triangles.push({ a: v0, b: v1, c: v3, leaf: -1, size: r }, { a: v0, b: v3, c: v2, leaf: -1, size: r });
        }
        const top = at(bareTo);
        addShoot(top.p, top.d, main * (1 - bareTo), rules.twig.radius);
        let sideSign = rand() < 0.5 ? -1 : 1;
        for (let i = 0; i < sides; i++) {
            const share = 0.12 + (0.62 * (i + 0.5)) / sides + jitter(0.03);
            const { p, d: axis } = at(share);
            const across = unit(cross(axis, Z));
            const fork = rad(rules.fork + jitter(10));
            const dir = unit(add(add(mul(axis, Math.cos(fork)), mul(across, sideSign * Math.sin(fork))), mul(Z, jitter(0.12))));
            addShoot(p, dir, main * (0.62 - 0.3 * share) * (1 + jitter(0.15)), rules.twig.radius);
            sideSign = -sideSign;
        }
    }
    return { triangles, leaves };
}

interface LeafMip {
    size: number;
    /** linear colour, alpha, normal as vectors, thickness; then the under side's colour and normal. */
    rgb: Plane[];
    alpha: Plane;
    nrm: Plane[];
    thick: Plane;
    rgbBack: Plane[];
    alphaBack: Plane;
    nrmBack: Plane[];
}

function leafMips(set: LeafSet): LeafMip[] {
    const lin = (p: Plane): Plane => ({ w: p.w, h: p.h, d: p.d.map(srgbToLinear) });
    const vec = (p: Plane): Plane => ({ w: p.w, h: p.h, d: p.d.map((v) => v * 2 - 1) });
    const out: LeafMip[] = [];
    for (let size = set.size; size >= 32; size >>= 1) {
        const r = (p: Plane): Plane => (size === p.w ? p : resizePlane(p, size, size));
        out.push({
            size,
            rgb: set.albedo.ch.slice(0, 3).map((c) => r(lin(c))),
            alpha: r(set.albedo.ch[3]!),
            nrm: set.normal.ch.map((c) => r(vec(c))),
            thick: r(set.thickness),
            rgbBack: set.albedoBack.ch.slice(0, 3).map((c) => r(lin(c))),
            alphaBack: r(set.albedoBack.ch[3]!),
            nrmBack: set.normalBack.ch.map((c) => r(vec(c))),
        });
    }
    return out;
}

/** Bilinear sample of a square plane at shares u, v of it (v up). */
function tex(p: Plane, u: number, v: number): number {
    const x = Math.min(p.w - 1, Math.max(0, u * p.w - 0.5));
    const y = Math.min(p.h - 1, Math.max(0, (1 - v) * p.h - 0.5));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(p.w - 1, x0 + 1);
    const y1 = Math.min(p.h - 1, y0 + 1);
    const tx = x - x0;
    const ty = y - y0;
    return (p.d[y0 * p.w + x0]! * (1 - tx) + p.d[y0 * p.w + x1]! * tx) * (1 - ty) + (p.d[y1 * p.w + x0]! * (1 - tx) + p.d[y1 * p.w + x1]! * tx) * ty;
}

export interface Sprite {
    id: string;
    weight: number;
    w: number;
    h: number;
    /** Metres the sprite's rectangle covers, across and up. */
    metres: [number, number];
    leaves: number;
    /** sRGB colour with alpha, colour drawn out under the edge. */
    albedo: Picture;
    normal: Picture;
    /** 0..1 over `depthMetres` (black nearest the card's back, white nearest the viewer). */
    depth: Plane;
    depthMetres: [number, number];
    thickness: Plane;
    ao: Plane;
    roughness: Plane;
    /** The share of the rectangle the leaves cover. */
    cover: number;
}

/** Where a spray goes in its sprite when it is not fitted to it: the foot as shares of the rectangle from its bottom left, and the metres its height stands for. */
export interface SpriteFit {
    foot: [number, number];
    metresHigh: number;
}

/**
 * Draws a spray straight down into a sprite `w` x `h` px. Without `fit`: its foot at the bottom centre, as large as
 * the rectangle takes. With `fit`: at that scale and place, whatever falls outside cut off.
 */
export function drawSpray(geo: SprayGeometry, sets: LeafSet[], rules: { twig: { colour: [number, number, number] } }, spec: { id: string; weight: number }, w: number, h: number, fit?: SpriteFit): Sprite {
    const ss = 2;
    const W = w * ss;
    const H = h * ss;
    // fit: the foot at the bottom centre, everything inside with a margin
    let reachX = 1e-6;
    let top = 1e-6;
    let zMin = Infinity;
    let zMax = -Infinity;
    for (const t of geo.triangles) {
        for (const v of [t.a, t.b, t.c]) {
            reachX = Math.max(reachX, Math.abs(v.p[0]));
            top = Math.max(top, v.p[1]);
            zMin = Math.min(zMin, v.p[2]);
            zMax = Math.max(zMax, v.p[2]);
        }
    }
    const margin = 0.03;
    const mpp = fit ? fit.metresHigh / H : Math.max((2 * reachX) / (W * (1 - 2 * margin)), top / (H * (1 - 2 * margin))); // metres per sub-pixel
    const footY = fit ? H * (1 - fit.foot[1]) : H * (1 - margin * 0.25);
    const footX = fit ? W * fit.foot[0] : W / 2;
    const mips = sets.map(leafMips);
    const n = W * H;
    const depth = new Float32Array(n).fill(-Infinity);
    const col = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const nrm = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const thickTop = new Float32Array(n);
    const thickSum = new Float32Array(n);
    const rough = new Float32Array(n);
    const twigLin = rules.twig.colour.map((c) => srgbToLinear(c / 255)) as Vec;
    for (const t of geo.triangles) {
        const ax = t.a.p[0] / mpp + footX;
        const ay = footY - t.a.p[1] / mpp;
        const bx = t.b.p[0] / mpp + footX;
        const by = footY - t.b.p[1] / mpp;
        const cx = t.c.p[0] / mpp + footX;
        const cy = footY - t.c.p[1] / mpp;
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
        const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
        let mip: LeafMip | undefined;
        if (t.leaf >= 0) {
            const chain = mips[t.leaf]!;
            const pxAcross = t.size / mpp; // sub-pixels the leaf's square covers
            mip = chain[Math.min(chain.length - 1, Math.max(0, Math.round(Math.log2(chain[0]!.size / Math.max(1, pxAcross)))))]!;
        }
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const px = x + 0.5;
                const py = y + 0.5;
                const wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
                const wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
                const wc = 1 - wa - wb;
                if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
                const mixv = (f: (v: Vertex) => number): number => f(t.a) * wa + f(t.b) * wb + f(t.c) * wc;
                let z = mixv((v) => v.p[2]);
                const u = mixv((v) => v.u);
                const o = y * W + x;
                const T: Vec = [mixv((v) => v.t[0]), mixv((v) => v.t[1]), mixv((v) => v.t[2])];
                const B: Vec = [mixv((v) => v.b[0]), mixv((v) => v.b[1]), mixv((v) => v.b[2])];
                const N: Vec = [mixv((v) => v.n[0]), mixv((v) => v.n[1]), mixv((v) => v.n[2])];
                if (!mip) {
                    // twig: round across
                    const across = Math.max(-1, Math.min(1, u));
                    const rise = Math.sqrt(1 - across * across);
                    z += t.size * rise;
                    thickSum[o]! += 1;
                    if (z <= depth[o]!) continue;
                    depth[o] = z;
                    const nn = unit(add(mul(T, across), mul(N, rise)));
                    const wood = t.colour ? (t.colour.map((c) => srgbToLinear(c / 255)) as Vec) : twigLin;
                    for (let c = 0; c < 3; c++) {
                        col[c]![o] = wood[c]! * (0.85 + 0.3 * rise);
                        nrm[c]![o] = nn[c]!;
                    }
                    thickTop[o] = 1;
                    rough[o] = 0.8;
                    continue;
                }
                const v = mixv((vv) => vv.v);
                const under = N[2] < 0;
                const uu = under ? 1 - u : u;
                const alpha = tex(under ? mip.alphaBack : mip.alpha, uu, v);
                if (alpha < 0.5) continue;
                // thickness is the same leaf from both sides: the map is the upper side's, unmirrored
                const th = tex(mip.thick, u, v);
                thickSum[o]! += th;
                if (z <= depth[o]!) continue;
                depth[o] = z;
                const rgb = under ? mip.rgbBack : mip.rgb;
                const nm = under ? mip.nrmBack : mip.nrm;
                const tx = tex(nm[0]!, uu, v);
                const ty = tex(nm[1]!, uu, v);
                const tz = tex(nm[2]!, uu, v);
                const sgn = under ? -1 : 1;
                const world = unit([
                    sgn * T[0] * tx + B[0] * ty + sgn * N[0] * tz,
                    sgn * T[1] * tx + B[1] * ty + sgn * N[1] * tz,
                    sgn * T[2] * tx + B[2] * ty + sgn * N[2] * tz,
                ]);
                for (let c = 0; c < 3; c++) {
                    col[c]![o] = tex(rgb[c]!, uu, v) * (t.tint ?? 1) * (t.cast?.[c] ?? 1);
                    nrm[c]![o] = world[c]!;
                }
                thickTop[o] = th;
                rough[o] = under ? sets[t.leaf]!.roughness.back : sets[t.leaf]!.roughness.front;
            }
        }
    }
    // down to the sprite's size
    const alpha = plane(w, h);
    const outCol = [plane(w, h), plane(w, h), plane(w, h)];
    const outNrm = [plane(w, h), plane(w, h), plane(w, h)];
    const outDepth = plane(w, h);
    const outThick = plane(w, h);
    const outRough = plane(w, h);
    let covered = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let hit = 0;
            const c3 = [0, 0, 0];
            const n3 = [0, 0, 0];
            let zs = 0;
            let ts = 0;
            let rs = 0;
            for (let j = 0; j < ss; j++) {
                for (let i = 0; i < ss; i++) {
                    const o = (y * ss + j) * W + x * ss + i;
                    if (depth[o] === -Infinity) continue;
                    hit++;
                    for (let c = 0; c < 3; c++) {
                        c3[c]! += col[c]![o]!;
                        n3[c]! += nrm[c]![o]!;
                    }
                    zs += depth[o]!;
                    ts += Math.min(1, thickSum[o]!);
                    rs += rough[o]!;
                }
            }
            const o = y * w + x;
            alpha.d[o] = hit / (ss * ss);
            if (!hit) continue;
            covered += hit / (ss * ss);
            for (let c = 0; c < 3; c++) {
                outCol[c]!.d[o] = c3[c]! / hit;
                outNrm[c]!.d[o] = n3[c]! / hit;
            }
            outDepth.d[o] = zs / hit;
            outThick.d[o] = ts / hit;
            outRough.d[o] = rs / hit;
        }
    }
    // occlusion from the geometry: the drawn depth as a height field, in px
    const px = mpp * ss;
    const heightPx = plane(w, h);
    for (let i = 0; i < heightPx.d.length; i++) heightPx.d[i] = (alpha.d[i]! > 0 ? outDepth.d[i]! : zMin - 1) / px;
    const reach = Math.max(4, Math.min(64, Math.round(0.035 / px)));
    const ao = occlusion(heightPx, reach, 10, false);
    // everything drawn out under the edge
    const solid = plane(w, h);
    for (let i = 0; i < solid.d.length; i++) solid.d[i] = alpha.d[i]! >= 0.99 ? 1 : 0;
    const bled = bleed([...outCol, ...outNrm, outDepth, outThick, outRough, ao], solid);
    const span = zMax - zMin || 1;
    const nx = bled[3]!;
    const ny = bled[4]!;
    const nz = bled[5]!;
    for (let i = 0; i < nx.d.length; i++) {
        const z = Math.max(0.05, nz.d[i]!);
        const l = Math.hypot(nx.d[i]!, ny.d[i]!, z) || 1;
        nx.d[i] = (nx.d[i]! / l) * 0.5 + 0.5;
        ny.d[i] = (ny.d[i]! / l) * 0.5 + 0.5;
        nz.d[i] = (z / l) * 0.5 + 0.5;
    }
    const toSrgb = (p: Plane): Plane => ({ w, h, d: p.d.map((v) => linearToSrgb(Math.min(1, Math.max(0, v)))) });
    return {
        id: spec.id,
        weight: spec.weight,
        w,
        h,
        metres: [w * px, h * px],
        leaves: geo.leaves.length,
        albedo: { w, h, ch: [toSrgb(bled[0]!), toSrgb(bled[1]!), toSrgb(bled[2]!), alpha] },
        normal: { w, h, ch: [nx, ny, nz] },
        depth: { w, h, d: bled[6]!.d.map((v) => Math.min(1, Math.max(0, (v - zMin) / span))) },
        depthMetres: [zMin, zMax],
        thickness: bled[7]!,
        ao: bled[9]!,
        roughness: bled[8]!,
        cover: covered / (w * h),
    };
}

export interface SprayAtlas {
    size: number;
    albedo: Picture;
    normal: Picture;
    depth: Plane;
    thickness: Plane;
    ao: Plane;
    roughness: Plane;
    sprites: {
        id: string;
        /** u0, v0, u1, v1 in the atlas, origin bottom left: the generator's sprite rectangle. */
        rect: [number, number, number, number];
        base: [number, number];
        weight: number;
        /** Where the alpha lies across the rectangle, in equal bands from v0 to v1: the generator's card outline. */
        profile: [number, number][];
        metres: [number, number];
        depthMetres: [number, number];
        leaves: number;
        cover: number;
        /** A sprite of dead foliage: not held to the species' leaf colour. */
        dry?: boolean;
    }[];
    /** The rules the atlas was built by (spray rules, or a tuft's). */
    rules: { name: string };
    report: string[];
    parts: Sprite[];
}

/** The four sprays of a rule set in one square atlas, laid out as the generator's leaf atlases are (2 x 2). */
export function sprayAtlas(sets: LeafSet[], rules: SprayRules, opt: { size?: number; seed?: number } = {}): SprayAtlas {
    const size = opt.size ?? 2048;
    const cell = size / 2;
    const full = (): Plane => plane(size, size);
    const albedo = [full(), full(), full(), full()];
    const normal = [plane(size, size, 0.5), plane(size, size, 0.5), plane(size, size, 1)];
    const depth = full();
    const thickness = full();
    const ao = plane(size, size, 1);
    const roughness = plane(size, size, 0.6);
    const sprites: SprayAtlas['sprites'] = [];
    const parts: Sprite[] = [];
    const report: string[] = [];
    rules.sprays.slice(0, 4).forEach((spec, i) => {
        const geo = buildSpray(sets, rules, spec, (opt.seed ?? 1) * 1000 + i);
        const sp = drawSpray(geo, sets, rules, spec, cell, cell);
        parts.push(sp);
        const ox = (i % 2) * cell;
        const oy = Math.floor(i / 2) * cell; // rows from the top of the picture
        const put = (dst: Plane, src: Plane): void => {
            for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) dst.d[(oy + y) * size + ox + x] = src.d[y * cell + x]!;
        };
        sp.albedo.ch.forEach((c, k) => put(albedo[k]!, c));
        sp.normal.ch.forEach((c, k) => put(normal[k]!, c));
        put(depth, sp.depth);
        put(thickness, sp.thickness);
        put(ao, sp.ao);
        put(roughness, sp.roughness);
        const u0 = ox / size;
        const v0 = 1 - (oy + cell) / size;
        const bands = 16;
        const a = sp.albedo.ch[3]!;
        const profile: [number, number][] = [];
        for (let b = 0; b < bands; b++) {
            let lo = cell;
            let hi = -1;
            const yTop = cell - Math.round(((b + 1) * cell) / bands);
            const yBot = cell - Math.round((b * cell) / bands);
            for (let y = yTop; y < yBot; y++) {
                for (let x = 0; x < cell; x++) {
                    if (a.d[y * cell + x]! < 0.1) continue;
                    lo = Math.min(lo, x);
                    hi = Math.max(hi, x);
                }
            }
            if (hi < 0) {
                lo = cell / 2 - 1;
                hi = cell / 2;
            }
            profile.push([Number((u0 + lo / size).toFixed(4)), Number((u0 + (hi + 1) / size).toFixed(4))]);
        }
        sprites.push({
            id: sp.id,
            rect: [u0, v0, u0 + cell / size, v0 + cell / size],
            base: [u0 + cell / size / 2, Number((v0 + 0.002).toFixed(4))],
            weight: sp.weight,
            profile,
            metres: [Number(sp.metres[0].toFixed(4)), Number(sp.metres[1].toFixed(4))],
            depthMetres: [Number(sp.depthMetres[0].toFixed(4)), Number(sp.depthMetres[1].toFixed(4))],
            leaves: sp.leaves,
            cover: Number(sp.cover.toFixed(3)),
        });
        const leafPx = (sets[0]!.lengthMetres / sp.metres[1]) * cell;
        report.push(`${sp.id}: ${sp.leaves} leaves on ${spec.shoots} shoot${spec.shoots > 1 ? 's' : ''}, ${(sp.metres[0] * 100).toFixed(0)} x ${(sp.metres[1] * 100).toFixed(0)} cm in ${cell} px (a leaf about ${leafPx.toFixed(0)} px long), leaves cover ${(sp.cover * 100).toFixed(0)} % of the rectangle`);
    });
    return {
        size,
        albedo: { w: size, h: size, ch: albedo },
        normal: { w: size, h: size, ch: normal },
        depth,
        thickness,
        ao,
        roughness,
        sprites,
        rules,
        report,
        parts,
    };
}

/**
 * A look at a sprite under a light, for judging without an engine: the card lit from the front left, and the same
 * card with the light behind it (what comes through is the colour times how thin the leaves are there).
 */
export function previewSprite(sp: Sprite): Picture {
    const { w, h } = sp;
    const lit = (back: boolean): Picture => {
        const ch = [plane(w, h), plane(w, h), plane(w, h)];
        const L = unitVec(back ? [-0.35, 0.3, -0.89] : [-0.5, 0.45, 0.74]);
        const sky = [0.42, 0.5, 0.62];
        for (let i = 0; i < w * h; i++) {
            const a = sp.albedo.ch[3]!.d[i]!;
            const n: Vec = [sp.normal.ch[0]!.d[i]! * 2 - 1, sp.normal.ch[1]!.d[i]! * 2 - 1, sp.normal.ch[2]!.d[i]! * 2 - 1];
            const nl = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
            const through = (1 - sp.thickness.d[i]!) * Math.max(0, -nl) * 1.6;
            for (let c = 0; c < 3; c++) {
                const alb = srgbToLinear(sp.albedo.ch[c]!.d[i]!);
                const warm = c === 0 ? 1.05 : c === 1 ? 1.1 : 0.55; // light through a leaf comes out yellow-green
                const v = alb * (2.6 * Math.max(0, nl) + 0.55 * sp.ao.d[i]! + through * 2.6 * warm);
                ch[c]!.d[i] = linearToSrgb(Math.min(1, v * 1.1)) * a + sky[c]! * (1 - a);
            }
        }
        return { w, h, ch };
    };
    return strip([lit(false), lit(true)], 4);
}

const unitVec = (v: Vec): Vec => unit(v);

export function writeSprayAtlas(dir: string, atlas: SprayAtlas, info: { name: string; provenance: Provenance; pictures: Record<string, string> }): void {
    mkdirSync(dir, { recursive: true });
    const grey = (p: Plane): Picture => ({ w: p.w, h: p.h, ch: [p] });
    writePng(join(dir, 'albedo.png'), atlas.albedo);
    writePng(join(dir, 'normal.png'), atlas.normal);
    writePng(join(dir, 'depth.png'), grey(atlas.depth));
    writePng(join(dir, 'thickness.png'), grey(atlas.thickness));
    writePng(join(dir, 'ao.png'), grey(atlas.ao));
    writePng(join(dir, 'roughness.png'), grey(atlas.roughness));
    writePng(join(dir, 'preview.png'), strip(atlas.parts.map(previewSprite), 6, true));
    const json = {
        kind: 'leaf-atlas',
        name: info.name,
        ...provenanceJson(info.provenance, info.pictures),
        px: atlas.size,
        maps: {
            albedo: { file: 'albedo.png', colourSpace: 'sRGB', alpha: 'cut-out; colour is drawn out under the edge' },
            normal: { file: 'normal.png', convention: 'Unity tangent space of the card: red right, green up, blue out', colourSpace: 'linear' },
            depth: { file: 'depth.png', colourSpace: 'linear', note: 'per sprite: black and white are its depthMetres, white nearest the viewer' },
            thickness: { file: 'thickness.png', colourSpace: 'linear', note: '1 stops light; overlapping leaves add up. Transmission is 1 minus this' },
            ao: { file: 'ao.png', colourSpace: 'linear', note: 'from the spray geometry; no sunlight in any map' },
            roughness: { file: 'roughness.png', colourSpace: 'linear', note: 'modelled per leaf side, not measured' },
        },
        // rect, base, weight and profile are what packages/trees' TreeSprite takes
        sprites: atlas.sprites,
        rules: atlas.rules,
        report: atlas.report,
    };
    writeFileSync(join(dir, 'atlas.json'), JSON.stringify(json, null, 1) + '\n');
}
