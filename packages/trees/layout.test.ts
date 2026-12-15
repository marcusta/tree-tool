import { describe, expect, test } from 'bun:test';
import { buildSkeleton, DEFAULT_PARAMS, stemRadiusAt, type TreeParams, type V3 } from './generator';
import { growLayout, layoutReach, type LayoutLimb, type TreeLayout } from './layout';
import { LAYOUTS } from './layouts';
import { presetParams, species } from './species';
import type { WhorledStem } from './whorled';

const P = presetParams('pine', 'balsta');
const stemOf = (Q: TreeParams): WhorledStem => ({
    heightM: Q.heightM, crownBaseM: Q.crownBase * Q.heightM, crownRadiusM: Q.crownRadiusM,
    at: (z: number): V3 => [0, 0, z], radius: (z: number) => stemRadiusAt(Q, z),
});
const grow = (layout: TreeLayout, seed = 1) => growLayout(layout, P.whorled, stemOf(P), seed);
/** The wood grown from a given limb, each branch with the id of the one it leaves in place of that one's index. */
const woodOf = (crown: ReturnType<typeof grow>, id: string) =>
    crown.branches.flatMap((b, i) => {
        const own = crown.ids[i]!;
        if (own !== id && !own.startsWith(`${id}/`) && !own.startsWith(`${id}-`)) return [];
        return [{ ...b, on: b.on && { point: b.on.point, id: crown.ids[b.on.branch] } }];
    });
/** How far p lies from the polyline pts. */
const offLine = (p: V3, pts: V3[]): number => {
    let least = Infinity;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!, b = pts[i]!, ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
        const t = Math.max(0, Math.min(1, (ab[0]! * ap[0]! + ab[1]! * ap[1]! + ab[2]! * ap[2]!) / Math.max(1e-12, ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2)));
        least = Math.min(least, Math.hypot(ap[0]! - t * ab[0]!, ap[1]! - t * ab[1]!, ap[2]! - t * ab[2]!));
    }
    return least;
};
const limb = (over: Partial<LayoutLimb>): LayoutLimb =>
    ({ id: 'a', atM: 4, azimuthDeg: 0, leaveDeg: 70, midDeg: 80, tipDeg: 90, lengthM: 5, baseCm: 12, ...over });

describe('a laid-out tree', () => {
    test('is off unless a preset gives limbs', () => {
        expect(DEFAULT_PARAMS.layout.limbs).toHaveLength(0);
    });

    test('takes its stem from the layout file', () => {
        const file = LAYOUTS['pine-balsta']!;
        expect(P.heightM).toBe(file.stem.heightM);
        expect(200 * stemRadiusAt(P, 1.3)).toBeCloseTo(file.stem.dbhCm, 6);
        expect(P.layout.limbs).toEqual(file.limbs);
        expect(P.crownRadiusM).toBeCloseTo(layoutReach(P.layout), 6);
        // the bark, needles and foot of the preset it names
        expect(P.needles).toEqual(presetParams('pine', 'full').needles);
    });

    test('is the same tree for the same seed', () => {
        expect(grow(P.layout)).toEqual(grow(P.layout));
        expect(grow(P.layout, 2).branches).not.toEqual(grow(P.layout).branches);
    });

    test('gives each limb and fork the diameter it was given', () => {
        const crown = grow(P.layout);
        const walk = (g: { id: string; baseCm: number; forks?: { id: string; baseCm: number }[] }): void => {
            const b = crown.branches[crown.ids.indexOf(g.id)]!;
            expect(200 * b.radii[0]!).toBeCloseTo(g.baseCm, 4);
            for (const f of g.forks ?? []) walk(f);
        };
        for (const L of P.layout.limbs) walk(L);
    });

    test('an edit to a limb moves no other limb, and changes the shoots of none above it', () => {
        const before = grow(P.layout);
        const edited = { ...P.layout, limbs: P.layout.limbs.map(L => L.id === 'mid-3' ? { ...L, azimuthDeg: L.azimuthDeg + 40, lengthM: L.lengthM - 1.5 } : L) };
        const after = grow(edited);
        expect(woodOf(after, 'mid-3')).not.toEqual(woodOf(before, 'mid-3'));
        for (const L of P.layout.limbs) {
            if (L.id === 'mid-3') continue;
            // the limb itself: the same centre line, foot and tip, and the same diameter at the foot. Its girth further
            // out may change, with the shoots it sheds in another light.
            const was = before.branches[before.ids.indexOf(L.id)]!, is = after.branches[after.ids.indexOf(L.id)]!;
            expect(is.pts[0]).toEqual(was.pts[0]!);
            expect(is.pts.at(-1)).toEqual(was.pts.at(-1)!);
            expect(is.radii[0]).toBe(was.radii[0]!);
            for (const p of is.pts) expect(offLine(p, was.pts)).toBeLessThan(0.03);
            // everything on the limbs above: shade falls downwards only
            if (L.atM > 5.6 + 3) expect(woodOf(after, L.id)).toEqual(woodOf(before, L.id));
        }
    });

    test('notes a limb thicker than the stem, and limb wood the stem cannot carry', () => {
        const thick = grow({ leanAzimuthDeg: 0, limbs: [limb({ baseCm: 90 })] }).notes;
        expect(thick.some(n => n.id === 'a' && n.fault)).toBe(true);
        const many = grow({ leanAzimuthDeg: 0, limbs: [0, 1, 2, 3, 4, 5, 6, 7].map(k => limb({ id: `l${k}`, atM: 10, azimuthDeg: 45 * k, baseCm: 22 })) }).notes;
        expect(many.some(n => n.id === 'stem' && n.fault)).toBe(true);
        expect(grow(P.layout).notes.filter(n => n.fault)).toEqual([]);
    });

    test('every layout in the catalogue builds without faults, for several seeds', () => {
        for (const [name, file] of Object.entries(LAYOUTS)) {
            const { presets } = species(file.species);
            const preset = Object.keys(presets).find(k => presets[k]!.layoutFile === name);
            expect(preset, `no preset names ${name}`).toBeDefined();
            for (const seed of [1, 2, 3]) {
                const sk = buildSkeleton(presetParams(file.species, preset!), species(file.species).materials.sprites, seed);
                expect(sk.notes!.filter(n => n.fault).map(n => `${name} ${seed} ${n.id}: ${n.text}`)).toEqual([]);
            }
        }
    });

    test('notes limbs that run through each other', () => {
        // a level limb, and one below it that rises through it
        const notes = grow({ leanAzimuthDeg: 0, limbs: [limb({ id: 'level', atM: 5, leaveDeg: 90, midDeg: 90, tipDeg: 90 }), limb({ id: 'rising', atM: 3, leaveDeg: 55, midDeg: 45, tipDeg: 35, lengthM: 6 })] }).notes;
        expect(notes.some(n => n.fault && n.text.includes('runs through'))).toBe(true);
    });

    test('builds a skeleton with counts near a grown pine\'s', () => {
        const sprites = species('pine').materials.sprites;
        const laid = buildSkeleton(P, sprites, 1), grown = buildSkeleton(presetParams('pine', 'full'), sprites, 1);
        expect(laid.limbs.length).toBe(P.layout.limbs.length);
        expect(laid.notes).toBeDefined();
        expect(grown.notes).toBeUndefined();
        for (const k of ['twigs', 'cards'] as const) {
            expect(laid[k].length).toBeGreaterThan(0.6 * grown[k].length);
            expect(laid[k].length).toBeLessThan(1.4 * grown[k].length);
        }
    });
});
