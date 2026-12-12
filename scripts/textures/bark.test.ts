import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ageSeries } from './ages';
import { barkIntake, writeBarkSet } from './bark';
import { correlation, linearToSrgb, luminance, type Picture, type Plane, plane, readPicture, stats } from './image';
import { decodeNormal, delight, luminanceSpread, normalPicture, occlusion, slopesByDifference, slopesFromHeight, slopesFromNormal, solveHeight } from './maps';
import { mulberry32, quilt } from './synth';
import { cutTile, findPeriod, repeatScore } from './tile';

/** A bark-like height tile P px square (wraps): wavy upright cracks between plates, grain on top. Px of height. */
function barkHeight(P: number, seed: number): Plane {
    const rand = mulberry32(seed);
    const grain = new Float32Array(P * P).map(() => rand() - 0.5);
    const h = plane(P, P);
    const phase = [rand() * 6, rand() * 6, rand() * 6];
    for (let y = 0; y < P; y++) {
        for (let x = 0; x < P; x++) {
            const u = (2 * Math.PI * x) / P;
            const v = (2 * Math.PI * y) / P;
            const crack = Math.cos(4 * u + 1.3 * Math.sin(v + phase[0]!) + 0.6 * Math.sin(2 * v + phase[1]!));
            const cross = Math.cos(3 * v + 2 * Math.sin(u + phase[2]!));
            const deep = Math.max(0, crack - 0.75) / 0.25 + 0.6 * Math.max(0, cross - 0.9) / 0.1;
            h.d[y * P + x] = -3 * Math.min(1, deep) + 0.5 * Math.sin(u * 2 + v) + 0.25 * grain[y * P + x]!;
        }
    }
    return h;
}

/** The colour and the normal a camera and a baker would make of that height: albedo with stains, shadow in the cracks. */
function barkPictures(height: Plane, seed: number): { colour: Picture; normal: Picture } {
    const { w, h } = height;
    const rand = mulberry32(seed + 100);
    const ao = occlusion(height, 12);
    const ch = [plane(w, h), plane(w, h), plane(w, h)];
    for (let i = 0; i < w * h; i++) {
        const albedo = 0.2 * (1 + 0.25 * (rand() - 0.5));
        const shade = Math.pow(ao.d[i]!, 1.5);
        ch[0]!.d[i] = linearToSrgb(albedo * shade * 1.05);
        ch[1]!.d[i] = linearToSrgb(albedo * shade);
        ch[2]!.d[i] = linearToSrgb(albedo * shade * 0.85);
    }
    return { colour: { w, h, ch }, normal: normalPicture(slopesFromHeight(height)) };
}

/** A sheet that holds a tile `nx` by `ny` times, each copy with a little noise of its own (as a generator repeats itself). */
function sheet(tile: Picture, nx: number, ny: number, seed: number): Picture {
    const rand = mulberry32(seed);
    const w = Math.round(tile.w * nx);
    const h = Math.round(tile.h * ny);
    return {
        w,
        h,
        ch: tile.ch.map((c) => {
            const p = plane(w, h);
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.d[y * w + x] = c.d[(y % tile.h) * tile.w + (x % tile.w)]! + 0.02 * (rand() - 0.5);
            return p;
        }),
    };
}

const P = 96;
const height = barkHeight(P, 4);
const pictures = barkPictures(height, 4);

test('the period of a sheet that repeats is found; a picture that does not repeat has none', () => {
    const period = findPeriod(luminance(sheet(pictures.colour, 2.4, 2.2, 1)));
    expect(period.x.period).toBe(P);
    expect(period.y.period).toBe(P);
    expect(period.x.correlation).toBeGreaterThan(0.8);

    const rand = mulberry32(8);
    const once: Plane = { w: 160, h: 160, d: new Float32Array(160 * 160).map(() => rand()) };
    const none = findPeriod(once);
    expect(none.x.period).toBeUndefined();
    expect(none.y.period).toBeUndefined();
});

test('the cut tile tiles: across its edges it differs no more than between neighbours inside', () => {
    const src = sheet(pictures.colour, 2.4, 2.2, 2);
    const period = findPeriod(luminance(src));
    const { planes, cut } = cutTile(src.ch, src.ch, period);
    expect([cut.w, cut.h]).toEqual([P, P]);
    const g = planes[1]!;
    const step = (dx: number, dy: number, edgeOnly: boolean): number => {
        let s = 0;
        let n = 0;
        for (let y = 0; y < P; y++) {
            for (let x = 0; x < P; x++) {
                const onEdge = (dx && x === P - 1) || (dy && y === P - 1);
                if (edgeOnly !== !!onEdge) continue;
                s += Math.abs(g.d[y * P + x]! - g.d[((y + dy) % P) * P + ((x + dx) % P)]!);
                n++;
            }
        }
        return s / n;
    };
    expect(step(1, 0, true)).toBeLessThan(step(1, 0, false) * 1.5);
    expect(step(0, 1, true)).toBeLessThan(step(0, 1, false) * 1.5);
    // a picture with no repeat is closed the same way, on its own width less a band
    const rand = mulberry32(5);
    const once: Plane = { w: 256, h: 256, d: new Float32Array(256 * 256).map(() => rand()) };
    const closed = cutTile([once], [once], findPeriod(once));
    expect(closed.cut.w).toBe(256 - 32);
    expect(closed.cut.seamX.cut).toBeLessThan(closed.cut.seamX.straight);
});

test('a height comes back from its own normal map, and the normal back from the height agrees with it', () => {
    const size = 64;
    const h0 = barkHeight(size, 2);
    const normal = normalPicture(slopesFromHeight(h0));
    const dec = decodeNormal(normal);
    expect(dec.unitError).toBeLessThan(1e-4);
    const solved = solveHeight(slopesFromNormal(dec.nx, dec.ny, dec.nz), plane(size, size), 1e9);
    expect(correlation(solved.height, h0)).toBeGreaterThan(0.999);
    expect(solved.integrable).toBeGreaterThan(0.99);
    // the written normal (8 bit) against what a shader would make of the height by differences
    const quantised: Picture = { w: size, h: size, ch: normal.ch.map((c) => ({ w: size, h: size, d: c.d.map((v) => Math.round(v * 255) / 255) })) };
    const q = decodeNormal(quantised);
    expect(q.unitError).toBeLessThan(0.01);
    const smooth = plane(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) smooth.d[y * size + x] = 2 * Math.sin((2 * Math.PI * x) / size) * Math.cos((4 * Math.PI * y) / size);
    const a = slopesFromHeight(smooth);
    const b = slopesByDifference(smooth);
    expect(correlation(a.gx, b.gx)).toBeGreaterThan(0.999);
    expect(correlation(a.gy, b.gy)).toBeGreaterThan(0.999);
});

test('slopes no surface can have are found and dropped; the prior steers the long waves', () => {
    const size = 64;
    const h0 = barkHeight(size, 3);
    const s = slopesFromHeight(h0);
    // add a swirl: slopes with curl, which no height has
    const swirl = { gx: plane(size, size), gy: plane(size, size) };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            swirl.gx.d[y * size + x] = s.gx.d[y * size + x]! + 0.8 * Math.sin((2 * Math.PI * 3 * y) / size);
            swirl.gy.d[y * size + x] = s.gy.d[y * size + x]! - 0.8 * Math.sin((2 * Math.PI * 3 * x) / size);
        }
    }
    const solved = solveHeight(swirl, plane(size, size), 1e9);
    expect(solved.integrable).toBeLessThan(0.9);
    expect(correlation(solved.height, h0)).toBeGreaterThan(0.99);
    // no slopes at all: the height is the prior
    const prior = barkHeight(size, 6);
    const fromPrior = solveHeight({ gx: plane(size, size), gy: plane(size, size) }, prior, 16);
    expect(correlation(fromPrior.height, prior)).toBeGreaterThan(0.999);
});

test('occlusion darkens a pit and leaves open ground open', () => {
    const size = 48;
    const pit = plane(size, size);
    for (let y = 20; y < 28; y++) for (let x = 20; x < 28; x++) pit.d[y * size + x] = -6;
    const ao = occlusion(pit, 12);
    expect(ao.d[24 * size + 24]!).toBeLessThan(0.5);
    expect(ao.d[4 * size + 4]!).toBe(1);
    expect(ao.d[24 * size + 16]!).toBe(1); // beside the pit, above it
});

test('the crack shadow comes out of the colour: less spread, the mean inside the range', () => {
    const size = 64;
    const h0 = barkHeight(size, 2);
    const pics = barkPictures(h0, 2);
    const ao = occlusion(h0, 12);
    const before = luminanceSpread(luminance(pics.colour));
    const out = delight(pics.colour, ao, slopesFromHeight(h0), [0.05, 0.3]);
    const after = luminanceSpread(luminance(out.albedo));
    expect(out.occlusionPower).toBeGreaterThan(1);
    expect(out.removedPower).toBe(1);
    expect(after.relative).toBeLessThan(before.relative * 0.85);
    expect(after.mean).toBeGreaterThanOrEqual(0.05);
    expect(after.mean).toBeLessThanOrEqual(0.3);
    // a mean outside the range is brought to its edge
    const dark = delight(pics.colour, ao, slopesFromHeight(h0), [0.4, 0.5]);
    expect(Math.abs(luminanceSpread(luminance(dark.albedo)).mean - 0.4)).toBeLessThan(0.02);
});

test('a tile laid by example wraps, is the same for the same seed, and repeats less than its source', () => {
    const src = sheet(pictures.colour, 2, 2, 3);
    const planes = [...src.ch];
    const opt = { size: 256, patchX: 40, patchY: 48, periodX: P, periodY: P, seed: 7 };
    const laid = quilt(planes, 3, opt);
    expect(laid.length).toBe(3);
    expect([laid[0]!.w, laid[0]!.h]).toEqual([256, 256]);
    const again = quilt(planes, 3, opt);
    expect(Buffer.from(again[1]!.d.buffer).equals(Buffer.from(laid[1]!.d.buffer))).toBe(true);
    const other = quilt(planes, 3, { ...opt, seed: 8 });
    expect(Buffer.from(other[1]!.d.buffer).equals(Buffer.from(laid[1]!.d.buffer))).toBe(false);
    // values come from the source: same range, same mean
    expect(Math.abs(stats(laid[1]!).mean - stats(src.ch[1]!).mean)).toBeLessThan(0.02);
    const lumOf = (ch: Plane[]): Plane => luminance({ w: ch[0]!.w, h: ch[0]!.h, ch });
    const source = repeatScore(lumOf(src.ch), 24).score;
    const laidScore = repeatScore(lumOf(laid), 24).score;
    expect(source).toBeGreaterThan(0.8);
    expect(laidScore).toBeLessThan(source * 0.7);
});

test('bark intake: a sheet in, a set by role out, with its scale and numbers', () => {
    const colour = sheet(pictures.colour, 2, 2, 9);
    const normal = sheet(pictures.normal, 2, 2, 10);
    const res = barkIntake(colour, normal, { plateWidth: 0.04, size: 64, platesAcross: 4 });
    const n = res.numbers;
    expect(n.period.x.period).toBe(P);
    expect(n.tileSourcePx).toEqual([P, P]);
    expect(res.tile.px).toEqual([64, 64]);
    // four plates of 4 cm across the tile
    expect(res.tile.metres[0]).toBeCloseTo(0.16, 5);
    expect(n.normal.unitErrorAfter).toBeLessThan(0.01);
    expect(n.normal.agreementAfter.x).toBeGreaterThan(0.9);
    expect(n.normal.agreementAfter.y).toBeGreaterThan(0.8);
    expect(n.normal.keptFromSource!.x).toBeGreaterThan(0.8);
    expect(n.luminance.after.relative).toBeLessThan(n.luminance.before.relative);
    expect(n.repeat.source).toBeGreaterThan(0.8);
    // the height it found is the one the pictures were made from (the tile starts somewhere of its own choosing)
    expect(n.reliefMetres).toBeGreaterThan(0.001);
    expect(n.reliefMetres).toBeLessThan(0.02);

    const dir = mkdtempSync(join(tmpdir(), 'bark-set-'));
    try {
        writeBarkSet(dir, res.tile, { name: 'test', pictures: { colour: 'a/b/colour.jpg' }, provenance: { by: 'drawn for the test', license: 'CC0 1.0', species: { latin: 'Quercus robur', common: 'Pedunculate oak' } } });
        for (const f of ['albedo.png', 'normal.png', 'height.png', 'ao.png', 'roughness.png', 'set.json']) expect(existsSync(join(dir, f))).toBe(true);
        const json = JSON.parse(readFileSync(join(dir, 'set.json'), 'utf8'));
        expect(json.tile.metres[0]).toBeCloseTo(0.16, 4);
        expect(json.source.pictures.colour).toBe('colour.jpg');
        expect(json.source.by).toBe('drawn for the test');
        expect(json.source.prompt).toBeNull();
        expect(json.species.latin).toBe('Quercus robur');
        expect(json.license).toBe('CC0 1.0');
        expect(json.maps.height.whiteMetres).toBeGreaterThan(json.maps.height.blackMetres);
        const heightBack = readPicture(join(dir, 'height.png'));
        expect(heightBack.ch.length).toBe(1);
        // the written normal, read back, is unit length
        expect(decodeNormal(readPicture(join(dir, 'normal.png'))).unitError).toBeLessThan(0.01);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }

    // without a normal map the same steps run on the colour alone
    const colourOnly = barkIntake(colour, undefined, { plateWidth: 0.04, size: 64, platesAcross: 4 });
    expect(colourOnly.numbers.normal.unitErrorBefore).toBeNull();
    expect(colourOnly.numbers.reliefMetres).toBeCloseTo(0.006, 4);
    expect(stats(colourOnly.tile.ao).min).toBeLessThan(0.9);
});

test('the age series scales plate size and relief and keeps each set in agreement with itself', () => {
    const colour = sheet(pictures.colour, 2, 2, 9);
    const normal = sheet(pictures.normal, 2, 2, 10);
    const base = barkIntake(colour, normal, { plateWidth: 0.04, size: 64, platesAcross: 4 }).tile;
    const ages = ageSeries(base, 0.04);
    expect(ages.map((a) => a.id)).toEqual(['twig', 'young', 'mature', 'lower-trunk']);
    const depth = (p: Plane): number => stats(p).std;
    const [twig, young, mature, trunk] = ages.map((a) => a.set) as [typeof base, typeof base, typeof base, typeof base];
    expect(twig.metres[0]).toBeLessThan(young.metres[0]);
    expect(young.metres[0]).toBeLessThan(mature.metres[0]);
    expect(mature.metres[0]).toBeLessThan(trunk.metres[0]);
    expect(depth(twig.height)).toBeLessThan(depth(young.height));
    expect(depth(young.height)).toBeLessThan(depth(mature.height));
    expect(depth(mature.height)).toBeLessThan(depth(trunk.height));
    expect(mature.metres[0]).toBeCloseTo(base.metres[0], 6);
    for (const set of [twig, trunk]) expect(decodeNormal(set.normal).unitError).toBeLessThan(1e-4);
});
