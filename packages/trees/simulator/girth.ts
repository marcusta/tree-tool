// Girth from the shoots above: at every fork the radii raised to a power add up.
// docs/tree-architecture.md, "Radii come from a tip-to-base pipe pass".
//
// The stem and the side axes are counted in the same way, so a branch is as thick as what it carries. What has fallen is
// counted as a scar where it sat. Above breast height the stem is at most its taper, drawn through the sum there: see
// `trunkRadii`.
import type { Axis } from './branches';
import { BREAST_M } from './site';
import type { StemNode } from './stem';

/** The profile's `girth.*` inputs. */
export interface GirthNumbers {
    /** The power. Higher = a thinner stem under the same branches. */
    fork: number;
    /** Diameter of a side shoot's tip. The leader's is `stem.tipM`. */
    tipM: number;
    /** The diameter that a metre of shoot needs at its base for its own needles. */
    metreM: number;
}

/** The radius at each node of each axis, in the axes' order. A node carries the side axes that begin on the shoot it
 *  ends. It only grows with the years: wood that stopped growing is still counted. */
export function forkRadii(axes: readonly Axis[], n: GirthNumbers, leaderTipM: number): Float64Array[] {
    const loads = axes.map(a => new Float64Array(a.nodes.length)), metre = (n.metreM / 2) ** n.fork, tip = (n.tipM / 2) ** n.fork, leaderTip = (leaderTipM / 2) ** n.fork;
    // an axis comes after the one it grows from
    for (let i = axes.length - 1; i >= 0; i--) {
        const axis = axes[i]!, { nodes } = axis, load = loads[i]!;
        let need = i === 0 ? leaderTip : tip;
        for (const [node, scar] of axis.scars) load[node]! += scar;
        for (let k = nodes.length - 1; k >= 0; k--) {
            need += load[k]!;
            load[k] = need;
            if (k > 0) need += metre * (nodes[k]!.along - nodes[k - 1]!.along);
        }
        if (axis.parent >= 0) loads[axis.parent]![axis.from.node]! += load[0]!;
    }
    for (const load of loads) for (let k = 0; k < load.length; k++) load[k] = load[k]! ** (1 / n.fork);
    return loads;
}

/** The stem's radius at each node: what it carries (`sums`), but above breast height no more than the taper `form` (a
 *  diameter by distance along the stem) drawn through the sum there. Under a short crown the sum alone makes a pole as
 *  thick at the crown as at the ground. Where the taper rules, the limbs have more wood in section than the stem under
 *  them, as measured in stands (Hu et al. 2020: 1.65 times at the crown's beginning). The stem is never thinner than the
 *  thickest limb (`limbs`, by node) at or above a place. */
export function trunkRadii(nodes: readonly StemNode[], sums: Float64Array, form: (alongM: number) => number, limbs: ArrayLike<number>): Float64Array {
    const k = nodes.findIndex(n => n.along >= BREAST_M);
    if (k < 1) return sums;
    const a = nodes[k - 1]!, t = (BREAST_M - a.along) / (nodes[k]!.along - a.along), breast = sums[k - 1]! + (sums[k]! - sums[k - 1]!) * t, scale = breast / form(BREAST_M);
    const radii = Float64Array.from(sums);
    let least = 0;
    for (let i = sums.length - 1; i >= k; i--) {
        least = Math.max(least, limbs[i]!);
        radii[i] = Math.min(sums[i]!, Math.max(least, scale * form(nodes[i]!.along)));
    }
    return radii;
}
