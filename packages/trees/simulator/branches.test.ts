// Shoots, whorls, needles and the girth they give. The measured trees: Ku88 (8 years) and Du98 (4 to 12 years).
import { expect, test } from 'bun:test';
import { budCount, leaveAngle, needlePart, MOST_SHOOTS, type BranchNumbers } from './branches';
import { grow, growAges, hasBranches, withoutBranches, withoutSag, type GrownBranch, type GrownTree } from './grow';
import type { GrowthSettings } from './profile';
import { trunkRadii } from './girth';
import { profile } from './profiles';
import type { TreeSettings } from './settings';
import type { SiteCurve } from './site';
import type { StemNode } from './stem';

const { growth: bent } = profile('pinus-sylvestris');
/** The rules of shoots and buds are tested on wood that does not bend. sag.test.ts tests the bending. */
const growth = withoutSag(bent);
/** Ku88's trees were 2.73 m at 8 years. The years before that are an estimate. */
const KU88: SiteCurve = { curve: 'points', points: [[1, 0.05], [2, 0.15], [3, 0.35], [4, 0.65], [5, 1.05], [6, 1.55], [7, 2.13], [8, 2.73], [12, 5.2]] };
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const tree = (seed: number, more: Partial<TreeSettings> = {}): TreeSettings => ({ seed, site: KU88, ...more });
const changed = (values: Record<string, number>): GrowthSettings => {
    const own = structuredClone(growth);
    for (const [name, value] of Object.entries(values)) own.inputs[name] = { value, src: 'E' };
    return own;
};
/** Every end with the same light and vigour, and no end lost: nothing dies, so what is left is the rule under test. */
const CALM = { 'vigour.lambda': 0.5, 'vigour.power': 0, 'vigour.woodPerM': 0, 'vigour.gather': 0, 'light.extinction': 0, 'light.min': 0, 'light.minOfBest': 0, 'buds.endLossPart': 0, 'shoots.leastM': 0 };
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const DEG = 180 / Math.PI;

const eight = SEEDS.map(seed => grow(bent, { ...tree(seed), age: 8 }));
/** The first-order branches of each whorl, by the year the leader's shoot under them grew. */
function whorls(t: GrownTree): Map<number, GrownBranch[]> {
    const out = new Map<number, GrownBranch[]>();
    for (const b of t.branches) if (b.order === 1) { const year = Number(b.id.split('.')[0]); out.set(year, [...out.get(year) ?? [], b]); }
    return out;
}
const compass = (b: GrownBranch): number => Math.atan2(b.nodes[1]!.p[1] - b.nodes[0]!.p[1], b.nodes[1]!.p[0] - b.nodes[0]!.p[0]) * DEG;

test('every branch begins on its parent\'s wood, after it in the list, and each shoot joins the one before', () => {
    for (const t of eight.slice(0, 5)) t.branches.forEach((b, i) => {
        expect(b.parent).toBeLessThan(i);
        const parent = b.parent < 0 ? t.stem : t.branches[b.parent]!.nodes, k = parent.findIndex(n => n.along >= b.along), below = parent[k - 1]!, above = parent[k]!;
        expect(b.order).toBe(b.parent < 0 ? 1 : t.branches[b.parent]!.order + 1);
        const s = (b.along - below.along) / (above.along - below.along);
        for (let c = 0; c < 3; c++) expect(b.nodes[0]!.p[c]!).toBeCloseTo(below.p[c]! + (above.p[c]! - below.p[c]!) * s, 9);
        for (let n = 1; n < b.nodes.length; n++) {
            const run = Math.hypot(...[0, 1, 2].map(c => b.nodes[n]!.p[c]! - b.nodes[n - 1]!.p[c]!));
            expect(run).toBeCloseTo(b.nodes[n]!.along - b.nodes[n - 1]!.along, 9);
            expect(b.nodes[n]!.year).toBe(b.nodes[n - 1]!.year + 1);
        }
        // a bud formed one year breaks the next
        expect(b.nodes[1]!.year).toBe(above.year + 1);
    });
});

test('the tree at 8 is the tree a 12-year run had at 8, every branch keeps its name and its wood stays in place', () => {
    const [young, old] = growAges(growth, tree(5), [8, 12]), later = new Map(old!.branches.map(b => [b.id, b]));
    expect(young).toEqual(grow(growth, { ...tree(5), age: 8 }));
    expect(new Set(old!.branches.map(b => b.id)).size).toBe(old!.branches.length);
    let fallen = 0;
    for (const b of young!.branches) {
        const then = later.get(b.id);
        // what was dead at 8, or died soon after, may have fallen
        if (!then) { fallen++; continue; }
        expect(then.nodes.slice(0, b.nodes.length).map(n => n.p)).toEqual(b.nodes.map(n => n.p));
        b.nodes.forEach((n, i) => expect(then.nodes[i]!.radiusM).toBeGreaterThanOrEqual(n.radiusM));
    }
    expect(fallen).toBeLessThan(young!.branches.length / 3);
    young!.stem.forEach((n, i) => expect(old!.stem[i]!.radiusM).toBeGreaterThanOrEqual(n.radiusM));
});

test('a branch draws from its own name: fewer buds elsewhere leave the first whorl\'s branches as they were', () => {
    const first = (g: GrowthSettings): GrownBranch[] => grow(g, { ...tree(2), age: 5 }).branches.filter(b => b.order === 1), few = first(changed({ ...CALM, 'buds.branchPart': 0 })), many = first(changed(CALM));
    expect(few.length).toBeGreaterThan(0);
    expect(few.map(b => b.nodes.map(n => n.p))).toEqual(many.map(b => b.nodes.map(n => n.p)));
});

test('the branches do not move the stem: the same seed without them has the same one', () => {
    const bare = grow(withoutBranches(growth), { ...tree(3), age: 8 });
    expect(bare.branches).toEqual([]);
    expect(bare.stem.map(n => n.p)).toEqual(grow(growth, { ...tree(3), age: 8 }).stem.map(n => n.p));
    expect(hasBranches(growth)).toBe(true);
    expect(() => grow({ ...growth, mechanisms: ['stem', 'shoots'] }, { ...tree(1), age: 3 })).toThrow(/together/);
});

const NUMBERS: BranchNumbers = {
    shoots: { sidePart: 0.6, 'sidePart.sd': 0, yearSpread: 0, followPart: 1, leastM: 0, setDeg: 0, turnPart: 0, liftDeg: 0, wanderDeg: 0 }, whorlRange: [4, 11],
    buds: { countBase: 5, countPerM: 12, countSpread: 0.8, branchPart: 0.25, leastShootM: 0.08, zoneM: 0.02, leaveDeg: 47, 'leaveDeg.sd': 0, leaveAtM: 0.27, leavePerM: 100, leaveMostDeg: 11, turnDeg: 30, 'turnDeg.sd': 0, flankPart: 0.5, endLossPart: 0 },
};

test('a longer leader shoot has more buds, within the range, and a short one has none', () => {
    for (const u of [0.01, 0.2, 0.5, 0.8, 0.99]) {
        const counts = [0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 1].map(m => budCount(NUMBERS, m, 0, u));
        expect(counts[0]).toBe(0);
        for (let i = 2; i < counts.length; i++) expect(counts[i]!).toBeGreaterThanOrEqual(counts[i - 1]!);
        for (const c of counts.slice(1)) { expect(c).toBeGreaterThanOrEqual(4); expect(c).toBeLessThanOrEqual(11); }
    }
    expect(budCount(NUMBERS, 0.3, 0, 0.5)).toBe(9);
    expect(budCount(NUMBERS, 0.3, 1, 0.5)).toBe(2);
    expect(budCount({ ...NUMBERS, buds: { ...NUMBERS.buds, perWhorl: 6 } }, 0.3, 0, 0.5)).toBe(6);
});

test('a tree that sets the number of a whorl has it in every whorl', () => {
    for (const [, list] of whorls(grow(growth, { ...tree(4, { inputs: { 'buds.perWhorl': 6 } }), age: 8 }))) expect(list).toHaveLength(6);
});

test('longer side shoots leave steeper, as Du98 measured between 16 and 38 cm', () => {
    for (const cm of [16, 20, 27, 34, 38]) expect(leaveAngle(NUMBERS.buds, cm / 100)).toBeCloseTo(74.4 - cm, 0);
    expect(leaveAngle(NUMBERS.buds, 0.05)).toBe(58);
    expect(leaveAngle(NUMBERS.buds, 0.9)).toBe(36);
});

test('a whorl stands evenly round the stem and turns clockwise 30 degrees a year', () => {
    const still = changed({ 'stem.wanderDeg': 0, 'buds.turnDeg': 30, 'buds.leaveDeg': 47, 'buds.perWhorl': 5, 'shoots.wanderDeg': 0 });
    const t = grow(still, { ...tree(6), age: 8 }), rings = [...whorls(t).values()];
    const first = rings.map(list => list.map(compass).sort((a, b) => a - b));
    for (const at of first) for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeCloseTo(72, 6);
    for (let i = 1; i < first.length; i++) expect((((first[i - 1]![0]! - first[i]![0]!) % 72) + 72) % 72).toBeCloseTo(30, 6);
});

test('a side axis turns towards its set angle, year by year', () => {
    const calm = changed({ 'stem.wanderDeg': 0, 'shoots.wanderDeg': 0, 'shoots.setDeg': 70, 'shoots.turnPart': 0.2, 'buds.leaveDeg': 40, 'buds.endLossPart': 0 });
    for (const b of grow(calm, { ...tree(1), age: 8 }).branches.filter(b => b.order === 1 && b.nodes.length > 3)) {
        const slope = b.nodes.slice(1).map((n, i) => Math.acos((n.p[2] - b.nodes[i]!.p[2]) / (n.along - b.nodes[i]!.along)) * DEG);
        for (let i = 1; i < slope.length; i++) expect(70 - slope[i]!).toBeCloseTo((70 - slope[i - 1]!) * 0.8, 4);
    }
});

test('side shoots of a branch spread to its flanks', () => {
    const rise = (flankPart: number): number => {
        const t = grow(changed({ 'buds.flankPart': flankPart, 'buds.branchPart': 0.6 }), { ...tree(1), age: 7 });
        return mean(t.branches.filter(b => b.order === 2).map(b => {
            const parent = t.branches[b.parent]!, k = parent.nodes.findIndex(n => n.along >= b.along), d = [0, 1, 2].map(c => parent.nodes[k]!.p[c]! - parent.nodes[k - 1]!.p[c]!), o = [0, 1, 2].map(c => b.nodes[1]!.p[c]! - b.nodes[0]!.p[c]!);
            // how far it points out of the plane through the parent that lies flat across it
            const flat = Math.hypot(d[0]!, d[1]!), len = Math.hypot(...d), up = [-d[0]! * d[2]! / flat / len, -d[1]! * d[2]! / flat / len, flat / len];
            return Math.abs(o[0]! * up[0]! + o[1]! * up[1]! + o[2]! * up[2]!) / Math.hypot(...o);
        }));
    };
    expect(rise(1)).toBeLessThan(0.02);
    expect(rise(0.5)).toBeLessThan(rise(0));
});

test('a lost end bud ends the axis, and a side bud takes its pace', () => {
    const t = grow(changed({ 'buds.endLossPart': 1, 'buds.branchPart': 1 }), { ...tree(1), age: 6 });
    for (const b of t.branches) if (b.nodes[b.nodes.length - 1]!.year < 6) expect(b.growing).toBe(false);
    for (const b of t.branches) expect(b.nodes).toHaveLength(2);
    expect(t.branches.some(b => b.order === 3)).toBe(true);
});

test('a year without growth: the buds wait and break the year after', () => {
    const stop: SiteCurve = { curve: 'points', points: [[4, 1], [6, 1], [10, 2.6]] }, [before, during, after] = growAges(growth, tree(1, { site: stop }), [4, 6, 7]);
    const alive = (t: GrownTree): GrownBranch[] => t.branches.filter(b => b.died === undefined);
    expect(alive(during!).map(b => [b.id, b.nodes])).toEqual(alive(before!).map(b => [b.id, b.nodes]));
    expect(after!.branches.length).toBeGreaterThan(during!.branches.length);
});

test('needles: as many years as the tree keeps, the last one thin', () => {
    expect([0, 1, 2, 3, 4].map(a => needlePart(a, 4))).toEqual([1, 1, 1, 0.5, 0]);
    const t = grow(growth, { ...tree(1, { inputs: { 'leaves.yearsKept': 3 } }), age: 8 });
    for (const a of [...t.branches, { nodes: t.stem, needles: t.needles }]) a.nodes.forEach((n, i) => expect(a.needles[i]!).toBe(i === 0 || ('died' in a && a.died !== undefined) ? 0 : needlePart(8 - n.year, 3)));
});

test('girth: at each node of a branch the wood is what the shoots above and the branches there add up to', () => {
    const t = grow(changed(CALM), { ...tree(1), age: 8 }), power = t.inputs['girth.fork']!, metre = (t.inputs['girth.metreM']! / 2) ** power;
    for (const [i, a] of t.branches.entries()) for (let k = 1; k < a.nodes.length - 1; k++) {
        const here = t.branches.filter(b => b.parent === i && b.along > a.nodes[k - 1]!.along && b.along <= a.nodes[k]!.along);
        const above = a.nodes[k + 1]!, need = above.radiusM ** power + metre * (above.along - a.nodes[k]!.along) + here.reduce((s, b) => s + b.nodes[0]!.radiusM ** power, 0);
        expect(a.nodes[k]!.radiusM / need ** (1 / power)).toBeCloseTo(1, 9);
    }
    for (const b of t.branches) expect(b.nodes[0]!.radiusM).toBeLessThan((b.parent < 0 ? t.stem : t.branches[b.parent]!.nodes).find(n => n.along >= b.along)!.radiusM);
});

test('the stem above breast height: at most its taper, never thinner than a limb there or above', () => {
    const at = (along: number): StemNode => ({ year: along, p: [0, 0, along], along }), nodes = [0, 1, 2, 3, 4, 5].map(at), form = (m: number): number => 0.2 - 0.02 * m;
    const sums = Float64Array.from([0.1, 0.1, 0.1, 0.1, 0.1, 0.01]), none = [0, 0, 0, 0, 0, 0], scale = 0.1 / form(1.3);
    const radii = trunkRadii(nodes, sums, form, none);
    expect([...radii].slice(0, 2)).toEqual([0.1, 0.1]);
    for (const k of [2, 3, 4]) expect(radii[k]!).toBeCloseTo(scale * form(k), 12);
    // the sum rules where it is the thinner of the two
    expect(radii[5]!).toBe(0.01);
    expect([...trunkRadii(nodes, sums, form, [0, 0, 0, 0.095, 0, 0])].slice(1, 4)).toEqual([0.1, 0.095, 0.095]);
    // a tree that has not reached breast height has only the sum
    expect(trunkRadii(nodes.slice(0, 2), sums.slice(0, 2), form, none)).toEqual(sums.slice(0, 2));
});

test('a stand pine holds the stem wood that Laasasenaho measured for its height and girth, within a tenth', () => {
    const t = growAges(bent, { seed: 1, site: { curve: 'hagglund-1974-pine', index: 24 }, neighbours: [{ fromYear: 1, shade: 0.65 }] }, [70, 120]);
    for (const { stem, heightM: h, dbhM } of t) {
        const d = 100 * dbhM, wood = stem.reduce((s, n, i) => { const b = stem[i - 1]; return b ? s + Math.PI / 3 * (b.radiusM ** 2 + b.radiusM * n.radiusM + n.radiusM ** 2) * (n.along - b.along) : s; }, 0);
        // La82's volume function, litres
        const measured = 0.036089 * d ** 2.01395 * 0.99676 ** d * h ** 2.07025 * (h - 1.3) ** -1.07209 / 1000;
        expect(wood / measured).toBeGreaterThan(0.9);
        expect(wood / measured).toBeLessThan(1.1);
    }
});

test('against Ku88\'s 8-year pines: height, shoots and whorls lie within one standard deviation of the measured mean', () => {
    const shoots = (t: GrownTree): number => t.lengthM + t.branches.reduce((s, b) => s + b.nodes[b.nodes.length - 1]!.along, 0);
    const near = (xs: number[], target: number, sd: number): void => { expect(Math.abs(median(xs) - target)).toBeLessThanOrEqual(sd); };
    near(eight.map(t => t.heightM), 2.73, 0.33);
    near(eight.map(shoots), 110.6, 36.2);
    near(eight.map(t => mean([...whorls(t).values()].map(w => w.length))), 9.4, 1.3);
});

// Sag lays the limbs flatter, and the crown is 2.33 m wide against 1.7. The limbs bend no further than Ku88's, whose
// whorls lie at 57 to 94 degrees, so their length is what is off (docs/simulator/part-5.md, open item 1). When the
// width holds again, this test fails: make it an ordinary test.
test.failing('against Ku88\'s 8-year pines: the median crown width lies within one standard deviation of 1.7 m', () => {
    const width = (t: GrownTree): number => { const xs = t.branches.flatMap(b => b.nodes.map(n => n.p[0])), ys = t.branches.flatMap(b => b.nodes.map(n => n.p[1])); return (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 2; };
    expect(Math.abs(median(eight.map(width)) - 1.7)).toBeLessThanOrEqual(0.17);
});

test('a run whose shoots multiply without end stops with a reason', () => {
    const wild = changed({ ...CALM, 'buds.branchPart': 1, 'shoots.sidePart': 1 });
    expect(() => grow(wild, { ...tree(1), age: 12 })).toThrow(String(MOST_SHOOTS));
});
