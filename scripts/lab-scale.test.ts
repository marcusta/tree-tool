// What stands beside the tree for scale: the layout scripts/lab.ts and the tree lab app share.
import { expect, test } from 'bun:test';
import fixture from './lab-scale.fixture.json';
import { scaleShot, sceneScale, type Measures } from './lab-scale';
import { makeTree } from './lab-link/tree';
import { measuresOf, scaleSet, sceneOf } from './lab-app/scale';

const measures = fixture.measures as unknown as Measures;

test('the overlay for the lab\'s measures is the one lab.ts laid out before the layout moved here', () => {
    const scene = sceneScale(fixture.az, measures, undefined, fixture.title)!;
    expect(JSON.parse(JSON.stringify(scene.overlay))).toEqual(fixture.overlay);
});

test('without the open feet and the card gaps (the app leaves them out) only their rows go', () => {
    const { joints: _joints, cardGaps: _gaps, ...lean } = measures;
    const full = sceneScale(fixture.az, measures, undefined, fixture.title)!.overlay, less = sceneScale(fixture.az, lean, undefined, fixture.title)!.overlay;
    expect(less.bars).toEqual(full.bars);
    expect(less.panel.keys).toEqual(full.panel.keys.filter(k => !k.startsWith('Open feet') && k !== '' && k !== 'Card off its twig'));
    expect(less.panel.keys).toContain('Height');
});

test('the scale picture has no perspective and holds the staff, the tree and the numbers', () => {
    const scene = sceneScale(fixture.az, measures, undefined, fixture.title)!, shot = scaleShot(scene, { width: 2200, height: 1300 });
    expect(shot.ortho).toBeGreaterThan(0);
    // from its middle to its top: at least half the overlay's height, and half its width at the picture's shape
    expect(shot.ortho).toBeGreaterThanOrEqual((scene.y[1] - scene.y[0]) / 2);
    expect(shot.ortho * 2200 / 1300).toBeGreaterThanOrEqual((scene.s[1] - scene.s[0]) / 2);
});

test('a tree just built gets its overlay: a staff as tall as the tree, a person, its levels and its numbers', () => {
    const recipe = { species: 'birch', preset: 'slender', seed: 1, set: {} };
    const made = makeTree(recipe, 'no-pictures'), { full, measures: m } = measuresOf(made), scene = sceneOf(m, recipe);
    expect(m.heightM).toBeCloseTo(full.heightM, 1);
    const o = scene.overlay;
    expect(o.props).toEqual([expect.objectContaining({ kind: 'figure', size: 1.8 })]);
    expect(o.bars.filter(b => b.color === 'red').length).toBe(Math.ceil(Math.ceil(m.heightM - 1e-6) / 2));
    expect(o.labels.some(l => l.text === `Height ${m.heightM.toFixed(1)} m`)).toBe(true);
    expect(o.labels.some(l => l.text.startsWith('First branch'))).toBe(true);
    expect(o.panel.title).toBe('birch/slender seed 1');
    expect(o.panel.keys).toContain('LOD0 triangles');
    const set = scaleSet('scale-bare', scene, { maxPx: 1100 });
    expect(set.showScale).toBe(true);
    expect(set.woodOnly).toBe(true);
    expect(Math.max(set.shots[0]!.width, set.shots[0]!.height)).toBe(1100);
});
