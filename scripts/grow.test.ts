// The experiment tool: its options, what it refuses, and the sheet.
import { expect, test } from 'bun:test';
import { growAges, withoutBranches } from '../packages/trees/simulator/grow';
import { profile } from '../packages/trees/simulator/profiles';
import { readOptions, readTree, readVary, withTrial } from './grow';
import { report } from './grow/check';
import { STANDS } from './grow/contexts';
import { BRANCH_MEASURES, measure, quantile, thickestLimb, woodTowards } from './grow/measure';
import { growAll, growJob, type Done } from './grow/pool';
import { checkRecipe, judge, readRecipe, recipeTree, type Recipe } from './grow/recipe';
import { drawSheet } from './grow/sheet';

const pine = profile('pinus-sylvestris'), bare = withoutBranches(pine.growth);

test('options: repeated ones are kept, unknown ones and missing values are refused', () => {
    expect(readOptions('try', ['--vary', 'a=1', '--vary', 'b=2', '--planted'])).toEqual({ vary: ['a=1', 'b=2'], planted: ['yes'] });
    expect(readOptions('sheet', ['--above', '--no-needles', '--wide', '0.8', '--bare'])).toEqual({ above: ['yes'], 'no-needles': ['yes'], wide: ['0.8'], bare: ['yes'] });
    expect(() => readOptions('try', ['--ages', '20'])).toThrow(/'--ages' is not an option of try/);
    expect(() => readOptions('sheet', ['--count'])).toThrow(/--count needs a value/);
});

test('the tree\'s settings: site, light by year, numbers of its own', () => {
    const t = readTree(readOptions('try', ['--site', '20', '--light', '90:0.8@30', '--light', '0:0.5', '--set', 'stem.leanPart=0.5']));
    expect(t).toEqual({
        site: { curve: 'hagglund-1974-pine', index: 20, regeneration: 'natural' }, inputs: { 'stem.leanPart': 0.5 },
        light: [{ fromYear: 1, towardsDeg: 0, asymmetry: 0.5 }, { fromYear: 30, towardsDeg: 90, asymmetry: 0.8 }],
    });
    expect(() => readTree({ light: ['90:2'] })).toThrow(/outside 0 to 1/);
});

test('--vary: steps from low to high, a list, and nothing outside the profile\'s range', () => {
    expect(readVary('stem.leanPart=0.2..0.6', 3, pine).map(t => t.value)).toEqual([0.2, 0.4, 0.6]);
    expect(readVary('site.index=16,24', 3, pine).map(t => t.value)).toEqual([16, 24]);
    expect(() => readVary('stem.leanPart=0.2..0.9', 3, pine)).toThrow(/stem\.leanPart/);
    expect(() => readVary('stem.nothing=1', 3, pine)).toThrow(/stem\.nothing/);
    expect(withTrial(readTree({}), { name: 'site.index', value: 16 }).site).toMatchObject({ index: 16 });
});

test('measures of a straight stem, and quantiles', () => {
    const t = growAges(bare, { seed: 1, site: { curve: 'points', points: [[10, 10]] }, inputs: { 'stem.wanderDeg': 0.2 } }, [10])[0]!, m = measure(t);
    expect(m.heightM).toBeCloseTo(t.heightM, 9);
    expect(m.halfCm!).toBeLessThan(m.dbhCm!);
    expect(m.bowM!).toBeLessThan(0.2);
    for (const name of BRANCH_MEASURES) expect(m).not.toHaveProperty(name);
    expect([0, 0.5, 1].map(q => quantile([4, 1, 3, 2], q))).toEqual([1, 2.5, 4]);
});

test('a sheet: every tree is drawn at the scale, with its stem as wide as it grew', () => {
    const site = { curve: 'hagglund-1974-pine', index: 24 } as const, trees = [1, 2].map(seed => ({ seed, tree: growAges(bare, { seed, site }, [70])[0]! }));
    const pic = drawSheet(pine.growth, trees, { toM: 25, px: 1000 });
    // brown pixels in the row at breast height: the two diameters, at 40 pixels a metre
    const y = Math.round(1000 - 1.3 * 40), row = Array.from({ length: pic.w }, (_, x) => pic.ch[0]!.d[y * pic.w + x]! - pic.ch[2]!.d[y * pic.w + x]!);
    const wide = row.filter(d => d > 0.03).length, grown = trees.reduce((a, t) => a + t.tree.dbhM * 40, 0);
    expect(Math.abs(wide - grown)).toBeLessThan(5);
});

test('measures of the branches: each adds up to what the tree holds', () => {
    const t = growAges(pine.growth, { seed: 1, site: { curve: 'points', points: [[8, 2.7]] }, inputs: { 'buds.perWhorl': 7 } }, [8])[0]!, m = measure(t);
    expect(m.axes).toBe(t.branches.length);
    expect(m.perWhorl).toBe(7);
    expect(m.greenM!).toBeLessThan(m.shootsM!);
    expect(m.leaveDeg!).toBeGreaterThan(30);
    expect(m.leaveDeg!).toBeLessThan(65);
    expect(m.limbPart!).toBeLessThan(1);
});

test('a sheet draws the needles green, and without them only wood', () => {
    const tree = growAges(pine.growth, { seed: 1, site: { curve: 'points', points: [[8, 2.7]] } }, [8])[0]!;
    const green = (needles: boolean, above = false): number => {
        const pic = drawSheet(pine.growth, [{ seed: 1, tree }], { px: 300, wideM: 2, needles, above, toM: 3 });
        return pic.ch[1]!.d.filter((g, i) => g > pic.ch[0]!.d[i]! + 0.05 && g > pic.ch[2]!.d[i]! + 0.05).length / (300 * 300);
    };
    expect(green(true)).toBeGreaterThan(0.04);
    expect(green(true, true)).toBeGreaterThan(0.04);
    expect(green(false)).toBe(0);
    expect(() => drawSheet(pine.growth, [{ seed: 1, tree }], { above: true })).toThrow(/width/);
});

test('neighbours and damage: contexts, sides, years, and what is refused', () => {
    expect(readTree({ context: ['edge'] }).neighbours).toEqual(STANDS.edge.neighbours!);
    expect(readTree({ neighbours: ['0.85', '0.6:90', '0.7:-90/120@20-50'] }).neighbours).toEqual([
        { fromYear: 1, shade: 0.85 }, { fromYear: 1, shade: 0.6, towardsDeg: 90 }, { fromYear: 20, toYear: 50, shade: 0.7, towardsDeg: -90, widthDeg: 120 },
    ]);
    expect(readTree({ 'limb-break': ['30:3:90'], 'top-break': ['40:2.5:3', '60:1'] }).damage).toEqual([
        { type: 'limb_break', year: 30, count: 3, towardsDeg: 90 }, { type: 'top_break', year: 40, lostM: 2.5, tops: 3 }, { type: 'top_break', year: 60, lostM: 1 },
    ]);
    expect(readTree({ context: ['open'] })).not.toHaveProperty('neighbours');
    expect(() => readTree({ context: ['forest'] })).toThrow(/not one of open, stand, edge, released/);
    expect(() => readTree({ neighbours: ['1.2'] })).toThrow(/outside 0 to 1/);
    expect(() => readTree({ 'limb-break': ['30'] })).toThrow(/<year>:<limbs>/);
});

test('the workers grow the same trees as the main thread, in the order asked for', async () => {
    const site = { curve: 'hagglund-1974-pine', index: 24 } as const, jobs = [5, 3, 4, 1].map(seed => ({ growth: pine.growth, tree: { seed, site }, ages: [12, 20], towardsDeg: 90 }));
    const plain = (done: Done[]) => done.map(d => d.ages);
    expect(plain(await growAll(jobs))).toEqual(plain(jobs.map(growJob)));
});

test('limb wood: the two halves add up, and the thickest limb is one of the tree\'s', () => {
    const t = growAges(pine.growth, { seed: 2, site: { curve: 'hagglund-1974-pine', index: 24 } }, [30])[0]!, m = measure(t), limb = thickestLimb(t)!;
    expect(woodTowards(t, 40) + woodTowards(t, 220)).toBeCloseTo(1, 6);
    expect(m.heavySide!).toBeGreaterThanOrEqual(0.5);
    expect(m.limbPart).toBe(limb.ofStem);
    expect(m.limbPart!).toBeLessThanOrEqual(m.forkPart!);
});

test('a recipe: each seed draws its own tree within the ranges, the same one every time', () => {
    const r = readRecipe('pine/edge-south'), trees = Array.from({ length: 40 }, (_, i) => recipeTree(r, i + 1));
    expect(recipeTree(r, 7)).toEqual(trees[6]!);
    for (const { tree, age } of trees) {
        const n = tree.neighbours![0]!, d = tree.damage![0]!;
        expect(age >= 90 && age <= 140 && Number.isInteger(age)).toBe(true);
        expect(n).toMatchObject({ fromYear: 1, towardsDeg: 90 });
        expect(n.shade >= 0.6 && n.shade <= 0.9).toBe(true);
        expect(d.year >= 20 && d.year <= 40).toBe(true);
    }
    expect(new Set(trees.map(t => (t.tree.damage![0] as { count: number }).count))).toEqual(new Set([2, 3, 4]));
});

test('a recipe\'s promises: the thickest limb of the whole tree counts, and a tree without limbs keeps none', () => {
    const r = readRecipe('pine/edge-south'), kept = (towardsDeg: number, tipBelowFootM: number) => Object.values(judge(r, { woodTowards: 0.8, thickest: { ofStem: 0.25, tipBelowFootM, towardsDeg } }));
    expect(kept(250, 0.6)).toEqual([true, true, true, true]);
    expect(kept(80, 0.6)).toEqual([true, false, true, true]);
    expect(kept(250, 0.1)).toEqual([true, true, true, false]);
    expect(Object.values(judge(r, {})).some(Boolean)).toBe(false);
});

test('a recipe with faults is refused with all of them', () => {
    const r = structuredClone(readRecipe('pine/edge-south')) as Recipe;
    r.tree.neighbours![0]!.side = 'left'; r.tree.neighbours![0]!.shade = [0.9, 0.6]; (r.tree as unknown as Record<string, unknown>).height = 3;
    expect(() => checkRecipe(r)).toThrow(/unknown field 'height'[^]*side 'left'[^]*shade/);
    expect(() => readRecipe('../secret')).toThrow(/not a recipe's name/);
    expect(() => readRecipe('pine/none')).toThrow(/no recipe/);
});

test('check: medians against ranges; only faults and approved numbers block', () => {
    const at = (footWidth: number, living: number, faults: string[] = []): Done => ({ ms: 1, ages: [40, 70].map((age, i) => ({ age, measures: { limbs: 1, limbPart: 0.4, liveCrownRatio: 0.86 }, inputs: {}, whorls: [{ year: 10, along: 1, born: 5, living: i ? living : 0 }], faults, footWidth })) });
    const good = report(pine, { open: [at(1.2, 0), at(1.3, 0), at(1.4, 0)] }, [1, 2, 3]), row = (name: string) => good.rows.find(x => x.target === name)!;
    expect(good.blocks).toEqual([]);
    expect(row('footWidth')).toMatchObject({ median: 1.3, low: { x: 1.2, seed: 1 }, high: { x: 1.4, seed: 3 }, verdict: 'in range' });
    // outside its range, but nobody has approved the range
    expect(row('limbPart')).toMatchObject({ verdict: 'above' });
    expect(row('oldLimbDeg')).toMatchObject({ verdict: 'not measured' });
    expect(good.forks).toHaveLength(6);
    expect(report(pine, { open: [at(1.6, 0)] }, [1]).blocks[0]).toMatch(/footWidth open 40 years: 1\.600 is above/);
    expect(report(pine, { open: [at(1.3, 2)] }, [1]).blocks[0]).toMatch(/whorl of year 10 lives again/);
    expect(report(pine, { open: [at(1.3, 0, ['two branches share an id'])] }, [1]).blocks).toHaveLength(2);
    expect(report(pine, { open: [at(1.3, 0)] }, [1], { 'footWidth open 40': 1.2 }).blocks[0]).toMatch(/went from 1\.2 to 1\.300/);
});

test('a sheet draws dead wood and stubs grey', () => {
    const tree = growAges(pine.growth, { seed: 1, site: { curve: 'hagglund-1974-pine', index: 24 }, ...STANDS.stand }, [40])[0]!;
    const grey = (t: typeof tree): number => {
        const pic = drawSheet(pine.growth, [{ seed: 1, tree: t }], { px: 500, fromM: 5, toM: 11, wideM: 4, needles: false }), [r, g, b] = pic.ch.map(c => c.d) as [Float32Array, Float32Array, Float32Array];
        return r.filter((x, i) => x < 0.6 && x > 0.15 && Math.abs(x - g[i]!) < 0.02 && Math.abs(x - b[i]!) < 0.04).length;
    };
    const none = grey({ ...tree, stubs: [], branches: tree.branches.filter(b => b.died === undefined) });
    expect(grey({ ...tree, stubs: [] })).toBeGreaterThan(none);
    expect(grey({ ...tree, branches: tree.branches.filter(b => b.died === undefined) })).toBeGreaterThan(none);
});
