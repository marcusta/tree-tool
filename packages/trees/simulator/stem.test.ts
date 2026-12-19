// The stem: the site's height curve, the yearly run, the lean and the stem's form.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import pine from '../profiles/pinus-sylvestris.json';
import rauh1 from '../profiles/categories/rauh-1.json';
import sources from '../profiles/sources.json';
import { grow, growAges, startTree, withoutBranches } from './grow';
import { loadProfile } from './profile';
import { profile } from './profiles';
import { treeInputs, type TreeSettings } from './settings';
import { siteHeight, siteNote, type SiteCurve } from './site';

// bare stems: the branches have their own tests in branches.test.ts
const growth = withoutBranches(profile('pinus-sylvestris').growth);
const T24: SiteCurve = { curve: 'hagglund-1974-pine', index: 24 };
const tree = (seed: number, more: Partial<TreeSettings> = {}): TreeSettings => ({ seed, site: T24, ...more });
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
/** The profile with its own numbers changed, past their ranges where a test needs a force turned off. */
const changed = (values: Record<string, number>) => {
    const own = structuredClone(growth);
    for (const [name, value] of Object.entries(values)) own.inputs[name] = { value, src: 'E' };
    return own;
};
const still = changed({ 'stem.yearSpread': 0, 'stem.wanderDeg': 0 });
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

test('Hägglund\'s curve: the height at 100 years is the site index, and it never falls', () => {
    for (const regeneration of ['natural', 'planted'] as const) for (let index = 14; index <= 28; index += 2) {
        const h = siteHeight({ curve: 'hagglund-1974-pine', index, regeneration });
        expect(h(100)).toBeCloseTo(index, 2);
        expect(h(0)).toBe(0);
        for (let age = 1; age <= 160; age++) expect(h(age)).toBeGreaterThan(h(age - 1));
    }
});

test('the years below breast height meet the curve without a jump in pace', () => {
    for (let index = 14; index <= 28; index += 2) {
        const h = siteHeight({ curve: 'hagglund-1974-pine', index }), shoots = Array.from({ length: 40 }, (_, i) => h(i + 1) - h(i)), best = Math.max(...shoots);
        for (let i = 1; i < shoots.length; i++) {
            expect((shoots[i]! - shoots[i - 1]!) / best).toBeLessThan(0.2);
            expect((shoots[i]! - shoots[i - 1]!) / best).toBeGreaterThan(-0.05);
        }
    }
});

test('a height outside the curves\' material says so', () => {
    expect(siteNote(T24, 70)).toBeUndefined();
    expect(siteNote(T24, 140)).toContain('140 years');
    expect(siteNote({ ...T24, index: 30 }, 70)).toContain('site index 30');
});

test('a curve of points, and one that falls or goes back is refused', () => {
    const h = siteHeight({ curve: 'points', points: [[10, 2], [50, 14]] });
    expect([0, 5, 10, 30, 50, 90].map(h)).toEqual([0, 1, 2, 8, 14, 14]);
    expect(() => siteHeight({ curve: 'points', points: [[10, 2], [50, 1]] })).toThrow(/point 2/);
    expect(() => siteHeight({ curve: 'points', points: [[10, 2], [10, 3]] })).toThrow(/point 2/);
});

test('without good years, bad years and wander the tree follows the site\'s curve straight up', () => {
    const h = siteHeight(T24), t = grow(still, { ...tree(1), age: 140 });
    expect(t.stem).toHaveLength(141);
    for (const n of t.stem) { expect(n.p[2]).toBeCloseTo(h(n.year), 9); expect(n.p[0]).toBe(0); expect(n.p[1]).toBe(0); }
});

test('the tree at 70 is the tree a 120-year run had at 70, and nodes never move', () => {
    const light = [{ fromYear: 20, towardsDeg: 30, asymmetry: 0.8 }, { fromYear: 80, towardsDeg: 200, asymmetry: 1 }];
    for (const seed of [1, 7]) {
        const [young, old] = growAges(growth, tree(seed, { light }), [70, 120]);
        expect(young).toEqual(grow(growth, { ...tree(seed, { light }), age: 70 }));
        expect(old!.stem.slice(0, 71).map(n => n.p)).toEqual(young!.stem.map(n => n.p));
    }
});

test('no shoot makes up for a lost year: each is the site\'s gain times the year\'s own factor', () => {
    // the site stands still for ten years: the tree does too, and takes up the curve's own pace after them
    const stop: SiteCurve = { curve: 'points', points: [[30, 12], [40, 12], [60, 18]] }, t = grow(growth, { ...tree(3), site: stop, age: 60 });
    const shoots = t.stem.slice(1).map((n, i) => n.along - t.stem[i]!.along);
    expect(shoots.slice(30, 40).every(s => s === 0)).toBe(true);
    for (const s of shoots.slice(40)) expect(s).toBeLessThan(0.3 * 2);
});

test('good and bad years: 1 on average, with the spread and the memory of the profile', () => {
    const level: SiteCurve = { curve: 'points', points: [[4000, 80]] }, factors: number[] = [];
    const run = startTree(changed({ 'stem.wanderDeg': 0 }), { seed: 5, site: level });
    for (let i = 0; i < 4000; i++) run.year();
    const nodes = run.now().stem;
    for (let i = 1; i < nodes.length; i++) factors.push((nodes[i]!.along - nodes[i - 1]!.along) / 0.02);
    const mean = factors.reduce((a, b) => a + b) / factors.length, dev = factors.map(f => f - mean), v = dev.reduce((a, d) => a + d * d, 0);
    expect(mean).toBeCloseTo(1, 1);
    expect(Math.sqrt(v / factors.length)).toBeCloseTo(0.22, 1);
    expect(dev.slice(1).reduce((a, d, i) => a + d * dev[i]!, 0) / v).toBeCloseTo(0.34, 1);
});

test('trees on one site share their years: the same weather gives the same shoots', () => {
    const along = (seed: number, weather?: number) => grow(growth, { ...tree(seed, { weather }), age: 50 }).stem.map(n => n.along);
    expect(along(1, 9)).toEqual(along(2, 9));
    expect(along(1)).not.toEqual(along(2));
});

test('the lean goes towards the light, builds up over the years and turns when the light does', () => {
    const tilt = (nodes: { p: number[] }[], i: number) => Math.atan2(nodes[i]!.p[0]! - nodes[i - 1]!.p[0]!, nodes[i]!.p[2]! - nodes[i - 1]!.p[2]!) * 180 / Math.PI;
    const one = grow(still, { ...tree(1, { light: [{ fromYear: 1, towardsDeg: 0, asymmetry: 1 }] }), age: 100 }).stem;
    expect(tilt(one, 5)).toBeLessThan(tilt(one, 20));
    expect(tilt(one, 100)).toBeGreaterThan(3.9);
    expect(tilt(one, 100)).toBeLessThanOrEqual(4);
    const two = grow(still, { ...tree(1, { light: [{ fromYear: 1, towardsDeg: 0, asymmetry: 1 }, { fromYear: 50, towardsDeg: 180, asymmetry: 1 }] }), age: 100 }).stem;
    expect(tilt(two, 49)).toBeGreaterThan(3.7);
    expect(tilt(two, 100)).toBeLessThan(-3);
});

test('without side light the leaders wander a little and to every side', () => {
    const tops = SEEDS.map(seed => { const t = grow(growth, { ...tree(seed), age: 70 }); return { off: Math.hypot(t.stem[70]!.p[0], t.stem[70]!.p[1]) / t.heightM, x: t.stem[70]!.p[0] }; });
    expect(Math.max(...tops.map(t => t.off))).toBeLessThan(0.08);
    expect(tops.filter(t => t.x > 0).length).toBeGreaterThan(8);
    expect(tops.filter(t => t.x < 0).length).toBeGreaterThan(8);
});

test('wood never gets thinner from one year to the next, and a stem never thicker upwards', () => {
    for (const seed of SEEDS.slice(0, 10)) {
        const run = startTree(growth, tree(seed));
        let before = run.now().stem;
        for (let y = 1; y <= 140; y++) {
            run.year();
            const now = run.now().stem;
            before.forEach((n, i) => expect(now[i]!.radiusM).toBeGreaterThanOrEqual(n.radiusM - 1e-12));
            for (let i = 1; i < now.length; i++) expect(now[i]!.radiusM).toBeLessThanOrEqual(now[i - 1]!.radiusM);
            before = now;
        }
    }
});

test('the stem holds the wood of Laasasenaho\'s volume function for Scots pine (La82), within its standard error', () => {
    const measured = (dCm: number, h: number): number => 0.036089 * dCm ** 2.01395 * 0.99676 ** dCm * h ** 2.07025 * (h - 1.3) ** -1.07209 / 1000;
    for (const part of [0.6, 0.8, 1]) for (const height of [8, 12, 16, 20, 24, 28]) {
        // a year a decimetre, so that the nodes follow the curve closely
        const years = height * 10, t = grow(changed({ 'stem.yearSpread': 0, 'stem.wanderDeg': 0, 'stem.girthPart': part }), { seed: 1, site: { curve: 'points', points: [[years, height]] }, age: years });
        let volume = 0;
        for (let i = 1; i < t.stem.length; i++) {
            const a = t.stem[i - 1]!, b = t.stem[i]!;
            volume += Math.PI / 3 * (a.radiusM ** 2 + a.radiusM * b.radiusM + b.radiusM ** 2) * (b.along - a.along);
        }
        expect(Math.abs(volume / measured(t.dbhM * 100, height) - 1)).toBeLessThan(0.071);
    }
});

test('a tree\'s own numbers: drawn once within the range, set within it, and refused outside it', () => {
    const parts = SEEDS.map(seed => treeInputs(growth, { seed })['stem.girthPart']!);
    expect(Math.min(...parts)).toBeGreaterThanOrEqual(0.6);
    expect(Math.max(...parts)).toBeLessThanOrEqual(1);
    expect(Math.abs(median(parts) - 0.8)).toBeLessThan(0.1);
    expect(treeInputs(growth, { seed: 1, inputs: { 'stem.leanPart': 0.5 } })['stem.leanPart']).toBe(0.5);
    expect(() => treeInputs(growth, { seed: 1, inputs: { 'stem.leanPart': 0.9 } })).toThrow(/stem\.leanPart/);
    expect(() => treeInputs(growth, { seed: 1, inputs: { 'stem.leenPart': 0.5 } })).toThrow(/stem\.leenPart/);
});

test('a new number in one place does not move another: the streams are separate', () => {
    const plain = treeInputs(growth, { seed: 4 }), other = structuredClone(growth);
    delete other.inputs['stem.leanPart']!.value;
    const drawn = treeInputs(other, { seed: 4 });
    expect(drawn['stem.leanPart']).not.toBe(plain['stem.leanPart']);
    expect({ ...drawn, 'stem.leanPart': 0 }).toEqual({ ...plain, 'stem.leanPart': 0 });
});

test('neither the profile\'s name nor its targets change the tree', () => {
    const other: Record<string, any> = structuredClone(pine);
    other.id = 'some-other-tree';
    other.targets.footWidth[0].range = [2, 3];
    const p = loadProfile(other, rauh1, sources), own = withoutBranches(p.growth);
    expect(grow(own, { ...tree(7), age: 70 })).toEqual(grow(growth, { ...tree(7), age: 70 }));
});

test('the simulator does not reach the mesher, the sprites or the presets', () => {
    // presets.ts and profiles.ts are read by the generator's side: grow.ts must reach neither
    const root = import.meta.dir, seen = new Set<string>(), visit = (file: string): void => {
        if (seen.has(file)) return;
        seen.add(file);
        for (const [, from] of readFileSync(file, 'utf8').matchAll(/^import [^;]*? from '(\.[^']+)';/gm)) visit(path.resolve(path.dirname(file), from!) + (from!.endsWith('.json') ? '' : '.ts'));
    };
    visit(path.join(root, 'grow.ts'));
    expect([...seen].map(f => path.relative(root, f)).sort()).toEqual(['../rng.ts', '../wasm/bridge.ts', '../wasm/sim_wasm.ts', 'branches.ts', 'grow.ts', 'inputs.ts', 'light.ts', 'profile.ts', 'settings.ts', 'shedding.ts', 'site.ts', 'stem.ts', 'vigour.ts']);
    expect(readdirSync(root)).toContain('stem.ts');
});

test('a 70-year stem is far inside the second a whole tree may take', () => {
    const start = performance.now();
    for (const seed of SEEDS) grow(growth, { ...tree(seed), age: 70 });
    expect((performance.now() - start) / SEEDS.length).toBeLessThan(50);
});
