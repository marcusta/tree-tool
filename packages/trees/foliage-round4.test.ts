// The park broadleaf's round-4 foliage options (needles.shadeFloor, lods[n].thinEven, needles.shootLeaves): off, each
// leaves the tree exactly as it was; on, each does what it promises.
import { expect, test } from 'bun:test';
import { presetParams, species } from './species';
import { buildSkeleton, cardSkyExposure, generateTree, liftShade, thinEvenly, triangles, type TreeLodSpec, type TreeMesh, type TreeParams } from './generator';

const sp = species('park-broadleaf');
const park = (over: (p: TreeParams) => void = () => {}): TreeParams => {
    const p = presetParams('park-broadleaf', 'park');
    p.needles.shadeFloor = 0; p.needles.shootLeaves = 0;
    over(p);
    return p;
};
const same = (a: TreeMesh, b: TreeMesh) => {
    for (const k of ['positions', 'normals', 'uv', 'uv3', 'alpha', 'wind', 'shade', 'bark', 'leaves'] as const) expect(a[k]).toEqual(b[k]);
};
const plainLods: TreeLodSpec[] = sp.lods!.map(l => ({ ...l, cardCols: 1, thinEven: 0 }));
const budget: TreeLodSpec = { ...plainLods[0]!, twig: 0, cards: 0.7, twigKeep: 0.3 };
const sky = (p: TreeParams) => { p.needles.skyShade = 1; p.needles.sprayRun = 1; };

test('off, the round-4 options leave the park broadleaf as it was', () => {
    const before = generateTree(park(sky), sp.materials, 1, [budget, ...plainLods.slice(1)]);
    const zeros = generateTree(park(p => { sky(p); p.needles.shadeFloor = 0; p.needles.shootLeaves = 0; }), sp.materials, 1,
        [{ ...budget, thinEven: 0 }, ...plainLods.slice(1).map(l => ({ ...l, thinEven: 0 }))]);
    before.lods.forEach((m, i) => same(zeros.lods[i]!, m));
    // thinEven does nothing on a level that keeps every card
    const full: TreeLodSpec = { ...plainLods[0]!, cards: 1 };
    const all = generateTree(park(sky), sp.materials, 1, [{ ...full, thinEven: 1 }]);
    same(all.lods[0]!, generateTree(park(sky), sp.materials, 1, [full]).lods[0]!);
}, 60000);

test('shadeFloor: the darkest leaves keep a share of their light, shades above the knee unchanged, the wood untouched', () => {
    expect(liftShade(0, 0.3)).toBeCloseTo(0.3, 9);
    expect(liftShade(0.6, 0.3)).toBe(0.6);
    expect(liftShade(0.9, 0.3)).toBe(0.9);
    for (let x = 0; x < 1; x += 0.01) expect(liftShade(x + 0.01, 0.3)).toBeGreaterThanOrEqual(liftShade(x, 0.3));   // monotone
    const off = generateTree(park(sky), sp.materials, 1, [budget]).lods[0]!;
    const on = generateTree(park(p => { sky(p); p.needles.shadeFloor = 0.3; }), sp.materials, 1, [budget]).lods[0]!;
    expect(on.positions).toEqual(off.positions);
    const firstLeaf = Math.min(...off.leaves);
    expect(on.shade!.slice(0, firstLeaf)).toEqual(off.shade!.slice(0, firstLeaf));
    const a = off.shade!.slice(firstLeaf), b = on.shade!.slice(firstLeaf);
    expect(Math.min(...b)).toBeGreaterThanOrEqual(0.3);
    expect(Math.min(...a)).toBeLessThan(0.3);
    a.forEach((x, i) => { if (x >= 0.6) expect(b[i]).toBe(x); else expect(b[i]!).toBeGreaterThan(x - 1e-12); });
});

test('thinEven: the same number of cards, dropped where they are densest; sparse cards kept, the crown not closed', () => {
    // on the crown with no limit on the bow (sagMaxDeg 0): its hanging shoots gather the cards into bundles, which is
    // what even thinning is for (local density's spread over its mean 0.60 there, 0.43 with the limit, where a
    // random choice is already as even as this one)
    const sk = buildSkeleton(park(p => { sky(p); p.grown.sagMaxDeg = 0; }), sp.materials.sprites, 1), n = sk.cards.length;
    const kept = thinEvenly(sk, 0.7, 1);
    expect(kept.reduce((s, k) => s + k, 0)).toBe(Math.round(0.7 * n));
    // local density of each card (middles within 0.45 m), among all cards and among the kept
    const mid = sk.cards.map(c => [c.p[0] + c.a[0] * c.len / 2, c.p[1] + c.a[1] * c.len / 2, c.p[2] + c.a[2] * c.len / 2]);
    const cell = 0.45, hash = new Map<string, number[]>(), key = (p: number[]) => p.map(v => Math.floor(v / cell)).join(',');
    mid.forEach((p, i) => { const k = key(p); (hash.get(k) ?? hash.set(k, []).get(k)!).push(i); });
    const density = (keep: (i: number) => boolean) => mid.map((p, i) => {
        let c = 0;
        const [cx, cy, cz] = p.map(v => Math.floor(v / cell)) as [number, number, number];
        for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++)
            for (const j of hash.get(`${x},${y},${z}`) ?? []) if (j !== i && keep(j) && Math.hypot(mid[j]![0]! - p[0]!, mid[j]![1]! - p[1]!, mid[j]![2]! - p[2]!) < cell) c++;
        return c;
    });
    const all = density(() => true);
    const sorted = [...all].sort((x, y) => x - y), sparse = sorted[Math.floor(0.2 * n)]!, dense = sorted[Math.floor(0.8 * n)]!;
    const share = (pick: (i: number) => boolean, keep: (i: number) => boolean) => {
        let k = 0, t = 0;
        for (let i = 0; i < n; i++) if (pick(i)) { t++; if (keep(i)) k++; }
        return k / t;
    };
    const even = (i: number) => kept[i] === 1, random = (i: number) => sk.cards[i]!.keep < 0.7;
    // the sparsest fifth is kept almost whole, the densest fifth loses more than a random choice takes
    expect(share(i => all[i]! <= sparse, even)).toBeGreaterThan(0.9);
    expect(share(i => all[i]! >= dense, even)).toBeLessThan(share(i => all[i]! >= dense, random) - 0.1);
    // the kept cards' densities are more even (smaller spread over their mean) than a random choice's
    const spread = (keep: (i: number) => boolean) => {
        const d = density(keep).filter((_, i) => keep(i)), m = d.reduce((s, x) => s + x, 0) / d.length;
        return Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / d.length) / m;
    };
    expect(spread(even)).toBeLessThan(0.85 * spread(random));
    // sheltered cards go before exposed ones
    const exp = cardSkyExposure(sk), lit = (i: number) => exp[2 * i]! + exp[2 * i + 1]! > 1.2, dark = (i: number) => exp[2 * i]! + exp[2 * i + 1]! < 0.5;
    expect(share(lit, even)).toBeGreaterThan(share(dark, even));
    // the mesh: about as many leaf triangles as the random choice
    const r = generateTree(park(sky), sp.materials, 1, [budget]).lods[0]!, e = generateTree(park(sky), sp.materials, 1, [{ ...budget, thinEven: 1 }]).lods[0]!;
    expect(Math.abs(e.leaves.length - r.leaves.length) / r.leaves.length).toBeLessThan(0.02);
}, 60000);

test('shootLeaves: small leaves along exposed bare wood and beyond exposed tips; the rest of the tree unchanged', () => {
    const off = buildSkeleton(park(sky), sp.materials.sprites, 1), on = buildSkeleton(park(p => { sky(p); p.needles.shootLeaves = 0.5; }), sp.materials.sprites, 1);
    const n = off.cards.length, added = on.cards.slice(n);
    // the cards before are the same cards; the wood the same
    expect(on.cards.slice(0, n)).toEqual(off.cards);
    expect(on.twigs).toEqual(off.twigs);
    expect(added.length).toBeGreaterThan(200);
    expect(added.length).toBeLessThan(0.06 * n);
    // small leaves: below the smallest fifth of the cards before
    const lens = off.cards.map(c => c.len).sort((a, b) => a - b), mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(mean(added.map(c => c.len))).toBeLessThan(lens[Math.floor(0.2 * n)]!);
    // exposed: further out from the crown's middle than the cards on average
    const out = (cs: typeof added) => mean(cs.map(c => Math.hypot(c.p[0] - off.centre[0], c.p[1] - off.centre[1], c.p[2] - off.centre[2])));
    expect(out(added)).toBeGreaterThan(out(off.cards));
    // within the budget at LOD0 with the even thinning at 0.67
    const g = generateTree(park(p => { sky(p); p.needles.shootLeaves = 0.5; }), sp.materials, 1, [{ ...budget, cards: 0.67, thinEven: 1 }]);
    expect(triangles(g.lods[0]!)).toBeLessThan(35000);
}, 60000);
