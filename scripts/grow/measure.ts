// What `try` measures on a grown tree. Each measure is one column.
import { radiusAt, type GrownTree } from '../../packages/trees/simulator/grow';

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
export const BRANCH_MEASURES = ['axes', 'perWhorl', 'shootsM', 'greenM', 'crownWideM', 'crownFromM', 'leaveDeg', 'limbCm', 'limbPart', 'branchM3'] as const;

function branchMeasures(tree: GrownTree): Record<typeof BRANCH_MEASURES[number], number> {
    const { stem, branches } = tree, whorls = new Map<number, number>(), leave: number[] = [];
    let shootsM = tree.lengthM, greenM = 0, branchM3 = 0, limbM = 0, limbPart = 0, crownFromM = Infinity;
    const low = [0, 0], high = [0, 0];
    stem.forEach((n, i) => { if (i) greenM += tree.needles[i]! * (n.along - stem[i - 1]!.along); });
    for (const b of branches) {
        const { nodes } = b;
        for (let i = 1; i < nodes.length; i++) {
            const p = nodes[i - 1]!, q = nodes[i]!, run = q.along - p.along;
            shootsM += run;
            greenM += b.needles[i]! * run;
            branchM3 += Math.PI / 3 * (p.radiusM ** 2 + p.radiusM * q.radiusM + q.radiusM ** 2) * run;
            for (const c of [0, 1]) { low[c] = Math.min(low[c]!, q.p[c]!); high[c] = Math.max(high[c]!, q.p[c]!); }
        }
        if (b.order !== 1) continue;
        const k = stem.findIndex(n => n.along >= b.along), from = stem[k - 1]!, to = stem[k]!, first = nodes[1]!;
        whorls.set(k, (whorls.get(k) ?? 0) + 1);
        const along = [0, 1, 2].reduce((s, c) => s + (to.p[c]! - from.p[c]!) * (first.p[c]! - nodes[0]!.p[c]!), 0);
        leave.push(Math.acos(Math.max(-1, Math.min(1, along / (to.along - from.along) / first.along))) * 180 / Math.PI);
        limbM = Math.max(limbM, 2 * nodes[0]!.radiusM);
        limbPart = Math.max(limbPart, nodes[0]!.radiusM / radiusAt(stem, b.along));
        crownFromM = Math.min(crownFromM, nodes[0]!.p[2]);
    }
    return {
        axes: branches.length,
        /** First-order branches over the whorls that have any. */
        perWhorl: leave.length / whorls.size,
        /** The length of every shoot, the stem included, and the part of it that carries needles. */
        shootsM, greenM,
        /** Mean of the widths along the two compass axes. */
        crownWideM: (high[0]! - low[0]! + high[1]! - low[1]!) / 2,
        crownFromM,
        /** The median angle between a first-order branch and the stem at birth. */
        leaveDeg: quantile(leave, 0.5),
        /** The thickest first-order branch at its base, and the largest share of the stem's diameter where one begins. */
        limbCm: limbM * 100, limbPart, branchM3,
    };
}

export function quantile(xs: number[], q: number): number {
    const s = [...xs].sort((a, b) => a - b), at = q * (s.length - 1), i = Math.floor(at);
    return s[i]! + ((s[i + 1] ?? s[i]!) - s[i]!) * (at - i);
}
