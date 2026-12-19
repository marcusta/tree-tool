// The tree generator's promises to the NatureManufacture shaders and to the editor: same seed = same tree,
// bark never shivers, cards start still at their stem, bark faces point outwards, and skipWhorls takes limbs
// away without changing the ones that stay.
import { expect, test } from 'bun:test';
import { readParam, writeParam } from './controls';
import { presetLods, presetParams, species } from './species';
import { buildSkeleton, DEFAULT_PARAMS, generateTree, triangles, type TreeMesh, type TreeParams } from './generator';

const materials = species('pine').materials;
const full = presetParams('pine', 'full');
/** A pine with the tiered crown (no TreeParams.whorled), which the controls under limbs, sides and twigs shape. */
const tiered: TreeParams = structuredClone(DEFAULT_PARAMS);

const vertex = (m: TreeMesh, i: number): [number, number, number] => [m.positions[i * 3]!, m.positions[i * 3 + 1]!, m.positions[i * 3 + 2]!];

test('a preset lies over the defaults and leaves them untouched', () => {
    const high = presetParams('pine', 'full-high');
    expect(high.skipWhorls).toBe(2);
    expect(high.limbs).toEqual(DEFAULT_PARAMS.limbs);
    high.limbs.perNode.push(9);
    expect(DEFAULT_PARAMS.limbs.perNode).toEqual([1, 1, 1, 2]);
});

test('the same seed builds the same tree, another seed another one', () => {
    const a = generateTree(full, materials, 7), b = generateTree(full, materials, 7), c = generateTree(full, materials, 8);
    expect(a.lods[0]!.positions).toEqual(b.lods[0]!.positions);
    expect(a.lods[0]!.positions).not.toEqual(c.lods[0]!.positions);
});

test('a full pine: tens of limbs, many twigs, lighter LODs, about its set height', () => {
    const tree = generateTree(full, materials, 1);
    expect(tree.counts.limbs).toBeGreaterThanOrEqual(24);
    expect(tree.counts.limbs).toBeLessThanOrEqual(45);
    expect(tree.counts.twigs).toBeGreaterThan(tree.counts.sides);
    const tris = tree.lods.map(triangles);
    expect(tris[0]!).toBeGreaterThan(tris[1]!);
    expect(tris[1]!).toBeGreaterThan(tris[2]!);
    expect(tree.heightM).toBeGreaterThan(full.heightM * 0.95);
    expect(tree.heightM).toBeLessThan(full.heightM * 1.25);
});

test('windswept pines leave the lower stem open and keep the trunk collider on its lean', () => {
    const params = presetParams('pine', 'windswept');
    const lods = presetLods(species('pine'), 'windswept')!;
    for (const seed of [1, 7, 14]) {
        const tree = generateTree(params, materials, seed, lods);
        const lod = tree.lods[0]!;
        const lowestNeedle = Math.min(...lod.leaves.map(i => lod.positions[3 * i + 2]!));
        expect(lowestNeedle).toBeGreaterThan(tree.heightM * 0.5);
        const [x, y, z] = tree.stem[0]!.point;
        expect(Math.hypot(x, y)).toBe(0);
        expect(z).toBeCloseTo(-params.foot.sinkM);
        expect(tree.stem[1]!.point[2]).toBeGreaterThan(0);
        const top = tree.stem.at(-1)!.point;
        expect(top[2]).toBeCloseTo(params.heightM);
        expect(top[0]).toBeLessThan(-0.2);
        const ringSize = lods[0]!.trunk + 1; // trunk sides plus the UV seam
        // Each stem collider sample above the root flare sits on the lean at the trunk ring's radius.
        const barkVerts = [...new Set(lod.bark)].map(i => vertex(lod, i));
        for (const sample of tree.stem.filter(s => s.point[2] > 1.5 && s.point[2] < 7)) {
            const near = barkVerts.filter(v => Math.abs(v[2] - sample.point[2]) < 0.05 && Math.hypot(v[0] - sample.point[0], v[1] - sample.point[1]) < sample.radiusM * 1.5);
            expect(near.length).toBeGreaterThanOrEqual(ringSize);
            const meanR = near.reduce((s, v) => s + Math.hypot(v[0] - sample.point[0], v[1] - sample.point[1]), 0) / near.length;
            expect(meanR).toBeCloseTo(sample.radiusM, 2);
        }
        const leafXs = [...new Set(lod.leaves)].map(i => lod.positions[3 * i]!);
        expect(Math.abs(Math.min(...leafXs))).toBeGreaterThan(Math.max(...leafXs) * 1.5);
        const [near, middle, far] = tree.lods.map(triangles);
        expect(near!).toBeGreaterThan(middle!);
        expect(middle!).toBeGreaterThan(far!);
    }
});

test('the veteran pine keeps its descending boughs, three-dimensional crown and 19 metre tip at every build', () => {
    const preset = presetParams('pine', 'veteran-slope');
    for (const seed of [1, 19]) {
        const tree = generateTree(preset, materials, seed);
        const mesh = tree.lods[0]!;
        const needles = [...new Set(mesh.leaves)].map(i => vertex(mesh, i));
        const low = needles.filter(p => p[2] < 0.32 * preset.heightM);
        expect(low.length).toBeGreaterThan(0);
        expect(low.every(p => p[0] < -preset.crownRadiusM * 0.45)).toBe(true);
        expect(Math.max(...needles.map(p => p[2]))).toBeCloseTo(19, 5);
        expect(Math.max(...needles.map(p => p[1])) - Math.min(...needles.map(p => p[1]))).toBeGreaterThan(8);
        const [x, y, z] = tree.stem[0]!.point;
        expect(Math.hypot(x, y)).toBe(0);
        expect(z).toBeCloseTo(-preset.foot.sinkM * tree.heightM / preset.heightM);
        expect(tree.stem[1]!.point[2]).toBeGreaterThan(0);
        const [near, middle, far] = tree.lods.map(triangles);
        expect(near!).toBeGreaterThan(middle!);
        expect(middle!).toBeGreaterThan(far!);
    }
});

test('bark is still in the wind, a needle card is still at its stem and shivers at its tip', () => {
    const mesh = generateTree(full, materials, 1).lods[0]!;
    for (const i of mesh.bark) expect(mesh.alpha[i]).toBe(0);
    const leafAlpha = mesh.leaves.map((i) => mesh.alpha[i]!);
    expect(Math.min(...leafAlpha)).toBe(0);
    expect(Math.max(...leafAlpha)).toBeCloseTo(0.28, 5);
});

test('the low oak fork and CTI leaf pivots follow the scaled wood and cards at every LOD', () => {
    const oak = species('oak');
    const tree = generateTree(presetParams('oak', 'estate'), { ...oak.materials, cti: true }, 18, presetLods(oak, 'estate'));
    const fork = tree.stem.find(s => s.startsFork)!;
    expect(fork.point[2]).toBeGreaterThan(1);
    expect(fork.point[2]).toBeLessThan(2);
    for (const mesh of tree.lods) {
        const pivots = mesh.cardPivots!;
        const start = mesh.leaves[0]!;
        const stride = (mesh.positions.length / 3 - start) / pivots.length;
        expect([4, 6]).toContain(stride);
        // The zero-wind row straddles the atlas attachment point on both oak sprites.
        for (let card = 0; card < pivots.length; card += 37) {
            const first = start + stride * card;
            const base = mesh.alpha[first] === 0 ? first : first + stride - 2;
            const u = mesh.uv[2 * base]!, v = mesh.uv[2 * base + 1]!;
            const sprite = oak.materials.sprites.find(s => s.rect[0] === u && s.base[1] === v)!;
            const fraction = (sprite.base[0] - u) / (sprite.rect[2] - u);
            for (let axis = 0; axis < 3; axis++) {
                const a = mesh.positions[3 * base + axis]!, b = mesh.positions[3 * (base + 1) + axis]!;
                expect(pivots[card]![axis]).toBeCloseTo(a + fraction * (b - a), 5);
            }
        }
    }
});

test('mesquite fork colliders start new chains and the leaning stems sit flat on the ground', () => {
    for (const [id, preset, seed] of [
        ['honey-mesquite', 'open-fork', 29], ['velvet-mesquite', 'leaning', 23], ['honey-mesquite', 'spreading', 23],
    ] as const) {
        const params = presetParams(id, preset), sp = species(id);
        const tree = generateTree(params, sp.materials, seed, sp.lods);
        expect(tree.stem.filter(p => p.startsFork).length).toBe(params.boughGuides.filter(g => g.colliderTo).length);
        tree.stem.forEach((sample, i) => {
            if (!sample.startsFork) return;
            const next = tree.stem[i + 1]!;
            expect(next.startsFork).toBeFalsy();
            expect(next.radiusM).toBeLessThan(sample.radiusM);
        });
        const z = tree.lods[0]!.positions.filter((_, i) => i % 3 === 2);
        expect(Math.min(...z)).toBeCloseTo(0, 5);
        expect(Math.max(...z)).toBeCloseTo(params.heightM, 5);
    }
});

test('the plain stem stands on the origin and its faces point outwards', () => {
    const mesh = generateTree(DEFAULT_PARAMS, materials, 1).lods[0]!;
    // the first tube is the stem: its first triangle is at the foot
    const [a, b, c] = [mesh.bark[0]!, mesh.bark[1]!, mesh.bark[2]!].map((i) => vertex(mesh, i));
    expect(Math.abs(a![2])).toBeLessThan(0.01);   // the foot ring tilts a hair with the stem
    const e1 = [b![0] - a![0], b![1] - a![1], b![2] - a![2]], e2 = [c![0] - a![0], c![1] - a![1], c![2] - a![2]];
    const normal = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!];
    expect(normal[0]! * a![0] + normal[1]! * a![1]).toBeGreaterThan(0);
});

test('skipWhorls takes the lowest limbs away and keeps the rest as they were', () => {
    for (const params of [tiered, full]) {
        const whole = generateTree(params, materials, 3).lods[0]!;
        const high = generateTree({ ...params, skipWhorls: 2 }, materials, 3).lods[0]!;
        expect(high.positions.length).toBeLessThan(whole.positions.length);
        // the last vertices are the crown's top cards, the same in both
        const tail = (m: TreeMesh) => m.positions.slice(-300);
        expect(tail(high)).toEqual(tail(whole));
    }
});

test('root exposure changes the foot alone, with extra wood only for separate roots at close range', () => {
    for (const [id, preset] of [['park-broadleaf', 'park'], ['pine', 'full-high'], ['pine', 'full']] as const) {
        const sp = species(id), params = presetParams(id, preset);
        const build = (exposure: number) => {
            writeParam(params, 'flare.rootExposure', exposure);
            expect(readParam(params, 'flare.rootExposure')).toBe(exposure);
            return generateTree(params, sp.materials, 1, presetLods(sp, preset));
        };
        const buried = build(0), exposed = build(1);
        expect(exposed.stem).toEqual(buried.stem);
        expect(exposed.heightM).toBe(buried.heightM);
        for (const [i, mesh] of exposed.lods.entries()) {
            const base = buried.lods[i]!;
            const extra = triangles(mesh) - triangles(base);
            if (i === 0 && !params.foot.lobes) {
                expect(extra).toBeGreaterThan(0);
                expect(extra).toBeLessThanOrEqual(params.flare.count * (7 * 7 * 2 + 4 * 5 * 2));
            } else expect(extra).toBe(0);
            expect(mesh.leaves.length).toBe(base.leaves.length);
            for (let j = 0; j < mesh.leaves.length; j += 97) {
                expect(vertex(mesh, mesh.leaves[j]!)).toEqual(vertex(base, base.leaves[j]!));
            }
        }
        // Ground-level reach grows with exposure. Ignore the buried parts of the roots.
        const reach = (tree: typeof buried) => {
            const m = tree.lods[0]!;
            let radius = 0;
            for (const i of m.bark) {
                const [x, y, z] = vertex(m, i);
                if (z >= 0 && z < params.trunkRadiusM * 0.5) radius = Math.max(radius, Math.hypot(x, y));
            }
            return radius;
        };
        const half = reach(build(0.5));
        expect(half).toBeGreaterThan(reach(buried));
        expect(half).toBeLessThan(reach(exposed));
    }
});

test('exposed park roots share the stem surface and keep bark UVs facing forward', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park');
    for (const exposure of [0.5, 0.8, 1]) {
        params.flare.rootExposure = exposure;
        const m = generateTree(params, sp.materials, 1, presetLods(sp, 'park')?.slice(0, 1)).lods[0]!;
        const neighbours = new Map<number, number[]>();
        for (let j = 0; j < m.bark.length; j += 3) {
            const a = m.bark[j]!, b = m.bark[j + 1]!, c = m.bark[j + 2]!;
            if (m.positions[3 * a + 2]! > 0.4) continue;
            const du = (i: number) => m.uv[2 * i]! - m.uv[2 * a]!;
            const dv = (i: number) => m.uv[2 * i + 1]! - m.uv[2 * a + 1]!;
            expect(du(b) * dv(c) - du(c) * dv(b)).toBeGreaterThan(0);
            for (const i of [a, b, c]) {
                if (!neighbours.has(i)) neighbours.set(i, []);
                neighbours.get(i)!.push(a, b, c);
            }
        }
        // An overlapping tube has separate indices, even when its end is inside the stem.
        const seen = new Set([m.bark[0]!]);
        for (const i of seen) for (const j of neighbours.get(i)!) seen.add(j);
        expect(seen.size).toBe(neighbours.size);
    }
});

test('bark pattern controls preserve the wrap, geometry and leaf atlas', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park');
    const build = () => generateTree(params, sp.materials, 1, presetLods(sp, 'park')?.slice(0, 1)).lods[0]!;
    const original = build();
    writeParam(params, 'bark.variation', 0);
    const even = build();
    writeParam(params, 'bark.size', 0.5);
    const fine = build();
    const ringEnd = (m: TreeMesh) => {
        for (let i = 1; i < m.positions.length / 3; i++) {
            const [x, y, z] = vertex(m, i);
            if (Math.hypot(x - m.positions[0]!, y - m.positions[1]!, z - m.positions[2]!) < 1e-6) return 2 * i;
        }
        throw Error('Open root ring');
    };
    const wraps = (m: TreeMesh) => {
        const last = ringEnd(m), repeats = m.uv[last]! - m.uv[0]!;
        expect(m.uv[last + 1]!).toBeCloseTo(m.uv[1]!, 8);
        expect(repeats).toBeCloseTo(Math.round(repeats), 8);
        return repeats;
    };
    expect(wraps(fine)).toBeGreaterThan(wraps(even));
    expect(wraps(original)).toBeCloseTo(wraps(even), 8);
    expect(original.uv.slice(0, 32)).not.toEqual(even.uv.slice(0, 32));
    expect(fine.positions).toEqual(original.positions);
    expect(fine.bark).toEqual(original.bark);
    expect(fine.leaves.every(i => fine.uv[i * 2] === original.uv[i * 2] && fine.uv[i * 2 + 1] === original.uv[i * 2 + 1])).toBe(true);
});

test('stem fluting cuts hollows above buried roots without changing topology or the crown', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park');
    writeParam(params, 'flare.rootExposure', 0);
    const build = (depth: number) => {
        writeParam(params, 'flare.fluting', depth);
        return generateTree(params, sp.materials, 1, sp.lods);
    };
    const plain = build(0), fluted = build(0.30);
    expect(fluted.stem).toEqual(plain.stem);
    for (const [lod, m] of fluted.lods.entries()) {
        const base = plain.lods[lod]!;
        expect(triangles(m)).toBe(triangles(base));
        const changes: number[] = [];
        expect(m.shade!.length).toBe(m.positions.length / 3);
        expect(m.shade!.some((s, i) => s < 1 && m.positions[3 * i + 2]! < 0.7)).toBe(true);
        expect(m.leaves.every(i => m.shade![i] === base.shade![i])).toBe(true);
        for (let i = 0; i < m.positions.length / 3; i++) {
            const [x, y, z] = vertex(base, i);
            const [u, v, w] = vertex(m, i);
            if (z > 0.4 && z < 0.7) changes.push(Math.hypot(u, v) - Math.hypot(x, y));
            if (z > params.heightM * params.stemEndsAt && (x !== u || y !== v || z !== w)) throw Error('Crown moved');
        }
        expect(changes.length).toBeGreaterThan(0);
        expect(Math.min(...changes)).toBeLessThan(-0.02);
        expect(Math.max(...changes)).toBeGreaterThan(0.02);
    }
});

test('the park broadleaf keeps its budgets, flares at its foot, warps its cards in 3D and trims them to the leaves', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park');
    const tree = generateTree(params, sp.materials, 1, sp.lods);
    const [lod0, lod1, lod2] = tree.lods.map(triangles);
    expect(lod0!).toBeGreaterThan(20000); expect(lod0!).toBeLessThanOrEqual(30000);
    expect(lod1!).toBeLessThanOrEqual(13500); expect(lod2!).toBeLessThanOrEqual(4600);
    const m = tree.lods[0]!;
    expect(m.bark.length / 3).toBeLessThan(13000);
    // LOD0 cards are non-planar 3D saddle-warped sprays (two triangles per card bent apart by foldDeg)
    const cols = sp.lods![0]!.cardCols ?? 1, rows = sp.lods![0]!.cardRows;
    const cross3 = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const sub3 = (a: number[], b: number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
    let warped = 0, checked = 0;
    for (let j = 0; j < m.leaves.length; j += 6 * rows * cols) {
        const a = vertex(m, m.leaves[j]!), b = vertex(m, m.leaves[j + 1]!), c = vertex(m, m.leaves[j + 2]!);
        const d = vertex(m, m.leaves[j + 3]!), e = vertex(m, m.leaves[j + 4]!), f = vertex(m, m.leaves[j + 5]!);
        const n1 = cross3(sub3(b, a), sub3(c, a)), n2 = cross3(sub3(e, d), sub3(f, d));
        const l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
        if (l1 > 1e-8 && l2 > 1e-8) {
            const cos = Math.abs((n1[0]! * n2[0]! + n1[1]! * n2[1]! + n1[2]! * n2[2]!) / (l1 * l2));
            if (cos < Math.cos(10 * Math.PI / 180)) warped++;
        }
        checked++;
    }
    expect(warped).toBeGreaterThan(0.95 * checked);
    // the foot is wider than the stem a metre up, and goes into the ground
    const ring = (z: number) => {
        let r = 0;
        for (let i = 0; i < m.positions.length / 3; i++) if (Math.abs(m.positions[3 * i + 2]! - z) < 0.03) r = Math.max(r, Math.hypot(m.positions[3 * i]!, m.positions[3 * i + 1]!));
        return r;
    };
    expect(ring(0)).toBeGreaterThan(1.5 * ring(params.heightM * 0.09));
    expect(Math.min(...m.positions.filter((_, i) => i % 3 === 2))).toBeLessThan(-0.1);
    // At least one edge of each sprite trims transparent atlas space; use UVs so the test is independent of its pose.
    const trimmed = new Set<number>();
    for (let j = 0; j < m.leaves.length; j += 6 * rows * cols) {
        const first = m.leaves[j]!;
        const u = m.uv[first * 2]!, v = m.uv[first * 2 + 1]!;
        const sprite = sp.materials.sprites.findIndex(s => u >= s.rect[0] && u < s.rect[2] && v === s.rect[1]);
        if (trimmed.has(sprite)) continue;
        expect(sprite).toBeGreaterThanOrEqual(0);
        const [left, , right] = sp.materials.sprites[sprite]!.rect;
        const widths = Array.from({ length: rows + 1 }, (_, row) => {
            const i = first + row * (cols + 1);
            return m.uv[2 * (i + cols)]! - m.uv[2 * i]!;
        });
        expect(Math.min(...widths)).toBeLessThan(right - left);
        trimmed.add(sprite);
    }
    expect(trimmed.size).toBe(sp.materials.sprites.length);
});

test('the park broadleaf hangs its leaves out on small twigs, not straight on the thicker wood', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park');
    // the share of leaf cards whose stem lies within 5 cm of wood thicker than leafTwigFromM
    const onWood = (P: TreeParams): number => {
        const sk = buildSkeleton(P, sp.materials.sprites, 1), thick = P.grown.leafTwigFromM;
        const segs: [number[], number[]][] = [];
        for (const b of [sk.trunk, ...sk.limbs, ...sk.sides, ...sk.twigs]) for (let i = 1; i < b.pts.length; i++)
            if (b.radii[i - 1]! > thick && b.radii[i]! > thick) segs.push([b.pts[i - 1]!, b.pts[i]!]);
        const dist = (p: number[], [a, b]: [number[], number[]]): number => {
            const ab = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], ap = [p[0]! - a[0]!, p[1]! - a[1]!, p[2]! - a[2]!];
            const t = Math.max(0, Math.min(1, (ab[0]! * ap[0]! + ab[1]! * ap[1]! + ab[2]! * ap[2]!) / (ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2 || 1)));
            return Math.hypot(ap[0]! - t * ab[0]!, ap[1]! - t * ab[1]!, ap[2]! - t * ab[2]!);
        };
        return sk.cards.filter(c => segs.some(s => dist(c.p, s) < 0.05)).length / sk.cards.length;
    };
    const without = onWood({ ...params, grown: { ...params.grown, leafTwigM: 0 } });
    expect(without).toBeGreaterThan(0.1);
    expect(onWood(params)).toBeLessThan(without / 3);
});

test('wind data: the stem is still, leaves flutter from their stem out, and carry their branch\'s sway', () => {
    const sp = species('park-broadleaf');
    const m = generateTree(presetParams('park-broadleaf', 'park'), sp.materials, 1, sp.lods).lods[0]!;
    const w = (i: number) => [m.wind[3 * i]!, m.wind[3 * i + 1]!, m.wind[3 * i + 2]!];
    expect(m.wind.length).toBe(m.positions.length);
    for (const i of m.bark.slice(0, 600)) expect(w(i)[0]).toBe(0);   // the stem comes first: no flutter, no sway
    for (const i of m.bark.slice(0, 600)) expect(w(i)[1]).toBe(0);
    const per = 6 * sp.lods![0]!.cardRows * (sp.lods![0]!.cardCols ?? 1);   // indices per LOD0 card, the first at its stem
    let most = 0;
    for (let k = 0; k < m.leaves.length; k += per) {
        const i = m.leaves[k]!;
        expect(w(i)[0]).toBeLessThan(0.01);                            // the first vertex of a card is at its stem
        most = Math.max(most, w(i)[1]!);
    }
    expect(most).toBeCloseTo(1, 1);
    // all of a card's vertices share its sway and phase
    const card = new Set(m.leaves.slice(0, per));
    const sway = [...card].map(i => w(i)[1]), phase = [...card].map(i => w(i)[2]);
    expect(new Set(sway).size).toBe(1); expect(new Set(phase).size).toBe(1);
});

test('limbs.thickness thins the limbs and what grows on them, and moves nothing', () => {
    const was = buildSkeleton(tiered, materials.sprites, 3);
    const thin = buildSkeleton({ ...tiered, limbs: { ...tiered.limbs, thickness: 0.25 } }, materials.sprites, 3);
    expect(DEFAULT_PARAMS.limbs.thickness).toBe(1);
    expect(thin.limbs.map(l => l.pts)).toEqual(was.limbs.map(l => l.pts));
    expect(thin.cards).toEqual(was.cards);
    expect(thin.trunk.radii).toEqual(was.trunk.radii);
    // a limb's foot: a quarter of the wood, on half of the 12 mm every limb ends in
    // (a top limb was already held to the thin stem's girth there: it only loses tip)
    for (let i = 0; i < was.limbs.length; i++) expect(thin.limbs[i]!.radii[0]!).toBeLessThan(was.limbs[i]!.radii[0]!);
    expect(thin.limbs[0]!.radii[0]!).toBeLessThan(0.45 * was.limbs[0]!.radii[0]!);
    for (let i = 0; i < was.sides.length; i++) expect(thin.sides[i]!.radii[0]!).toBeCloseTo(0.5 * was.sides[i]!.radii[0]!, 6);
    for (let i = 0; i < was.twigs.length; i++) expect(thin.twigs[i]!.radii).toEqual([0.007, 0.005, 0.003]);
});

test('needles.crossed stands the cards of a shoot end in sets of three on one axis, 60 degrees apart, each lit as a ball of its own', () => {
    expect(DEFAULT_PARAMS.needles.crossed).toBe(0);
    expect(DEFAULT_PARAMS.needles.tuftRound).toBe(0);
    const p: TreeParams = { ...tiered, needles: { ...tiered.needles, crossed: 1, tuftRound: 0.6, twigMid: 2 } };
    const was = buildSkeleton(tiered, materials.sprites, 2), sk = buildSkeleton(p, materials.sprites, 2);
    // the same whorls (what grows on a limb draws its own numbers after the limb's cards, so it differs)
    expect(sk.limbs.length).toBe(was.limbs.length);
    expect(sk.cards.length).toBeGreaterThan(0.7 * was.cards.length);
    // sets: runs of cards on one axis and from one point
    const sets: (typeof sk.cards)[] = [];
    for (const c of sk.cards) {
        const last = sets.at(-1);
        if (last && last[0]!.a === c.a && last[0]!.p.every((x, i) => Math.abs(x - c.p[i]!) < 1e-9)) last.push(c); else sets.push([c]);
    }
    const sizes = [0, 0, 0, 0];
    const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    for (const set of sets) {
        expect(set.length).toBeLessThanOrEqual(3);
        sizes[set.length]!++;
        for (const c of set) {
            expect(Math.abs(dot(c.a, c.w))).toBeLessThan(1e-9);          // across its axis
            expect(c.a[2]).toBeGreaterThanOrEqual(-0.16);                // needles do not hang
            expect(c.round).toBeDefined(); expect(c.roundK).toBe(0.6);
        }
        // the planes of a set: 60 degrees apart in threes, 90 in twos, with 10 degrees of play each
        for (let i = 1; i < set.length; i++) {
            const deg = Math.acos(Math.max(-1, Math.min(1, dot(set[i - 1]!.w, set[i]!.w)))) * 180 / Math.PI;
            const want = set.length === 3 ? 60 : 90;
            expect(Math.abs(deg - want)).toBeLessThan(20.5);
        }
    }
    expect(sizes[3]!).toBeGreaterThan(300);                      // every limb, side and twig tip has its set of three
    expect(sizes[2]!).toBeGreaterThan(50);                       // twig middles: two crossed
    // lit as a ball: the cards of one set face apart, above their middle upwards and below it downwards more than before
    const lit = generateTree(p, materials, 2).lods[0]!, flat = generateTree({ ...p, needles: { ...p.needles, tuftRound: 0 } }, materials, 2).lods[0]!;
    expect(lit.positions).toEqual(flat.positions);
    let differ = 0;
    for (let i = 0; i < lit.normals.length; i++) if (Math.abs(lit.normals[i]! - flat.normals[i]!) > 0.05) differ++;
    expect(differ).toBeGreaterThan(lit.normals.length * 0.2);
});

test('limbs.bottomLength shortens the lowest limbs alone, stemTipRadiusM thins the stem\'s top alone', () => {
    const p = tiered;
    const a = buildSkeleton(p, materials.sprites, 1);
    const b = buildSkeleton({ ...p, limbs: { ...p.limbs, bottomLength: 0.4, bottomOver: 0.3 }, stemTipRadiusM: 0.01 }, materials.sprites, 1);
    expect(b.limbs.length).toBe(a.limbs.length);
    const feet = [...new Set(a.limbs.map(l => l.pts[0]![2]))].sort((x, y) => x - y), lo = feet[0]!, hi = feet[feet.length - 1]!;
    a.limbs.forEach((l, i) => {
        const t = (l.pts[0]![2] - lo) / (hi - lo);
        if (t < 0.1) expect(b.limbs[i]!.len).toBeLessThan(0.75 * l.len);
        if (t > 0.45) expect(b.limbs[i]!.len).toBeCloseTo(l.len, 9);
    });
    const n = a.trunk.radii.length;
    expect(a.trunk.radii[n - 1]!).toBeCloseTo(0.03, 9); expect(b.trunk.radii[n - 1]!).toBeCloseTo(0.01, 9);
    for (let i = 0; i < n * 0.5; i++) expect(b.trunk.radii[i]!).toBe(a.trunk.radii[i]!);
});

test('the young pine\'s stem: 6.5 to 8.5 m, 20 to 25 cm at breast height, a foot of 4 to 7 roots, a sweep, a round stem close up, bark at its own size', () => {
    // the stem alone, without the crown (whorled.test.ts has that), in a tiling bark
    const young = presetParams('pine', 'young'), lods = presetLods(species('pine'), 'young')!;
    const p: TreeParams = { ...young, bark: { ...young.bark, tileM: 0.7 }, whorled: { ...young.whorled, years: 0 }, limbs: { ...young.limbs, perNode: [0] } };
    for (const seed of [1, 2, 3]) {
        const sk = buildSkeleton(p, materials.sprites, seed), tree = generateTree(p, materials, seed, lods);
        const pts = sk.trunk.pts, top = pts[pts.length - 1]!;
        expect(top[2]).toBeGreaterThan(6.5); expect(top[2]).toBeLessThan(8.5);
        const at = (z: number): number => pts.findIndex(q => q[2] >= z);
        const dbh = 2 * sk.trunk.radii[at(1.3)]!;
        expect(dbh).toBeGreaterThan(0.2); expect(dbh).toBeLessThan(0.25);
        // the foot by rule: one lobe per main root, rising no higher than one and a half stem diameters
        expect(sk.foot!.lobes.length).toBeGreaterThanOrEqual(4); expect(sk.foot!.lobes.length).toBeLessThanOrEqual(7);
        // not a ruled line: the stem's axis stands at least 3 cm off the straight line from its foot to 5 m up
        const six = pts[at(5)]!, off = Math.max(...pts.filter(q => q[2] > 0 && q[2] < 5).map(q => {
            const f = q[2] / six[2]; return Math.hypot(q[0] - f * six[0], q[1] - f * six[1]);
        }));
        expect(off).toBeGreaterThan(0.03); expect(off).toBeLessThan(0.3);
        // the bark tiles at its own 0.7 m up the stem: a metre of stem is 1/0.7 of the picture
        const m = tree.lods[0]!, wood = [...new Set(m.bark)];
        // the slope of v against height over the stem from 1 to 5 m (it stands nearly upright there)
        const zv = wood.map(i => [m.positions[i * 3 + 2]!, m.uv[i * 2 + 1]!] as const).filter(([z]) => z > 1 && z < 5);
        const mz = zv.reduce((s, [z]) => s + z, 0) / zv.length, mv = zv.reduce((s, [, v]) => s + v, 0) / zv.length;
        const slope = zv.reduce((s, [z, v]) => s + (z - mz) * (v - mv), 0) / zv.reduce((s, [z]) => s + (z - mz) ** 2, 0);
        expect(slope).toBeCloseTo(1 / 0.7, 1);
        expect(triangles(m)).toBeLessThan(4000);
        // stout for its height, as an open-grown pine: under 35 diameters tall; the foot no higher than a stem diameter
        expect(top[2] / dbh).toBeLessThan(35);
        expect(sk.foot!.topM).toBeLessThan(dbh);
        // the roots run on out along the ground and into it: wood beyond the foot's own reach, at the nearest level only
        const reachOf = (mm: TreeMesh): number => { let r = 0; for (let i = 0; i < mm.positions.length / 3; i++) if (Math.abs(mm.positions[i * 3 + 2]!) < 0.05) r = Math.max(r, Math.hypot(mm.positions[i * 3]!, mm.positions[i * 3 + 1]!)); return r; };
        expect(reachOf(m)).toBeLessThan(1.5 * reachOf(tree.lods[1]!));
        const exposed = generateTree({ ...p, foot: { ...p.foot, roots: 0.8 } }, materials, seed, lods);
        expect(reachOf(exposed.lods[0]!)).toBeGreaterThan(1.5 * reachOf(exposed.lods[1]!));
        expect(exposed.lods[1]!.positions).toEqual(tree.lods[1]!.positions);
        // the relief: the nearest level's outline is uneven to 2.5 m, the far levels' round
        const far = generateTree({ ...p, stemRelief: { ...p.stemRelief, amountM: 0 } }, materials, seed, lods);
        expect(far.lods[1]!.positions).toEqual(tree.lods[1]!.positions);
        expect(triangles(m) - triangles(far.lods[0]!)).toBeLessThan(2000);
    }
});

test('park oak fits whole sprays around the wood at each level', () => {
    const sp = species('park-oak'), params = presetParams('park-oak', 'park');
    const levels = presetLods(sp, 'park')!;
    for (const seed of [1, 3, 7]) {
        const tree = generateTree(params, sp.materials, seed, levels);
        expect(triangles(tree.lods[0]!)).toBeWithin(29999, 30001);
        expect(tree.lods[0]!.bark.length / 3).toBeGreaterThan(8000);
        expect(tree.lods[0]!.leaves.length / 3).toBeGreaterThan(15000);
        tree.lods.forEach((mesh, i) => {
            expect(triangles(mesh)).toBeLessThanOrEqual(levels[i]!.budget!);
            expect(mesh.leaves.length % 6).toBe(0);
            if (i) expect(triangles(mesh)).toBeLessThan(triangles(tree.lods[i - 1]!));
        });
    }
});

test('leaf shoots: one shoot of leaves per card, the same leaves on the cards every level keeps', () => {
    const sp = species('park-oak'), params = presetParams('park-oak', 'park');
    params.heightM = 6;
    const light = { ...presetLods(sp, 'park')![1]!, cards: 1, leafCount: 9 };
    const lods = [
        { ...light, leafGrid: 3, leafStem: 4 },
        { ...light, leafGrid: 2 },
        { ...light, leafGrid: 2, leafCount: 3 },
        { ...light, leafGrid: 3 },
        { ...light, leafGrid: 2, cards: 0.3 },
    ];
    const tree = generateTree(params, sp.materials, 5, lods);
    const leafTris = tree.lods.map(m => m.leaves.length / 3), cards = tree.counts.cards;
    expect(cards).toBeGreaterThan(50);
    expect(leafTris[0]).toBe(cards * 9 * 8);   // nine folded leaves of 3 x 3 vertices
    expect(leafTris[1]).toBe(cards * 9 * 2);   // nine flat quads
    expect(leafTris[2]).toBe(cards * 3 * 2);
    expect(leafTris[4]).toBeLessThan(leafTris[1]! * 0.45);
    // the stems are bark: four sides a card, two triangles each (LOD0 has its own wood, so later levels are compared)
    const stemmed = generateTree(params, sp.materials, 5, [lods[1]!, { ...lods[3]!, leafStem: 4 }]);
    expect(stemmed.lods[1]!.bark.length / 3 - tree.lods[3]!.bark.length / 3).toBe(cards * 4 * 2);
    // the reduced level's leaves are leaves of the full one: every corner of it is a corner there
    const corners = (m: TreeMesh) => new Set(m.leaves.map(i => vertex(m, i).map(v => v.toFixed(5)).join()));
    const all = corners(tree.lods[1]!);
    expect([...corners(tree.lods[4]!)].every(c => all.has(c))).toBe(true);
    // a leaf is opaque at its stem and its alpha says how far along the shoot it sits
    const a = tree.lods[1]!.alpha;
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...a)).toBeLessThanOrEqual(0.28 + 1e-9);
});

test('a species without leaf shoots builds the cards it always did', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park');
    const lod = presetLods(sp, 'park')![2]!;
    const m = generateTree(params, sp.materials, 1, [lod]).lods[0]!;
    const shooted = generateTree(params, sp.materials, 1, [{ ...lod, leafCount: 9 }]).lods[0]!;
    expect(shooted.positions).toEqual(m.positions);   // leafCount alone does nothing without materials.leafShoot
});
