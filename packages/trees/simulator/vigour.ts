// Vigour: the year's growth divided between the ends of the tree, by the light each part gathers.
// docs/tree-architecture.md, "The self-organising loop" (Borchert and Honda's split, widened from two ways to a whorl).
//
// Light is summed from the tips to the base and handed out again from the base up. Where side axes leave, the axis that
// goes on counts its light times lambda and each side axis its own times 1 - lambda. The shares do not depend on the
// order the side axes are listed in.

/** The profile's `vigour.*` inputs. */
export interface VigourNumbers {
    /** The weight of the axis that goes on, at a fork. Above 0.5 it is favoured at equal light. */
    lambda: number;
    /** A shoot's length follows its vigour over the leader's, raised to this. */
    power: number;
    /** Metres of branch between the stem and an end that halve its vigour: the wood on the way takes its part. The split
     *  alone does not slow an old branch, because the leader's lead over it stops growing after a few whorls. */
    reachM: number;
}

/** The part of an end's vigour that is left after so much branch. */
export const afterWood = (fromStemM: number, reachM: number): number => 1 / (1 + fromStemM / reachM);

/** What the division needs to know of an axis. A side axis comes after the one it grows from. */
export interface Fork { parent: number; from: { node: number }; nodes: { length: number } }

/** The vigour of each axis' end and of each bud on its last shoot, over the leader's. A side shoot gets less than the axis
 *  it leaves by (1 - lambda) / lambda at equal light. `shoots.sidePart` holds that difference as it was measured, so it is
 *  taken out here: a new side bud with the leader's light has 1. `tips` and `buds` are the light that each end grows by,
 *  0 for one that does not grow. */
export function divide(axes: readonly Fork[], tips: readonly number[], buds: readonly (readonly number[])[], lambda: number): { tips: number[]; buds: number[][] } {
    const above = axes.map(a => new Float64Array(a.nodes.length)), side = axes.map(a => new Float64Array(a.nodes.length)), gathered = new Float64Array(axes.length);
    for (let i = axes.length - 1; i >= 0; i--) {
        const { nodes, parent, from } = axes[i]!, last = nodes.length - 1;
        let light = tips[i]!;
        for (const b of buds[i]!) side[i]![last]! += b;
        for (let k = last; k >= 0; k--) { above[i]![k] = light; light += side[i]![k]!; }
        gathered[i] = light;
        if (parent >= 0) side[parent]![from.node]! += light;
    }
    // what each unit of side light gets at a node, with the measured difference taken out
    const perSide = axes.map(a => new Float64Array(a.nodes.length)), ends = new Float64Array(axes.length);
    axes.forEach(({ nodes, parent, from }, i) => {
        let v = parent < 0 ? 1 : perSide[parent]![from.node]! * gathered[i]!;
        for (let k = 0; k < nodes.length; k++) {
            const total = lambda * above[i]![k]! + (1 - lambda) * side[i]![k]!, per = total > 0 ? v * lambda / total : 0;
            perSide[i]![k] = per;
            v = per * above[i]![k]!;
        }
        ends[i] = v;
    });
    const leader = ends[0]!, over = (v: number): number => leader > 0 ? v / leader : 0;
    return { tips: [...ends].map(over), buds: buds.map((list, i) => list.map(b => over(perSide[i]![axes[i]!.nodes.length - 1]! * b))) };
}
