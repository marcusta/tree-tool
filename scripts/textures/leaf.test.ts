import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Picture, plane, srgbToLinear, stats } from './image';
import { leafIntake, readLeafSet, writeLeafSet } from './leaf';
import { decodeNormal } from './maps';
import { bleed, cleanMask, distanceInside } from './mask';
import { buildSpray, drawSpray, RULES, sprayAtlas } from './spray';
import { standInLeaf } from './standin';

const photo = standInLeaf('oak', { size: 384, seed: 1 });
const set = leafIntake(photo, { length: 0.11, size: 192 });
const S = set.size;
const alphaAt = (pic: Picture, u: number, v: number): number => pic.ch[3]!.d[Math.round((1 - v) * (S - 1)) * S + Math.round(u * (S - 1))]!;

test('mask work: specks go, small holes fill, distance grows inward, colour is drawn out', () => {
    const w = 24;
    const m = new Uint8Array(w * w);
    for (let y = 6; y < 18; y++) for (let x = 6; x < 18; x++) m[y * w + x] = 1;
    m[12 * w + 12] = 0; // a hole
    m[2 * w + 2] = 1; // a speck
    m[21 * w + 20] = 1;
    const c = cleanMask(w, w, m);
    expect(c.specks).toBe(2);
    expect(c.holes).toBe(1);
    expect(c.mask[12 * w + 12]).toBe(1);
    expect(c.mask[2 * w + 2]).toBe(0);
    const d = distanceInside(w, w, c.mask);
    expect(d.d[6 * w + 6]).toBe(1);
    expect(d.d[12 * w + 12]!).toBeGreaterThan(5);
    expect(d.d[0]).toBe(0);
    const value = plane(w, w);
    const weight = plane(w, w);
    for (let i = 0; i < w * w; i++) {
        weight.d[i] = c.mask[i]!;
        value.d[i] = c.mask[i] ? 0.7 : 0; // black outside, as a careless cut-out has
    }
    const [out] = bleed([value], weight);
    for (const v of out!.d) expect(Math.abs(v - 0.7)).toBeLessThan(1e-4);
});

test('a photographed leaf becomes an upright cut-out: stalk at the bottom centre, specks gone', () => {
    expect(set.report.some((l) => /loose specks removed: [1-9]/.test(l))).toBe(true);
    expect(set.report.some((l) => l.startsWith('stalk: found as the thin end'))).toBe(true);
    // the stalk just above the bottom centre, the tip just below the top centre, the corners empty
    expect(alphaAt(set.albedo, 0.5, 0.045)).toBeGreaterThan(0.9);
    expect(alphaAt(set.albedo, 0.5, 0.93)).toBeGreaterThan(0.9);
    for (const [u, v] of [[0.03, 0.03], [0.97, 0.03], [0.03, 0.97], [0.97, 0.97]] as const) expect(alphaAt(set.albedo, u, v)).toBe(0);
    // the stalk is thin: beside it there is nothing
    expect(alphaAt(set.albedo, 0.4, 0.045)).toBe(0);
    const cover = stats(set.albedo.ch[3]!).mean;
    expect(cover).toBeGreaterThan(0.15);
    expect(cover).toBeLessThan(0.5);
    expect(set.widthMetres).toBeGreaterThan(0.04);
    expect(set.widthMetres).toBeLessThan(0.08);
    expect(set.midrib.length).toBeGreaterThan(10);
    for (const [u] of set.midrib) expect(Math.abs(u - 0.5)).toBeLessThan(0.06);
});

test('no paper is left in the colour: under the edge and far outside it the picture is leaf green', () => {
    const [r, g, b] = set.albedo.ch;
    for (let i = 0; i < S * S; i++) {
        expect(g!.d[i]!).toBeGreaterThan(b!.d[i]!); // paper is nearly neutral, the leaf is not
        expect(srgbToLinear(r!.d[i]!)).toBeLessThan(0.45); // paper is far brighter
    }
});

test('the maps of a leaf: unit normals that fold at the midrib, a thick midrib, a paler mirrored back', () => {
    const n = decodeNormal(set.normal);
    expect(n.unitError).toBeLessThan(0.01);
    // left of the midrib the blade leans left, right of it right (it folds up from the midrib)
    const row = Math.round(S * 0.5);
    const mid = Math.round(S * 0.5);
    const mean = (from: number, to: number): number => {
        let s = 0;
        for (let x = from; x < to; x++) s += n.nx.d[row * S + x]!;
        return s / (to - from);
    };
    const off = Math.round(S * 0.05);
    const reach = Math.round(S * 0.12);
    expect(mean(mid - reach, mid - off)).toBeGreaterThan(0.02);
    expect(mean(mid + off, mid + reach)).toBeLessThan(-0.02);
    // thickness: the midrib stops light, the blade beside it lets it through
    let rib = 0;
    for (let x = mid - off; x <= mid + off; x++) rib = Math.max(rib, set.thickness.d[row * S + x]!);
    expect(rib).toBeGreaterThan(0.8);
    let blade = 1;
    for (let x = mid + off; x <= mid + reach; x++) blade = Math.min(blade, set.thickness.d[row * S + x]!);
    expect(blade).toBeLessThan(0.5);
    // the back is the front mirrored, and paler
    let front = 0;
    let back = 0;
    let c = 0;
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            expect(set.albedoBack.ch[3]!.d[y * S + x]).toBe(set.albedo.ch[3]!.d[y * S + S - 1 - x]!);
            if (set.albedo.ch[3]!.d[y * S + x]! < 1) continue;
            front += set.albedo.ch[1]!.d[y * S + x]!;
            back += set.albedoBack.ch[1]!.d[y * S + S - 1 - x]!;
            c++;
        }
    }
    expect(back / c).toBeGreaterThan((front / c) * 1.1);
});

test('the same leaf lying another way round gives the same cut-out', () => {
    const turned = leafIntake(standInLeaf('oak', { size: 384, seed: 1, turn: 150 }), { length: 0.11, size: 192 });
    let both = 0;
    let either = 0;
    for (let i = 0; i < S * S; i++) {
        const a = set.albedo.ch[3]!.d[i]! >= 0.5;
        const b = turned.albedo.ch[3]!.d[i]! >= 0.5;
        if (a && b) both++;
        if (a || b) either++;
    }
    expect(both / either).toBeGreaterThan(0.9);
});

test('a cut-out with its own alpha goes through the same steps', () => {
    // the upright set as the source picture: alpha in, no background to measure
    const again = leafIntake(set.albedo, { length: 0.11, size: 192, petiole: 'bottom' });
    expect(again.report[0]).toContain('own alpha');
    let both = 0;
    let either = 0;
    for (let i = 0; i < S * S; i++) {
        const a = set.albedo.ch[3]!.d[i]! >= 0.5;
        const b = again.albedo.ch[3]!.d[i]! >= 0.5;
        if (a && b) both++;
        if (a || b) either++;
    }
    expect(both / either).toBeGreaterThan(0.9);
});

test('a leaf set is written by role and read back', () => {
    const dir = mkdtempSync(join(tmpdir(), 'leaf-set-'));
    try {
        writeLeafSet(dir, set, { name: 'test', pictures: { picture: 'x/stand-in.png' }, provenance: { by: 'drawn for the test', license: 'CC0 1.0' } });
        for (const f of ['albedo.png', 'normal.png', 'thickness.png', 'albedo-back.png', 'normal-back.png', 'leaf.json']) expect(existsSync(join(dir, f))).toBe(true);
        const json = JSON.parse(readFileSync(join(dir, 'leaf.json'), 'utf8'));
        expect(json.lengthMetres).toBe(0.11);
        expect(json.base).toEqual([0.5, 0.03]);
        const back = readLeafSet(dir);
        expect(back.size).toBe(S);
        expect(back.albedo.ch.length).toBe(4);
        expect(back.metres).toBeCloseTo(set.metres, 4);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a spray follows its rules and is the same for the same seed', () => {
    const oak = RULES.oak!;
    const shoot = oak.sprays[0]!;
    const a = buildSpray([set], oak, shoot, 3);
    const b = buildSpray([set], oak, shoot, 3);
    expect(a.leaves.length).toBeGreaterThan(5);
    expect(JSON.stringify(a.leaves)).toBe(JSON.stringify(b.leaves));
    expect(JSON.stringify(buildSpray([set], oak, shoot, 4).leaves)).not.toBe(JSON.stringify(a.leaves));
    // leaves start on the shoot and point away from its foot
    for (const leaf of a.leaves) {
        expect(leaf.at[1]).toBeGreaterThan(0);
        expect(leaf.at[1]).toBeLessThan(shoot.length * 1.1);
        expect(Math.hypot(...leaf.along)).toBeCloseTo(1, 5);
        expect(Math.abs(leaf.along[0] * leaf.normal[0] + leaf.along[1] * leaf.normal[1] + leaf.along[2] * leaf.normal[2])).toBeLessThan(1e-6);
    }
    // pairs: a maple shoot carries its leaves two to a node
    const maple = { ...RULES.maple!, tipLeaves: 0 };
    const pairs = buildSpray([set], maple, shoot, 3).leaves;
    expect(pairs.length % 2).toBe(0);
    for (let i = 0; i < pairs.length; i += 2) expect(Math.hypot(pairs[i]!.at[1] - pairs[i + 1]!.at[1])).toBeLessThan(0.01);
    // two rows: a beech's leaves lie nearer the spray's plane than an oak's spiral
    const lean = (rules: typeof oak): number => {
        const ls = buildSpray([set], { ...rules, hang: 0, hangSpread: 0, roll: 0, underShare: 0 }, shoot, 3).leaves;
        return ls.reduce((s, l) => s + Math.abs(l.along[2]), 0) / ls.length;
    };
    expect(lean(RULES.beech!)).toBeLessThan(lean({ ...oak, flatten: 0 }));
});

test('a drawn spray: cut-out, normals from the poses, depth, thickness that adds up, occlusion from the geometry', () => {
    const oak = RULES.oak!;
    const spec = oak.sprays[1]!;
    const sp = drawSpray(buildSpray([set], oak, spec, 5), [set], oak, spec, 192, 192);
    expect(sp.cover).toBeGreaterThan(0.12);
    expect(sp.cover).toBeLessThan(0.8);
    const alpha = sp.albedo.ch[3]!;
    // the foot at the bottom centre: wood there, nothing in the bottom corners
    expect(alpha.d[(192 - 4) * 192 + 96]!).toBeGreaterThan(0.5);
    expect(alpha.d[(192 - 4) * 192 + 4]!).toBe(0);
    expect(decodeNormal(sp.normal).unitError).toBeLessThan(0.01);
    const inside = (p: { d: Float32Array }): number[] => Array.from(p.d).filter((_, i) => alpha.d[i]! >= 1);
    const nz = inside(sp.normal.ch[2]!);
    const nx = inside(sp.normal.ch[0]!);
    // every normal faces the viewer; the leaves' poses spread them sideways
    expect(Math.min(...nz)).toBeGreaterThan(0.5);
    expect(Math.max(...nx) - Math.min(...nx)).toBeGreaterThan(0.3);
    const ao = inside(sp.ao);
    expect(Math.min(...ao)).toBeLessThan(0.75);
    expect(Math.max(...ao)).toBeGreaterThan(0.97);
    const depth = inside(sp.depth);
    expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(0.5);
    expect(sp.depthMetres[1] - sp.depthMetres[0]).toBeGreaterThan(0.01);
    // where leaves lie over one another the thickness is above any single blade's
    expect(Math.max(...inside(sp.thickness))).toBe(1);
    expect(Math.min(...inside(sp.thickness))).toBeLessThan(0.4);
});

test('the atlas holds four sprays in the layout and with the outlines the generator takes', () => {
    const atlas = sprayAtlas([set], RULES.beech!, { size: 256, seed: 2 });
    expect(atlas.sprites.map((s) => s.id)).toEqual(['shoot', 'branchlet', 'bough', 'branchlet-b']);
    expect(atlas.sprites.map((s) => s.rect)).toEqual([
        [0, 0.5, 0.5, 1],
        [0.5, 0.5, 1, 1],
        [0, 0, 0.5, 0.5],
        [0.5, 0, 1, 0.5],
    ]);
    for (const s of atlas.sprites) {
        expect(s.base[0]).toBeCloseTo((s.rect[0] + s.rect[2]) / 2, 6);
        expect(s.base[1]).toBeCloseTo(s.rect[1] + 0.002, 6);
        expect(s.profile.length).toBe(16);
        let narrow = 0;
        for (const [a, b] of s.profile) {
            expect(a).toBeGreaterThanOrEqual(s.rect[0]);
            expect(b).toBeLessThanOrEqual(s.rect[2]);
            expect(b).toBeGreaterThan(a);
            if (b - a < 0.25) narrow++;
        }
        // not a square: at the foot there is only the stem
        expect(s.profile[0]![1] - s.profile[0]![0]).toBeLessThan(0.1);
        expect(narrow).toBeGreaterThan(0);
        expect(s.leaves).toBeGreaterThan(3);
        expect(s.metres[0]).toBeGreaterThan(0.1);
    }
    // more leaves, more metres: the bough is the far level's sprite
    expect(atlas.sprites[2]!.leaves).toBeGreaterThan(atlas.sprites[0]!.leaves * 3);
    expect(atlas.sprites[2]!.metres[0]).toBeGreaterThan(atlas.sprites[0]!.metres[0]);
    expect(atlas.albedo.ch.length).toBe(4);
});
