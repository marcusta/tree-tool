// The cut of a grown tree's lowest whorls: what goes, and that the rest stands as it grew.
import { expect, test } from 'bun:test';
import { withoutLowWhorls } from './cut';
import { grow, type GrownBranch, type GrownTree } from './grow';
import { profile } from './profiles';
import { treeFaults } from './sound';

const { growth } = profile('pinus-sylvestris');
const pine = (seed: number, age: number): GrownTree => grow(growth, { seed, site: { curve: 'hagglund-1974-pine', index: 24 }, age });
const onStem = (t: GrownTree): GrownBranch[] => t.branches.filter(b => b.parent < 0);
/** The stem branches' heights along the stem, one for each whorl that carries any, lowest first. */
const whorlsOf = (t: GrownTree): number[] => [...new Set(onStem(t).map(b => t.stem.find(n => n.along >= b.along - 1e-9)!.along))].sort((a, b) => a - b);

const trees = [[7, 70], [1, 70], [3, 30], [5, 120]].map(([seed, age]) => pine(seed!, age!));

test('no whorls cut: the tree itself', () => {
    for (const count of [0, 0.5, -1, NaN]) expect(withoutLowWhorls(trees[0]!, count)).toBe(trees[0]!);
});

test('the lowest whorls that carry a branch go with all that grows on them, and nothing else does', () => {
    for (const whole of trees) for (const count of [1, 2, 5]) {
        const cut = withoutLowWhorls(whole, count), before = whorlsOf(whole);
        expect(whorlsOf(cut)).toEqual(before.slice(count));
        // a branch that is left is the branch it was, on the parent it was on
        const was = new Map(whole.branches.map(b => [b.id, b]));
        cut.branches.forEach((b, i) => {
            const old = was.get(b.id)!;
            expect({ ...b, parent: 0 }).toEqual({ ...old, parent: 0 });
            expect(b.parent < 0 ? old.parent : cut.branches[b.parent]!.id).toBe(old.parent < 0 ? -1 : whole.branches[old.parent]!.id);
            expect(b.parent).toBeLessThan(i);
        });
        // a branch is gone when the stem branch it stands on, itself or through its parents, left a cut whorl
        const left = new Set(cut.branches.map(b => b.id)), from = before[count] ?? Infinity;
        for (const b of whole.branches) {
            let foot = b;
            while (foot.parent >= 0) foot = whole.branches[foot.parent]!;
            expect(left.has(b.id)).toBe(whorlsOf({ ...whole, branches: [foot] })[0]! >= from);
        }
        expect(treeFaults(cut)).toEqual([]);
    }
}, 60_000);

test('the stem, its girth and its stubs stay, and the cut whorls have no living branch', () => {
    for (const whole of trees) {
        const cut = withoutLowWhorls(whole, 3);
        expect(cut.stem).toBe(whole.stem);
        expect(cut.stubs).toBe(whole.stubs);
        expect(cut.dbhM).toBe(whole.dbhM);
        expect(cut.heightM).toBe(whole.heightM);
        const lowest = whorlsOf(cut)[0]!;
        for (const w of cut.whorls) if (w.along < lowest - 1e-6) expect(w.living).toBe(0);
        expect(cut.whorls.filter(w => w.along >= lowest - 1e-6)).toEqual(whole.whorls.filter(w => w.along >= lowest - 1e-6));
    }
});

test('the crown begins no lower than before, at a whorl with a living branch', () => {
    for (const whole of trees) for (const count of [1, 3, 8]) {
        const cut = withoutLowWhorls(whole, count), living = whorlsOf({ ...cut, branches: cut.branches.filter(b => b.died === undefined) });
        expect(cut.crownFromM!).toBeGreaterThanOrEqual(whole.crownFromM!);
        expect(living).toContain(cut.crownFromM!);
    }
});

test('more whorls than the tree has: a bare stem with no crown', () => {
    const cut = withoutLowWhorls(trees[2]!, 1000);
    expect(cut.branches).toEqual([]);
    expect(cut.crownFromM).toBeUndefined();
    expect(cut.whorls.every(w => w.living === 0)).toBe(true);
    expect(treeFaults(cut)).toEqual([]);
});
