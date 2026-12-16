// What `try` measures on a grown tree. Each measure is one column.
import { radiusAt, type GrownBranch, type GrownNode, type GrownTree } from '../../packages/trees/simulator/grow';

export type Measures = Record<string, number>;

export function measure(tree: GrownTree): Measures {
    const { stem } = tree, tip = stem[stem.length - 1]!;
    const off = Math.hypot(tip.p[0], tip.p[1]);
    let volumeM3 = 0, bowM = 0, steepest = 0;
    for (let i = 1; i < stem.length; i++) {
        const a = stem[i - 1]!, b = stem[i]!, d = [0, 1, 2].map(k => b.p[k]! - a.p[k]!) as [number, number, number], run = Math.hypot(...d);
        volumeM3 += Math.PI / 3 * (a.radiusM ** 2 + a.radiusM * b.radiusM + b.radiusM ** 2) * run;
        if (run > 0) steepest = Math.max(steepest, Math.acos(Math.min(1, d[2] / run)));
        // the stem's distance from the straight line between its foot and its tip
        const t = tip.p[2] > 0 ? (b.p[0] * tip.p[0] + b.p[1] * tip.p[1] + b.p[2] * tip.p[2]) / (tip.p[0] ** 2 + tip.p[1] ** 2 + tip.p[2] ** 2) : 0;
        bowM = Math.max(bowM, Math.hypot(b.p[0] - t * tip.p[0], b.p[1] - t * tip.p[1], b.p[2] - t * tip.p[2]));
    }
    return {
        heightM: tree.heightM,
        dbhCm: tree.dbhM * 100,
        /** Height over diameter, both in metres. */
        slender: tree.dbhM > 0 ? tree.heightM / tree.dbhM : 0,
        halfCm: 2 * radiusAt(stem, tree.lengthM / 2) * 100,
        volumeM3,
        /** How far the tip stands beside the foot, and which way, 0 to 360. */
        topOffM: off,
        topTowardsDeg: (Math.atan2(tip.p[1], tip.p[0]) * 180 / Math.PI + 360) % 360,
        bowM,
        steepestDeg: steepest * 180 / Math.PI,
        ...(tree.branches.length ? branchMeasures(tree) : {}),
    };
}

/** What a tree's branches add. A tree without branches has none of these columns. */
export const BRANCH_MEASURES = [
    'axes', 'perWhorl', 'shootsM', 'greenM', 'leaveDeg', 'oldLimbDeg', 'crownWideM', 'crownM', 'crownFromM', 'liveCrownRatio', 'limbs', 'mainLimbs', 'limbCm', 'limbPart', 'lowLimbPart', 'forkPart', 'branchM3',
    'heavySide', 'heavyDeg', 'needleM2', 'sapwoodPart', 'deadLimbs', 'stubs', 'deadM3',
] as const;

/** Limbs this many years old or more count as old (Mäkelä 1997's angle has passed 75 degrees). */
const OLD_LIMB_YEARS = 20;
/** How far out along a limb its angle is read, metres. */
const LIMB_BASE_M = 1;

/** One-sided needle area a square centimetre of sapwood feeds, m² (Hölttä et al. 2013, 3400 m²/m², a model's input). */
const NEEDLE_M2_PER_CM2 = 0.34;

/** The volume of one piece of wood between two nodes, m³. */
const pieceM3 = (p: GrownNode, q: GrownNode): number => Math.PI / 3 * (p.radiusM ** 2 + p.radiusM * q.radiusM + q.radiusM ** 2) * (q.along - p.along);

/** The living limb wood by direction: each piece's volume and the compass angle of its middle from the stem's foot, radians. */
function limbWood(tree: GrownTree): { m3: number; at: number }[] {
    return tree.branches.filter(b => b.died === undefined).flatMap(({ nodes }) => nodes.slice(1).map((q, i) => {
        const p = nodes[i]!;
        return { m3: pieceM3(p, q), at: Math.atan2(p.p[1] + q.p[1], p.p[0] + q.p[0]) };
    }));
}

/** The part of the living limb wood on the half of the crown that faces this compass angle. The cut goes through the stem's foot. */
export function woodTowards(tree: GrownTree, towardsDeg: number): number {
    const wood = limbWood(tree), all = wood.reduce((s, w) => s + w.m3, 0), a = towardsDeg * Math.PI / 180;
    return all > 0 ? wood.reduce((s, w) => s + (Math.cos(w.at - a) > 0 ? w.m3 : 0), 0) / all : 0;
}

/** One living first-order branch: its base over the stem's diameter there, and how far its tip is below its foot. */
export interface Limb { ofStem: number; tipBelowFootM: number; towardsDeg: number }

/** The thickest living limb, of those that leave the stem no higher than `belowM` along it. Its direction is its tip's, seen from its foot. */
export function thickestLimb(tree: GrownTree, belowM = Infinity): Limb | undefined {
    let best: GrownBranch | undefined;
    for (const b of tree.branches) if (b.order === 1 && b.died === undefined && b.along <= belowM && !(best && best.nodes[0]!.radiusM >= b.nodes[0]!.radiusM)) best = b;
    if (!best) return undefined;
    const foot = best.nodes[0]!, tip = best.nodes[best.nodes.length - 1]!;
    return { ofStem: foot.radiusM / radiusAt(tree.stem, best.along), tipBelowFootM: foot.p[2] - tip.p[2], towardsDeg: (Math.atan2(tip.p[1] - foot.p[1], tip.p[0] - foot.p[0]) * 180 / Math.PI + 360) % 360 };
}

/** The living needle area on each first-order branch with all that grows on it, m². `areaPerM` and `areaPerShoot` as in the profile. */
export function limbNeedles(tree: GrownTree): number[] {
    const perM = tree.inputs['leaves.areaPerM'] ?? 0, perShoot = tree.inputs['leaves.areaPerShoot'] ?? 0, { branches } = tree;
    const area = branches.map(b => b.nodes.reduce((s, n, i) => i ? s + b.needles[i]! * (perShoot + perM * (n.along - b.nodes[i - 1]!.along)) : s, 0));
    for (let i = branches.length - 1; i >= 0; i--) if (branches[i]!.parent >= 0) area[branches[i]!.parent]! += area[i]!;
    return branches.flatMap((b, i) => b.order === 1 && b.died === undefined ? [area[i]!] : []);
}

/** How many limbs of equal size would share the needles as unevenly as these do: (sum)² / sum of squares. */
function mainLimbs(tree: GrownTree): number {
    const a = limbNeedles(tree), sum = a.reduce((s, x) => s + x, 0);
    return sum > 0 ? sum * sum / a.reduce((s, x) => s + x * x, 0) : 0;
}

/** The half of the crown with the most living limb wood, of the 72 halves 5 degrees apart. */
function heavyHalf(tree: GrownTree): { part: number; towardsDeg: number } {
    const wood = limbWood(tree), all = wood.reduce((s, w) => s + w.m3, 0), by = Array<number>(72).fill(0);
    for (const w of wood) by[((Math.floor(w.at / Math.PI * 36) % 72) + 72) % 72]! += w.m3;
    let best = 0, at = 0;
    for (let k = 0; k < 72; k++) {
        let half = 0;
        for (let i = 0; i < 36; i++) half += by[(k + i) % 72]!;
        if (half > best) { best = half; at = k; }
    }
    return { part: all > 0 ? best / all : 0, towardsDeg: (at * 5 + 90) % 360 };
}

function branchMeasures(tree: GrownTree): Record<typeof BRANCH_MEASURES[number], number> {
    const { stem, branches } = tree, leave: number[] = [], old: number[] = [], sector = Array<number>(8).fill(0), low = [0, 0], high = [0, 0];
    let shootsM = tree.lengthM, greenM = 0, greenShoots = 0, branchM3 = 0, deadM3 = 0, limbM = 0, forkPart = 0, limbs = 0, deadLimbs = 0;
    stem.forEach((n, i) => { if (i) { greenM += tree.needles[i]! * (n.along - stem[i - 1]!.along); greenShoots += tree.needles[i]!; } });
    for (const b of branches) {
        const { nodes } = b, lives = b.died === undefined;
        for (let i = 1; i < nodes.length; i++) {
            const p = nodes[i - 1]!, q = nodes[i]!, run = q.along - p.along;
            shootsM += run;
            greenM += b.needles[i]! * run;
            greenShoots += b.needles[i]!;
            if (!lives) { deadM3 += pieceM3(p, q); continue; }
            branchM3 += pieceM3(p, q);
            for (const c of [0, 1]) { low[c] = Math.min(low[c]!, q.p[c]!); high[c] = Math.max(high[c]!, q.p[c]!); }
            const k = ((Math.floor(Math.atan2(q.p[1], q.p[0]) / Math.PI * 4) % 8) + 8) % 8;
            sector[k] = Math.max(sector[k]!, Math.hypot(q.p[0], q.p[1]));
        }
        if (b.order !== 1) continue;
        if (!lives) { deadLimbs++; continue; }
        limbs++;
        const k = stem.findIndex(n => n.along >= b.along), from = stem[k - 1]!, to = stem[k]!, first = nodes[1]!;
        const along = [0, 1, 2].reduce((s, c) => s + (to.p[c]! - from.p[c]!) * (first.p[c]! - nodes[0]!.p[c]!), 0);
        leave.push(Math.acos(Math.max(-1, Math.min(1, along / (to.along - from.along) / first.along))) * 180 / Math.PI);
        if (tree.age - nodes[0]!.year >= OLD_LIMB_YEARS) {
            const out = nodes.find(n => n.along - nodes[0]!.along >= LIMB_BASE_M) ?? nodes[nodes.length - 1]!, d = [0, 1, 2].map(c => out.p[c]! - nodes[0]!.p[c]!);
            const run = Math.hypot(d[0]!, d[1]!, d[2]!);
            if (run > 0) old.push(Math.acos(Math.max(-1, Math.min(1, d[2]! / run))) * 180 / Math.PI);
        }
        limbM = Math.max(limbM, 2 * nodes[0]!.radiusM);
        forkPart = Math.max(forkPart, nodes[0]!.radiusM / radiusAt(stem, b.along));
    }
    const crownFromM = tree.crownFromM ?? tree.lengthM, heavy = heavyHalf(tree), needleM2 = greenM * (tree.inputs['leaves.areaPerM'] ?? 0) + greenShoots * (tree.inputs['leaves.areaPerShoot'] ?? 0);
    return {
        axes: branches.length,
        /** First-order branches at birth over the whorls that had any. */
        perWhorl: tree.whorls.reduce((s, w) => s + w.born, 0) / tree.whorls.length,
        /** The length of every shoot, the stem and the dead wood included, and the part of it that carries needles. */
        shootsM, greenM,
        /** The median angle between a living first-order branch and the stem at birth. */
        leaveDeg: leave.length ? quantile(leave, 0.5) : 0,
        /** The median angle from straight up of the living first-order branches at least 20 years old, read over their
         *  first metre (the whole branch if it is shorter). NaN when there are none. */
        oldLimbDeg: old.length ? quantile(old, 0.5) : NaN,
        /** The living crown: the mean of its widths along the two compass axes, and the quadratic mean of its widest
         *  radius in each of eight directions from the stem's foot (P15). */
        crownWideM: (high[0]! - low[0]! + high[1]! - low[1]!) / 2,
        crownM: Math.sqrt(sector.reduce((s, r) => s + r * r, 0) / 8),
        /** Metres along the stem to the living crown, and the part of the stem's length that the crown covers. */
        crownFromM, liveCrownRatio: 1 - crownFromM / tree.lengthM,
        limbs,
        /** The limbs that count: what their number would be if they shared the needles evenly. */
        mainLimbs: mainLimbs(tree),
        /** The thickest living first-order branch at its base, its part of the stem's diameter there, and the largest such
         *  part of any living one, which is most often a young branch near the top. `lowLimbPart` is the thickest one in
         *  the lower half of the living crown, where the stem has had time to outgrow its limbs. */
        limbCm: limbM * 100, limbPart: thickestLimb(tree)?.ofStem ?? 0, lowLimbPart: thickestLimb(tree, (crownFromM + tree.lengthM) / 2)?.ofStem ?? 0, forkPart, branchM3,
        /** The largest part of the living limb wood on one half of the crown, and the compass angle that half faces. */
        heavySide: heavy.part, heavyDeg: heavy.towardsDeg,
        /** One-sided needle area, and the sapwood it needs over the stem's whole section where the crown begins. */
        needleM2, sapwoodPart: needleM2 / NEEDLE_M2_PER_CM2 / (Math.PI * (100 * radiusAt(stem, Math.max(crownFromM, Math.min(1.3, tree.lengthM / 2)))) ** 2),
        deadLimbs, stubs: tree.stubs.length, deadM3,
    };
}

/** The widest crown radius of a stand pine with this stem, metres: the 95th percentile of P19. */
export const standCrownM = (dbhCm: number): number => Math.exp(-1.294 + 0.711 * Math.log(dbhCm));

export function quantile(xs: number[], q: number): number {
    const s = [...xs].sort((a, b) => a - b), at = q * (s.length - 1), i = Math.floor(at);
    return s[i]! + ((s[i + 1] ?? s[i]!) - s[i]!) * (at - i);
}
