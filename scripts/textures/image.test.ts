import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { blur, decodeJpeg, decodePng, encodePng, type Picture, plane, resizePlane, stats } from './image';

const fixture = (name: string): Uint8Array => new Uint8Array(readFileSync(join(import.meta.dir, 'fixtures', name)));

const noisy = (w: number, h: number, seed: number): Float32Array => {
    const d = new Float32Array(w * h);
    let a = seed;
    for (let i = 0; i < d.length; i++) {
        a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
        d[i] = a / 4294967296;
    }
    return d;
};

test('a PNG comes back as it was written: 8 bit colour with alpha, 16 bit grey', () => {
    const w = 37;
    const h = 21;
    const pic: Picture = { w, h, ch: [0, 1, 2, 3].map((s) => ({ w, h, d: noisy(w, h, s + 1).map((v) => Math.round(v * 255) / 255) })) };
    const back = decodePng(encodePng(pic));
    expect(back.w).toBe(w);
    expect(back.ch.length).toBe(4);
    for (let c = 0; c < 4; c++) for (let i = 0; i < w * h; i++) expect(Math.abs(back.ch[c]!.d[i]! - pic.ch[c]!.d[i]!)).toBeLessThan(1e-6);

    const grey: Picture = { w, h, ch: [{ w, h, d: noisy(w, h, 9) }] };
    const back16 = decodePng(encodePng(grey, 16));
    let worst = 0;
    for (let i = 0; i < w * h; i++) worst = Math.max(worst, Math.abs(back16.ch[0]!.d[i]! - grey.ch[0]!.d[i]!));
    expect(worst).toBeLessThan(1 / 65535);
});

test('baseline JPEGs decode as a reference decoder decodes them', () => {
    for (const [name, mean, max] of [
        ['pattern-444', 0.6, 3],
        ['pattern-420', 1.5, 14], // chroma is brought to full size by another filter than the reference's
        ['pattern-grey', 0.6, 3],
    ] as const) {
        const mine = decodeJpeg(fixture(`${name}.jpg`));
        const ref = decodePng(fixture(`${name}.decoded.png`));
        expect([mine.w, mine.h]).toEqual([72, 56]);
        expect(mine.ch.length).toBe(ref.ch.length);
        let sum = 0;
        let worst = 0;
        let n = 0;
        for (let c = 0; c < mine.ch.length; c++) {
            for (let i = 0; i < mine.w * mine.h; i++) {
                const d = Math.abs(mine.ch[c]!.d[i]! - ref.ch[c]!.d[i]!) * 255;
                sum += d;
                worst = Math.max(worst, d);
                n++;
            }
        }
        expect(sum / n).toBeLessThan(mean);
        expect(worst).toBeLessThan(max);
    }
});

test('a progressive JPEG is refused with a message that says what to do', () => {
    const bytes = fixture('pattern-444.jpg').slice();
    // turn the frame marker SOF0 into SOF2
    for (let i = 0; i < bytes.length - 1; i++) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xc0) {
            bytes[i + 1] = 0xc2;
            break;
        }
    }
    expect(() => decodeJpeg(bytes)).toThrow(/progressive JPEG is not supported/);
});

test('resizing keeps a flat plane flat and averages going down; both blurs keep the mean and wrap', () => {
    const flat = resizePlane(plane(30, 20, 0.4), 13, 7);
    for (const v of flat.d) expect(Math.abs(v - 0.4)).toBeLessThan(1e-6);
    const checker = plane(8, 8);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) checker.d[y * 8 + x] = (x + y) & 1;
    for (const v of resizePlane(checker, 4, 4, true).d) expect(Math.abs(v - 0.5)).toBeLessThan(0.02);

    const p = { w: 64, h: 64, d: noisy(64, 64, 5) };
    for (const sigma of [1.2, 6]) {
        const b = blur(p, sigma, true);
        expect(Math.abs(stats(b).mean - stats(p).mean)).toBeLessThan(1e-4);
        expect(stats(b).std).toBeLessThan(stats(p).std * 0.6);
    }
    // an impulse at the corner of a tile spreads over all four corners
    const dot = plane(32, 32);
    dot.d[0] = 1;
    const spread = blur(dot, 3, true);
    expect(spread.d[31 * 32 + 31]!).toBeGreaterThan(0);
    expect(blur(dot, 3, false).d[31 * 32 + 31]!).toBe(0);
});
