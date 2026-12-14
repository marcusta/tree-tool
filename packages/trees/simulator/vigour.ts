// Vigour: the year's growth divided between the ends of the tree, by the light each part gathers.
// docs/tree-architecture.md, "The self-organising loop" (Borchert and Honda's split, widened from two ways to a whorl).
//
// Light is summed from the tips to the base and handed out again from the base up. Where side axes leave, the axis that
// goes on counts its light times lambda and each side axis its own times 1 - lambda. The shares do not depend on the
// order the side axes are listed in.
//
// Side axes of one parent are also rivals. One that gathers more light than those beside it takes over from them, over
// many years, and its lead then counts as more light. Nothing here knows the tree's age: limbs that reach far have more
// rivals, so a young crown has many even branches and an old one a few heavy limbs.

/** The profile's `vigour.*` inputs. */
export interface VigourNumbers {
    /** The weight of the axis that goes on, at a fork. Above 0.5 it is favoured at equal light. */
    lambda: number;
    /** A shoot's length follows its vigour over the leader's, raised to this. */
    power: number;
    /** Light that a metre of wood between the stem and an end costs, as a part of the open sky's. It decides which axes
     *  live, not how long their shoots are. */
    woodPerM: number;
    /** How much a side axis that gathers more than its rivals takes from them: its vigour goes by what it gathers over
     *  their mean, raised to this. 0: each gets by its light alone. */
    gather: number;
    /** Two side axes of one axis are rivals when they leave it closer together than this part of the longer way out to
     *  their ends: limbs of six metres reach into each other over a longer piece of stem than first-year twigs do. */
    rivalPart: number;
    /** A side axis takes over from its rivals, or falls behind them, over about this many years: the sapwood that brings
     *  it water is the rings of the years before, so one good year does not make a limb. */
    memoryYears: number;
}

/** What the division needs to know of an axis. A side axis comes after the one it grows from. */
export interface Fork { parent: number; from: { node: number; along: number }; nodes: { length: number }; /** What it has won or lost against its rivals so far, 1 in its first year. */ lead: number }

/** The vigour of each axis' end and of each bud on its last shoot, over the leader's. A side shoot gets less than the axis
 *  it leaves by (1 - lambda) / lambda at equal light. `shoots.sidePart` holds that difference as it was measured, so it is
 *  taken out here: a new side bud with the leader's light has 1. `tips` and `buds` are the light that each end grows by,
 *  0 for one that does not grow. `gathered` is the light of each axis with all that grows on it. */
export function divide(axes: readonly Fork[], tips: readonly number[], buds: readonly (readonly number[])[], lambda: number): { tips: number[]; buds: number[][]; gathered: Float64Array } {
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
        let v = parent < 0 ? 1 : perSide[parent]![from.node]! * gathered[i]! * axes[i]!.lead;
        for (let k = 0; k < nodes.length; k++) {
            const total = lambda * above[i]![k]! + (1 - lambda) * side[i]![k]!, per = total > 0 ? v * lambda / total : 0;
            perSide[i]![k] = per;
            v = per * above[i]![k]!;
        }
        ends[i] = v;
    });
    const leader = ends[0]!, over = (v: number): number => leader > 0 ? v / leader : 0;
    return { tips: [...ends].map(over), buds: buds.map((list, i) => list.map(b => over(perSide[i]![axes[i]!.nodes.length - 1]! * b))), gathered };
}

/** Moves each side axis' `lead` one year towards what its light over its rivals' mean makes it. Rivals grow from the same
 *  axis. `gathered` is from `divide`, `reachM` how far out each axis goes with all that grows on it. */
export function compete(axes: Fork[], gathered: ArrayLike<number>, reachM: ArrayLike<number>, { gather, rivalPart, memoryYears }: Pick<VigourNumbers, 'gather' | 'rivalPart' | 'memoryYears'>): void {
    const on = new Map<number, number[]>();
    axes.forEach((a, i) => { if (i > 0 && gathered[i]! > 0) { const l = on.get(a.parent); if (l) l.push(i); else on.set(a.parent, [i]); } });
    for (const list of on.values()) {
        list.sort((i, j) => axes[i]!.from.along - axes[j]!.from.along);
        const farthest = rivalPart * Math.max(...list.map(i => reachM[i]!));
        list.forEach((i, k) => {
            let sum = gathered[i]!, count = 1;
            for (const step of [-1, 1]) for (let l = k + step; l >= 0 && l < list.length; l += step) {
                const j = list[l]!, apart = Math.abs(axes[j]!.from.along - axes[i]!.from.along);
                if (apart > farthest) break;
                if (apart <= rivalPart * Math.max(reachM[i]!, reachM[j]!)) { sum += gathered[j]!; count++; }
            }
            axes[i]!.lead += ((gathered[i]! * count / sum) ** gather - axes[i]!.lead) / Math.max(1, memoryYears);
        });
    }
}
