import { expect, test } from 'bun:test';
import { barkColourChecks, colourChecks, crownChecks } from './check';
import { apart, atlasColour, type BarkColour, barkColour, crownColours, type FoliageColour, gainTo, gradeBark, hue, lab, minus, type RGB, tinted, toLinear, toSrgb, untinted, words } from './colour';
import { crownViews } from './crown';
import { type Picture, plane } from './image';
import { leafIntake } from './leaf';
import { SHEETS, sheet } from './sheets';
import { TUFTS, tuftAtlas } from './tuft';

const flat = (w: number, h: number, c: RGB, alpha?: number): Picture => ({
    w, h,
    ch: [plane(w, h, c[0] / 255), plane(w, h, c[1] / 255), plane(w, h, c[2] / 255), ...(alpha === undefined ? [] : [plane(w, h, alpha)])],
});
const paint = (pic: Picture, x0: number, y0: number, x1: number, y1: number, c: RGB, alpha?: number): void => {
    for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
            for (let k = 0; k < 3; k++) pic.ch[k]!.d[y * pic.w + x] = c[k]! / 255;
            if (alpha !== undefined) pic.ch[3]!.d[y * pic.w + x] = alpha;
        }
    }
};

// the two pines this was written for: the course's olive green and the blue-green that came out of the lab
const OLIVE: RGB = [39, 49, 26];
const TEAL: RGB = [75, 98, 80];
/** The pine's target as it was on 2026-12-13, which the renders below were measured against. The target in use is the sheet's own. */
const PINE: FoliageColour = { ...sheet('pine').colour!, albedo: [53, 68, 31], crown: { lit: [62, 64, 55], shaded: [20, 19, 13] }, lab: { preset: 'windswept', seed: 1 } };

test('colour distance: nothing between a colour and itself, little between near greens, much between olive and blue-green', () => {
    expect(lab([255, 255, 255])[0]).toBeCloseTo(100, 1);
    expect(lab([0, 0, 0])[0]).toBeCloseTo(0, 5);
    // a mid grey: L* 53.6, no chroma
    const grey = lab([128, 128, 128]);
    expect(grey[0]).toBeCloseTo(53.6, 0);
    expect(Math.hypot(grey[1], grey[2])).toBeLessThan(0.01);
    expect(apart(OLIVE, OLIVE)).toBe(0);
    expect(apart(OLIVE, [41, 51, 28])).toBeLessThan(2);
    expect(apart(OLIVE, TEAL)).toBeGreaterThan(14);
    expect(hue(OLIVE).hue).toBeGreaterThan(80);
    expect(hue(OLIVE).hue).toBeLessThan(100);
    expect(hue(TEAL).hue).toBeGreaterThan(125);
});

test('an atlas\' colour is the linear mean of its drawn pixels; blue tips are counted whatever the mean says', () => {
    const pic = flat(64, 64, [255, 0, 255], 0);
    paint(pic, 0, 0, 32, 64, OLIVE, 1);
    const whole = atlasColour(pic, OLIVE);
    expect(whole.drawn).toBeCloseTo(0.5, 5);
    expect(apart(whole.mean, OLIVE)).toBeLessThan(0.2);
    expect(whole.bluer).toBe(0);
    // a tenth of the needles pale blue-green, a strip of brown wood
    paint(pic, 0, 0, 32, 6, [150, 190, 175], 1);
    paint(pic, 0, 60, 32, 64, [90, 60, 40], 1);
    const tipped = atlasColour(pic, OLIVE);
    expect(tipped.bluer!).toBeGreaterThan(0.08);
    expect(tipped.bluer!).toBeLessThan(0.12);
    expect(tipped.redder!).toBeGreaterThan(0.04);
    // the mean is taken in linear light: half black, half white is 188, not 128
    const half = flat(2, 1, [0, 0, 0], 1);
    paint(half, 1, 0, 2, 1, [255, 255, 255], 1);
    expect(atlasColour(half).mean[0]).toBeCloseTo(187.5, 0);
    // the gain to a target, applied to the mean, gives the target
    const k = gainTo(OLIVE, TEAL);
    const moved = TEAL.map((v, i) => toSrgb(toLinear(v / 255) * k[i]!) * 255);
    expect(apart(moved as RGB, OLIVE)).toBeLessThan(0.1);
    expect(k[2]).toBeLessThan(k[0]); // blue comes down most
});

test('colour checks: no target warns, the target passes, the blue-green atlas fails on its mean and on its hue', () => {
    const olive = flat(32, 32, OLIVE, 1);
    const none = colourChecks(atlasColour(olive));
    expect(none.map((c) => c.verdict)).toEqual(['warn']);
    expect(none[0]!.note).toContain('no colour is stated');
    expect(colourChecks(atlasColour(flat(32, 32, PINE.albedo, 1), PINE.albedo), PINE).map((c) => c.verdict)).toEqual(['pass', 'pass']);
    const blue = colourChecks(atlasColour(flat(32, 32, TEAL, 1), PINE.albedo), PINE);
    expect(blue.map((c) => `${c.id} ${c.verdict}`)).toEqual(['foliage-colour fail', 'foliage-bluer fail']);
    // right in the mean, a fifth of it teal: the hue check alone tells
    const mixed = flat(40, 40, [34, 44, 18], 1);
    paint(mixed, 0, 0, 40, 8, [60, 92, 78], 1);
    const m = colourChecks(atlasColour(mixed, PINE.albedo), PINE);
    expect(m.find((c) => c.id === 'foliage-bluer')!.verdict).toBe('fail');
});

/** A tree against sky: a crown of two tones, a stem, ground. */
function scene(lit: RGB, shaded: RGB, sky: RGB = [150, 175, 225]): Picture {
    const pic = flat(200, 200, sky);
    paint(pic, 40, 30, 160, 80, lit);
    paint(pic, 40, 80, 160, 130, shaded);
    paint(pic, 94, 130, 106, 200, [120, 80, 50]);
    return pic;
}

test('the crown in a picture: lit and shaded foliage found between sky and wood, edges left out', () => {
    const c = crownColours(scene(PINE.crown.lit, PINE.crown.shaded), undefined, PINE.crown.lit);
    expect(apart(c.lit, PINE.crown.lit)).toBeLessThan(0.5);
    expect(apart(c.shaded, PINE.crown.shaded)).toBeLessThan(0.5);
    expect(c.foliage).toBeGreaterThan(0.2);
    expect(c.foliage).toBeLessThan(0.3);
    expect(c.bluer).toBe(0);
    // the lab's pale sky and a blue-green crown
    const cold = crownColours(scene([79, 94, 79], [49, 54, 49], [205, 210, 220]), undefined, PINE.crown.lit);
    expect(apart(cold.lit, [79, 94, 79])).toBeLessThan(0.5);
    // a box: only the lit band
    const band = crownColours(scene(PINE.crown.lit, PINE.crown.shaded), [40, 30, 160, 80]);
    expect(apart(band.shaded, PINE.crown.lit)).toBeLessThan(0.5);
    expect(() => crownColours(flat(100, 100, [150, 175, 225]))).toThrow('no crown');
});

test('crown checks: the blue-green crown fails; the target passes; a shade the lab\'s leaf alone lifts is named as the lab\'s', () => {
    const at = (lit: RGB, shaded: RGB) => crownColours(scene(lit, shaded, [205, 210, 220]), undefined, PINE.crown.lit);
    const dark = at([8, 8, 8], [4, 4, 4]);
    const verdicts = (r: ReturnType<typeof crownChecks>): string => r.checks.map((c) => `${c.id} ${c.verdict}`).join(', ');
    const good = crownChecks('pine/windswept', PINE, at(PINE.crown.lit, PINE.crown.shaded), at(PINE.crown.lit, PINE.crown.shaded), dark);
    expect(good.verdict).toBe('pass');
    // what the lab drew on 2026-12-13 before the atlas was graded
    const before = crownChecks('pine/windswept', PINE, at([79, 94, 79], [49, 54, 49]), at([80, 98, 79], [45, 51, 44]), at([55, 56, 56], [39, 39, 39]));
    expect(before.verdict).toBe('fail');
    expect(verdicts(before)).toContain('crown-lit fail');
    expect(verdicts(before)).toContain('crown-shaded fail');
    // the atlas right, the lab's leaf mirroring the sky: lit passes, the shade fails and the note says whose it is
    const veiled = crownChecks('pine/windswept', PINE, at([62, 67, 57], [38, 40, 36]), at([64, 71, 55], [36, 39, 30]), at([52, 53, 53], [33, 33, 33]));
    expect(verdicts(veiled)).toContain('crown-lit pass');
    expect(veiled.verdict).toBe('warn');
    const shade = veiled.checks.find((c) => c.id === 'crown-shaded')!;
    expect(shade.verdict).toBe('warn');
    expect(shade.note).toContain('painted black');
    expect(shade.note).toContain('leafSheen');
    expect(veiled.checks.find((c) => c.id === 'lab-adds')!.verdict).toBe('warn');
});

test('a leaf tint: the atlas is lighter by it, and a lab that tints the leaves on its own fails the crown', () => {
    // no tint: the atlas' mean is the foliage's colour
    expect(untinted(PINE.albedo)).toEqual(PINE.albedo);
    // the tint a lab player had by default until 2026-12-13: through it an atlas has to be 63, 81, 39 for these needles
    const through = untinted(PINE.albedo, [0.86, 0.86, 0.84]);
    expect(apart(through, [63, 81, 39])).toBeLessThan(0.6);
    const back = through.map((v, i) => toSrgb(toLinear(v / 255) * toLinear([0.86, 0.86, 0.84][i]!)) * 255) as RGB;
    expect(apart(back, PINE.albedo)).toBeLessThan(0.2);
    const at = (lit: RGB, shaded: RGB) => crownColours(scene(lit, shaded, [205, 210, 220]), undefined, PINE.crown.lit);
    const good = at(PINE.crown.lit, PINE.crown.shaded);
    const dark = at([8, 8, 8], [4, 4, 4]);
    const tint = (t?: { lab?: RGB; species?: RGB }) => crownChecks('pine/windswept', PINE, good, good, dark, t).checks.find((c) => c.id === 'lab-tint');
    expect(tint()).toBeUndefined();
    expect(tint({ lab: [1, 1, 1] })!.verdict).toBe('pass');
    expect(tint({ lab: [0.86, 0.86, 0.84] })!.verdict).toBe('fail');
    expect(crownChecks('pine/windswept', PINE, good, good, dark, { lab: [0.86, 0.86, 0.84] }).verdict).toBe('fail');
    expect(tint({ lab: [0.9, 0.86, 0.4], species: [0.9, 0.86, 0.4] })!.verdict).toBe('pass');
    expect(tint({})!.verdict).toBe('warn');
});

test('a render with the black render taken away shows the atlas\' own light', () => {
    const lit = scene([65, 71, 61], [44, 46, 42], [205, 210, 220]);
    const black = scene([40, 40, 40], [40, 40, 40], [205, 210, 220]);
    const own = crownColours(minus(lit, black));
    const want = (c: RGB): RGB => c.map((v) => toSrgb(toLinear(v / 255) - toLinear(40 / 255)) * 255) as RGB;
    expect(apart(own.lit, want([65, 71, 61]))).toBeLessThan(0.5);
    expect(apart(own.shaded, want([44, 46, 42]))).toBeLessThan(0.5);
    // sky and wood are left as they were
    expect(minus(lit, black).ch[2]!.d[0]).toBeCloseTo(220 / 255, 5);
});

test('every stated colour is whole, and its lab tree is one the generator has', () => {
    const species = (require('../../packages/trees/species.json') as { species: Record<string, { presets?: Record<string, unknown> }> }).species;
    const stated = SHEETS.filter((s) => s.colour);
    expect(stated.map((s) => s.id)).toContain('pine');
    for (const s of stated) {
        const c = s.colour as FoliageColour;
        for (const rgb of [c.albedo, c.crown.lit, c.crown.shaded]) for (const v of rgb) expect(v >= 0 && v <= 255).toBe(true);
        // lit lighter than shaded, and the atlas a leaf's colour, not a white or a black
        expect(lab(c.crown.lit)[0]).toBeGreaterThan(lab(c.crown.shaded)[0] + 5);
        expect(lab(c.albedo)[0]).toBeGreaterThan(8);
        expect(lab(c.albedo)[0]).toBeLessThan(70);
        expect(c.from.length).toBeGreaterThan(40);
        expect(Object.keys(species[s.id]?.presets ?? {})).toContain(c.lab.preset);
    }
    // the views: the crown from the ground, the sun behind the left shoulder (the lab's sun bears 0.643, -0.766)
    const v = crownViews(14);
    expect(v.crown.eye[1]).toBe(1.7);
    const toSun = v.crown.eye[0]! * 0.643 + v.crown.eye[2]! * -0.766;
    expect(toSun / Math.hypot(v.crown.eye[0]!, v.crown.eye[2]!)).toBeCloseTo(Math.SQRT1_2, 2);
    expect(Math.hypot(v.bough.eye[0]! - v.bough.at[0]!, v.bough.eye[2]! - v.bough.at[2]!)).toBeCloseTo(3.8, 1);
});

/** A drawn needle pair on white, blue-green as a generated picture gives it. */
function pair(size: number): Picture {
    const pic: Picture = { w: size, h: size, ch: [plane(size, size, 1), plane(size, size, 1), plane(size, size, 1)] };
    const line = (x0: number, y0: number, x1: number, y1: number, r: number, c: [number, number, number]): void => {
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * size * 2);
        for (let i = 0; i <= n; i++) {
            const cx = (x0 + ((x1 - x0) * i) / n) * size;
            const cy = (y0 + ((y1 - y0) * i) / n) * size;
            for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (x >= 0 && y >= 0 && x < size && y < size && Math.hypot(x - cx, y - cy) <= r) for (let k = 0; k < 3; k++) pic.ch[k]!.d[y * size + x] = c[k]!;
        }
    };
    line(0.5, 0.92, 0.5, 0.84, size * 0.022, [0.45, 0.36, 0.28]);
    line(0.49, 0.85, 0.36, 0.08, size * 0.012, [0.3, 0.42, 0.36]);
    line(0.51, 0.85, 0.66, 0.1, size * 0.012, [0.32, 0.44, 0.38]);
    return pic;
}

test('a tuft atlas is graded to the species\' colour by its living needles, whatever colour the bundle pictures have', () => {
    const sets = [leafIntake(pair(256), { length: 0.055, size: 128, unit: 'needle-bundle' })];
    const plain = tuftAtlas(sets, TUFTS.pine!, { size: 512, seed: 2 });
    expect(plain.gain).toEqual([1, 1, 1]);
    // the picture's own blue-green: off the target, and the check says so
    const own = atlasColour(plain.albedo, PINE.albedo);
    expect(apart(own.mean, PINE.albedo)).toBeGreaterThan(6);
    expect(colourChecks(own, PINE)[0]!.verdict).toBe('fail');
    // the target is the living needles': dry needles, dead branch ends and wood keep their own colours
    const wood = { colour: PINE.albedo, newColour: PINE.albedo };
    const living = { ...TUFTS.pine!, dry: { ...TUFTS.pine!.dry, share: [] }, sprites: TUFTS.pine!.sprites.filter((s) => !s.dry), twig: { ...TUFTS.pine!.twig, ...wood }, bud: { ...TUFTS.pine!.bud, colour: PINE.albedo } };
    const alone = atlasColour(tuftAtlas(sets, living, { size: 1024, seed: 2, colour: PINE.albedo }).albedo, PINE.albedo);
    expect(apart(alone.mean, PINE.albedo)).toBeLessThan(1.5);
    expect(colourChecks(alone, PINE).map((c) => c.verdict)).toEqual(['pass', 'pass']);
    const graded = tuftAtlas(sets, TUFTS.pine!, { size: 512, seed: 2, colour: PINE.albedo });
    // blue comes down most, and the drawing is the same: only the colour moved
    expect(graded.gain[2]).toBeLessThan(graded.gain[0]);
    expect(graded.report.join('\n')).toContain(`graded to the species' target ${words(PINE.albedo)}`);
    let moved = 0;
    for (let i = 0; i < plain.albedo.ch[3]!.d.length; i++) if (plain.albedo.ch[3]!.d[i] !== graded.albedo.ch[3]!.d[i]) moved++;
    expect(moved).toBe(0);
}, 120000);

test('a bark is graded to its species\' colour and contrast; a pale bark with grey cracks fails both checks, and nothing is held without a target', () => {
    const target: BarkColour = { albedo: [40, 37, 36], contrast: 34, from: 'a test' };
    // a pale generated bark: light grey scales, cracks that are only a little darker
    const pale = flat(64, 64, [150, 143, 135]);
    for (let k = 0; k < 8; k++) paint(pale, k * 8, 0, k * 8 + 1, 64, [95, 88, 80]);
    for (let k = 0; k < 4; k++) paint(pale, 0, k * 16 + 5, 64, k * 16 + 6, [70, 62, 55]);
    for (let k = 0; k < 8; k++) paint(pale, k * 8 + 3, 0, k * 8 + 6, 64, [185, 180, 172]);
    const before = barkColour(pale);
    expect(before.contrast).toBeLessThan(8);
    const failed = barkColourChecks(before, target);
    expect(failed.map((c) => c.id)).toEqual(['bark-colour', 'bark-contrast']);
    expect(failed.map((c) => c.verdict)).toEqual(['fail', 'fail']);
    expect(failed[1]!.note).toContain('pale and flat');

    const graded = gradeBark(pale, target);
    const after = barkColour(graded.albedo);
    expect(apart(after.mean, target.albedo)).toBeLessThan(1);
    expect(after.contrast / target.contrast).toBeGreaterThan(0.8);
    expect(after.contrast / target.contrast).toBeLessThan(1.25);
    expect(graded.power).toBeGreaterThan(1);
    // the cracks stay the darkest part and the scales the lightest: the grade moves no pixel past another
    const at = (p: Picture, x: number, y: number): number => p.ch[1]!.d[y * p.w + x]!;
    expect(at(graded.albedo, 0, 5)).toBeLessThan(at(graded.albedo, 1, 0));
    expect(at(graded.albedo, 1, 0)).toBeLessThan(at(graded.albedo, 4, 0));
    expect(barkColourChecks(after, target).every((c) => c.verdict === 'pass')).toBe(true);

    // the right mean with the cracks left grey still fails: the mean alone does not hold a bark
    const flatBark = gradeBark(pale, { albedo: target.albedo });
    expect(flatBark.power).toBe(1);
    const flatChecks = barkColourChecks(barkColour(flatBark.albedo), target);
    expect(flatChecks[0]!.verdict).toBe('pass');
    expect(flatChecks[1]!.verdict).toBe('fail');

    // a species that tints its bark: the albedo is lighter by the tint, and passes under it only
    const tint: RGB = [0.5, 0.5, 0.5];
    const lighter = barkColour(gradeBark(pale, { albedo: untinted(target.albedo, tint), contrast: 34 }).albedo);
    expect(apart(tinted(lighter.mean, tint), target.albedo)).toBeLessThan(1);
    expect(barkColourChecks(lighter, target, tint)[0]!.verdict).toBe('pass');
    expect(barkColourChecks(lighter, target)[0]!.verdict).toBe('fail');

    // no target: a warning that says which pieces have one, when the run named none
    const none = barkColourChecks(before, undefined, undefined, ['pine/bark-lower', 'pine/bark-young']);
    expect(none).toHaveLength(1);
    expect(none[0]!.verdict).toBe('warn');
    expect(none[0]!.note).toContain('pine/bark-young');
    // a colour given without a contrast holds the mean only
    expect(barkColourChecks(barkColour(flatBark.albedo), { ...target, contrast: 0 }).map((c) => c.id)).toEqual(['bark-colour']);
});

test('every stated bark colour is whole and names bark pieces its sheet has', () => {
    const stated = SHEETS.filter((s) => s.barkColour);
    expect(stated.map((s) => s.id)).toContain('pine');
    for (const s of stated) {
        const c = s.barkColour!;
        for (const v of c.albedo) expect(v >= 0 && v <= 255).toBe(true);
        expect(c.contrast).toBeGreaterThan(1);
        expect(c.from.length).toBeGreaterThan(40);
        expect(c.pieces.length).toBeGreaterThan(0);
        for (const p of c.pieces) expect(s.bark.map((b) => b.id)).toContain(p);
    }
});
