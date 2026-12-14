// The branches of a Scots pine, grown year by year (TreeParams.whorled).
//
// The rules are those of docs/tree-architecture.md. The stem makes one shoot a year and a whorl of 4-8 branches at
// its top, at random compass angles. A branch repeats the stem: a shoot a year, side shoots clustered at its end. Each
// year every living tip is asked how much sky it sees through the needles above it (shadow propagation, as in
// Palubicki et al. 2009). A tip with little sky grows less and then dies, and wood that carries no living tip is shed.
// What is left is a pine's crown: bare limbs, needles only in the outer shell, sky between the clumps.
// A branch leaves the stem at 45 degrees and is bent down by its own load as it ages, while its living end keeps
// turning back up to its set angle: the foot of an old limb lies near level and its end rises.
// Girth follows from what is carried: a branch's radius to the power `pipe` is the sum of its shoots' radii to it.

import type { TreeRng, V3 } from './generator';

export interface WhorledParams {
    /** The tree's age in years: how many times it grows. 0 = off. */
    years: number;
    /** Fewest and most branches in the stem's whorl of a year. */
    whorlMin: number;
    whorlMax: number;
    /** Least height between two whorls, for a 16 m tree, metres: the slow years of an old tree share one. */
    whorlGapM: number;
    /** Degrees from the stem a branch leaves at, the degrees it has sunk to at the foot when old, and the degrees from
     *  straight up that its living end turns to. */
    leaveDeg: number;
    openDeg: number;
    setDeg: number;
    /** A limb's chance of dying in a year of something other than shade. */
    lossPerYear: number;
    /** The part of the open sky a tip needs to live. */
    lightNeed: number;
    /** How much a shoot wavers off its way each year. */
    crooked: number;
    /** A one-year shoot's radius in metres, the pipe exponent, and the thickest limb as a part of the stem there. */
    tipRadiusM: number;
    pipe: number;
    thickest: number;
    /** Dead limbs still on the stem at the foot of the crown, and broken stubs of older ones under them. */
    deadLimbs: number;
    deadStubs: number;
    /** The crown's outline, from 0 = widest a third up and drawn in above it, to 1 = a rounded box: as wide near its top
     *  as near its foot. */
    boxy: number;
    /** How much farther the crown reaches to one side than to the other, as a part of its radius; the side shifts with
     *  the height. The lowest limbs stop at uneven heights with it. */
    lopsided: number;
    /** A limb's shoot of a year as a part of the stem's own. Over 1 the crown is blunt at the top. */
    limbPace: number;
    /** How much the tree's growth in height has slowed at its age: 3 = an old tree that hardly grows, 1 = a young one. */
    slowing: number;
    /** The shortest shoot that is worth a point of its own, for a 16 m tree, metres: as long as the bare part of a needle
     *  picture's branch end. Slower years are saved up until they make one. A young tree's is longer for its height: its
     *  shoots are as long as an old one's. */
    shootM: number;
    /** Open air round a shoot's end, for a 16 m tree, metres: a side shoot grows only where no other living end is nearer
     *  than this, so the needles stand in tufts with sky between. 0 = side shoots wherever there is light. */
    airM: number;
}

export const DEFAULT_WHORLED: WhorledParams = {
    years: 0, whorlMin: 4, whorlMax: 7, whorlGapM: 0.5, leaveDeg: 45, openDeg: 82, setDeg: 58, lossPerYear: 0.015, lightNeed: 0.25, crooked: 0.16,
    tipRadiusM: 0.005, pipe: 2.1, thickest: 0.33, deadLimbs: 3, deadStubs: 3, boxy: 0, lopsided: 0, limbPace: 0.8, slowing: 3, shootM: 0.34, airM: 0,
};

/** One branch from its foot to its tip. `on` = the branch it leaves (an index in the same list) and the point there;
 *  a limb has none and leaves the stem at `stemZ`. */
export interface WhorledBranch { pts: V3[]; radii: number[]; on?: { branch: number; point: number }; stemZ?: number; dead?: boolean; stub?: boolean }
/** A living branch's end; `sky` = the part of the open sky it had in its last years. */
export interface Tuft { branch: number; p: V3; d: V3; tip: boolean; sky: number }
export interface WhorledCrown { branches: WhorledBranch[]; tufts: Tuft[] }

export interface WhorledStem { heightM: number; crownBaseM: number; crownRadiusM: number; at: (z: number) => V3; radius: (z: number) => number }

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = length(a); return n > 1e-9 ? mul(a, 1 / n) : a; };
const rad = (deg: number): number => deg * Math.PI / 180;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
/** v turned by `angle` round the unit vector k. */
const turn = (v: V3, k: V3, angle: number): V3 => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
};

/** A shoot of one or more years: a node of the growing tree. */
interface Node {
    up: Node | null; kids: Node[]; limb: Limb;
    /** Side shoots that died before it: a dead limb still shows what is left of them. */
    shed: Node[];
    /** Its segment before any bending, and how far it and everything before it has sunk (radians). */
    way: V3; sunk: number; p: V3;
    born: number; order: number; alive: boolean;
    /** Growth saved up towards the next shoot, and years in deep shade. */
    saved: number; dim: number; sky: number;
    r: number; gone: boolean;
}
interface Limb { z: number; born: number; axis: V3; reach: number; opens: number; root: Node | null; died: number }

/** Shadow under the needles: each living tip darkens a widening pyramid of cells below it. */
class Shadow {
    private cells = new Map<number, number>();
    constructor(private cell: number) {}
    private key(x: number, y: number, z: number): number { return ((z + 200) * 1024 + (y + 512)) * 1024 + (x + 512); }
    clear(): void { this.cells.clear(); }
    private each(p: V3, sign: number): void {
        const c = this.cell, x = Math.floor(p[0] / c), y = Math.floor(p[1] / c), z = Math.floor(p[2] / c);
        for (let q = 0; q <= SHADE_DEPTH; q++) {
            const s = sign * SHADE * SHADE_FALL ** -q;
            for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) {
                const k = this.key(x + i, y + j, z - q);
                this.cells.set(k, (this.cells.get(k) ?? 0) + s);
            }
        }
    }
    cast(p: V3): void { this.each(p, 1); }
    /** The part of the open sky at p for a tip that itself casts (its own shadow left out). */
    sky(p: V3): number {
        const c = this.cell, s = (this.cells.get(this.key(Math.floor(p[0] / c), Math.floor(p[1] / c), Math.floor(p[2] / c))) ?? 0) - SHADE;
        return clamp01(1 - s);
    }
}
const SHADE = 0.16, SHADE_FALL = 2.2, SHADE_DEPTH = 5;

export function growWhorled(W: WhorledParams, stem: WhorledStem, rng: TreeRng): WhorledCrown {
    const H = stem.heightM, scale = H / 16, shoot = W.shootM * scale, Y = Math.round(W.years);
    const heightAt = (y: number): number => H * ((1 - Math.exp(-W.slowing * y / Y)) / (1 - Math.exp(-W.slowing))) ** 1.15;
    const shadow = new Shadow(0.5 * scale * W.shootM / DEFAULT_WHORLED.shootM);
    const limbs: Limb[] = [];
    // The crown is wider on some sides than on others, and no two limbs reach equally far.
    const lobe = [2, 3].map(n => ({ n, ph: rng.uniform(0, 2 * Math.PI), a: rng.uniform(0.05, 0.11) }));
    // a lopsided crown's fuller side low down, and how far round it has gone at the top
    const lean = W.lopsided > 0 ? { az: rng.uniform(0, 2 * Math.PI), turn: rng.uniform(1.2, 2.8) * (rng.next() < 0.5 ? -1 : 1) } : null;
    /** How far out the crown of a tree h high reaches at height z, for the compass angle az. */
    const reachAt = (z: number, h: number, az: number, y: number): number => {
        const base = stem.crownBaseM * h / H, u = (z - base) / Math.max(0.1, h + 0.35 * scale - base);
        if (u >= 1) return 0;
        const tall = u < 0.35 ? 0.86 + 0.4 * Math.max(-1, u) : (1 - ((u - 0.35) / 0.65) ** 2.4) ** 0.62;
        // a box with round corners: the lower ones smaller than the upper
        const box = u < 0.12 ? 0.8 + 0.2 * (1 - (1 - Math.max(0, u) / 0.12) ** 2) : u < 0.5 ? 1 : (1 - ((u - 0.5) / 0.5) ** 3.2) ** 0.5;
        const side = lean ? 1 + W.lopsided * Math.cos(az - lean.az - lean.turn * u) : 1;
        return stem.crownRadiusM * (0.45 * h / H + 0.55 * y / Y) * (tall + (box - tall) * W.boxy) * side * (1 + lobe.reduce((s, l) => s + l.a * Math.cos(l.n * az + l.ph), 0));
    };
    const tips: Node[] = [];
    const sprout = (up: Node | null, limb: Limb, way: V3, sunk: number, p: V3, born: number, order: number): Node => {
        const n: Node = { up, kids: [], shed: [], limb, way, sunk, p, born, order, alive: true, saved: rng.uniform(0, 0.6) * shoot, dim: 0, sky: 1, r: 0, gone: false };
        if (up) up.kids.push(n); else limb.root = n;
        tips.push(n);
        return n;
    };
    /** Towards the set angle from straight up, at the same compass angle, with a little of the year's own. */
    const bend = (d: V3, pull: number, waver: number): V3 => {
        const flat = Math.hypot(d[0], d[1]), s = Math.sin(rad(W.setDeg)), c = Math.cos(rad(W.setDeg));
        const want: V3 = flat > 1e-3 ? [d[0] / flat * s, d[1] / flat * s, c] : d;
        return unit(add(add(mul(d, 1 - pull), mul(want, pull)), rng.normal3(waver)));
    };
    const kill = (n: Node, y: number): void => { n.alive = false; if (n === n.limb.root) n.limb.died = y; };

    let whorlZ = -Infinity;
    for (let y = 1; y <= Y; y++) {
        const h = heightAt(y), lead = h - heightAt(y - 1);
        // the stem's whorl of this year, under its new leader; slow years share one
        if (h - whorlZ >= W.whorlGapM * scale && h < H - 0.25 * scale) {
            whorlZ = h;
            const vigour = clamp01(lead / (0.4 * scale)), count = Math.round(W.whorlMin + (W.whorlMax - W.whorlMin) * vigour * rng.uniform(0.6, 1));
            const az0 = rng.uniform(0, 2 * Math.PI);
            for (let k = 0; k < count; k++) {
                const az = az0 + (k + rng.uniform(-0.38, 0.38)) * 2 * Math.PI / count, th = rad(W.leaveDeg + rng.normal(5));
                const way: V3 = [Math.sin(th) * Math.cos(az), Math.sin(th) * Math.sin(az), Math.cos(th)];
                // level, at a right angle to the limb: what it sinks round
                const limb: Limb = { z: h, born: y, axis: [-Math.sin(az), Math.cos(az), 0], reach: rng.uniform(0.72, 1.12), opens: rad(W.openDeg + rng.normal(6) - W.leaveDeg), root: null, died: 0 };
                // its first shoot goes from the stem's middle out through the bark
                const l = Math.max(0.6 * lead, shoot, 0.9 * stem.radius(h) / Math.sin(th) + shoot);
                limbs.push(limb);
                sprout(null, limb, mul(way, l), 0, add(stem.at(h), mul(way, l)), y, 1);
            }
        }
        // light
        shadow.clear();
        for (const n of tips) shadow.cast(n.p);
        const grownNow = tips.splice(0), air = W.airM * scale;
        /** No other living end near p: neither those grown this year nor those still to grow. Shoots of one bud ring
         *  (kids of `own`) spread from each other as they grow. */
        const open = (p: V3, own: Node): boolean => !tips.some(t => t.up !== own && length(sub(t.p, p)) < air) && !grownNow.some(t => t !== own && t.alive && !t.kids.length && length(sub(t.p, p)) < air);
        for (const n of grownNow) {
            const sky = shadow.sky(n.p);
            n.sky = 0.5 * n.sky + 0.5 * sky;
            n.dim = n.sky < W.lightNeed ? n.dim + 1 : 0;
            // shade, or a bud lost to frost, insects and squirrels: a side shoot then leads on, at a bend
            if ((n.dim >= 4 && n.up) || n.dim >= 7 || (n.up && y - n.born > 1 && rng.next() < 0.008)) { kill(n, y); continue; }
            const out = Math.hypot(n.p[0] - stem.at(n.limb.z)[0], n.p[1] - stem.at(n.limb.z)[1]), az = Math.atan2(n.p[1], n.p[0]);
            const room = clamp01((1.04 - out / Math.max(1e-3, reachAt(n.p[2], h, az, y) * n.limb.reach)) / 0.3);
            // a limb's year follows the stem's own in youth; later it goes on slowly on its own
            const year = Math.max(W.limbPace * lead, 0.1 * scale) * 0.8 ** (n.order - 1);
            n.saved += year * room * Math.min(1, 0.25 + n.sky) * rng.uniform(0.7, 1.3);
            if (n.saved < shoot) { tips.push(n); continue; }
            const l = n.saved, d = unit(turn(n.way, n.limb.axis, n.sunk));
            n.saved = 0;
            // a shoot goes out from the stem: the light is there. Near the stem more strictly than at the crown's edge
            const c0 = stem.at(n.p[2]), away: V3 = [n.p[0] - c0[0], n.p[1] - c0[1], 0], far = length(away), outward = unit(away);
            const least = 0.55 - 0.5 * clamp01(far / (2.2 * scale));
            const grow = (way: V3, len: number, order: number): void => {
                const short = least - dot(way, outward), dir = short > 0 ? unit(add(way, mul(outward, 1.2 * short))) : way;
                if (air > 0 && order > n.order && !open(add(n.p, mul(dir, len)), n)) return;
                sprout(n, n.limb, turn(mul(dir, len), n.limb.axis, -n.sunk), n.sunk, add(n.p, mul(dir, len)), y, order);
            };
            grow(bend(d, 0.14, W.crooked * 0.5), l, n.order);
            // side shoots at the shoot's end: mostly to the sides of it, one now and then on top, none under it
            if (n.order < 5) {
                let side = cross(d, [0, 0, 1]);
                side = length(side) < 0.1 ? unit(cross(d, [1, 0, 0])) : unit(side);
                const top = cross(side, d), count = (rng.next() < 0.35 + 0.65 * n.sky ? 2 : 1) + (rng.next() < 0.3 * n.sky ? 1 : 0);
                const first = rng.next() < 0.5 ? 0 : Math.PI;
                for (let k = 0; k < count; k++) {
                    const round = k < 2 ? first + k * Math.PI + (Math.cos(first + k * Math.PI) > 0 ? 1 : -1) * rng.normal(0.35) + 0 : Math.PI / 2 + rng.normal(0.5);
                    const th = rad(rng.uniform(38, 58));
                    const off = add(mul(side, Math.cos(round)), mul(top, Math.sin(round)));
                    grow(bend(unit(add(mul(d, Math.cos(th)), mul(off, Math.sin(th)))), 0.12, W.crooked * 0.5), l * rng.uniform(0.6, 0.9), n.order + 1);
                }
            }
        }
        // limbs lost whole, and those the crown has risen past
        const base = stem.crownBaseM * h / H;
        for (const L of limbs) {
            if (L.died || !L.root) continue;
            if (L.z < base - 0.02 || rng.next() < W.lossPerYear * (y - L.born > 4 ? 1 : 0.3)) L.died = y;
        }
        for (let i = tips.length - 1; i >= 0; i--) if (tips[i]!.limb.died) tips.splice(i, 1);
        // shed what carries no living tip, sink what is left, and set every point again from the stem out
        const living = new Set<Node>();
        for (const t of tips) for (let n: Node | null = t; n && !living.has(n); n = n.up) living.add(n);
        for (const L of limbs) {
            if (!L.root || L.died) continue;
            if (!living.has(L.root)) { L.died = y; continue; }
            const age = y - L.born, foot = stem.at(L.z);
            // the angle goes from the one it left at to the old one as 1 - e^(-age / 22), most of it near the foot
            const settle = L.opens * (Math.exp(-(age - 1) / 22) - Math.exp(-age / 22));
            const walk = (n: Node, from: V3, carried: number, s: number): void => {
                const len = length(n.way), here = carried + settle * (s === 0 ? 0.75 : 0.25 * (Math.exp(-s / SINK_M) - Math.exp(-(s + len) / SINK_M)));
                n.sunk += here;
                n.p = add(from, turn(n.way, L.axis, n.sunk));
                for (const k of n.kids) if (!living.has(k)) n.shed.push(k);
                n.kids = n.kids.filter(k => living.has(k));
                for (const k of n.kids) walk(k, n.p, here, s + len);
            };
            walk(L.root, foot, 0, 0);
        }
    }
    return collect(W, stem, rng, limbs, scale);
}
/** Metres along a limb over which its sinking falls by 1/e. */
const SINK_M = 1.6;

/** The least radius of a branch, as a part of the length beyond it. */
const SLENDER = 0.0055;

/** The grown nodes as branches from foot to tip, thick wood first, with girths. */
function collect(W: WhorledParams, stem: WhorledStem, rng: TreeRng, limbs: Limb[], scale: number): WhorledCrown {
    const tipR = W.tipRadiusM, branches: WhorledBranch[] = [], tufts: Tuft[] = [];
    const beyond = new Map<Node, number>();   // metres of wood from a node to its farthest tip
    const girth = (n: Node): number => {
        let s = 0, far = 0;
        for (const k of n.kids) { s += girth(k) ** W.pipe; far = Math.max(far, beyond.get(k)! + length(k.way)); }
        beyond.set(n, far);
        // the wood's own share: what its shed shoots left in it
        // and a long branch that has lost most of its shoots is still as thick as its length asks
        n.r = n.kids.length ? Math.max((s + (0.55 * tipR) ** W.pipe) ** (1 / W.pipe), SLENDER * far) : tipR;
        return n.r;
    };
    const lead = (n: Node): Node | undefined => n.kids.reduce<Node | undefined>((best, k) => !best || k.r > best.r ? k : best, undefined);
    /** The limb's girths, and how many shoots it has. */
    const measure = (L: Limb, root: Node): number => {
        // nothing forks off inside the stem or its collar
        const near = 1.8 * stem.radius(L.z) + 0.35 * scale * clamp01((stem.heightM - L.z) / (0.3 * stem.heightM)), axisAt = stem.at(L.z);
        for (let n: Node | undefined = (girth(root), root); n && Math.hypot(n.p[0] - axisAt[0], n.p[1] - axisAt[1]) < near; ) {
            const on: Node | undefined = lead(n);
            n.kids = on ? [on] : [];
            n = on;
        }
        girth(root);
        let shoots = 0;
        const count = (n: Node): void => { if (!n.kids.length) shoots++; n.kids.forEach(count); };
        count(root);
        return shoots;
    };
    /** Draws the limb: its branches from foot to tip. A dead one has no needles and its ends are broken off. */
    const draw = (L: Limb, root: Node, dead: boolean): void => {
        // no limb thicker than its part of the stem: the whole limb brought down, its shoots' girth kept
        const most = W.thickest * stem.radius(L.z), k = root.r > most ? Math.log(most / tipR) / Math.log(root.r / tipR) : 1;
        const r = (n: Node): number => tipR * (n.r / tipR) ** k;
        // a point between its neighbours along the thickest way: a limb bends, it has no corners
        for (let pass = 0; pass < 5; pass++) {
            const ease = (n: Node, from: V3): void => {
                const next = lead(n), was = n.p;
                if (next) n.p = add(mul(n.p, 0.5), mul(add(from, next.p), 0.25));
                for (const c of n.kids) ease(c, was);
            };
            ease(root, stem.at(L.z));
        }
        const queue: { first: Node; from: V3; fromR: number; on?: { branch: number; point: number } }[] = [{ first: root, from: stem.at(L.z), fromR: r(root) }];
        while (queue.length) {
            const { first, from, on } = queue.shift()!;
            const chain: Node[] = [];
            for (let n: Node | undefined = first; n; n = lead(n)) chain.push(n);
            const index = branches.length, foot = r(first), pts: V3[] = [from], radii: number[] = [foot];
            const b: WhorledBranch = { pts, radii, ...(on ? { on } : { stemZ: L.z }), ...(dead ? { dead } : {}) };
            branches.push(b);
            let since = from;
            // a limb's first span holds its collar: the stem's radius along it and some girths more
            const out0 = unit(sub(first.p, from)), rise = out0[2], stemR = stem.radius(L.z);
            const footSpan = on ? 0 : 1.2 * ((stemR + rise * foot) / Math.max(0.5, Math.sqrt(1 - rise * rise)) + 2.1 * foot);
            chain.forEach((n, i) => {
                const forks = n.kids.length > 1, last = i === chain.length - 1;
                // a point where something leaves it, at its end, and else where the last one is some girths away
                if (!forks && !last && length(sub(n.p, since)) < Math.max(0.22 * scale, 3.5 * r(n), pts.length === 1 ? footSpan : 0)) return;
                since = n.p;
                pts.push(n.p); radii.push(!last ? r(chain[i + 1]!) : dead ? 0.8 * r(n) : 0.4 * tipR);
                const next = lead(n);
                for (const c of n.kids) if (c !== next) queue.push({ first: c, from: n.p, fromR: r(n), on: { branch: index, point: pts.length - 1 } });
            });
            const end = chain[chain.length - 1]!, d = sub(end.p, chain.length > 1 ? chain[chain.length - 2]!.p : from);
            if (dead) { pts.push(add(end.p, mul(unit(d), 0.5 * r(end)))); radii.push(0.0015); }   // the broken end, closed
            else tufts.push({ branch: index, p: end.p, d, tip: true, sky: end.sky });
        }
    };
    for (const L of limbs) {
        // a long limb with hardly a living shoot left is as good as dead
        if (L.root && !L.died && measure(L, L.root) >= (W.airM > 0 ? 0.5 : 1.4) * beyond.get(L.root)! / scale) draw(L, L.root, false);
    }
    // Under the living crown the limbs that died last are still there, as they had grown, without their fine shoots and
    // broken off at the ends
    const died = limbs.filter(L => L.died && L.root && L.z < stem.crownBaseM * 1.25 && L.z > stem.crownBaseM * 0.55).sort((a, b) => b.died - a.died || b.z - a.z);
    const limbsLeft: Limb[] = [];
    for (const L of died) {
        if (limbsLeft.length >= W.deadLimbs) break;
        const root = L.root!;
        measure(L, root);
        const reach = beyond.get(root)! + length(root.way);
        if (reach < 1.3 * scale || rng.next() < 0.35) continue;
        const lop = (n: Node, left: number): void => {
            const on = lead(n);
            n.kids = n.kids.filter(k => left > length(k.way) && (k === on || (k.order < 4 && rng.next() < 0.75)));
            for (const k of n.kids) lop(k, k === on ? left - length(k.way) : (beyond.get(k)! + length(k.way)) * rng.uniform(0.3, 0.8));
        };
        lop(root, reach * rng.uniform(0.6, 0.9));
        // the snags of its side shoots that died before it, outside the part near the stem
        const c0 = stem.at(L.z), clear = 2 * stem.radius(L.z) + 0.3 * scale;
        const snag = (n: Node): void => {
            const on = lead(n), own = n.kids.slice();
            if (on && Math.hypot(n.p[0] - c0[0], n.p[1] - c0[1]) > clear) for (const k of n.shed.slice(-3)) {
                if (rng.next() < 0.35) continue;
                girth(k);
                const set = (m: Node, from: V3, most: number): void => {
                    m.p = add(from, turn(m.way, L.axis, n.sunk)); m.r = Math.min(m.r, most);
                    for (const c of m.kids) set(c, m.p, m.r);
                };
                set(k, n.p, 0.6 * on.r);
                lop(k, (beyond.get(k)! + length(k.way)) * rng.uniform(0.2, 0.7));
                // broken off inside its first shoot, when that is all there is
                if (!k.kids.length) k.p = add(n.p, mul(sub(k.p, n.p), rng.uniform(0.25, 1)));
                n.kids.push(k);
            }
            own.forEach(snag);
        };
        snag(root);
        draw(L, root, true);
        limbsLeft.push(L);
    }
    // and of older ones there is a stub
    const dead = died.filter(L => !limbsLeft.includes(L));
    for (let i = 0; i < W.deadStubs && dead.length; i++) {
        const L = dead.splice(Math.floor(rng.next() * dead.length), 1)[0]!;
        const R = stem.radius(L.z), foot = stem.at(L.z), girth = R * rng.uniform(0.06, 0.1), len = (0.04 + 0.2 * rng.next() ** 2) * scale + girth;
        let d = unit(turn(L.root!.way, L.axis, 0.75 * L.opens));
        const bark = add(foot, mul(d, R / Math.max(0.5, Math.hypot(d[0], d[1])))), mid = add(bark, mul(d, 0.5 * len));
        d = unit(add(d, rng.normal3(0.1)));
        const end = add(mid, mul(d, 0.5 * len));
        // the broken end: nearly as thick as the rest, closed a little further out
        branches.push({ pts: [foot, bark, mid, end, add(end, mul(d, 0.35 * girth))], radii: [1.15 * girth, 1.15 * girth, girth, 0.85 * girth, 0.0015], stemZ: L.z, dead: true, stub: true });
    }
    return { branches, tufts };
}
