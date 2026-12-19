// The reduction's promises (docs/tree-simulator.md, "The last step"): each level stays within its triangle budget,
// its cards hold the grown tree's needle area, every card sits on drawn wood, no needles are further than the level's
// reach from drawn wood, and a finer level draws every branch a coarser one draws.
import { beforeAll, expect, test } from 'bun:test';
import { generateTreeParts, skeletonBranches, triangles, type TreeLodSpec, type TreeMesh } from './generator';
import { LINE_SPAN_M, LINE_TOLERANCE_M, Reduction, simplify, type ReduceLevel, type ReduceSprite } from './reduce';
import { withoutLowWhorls } from './simulator/cut';
import { grow, type GrownTree } from './simulator/grow';
import { profile } from './simulator/profiles';
import { presetLods, presetParams, species } from './species';

const sp = species('pine'), params = presetParams('pine', 'grown'), lods = presetLods(sp, 'grown')!;
const sprites: ReduceSprite[] = sp.materials.sprites.map(s => ({ sizeM: s.sizeM ?? 0, leafAreaM2: s.dry ? 0 : s.leafAreaM2 ?? 0, weight: s.weight }));
const levelOf = (l: TreeLodSpec): ReduceLevel => ({ budget: l.budget!, cardM: l.cardM!, limb: l.limb, side: l.side, twig: l.twig, segStep: l.segStep,
    smooth: l.smooth ?? 0, cardTriangles: 2 * l.cardRows * (l.cardCols ?? 1), collarMinM: l.collarMinM ?? 0 });
const levels = lods.filter(l => l.budget && l.cardM).map(levelOf);

let tree: GrownTree, red: Reduction;
let built: ReturnType<typeof generateTreeParts>;
beforeAll(() => {
    const S = params.simulated;
    tree = grow(profile(S.profile).growth, { seed: 1, site: { curve: S.curve, index: S.index, regeneration: S.regeneration }, age: S.age });
    red = new Reduction(tree);
    built = generateTreeParts(params, sp.materials, 1, lods);
});

type P = [number, number, number];
const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The distance from q to a line of points. */
function toLine(q: P, line: readonly { p: P }[]): number {
    let best = Infinity;
    for (let k = 1; k < line.length; k++) {
        const a = line[k - 1]!.p, b = line[k]!.p, d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / L2)) : 0;
        best = Math.min(best, dist(q, [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]));
    }
    return line.length === 1 ? dist(q, line[0]!.p) : best;
}

test('the pine has three budgeted levels and sprites that state their size and needle area', () => {
    expect(levels.map(l => l.budget)).toEqual([33000, 6500, 3200]);
    expect(sprites.filter(s => s.leafAreaM2 > 0 && s.sizeM > 0).length).toBeGreaterThan(0);
});

test('a branch is drawn only where its parent is, and a longer reach draws a subset', () => {
    const l = levels[0]!, near = red.drawn(l, 0.6), far = red.drawn(l, 1.5);
    near.forEach((d, i) => { if (d && tree.branches[i]!.parent >= 0) expect(near[tree.branches[i]!.parent]).toBe(true); });
    far.forEach((d, i) => { if (d) expect(near[i]).toBe(true); });
    expect(far.filter(Boolean).length).toBeLessThan(near.filter(Boolean).length);
});

test('no needled shoot is further than the reach from drawn wood', () => {
    const l = levels[0]!, reach = 0.8, drawn = red.drawn(l, reach);
    let worst = 0;
    tree.branches.forEach((b, i) => {
        if (drawn[i]) return;
        // the first branch on the way down that is not drawn stands on drawn wood
        let top = i;
        while (tree.branches[top]!.parent >= 0 && !drawn[tree.branches[top]!.parent]!) top = tree.branches[top]!.parent;
        const foot = tree.branches[top]!.nodes[0]!.p;
        b.nodes.forEach((n, k) => { if ((b.needles[k] ?? 0) > 0) worst = Math.max(worst, dist(n.p, foot)); });
    });
    expect(worst).toBeLessThanOrEqual(reach + 1e-9);
});

test('each level fits its budget and the wood estimate is close to the drawn wood', () => {
    const l = levels[0]!, reach = red.reachFor(l, 20000);
    expect(red.woodTriangles(l, red.drawn(l, reach))).toBeLessThanOrEqual(20000);
    built.tree.lods.forEach((m, i) => { if (lods[i]!.budget) expect(triangles(m)).toBeLessThanOrEqual(lods[i]!.budget!); });
    expect((built.tree.notes ?? []).filter(n => n.includes('over its budget'))).toEqual([]);
});

test("the cards of every level hold the grown tree's needle area", () => {
    for (const l of levels) {
        const cards = red.cards(l, red.drawn(l, 1), sprites, 5), sum = cards.reduce((s, c) => s + c.areaM2, 0);
        expect(Math.abs(sum - red.areaM2) / red.areaM2).toBeLessThan(1e-9);
        // the drawn card holds what its picture shows at its length
        for (const c of cards.slice(0, 50)) expect(sprites[c.sprite]!.leafAreaM2 * (c.len / sprites[c.sprite]!.sizeM) ** 2).toBeCloseTo(c.areaM2, 9);
    }
    const reduced = built.tree.reduced!;
    expect(reduced.length).toBe(levels.length + lods.filter(l => !l.budget).length);
    for (const r of reduced) expect(Math.abs(r.leafAreaM2 - r.grownLeafAreaM2) / r.grownLeafAreaM2).toBeLessThan(0.05);
});

test('a card stands on the wood that carries it', () => {
    const l = levels[1]!, drawn = red.drawn(l, 1.2);
    for (const c of red.cards(l, drawn, sprites, 3)) {
        if (c.support >= 0) expect(drawn[c.support]).toBe(true);
        expect(toLine(c.p, c.support < 0 ? tree.stem : tree.branches[c.support]!.nodes)).toBeLessThan(1e-6);
        expect(Math.hypot(...c.a)).toBeCloseTo(1, 9);
    }
});

test('a finer level draws every branch of a coarser one', () => {
    const reduced = built.tree.reduced!;
    for (let i = 1; i < reduced.length; i++) {
        expect(reduced[i]!.reachM).toBeGreaterThanOrEqual(reduced[i - 1]!.reachM);
        expect(reduced[i]!.branches).toBeLessThanOrEqual(reduced[i - 1]!.branches);
    }
});

test('a drawn line keeps its ends and leaves no node further than the tolerance from it', () => {
    for (const b of tree.branches.slice(0, 400)) {
        const kept = simplify(b.nodes, LINE_TOLERANCE_M, LINE_SPAN_M);
        expect(kept[0]).toBe(0);
        expect(kept[kept.length - 1]).toBe(b.nodes.length - 1);
        const line = kept.map(k => b.nodes[k]!);
        for (const n of b.nodes) expect(toLine(n.p, line)).toBeLessThanOrEqual(LINE_TOLERANCE_M + 1e-9);
        for (let k = 1; k < line.length; k++) {
            // a span is longer than LINE_SPAN_M only where one grown node already is
            if (line[k]!.along - line[k - 1]!.along > LINE_SPAN_M) expect(kept[k]! - kept[k - 1]!).toBe(1);
        }
    }
});

test('normals are of unit length and the bark of the stem faces outward', () => {
    const m: TreeMesh = built.tree.lods[0]!, stem = built.tree.stem;
    for (let i = 0; i < m.normals.length; i += 3) expect(Math.hypot(m.normals[i]!, m.normals[i + 1]!, m.normals[i + 2]!)).toBeCloseTo(1, 3);
    // bark vertices on the stem between 2 and 6 m: their normals point away from the stem's centre line
    let out = 0, all = 0;
    const seen = new Set<number>();
    for (const v of m.bark) {
        if (seen.has(v)) continue;
        seen.add(v);
        const p: P = [m.positions[3 * v]!, m.positions[3 * v + 1]!, m.positions[3 * v + 2]!];
        if (p[2] < 2 || p[2] > 6) continue;
        const k = Math.max(1, stem.findIndex(s => s.point[2] >= p[2])), a = stem[k - 1]!, b = stem[k]!;
        const t = (p[2] - a.point[2]) / Math.max(1e-9, b.point[2] - a.point[2]), R = a.radiusM + (b.radiusM - a.radiusM) * t;
        const dx = p[0] - (a.point[0] + (b.point[0] - a.point[0]) * t), dy = p[1] - (a.point[1] + (b.point[1] - a.point[1]) * t), r = Math.hypot(dx, dy);
        if (Math.abs(r - R) > 0.08 * R) continue;
        all++;
        if (dx * m.normals[3 * v]! + dy * m.normals[3 * v + 1]! > 0) out++;
    }
    expect(all).toBeGreaterThan(50);
    expect(out / all).toBeGreaterThan(0.98);
});

test('each drawn LOD0 branch of collar girth has room for a rim, shoulder and neck before its next ring', () => {
    const { wood, rings } = built.spans[0]!, mesh = built.tree.lods[0]!;
    expect(mesh.missedCollars ?? 0).toBe(0);
    let checked = 0;
    skeletonBranches(built.skeleton).forEach((b, i) => {
        if (!i || b.radii[0]! < levels[0]!.collarMinM || wood[2 * i] === wood[2 * i + 1]) return;
        const start = rings[4 * i]!, count = rings[4 * i + 1]!, last = rings[4 * i + 2]!;
        expect(last - start).toBeGreaterThanOrEqual(3 * count);
        checked++;
    });
    expect(checked).toBeGreaterThan(0);
});

test('skipWhorls cuts the lowest whorls off the grown tree, and each level still fits its budget', () => {
    const high = generateTreeParts({ ...params, skipWhorls: 2 }, sp.materials, 1, lods);
    const lowest = (b: typeof built): number => Math.min(...b.skeleton.limbs.map(l => l.pts[0]![2]));
    const left = withoutLowWhorls(tree, 2), from = Math.min(...left.branches.filter(b => b.parent < 0).map(b => b.nodes[0]!.p[2]));
    expect(from).toBeGreaterThan(Math.min(...tree.branches.filter(b => b.parent < 0).map(b => b.nodes[0]!.p[2])) + 1);
    expect(lowest(high)).toBeGreaterThanOrEqual(from - 1e-6);
    expect(lowest(high)).toBeGreaterThan(lowest(built));
    expect(high.skeleton.stemHeight).toBe(built.skeleton.stemHeight);
    high.tree.lods.forEach((m, i) => expect(triangles(m)).toBeLessThanOrEqual(levels[i]!.budget));
});
