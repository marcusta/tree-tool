import { expect, test } from 'bun:test';
import { fromHash, toHash } from '../app/src/link';
import { abUrl, parseAbArgs } from './ab';

test('an A/B link gives back both trees, the shot and the names', () => {
    const url = abUrl(parseAbArgs(['pine/young', '--seed', '7', '--a', 'heightM=6', '--b', 'heightM=8', '--b-seed', '9',
        '--shot', 'bark', '--label-a', 'Low', '--label-b', 'High & thin', '--base', 'http://localhost:5190/']));
    const link = fromHash(new URL(url).hash);
    expect(link.error).toBeUndefined();
    expect(link.settings).toEqual({ species: 'pine', preset: 'young', seed: 9, changes: { heightM: 8 } });
    expect(link.ab).toEqual({
        a: { species: 'pine', preset: 'young', seed: 7, changes: { heightM: 6 } },
        layout: 'split', shot: 'bark', labelA: 'Low', labelB: 'High & thin',
    });
});

test('a link without A is one tree, as before', () => {
    const s = { species: 'pine', preset: 'grown', seed: 3, changes: { heightM: 12 } };
    expect(toHash(s)).toBe('#species=pine&preset=grown&seed=3&heightM=12');
    expect(fromHash(toHash(s))).toEqual({ model: undefined, settings: s });
});

test('a bad tree A leaves B standing and says what is wrong', () => {
    const link = fromHash('#species=pine&preset=young&seed=1&a.species=pine&a.preset=nope&a.seed=1');
    expect(link.settings?.preset).toBe('young');
    expect(link.ab).toBeUndefined();
    expect(link.error).toMatch(/^Tree A:/);
});

test('the script refuses settings the lab would refuse', () => {
    expect(() => parseAbArgs(['pine/young', '--b', 'nope=1'])).toThrow(/Tree B/);
    expect(() => parseAbArgs(['pine/young', '--shot', 'top'])).toThrow(/--shot/);
});
