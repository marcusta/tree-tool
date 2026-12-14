// Death, dead wood, stubs and breaks, and what must hold for every grown tree: open, in a stand and at its edge.
import { expect, test } from 'bun:test';
import { branchYear, crownVigour, startBranches, type Axis, type Branches } from './branches';
import { grow, growAges, startTree, type GrownBranch, type GrownTree } from './grow';
import { profile } from './profiles';
import { stream, type TreeSettings } from './settings';
import { crownNode } from './shedding';
import { treeFaults } from './sound';
import { startStem, stemYear, type StemNumbers } from './stem';

const { growth } = profile('pinus-sylvestris');
const site = { curve: 'hagglund-1974-pine', index: 24 } as const;
const CONTEXTS: Record<string, Partial<TreeSettings>> = {
    open: {},
    stand: { neighbours: [{ fromYear: 1, shade: 0.65 }] },
    edge: { neighbours: [{ fromYear: 1, shade: 0.65, towardsDeg: 90, widthDeg: 180 }] },
};
const tree = (seed: number, more: Partial<TreeSettings> = {}): TreeSettings => ({ seed, site, ...more });
const limbs = (t: GrownTree): GrownBranch[] => t.branches.filter(b => b.order === 1 && b.died === undefined);

for (const [name, context] of Object.entries(CONTEXTS)) test(`five 70-year pines, ${name}: whole, finite and connected, no needles on dead wood`, () => {
    for (const seed of [1, 2, 3, 4, 5]) expect(treeFaults(grow(growth, { ...tree(seed, context), age: 70 }))).toEqual([]);
}, 60_000);

test('a stand lifts the crown, and clearing it gives no dead whorl back', () => {
    for (const seed of [1, 2, 3]) {
        const [at40, at70] = growAges(growth, tree(seed, CONTEXTS.stand), [40, 70]), open = grow(growth, { ...tree(seed), age: 70 });
        const [same, after] = growAges(growth, tree(seed, { neighbours: [{ fromYear: 1, toYear: 40, shade: 0.65 }] }), [40, 70]);
        expect(same).toEqual(at40!);
        expect(at70!.crownFromM!).toBeGreaterThan(open.crownFromM! + 3);
        expect(limbs(after!).length).toBeGreaterThan(limbs(at70!).length);
        const lowest = (t: GrownTree): number => Math.min(...limbs(t).map(b => b.along));
        expect(lowest(after!)).toBeGreaterThanOrEqual(lowest(same!));
        expect(after!.dbhM).toBeGreaterThan(at70!.dbhM);
    }
}, 60_000);

test('one-sided shade: most of the living branch wood is on the open side', () => {
    const wood = [0, 0];
    for (const seed of [1, 2, 3, 4]) for (const b of grow(growth, { ...tree(seed, CONTEXTS.edge), age: 80 }).branches) if (b.died === undefined) for (let i = 1; i < b.nodes.length; i++) {
        const from = b.nodes[i - 1]!, to = b.nodes[i]!;
        wood[from.p[1] + to.p[1] > 0 ? 1 : 0]! += (from.radiusM ** 2 + to.radiusM ** 2) * (to.along - from.along);
    }
    expect(wood[0]! / (wood[0]! + wood[1]!)).toBeGreaterThan(0.7);
}, 60_000);

/** Eight years of a small tree in even light, where the end of axis 1, or of its first side axis, brings in `net` from
 *  the fourth year on. Ends and limbs die after four years of loss. */
function limbWith(net: { own?: number; side?: number }): { branches: Branches; axes: Axis[]; side: number } {
    const stem = startStem(), b = startBranches(stem.nodes, 1), chance = stream(1, 'x'), shoots = { sidePart: 0.6, 'sidePart.sd': 0, yearSpread: 0, followPart: 1, leastM: 0, setDeg: 70, turnPart: 0.2, liftDeg: 0, wanderDeg: 0 };
    const buds = { countBase: 3, countPerM: 0, countSpread: 0, branchPart: 0.5, leastShootM: 0, zoneM: 0, leaveDeg: 50, 'leaveDeg.sd': 0, leaveAtM: 0, leavePerM: 0, leaveMostDeg: 0, turnDeg: 0, 'turnDeg.sd': 0, flankPart: 0, endLossPart: 0 };
    let side = -1;
    for (let y = 1; y <= 8; y++) {
        stemYear(stem, { yearSpread: 0, yearMemory: 0, wanderDeg: 0, turnPart: 0, leanPart: 0, leanMaxDeg: 0 } as StemNumbers, 0.4, undefined, chance, chance);
        side = b.axes.findIndex(a => a.parent === 1);
        const ends = b.axes.map((_, i) => y > 3 && i === 1 ? net.own ?? 1 : y > 3 && i === side ? net.side ?? 1 : 1);
        branchYear(b, { shoots, buds, whorlRange: [0, 9] }, { tips: b.axes.map(() => 1), buds: b.axes.map(a => a.buds.map(() => 1)), net: ends }, 1, 4, 1, 1);
        if (y === 6) expect(b.axes.every(a => a.growing)).toBe(true);
    }
    return { branches: b, axes: b.axes, side };
}
const on = (axes: Axis[], i: number, root: number): boolean => i === root || i > root && on(axes, axes[i]!.parent, root);

test('the way to the stem costs light: an end brings in less the farther out it sits, and the same light gives the same shoot', () => {
    const { branches, axes } = limbWith({}), light = { min: 0.15, minOfBest: 0.4, extinction: 0.4, cellM: 0.25 }, leaves = { yearsKept: 3, areaPerM: 0.2, areaPerShoot: 0.004 };
    const [free, paid] = [0, 0.1].map(woodPerM => crownVigour(branches, light, { lambda: 0.54, power: 1, gather: 0, rivalPart: 0.3, memoryYears: 10, woodPerM }, leaves, [], 9));
    const end = (a: Axis): number => a.nodes[a.nodes.length - 1]!.along, way = (a: Axis): number => a.parent > 0 ? way(axes[a.parent]!) - end(axes[a.parent]!) + a.from.along + end(a) : end(a);
    expect(paid!.tips).toEqual(free!.tips);
    expect(paid!.buds).toEqual(free!.buds);
    expect(paid!.net[0]).toBe(free!.net[0]!);
    expect(axes.some(a => a.parent > 1)).toBe(true);
    for (let i = 1; i < axes.length; i++) expect(free!.net[i]! - paid!.net[i]!).toBeCloseTo(0.1 * way(axes[i]!), 9);
});

test('a limb that brings in less than it costs, with all that lives on it, dies whole after `yearsToDeath` years', () => {
    expect(limbWith({}).axes.every(a => a.growing)).toBe(true);
    const { axes } = limbWith({ own: -1000 });
    expect(axes.filter((_, i) => on(axes, i, 1)).length).toBeGreaterThan(3);
    axes.forEach((a, i) => expect(a.growing).toBe(!on(axes, i, 1)));
});

test('a limb sheds the part that does not pay, and what is left lives on', () => {
    const { axes, side } = limbWith({ side: -1000 });
    expect(axes.filter((_, i) => on(axes, i, 1) && !on(axes, i, side)).length).toBeGreaterThan(3);
    axes.forEach((a, i) => expect(a.growing).toBe(!on(axes, i, side)));
});

test('an end that does not pay lives on when the rest of its limb pays for it', () => {
    expect(limbWith({ own: -0.5 }).axes.every(a => a.growing)).toBe(true);
});

test('the stem never gets thinner, through shedding and a broken limb', () => {
    const run = startTree(growth, tree(3, { ...CONTEXTS.stand, damage: [{ type: 'limb_break', year: 30, count: 3 }] }));
    let before: number[] = [];
    for (let y = 1; y <= 45; y++) {
        run.year();
        const now = run.now().stem.map(n => n.radiusM);
        before.forEach((r, i) => expect(now[i]!).toBeGreaterThanOrEqual(r - 1e-12));
        before = now;
    }
});

test('dead branches stay some years and then fall; the stem grows over the stubs', () => {
    const run = startTree(growth, tree(2, CONTEXTS.stand)), died = new Map<string, number>(), stayed: number[] = [], stubs = new Map<string, number>();
    let standing = new Set<string>(), grownOver = 0;
    for (let y = 1; y <= 90; y++) {
        run.year();
        const t = run.now(), ids = new Set(t.branches.map(b => b.id));
        for (const id of standing) if (!ids.has(id)) stayed.push(y - died.get(id)!);
        for (const b of t.branches) if (b.order === 1 && b.died !== undefined) died.set(b.id, b.died);
        standing = new Set(t.branches.filter(b => b.order === 1 && b.died !== undefined).map(b => b.id));
        const keys = new Set(t.stubs.map(s => `${s.along}`));
        for (const k of stubs.keys()) if (!keys.has(k)) { grownOver++; stubs.delete(k); }
        for (const k of keys) stubs.set(k, y);
    }
    expect(stayed.length).toBeGreaterThan(50);
    expect(Math.min(...stayed)).toBeGreaterThanOrEqual(1);
    // 8 years at 2 cm, at most twice that, and a spread of 0.3
    expect(Math.max(...stayed)).toBeLessThanOrEqual(8 * 2 * 2);
    expect(grownOver).toBeGreaterThan(10);
});

test('a limb break takes the thickest living limbs on its side and nothing else', () => {
    const plain = startTree(growth, tree(4)), hit = startTree(growth, tree(4, { damage: [{ type: 'limb_break', year: 30, count: 3, towardsDeg: -90 }] }));
    for (let y = 0; y < 30; y++) { plain.year(); hit.year(); }
    const a = plain.now(), b = hit.now(), left = new Set(b.branches.map(x => x.id)), lost = a.branches.filter(x => x.order === 1 && !left.has(x.id));
    expect(lost).toHaveLength(3);
    const south = (x: GrownBranch): boolean => x.nodes[1]!.p[1] < x.nodes[0]!.p[1], thin = Math.min(...lost.map(x => x.nodes[0]!.radiusM));
    for (const x of lost) expect(south(x)).toBe(true);
    for (const x of limbs(b)) if (south(x)) expect(x.nodes[0]!.radiusM).toBeLessThanOrEqual(thin);
    expect(b.stubs.length).toBe(a.stubs.length + 3);
    expect(treeFaults(b)).toEqual([]);
});

test('a broken top: the highest living whorl branch takes the lead, and others rise with it', () => {
    for (const tops of [1, 3]) {
        const run = startTree(growth, tree(6, { damage: [{ type: 'top_break', year: 30, lostM: 2, tops }] }));
        let before = 0;
        for (let y = 0; y < 30; y++) { before = run.now().heightM; run.year(); }
        const broken = run.now();
        expect(treeFaults(broken)).toEqual([]);
        expect(broken.heightM).toBeLessThan(before);
        for (let y = 0; y < 15; y++) run.year();
        const later = run.now();
        expect(treeFaults(later)).toEqual([]);
        expect(later.heightM).toBeGreaterThan(broken.heightM + 2);
    }
});

test('the crown begins at the lowest living whorl, but not at stragglers with a twentieth of the living ends', () => {
    const axis = (parent: number, node: number, living = true): Pick<Axis, 'parent' | 'from' | 'died' | 'growing'> => ({ parent, from: { node, along: node }, growing: living, ...(living ? {} : { died: 20 }) });
    const stem = axis(-1, 0), limbs = (...at: number[]) => at.map(k => axis(0, k));
    expect(crownNode([stem])).toBeUndefined();
    expect(crownNode([stem, axis(0, 3, false)])).toBeUndefined();
    expect(crownNode([stem, ...limbs(3, 4, 5)])).toBe(3);
    expect(crownNode([stem, axis(0, 2, false), ...limbs(4, 5)])).toBe(4);
    // one end of 21 below the rest is a straggler, one of 11 is not
    expect(crownNode([stem, ...limbs(1), ...limbs(...Array(20).fill(8))])).toBe(8);
    expect(crownNode([stem, ...limbs(1), ...limbs(...Array(10).fill(8))])).toBe(1);
    // a low limb counts by all that lives on it
    expect(crownNode([stem, ...limbs(1), ...Array(9).fill(0).map(() => axis(1, 1)), ...limbs(...Array(20).fill(8))])).toBe(1);
});
