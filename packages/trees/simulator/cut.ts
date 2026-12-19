// What is taken off a grown tree by hand, after its growth: the rest of the tree stands as it grew.
import type { GrownBranch, GrownTree } from './grow';
import { crownNode } from './shedding';

/** The stem node each branch on the stem belongs to: the end of the year's shoot its bud sat on. -1 for a branch of a
 *  branch. */
function stemNodes(tree: GrownTree): number[] {
    const { stem } = tree;
    return tree.branches.map(b => {
        if (b.parent >= 0) return -1;
        const i = stem.findIndex(n => n.along >= b.along - 1e-9);
        return i < 0 ? stem.length - 1 : i;
    });
}

/** The same tree without its `count` lowest whorls: the lowest stem nodes that still carry a branch, living or dead,
 *  lose every branch and all that grows on them. The stem keeps its girth and the stubs it had, and a cut branch leaves
 *  no stub. The crown begins where it does by the rule of shedding.ts for what is left. */
export function withoutLowWhorls(tree: GrownTree, count: number): GrownTree {
    if (!(count >= 1) || !tree.branches.length) return tree;
    const nodes = stemNodes(tree), cut = new Set([...new Set(nodes.filter(n => n >= 0))].sort((a, b) => a - b).slice(0, Math.floor(count)));
    const place = new Int32Array(tree.branches.length), branches: GrownBranch[] = [], kept: number[] = [];
    tree.branches.forEach((b, i) => {
        if (b.parent < 0 ? cut.has(nodes[i]!) : place[b.parent] === -1) { place[i] = -1; return; }
        place[i] = branches.length;
        branches.push(b.parent < 0 ? b : { ...b, parent: place[b.parent]! });
        kept.push(nodes[i]!);
    });
    const years = new Set([...cut].map(n => tree.stem[n]!.year));
    const crown = crownNode([{ parent: -1, from: { node: 0, along: 0 }, growing: true }, ...branches.map((b, i) => ({ parent: b.parent + 1, from: { node: kept[i]!, along: b.along }, growing: b.growing, ...(b.died === undefined ? {} : { died: b.died }) }))]);
    const { crownFromM: _, ...rest } = tree;
    return { ...rest, branches, whorls: tree.whorls.map(w => years.has(w.year) ? { ...w, living: 0 } : w), ...(crown === undefined ? {} : { crownFromM: tree.stem[crown]!.along }) };
}
