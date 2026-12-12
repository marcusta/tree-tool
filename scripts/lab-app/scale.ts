// What stands beside the tree for scale in the tree lab app, and its numbers: the lab's own overlay (scripts/lab-scale.ts:
// a staff in 1 m bands, a person 1.80 m tall, lines at the top, the first branch and the lowest leaves, a tape round
// the stem, a bar as wide as the crown, a panel of numbers), laid out from the tree as it was just built. The app
// draws it when its Scale switch is on (scripts/unity-lab-app/Runtime/TreeLabScale.cs), and the views `scale` and
// `scale-bare` are the lab's scale pictures: no perspective, square on, everything in the frame.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { treeMeasures, treeParts } from '../../packages/trees/parts';
import { scaleShot, sceneScale, SCALE_AZ, type Measures, type Scene } from '../lab-scale';
import type { LinkTree, Recipe } from '../lab-link/tree';

export const SCALE_VIEWS = ['scale', 'scale-bare'];
type ScaleSet = { woodOnly?: boolean; scale?: { az?: number; width?: number; height?: number; fill?: number } };
let labSetsText: string | undefined;
/** The lab's sets as text, for a program without the repository beside it. */
export function useScaleSets(text: string): void { labSetsText = text; }
const labSet = (name: string): ScaleSet =>
    (JSON.parse(labSetsText ?? readFileSync(path.join(import.meta.dir, '..', 'lab-sets.json'), 'utf8')).shotSets as Record<string, ScaleSet>)[name] ?? {};

const num = (x: number, digits: number) => Number(x.toFixed(digits));
/** Generator space (z up) to Unity's ground plane, as scripts/engine.ts writes measures.json. */
const flat = ([x, y]: [number, number]) => [num(-x, 4), num(-y, 4)];

/** The tree's measures as the lab's overlay reads them (engine.ts --measures without the search for open feet). */
export function measuresOf(made: LinkTree): { full: ReturnType<typeof treeMeasures>; measures: Measures } {
    const { skeleton, spans, scale } = made.parts, parts = treeParts(skeleton);
    const m = treeMeasures(made.levels[0]!.mesh, spans, parts, scale);
    return {
        full: m,
        measures: {
            heightM: num(m.heightM, 2),
            crown: m.crown && { baseM: num(m.crown.baseM, 2), widestM: num(m.crown.widestM, 2), acrossM: num(m.crown.acrossM, 2), meanM: num(m.crown.meanM, 2), hullUnity: m.crown.hull.map(flat) },
            firstBranchM: m.firstBranchM === null ? null : num(m.firstBranchM, 2), firstBranch: m.firstBranch,
            trunk: m.trunk.map(t => ({ atM: t.atM, diameterM: num(t.diameterM, 3), centreUnity: flat(t.centre) })),
            branches: { limbs: skeleton.limbs.length, sides: skeleton.sides.length, twigs: skeleton.twigs.filter(b => !b.leafTwig).length, leafTwigs: parts.filter(p => p.leafTwig).length, stubs: skeleton.stubs.length },
            cards: skeleton.cards.length,
            triangles: Object.fromEntries(made.levels.filter(l => l.name.startsWith('LOD')).map(l => [l.name, { wood: l.mesh.bark.length / 3, leaves: l.mesh.leaves.length / 3 }])),
        },
    };
}

/** The overlay for a tree, and the room it takes (for the scale views). */
export function sceneOf(measures: Measures, recipe: Recipe): Scene {
    const scene = sceneScale(labSet('scale').scale?.az ?? SCALE_AZ, measures, undefined, `${recipe.species}/${recipe.preset} seed ${recipe.seed}`);
    if (!scene) throw Error('no measures, no scale');
    return scene;
}

/** The room the scale takes, for a camera to hold all of it: its middle, and half its width and height. */
export function frameOf(scene: Scene): { at: number[]; halfWidth: number; halfHeight: number } {
    const [s0, s1] = scene.s, [y0, y1] = scene.y;
    return { at: scene.at((s0 + s1) / 2, (y0 + y1) / 2, scene.middle), halfWidth: Number(((s1 - s0) / 2).toFixed(4)), halfHeight: Number(((y1 - y0) / 2).toFixed(4)) };
}

/** A scale view as a set to send: one picture without perspective; the set draws the overlay (showScale). */
export function scaleSet(view: string, scene: Scene, o: { maxPx?: number; still?: boolean } = {}) {
    const set = labSet(view), shot = scaleShot(scene, set.scale ?? {});
    const k = Math.min(1, (o.maxPx ?? Infinity) / Math.max(shot.width, shot.height));
    return {
        name: view, woodOnly: set.woodOnly ?? false, lod: -1, sunScale: 1, skyScale: 1, sunShadows: true, near: 0.1, hideGround: false, still: o.still ?? true, leafProps: [],
        showScale: true, shots: [{ ...shot, width: Math.round(shot.width * k), height: Math.round(shot.height * k) }],
    };
}
