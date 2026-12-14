// Girth from the shoots above: at every fork the radii raised to a power add up.
// docs/tree-architecture.md, "Radii come from a tip-to-base pipe pass".
//
// The stem and the side axes are counted in the same way, so a branch is as thick as what it carries. From the year
// that branches die (part 4) the stem below the crown follows its taper instead. Until then the crown starts at the
// ground and this is the whole rule.
import type { Axis } from './branches';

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
