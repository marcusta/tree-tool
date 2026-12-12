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
});
