// The park broadleaf's optional foliage controls (needles.sprayRun, needles.skyShade, lods[n].twigKeep): off, each
// leaves the tree exactly as it was; on, each does what it promises.
import { expect, test } from 'bun:test';
import { presetParams, species } from './species';
import { buildSkeleton, cardSkyExposure, generateTree, keptTwigs, triangles, type TreeLodSpec, type TreeMesh, type TreeParams } from './generator';

const sp = species('park-broadleaf');
// Baseline with the optional foliage controls off so each test isolates its control cleanly.
const park = (over: (p: TreeParams) => void = () => {}): TreeParams => {
    const p = presetParams('park-broadleaf', 'park');
    p.needles.sprayRun = 0; p.needles.skyShade = 0; p.needles.woodShade = 0; p.needles.shadeFloor = 0; p.needles.foldDeg = 0;
    over(p);
    return p;
};
const plainLods: TreeLodSpec[] = sp.lods!.map((l, i) => ({
    ...l,
    ...(i === 0 ? { twig: 3, cards: 1, cardCols: 1 } : {}),
    twigKeep: 0,
    thinEven: 0,
}));
const same = (a: TreeMesh, b: TreeMesh) => {
    for (const k of ['positions', 'normals', 'uv', 'uv3', 'alpha', 'wind', 'shade', 'bark', 'leaves'] as const) expect(a[k]).toEqual(b[k]);
};

test('off, the new foliage controls leave the park broadleaf as it was', () => {
    const before = generateTree(park(), sp.materials, 1, plainLods);
    const zeros = generateTree(park(p => { p.needles.sprayRun = 0; p.needles.skyShade = 0; }), sp.materials, 1,
        plainLods.map(l => ({ ...l, twigKeep: 0 })));
    before.lods.forEach((m, i) => same(zeros.lods[i]!, m));
    // twigKeep does nothing while the level draws its twigs anyway
    const drawn = generateTree(park(), sp.materials, 1, plainLods.map((l, i) => (i === 0 ? { ...l, twigKeep: 0.3 } : l)));
    same(drawn.lods[0]!, before.lods[0]!);
});

test('sprayRun: sprays shrink towards a shoot\'s tip, neighbours never lie in one plane, cards and area kept', () => {
    const off = buildSkeleton(park(), sp.materials.sprites, 1);
    const on = buildSkeleton(park(p => { p.needles.sprayRun = 1; }), sp.materials.sprites, 1);
    expect(on.cards.length).toBe(off.cards.length);
    const area = (cs: typeof on.cards) => cs.reduce((s, c) => s + c.len * c.len, 0);
    expect(area(on.cards) / area(off.cards)).toBeGreaterThan(0.9);
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const tips = on.cards.filter(c => c.fromTip === 0), inner = on.cards.filter(c => (c.fromTip ?? 0) >= 0.66);
    expect(tips.length).toBeGreaterThan(100);
    expect(inner.length).toBeGreaterThan(100);
    expect(mean(tips.map(c => c.len))).toBeLessThan(0.85 * mean(inner.map(c => c.len)));
    // within a bud's clump (4 cards in a row), the terminal spray at the bud is the smallest on average
    const terminal: number[] = [], lateral: number[] = [];
    for (let i = 0; i + 3 < on.cards.length; i += 4) { terminal.push(on.cards[i + 3]!.len); lateral.push(on.cards[i]!.len, on.cards[i + 1]!.len, on.cards[i + 2]!.len); }
    expect(mean(terminal)).toBeLessThan(0.9 * mean(lateral));
    // neighbouring cards of a clump: the share of pairs whose planes lie within 25 degrees of each other
    const flat = (cs: typeof on.cards) => {
        let n = 0, near = 0;
        for (let i = 0; i + 1 < cs.length; i++) {
            if (Math.floor(i / 4) !== Math.floor((i + 1) / 4)) continue;
            const a = cs[i]!, b = cs[i + 1]!;
            const na = [a.w[1] * a.a[2] - a.w[2] * a.a[1], a.w[2] * a.a[0] - a.w[0] * a.a[2], a.w[0] * a.a[1] - a.w[1] * a.a[0]];
            const nb = [b.w[1] * b.a[2] - b.w[2] * b.a[1], b.w[2] * b.a[0] - b.w[0] * b.a[2], b.w[0] * b.a[1] - b.w[1] * b.a[0]];
            const d = Math.abs(na[0]! * nb[0]! + na[1]! * nb[1]! + na[2]! * nb[2]!) / Math.hypot(...na) / Math.hypot(...nb);
            n++; if (d > Math.cos(25 * Math.PI / 180)) near++;
        }
        return near / n;
    };
    expect(flat(on.cards)).toBeLessThan(0.5 * flat(off.cards));
    // the leaf triangles stay as they were
    const a = generateTree(park(), sp.materials, 1, plainLods), b = generateTree(park(p => { p.needles.sprayRun = 1; }), sp.materials, 1, plainLods);
    a.lods.forEach((m, i) => expect(b.lods[i]!.leaves.length).toBe(m.leaves.length));
});

test('skyShade: cards inside the crown and under it see less sky than those on its top, the same at every LOD', () => {
    const sk = buildSkeleton(park(), sp.materials.sprites, 1), sky = cardSkyExposure(sk);
    const top = Math.max(...sk.cards.map(c => c.p[2]));
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const high = sk.cards.flatMap((c, i) => (c.p[2] > top - 1 ? [sky[2 * i]!] : []));
    const inside = sk.cards.flatMap((c, i) => (Math.hypot(c.p[0] - sk.centre[0], c.p[1] - sk.centre[1]) < 0.35 * sk.crownR && c.p[2] < top - 3 ? [sky[2 * i]!] : []));
    expect(high.length).toBeGreaterThan(50);
    expect(inside.length).toBeGreaterThan(50);
    expect(mean(high)).toBeGreaterThan(0.85);
    expect(mean(inside)).toBeLessThan(0.65);   // 0.60 since the scaffold reaches the crown's shell (more of the inside is open to the side)
    expect(mean(high) - mean(inside)).toBeGreaterThan(0.35);

    const on = generateTree(park(p => { p.needles.skyShade = 1; }), sp.materials, 1, plainLods);
    const off = generateTree(park(), sp.materials, 1, plainLods);
    on.lods.forEach((m, i) => { expect(m.positions).toEqual(off.lods[i]!.positions); expect(m.bark).toEqual(off.lods[i]!.bark); });
    // a card's base vertex carries the same shade at every LOD (the cards' exposure, not the level's)
    const baseShade = (m: TreeMesh, lod: TreeLodSpec) => {
        const first = m.positions.length / 3 - m.leaves.length / 6 * 4;   // 1 x 1 cards: 4 vertices, 2 triangles each
        const out = new Map<number, number>();
        let v = first;
        sk.cards.forEach((c, i) => { if (c.keep < lod.cards) { out.set(i, m.shade![v]!); v += 4; } });
        return out;
    };
    const l0 = baseShade(on.lods[0]!, plainLods[0]!), l2 = baseShade(on.lods[2]!, plainLods[2]!);
    expect(l2.size).toBeGreaterThan(500);
    for (const [i, s] of l2) expect(Math.abs(s - l0.get(i)!)).toBeLessThan(1e-6);
    expect([...l0.values()].some(s => s < 0.4)).toBe(true);
});

test('twigKeep: with twig 0 the most exposed thin shoots come back, about a pixel wide at 3 m, within the budget', () => {
    const budget: TreeLodSpec = { ...plainLods[0]!, twig: 0, cards: 0.7 };
    const bare = generateTree(park(), sp.materials, 1, [budget]);
    const kept = generateTree(park(), sp.materials, 1, [{ ...budget, twigKeep: 0.3 }]);
    expect(kept.lods[0]!.leaves).toEqual(bare.lods[0]!.leaves.map(i => i + (kept.lods[0]!.positions.length - bare.lods[0]!.positions.length) / 3));
    expect(triangles(kept.lods[0]!)).toBeGreaterThan(triangles(bare.lods[0]!));
    expect(triangles(kept.lods[0]!)).toBeLessThan(35000);
    const sk = buildSkeleton(park(), sp.materials.sprites, 1);
    const shoots = sk.twigs.filter(b => !b.leafTwig), chosen = keptTwigs(sk, 0.3);
    expect(chosen.length).toBe(Math.round(0.3 * shoots.length));
    expect(chosen.every(b => b.radii.every(r => r >= 0.0009) && !b.leafTwig)).toBe(true);
    // exposed first: the kept shoots' ends lie higher and further out than the shoots' on average
    const out = (bs: typeof shoots) => bs.reduce((s, b) => s + Math.hypot(b.pts.at(-1)![0] - sk.centre[0], b.pts.at(-1)![1] - sk.centre[1], b.pts.at(-1)![2] - sk.centre[2]), 0) / bs.length;
    expect(out(chosen)).toBeGreaterThan(out(shoots));
});

test('woodShade: off the same mesh; on, wood under foliage is shaded more than wood in the open, the stem below the crown kept', () => {
    const off = generateTree(park(), sp.materials, 1, plainLods);
    const zero = generateTree(park(p => { p.needles.woodShade = 0; }), sp.materials, 1, plainLods);
    off.lods.forEach((m, i) => same(zero.lods[i]!, m));
    const on = generateTree(park(p => { p.needles.woodShade = 1; }), sp.materials, 1, plainLods);
    const m0 = on.lods[0]!, o0 = off.lods[0]!;
    expect(m0.positions).toEqual(o0.positions);
    const sk = buildSkeleton(park(), sp.materials.sprites, 1);
    // the crown's lowest and highest leaf in the mesh itself (a guided tree's mesh is scaled to its height, so the
    // skeleton's own heights are not the mesh's)
    let low = Infinity, top = -Infinity;
    for (const i of new Set(m0.leaves)) { low = Math.min(low, m0.positions[3 * i + 2]!); top = Math.max(top, m0.positions[3 * i + 2]!); }
    const wood = new Set(m0.bark);
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const below: number[] = [], inside: number[] = [], open: number[] = [];
    for (const i of wood) {
        const x = m0.positions[3 * i]!, y = m0.positions[3 * i + 1]!, z = m0.positions[3 * i + 2]!;
        if (z < low) { below.push(i); continue; }
        const r = Math.hypot(x - sk.centre[0], y - sk.centre[1]);
        if (r < 0.35 * sk.crownR && z < top - 3 && z > low + 1.5) inside.push(m0.shade![i]!);
        else if (z > top - 1.5) open.push(m0.shade![i]!);
    }
    for (const i of below) expect(m0.shade![i]).toBe(o0.shade![i]!);
    expect(below.length).toBeGreaterThan(100);
    expect(inside.length).toBeGreaterThan(100);
    expect(open.length).toBeGreaterThan(20);
    expect(mean(inside)).toBeLessThan(mean(open) - 0.2);
    // the leaves are untouched
    const firstLeaf = Math.min(...m0.leaves);
    expect(m0.shade!.slice(firstLeaf)).toEqual(o0.shade!.slice(firstLeaf));
});
