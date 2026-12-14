// The colour of foliage: what a species' crown must show, and the measures that hold an atlas and a render to it.
//
// A species sheet states the target (sheets.ts `colour`): the foliage's base colour (the atlas' mean under the
// species' leaf tint), and the crown as a picture shows it, its lit and its shaded part. Three things are measured against it:
//   - an atlas' drawn pixels (`atlasColour`): at the atlas' build and again at install;
//   - a picture of the tree against sky (`crownColours`): the tree lab's render (crown.ts) and the reference picture;
//   - how far two colours are apart (`apart`): CIE L*a*b* distance, where 2 is about the least the eye tells side by
//     side and 10 is two colours nobody takes for the same.
//
// Why a target is needed: a picture of one needle pair on white paper has the needle's form and its markings, and a
// colour that is the studio's. Without a target the atlas took its mean from a generated reference picture, and the
// pine came out blue-green.

import { type Picture, plane } from './image';

export type RGB = [number, number, number];

/** A species' foliage colour (sheets.ts). Colours are sRGB, 0 to 255. */
export interface FoliageColour {
    /**
     * The foliage's base colour: the atlas' mean (its drawn pixels, in linear light) times the species' `leafTint` in
     * the generator's species.json. A species that states no tint is drawn with the atlas as it is, and this is the
     * atlas' mean. Tufts are graded to it (`untinted`).
     */
    albedo: RGB;
    /** The crown in a picture under a high sun: the lightest 30 % of its foliage and the darkest 30 %. */
    crown: { lit: RGB; shaded: RGB };
    /** The tree the lab draws to check the crown: a preset of the generator's species of the same id, and a seed. */
    lab: { preset: string; seed: number };
    /** Where the numbers come from, in words. */
    from: string;
}

export const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
export const toSrgb = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

const linear = (c: RGB): RGB => [toLinear(c[0] / 255), toLinear(c[1] / 255), toLinear(c[2] / 255)];
const code = (l: number[]): RGB => [Math.round(toSrgb(l[0]!) * 2550) / 10, Math.round(toSrgb(l[1]!) * 2550) / 10, Math.round(toSrgb(l[2]!) * 2550) / 10];

/**
 * What an atlas' mean must be for the foliage to have `albedo` under a tint. A tint is a Unity material colour: sRGB
 * values, 0 to 1, multiplied in linear light.
 */
export function untinted(albedo: RGB, tint?: RGB): RGB {
    if (!tint) return albedo;
    const l = linear(albedo);
    return code([l[0] / toLinear(tint[0]), l[1] / toLinear(tint[1]), l[2] / toLinear(tint[2])]);
}

/** A picture's mean as a material shows it under a tint: the other way from `untinted`. */
export function tinted(mean: RGB, tint?: RGB): RGB {
    if (!tint) return mean;
    const l = linear(mean);
    return code([l[0] * toLinear(tint[0]), l[1] * toLinear(tint[1]), l[2] * toLinear(tint[2])]);
}

/** CIE L*a*b* (D65) of an sRGB colour. */
export function lab(c: RGB): RGB {
    const [r, g, b] = linear(c);
    const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
    const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
    const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** How far two colours are apart (CIE76): 2 is about the least seen side by side, 10 is plainly another colour. */
export function apart(a: RGB, b: RGB): number {
    const p = lab(a);
    const q = lab(b);
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Hue in degrees (red 0, yellow 60, green 120, cyan 180, blue 240) and saturation, 0 to 1. */
export function hue(c: RGB): { hue: number; saturation: number } {
    const max = Math.max(...c);
    const min = Math.min(...c);
    const d = max - min;
    if (d <= 0) return { hue: 0, saturation: 0 };
    let h = max === c[0] ? ((c[1] - c[2]) / d) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    h *= 60;
    return { hue: h < 0 ? h + 360 : h, saturation: d / max };
}

const hueGap = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

export interface AtlasColour {
    /** The mean of the drawn pixels (alpha from 0.5), taken in linear light, as sRGB. */
    mean: RGB;
    linear: RGB;
    /** The share of the picture that is drawn. */
    drawn: number;
    /**
     * With a target: the share of the drawn, coloured pixels whose hue lies more than 40 degrees to the blue side of
     * it (a pale blue tip, a teal needle), and to the red side (wood, buds, a dead needle).
     */
    bluer?: number;
    redder?: number;
}

/**
 * The colour of an atlas' drawn pixels; `target` adds how many of them lie off its hue. `without` are rectangles of
 * the atlas (u0, v0, u1, v1, origin bottom left) to leave out: the sprites of dead foliage, which has its own colour.
 */
export function atlasColour(albedo: Picture, target?: RGB, without: readonly (readonly number[])[] = []): AtlasColour {
    const a = albedo.ch[3]?.d;
    const [r, g, b] = [albedo.ch[0]!.d, albedo.ch[1]!.d, albedo.ch[2]!.d];
    const want = target ? hue(target).hue : 0;
    let n = 0;
    let coloured = 0;
    let bluer = 0;
    let redder = 0;
    const sum = [0, 0, 0];
    for (let i = 0; i < r.length; i++) {
        if (a && a[i]! < 0.5) continue;
        if (without.length) {
            const u = ((i % albedo.w) + 0.5) / albedo.w, v = 1 - (Math.floor(i / albedo.w) + 0.5) / albedo.h;
            if (without.some((k) => u > k[0]! && u < k[2]! && v > k[1]! && v < k[3]!)) continue;
        }
        n++;
        sum[0]! += toLinear(r[i]!);
        sum[1]! += toLinear(g[i]!);
        sum[2]! += toLinear(b[i]!);
        if (!target) continue;
        const h = hue([r[i]!, g[i]!, b[i]!]);
        if (h.saturation < 0.12) continue;
        coloured++;
        if (hueGap(h.hue, want) <= 40) continue;
        // which side: towards blue is a larger hue angle for a green or yellow-green target
        if ((h.hue - want + 360) % 360 < 180) bluer++;
        else redder++;
    }
    const lin: RGB = n ? [sum[0]! / n, sum[1]! / n, sum[2]! / n] : [0, 0, 0];
    return {
        mean: code(lin),
        linear: lin,
        drawn: n / r.length,
        ...(target ? { bluer: coloured ? bluer / coloured : 0, redder: coloured ? redder / coloured : 0 } : {}),
    };
}

/** The gain (linear, per channel) that moves an atlas' drawn mean to the target. */
export function gainTo(target: RGB, mean: RGB): RGB {
    const t = linear(target);
    const m = linear(mean);
    return [t[0] / Math.max(1e-6, m[0]), t[1] / Math.max(1e-6, m[1]), t[2] / Math.max(1e-6, m[2])];
}

export interface CrownColours {
    /** The share of the picture taken as foliage. */
    foliage: number;
    lit: RGB;
    shaded: RGB;
    all: RGB;
    /** With `hueOf`: the share of the coloured foliage pixels more than 40 degrees to the blue side of its hue. */
    bluer: number;
}

/**
 * The crown's colours in a picture of a tree against sky. Foliage is what is neither sky (blue well over red, or
 * light) nor wood (red over green), two pixels in from that region's edge, so that no pixel mixed with sky counts.
 * Lit is the mean of its lightest 30 %, shaded of its darkest 30 %, in linear light. `box` is x0, y0, x1, y1 in
 * pixels from the top left; `hueOf` is the colour whose hue `bluer` is counted against.
 */
export function crownColours(pic: Picture, box?: [number, number, number, number], hueOf?: RGB): CrownColours {
    const [x0, y0, x1, y1] = box ?? [0, 0, pic.w, pic.h];
    const w = x1 - x0;
    const h = y1 - y0;
    const at = (x: number, y: number): number => (y0 + y) * pic.w + x0 + x;
    const [R, G, B] = [pic.ch[0]!.d, pic.ch[1]!.d, pic.ch[2]!.d];
    const is = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = at(x, y);
            const r = R[i]! * 255;
            const g = G[i]! * 255;
            const b = B[i]! * 255;
            const sky = b > r + 28 && b > g + 12 && b > 110;
            const light = (r + g + b) / 3 > 170;
            const wood = r > g + 4;
            is[y * w + x] = sky || light || wood ? 0 : 1;
        }
    }
    const lum: number[] = [];
    const px: number[] = [];
    const want = hueOf ? hue(hueOf).hue : 0;
    let coloured = 0;
    let bluer = 0;
    for (let y = 2; y < h - 2; y++) {
        for (let x = 2; x < w - 2; x++) {
            let whole = 1;
            for (let dy = -2; dy <= 2 && whole; dy++) for (let dx = -2; dx <= 2; dx++) if (!is[(y + dy) * w + x + dx]) { whole = 0; break; }
            if (!whole) continue;
            const i = at(x, y);
            const l: RGB = [toLinear(R[i]!), toLinear(G[i]!), toLinear(B[i]!)];
            lum.push(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]);
            px.push(l[0], l[1], l[2]);
            if (!hueOf) continue;
            const c = hue([R[i]!, G[i]!, B[i]!]);
            if (c.saturation < 0.12) continue;
            coloured++;
            if (hueGap(c.hue, want) > 40 && (c.hue - want + 360) % 360 < 180) bluer++;
        }
    }
    const n = lum.length;
    if (n < 200) throw new Error(`the picture shows no crown to measure (${n} foliage pixels): a tree against sky is needed`);
    const sorted = Float64Array.from(lum).sort();
    const low = sorted[Math.floor(n * 0.3)]!;
    const high = sorted[Math.floor(n * 0.7)]!;
    const mean = (keep: (l: number) => boolean): RGB => {
        const s = [0, 0, 0];
        let k = 0;
        for (let i = 0; i < n; i++) {
            if (!keep(lum[i]!)) continue;
            k++;
            s[0]! += px[i * 3]!;
            s[1]! += px[i * 3 + 1]!;
            s[2]! += px[i * 3 + 2]!;
        }
        return code([s[0]! / Math.max(1, k), s[1]! / Math.max(1, k), s[2]! / Math.max(1, k)]);
    };
    return { foliage: n / (w * h), lit: mean((l) => l >= high), shaded: mean((l) => l <= low), all: mean(() => true), bluer: coloured ? bluer / coloured : 0 };
}

/** A picture's foliage with another render of the same view taken away, in linear light (crown.ts: the same tree drawn with a black atlas). */
export function minus(pic: Picture, other: Picture): Picture {
    if (pic.w !== other.w || pic.h !== other.h) throw new Error('the two pictures are not the same size');
    const out: Picture = { w: pic.w, h: pic.h, ch: [0, 1, 2].map((k) => ({ w: pic.w, h: pic.h, d: Float32Array.from(pic.ch[k]!.d) })) };
    const [r, g, b] = [other.ch[0]!.d, other.ch[1]!.d, other.ch[2]!.d];
    for (let i = 0; i < r.length; i++) {
        // foliage in the black render: dark and grey
        const grey = Math.abs(r[i]! - g[i]!) < 0.055 && Math.abs(g[i]! - b[i]!) < 0.055 && (r[i]! + g[i]! + b[i]!) / 3 < 0.47;
        if (!grey) continue;
        for (let k = 0; k < 3; k++) out.ch[k]!.d[i] = toSrgb(toLinear(pic.ch[k]!.d[i]!) - toLinear(other.ch[k]!.d[i]!));
    }
    return out;
}

export const words = (c: RGB): string => `${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}`;

/** A bark's colour (sheets.ts BarkPiece `colour`). Colours are sRGB, 0 to 255. */
export interface BarkColour {
    /**
     * The bark's base colour: the albedo's mean (in linear light) times the species' `barkLook.tint` in the
     * generator's species.json. A species that states no tint, or white, is drawn with the albedo as it is.
     */
    albedo: RGB;
    /**
     * How far the bark's light parts lie from its dark ones: the albedo's luminance at its 95th percentile over that
     * at its 5th (linear light). The fissures' darkness is in this number: the shader shades no crack by the sun.
     */
    contrast: number;
    /** Where the numbers come from, in words. */
    from: string;
}

export interface BarkMeasure {
    /** The mean, taken in linear light, as sRGB. */
    mean: RGB;
    /** Luminance (linear) at the 5th and the 95th percentile, and the second over the first. */
    p5: number;
    p95: number;
    contrast: number;
}

const lumOf = (r: number, g: number, b: number): number => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** The colour of a bark's albedo: its mean and how far its light parts lie from its dark ones. */
export function barkColour(albedo: Picture): BarkMeasure {
    const [r, g, b] = [albedo.ch[0]!.d, albedo.ch[1]!.d, albedo.ch[2]!.d];
    const n = r.length;
    const sum = [0, 0, 0];
    const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        sum[0]! += toLinear(r[i]!);
        sum[1]! += toLinear(g[i]!);
        sum[2]! += toLinear(b[i]!);
        lum[i] = lumOf(r[i]!, g[i]!, b[i]!);
    }
    lum.sort();
    const p5 = lum[Math.floor(0.05 * (n - 1))]!;
    const p95 = lum[Math.floor(0.95 * (n - 1))]!;
    return { mean: code([sum[0]! / n, sum[1]! / n, sum[2]! / n]), p5, p95, contrast: p95 / Math.max(p5, 1e-4) };
}

export interface BarkGrade {
    albedo: Picture;
    /** The power the luminance was raised to about its own middle (1: untouched), and the gain per channel after it. */
    power: number;
    gain: RGB;
}

/**
 * A bark albedo brought to a target: first its contrast (each pixel's luminance moved away from the picture's
 * geometric mean by a power, its colour kept), then its mean (a gain per channel, in linear light).
 */
export function gradeBark(albedo: Picture, target: { albedo: RGB; contrast?: number }): BarkGrade {
    const { w, h } = albedo;
    const n = w * h;
    const src = [albedo.ch[0]!.d, albedo.ch[1]!.d, albedo.ch[2]!.d];
    const lin = src.map((c) => Float32Array.from(c, toLinear));
    let power = 1;
    if (target.contrast) {
        const now = barkColour(albedo).contrast;
        power = now > 1.01 ? Math.max(0.25, Math.min(4, Math.log(target.contrast) / Math.log(now))) : 1;
        let logSum = 0;
        const lum = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            lum[i] = Math.max(1e-4, 0.2126 * lin[0]![i]! + 0.7152 * lin[1]![i]! + 0.0722 * lin[2]![i]!);
            logSum += Math.log(lum[i]!);
        }
        const mid = Math.exp(logSum / n);
        for (let i = 0; i < n; i++) {
            const k = Math.pow(lum[i]! / mid, power - 1);
            for (const c of lin) c[i] = c[i]! * k;
        }
    }
    const want = linear(target.albedo);
    const gain: RGB = [1, 1, 1];
    const out = [plane(w, h), plane(w, h), plane(w, h)];
    for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += lin[c]![i]!;
        // a second pass where the gain clips the lightest pixels, so the mean lands on the target
        let k = want[c]! / Math.max(1e-6, sum / n);
        for (let pass = 0; pass < 3; pass++) {
            let got = 0;
            for (let i = 0; i < n; i++) got += Math.min(1, lin[c]![i]! * k);
            k *= want[c]! / Math.max(1e-6, got / n);
        }
        gain[c] = k;
        for (let i = 0; i < n; i++) out[c]!.d[i] = toSrgb(Math.min(1, lin[c]![i]! * k));
    }
    return { albedo: { w, h, ch: albedo.ch[3] ? [...out, albedo.ch[3]] : out }, power, gain };
}
