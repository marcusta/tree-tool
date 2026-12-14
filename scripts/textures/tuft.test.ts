import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Picture, plane } from './image';
import { leafIntake, type LeafSet } from './leaf';
import { buildTuft, TUFTS, tuftAtlas } from './tuft';

/** A drawn needle pair on white: two needles out of one short sheath. `sheathDown` false draws it the other way up. */
function pair(size: number, sheathDown = true): Picture {
    const pic: Picture = { w: size, h: size, ch: [plane(size, size, 1), plane(size, size, 1), plane(size, size, 1)] };
    const dot = (x: number, y: number, r: number, c: [number, number, number]): void => {
        for (let yy = Math.floor(y - r); yy <= y + r; yy++) {
            for (let xx = Math.floor(x - r); xx <= x + r; xx++) {
                if (xx < 0 || yy < 0 || xx >= size || yy >= size || Math.hypot(xx - x, yy - y) > r) continue;
                const row = sheathDown ? yy : size - 1 - yy;
                for (let k = 0; k < 3; k++) pic.ch[k]!.d[row * size + xx] = c[k]!;
            }
        }
    };
    const line = (x0: number, y0: number, x1: number, y1: number, r: number, c: [number, number, number]): void => {
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * size * 2);
        for (let i = 0; i <= n; i++) dot((x0 + ((x1 - x0) * i) / n) * size, (y0 + ((y1 - y0) * i) / n) * size, r, c);
    };
    // picture rows: the sheath at the bottom (y near 1), the points at the top
    line(0.5, 0.92, 0.5, 0.84, size * 0.022, [0.45, 0.36, 0.28]);
    line(0.49, 0.85, 0.36, 0.08, size * 0.012, [0.3, 0.42, 0.3]);
    line(0.51, 0.85, 0.66, 0.1, size * 0.012, [0.32, 0.44, 0.3]);
    return pic;
}

const bundle = (seedPicture: Picture): LeafSet => leafIntake(seedPicture, { length: 0.055, size: 128, unit: 'needle-bundle' });

test('a needle pair is stood on its sheath whichever way up its picture is', () => {
    for (const down of [true, false]) {
        const set = bundle(pair(256, down));
        expect(set.unit).toBe('needle-bundle');
        // the foot (where the two needles join) low in the square, the points high
        expect(set.base[1]).toBeLessThan(0.3);
        expect(set.tip[1]).toBeGreaterThan(0.7);
        expect(set.report.join('\n')).toContain('the end where the parts join');
    }
});

test('a shoot: a bottle brush of bundles all round it, longer than it is thick, the older ones standing wider', () => {
    const sets = [bundle(pair(256))];
    const rules = TUFTS.pine!;
    const spec = { lean: 0, age: rules.years, whorl: 0, fork: 0, side: 0, bare: 0.1 };
    const geo = buildTuft(sets, rules, spec, 7);
    const again = buildTuft(sets, rules, spec, 7);
    expect(geo.leaves.length).toBe(again.leaves.length);
    expect(geo.leaves[10]!.at).toEqual(again.leaves[10]!.at);
    // five years at about 9 cm, 250 bundles a metre, under half left on the oldest year: air between the needles
    expect(geo.leaves.length).toBeGreaterThan(50);
    expect(geo.leaves.length).toBeLessThan(90);
    const bare = spec.bare * rules.cardM;
    let toViewer = 0;
    let away = 0;
    const lean: number[][] = [[], [], []];
    for (const l of geo.leaves) {
        // on the shoot: near the axis, above the bare wood
        expect(Math.hypot(l.at[0], l.at[2])).toBeLessThan(0.05);
        expect(l.at[1]).toBeGreaterThan(bare - 0.005);
        expect(l.at[1]).toBeLessThan(bare + rules.years * rules.growthM * 1.3);
        if (l.along[2] > 0.15) toViewer++;
        if (l.along[2] < -0.15) away++;
        const third = Math.max(0, Math.min(2, Math.floor(((l.at[1] - bare) / (rules.years * rules.growthM)) * 3)));
        lean[third]!.push((Math.acos(Math.min(1, l.along[1])) * 180) / Math.PI);
    }
    // built in three dimensions: as many point at the viewer as away
    expect(toViewer).toBeGreaterThan(geo.leaves.length * 0.2);
    expect(away).toBeGreaterThan(geo.leaves.length * 0.2);
    const mean = (v: number[]): number => v.reduce((s, x) => s + x, 0) / v.length;
    // the lowest third is the oldest wood: its needles stand out from the shoot, this year's lie along it
    expect(mean(lean[0]!)).toBeGreaterThan(mean(lean[2]!) + 10);
    // a brush, not a ball: 20 to 42 cm of needled shoot (the oldest year thin), nine needle ends in ten within 6.5 cm of its axis
    const heights = geo.leaves.map((l) => l.at[1]);
    const long = Math.max(...heights) - Math.min(...heights);
    const out = geo.leaves.map((l) => Math.hypot(l.at[0] + l.along[0] * 0.055, l.at[2] + l.along[2] * 0.055)).sort((a, b) => a - b);
    const thick = out[Math.floor(out.length * 0.9)]! * 2;
    expect(long).toBeGreaterThan(0.2);
    expect(long).toBeLessThan(0.42);
    expect(thick).toBeGreaterThan(0.07);
    expect(thick).toBeLessThan(0.13);
    expect(long).toBeGreaterThan(thick * 1.8);
    // wood under the needles: the bare foot, and a bud at the end
    expect(geo.triangles.filter((t) => t.leaf < 0).length).toBeGreaterThan(20);
    expect(geo.footTriangles).toBeGreaterThan(0);
});

test('the pine sprites lie in the rectangles the generator names, nothing outside one and nothing where two overlap', () => {
    const sets = [bundle(pair(256)), bundle(pair(256, false))];
    const rules = TUFTS.pine!;
    const size = 1024;
    const atlas = tuftAtlas(sets, rules, { size, seed: 2 });
    // the generator's own list (read as data: if this fails because pine's sprites changed there, change TUFTS.pine)
    const species = JSON.parse(readFileSync(join(import.meta.dir, '..', '..', 'packages', 'trees', 'species.json'), 'utf8')) as {
        species: { pine: { materials: { sprites: { id: string; rect: number[]; base: number[]; weight: number; dry?: boolean }[] } } };
    };
    const wanted = species.species.pine.materials.sprites;
    expect(atlas.sprites.map((s) => s.id).sort()).toEqual(wanted.map((s) => s.id).sort());
    for (const w of wanted) {
        const s = atlas.sprites.find((x) => x.id === w.id)!;
        expect(s.rect).toEqual(w.rect as [number, number, number, number]);
        expect(s.base).toEqual(w.base as [number, number]);
        expect(s.weight).toBe(w.weight);
        expect(s.dry ?? false).toBe(w.dry ?? false);
        expect(s.leaves).toBeGreaterThan(50);
        // (a dead branch end has half its needles left)
        expect(s.cover).toBeGreaterThan(s.dry ? 0.02 : 0.04);
    }
    const alpha = atlas.albedo.ch[3]!;
    let outside = 0;
    let shared = 0;
    let opaque = 0;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (alpha.d[y * size + x]! < 0.3) continue;
            opaque++;
            const u = (x + 0.5) / size;
            const v = 1 - (y + 0.5) / size;
            const pad = 1.5 / size;
            let inside = 0;
            for (const s of wanted) if (u > s.rect[0]! - pad && u < s.rect[2]! + pad && v > s.rect[1]! - pad && v < s.rect[3]! + pad) inside++;
            if (inside === 0) outside++;
            // a pixel a clear step inside two rectangles belongs to neither
            let deep = 0;
            for (const s of wanted) if (u > s.rect[0]! + pad && u < s.rect[2]! - pad && v > s.rect[1]! + pad && v < s.rect[3]! - pad) deep++;
            if (deep > 1) shared++;
        }
    }
    expect(opaque).toBeGreaterThan(size * size * 0.01);
    expect(outside).toBe(0);
    expect(shared).toBe(0);
    // every branchlet stands on its foot: wood within a few pixels of the sprite's base (the foot of `spray` stands
    // in the strip `tuft-wide` also covers, 0.005 of the atlas high, and is cut there)
    for (const s of atlas.sprites) {
        const bx = Math.round(s.base[0] * size);
        const by = Math.round((1 - s.base[1]) * size);
        let found = '';
        for (let y = by - 14; y <= by + 1 && !found; y++) for (let x = bx - 6; x <= bx + 6; x++) if (alpha.d[y * size + x]! > 0.3) found = s.id;
        expect(found).toBe(s.id);
    }
    // shade from the mass: the occlusion never under the rules' inner value, the heart of a tuft darker than its
    // fringe, and light through the fringe only
    let low = 1;
    const heart = { n: 0, ao: 0 };
    const fringe = { n: 0, ao: 0 };
    for (let i = 0; i < size * size; i++) {
        if (alpha.d[i]! <= 0.5) continue;
        low = Math.min(low, atlas.ao.d[i]!);
        const through = 1 - atlas.thickness.d[i]!;
        const to = through > rules.through.most * 0.75 ? fringe : through < 0.05 ? heart : null;
        if (!to) continue;
        to.n++;
        to.ao += atlas.ao.d[i]!;
    }
    expect(low).toBeGreaterThan(rules.shade.inner - 0.02);
    expect(heart.n).toBeGreaterThan(500);
    expect(fringe.n).toBeGreaterThan(500);
    // (the stand-in bundle is one needle pair: a thin mass, so a small step; the real bundles give 0.34 against 1)
    expect(fringe.ao / fringe.n).toBeGreaterThan(heart.ao / heart.n + 0.1);
}, 120000);
