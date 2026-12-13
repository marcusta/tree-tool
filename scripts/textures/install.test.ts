import { expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BarkSet } from './bark';
import { decodeJpeg, encodeJpeg, type Picture, plane, readPicture, writePng } from './image';
import { installBarkSet, installLab, trunkPicture } from './install';

test('a JPEG written here reads back as the same picture, colour and grey, at a size that is not whole blocks', () => {
    const w = 70;
    const h = 45;
    const pic: Picture = { w, h, ch: [plane(w, h), plane(w, h), plane(w, h)] };
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            pic.ch[0]!.d[y * w + x] = x / w;
            pic.ch[1]!.d[y * w + x] = y / h;
            pic.ch[2]!.d[y * w + x] = 0.5 + 0.4 * Math.sin(x * 0.4) * Math.cos(y * 0.3);
        }
    }
    const back = decodeJpeg(encodeJpeg(pic, 95));
    expect([back.w, back.h, back.ch.length]).toEqual([w, h, 3]);
    let err = 0;
    for (let c = 0; c < 3; c++) for (let i = 0; i < w * h; i++) err += Math.abs(back.ch[c]!.d[i]! - pic.ch[c]!.d[i]!);
    expect(err / (3 * w * h)).toBeLessThan(0.012);
    const grey = decodeJpeg(encodeJpeg({ w, h, ch: [pic.ch[2]!] }, 95));
    expect(grey.ch.length).toBe(1);
    let e2 = 0;
    for (let i = 0; i < w * h; i++) e2 += Math.abs(grey.ch[0]!.d[i]! - pic.ch[2]!.d[i]!);
    expect(e2 / (w * h)).toBeLessThan(0.012);
});

/** A bark set of one colour; `ridge` puts a slope to the right on its left half and a crack down its middle. */
function flatSet(size: number, metres: number, colour: [number, number, number], slope = 0): BarkSet {
    const nz = 1 / Math.hypot(slope, 1);
    const height = plane(size, size, 0.004);
    for (let y = 0; y < size; y++) for (let x = Math.floor(size * 0.45); x < size * 0.55; x++) height.d[y * size + x] = -0.004;
    return {
        px: [size, size],
        metres: [metres, metres],
        albedo: { w: size, h: size, ch: colour.map((c) => plane(size, size, c)) },
        normal: { w: size, h: size, ch: [plane(size, size, -slope * nz * 0.5 + 0.5), plane(size, size, 0.5), plane(size, size, nz * 0.5 + 0.5)] },
        height,
        ao: plane(size, size, 0.9),
        roughness: plane(size, size, 0.8),
    };
}

test('a trunk picture: the lower bark from the foot, the upper bark above, closed round the stem, slopes kept true', () => {
    const lower = flatSet(64, 0.5, [0.4, 0.3, 0.25], 0.3);
    const upper = flatSet(64, 0.5, [0.8, 0.5, 0.2]);
    const S = 256;
    const t = trunkPicture(lower, { across: 1.1, up: 16, stretch: 2, size: S, upper: { set: upper, from: 0.3, full: 0.45, stretch: 1.5 } });
    const red = t.albedo.ch[0]!;
    // the foot is the bottom of the picture
    expect(red.d[(S - 2) * S + 10]).toBeCloseTo(0.4, 2);
    expect(red.d[Math.round(S * 0.8) * S + 10]).toBeCloseTo(0.4, 2);
    expect(red.d[2 * S + 10]).toBeCloseTo(0.8, 2);
    expect(red.d[Math.round(S * 0.5) * S + 10]).toBeCloseTo(0.8, 2);
    // between the two the upper bark shows in the cracks first
    const row = Math.round(S * (1 - 0.36));
    const crack = red.d[row * S + Math.round(S * 0.25)]!;
    const plate = red.d[row * S + Math.round(S * 0.05)]!;
    expect(crack).toBeGreaterThan(plate + 0.05);
    // two tiles across: the picture closes round the stem and repeats at half its width
    for (const y of [5, 100, 200]) for (const x of [0, 17, 90]) expect(red.d[y * S + x]).toBeCloseTo(red.d[y * S + x + S / 2]!, 5);
    // 1.1 m across for two 0.5 m tiles: the bark is drawn at 110 %, so its slope is 1 / 1.1 of what it was
    const i = (S - 3) * S + 10;
    const nx = t.normal.ch[0]!.d[i]! * 2 - 1;
    const nz = t.normal.ch[2]!.d[i]! * 2 - 1;
    expect(-nx / nz).toBeCloseTo(0.3 / 1.1, 2);
    expect(t.metres).toEqual([1.1, 16]);
    expect(t.report.join('\n')).toContain('2 tiles across at 110 %');
});

test('the lab gets its six pictures by name, and the four it takes when they are there', () => {
    const dir = mkdtempSync(join(tmpdir(), 'install-'));
    try {
        const atlas = join(dir, 'atlas');
        const S = 32;
        const grey = (v: number): Picture => ({ w: S, h: S, ch: [plane(S, S, v)] });
        const rgb = (v: number, n = 3): Picture => ({ w: S, h: S, ch: Array.from({ length: n }, () => plane(S, S, v)) });
        mkdirSync(atlas);
        writePng(join(atlas, 'albedo.png'), rgb(0.5, 4));
        writePng(join(atlas, 'normal.png'), rgb(0.5));
        writePng(join(atlas, 'roughness.png'), grey(0.6));
        writePng(join(atlas, 'ao.png'), grey(0.7));
        writePng(join(atlas, 'thickness.png'), grey(0.8));
        writeFileSync(join(atlas, 'atlas.json'), JSON.stringify({ sprites: [{ id: 'a', rect: [0, 0, 1, 1], base: [0.5, 0], weight: 1 }] }));
        const files = installLab(join(dir, 'models'), { id: 'pine', atlas, bark: flatSet(64, 0.5, [0.4, 0.3, 0.25]), about: { license: 'CC0-1.0' } });
        for (const tail of ['.png', '-normal.png', '-rough.png', '-bark.jpg', '-bark-normal.jpg', '-bark-rough.png', '-ao.png', '-trans.png', '-bark-ao.jpg', '-bark-height.png', '.json']) {
            expect(files).toContain(`pine${tail}`);
            expect(existsSync(join(dir, 'models', 'pine', `pine${tail}`))).toBe(true);
        }
        expect(readPicture(join(dir, 'models', 'pine', 'pine.png')).ch.length).toBe(4);
        // translucency is what the thickness leaves
        expect(readPicture(join(dir, 'models', 'pine', 'pine-trans.png')).ch[0]!.d[0]).toBeCloseTo(0.2, 2);
        const bark = readPicture(join(dir, 'models', 'pine', 'pine-bark.jpg'));
        expect([bark.w, bark.h, bark.ch.length]).toEqual([64, 64, 3]);
        expect(bark.ch[0]!.d[100]).toBeCloseTo(0.4, 1);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a named bark set goes in beside the default bark, which stays; the species\' json lists it; a name that is one of the default\'s files is refused', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bark-set-'));
    try {
        const atlas = join(dir, 'atlas');
        mkdirSync(atlas, { recursive: true });
        const grey = (v: number): Picture => ({ w: 16, h: 16, ch: [plane(16, 16, v)] });
        writePng(join(atlas, 'albedo.png'), { w: 16, h: 16, ch: [plane(16, 16, 0.2), plane(16, 16, 0.4), plane(16, 16, 0.1), plane(16, 16, 1)] });
        writePng(join(atlas, 'normal.png'), { w: 16, h: 16, ch: [plane(16, 16, 0.5), plane(16, 16, 0.5), plane(16, 16, 1)] });
        writePng(join(atlas, 'roughness.png'), grey(0.6));
        writeFileSync(join(atlas, 'atlas.json'), JSON.stringify({ sprites: [] }));
        const models = join(dir, 'models');
        const young = flatSet(64, 0.875, [0.16, 0.15, 0.14], 0.01);
        // nothing to add a set to yet
        expect(() => installBarkSet(models, { id: 'pine', set: 'young', bark: young, about: {} })).toThrow('install the species first');
        installLab(models, { id: 'pine', atlas, bark: flatSet(64, 0.5, [0.4, 0.3, 0.25]), about: { license: 'CC0-1.0' } });
        const at = (f: string): string => join(models, 'pine', f);
        const before = readFileSync(at('pine-bark.jpg'));
        for (const taken of ['normal', 'rough', 'ao', 'height', 'Young', 'a b', '']) expect(() => installBarkSet(models, { id: 'pine', set: taken, bark: young, about: {} })).toThrow('bark set\'s name');

        const files = installBarkSet(models, { id: 'pine', set: 'young', bark: young, about: { set: 'pine bark-young', license: 'CC0 1.0' } });
        expect(files).toEqual(['pine-bark-young.jpg', 'pine-bark-young-normal.jpg', 'pine-bark-young-rough.png', 'pine-bark-young-ao.jpg', 'pine-bark-young-height.png', 'pine.json']);
        for (const f of files) expect(existsSync(at(f))).toBe(true);
        // the default bark is the same bytes, and the set is its own picture
        expect(readFileSync(at('pine-bark.jpg')).equals(before)).toBe(true);
        expect(readPicture(at('pine-bark-young.jpg')).ch[0]!.d[100]).toBeCloseTo(0.16, 1);
        const json = JSON.parse(readFileSync(at('pine.json'), 'utf8'));
        expect(json.license).toBe('CC0-1.0');
        expect(json.barkHeightMetres).toHaveLength(2);
        expect(json.barkSets.young.set).toBe('pine bark-young');
        expect(json.barkSets.young.files).toHaveLength(5);
        expect(json.barkSets.young.heightMetres[1]).toBeGreaterThan(json.barkSets.young.heightMetres[0]);
        // a second set leaves the first listed
        installBarkSet(models, { id: 'pine', set: 'old', bark: young, about: {} });
        expect(Object.keys(JSON.parse(readFileSync(at('pine.json'), 'utf8')).barkSets)).toEqual(['young', 'old']);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
