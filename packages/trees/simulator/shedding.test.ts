// Death, dead wood, stubs and breaks, and what must hold for every grown tree: open, in a stand and at its edge.
import { expect, test } from 'bun:test';
import type { Axis } from './branches';
import { grow, growAges, startTree, type GrownBranch, type GrownTree } from './grow';
import { profile } from './profiles';
import type { TreeSettings } from './settings';
import { crownNode } from './shedding';

const { growth } = profile('pinus-sylvestris');
const site = { curve: 'hagglund-1974-pine', index: 24 } as const;
const CONTEXTS: Record<string, Partial<TreeSettings>> = {
    open: {},
    stand: { neighbours: [{ fromYear: 1, shade: 0.85 }] },
    edge: { neighbours: [{ fromYear: 1, shade: 0.85, towardsDeg: 90, widthDeg: 180 }] },
};
const tree = (seed: number, more: Partial<TreeSettings> = {}): TreeSettings => ({ seed, site, ...more });
const nodesOf = (t: GrownTree, b: GrownBranch) => b.parent < 0 ? t.stem : t.branches[b.parent]!.nodes;
const limbs = (t: GrownTree): GrownBranch[] => t.branches.filter(b => b.order === 1 && b.died === undefined);

/** What holds for any tree, whatever its numbers. */
function sound(t: GrownTree): void {
    const at = new Map(t.branches.map((b, i) => [i, b]));
    expect([...t.stem, ...t.branches.flatMap(b => b.nodes)].every(n => [...n.p, n.along, n.radiusM].every(Number.isFinite) && n.radiusM > 0)).toBe(true);
    expect(new Set(t.branches.map(b => b.id)).size).toBe(t.branches.length);
    let torn = 0, green = 0, orphan = 0;
    t.branches.forEach((b, i) => {
        if (b.parent >= i) orphan++;
        const wood = nodesOf(t, b), k = wood.findIndex(n => n.along >= b.along - 1e-9), hi = wood[k]!, lo = wood[k - 1]!, s = (b.along - lo.along) / (hi.along - lo.along);
        if (Math.hypot(...[0, 1, 2].map(c => b.nodes[0]!.p[c]! - lo.p[c]! - (hi.p[c]! - lo.p[c]!) * s)) > 1e-6) torn++;
        // nothing living hangs on dead wood, and dead wood has no needles
        if (b.died !== undefined && b.needles.some(x => x > 0)) green++;
        if (b.died === undefined && b.parent >= 0 && at.get(b.parent)!.died !== undefined) green++;
    });
    expect({ torn, green, orphan }).toEqual({ torn: 0, green: 0, orphan: 0 });
    for (const s of t.stubs) expect(s.along).toBeLessThanOrEqual(t.lengthM);
}

for (const [name, context] of Object.entries(CONTEXTS)) test(`five 70-year pines, ${name}: whole, finite and connected, no needles on dead wood`, () => {
    for (const seed of [1, 2, 3, 4, 5]) sound(grow(growth, { ...tree(seed, context), age: 70 }));
}, 60_000);

test('a stand lifts the crown, and clearing it gives no dead whorl back', () => {
    for (const seed of [1, 2, 3]) {
        const [at40, at70] = growAges(growth, tree(seed, CONTEXTS.stand), [40, 70]), open = grow(growth, { ...tree(seed), age: 70 });
        const [same, after] = growAges(growth, tree(seed, { neighbours: [{ fromYear: 1, toYear: 40, shade: 0.85 }] }), [40, 70]);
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
    sound(b);
});

test('a broken top: the highest living whorl branch takes the lead, and others rise with it', () => {
    for (const tops of [1, 3]) {
        const run = startTree(growth, tree(6, { damage: [{ type: 'top_break', year: 30, lostM: 2, tops }] }));
        let before = 0;
        for (let y = 0; y < 30; y++) { before = run.now().heightM; run.year(); }
        const broken = run.now();
        sound(broken);
        expect(broken.heightM).toBeLessThan(before);
        for (let y = 0; y < 15; y++) run.year();
        const later = run.now();
        sound(later);
        expect(later.heightM).toBeGreaterThan(broken.heightM + 2);
    }
});

test('the crown begins at the lowest living whorl, but not at one that stands alone below two empty ones', () => {
    const axis = (parent: number, node: number, died?: number): Pick<Axis, 'parent' | 'from' | 'died' | 'scars'> => ({ parent, from: { node, along: node }, scars: new Map(), ...(died === undefined ? {} : { died }) });
    const stem = (...scars: number[]) => ({ ...axis(-1, 0), scars: new Map(scars.map(k => [k, 1])) });
    expect(crownNode([stem()])).toBeUndefined();
    expect(crownNode([stem(), axis(0, 3), axis(0, 4), axis(0, 5)])).toBe(3);
    expect(crownNode([stem(4), axis(0, 3), axis(0, 5)])).toBe(3);
    expect(crownNode([stem(3), axis(0, 2), axis(0, 4, 20), axis(0, 5)])).toBe(5);
    // shoots too short for a whorl do not count as empty ones
    expect(crownNode([stem(), axis(0, 2), axis(0, 9)])).toBe(2);
});
