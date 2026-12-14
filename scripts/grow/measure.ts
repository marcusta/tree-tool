// What `try` measures on a grown tree. Each measure is one column.
import type { GrownTree } from '../../packages/trees/simulator/grow';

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
        halfCm: 2 * radiusAt(tree, tree.lengthM / 2) * 100,
        volumeM3,
        /** How far the tip stands beside the foot, and which way, 0 to 360. */
        topOffM: off,
        topTowardsDeg: (Math.atan2(tip.p[1], tip.p[0]) * 180 / Math.PI + 360) % 360,
        bowM,
        steepestDeg: steepest * 180 / Math.PI,
    };
}

/** The stem's radius at a distance along it, straight between the nodes. */
export function radiusAt(tree: GrownTree, alongM: number): number {
    const { stem } = tree, i = stem.findIndex(n => n.along >= alongM);
    if (i < 0) return stem[stem.length - 1]!.radiusM;
    if (i === 0) return stem[0]!.radiusM;
    const a = stem[i - 1]!, b = stem[i]!, t = b.along > a.along ? (alongM - a.along) / (b.along - a.along) : 1;
    return a.radiusM + (b.radiusM - a.radiusM) * t;
}

export function quantile(xs: number[], q: number): number {
    const s = [...xs].sort((a, b) => a - b), at = q * (s.length - 1), i = Math.floor(at);
    return s[i]! + ((s[i + 1] ?? s[i]!) - s[i]!) * (at - i);
}
