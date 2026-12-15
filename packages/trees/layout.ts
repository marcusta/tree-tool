// A tree's big wood as data (TreeParams.layout): the main limbs and their forks placed by hand, by an agent or a person
// working from a photograph, and the rest grown by rule.
//
// A layout gives each main limb its height on the stem, its compass direction, its angle at the foot, in the middle and
// at the tip, its length and its diameter. A fork is given the same way on its parent. Everything finer grows inside
// each limb by the rules of whorled.ts: side shoots in pairs along the needled part, their own side shoots, a tuft of
// needles at each living end, the shedding of shoots that get too little light, girth by the pipe model from the tips
// inward, scaled so that each given limb and fork has the diameter it was given. The result has the shape of a grown whorled crown, so the generator makes the stem rings,
// collars, bark and needles from it as it does for a grown pine.
//
// Every limb and fork has an id that stays when it is moved or changed, and its own random stream (from its id and the
// tree's seed). An edit to one limb moves no other limb's wood. It changes another limb's side shoots only through
// light: shade falls downwards, so a limb's shoots depend on the limbs above it and on none below. All numbers are ones a person can read off a photograph
// and change by hand, so an editor can drag a limb, turn it or lengthen it by writing the same fields.
//
// What the layout asks for is checked, not corrected: `notes` lists limbs thicker than the stem, forks thicker than the
// limb they leave, limbs that cross, limbs whose needles see no sky, and more limb wood than the stem carries.

import { TreeRng } from './rng';
import type { V3 } from './generator';
import { Shadow, type Tuft, type WhorledBranch, type WhorledCrown, type WhorledParams, type WhorledStem } from './whorled';

/** The version of the layout file format (LayoutFile.format). */
export const LAYOUT_FORMAT = 1;

/** What a limb and a fork have in common. Angles are degrees from straight up: 0 = up, 90 = level, over 90 = below. */
export interface LayoutAxis {
    /** A name that stays the same when the limb is moved or changed, unique in the layout. */
    id: string;
    /** Its angle at the foot, in the middle and at the tip. midDeg unset: half way between; tipDeg unset: leaveDeg. */
    leaveDeg: number;
    midDeg?: number;
    tipDeg?: number;
    /** Metres along it from the stem's bark (a fork: from its parent) to its tip. */
    lengthM: number;
    /** Diameter just outside its collar, centimetres. */
    baseCm: number;
    /** Dead: no needles, a few short stubs, its end broken off. */
    dead?: boolean;
    /** Where its needled side shoots begin, as a part of its length from the foot. Unset: 0.4 on a limb, 0 on a fork. */
    leafFrom?: number;
    /** How far its longest side shoots reach, metres. Unset: from its length. */
    spreadM?: number;
    forks?: LayoutFork[];
}

/** A main limb: it leaves the stem. */
export interface LayoutLimb extends LayoutAxis {
    /** Height of its foot on the stem, metres above the ground. */
    atM: number;
    /** Compass direction it leaves in, degrees: 0 = +x, 90 = +y (the generator's axes, z up). */
    azimuthDeg: number;
}

/** A fork: it leaves a limb or another fork. */
export interface LayoutFork extends LayoutAxis {
    /** Where it leaves its parent, as a part of the parent's length from its foot. */
    at: number;
    /** Compass direction it leaves in, degrees from its parent's own compass direction there: + = to the parent's left
     *  seen from the stem, - = to its right. */
    azimuthDeg: number;
}

/** TreeParams.layout. No limbs: the tree is not laid out. */
export interface TreeLayout {
    /** Compass direction the stem leans towards (TreeParams.leanDeg), degrees as LayoutLimb.azimuthDeg. */
    leanAzimuthDeg: number;
    limbs: LayoutLimb[];
}

export const DEFAULT_LAYOUT: TreeLayout = { leanAzimuthDeg: 0, limbs: [] };

/** The stem as a layout file gives it. */
export interface LayoutStem {
    heightM: number;
    /** Diameter at breast height (1.3 m), centimetres. */
    dbhCm: number;
    leanDeg?: number;
    leanAzimuthDeg?: number;
}

/** A layout as a file (packages/trees/layouts/<name>.json): the species and preset whose bark, needles and foot it
 *  wears, the stem, and the limbs. */
export interface LayoutFile {
    format: number;
    name: string;
    species: string;
    preset: string;
    /** What the tree is and what it was laid out from. */
    about?: string;
    /** Link to the photograph it was laid out from. */
    source?: string;
    stem: LayoutStem;
    limbs: LayoutLimb[];
}

/** A finding of the check. `fault`: the tree cannot be like this; otherwise worth a look. */
export interface LayoutNote { id: string; fault: boolean; text: string }

export interface LayoutCrown extends WhorledCrown {
    notes: LayoutNote[];
    /** For each branch, the id of its axis: a given limb's or fork's own id, or for a grown shoot the id of the axis it
     *  grows on followed by `/`. An editor finds the limb a picked branch belongs to by the id's first part. */
    ids: string[];
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = length(a); return n > 1e-9 ? mul(a, 1 / n) : a; };
const rad = (deg: number): number => deg * Math.PI / 180;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
/** The way at `up` radians from straight up and compass angle `az`. */
const way = (up: number, az: number): V3 => [Math.sin(up) * Math.cos(az), Math.sin(up) * Math.sin(az), Math.cos(up)];

/** FNV-1a: an id's own number, the same in every run. */
function hashId(id: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
    return h >>> 0;
}

/** One piece of wood from its foot to its tip: a given limb or fork, or a shoot grown on one. Point i ends span i. */
interface Axis {
    id: string;
    /** The limb or fork it was given as; unset for a grown shoot. */
    given?: LayoutAxis;
    pts: V3[];
    /** Its way at each point. */
    dirs: V3[];
    /** The point it leaves: on the stem's axis, or its parent's point `at`. */
    foot: V3;
    parent?: Axis;
    at: number;
    stemZ?: number;
    dead: boolean;
    kids: Axis[];
    /** Radius of span i, and metres of wood from point i to its farthest tip. */
    r: number[];
    far: number[];
    sky: number;
}

/** The least radius of a branch, as a part of the length beyond it (as whorled.ts). */
const SLENDER = 0.0055;

/** The angle from straight up along a given axis, u = 0 at its foot to 1 at its tip: a curve through the three. */
function angleAt(g: LayoutAxis, u: number): number {
    const a = g.leaveDeg, c = g.tipDeg ?? a, b = g.midDeg ?? (a + c) / 2;
    return rad(a * (1 - u) * (1 - 2 * u) + b * 4 * u * (1 - u) + c * u * (2 * u - 1));
}

export function growLayout(layout: TreeLayout, W: WhorledParams, stem: WhorledStem, seed: number): LayoutCrown {
    const H = stem.heightM, scale = H / 16, tipR = W.tipRadiusM, notes: LayoutNote[] = [];
    const step = Math.max(0.12, 0.25 * scale);
    const axes: Axis[] = [];
    const newAxis = (a: Omit<Axis, 'kids' | 'r' | 'far' | 'sky'>): Axis => {
        const x: Axis = { ...a, kids: [], r: [], far: [], sky: 1 };
        if (x.parent) x.parent.kids.push(x);
        axes.push(x);
        return x;
    };

    /** A given limb or fork: its centre line, its forks, and the shoots grown on it. */
    const growGiven = (g: LayoutAxis, foot: V3, az0: number, out0: number, parent: Axis | undefined, at: number, stemZ?: number): void => {
        const rng = new TreeRng((hashId(g.id) ^ seed) >>> 0);
        // a slow bend in both angles, a few metres long, so that no two limbs are drawn straight
        const bendUp = [0, 1].map(() => ({ ph: rng.uniform(0, 2 * Math.PI), k: rng.uniform(1.2, 2.6) }));
        const bendAz = [0, 1].map(() => ({ ph: rng.uniform(0, 2 * Math.PI), k: rng.uniform(0.9, 2.2) }));
        const total = out0 + g.lengthM, n = Math.max(2, Math.ceil(total / step));
        const pts: V3[] = [], dirs: V3[] = [];
        let p = foot;
        for (let i = 1; i <= n; i++) {
            const s = total * (i - 0.5) / n, u = clamp01((s - out0) / g.lengthM), m = s / Math.max(1, scale);
            const up = angleAt(g, u) + W.crooked * rad(7) * bendUp.reduce((t, b) => t + Math.sin(b.k * m + b.ph), 0) * clamp01(s / 0.8);
            const az = az0 + W.crooked * rad(11) * bendAz.reduce((t, b) => t + Math.sin(b.k * m + b.ph), 0) * clamp01(s / 0.8);
            const d = way(Math.max(0, Math.min(Math.PI, up)), az);
            p = add(p, mul(d, total / n));
            pts.push(p); dirs.push(d);
        }
        const dead = !!g.dead || !!parent?.dead;
        const axis = newAxis({ id: g.id, given: g, pts, dirs, foot, parent, at, stemZ, dead });
        // where the part outside the bark begins, as a point index
        const along = (u: number): number => Math.max(0, Math.min(n - 1, Math.round((out0 + u * g.lengthM) / total * n) - 1));
        for (const f of g.forks ?? []) {
            const i = along(f.at), d = dirs[i]!;
            growGiven(f, pts[i]!, Math.atan2(d[1], d[0]) + rad(f.azimuthDeg), 0, axis, i);
        }
        // the shoots grown on it: needled side shoots along its outer part, short dead stubs on its bare part
        const leafFrom = g.leafFrom ?? (parent ? 0 : 0.4), spread = g.spreadM ?? Math.max(0.35, Math.min(1.8, 0.3 * g.lengthM));
        let side = rng.next() < 0.5 ? 1 : -1;
        for (let i = 0; i < n - 1; i++) {
            const u = clamp01(((i + 1) * total / n - out0) / g.lengthM);
            if (u <= 0.04) continue;
            if (dead || u < leafFrom) {
                if (u > 0.1 && rng.next() < (dead ? 0.3 : 0.15)) shoot(axis, i, side = -side, rng.uniform(0.08, dead ? 0.5 : 0.3) * scale, 2, true, rng);
                continue;
            }
            const v = (u - leafFrom) / Math.max(0.05, 1 - leafFrom), reach = spread * (0.2 + 0.8 * Math.sin(Math.PI * (0.25 + 0.75 * v)));
            shoot(axis, i, side = -side, reach * rng.uniform(0.7, 1.15), 2, false, rng);
            if (rng.next() < 0.35) shoot(axis, i, -side, reach * rng.uniform(0.5, 0.9), 2, false, rng);
        }
    };

    /** A shoot grown at point i of `on`, to one side of it (`side` = +-1), `len` metres long, of order `order`. */
    const shoot = (on: Axis, i: number, side: number, len: number, order: number, dead: boolean, rng: TreeRng): void => {
        if (len < 0.06) return;
        const d = on.dirs[i]!;
        let across = cross(d, [0, 0, 1]);
        across = length(across) < 0.1 ? unit(cross(d, [1, 0, 0])) : unit(across);
        const top = cross(across, d), roll = rng.normal(0.35) + (dead ? -0.3 : 0.15), th = rad(rng.uniform(42, 62));
        const off = add(mul(across, side * Math.cos(roll)), mul(top, Math.sin(roll)));
        let dir = unit(add(mul(d, Math.cos(th)), mul(off, Math.sin(th))));
        const h = Math.max(0.08, (order > 2 ? 0.14 : 0.2) * scale), n = Math.max(1, Math.round(len / h));
        const pts: V3[] = [], dirs: V3[] = [];
        let p = on.pts[i]!;
        for (let k = 0; k < n; k++) {
            // a living shoot turns towards its set angle at the same compass angle; a dead one hangs
            const flat = Math.hypot(dir[0], dir[1]), set = rad(dead ? 105 : W.setDeg);
            const want: V3 = flat > 1e-3 ? [dir[0] / flat * Math.sin(set), dir[1] / flat * Math.sin(set), Math.cos(set)] : dir;
            dir = unit(add(add(mul(dir, 0.8), mul(want, 0.2)), rng.normal3(0.5 * W.crooked)));
            p = add(p, mul(dir, len / n));
            pts.push(p); dirs.push(dir);
        }
        const axis = newAxis({ id: `${on.id}/${order}.${i}.${side > 0 ? 'l' : 'r'}`, pts, dirs, foot: on.pts[i]!, parent: on, at: i, dead });
        if (dead || order >= 3 || n < 3) return;
        let s = rng.next() < 0.5 ? 1 : -1;
        for (let k = 0; k < n - 1; k++) {
            const v = (k + 1) / n;
            if (v < 0.25 || rng.next() < 0.25) continue;
            shoot(axis, k, s = -s, len * 0.42 * (1.15 - 0.85 * v) * rng.uniform(0.7, 1.2), order + 1, false, rng);
        }
    };

    for (const L of layout.limbs) {
        const z = L.atM, foot = stem.at(z), up0 = angleAt(L, 0);
        // the part of it inside the stem, from the stem's axis out through the bark
        const out0 = stem.radius(z) / Math.max(0.3, Math.sin(up0));
        growGiven(L, foot, rad(L.azimuthDeg), out0, undefined, -1, z);
    }

    // shedding: a grown shoot whose needles see less than W.lightNeed of the sky dies. Most fall; one in four stays as a
    // short dead stub. Shade falls downwards only, so a limb's shoots depend on the limbs above it and never on those
    // below. A few rounds, since the shoots that fall let light through to others.
    const endOf = (a: Axis): boolean => !a.dead && !a.kids.some(k => k.at === a.pts.length - 1);
    for (let round = 0; round < 3; round++) {
        const shadow = new Shadow(0.5 * scale), ends = axes.filter(endOf);
        for (const a of ends) shadow.cast(a.pts[a.pts.length - 1]!);
        const dark = ends.filter(a => !a.given && a.kids.length === 0 && shadow.sky(a.pts[a.pts.length - 1]!) < W.lightNeed);
        if (!dark.length) break;
        for (const a of dark) {
            if (new TreeRng((hashId(a.id) ^ seed) >>> 0).next() < 0.25 && a.pts.length >= 3) {
                const keep = Math.max(2, Math.round(0.4 * a.pts.length));
                a.pts = a.pts.slice(0, keep); a.dirs = a.dirs.slice(0, keep); a.dead = true;
            } else {
                a.parent!.kids = a.parent!.kids.filter(k => k !== a);
                axes.splice(axes.indexOf(a), 1);
            }
        }
    }

    // girth: the pipe model from the tips inward, then each given limb and fork brought to the diameter it was given
    const girth = (a: Axis): void => {
        const n = a.pts.length, at = new Map<number, Axis[]>();
        for (const k of a.kids) { girth(k); at.set(k.at, [...at.get(k.at) ?? [], k]); }
        let r = tipR, far = 0;
        for (let i = n - 1; i >= 0; i--) {
            if (i < n - 1) far += length(sub(a.pts[i + 1]!, a.pts[i]!));
            let s = r ** W.pipe;
            for (const k of at.get(i) ?? []) { s += k.r[0]! ** W.pipe; far = Math.max(far, k.far[0]! + length(sub(k.pts[0]!, a.pts[i]!))); }
            r = i === n - 1 && !at.get(i) ? tipR : Math.max(s ** (1 / W.pipe), SLENDER * far);
            a.r[i] = r; a.far[i] = far;
        }
    };
    const fit = (a: Axis, k: number): void => {
        const g = a.given;
        if (g) {
            const want = g.baseCm / 200;
            if (a.dead) {
                // a dead limb tapers to where it broke
                a.r = a.pts.map((_, i) => Math.max(0.004, want * (1 - 0.6 * i / a.pts.length)));
                k = 1;
            } else k = a.r[0]! > tipR * 1.001 ? Math.log(want / tipR) / Math.log(a.r[0]! / tipR) : 1;
        }
        if (!(g && a.dead)) a.r = a.r.map(x => tipR * (x / tipR) ** k);
        if (!g && a.dead && a.parent) a.r = a.r.map((_, i) => Math.min(0.02, 0.45 * a.parent!.r[a.at]!) * (1 - 0.5 * i / a.r.length));
        for (const c of a.kids) fit(c, k);
    };
    const limbsOf = axes.filter(a => a.stemZ !== undefined);
    for (const a of limbsOf) { girth(a); fit(a, 1); }

    // light: each living end's part of the open sky under the needles of all the others
    const shadow = new Shadow(0.5 * scale);
    const ends = axes.filter(a => !a.dead && !a.kids.some(k => k.at === a.pts.length - 1));
    for (const a of ends) shadow.cast(a.pts[a.pts.length - 1]!);
    for (const a of ends) a.sky = shadow.sky(a.pts[a.pts.length - 1]!);

    // the axes as branches, thick wood first, as growWhorled gives them
    const branches: WhorledBranch[] = [], tufts: Tuft[] = [], ids: string[] = [], index = new Map<Axis, number>();
    const queue = [...limbsOf];
    while (queue.length) {
        const a = queue.shift()!, parentIndex = a.parent ? index.get(a.parent)! : -1;
        const from = a.foot, pts: V3[] = [from], radii: number[] = [a.r[0]!], point = new Map<number, number>();
        const leaving = new Set(a.kids.map(k => k.at)), n = a.pts.length;
        // a limb's first span holds its collar: the stem's radius along it and some girths more (as whorled.ts)
        const rise = a.dirs[0]![2], stemR = a.stemZ !== undefined ? stem.radius(a.stemZ) : 0;
        const footSpan = a.stemZ !== undefined ? 1.2 * ((stemR + rise * a.r[0]!) / Math.max(0.5, Math.sqrt(1 - rise * rise)) + 2.1 * a.r[0]!) : 0;
        let since = from;
        for (let i = 0; i < n; i++) {
            const last = i === n - 1;
            if (!leaving.has(i) && !last && length(sub(a.pts[i]!, since)) < Math.max(0.22 * scale, 3.5 * a.r[i]!, pts.length === 1 ? footSpan : 0)) continue;
            since = a.pts[i]!;
            pts.push(a.pts[i]!); radii.push(!last ? a.r[i + 1]! : a.dead ? 0.8 * a.r[i]! : 0.4 * tipR);
            point.set(i, pts.length - 1);
        }
        const b: WhorledBranch = { pts, radii, ...(a.parent ? { on: { branch: parentIndex, point: pointOf(a.parent, a.at) } } : { stemZ: a.stemZ! }), ...(a.dead ? { dead: true } : {}) };
        index.set(a, branches.length);
        (a as Axis & { point?: Map<number, number> }).point = point;
        branches.push(b); ids.push(a.id);
        const end = a.pts[n - 1]!, d = sub(end, n > 1 ? a.pts[n - 2]! : from);
        if (a.dead) { pts.push(add(end, mul(unit(d), 0.5 * a.r[n - 1]!))); radii.push(0.0015); }   // the broken end, closed
        else if (!leaving.has(n - 1)) tufts.push({ branch: index.get(a)!, p: end, d, tip: true, sky: a.sky });
        queue.push(...a.kids);
    }

    check(layout, axes, stem, W, notes);
    return { branches, tufts, notes, ids };
}

/** The index in a branch's drawn points of its axis' point i. */
function pointOf(a: Axis, i: number): number {
    return (a as Axis & { point?: Map<number, number> }).point!.get(i)!;
}

/** What the layout asks for that a tree cannot be, or that is worth a look. */
function check(layout: TreeLayout, axes: Axis[], stem: WhorledStem, W: WhorledParams, notes: LayoutNote[]): void {
    const ids = new Set<string>();
    const given = axes.filter(a => a.given);
    for (const a of given) {
        if (ids.has(a.id)) notes.push({ id: a.id, fault: true, text: 'the id is used twice' });
        ids.add(a.id);
    }
    const cm = (r: number): string => `${(200 * r).toFixed(1)} cm`;
    for (const L of layout.limbs) {
        if (L.atM <= 0 || L.atM >= stem.heightM) notes.push({ id: L.id, fault: true, text: `its foot at ${L.atM} m is off the stem (0 to ${stem.heightM.toFixed(1)} m)` });
        const d = L.baseCm / 200, s = stem.radius(Math.max(0, Math.min(stem.heightM, L.atM)));
        if (d > s) notes.push({ id: L.id, fault: true, text: `${cm(d)} thick on a stem of ${cm(s)} at ${L.atM} m` });
        else if (d > s / 3) notes.push({ id: L.id, fault: false, text: `${Math.round(100 * d / s)}% of the stem's diameter at ${L.atM} m` });
    }
    for (const a of given) {
        if (!a.parent) continue;
        const pr = a.parent.r[a.at]!, r = a.r[0]!;
        if (r > pr * 1.001) notes.push({ id: a.id, fault: true, text: `${cm(r)} thick where it leaves ${a.parent.id}, which is ${cm(pr)} there` });
        if (a.at === 0) notes.push({ id: a.id, fault: false, text: `it leaves ${a.parent.id} inside the collar` });
    }
    // the pipe model on the stem: the limbs above a height need no more wood than the stem has there
    let worst = { ratio: 0, z: 0 };
    for (const L of layout.limbs) {
        if (L.dead) continue;
        const above = layout.limbs.filter(o => !o.dead && o.atM >= L.atM).reduce((s, o) => s + (o.baseCm / 200) ** W.pipe, 0);
        const ratio = above / stem.radius(L.atM) ** W.pipe;
        if (ratio > worst.ratio) worst = { ratio, z: L.atM };
    }
    if (worst.ratio > 1) notes.push({ id: 'stem', fault: true, text: `the living limbs from ${worst.z} m up need ${worst.ratio.toFixed(2)} times the wood the stem has there (pipe model, exponent ${W.pipe})` });
    // limbs that run through each other, away from where they meet
    const spans = given.map(a => {
        const near = a.parent ? 0.5 : stem.radius(a.stemZ!) * 2 + 0.5;
        return { a, segs: a.pts.flatMap((p, i) => {
            const q = i ? a.pts[i - 1]! : a.foot;
            return length(sub(p, a.foot)) > near ? [{ q, p, r: a.r[i]! }] : [];
        }) };
    });
    const related = (x: Axis, y: Axis): boolean => x.parent === y || y.parent === x;
    for (let i = 0; i < spans.length; i++) for (let j = i + 1; j < spans.length; j++) {
        const A = spans[i]!, B = spans[j]!;
        if (related(A.a, B.a)) continue;
        let least = Infinity;
        for (const s of A.segs) for (const t of B.segs) least = Math.min(least, segmentGap(s.q, s.p, t.q, t.p) - s.r - t.r);
        if (least < 0.02) notes.push({ id: A.a.id, fault: true, text: `it runs through ${B.a.id}` });
    }
    // needles where there is no light
    for (const a of given) {
        if (a.dead) continue;
        const own: Axis[] = [], walk = (x: Axis): void => { for (const k of x.kids) if (!k.given) { own.push(k); walk(k); } };
        own.push(a); walk(a);
        const lit = own.filter(x => !x.kids.length && !x.dead);
        if (!lit.length) continue;
        const sky = lit.reduce((s, x) => s + x.sky, 0) / lit.length;
        if (sky < 0.15) notes.push({ id: a.id, fault: false, text: `its needles see ${Math.round(100 * sky)}% of the sky: a living limb this deep in the crown is rare` });
    }
}

/** The least distance between segments ab and cd. */
function segmentGap(a: V3, b: V3, c: V3, d: V3): number {
    const u = sub(b, a), v = sub(d, c), w = sub(a, c);
    const A = dot(u, u), B = dot(u, v), C = dot(v, v), D = dot(u, w), E = dot(v, w), den = A * C - B * B;
    let s = den > 1e-12 ? clamp01((B * E - C * D) / den) : 0;
    let t = C > 1e-12 ? (B * s + E) / C : 0;
    if (t < 0) { t = 0; s = A > 1e-12 ? clamp01(-D / A) : 0; } else if (t > 1) { t = 1; s = A > 1e-12 ? clamp01((B - D) / A) : 0; }
    return length(sub(add(a, mul(u, s)), add(c, mul(v, t))));
}

/** The longest horizontal reach of the given limbs from the stem's axis, metres: the crown's radius. */
export function layoutReach(layout: TreeLayout): number {
    let most = 0;
    const walk = (g: LayoutAxis, out: number): void => {
        const up = rad(((g.leaveDeg) + (g.midDeg ?? g.leaveDeg) + (g.tipDeg ?? g.leaveDeg)) / 3);
        const tip = out + Math.sin(up) * g.lengthM;
        most = Math.max(most, tip);
        for (const f of g.forks ?? []) walk(f, out + Math.sin(up) * g.lengthM * f.at);
    };
    for (const L of layout.limbs) walk(L, 0);
    return most;
}
