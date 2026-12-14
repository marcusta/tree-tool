// The stem's foot (foot.ts) against the rule it is built on and against what photographs of park trees show.
import { expect, test } from 'bun:test';
import { FOOT_PROFILE, footCorner, footLight, footRadius, footRingsM, footWidth, growFoot, type Foot, type FootParams } from './foot';
import { buildSkeleton, DEFAULT_PARAMS, TreeRng, generateTree, generateTreeParts, type TreeMesh } from './generator';
import { treeMeasures, treeParts } from './parts';
import { presetLods, presetParams, species } from './species';

const PARK: FootParams = { lobes: 5, heightDbh: 0.9, amount: 0.5, swell: 0.12, toe: 0.35, uneven: 1, ribs: 0.04, sinkM: 0.3 };
const DBH = 0.8;
const feet = (p: FootParams = PARK, count = 40): Foot[] => Array.from({ length: count }, (_, seed) => {
    const rng = new TreeRng(seed + 1);
    return growFoot(p, DBH, () => rng.next());
});
const TAU = 2 * Math.PI;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The foot's outline at a height: the radius every half degree. */
const outline = (foot: Foot, h: number): number[] => Array.from({ length: 720 }, (_, i) => footRadius(foot, i * TAU / 720, h));

test('the rule: one lobe per main root, from nothing at its top to the set amount at the ground line', () => {
    for (const foot of feet()) {
        expect(foot.lobes.length).toBe(5);
        expect(foot.topM).toBeCloseTo(0.9 * DBH, 6);
        const strongest = foot.lobes.reduce((a, b) => (b.k > a.k ? b : a));
        expect(strongest.k).toBeGreaterThanOrEqual(0.85);
        expect(strongest.k).toBeLessThanOrEqual(1);
        expect(strongest.topM).toBeCloseTo(foot.topM, 6);
        for (const L of foot.lobes) {
            // 0.5 to 1.0 stem diameters is where a lobe of this kind leaves the stem; the weak ones a little lower
            expect(L.topM).toBeGreaterThanOrEqual(0.45 * DBH);
            expect(L.topM).toBeLessThanOrEqual(0.9 * DBH + 1e-9);
            // on the crest, lobe + swell + rib at the ground line; at the lobe's top only swell and rib are left
            const atGround = footRadius(foot, L.az, 0) / (1 + PARK.swell) - 1;
            expect(atGround).toBeGreaterThanOrEqual(PARK.amount * L.k - 1e-9);
            expect(atGround).toBeLessThanOrEqual(PARK.amount * L.k + PARK.ribs + 1e-9);
        }
        const strongestGain = footRadius(foot, strongest.az, 0) / (1 + PARK.swell) - 1;
        expect(strongestGain).toBeGreaterThanOrEqual(0.85 * PARK.amount);
        expect(strongestGain).toBeLessThanOrEqual(0.8);
    }
});

test('the width seen from one side: 1 without a foot, the swell without roots, between 1.3 and 1.9 on the test\'s park foot', () => {
    const plain = { ...PARK, amount: 0, swell: 0, ribs: 0 };
    expect(footWidth(feet(plain, 1)[0]!)).toBeCloseTo(1, 3);
    expect(footWidth(feet({ ...plain, swell: 0.12 }, 1)[0]!)).toBeCloseTo(1.12, 3);
    const widths = feet().map(footWidth), mean = widths.reduce((s, w) => s + w, 0) / widths.length;
    expect(mean).toBeGreaterThan(1.3);
    expect(mean).toBeLessThan(1.9);
});

test('the stem takes over without a step: at the top of the foot only faint ribs are left, and they fade', () => {
    for (const foot of feet()) {
        const top = outline(foot, foot.topM * 1.15), higher = outline(foot, foot.topM * 4);
        expect(Math.min(...top)).toBeCloseTo(1, 6);
        expect(Math.max(...top)).toBeLessThanOrEqual(1 + PARK.ribs);
        expect(Math.max(...higher)).toBeLessThan(1 + 0.1 * PARK.ribs + 0.004);
        // no jump on the way up, at any azimuth
        for (let a = 0; a < 16; a++) {
            const az = a * TAU / 16;
            for (let h = -0.3; h < 2.5; h += 0.01) {
                expect(Math.abs(footRadius(foot, az, h + 0.01) - footRadius(foot, az, h))).toBeLessThan(0.08);   // a root's flank is steep, a jump is more
            }
        }
    }
});

test('a buttress in profile: hollow all the way, a third of its gain half way down, 25 to 50 degrees to the ground at its toe', () => {
    for (const foot of feet()) {
        for (const L of foot.lobes.filter(l => l.k >= 0.6)) {
            const stemR = DBH / 2;
            const r = (h: number): number => stemR * footRadius(foot, L.az + L.lean * Math.max(0, h / L.topM), h);
            let slopeBelow = Infinity;
            for (let h = 0; h < L.topM; h += 0.02) {
                const slope = (r(h) - r(h + 0.02)) / 0.02;   // metres out per metre down
                expect(slope).toBeGreaterThanOrEqual(-1e-9);
                expect(slope).toBeLessThanOrEqual(slopeBelow + 1e-6);   // it steepens towards the ground: a hollow curve
                slopeBelow = slope;
            }
            const out = (r(0) - r(0.02)) / 0.02, toGround = 90 - Math.atan(out) * 180 / Math.PI;
            expect(toGround).toBeGreaterThanOrEqual(25);
            expect(toGround).toBeLessThanOrEqual(50);
            // the widening is spread over the foot's height: a fifth to a half of it is there half way down the lobe
            const half = (r(L.topM / 2) - r(L.topM)) / (r(0) - r(L.topM));
            expect(half).toBeGreaterThanOrEqual(0.18);
            expect(half).toBeLessThanOrEqual(0.5);
            expect(r(-foot.sinkM)).toBeGreaterThan(r(0) * 1.1);   // the root goes on out under the ground,
            expect(r(-foot.sinkM)).toBeLessThan(r(0) * 1.5);      // but not far: on a slope the foot is no flange
        }
        expect(FOOT_PROFILE).toBeGreaterThan(1);
    }
});

test('roots are broad and round, never fins: each is wider than it stands out, with hollows between', () => {
    for (const foot of feet()) {
        const ring = outline(foot, 0), bay = Math.min(...ring), stemR = DBH / 2;
        for (const L of foot.lobes) {
            const crest = footRadius(foot, L.az, 0), out = (crest - bay) * stemR, level = 0.5 * (crest + bay);
            // the arc at half the root's height, from flank to flank
            let width = 0;
            for (const dir of [-1, 1]) for (let a = 0; a < Math.PI && footRadius(foot, L.az + dir * a, 0) >= level; a += TAU / 1440) width += TAU / 1440 * level * stemR;
            expect(width / out).toBeGreaterThan(1);
            // and it is a root, not a skirt: it takes under a quarter of the stem's girth at the ground line
            expect(width).toBeLessThan(0.25 * TAU * level * stemR);
        }
        // the foot at the ground line against the stem above it: 1.4 to 2.0 across the strongest lobes, the bays near the stem
        expect(Math.max(...ring)).toBeGreaterThanOrEqual(1.4);
        expect(Math.max(...ring)).toBeLessThanOrEqual(2.05);
        expect(bay).toBeLessThanOrEqual(1.45);
        // real hollows: at least two places where the outline falls a tenth of the stem's radius under both roots beside it
        let bays = 0;
        const n = foot.lobes.length, byAz = [...foot.lobes].sort((a, b) => a.az - b.az);
        for (let j = 0; j < n; j++) {
            const a = byAz[j]!, b = byAz[(j + 1) % n]!;
            const span = (b.az - a.az + TAU) % TAU || TAU;
            let low = Infinity;
            for (let s = 0; s <= 40; s++) low = Math.min(low, footRadius(foot, a.az + span * s / 40, 0));
            if (low < Math.min(footRadius(foot, a.az, 0), footRadius(foot, b.az, 0)) - 0.1) bays++;
        }
        expect(bays).toBeGreaterThanOrEqual(2);
        // no crease round the outline: a lobe with a kink on its crest or at its edge would turn 0.03 in half a degree
        for (let i = 0; i < ring.length; i++) {
            const turn = ring[(i + 1) % ring.length]! - 2 * ring[i]! + ring[(i + ring.length - 1) % ring.length]!;
            expect(turn).toBeGreaterThan(-0.006);   // no ridge with an edge on it
            expect(turn).toBeLessThan(0.05);        // the crease at a root's foot may be sharp, but it is no step
        }
    }
});

test('no two feet alike, no foot a gear: the lobes differ in strength, width and spacing', () => {
    const all = feet();
    let spread = 0;
    for (const foot of all) {
        const ks = foot.lobes.map(l => l.k), gaps = [...foot.lobes].sort((a, b) => a.az - b.az).map((l, j, s) => (s[(j + 1) % s.length]!.az - l.az + TAU) % TAU);
        expect(Math.min(...gaps)).toBeGreaterThan(0.45 * TAU / 5);
        expect(Math.min(...ks)).toBeGreaterThanOrEqual(0.3 - 1e-9);
        // one or two big buttresses, the rest smaller
        expect(ks.filter(k => k >= 0.75).length).toBeLessThanOrEqual(2);
        spread += Math.max(...ks) - Math.min(...ks);
    }
    expect(spread / all.length).toBeGreaterThan(0.3);
    const even = feet({ ...PARK, uneven: 0 }, 5);
    for (const foot of even) for (const L of foot.lobes) { expect(L.k).toBeGreaterThan(0.95); expect(Math.abs(L.lean)).toBe(0); }
    expect(wrap(all[0]!.lobes[0]!.az - all[1]!.lobes[0]!.az)).not.toBe(0);
});

test('a ring with too few sides for the lobes keeps the foot round and as wide', () => {
    for (const foot of feet(PARK, 8)) {
        for (const h of [0, 0.2, 0.5]) {
            const ring = outline(foot, h), mean = ring.reduce((s, x) => s + x, 0) / ring.length;
            const round = Array.from({ length: 12 }, (_, i) => footRadius(foot, i * TAU / 12, h, 0));
            expect(Math.max(...round) - Math.min(...round)).toBeLessThan(1e-9);
            expect(round[0]!).toBeCloseTo(mean, 2);
        }
    }
});

test('the ring has a corner on every crest and at the feet of every root, and follows the outline closer than equal sides', () => {
    /** How far a ring drawn straight from corner to corner is from the true outline at the ground line, at the most. */
    const off = (foot: Foot, corners: number[]): number => {
        let worst = 0;
        for (let k = 0; k < corners.length; k++) {
            const a1 = corners[k]!, a2 = a1 + ((corners[(k + 1) % corners.length]! - a1) % TAU + TAU) % TAU;
            const r1 = footRadius(foot, a1, 0), r2 = footRadius(foot, a2, 0);
            for (let s = 1; s < 8; s++) {
                const a = a1 + (a2 - a1) * s / 8;
                const chord = r1 * r2 * Math.sin(a2 - a1) / (r1 * Math.sin(a - a1) + r2 * Math.sin(a2 - a));
                worst = Math.max(worst, Math.abs(chord - footRadius(foot, a, 0)));
            }
        }
        return worst;
    };
    let pinned = 0, equal = 0;
    for (const foot of feet(PARK, 12)) {
        const sides = 40;
        for (const h of [-0.3, 0, 0.1, 0.3]) {
            const corners = Array.from({ length: sides }, (_, k) => footCorner(foot, k, sides, h));
            // in turn round the stem, none on top of another
            for (let k = 0; k < sides; k++) {
                const step = ((corners[(k + 1) % sides]! - corners[k]!) % TAU + TAU) % TAU;
                expect(step).toBeGreaterThan(0.25 * TAU / sides);
                expect(step).toBeLessThan(2.5 * TAU / sides);
            }
        }
        const corners = Array.from({ length: sides }, (_, k) => footCorner(foot, k, sides, 0));
        for (const L of foot.lobes) expect(Math.min(...corners.map(a => Math.abs(wrap(a - L.az))))).toBeLessThan(1e-9);
        expect(off(foot, corners)).toBeLessThan(0.05);   // 2 cm on this stem
        pinned += off(foot, corners);
        equal += off(foot, Array.from({ length: sides }, (_, k) => k * TAU / sides));
        // at the top of the foot the ring has its equal sides again, and the seam closes
        for (let k = 0; k <= sides; k++) expect(footCorner(foot, k, sides, foot.topM)).toBeCloseTo(TAU * k / sides, 9);
        expect(Math.cos(footCorner(foot, sides, sides, 0.1))).toBeCloseTo(Math.cos(footCorner(foot, 0, sides, 0.1)), 9);
        // a far model's ring keeps its equal sides
        expect(footCorner(foot, 3, 12, 0)).toBeCloseTo(TAU * 3 / 12, 9);
    }
    expect(pinned).toBeLessThan(0.7 * equal);
});

test('the hollows lose sky light, the crests keep it, and nothing does above the foot', () => {
    for (const foot of feet(PARK, 8)) {
        const strongest = foot.lobes.reduce((a, b) => (b.k > a.k ? b : a));
        expect(footLight(foot, strongest.az, 0)).toBe(1);
        const ring = Array.from({ length: 360 }, (_, i) => footLight(foot, i * TAU / 360, 0));
        expect(Math.min(...ring)).toBeLessThan(0.6);
        expect(Math.min(...ring)).toBeGreaterThanOrEqual(0.3 - 1e-9);
        for (let i = 0; i < 360; i += 15) expect(footLight(foot, i * TAU / 360, foot.topM * 1.01)).toBe(1);
    }
});

test('the rings: from under the ground to the top of the foot, closest at the ground', () => {
    const foot = feet(PARK, 1)[0]!, rings = footRingsM(foot);
    expect(rings[0]).toBe(-0.3);
    expect(rings).toContain(0);
    expect(rings.at(-1)).toBeCloseTo(foot.topM, 9);
    for (let i = 1; i < rings.length; i++) expect(rings[i]!).toBeGreaterThan(rings[i - 1]!);
    const above = rings.filter(z => z >= 0);
    for (let i = 2; i < above.length; i++) expect(above[i]! - above[i - 1]!).toBeGreaterThanOrEqual(above[i - 1]! - above[i - 2]! - 1e-9);
});

test('the full pine has a short, uneven foot scaled to breast height diameter, with bark down into the soil', () => {
    const pine = species('pine'), params = presetParams('pine', 'full');
    for (const seed of [1, 7]) {
        const { tree, skeleton, spans } = generateTreeParts(params, pine.materials, seed, presetLods(pine, 'full'));
        const m = tree.lods[0]!, s = spans[0]!;
        const dbh = treeMeasures(m, s, treeParts(skeleton)).trunk[0]!.diameterM;
        const foot = skeleton.foot!;
        expect(foot).toBeDefined();
        expect(foot.topM / dbh).toBeGreaterThanOrEqual(0.3);
        expect(foot.topM / dbh).toBeLessThanOrEqual(0.5);
        expect(foot.lobes.length).toBeGreaterThanOrEqual(4);
        expect(foot.lobes.length).toBeLessThanOrEqual(7);
        const ground = [...new Set(m.bark.slice(0, s.wood[1]))].filter(i => m.positions[3 * i + 2] === 0 && m.uv[2 * i]! < 2);
        const radii = ground.sort((a, b) => a - b).map(i => Math.hypot(m.positions[3 * i]!, m.positions[3 * i + 1]!));
        expect(radii.length).toBeGreaterThanOrEqual(6 * foot.lobes.length);
        const bay = Math.min(...radii);
        const peaks = radii.filter((r, i) => r > bay + 0.05 * dbh && r > radii.at(i - 1)! && r > radii[(i + 1) % radii.length]!);
        expect(peaks.length).toBe(foot.lobes.length);
        expect(Math.max(...radii) - bay).toBeGreaterThan(0.15 * dbh);
        expect(Math.max(...radii)).toBeLessThan(dbh);
        expect(m.positions[2]!).toBeLessThan(0);
        // Mid-depth parallax must not sample the orange top of the trunk picture at the soil.
        for (const i of ground) expect(m.uv[2 * i + 1]!).toBeGreaterThanOrEqual(params.bark.parallax / 2);
        for (let j = 0; j < s.wood[1]!; j += 3) {
            const a = m.bark[j]!, b = m.bark[j + 1]!, c = m.bark[j + 2]!;
            const du = (i: number) => m.uv[2 * i]! - m.uv[2 * a]!;
            const dv = (i: number) => m.uv[2 * i + 1]! - m.uv[2 * a + 1]!;
            expect(du(b) * dv(c) - du(c) * dv(b)).toBeGreaterThan(0);
        }
    }
});

test('bark follows the angle of root crests on the full pine across the wrap', () => {
    // Seed 11 draws four roots. At 24 sides the columns follow the crests instead of staying evenly spaced.
    const pine = species('pine'), params = presetParams('pine', 'full');
    const m = generateTree(params, pine.materials, 11, presetLods(pine, 'full')).lods[0]!;
    const ground: number[] = [];
    for (let i = 0; i < m.positions.length / 3; i++) {
        if (m.positions[3 * i + 2] !== 0) continue;
        const u = m.uv[2 * i]!, angle = Math.atan2(-m.positions[3 * i]!, m.positions[3 * i + 1]!);
        expect(Math.abs(wrap(Math.PI * u - angle))).toBeLessThan(0.001);
        ground.push(u);
    }
    expect(ground.length).toBeGreaterThan(1);
    expect(ground.at(-1)! - ground[0]!).toBeCloseTo(2, 6);
});

test('the full pine keeps the original stem above the foot and the entire crown at every level', () => {
    const pine = species('pine'), params = presetParams('pine', 'full'), lods = presetLods(pine, 'full');
    const before = generateTree({ ...params, foot: DEFAULT_PARAMS.foot, flare: DEFAULT_PARAMS.flare }, pine.materials, 1, lods);
    const tree = generateTree(params, pine.materials, 1, lods);
    for (const [i, mesh] of tree.lods.entries()) {
        const old = before.lods[i]!;
        // The first original ring above the soil and all vertices after it.
        const above = (m: TreeMesh) => Math.floor(m.positions.findIndex((z, j) => j % 3 === 2 && z > 0.5) / 3);
        for (const key of ['positions', 'normals', 'uv', 'uv3'] as const) {
            const stride = key === 'positions' || key === 'normals' ? 3 : 2;
            expect(mesh[key].slice(above(mesh) * stride)).toEqual(old[key].slice(above(old) * stride));
        }
    }
});

test('in the tree: off by default; switched on, the park tree stands on a lobed foot within its triangles', () => {
    expect(DEFAULT_PARAMS.foot.lobes).toBe(0);
    const sp = species('park-broadleaf'), lods = presetLods(sp, 'park');
    const params = presetParams('park-broadleaf', 'park');
    expect(params.foot.lobes).toBe(0);
    const before = generateTree(params, sp.materials, 1, lods);
    params.foot = { ...PARK };
    params.flare.rootExposure = 0;   // measure the buried buttresses independently of the surface extensions
    params.flare.irregular = 0;   // the stem's own ovalness aside: the foot alone
    const tree = generateTree(params, sp.materials, 1, lods);
    const stemVerticesAt = (mesh: TreeMesh, lo: number, hi: number): [number, number][] => {
        const out: [number, number][] = [];
        // the stem is meshed first: its vertices come before any other wood's
        for (let v = 0; v < mesh.positions.length / 3; v++) {
            const x = mesh.positions[3 * v]!, y = mesh.positions[3 * v + 1]!, z = mesh.positions[3 * v + 2]!;
            if (z >= lo && z <= hi && Math.hypot(x, y) < 1.2) out.push([Math.atan2(y, x), Math.hypot(x, y)]);
            if (z > 1.2) break;
        }
        return out;
    };
    // the stem leans a little, so a ring is not quite level: the rings at the ground line and just above it
    const ground = stemVerticesAt(tree.lods[0]!, -0.05, 0.05).map(p => p[1]);
    expect(ground.length).toBeGreaterThanOrEqual(36);
    const breast = 0.4;   // the park tree's stem radius above its foot, about
    expect(Math.max(...ground) / breast).toBeGreaterThan(1.4);
    expect(Math.max(...ground) / breast).toBeLessThan(2.1);
    expect(Math.min(...ground) / breast).toBeLessThan(1.6);
    expect(Math.max(...ground) - Math.min(...ground)).toBeGreaterThan(0.12);
    // the far model has too few sides for lobes: its foot is round and as wide as the lobed one's mean
    const far = stemVerticesAt(tree.lods[2]!, -0.05, 0.05).map(p => p[1]);
    expect(Math.max(...far) - Math.min(...far)).toBeLessThan(0.06);
    const mean = (a: number[]): number => a.reduce((s, x) => s + x, 0) / a.length;
    expect(Math.abs(mean(far) - mean(ground))).toBeLessThan(0.08);
    // no more wood than the foot it replaces, at every level
    for (let i = 0; i < 3; i++) expect(tree.lods[i]!.bark.length).toBeLessThanOrEqual(before.lods[i]!.bark.length);
});

test('park-rooted raises individual shoulders and carves the hollows between them', () => {
    const params = presetParams('park-broadleaf', 'park-rooted');
    const measure = (seed: number, ribs: number, fluting: number, exposure: number) => {
        const rng = new TreeRng(seed);
        return growFoot({ ...params.foot, ribs }, DBH, () => rng.next(), fluting, exposure);
    };
    const heights: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
        const base = measure(seed, 0.04, 0, 0), foot = measure(seed, params.foot.ribs, 0.3, 0);
        heights.push(foot.topM);
        const h = 0.4 * foot.topM;
        const changes = outline(foot, h).map((r, i) => r - footRadius(base, i * TAU / 720, h));
        expect(Math.max(...changes)).toBeGreaterThan(0.06);
        expect(Math.min(...changes)).toBeLessThan(-0.06);
        const buried = Math.max(...outline(foot, 0));
        const half = measure(seed, params.foot.ribs, 0.3, 0.5), high = measure(seed, params.foot.ribs, 0.3, 1);
        expect(Math.max(...outline(half, 0))).toBeGreaterThan(buried);
        expect(Math.max(...outline(high, 0))).toBeGreaterThan(Math.max(...outline(half, 0)));
        expect(outline(high, h)).toEqual(outline(foot, h));
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
});

test('park-rooted adjusts exposure in the existing rings without splitting bark or changing the crown', () => {
    const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park-rooted');
    const build = (exposure: number) => {
        params.flare.rootExposure = exposure;
        return generateTree(params, sp.materials, 3, sp.lods?.slice(0, 1)).lods[0]!;
    };
    const base = build(0);
    for (const mesh of [build(0.25), build(1)]) {
        expect(mesh.bark).toEqual(base.bark);
        expect(mesh.leaves).toEqual(base.leaves);
        expect(mesh.positions.slice(3 * mesh.leaves[0]!)).toEqual(base.positions.slice(3 * base.leaves[0]!));
        for (let i = 0; i < mesh.bark.length; i += 3) {
            const a = mesh.bark[i]!, b = mesh.bark[i + 1]!, c = mesh.bark[i + 2]!;
            if (mesh.positions[3 * a + 2]! > 1) break;
            const du = (v: number) => mesh.uv[2 * v]! - mesh.uv[2 * a]!;
            const dv = (v: number) => mesh.uv[2 * v + 1]! - mesh.uv[2 * a + 1]!;
            expect(du(b) * dv(c) - du(c) * dv(b)).toBeGreaterThan(0);
        }
    }
});

test('the foot moves nothing above it: the same boughs, branches, twigs and leaves in the same places', () => {
    const sp = species('park-broadleaf');
    const params = presetParams('park-broadleaf', 'park');
    const without = buildSkeleton(params, sp.materials.sprites, 3);
    params.foot = { ...PARK };
    const withFoot = buildSkeleton(params, sp.materials.sprites, 3);
    expect(withFoot.foot!.lobes.length).toBe(5);
    expect(without.foot).toBeUndefined();
    for (const group of ['limbs', 'sides', 'twigs', 'stubs'] as const) {
        expect(withFoot[group].map(b => b.pts)).toEqual(without[group].map(b => b.pts));
        expect(withFoot[group].map(b => b.radii)).toEqual(without[group].map(b => b.radii));
    }
    expect(withFoot.cards.map(c => c.p)).toEqual(without.cards.map(c => c.p));
    // the stem itself: the same from the top of the foot up, new rings below
    expect(withFoot.trunk.pts.at(-1)).toEqual(without.trunk.pts.at(-1)!);
    expect(withFoot.trunk.pts.length).toBeGreaterThan(without.trunk.pts.length);
});
