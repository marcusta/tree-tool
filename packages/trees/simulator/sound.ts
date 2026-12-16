// What must hold for every grown tree, whatever its numbers. `bun run test` and `bun run grow -- check` read it.
import type { GrownTree } from './grow';

/** The faults of a tree, in words. Empty for a sound one. */
export function treeFaults(t: GrownTree): string[] {
    const out: string[] = [], count = { torn: 0, orphan: 0, green: 0, hung: 0, fat: 0, under: 0 };
    if (![...t.stem, ...t.branches.flatMap(b => b.nodes)].every(n => [...n.p, n.along, n.radiusM].every(Number.isFinite))) out.push('a position or a radius is not a finite number');
    else if (![...t.stem, ...t.branches.flatMap(b => b.nodes)].every(n => n.radiusM > 0)) out.push('a radius is not above 0');
    if (new Set(t.branches.map(b => b.id)).size !== t.branches.length) out.push('two branches have the same id');
    t.branches.forEach((b, i) => {
        if (b.parent >= i || b.parent < -1) { count.orphan++; return; }
        const on = b.parent < 0 ? undefined : t.branches[b.parent]!, wood = on?.nodes ?? t.stem, k = wood.findIndex(n => n.along >= b.along - 1e-9);
        if (k < 1) { count.torn++; return; }
        const hi = wood[k]!, lo = wood[k - 1]!, s = (b.along - lo.along) / (hi.along - lo.along);
        if (Math.hypot(...[0, 1, 2].map(c => b.nodes[0]!.p[c]! - lo.p[c]! - (hi.p[c]! - lo.p[c]!) * s)) > 1e-6) count.torn++;
        if (b.nodes[0]!.radiusM > hi.radiusM * (1 + 1e-9)) count.fat++;
        if (b.died !== undefined && b.needles.some(x => x > 0)) count.green++;
        if (b.died === undefined && on?.died !== undefined) count.hung++;
        // a branch's foot lies in the wood it grows on, which may be thicker than the foot is high
        if (b.nodes.some((n, k) => k > 0 && n.p[2]! < n.radiusM - 1e-6)) count.under++;
    });
    const say = (n: number, what: string): void => { if (n) out.push(`${n} ${what}`); };
    say(count.orphan, 'branches come before the one they grow from');
    say(count.torn, 'branches do not begin on the wood they grow from');
    say(count.fat, 'branches are thicker than the wood they grow from');
    say(count.green, 'dead branches have needles');
    say(count.hung, 'living branches hang on dead wood');
    say(count.under, 'branches reach below the ground');
    say(t.stubs.filter(s => s.along > t.lengthM).length, 'stubs sit above the stem\'s tip');
    say(t.whorls.filter(w => w.living > w.born).length, 'whorls have more living branches than they began with');
    return out;
}
