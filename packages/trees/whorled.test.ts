import { describe, expect, test } from 'bun:test';
import { DEFAULT_PARAMS, generateTreeParts, skeletonBranches, type V3 } from './generator';
import { subtree, treeParts } from './parts';
import { presetLods, presetParams, species } from './species';

const len = (v: V3): number => Math.hypot(v[0], v[1], v[2]);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const pine = (seed: number) => generateTreeParts(presetParams('pine', 'full'), species('pine').materials, seed, presetLods(species('pine'), 'full'));

describe('the pine\'s whorled crown', () => {
    const trees = [1, 2, 3, 4].map(pine);

    test('is off unless a preset asks for it', () => {
        expect(DEFAULT_PARAMS.whorled.years).toBe(0);
    });

    test('is the same tree for the same seed', () => {
        expect(pine(1).tree.lods[0]!.positions).toEqual(trees[0]!.tree.lods[0]!.positions);
    });

    test('every limb starts at a point of the stem, no thicker than a third of it', () => {
        for (const { skeleton: k } of trees) for (const b of k.limbs) {
            const i = k.trunk.pts.indexOf(b.pts[0]!);
            expect(i).toBeGreaterThan(0);
            expect(b.radii[0]!).toBeLessThanOrEqual(0.34 * k.trunk.radii[i]!);
        }
    });

    test('limbs come in whorls, and leave the stem wide', () => {
        for (const { skeleton: k } of trees) {
            const whorls = new Map<V3, number>();
            for (const b of k.limbs) whorls.set(b.pts[0]!, (whorls.get(b.pts[0]!) ?? 0) + 1);
            expect(whorls.size).toBeLessThan(0.75 * k.limbs.length);
            const angles = k.limbs.map(b => { const d = sub(b.pts[1]!, b.pts[0]!); return Math.acos(d[2] / len(d)) * 180 / Math.PI; }).sort((a, b) => a - b);
            const middle = angles[angles.length >> 1]!;
            expect(middle).toBeGreaterThan(55);
            expect(middle).toBeLessThan(85);
        }
    });

    test('no limb goes back through the stem', () => {
        for (const { skeleton: k } of trees) for (const b of k.limbs) for (const p of b.pts.slice(2)) {
            const j = k.trunk.pts.findIndex(q => q[2] > p[2]);
            if (j < 1) continue;
            const q = k.trunk.pts[j]!;
            expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(k.trunk.radii[j]!);
        }
    });

    test('a dead limb is a grown branch: it bends, thins out and carries side branches; the other dead wood is short stubs', () => {
        let grown = 0, forked = 0;
        for (const { skeleton: k } of trees) {
            const parts = treeParts(k);
            parts.forEach((p, i) => {
                if (p.kind === 'stub') expect(p.branch.len - k.trunk.radii[k.trunk.pts.indexOf(p.branch.pts[0]!)]!).toBeLessThan(0.35);
                if (p.kind !== 'limb' || subtree(parts, i).cards.length) return;
                const b = p.branch;
                grown++;
                expect(b.len / len(sub(b.pts[b.pts.length - 1]!, b.pts[0]!))).toBeGreaterThan(1.005);
                expect(b.radii[b.radii.length - 2]!).toBeLessThan(0.8 * b.radii[0]!);
                if (p.children.length) forked++;
            });
        }
        expect(grown).toBeGreaterThan(3);
        expect(forked).toBeGreaterThan(0.6 * grown);
    });

    test('reaches out on every side, with a tree\'s worth of needles within the budget', () => {
        for (const { tree, skeleton: k } of trees) {
            const reach = [0, 0, 0, 0];
            for (const c of k.cards) {
                const q = Math.floor((Math.atan2(c.p[1], c.p[0]) + Math.PI) / (Math.PI / 2)) % 4;
                reach[q] = Math.max(reach[q]!, Math.hypot(c.p[0], c.p[1]));
            }
            expect(Math.min(...reach)).toBeGreaterThan(3.5);
            const tris = tree.lods.map(l => (l.bark.length + l.leaves.length) / 3);
            expect(tris[0]!).toBeLessThan(45000);
            expect(tris[1]!).toBeLessThan(6500);
            expect(tris[2]!).toBeLessThan(3200);
        }
    });

    test('the young pine\'s crown is a rounded box, not a cone: as wide in its upper half as in its lower, needles low down, one side fuller, few shoots with air between', () => {
        const sp = species('pine'), lods = presetLods(sp, 'young')!;
        let uneven = 0;
        for (const h of [6, 7.5, 9]) for (const seed of [1, 2, 3, 4]) {
            const p = presetParams('pine', 'young'), k = h / p.heightM;
            p.heightM = h; p.crownRadiusM *= k; p.trunkRadiusM *= k;
            const { tree, skeleton: sk } = generateTreeParts(p, sp.materials, seed, lods);
            const feet = Math.min(...sk.limbs.map(l => l.pts[0]![2]));
            expect(feet).toBeGreaterThan(1); expect(feet).toBeLessThan(2.2);
            expect(Math.min(...sk.cards.map(c => c.p[2]))).toBeLessThan(0.3 * h);
            // the reach of the needles in the lower and the upper half of the crown: nine cards in ten are within it
            const from = p.crownBase * h, mid = (from + h) / 2;
            const reach = (of: typeof sk.cards): number => { const r = of.map(c => Math.hypot(c.p[0], c.p[1])).sort((a, b) => a - b); return r[Math.floor(0.9 * r.length)]!; };
            const low = reach(sk.cards.filter(c => c.p[2] < mid)), high = reach(sk.cards.filter(c => c.p[2] >= mid));
            expect(high / low).toBeGreaterThan(0.7); expect(high / low).toBeLessThan(1.35);
            // how far the needles' middle stands off the stem, for the crown's radius
            const n = sk.cards.length, x = sk.cards.reduce((s, c) => s + c.p[0], 0) / n, y = sk.cards.reduce((s, c) => s + c.p[1], 0) / n;
            uneven += Math.hypot(x, y) / p.crownRadiusM / 12;
            const tris = tree.lods.map(m => (m.bark.length + m.leaves.length) / 3);
            expect(tris[0]!).toBeLessThan(14000); expect(tris[1]!).toBeLessThan(3500); expect(tris[2]!).toBeLessThan(2000);
            // whorled.airM: few shoots, with sky between them
            expect(sk.twigs.length).toBeLessThan(320);
        }
        expect(uneven).toBeGreaterThan(0.08);
    });

    test('a limb over the collar limit grows out of the stem: its wood starts on the stem\'s bark, far wider than the limb, not as a pipe stuck in it', () => {
        for (const preset of ['young', 'full']) for (const seed of [1, 2, 3]) {
            const lods = presetLods(species('pine'), preset)!;
            const { tree, skeleton: sk, spans, scale } = generateTreeParts(presetParams('pine', preset), species('pine').materials, seed, lods);
            const m = tree.lods[0]!, rings = spans[0]!.rings;
            skeletonBranches(sk).forEach((b, i) => {
                if (!sk.limbs.includes(b) || b.radii[0]! < lods[0]!.collarMinM!) return;
                const from = rings[4 * i]!, n = rings[4 * i + 1]!;
                let off = 0;
                for (let k = 0; k < n; k++) off += len(sub([0, 1, 2].map(a => m.positions[3 * (from + k) + a]! / scale) as V3, b.pts[0]!)) / n;
                expect(off).toBeGreaterThan(1.6 * b.radii[0]!);
            });
        }
    });

    test('a tiling bark keeps its scale: one tile is as tall as it is wide on the stem, at any girth (bark.byGirth)', () => {
        const p = presetParams('pine', 'young');
        const build = (byGirth: boolean) => generateTreeParts({ ...p, bark: { ...p.bark, byGirth } }, species('pine').materials, 1, presetLods(species('pine'), 'young'));
        const { tree, spans, skeleton: sk, scale } = build(true), m = tree.lods[0]!;
        // straight up the stem from ring to ring, above the root flare: v gained against the girth there
        const [first, n] = [spans[0]!.rings[0]!, spans[0]!.rings[1]!], at = (v: number) => [m.positions[3 * v + 2]! / scale, m.uv[2 * v + 1]!] as const;
        let tall = 0, count = 0;
        for (let r = 0; at(first + r * n)[0] < 0.7 * p.heightM; r++) {
            const [z0, v0] = at(first + r * n), [z1, v1] = at(first + (r + 1) * n);
            if (z0 < 1.2 || z1 <= z0) continue;
            const j = sk.trunk.pts.findIndex(q => q[2] >= z0), tile = Math.PI * sk.trunk.radii[j]!;   // two tiles go round the stem
            tall += (z1 - z0) / (Math.abs(v1 - v0) * tile); count++;
        }
        expect(count).toBeGreaterThan(2);
        expect(tall / count).toBeGreaterThan(0.8); expect(tall / count).toBeLessThan(1.25);
    });
});
