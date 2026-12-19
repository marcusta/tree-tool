// Size first: a tree asked for by its measures. The generator itself builds and measures in the first tests; the
// last ones hand in a made-up tree to pin down what the fit does with a pinned parameter and with a measure that
// nothing turns (no species is like that any more: a guided crown takes a crown base since packages/trees guideShift).
import { describe, expect, test } from 'bun:test';
import { presetParams } from '../../packages/trees/species';
import type { Recipe } from '../lab-link/tree';
import { CLOSE, fitSize, measure, type Built } from './size';

const birch: Recipe = { species: 'birch', preset: 'slender', seed: 1, set: {} };
const row = (fit: NonNullable<ReturnType<typeof fitSize>>, key: string) => fit.rows.find(r => r.key === key)!;

describe('size first', () => {
    test('no size asked: no fit', () => {
        expect(fitSize(birch, undefined)).toBeNull();
        expect(fitSize(birch, {})).toBeNull();
    });

    test('a birch of 15 m with an 8 m crown and branches from 5 m is built within the fit\'s aim', () => {
        const fit = fitSize(birch, { heightM: 15, crownWidthM: 8, branchesFromM: 5 })!;
        expect(Math.abs(row(fit, 'heightM').built - 15) / 15).toBeLessThanOrEqual(CLOSE);
        expect(Math.abs(row(fit, 'crownWidthM').built - 8) / 8).toBeLessThanOrEqual(CLOSE);
        expect(Math.abs(row(fit, 'branchesFromM').built - 5) / 15).toBeLessThanOrEqual(CLOSE);
        // the recipe it gives builds that tree
        const again = measure(fit.recipe);
        expect(again.heightM).toBeCloseTo(fit.built.heightM, 6);
        expect(again.crownWidthM).toBeCloseTo(fit.built.crownWidthM, 6);
        expect(fit.rows.every(r => r.given && !r.pinned)).toBe(true);
    });

    test('height alone: the crown and the first branch follow it, and the stem grows with the tree', () => {
        const normal = measure(birch), fit = fitSize(birch, { heightM: normal.heightM * 0.5 })!;
        expect(row(fit, 'crownWidthM').given).toBe(false);
        expect(row(fit, 'crownWidthM').asked).toBeCloseTo(normal.crownWidthM * 0.5, 1);
        expect(row(fit, 'branchesFromM').asked).toBeCloseTo(normal.branchesFromM * 0.5, 1);
        const stem = fit.derived.find(d => d.path === 'trunkRadiusM')!.value;
        expect(stem).toBeCloseTo(presetParams('birch', 'slender').trunkRadiusM * 0.5, 2);
    });

    test('a crown width alone leaves the height where it was', () => {
        const normal = measure(birch), fit = fitSize(birch, { crownWidthM: normal.crownWidthM * 1.4 })!;
        expect(row(fit, 'heightM').asked).toBeCloseTo(normal.heightM, 1);
        expect(fit.recipe.set.heightM).toBeCloseTo(presetParams('birch', 'slender').heightM, 2);
    });

    test('park-broadleaf, whose limbs are drawn from guides: all three measures are met, the first branch too', () => {
        const fit = fitSize({ species: 'park-broadleaf', preset: 'park', seed: 1, set: {} }, { heightM: 18, crownWidthM: 20, branchesFromM: 6 })!;
        expect(row(fit, 'heightM').built).toBeCloseTo(18, 1);
        expect(Math.abs(row(fit, 'crownWidthM').built - 20) / 20).toBeLessThanOrEqual(0.05);
        expect(row(fit, 'branchesFromM').fixed).toBe(false);
        expect(Math.abs(row(fit, 'branchesFromM').built - 6)).toBeLessThanOrEqual(0.4);
    }, 20000);

    // a made-up tree: every measure a plain function of its parameter
    const made = (calls: Recipe[]) => (r: Recipe): Built => {
        calls.push(r);
        const p = { ...presetParams(r.species, r.preset), ...r.set } as unknown as Record<string, number>;
        return { heightM: 1.06 * p.heightM! + 0.4, crownWidthM: 2.2 * p.crownRadiusM! + 0.5, branchesFromM: p.crownBase! * p.heightM! + 0.2, lowestLeavesM: 0, stemDiameterM: 2 * p.trunkRadiusM! };
    };

    test('a slider set by hand is pinned: the fit builds with it and says so', () => {
        const calls: Recipe[] = [];
        const fit = fitSize({ ...birch, set: { crownRadiusM: 3 } }, { heightM: 12, crownWidthM: 10 }, made(calls))!;
        expect(fit.recipe.set.crownRadiusM).toBe(3);
        expect(row(fit, 'crownWidthM').pinned).toBe(true);
        expect(row(fit, 'crownWidthM').built).toBeCloseTo(2.2 * 3 + 0.5, 2);
        expect(Math.abs(row(fit, 'heightM').built - 12) / 12).toBeLessThanOrEqual(CLOSE);
        expect(fit.derived.some(d => d.path === 'crownRadiusM')).toBe(false);
    });

    test('a measure its parameter does not move is told as fixed, and costs no rounds', () => {
        const calls: Recipe[] = [];
        const stuck = (r: Recipe): Built => ({ ...made(calls)(r), branchesFromM: 2.5 });
        const fit = fitSize(birch, { heightM: 12, branchesFromM: 6 }, stuck)!;
        expect(row(fit, 'branchesFromM').fixed).toBe(true);
        expect(row(fit, 'branchesFromM').built).toBe(2.5);
        expect(fit.recipe.set.crownBase).toBe(presetParams('birch', 'slender').crownBase);
        expect(fit.rounds).toBeLessThanOrEqual(2);
    });

    // a simulated tree: its first branch is where a whorl is, by the count of low whorls cut
    const grown: Recipe = { species: 'pine', preset: 'grown', seed: 7, set: {} };
    const whorled = (calls: Recipe[], first: number[]) => (r: Recipe): Built => {
        calls.push(r);
        return { heightM: 18.7, crownWidthM: 17.4, branchesFromM: first[(r.set.skipWhorls as number | undefined) ?? 0] ?? 0, lowestLeavesM: 0, stemDiameterM: 0.7 };
    };
    const FIRST = [1.6, 2.2, 3.4, 4.7, 5.3, 6.0, 7.1, 8.0, 8.8];

    test('a simulated tree: branches from a height cuts the low whorls up to the whorl nearest it', () => {
        const calls: Recipe[] = [];
        const fit = fitSize(grown, { branchesFromM: 4.4 }, whorled(calls, FIRST))!, r = row(fit, 'branchesFromM');
        expect(fit.recipe.set.skipWhorls).toBe(3);
        expect(r).toMatchObject({ param: 'skipWhorls', value: 3, built: 4.7, pinned: false, atLimit: false, fixed: false });
        expect(fit.derived.find(d => d.path === 'skipWhorls')?.value).toBe(3);
        expect(fit.recipe.set.crownBase).toBe(presetParams('pine', 'grown').crownBase);
        expect(calls.length).toBeLessThanOrEqual(7);
        // the nearest whorl, below as well as above
        expect(fitSize(grown, { branchesFromM: 3.9 }, whorled([], FIRST))!.recipe.set.skipWhorls).toBe(2);
    });

    test('a simulated tree: a height no count of whorls reaches is told as at the limit', () => {
        const low = fitSize(grown, { branchesFromM: 0.5 }, whorled([], FIRST))!;
        expect(row(low, 'branchesFromM')).toMatchObject({ value: 0, built: 1.6, atLimit: true });
        const high = fitSize(grown, { branchesFromM: 12 }, whorled([], FIRST))!;
        expect(row(high, 'branchesFromM')).toMatchObject({ value: 8, built: 8.8, atLimit: true });
        // a count that leaves no branch is not chosen
        const bare = fitSize(grown, { branchesFromM: 12 }, whorled([], FIRST.slice(0, 5)))!;
        expect(row(bare, 'branchesFromM')).toMatchObject({ value: 4, built: 5.3, atLimit: true });
        const met = fitSize(grown, { branchesFromM: 1.6 }, whorled([], FIRST))!;
        expect(row(met, 'branchesFromM')).toMatchObject({ value: 0, atLimit: false });
    });

    test('a simulated tree: whorls cut by hand are pinned', () => {
        const fit = fitSize({ ...grown, set: { skipWhorls: 2 } }, { branchesFromM: 6 }, whorled([], FIRST))!;
        expect(fit.recipe.set.skipWhorls).toBe(2);
        expect(row(fit, 'branchesFromM')).toMatchObject({ param: 'skipWhorls', value: 2, built: 3.4, pinned: true });
        expect(fit.derived.some(d => d.path === 'skipWhorls')).toBe(false);
    });

    test('pine/grown as the generator builds it: branches from 4.4 m raises the first branch to the nearest whorl', () => {
        const normal = measure(grown), fit = fitSize(grown, { branchesFromM: 4.4 })!, r = row(fit, 'branchesFromM');
        const count = fit.recipe.set.skipWhorls as number;
        expect(count).toBeGreaterThanOrEqual(1);
        expect(r.built).toBeGreaterThan(normal.branchesFromM + 1);
        expect(measure(fit.recipe).branchesFromM).toBeCloseTo(fit.built.branchesFromM, 6);
        for (const n of [count - 1, count + 1]) {
            const other = measure({ ...fit.recipe, set: { ...fit.recipe.set, skipWhorls: n } }).branchesFromM;
            expect(Math.abs(other - 4.4)).toBeGreaterThanOrEqual(Math.abs(fit.built.branchesFromM - 4.4) - 1e-9);
        }
        // the stem stands as it grew; the measured top is the highest card's, which the levels place anew
        expect(Math.abs(fit.built.heightM - normal.heightM)).toBeLessThan(0.2);
    }, 120000);
});
