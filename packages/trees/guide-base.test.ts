// A crown drawn from guides takes a crown base: the guides were drawn at the preset's own crownBase, and a crownBase
// other than that moves the stem's end, the boughs' feet, the guides' heights and a grown crown's envelope with it.
import { expect, test } from 'bun:test';
import { DEFAULT_LODS, generateTreeParts, resolveParams, type TreeParams } from './generator';
import { treeMeasures, treeParts } from './parts';
import { presetParams, species, SPECIES } from './species';

const first = [DEFAULT_LODS[0]!];
function build(speciesId: string, params: TreeParams) {
    const made = generateTreeParts(params, species(speciesId).materials, 1, first);
    const m = treeMeasures(made.tree.lods[0]!, made.spans[0]!, treeParts(made.skeleton), made.scale);
    return { mesh: made.tree.lods[0]!, heightM: m.heightM, branchesFromM: m.firstBranchM ?? 0, lowestLeavesM: m.crown?.baseM ?? 0, widthM: m.crown?.meanM ?? 0 };
}

const guided = Object.entries(SPECIES).flatMap(([id, sp]) => Object.keys(sp.presets).filter(preset => presetParams(id, preset).boughGuides.length > 0).map(preset => [id, preset] as const));

test('every preset with guides knows the crown base they were drawn at', () => {
    expect(guided.length).toBeGreaterThan(0);
    for (const [id, preset] of guided) {
        const p = presetParams(id, preset);
        expect(p.guideBase).toBe(p.crownBase);
    }
    expect(presetParams('birch', 'slender').guideBase).toBeUndefined();
});

test('at the crown base it was drawn at, the park broadleaf is the tree it was', () => {
    const sp = species('park-broadleaf');
    const asRead = presetParams('park-broadleaf', 'park');
    const asBefore = resolveParams(sp.presets.park!, resolveParams(sp.defaults));   // no guideBase: the guides as drawn
    expect(asBefore.guideBase).toBeUndefined();
    const a = build('park-broadleaf', asRead).mesh, b = build('park-broadleaf', asBefore).mesh;
    expect(a.positions.length).toBe(b.positions.length);
    expect(Buffer.from(new Float32Array(a.positions).buffer).equals(Buffer.from(new Float32Array(b.positions).buffer))).toBe(true);
    // and without guideBase a crownBase still moves nothing of the wood: the first branch stays
    expect(build('park-broadleaf', { ...asBefore, crownBase: 0.5 }).branchesFromM).toBeCloseTo(build('park-broadleaf', asBefore).branchesFromM, 3);
});

test('a higher crown base lifts the first branch and the lowest leaves of the park broadleaf, the height stays', () => {
    const p = presetParams('park-broadleaf', 'park');
    const low = build('park-broadleaf', { ...p, crownBase: 0.1 }), drawn = build('park-broadleaf', p), high = build('park-broadleaf', { ...p, crownBase: 0.45 });
    expect(low.branchesFromM).toBeLessThan(drawn.branchesFromM - 1);
    expect(high.branchesFromM).toBeGreaterThan(drawn.branchesFromM + 2);
    expect(high.lowestLeavesM).toBeGreaterThan(drawn.lowestLeavesM + 1.5);
    for (const t of [low, drawn, high]) expect(t.heightM).toBeCloseTo(p.heightM, 2);
    // the crown keeps its width within a tenth
    expect(Math.abs(high.widthM - drawn.widthM) / drawn.widthM).toBeLessThan(0.1);
    // the first branch leaves the stem near the asked part of the height
    expect(high.branchesFromM / high.heightM).toBeGreaterThan(0.35);
    expect(high.branchesFromM / high.heightM).toBeLessThan(0.48);
});

test('every guided preset: the first branch rises with the crown base', () => {
    for (const [id, preset] of guided) {
        const p = presetParams(id, preset);
        const at = [0.1, 0.3, 0.5].map(crownBase => build(id, { ...p, crownBase }).branchesFromM);
        expect(at[1]!).toBeGreaterThan(at[0]!);
        expect(at[2]!).toBeGreaterThan(at[1]!);
    }
});
