// The experiment tool: its options, what it refuses, and the sheet.
import { expect, test } from 'bun:test';
import { growAges } from '../packages/trees/simulator/grow';
import { profile } from '../packages/trees/simulator/profiles';
import { readOptions, readTree, readVary, withTrial } from './grow';
import { measure, quantile } from './grow/measure';
import { drawSheet } from './grow/sheet';

const pine = profile('pinus-sylvestris');

test('options: repeated ones are kept, unknown ones and missing values are refused', () => {
    expect(readOptions('try', ['--vary', 'a=1', '--vary', 'b=2', '--planted'])).toEqual({ vary: ['a=1', 'b=2'], planted: ['yes'] });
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
    const t = growAges(pine.growth, { seed: 1, site: { curve: 'points', points: [[10, 10]] }, inputs: { 'stem.wanderDeg': 0.2 } }, [10])[0]!, m = measure(t);
    expect(m.heightM).toBeCloseTo(t.heightM, 9);
    expect(m.halfCm!).toBeLessThan(m.dbhCm!);
    expect(m.bowM!).toBeLessThan(0.2);
    expect([0, 0.5, 1].map(q => quantile([4, 1, 3, 2], q))).toEqual([1, 2.5, 4]);
});

test('a sheet: every tree is drawn at the scale, with its stem as wide as it grew', () => {
    const site = { curve: 'hagglund-1974-pine', index: 24 } as const, trees = [1, 2].map(seed => ({ seed, tree: growAges(pine.growth, { seed, site }, [70])[0]! }));
    const pic = drawSheet(pine.growth, trees, { toM: 25, px: 1000 });
    // brown pixels in the row at breast height: the two diameters, at 40 pixels a metre
    const y = Math.round(1000 - 1.3 * 40), row = Array.from({ length: pic.w }, (_, x) => pic.ch[0]!.d[y * pic.w + x]! - pic.ch[2]!.d[y * pic.w + x]!);
    const wide = row.filter(d => d > 0.03).length, grown = trees.reduce((a, t) => a + t.tree.dbhM * 40, 0);
    expect(Math.abs(wide - grown)).toBeLessThan(5);
});
