// The profile loader: what it merges, what it refuses, and that the simulator's part of a profile knows no species.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import pine from '../profiles/pinus-sylvestris.json';
import rauh1 from '../profiles/categories/rauh-1.json';
import sources from '../profiles/sources.json';
import { growFoot } from '../foot';
import { DEFAULT_PARAMS, resolveParams, TreeRng } from '../generator';
import { presetParams, SPECIES } from '../species';
import { MECHANISMS } from './inputs';
import { PRESET_PATHS, presetPart, type PresetMechanism } from './presets';
import { loadProfile, overrideFault } from './profile';
import { PROFILES, profile } from './profiles';

type Json = Record<string, any>;
/** The pine with a change made to it or to its category. */
const load = (change: (species: Json, category: Json) => void = () => {}) => {
    const species: Json = structuredClone(pine), category: Json = structuredClone(rauh1);
    change(species, category);
    return loadProfile(species, category, sources);
};
const footOf = (params: ReturnType<typeof presetParams>, seed: number) => {
    const rng = new TreeRng(seed);
    return growFoot(params.foot, 0.3, () => rng.next(), params.flare.fluting, params.flare.rootExposure);
};

test('a species\' input replaces its category\'s whole entry, and the rest of the category stays', () => {
    const p = load((species, category) => {
        category.inputs = { 'foot.toe': { value: 0.5, range: [0.4, 0.6], src: 'S:P19' }, 'foot.sinkM': { value: 0.3, src: 'E' } };
        delete species.inputs['foot.sinkM'];
    });
    expect(p.growth.inputs['foot.toe']).toEqual({ value: 0.2, src: 'E' });
    expect(p.growth.inputs['foot.sinkM']).toEqual({ value: 0.3, src: 'E' });
});

test('a target may be open at one end, not at both', () => {
    const range = (r: unknown) => load(s => { s.targets.sapwoodPart[0].range = r; }).targets.sapwoodPart![0]!.range;
    expect(range([null, 1])).toEqual([null, 1]);
    expect(range([0.9, null])).toEqual([0.9, null]);
    expect(() => range([null, null])).toThrow(/not two numbers/);
    expect(() => range([null, 'much'])).toThrow(/not two numbers/);
});

const refused: [string, (species: Json, category: Json) => void, RegExp][] = [
    ['a missing input of a mechanism that is on', s => { delete s.inputs['foot.toe']; }, /foot\.toe: missing, and the mechanism 'foot' is on/],
    ['an input no mechanism has, so a wrong unit in the name too', s => { s.inputs['foot.sinkCm'] = { value: 12, src: 'E' }; }, /foot\.sinkCm: no mechanism has this input/],
    ['a number outside its unit', s => { s.inputs['foot.toe'].value = 20; }, /foot\.toe: the value 20 is outside 0 to 1 \(part\)/],
    ['a broken number of roots', s => { s.inputs['foot.lobes'].value = 4.5; }, /foot\.lobes: the value 4\.5 is not a whole number/],
    ['a reversed range', s => { s.inputs['foot.amount'].range = [0.8, 0.3]; }, /foot\.amount: the range 0\.8 to 0\.3 is reversed/],
    ['a range of one number', s => { s.inputs['foot.amount'].range = [0.8]; }, /foot\.amount: the range is not two numbers/],
    ['a value outside its range', s => { s.inputs['foot.heightDbh'].value = 0.6; }, /foot\.heightDbh: the value 0\.6 is outside its range 0\.3 to 0\.5/],
    ['a value that is text', s => { s.inputs['foot.amount'].value = '0.4'; }, /foot\.amount: the value is not a number/],
    ['neither a value nor a range', s => { s.inputs['foot.toe'] = { src: 'E' }; }, /foot\.toe: neither a value nor a range/],
    ['a missing source mark', s => { delete s.inputs['foot.toe'].src; }, /foot\.toe: no source mark/],
    ['a source mark of no known kind', s => { s.inputs['foot.toe'].src = 'P19'; }, /foot\.toe: the source mark "P19" is not E/],
    ['a source that is not in the list', s => { s.inputs['foot.toe'].src = 's:Nobody20'; }, /foot\.toe: the source 'Nobody20' is not in sources\.json/],
    ['an approved input', s => { s.inputs['foot.toe'].approved = '2026-12-14'; }, /foot\.toe: an input cannot be approved/],
    ['a misspelt field', s => { s.inputs['foot.toe'].rnage = [0, 1]; }, /foot\.toe: unknown field 'rnage'/],
    ['a negative spread', s => { s.inputs['foot.toe'].sd = -0.1; }, /foot\.toe: sd is not a number of 0 or more/],
    ['a whorl\'s number without bounds', s => { s.inputs['foot.toe'].scope = 'whorl'; }, /foot\.toe: the scope 'whorl' needs a range/],
    ['another category than the one named', s => { s.category = 'massart'; }, /names the category 'massart', the category is 'rauh-1'/],
    ['a mechanism the simulator does not have', (_, c) => { c.mechanisms.push('flowers'); }, /enables 'flowers', which the simulator does not have/],
    ['a target without a source mark', s => { delete s.targets.footWidth[0].src; }, /target footWidth \(open\): no source mark/],
    ['two targets for the same trees', s => { s.targets.footWidth.push({ ...s.targets.footWidth[0], dbhCm: [10, 20] }); }, /target footWidth \(open\): two entries hold for the same trees/],
    ['a target in no known context', s => { s.targets.footWidth[0].context = 'park'; }, /target footWidth \(park\): the context is not one of open, stand, edge/],
    ['a reference without its own source mark', s => { s.targets.footWidth[0].reference = { value: 1.7 }; }, /its reference: no source mark/],
    ['an approval that is no date', s => { s.targets.footWidth[0].approved = '2026-02-30'; }, /approved is not a date/],
];
for (const [what, change, message] of refused) test(`refused: ${what}`, () => { expect(() => load(change)).toThrow(message); });

test('every fault is in the one error', () => {
    expect(() => load(s => { delete s.inputs['foot.toe']; s.inputs['foot.ribs'].src = 'x'; })).toThrow(/foot\.ribs[^]*foot\.toe/);
});

test('a profile under another name grows the same foot', () => {
    const renamed = load(s => { s.id = 'some-other-tree'; });
    expect(renamed.growth).toEqual(profile('pinus-sylvestris').growth);
    const grow = (growth: typeof renamed.growth, seed: number) => footOf(resolveParams(presetPart(growth, 'foot')), seed);
    for (const seed of [1, 7]) expect(grow(renamed.growth, seed)).toEqual(grow(profile('pinus-sylvestris').growth, seed));
});

test('the growth settings carry no targets and no name', () => {
    for (const p of Object.values(PROFILES)) expect(Object.keys(p.growth).sort()).toEqual(['inputs', 'mechanisms']);
});

test('roots with only a range: each tree draws a whole number in it, all of them turn up, and a seed keeps its own', () => {
    const { growth } = load(s => { delete s.inputs['foot.lobes'].value; });
    const params = resolveParams(presetPart(growth, 'foot')), counts = Array.from({ length: 60 }, (_, seed) => footOf(params, seed + 1).lobes.length);
    expect([...new Set(counts)].sort()).toEqual([4, 5, 6, 7]);
    expect(footOf(params, 3)).toEqual(footOf(params, 3));
});

test('every input of a mechanism the presets take reaches a number the generator has', () => {
    for (const [mechanism, paths] of Object.entries(PRESET_PATHS)) {
        expect(Object.keys(paths).sort()).toEqual(Object.keys(MECHANISMS[mechanism as PresetMechanism]).sort());
        for (const [group, key] of Object.values(paths)) expect(DEFAULT_PARAMS[group]).toHaveProperty(key);
    }
});

test('a preset\'s own numbers lie within its profile\'s ranges', () => {
    const faults: string[] = [];
    for (const [id, sp] of Object.entries(SPECIES)) for (const [mechanism, presets] of Object.entries(sp.grown ?? {})) for (const preset of presets) {
        const params = presetParams(id, preset), { growth } = profile(sp.profile!);
        for (const [name, [group, key]] of Object.entries(PRESET_PATHS[mechanism as PresetMechanism])) {
            const fault = overrideFault(growth, name, (params[group] as unknown as Record<string, number>)[key]!);
            if (fault) faults.push(`${id}/${preset}: ${fault}`);
        }
    }
    expect(faults).toEqual([]);
});

test('sources.json has the report\'s source keys', () => {
    const report = readFileSync(path.join(import.meta.dir, '../../../docs/tree-architecture.md'), 'utf8');
    const list = report.slice(report.indexOf('\nSource keys:')).split('\n#')[0]!;
    const keys = [...list.matchAll(/^- (\S+) = /gm)].map(m => m[1]!);
    expect(keys.length).toBeGreaterThan(20);
    expect(Object.keys(sources).sort()).toEqual(keys.sort());
});
