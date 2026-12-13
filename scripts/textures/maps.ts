// The maps a surface needs, computed from one another so that they agree: a height field from a normal map and the
// colour's crack structure, the normal back from that height, occlusion and roughness from the height, and the colour
// with the crack shadow taken out. All of it on tiles: every filter wraps. Heights are in pixels of the tile
// (a slope of 1 is 45 degrees) until the set's scale turns them into metres.
//
// Normal maps are Unity's: red to the right, green up the picture, blue out of the surface.

import { angular, fft2, ifft2, isPowerOfTwo } from './fft';
import { blur, correlation, type Picture, type Plane, percentile, plane, srgbToLinear, linearToSrgb, stats } from './image';

export interface Slopes {
    /** Height gained per pixel going right. */
    gx: Plane;
    /** Height gained per pixel going down the picture. */
    gy: Plane;
}

/** A normal picture (RGB) as unit vectors; `unitError` is how far the stored vectors were from unit length, mean. */
export function decodeNormal(pic: Picture): { nx: Plane; ny: Plane; nz: Plane; unitError: number } {
    const n = pic.w * pic.h;
    const nx = plane(pic.w, pic.h);
    const ny = plane(pic.w, pic.h);
    const nz = plane(pic.w, pic.h);
    let err = 0;
    for (let i = 0; i < n; i++) {
        const x = pic.ch[0]!.d[i]! * 2 - 1;
        const y = pic.ch[1]!.d[i]! * 2 - 1;
        const z = pic.ch[2]!.d[i]! * 2 - 1;
        const len = Math.hypot(x, y, z) || 1;
        err += Math.abs(len - 1);
        nx.d[i] = x / len;
        ny.d[i] = y / len;
        nz.d[i] = z / len;
    }
    return { nx, ny, nz, unitError: err / n };
}

/** The mean distance from unit length of the vectors a normal picture stores. */
export function normalUnitError(pic: Picture): number {
    return decodeNormal(pic).unitError;
}

export function slopesFromNormal(nx: Plane, ny: Plane, nz: Plane): Slopes {
    const gx = plane(nx.w, nx.h);
    const gy = plane(nx.w, nx.h);
    for (let i = 0; i < gx.d.length; i++) {
        const z = Math.max(nz.d[i]!, 0.15);
        gx.d[i] = -nx.d[i]! / z;
        gy.d[i] = ny.d[i]! / z; // green points up the picture, rows run down
    }
    return { gx, gy };
}

/** The slopes of a height tile, exact for everything the tile can hold (derivative taken in the frequency domain). */
export function slopesFromHeight(height: Plane): Slopes {
    const { w, h } = height;
    if (!isPowerOfTwo(w) || !isPowerOfTwo(h)) return slopesByDifference(height);
    const H = fft2(w, h, height.d);
    const X = { w, h, re: new Float64Array(w * h), im: new Float64Array(w * h) };
    const Y = { w, h, re: new Float64Array(w * h), im: new Float64Array(w * h) };
    for (let y = 0; y < h; y++) {
        const ky = y === h / 2 ? 0 : angular(y, h);
        for (let x = 0; x < w; x++) {
            const kx = x === w / 2 ? 0 : angular(x, w);
            const i = y * w + x;
            X.re[i] = -kx * H.im[i]!;
            X.im[i] = kx * H.re[i]!;
            Y.re[i] = -ky * H.im[i]!;
            Y.im[i] = ky * H.re[i]!;
        }
    }
    return { gx: { w, h, d: ifft2(X) }, gy: { w, h, d: ifft2(Y) } };
}

/** The slopes of a height tile by central differences: what a shader or an importer would make of the height. */
export function slopesByDifference(height: Plane): Slopes {
    const { w, h } = height;
    const gx = plane(w, h);
    const gy = plane(w, h);
    for (let y = 0; y < h; y++) {
        const up = ((y + h - 1) % h) * w;
        const dn = ((y + 1) % h) * w;
        for (let x = 0; x < w; x++) {
            const l = (x + w - 1) % w;
            const r = (x + 1) % w;
            gx.d[y * w + x] = (height.d[y * w + r]! - height.d[y * w + l]!) / 2;
            gy.d[y * w + x] = (height.d[dn + x]! - height.d[up + x]!) / 2;
        }
    }
    return { gx, gy };
}

/** Unit normals of slopes, as a Unity normal picture (RGB). */
export function normalPicture(s: Slopes): Picture {
    const { w, h } = s.gx;
    const r = plane(w, h);
    const g = plane(w, h);
    const b = plane(w, h);
    for (let i = 0; i < r.d.length; i++) {
        const x = -s.gx.d[i]!;
        const y = s.gy.d[i]!;
        const len = Math.hypot(x, y, 1);
        r.d[i] = (x / len) * 0.5 + 0.5;
        g.d[i] = (y / len) * 0.5 + 0.5;
        b.d[i] = (1 / len) * 0.5 + 0.5;
    }
    return { w, h, ch: [r, g, b] };
}

/**
 * How deep the colour says the surface lies: where the picture is darker than its surroundings (cracks, pits) the
 * value is below zero, in units of log luminance; elsewhere zero. `scale` is the size of the surroundings in px
 * (about half a plate). This is the crack structure the height solve leans on where the normal map cannot be trusted.
 */
export function crackPrior(lum: Plane, scale: number): Plane {
    const log = plane(lum.w, lum.h);
    for (let i = 0; i < log.d.length; i++) log.d[i] = Math.log(Math.max(lum.d[i]!, 1e-4));
    const around = blur(log, scale, true);
    const out = plane(lum.w, lum.h);
    for (let i = 0; i < out.d.length; i++) out.d[i] = Math.min(0, log.d[i]! - around.d[i]!);
    return blur(out, 1, true);
}

export interface HeightSolve {
    /** Height in pixels, zero mean. */
    height: Plane;
    /**
     * The share of the normal map's slopes the height explains (1: the normal map was a true surface;
     * generated normal maps hold slopes no surface has).
     */
    integrable: number;
    /** Correlation between the normal map's own height and the colour's crack structure, at the scale of the plates. */
    priorAgreement: number;
    /** Pixels of height per unit of the crack prior, as fitted (or as set when there was no normal map). */
    priorGain: number;
}

/**
 * A height tile from slopes, steered by a prior. Solves, wrapping, for the height whose slopes are nearest the given
 * ones while its long waves stay near `gain * prior`: features shorter than `crossover` px come from the slopes,
 * longer ones from the prior. The gain is fitted where both speak (waves between a quarter and one crossover).
 */
export function solveHeight(slopes: Slopes, prior: Plane, crossover: number): HeightSolve {
    const { w, h } = prior;
    if (!isPowerOfTwo(w) || !isPowerOfTwo(h)) throw new Error('the height solve needs a tile with power-of-two sides');
    const GX = fft2(w, h, slopes.gx.d);
    const GY = fft2(w, h, slopes.gy.d);
    const P = fft2(w, h, prior.d);
    const lambda = (2 * Math.PI / crossover) ** 2;
    // The slopes' own height (no prior), kept as spectrum for the gain fit.
    const n = w * h;
    const fr = new Float64Array(n);
    const fi = new Float64Array(n);
    const kLo = (2 * Math.PI) / crossover;
    const kHi = (2 * Math.PI) / (crossover / 4);
    let num = 0;
    let denP = 0;
    let denF = 0;
    let slopePower = 0;
    let curlFree = 0;
    for (let y = 0; y < h; y++) {
        const ky = y === h / 2 ? 0 : angular(y, h);
        for (let x = 0; x < w; x++) {
            const kx = x === w / 2 ? 0 : angular(x, w);
            const i = y * w + x;
            const k2 = kx * kx + ky * ky;
            if (k2 === 0) continue;
            // H = -i (k . G) / k^2
            const dr = kx * GX.re[i]! + ky * GY.re[i]!;
            const di = kx * GX.im[i]! + ky * GY.im[i]!;
            fr[i] = di / k2;
            fi[i] = -dr / k2;
            slopePower += GX.re[i]! ** 2 + GX.im[i]! ** 2 + GY.re[i]! ** 2 + GY.im[i]! ** 2;
            curlFree += (dr * dr + di * di) / k2;
            const k = Math.sqrt(k2);
            if (k >= kLo && k <= kHi) {
                num += fr[i]! * P.re[i]! + fi[i]! * P.im[i]!;
                denP += P.re[i]! ** 2 + P.im[i]! ** 2;
                denF += fr[i]! ** 2 + fi[i]! ** 2;
            }
        }
    }
    const hasSlopes = slopePower > 1e-9;
    const priorAgreement = denP > 0 && denF > 0 ? num / Math.sqrt(denP * denF) : 0;
    // With slopes: the fitted gain (never negative; a prior the normal map contradicts gets no say).
    // Without: the prior is the height, gain 1 here and scaled to a depth by the caller.
    const gain = hasSlopes ? Math.max(0, denP > 0 ? num / denP : 0) : 1;
    const out = { w, h, re: new Float64Array(n), im: new Float64Array(n) };
    for (let y = 0; y < h; y++) {
        const ky = y === h / 2 ? 0 : angular(y, h);
        for (let x = 0; x < w; x++) {
            const kx = x === w / 2 ? 0 : angular(x, w);
            const i = y * w + x;
            const k2 = kx * kx + ky * ky;
            if (k2 === 0) continue;
            if (!hasSlopes) {
                out.re[i] = P.re[i]!;
                out.im[i] = P.im[i]!;
                continue;
            }
            const wt = lambda / (k2 + lambda);
            out.re[i] = fr[i]! * (1 - wt) + gain * P.re[i]! * wt;
            out.im[i] = fi[i]! * (1 - wt) + gain * P.im[i]! * wt;
        }
    }
    return {
        height: { w, h, d: ifft2(out) },
        integrable: hasSlopes ? curlFree / slopePower : 1,
        priorAgreement,
        priorGain: gain,
    };
}

/** How a normal picture's red and green channels are to be read to get Unity's: red right, green up the picture. */
export interface NormalReading {
    /** The picture's red points left: turned. */
    flipRed: boolean;
    /** The picture's green points down the picture (DirectX): turned. */
    flipGreen: boolean;
    /** `slopes`: one pair of readings is a surface and the other is not. `cracks`: the colour's cracks, axis by axis. `told`: not searched. `none`: nothing in the picture decides. */
    by: 'slopes' | 'cracks' | 'told' | 'none';
    /** Whether the colour's cracks say which of the pair's two readings has them low (the other has them standing up). */
    upDecided: boolean;
    /** Share of the slopes a surface can have: as the picture stands (the same for both channels turned), and with one channel turned. */
    integrable: { asIs: number; oneTurned: number };
    /** Correlation of the chosen reading's own height with the colour's cracks, at plate scale. */
    cracks: number;
    /** Correlation of the picture's slopes, as it stands, with the slopes of the colour's cracks: across (red), down (green). */
    colourSlopes: { x: number; y: number };
    /** When the reading was told: what the picture itself said. */
    found?: { flipRed: boolean; flipGreen: boolean; by: NormalReading['by'] };
}

export const readingWords = (r: { flipRed: boolean; flipGreen: boolean }): string => `red ${r.flipRed ? 'left' : 'right'}, green ${r.flipGreen ? 'down' : 'up'}`;

/**
 * Finds how a normal picture stores its directions, from the picture itself. A height has slopes with no curl:
 * turning one channel of a true normal map breaks that, turning both keeps it (the surface inside out). So the slopes
 * say whether one channel is turned, and the colour says which of the two readings left is the right way up: the one
 * whose height is low where the colour has its cracks. Where the slopes do not tell the pairs apart (a bark of
 * straight furrows curls little either way) the colour's cracks decide axis by axis.
 */
export function findNormalReading(nx: Plane, ny: Plane, nz: Plane, prior: Plane, spacing: number): NormalReading {
    const asIs = slopesFromNormal(nx, ny, nz);
    const turned: Slopes = { gx: { w: nx.w, h: nx.h, d: asIs.gx.d.map((v) => -v) }, gy: asIs.gy };
    const a = solveHeight(asIs, prior, spacing);
    const b = solveHeight(turned, prior, spacing);
    const fromColour = slopesFromHeight(prior);
    const soft = Math.max(1, spacing / 8);
    const colourSlopes = {
        x: correlation(blur(asIs.gx, soft, true), blur(fromColour.gx, soft, true)),
        y: correlation(blur(asIs.gy, soft, true), blur(fromColour.gy, soft, true)),
    };
    const integrable = { asIs: a.integrable, oneTurned: b.integrable };
    let one: boolean;
    let by: NormalReading['by'];
    if (Math.abs(a.integrable - b.integrable) >= 0.05) {
        one = b.integrable > a.integrable;
        by = 'slopes';
    } else if (Math.abs(colourSlopes.x) >= 0.05 && Math.abs(colourSlopes.y) >= 0.05) {
        one = colourSlopes.x < 0 !== colourSlopes.y < 0;
        by = 'cracks';
    } else {
        return { flipRed: false, flipGreen: false, by: 'none', upDecided: false, integrable, cracks: a.priorAgreement, colourSlopes };
    }
    // within the pair: the reading whose height is low in the cracks; green up when the cracks do not say
    const agreement = one ? b.priorAgreement : a.priorAgreement;
    // a bark of thin flakes has no dark cracks at the scale of a plate: a weak agreement says nothing either way
    const upDecided = Math.abs(agreement) >= 0.2;
    const inside = upDecided && agreement < 0;
    return {
        flipRed: one ? !inside : inside,
        flipGreen: inside,
        by,
        upDecided,
        integrable,
        cracks: Math.abs(agreement),
        colourSlopes,
    };
}

/**
 * Whether a normal map and a colour picture show the same surface, whichever way the normal map stores its
 * directions and whether the cracks are dark or light: where the colour has its edges the normal map is steep.
 * The correlation of the two, each softened over a few px: 0.5 to 0.8 for a pair made together, 0 for two barks.
 */
export function edgesTogether(lum: Plane, slopes: Slopes): number {
    const { w, h } = lum;
    const log = plane(w, h);
    for (let i = 0; i < log.d.length; i++) log.d[i] = Math.log(Math.max(1e-3, lum.d[i]!));
    const edge = plane(w, h);
    const steep = plane(w, h);
    for (let y = 0; y < h; y++) {
        const up = ((y + h - 1) % h) * w;
        const dn = ((y + 1) % h) * w;
        for (let x = 0; x < w; x++) {
            const l = (x + w - 1) % w;
            const r = (x + 1) % w;
            const i = y * w + x;
            edge.d[i] = Math.hypot(log.d[y * w + r]! - log.d[y * w + l]!, log.d[dn + x]! - log.d[up + x]!);
            steep.d[i] = Math.hypot(slopes.gx.d[i]!, slopes.gy.d[i]!);
        }
    }
    const soft = Math.max(2, w / 256);
    return correlation(blur(edge, soft, true), blur(steep, soft, true));
}

/** Correlation of two slope fields, x and y parts on their own: how well a normal map agrees with a height. */
export function slopeAgreement(a: Slopes, b: Slopes): { x: number; y: number } {
    return { x: correlation(a.gx, b.gx), y: correlation(a.gy, b.gy) };
}

/**
 * Ambient occlusion of a height tile: for every pixel the share of the sky above the surface it still sees,
 * cosine weighted, from the horizon in `directions` directions out to `radius` px. 1 is open, 0 is shut in.
 */
export function occlusion(height: Plane, radius: number, directions = 12, wrap = true): Plane {
    const { w, h } = height;
    const out = plane(w, h);
    const dist: number[] = [];
    for (let d = 1; d <= radius; d = Math.max(d + 1, Math.round(d * 1.4))) dist.push(d);
    const offs: { dx: number; dy: number; inv: number }[][] = [];
    for (let k = 0; k < directions; k++) {
        const a = ((k + 0.5) / directions) * Math.PI * 2;
        offs.push(
            dist.map((d) => {
                const dx = Math.round(Math.cos(a) * d);
                const dy = Math.round(Math.sin(a) * d);
                return { dx, dy, inv: 1 / Math.hypot(dx, dy) };
            }),
        );
    }
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const h0 = height.d[y * w + x]!;
            let sum = 0;
            for (const dir of offs) {
                let tan = 0;
                for (const o of dir) {
                    let sx = x + o.dx;
                    let sy = y + o.dy;
                    if (sx < 0 || sy < 0 || sx >= w || sy >= h) {
                        if (!wrap) continue;
                        sx = ((sx % w) + w) % w;
                        sy = ((sy % h) + h) % h;
                    }
                    const t = (height.d[sy * w + sx]! - h0) * o.inv;
                    if (t > tan) tan = t;
                }
                sum += 1 / (1 + tan * tan);
            }
            out.d[y * w + x] = sum / directions;
        }
    }
    return out;
}

/**
 * Roughness of bark from its height: rough everywhere (`base`), rougher down in the cracks where nothing wears the
 * surface, a little smoother on the worn tops of the plates. A model, not a measurement: a picture holds no gloss.
 */
export function barkRoughness(height: Plane, ao: Plane, plateScale: number, base = 0.86): Plane {
    const { w, h } = height;
    const around = blur(height, plateScale, true);
    const spread = Math.max(1e-6, stats(height).std);
    const out = plane(w, h);
    for (let i = 0; i < out.d.length; i++) {
        const top = Math.max(0, Math.min(1, (height.d[i]! - around.d[i]!) / spread));
        const v = base + 0.1 * (1 - ao.d[i]!) - 0.08 * top;
        out.d[i] = v < 0.5 ? 0.5 : v > 1 ? 1 : v;
    }
    return out;
}

export interface Delight {
    albedo: Picture;
    /** The power of the occlusion the picture's darkness followed, as fitted; the part up to 1 was taken out. */
    occlusionPower: number;
    removedPower: number;
    /** The light baked into the picture, as a tilt of its brightness with the normal: toward +x and toward up. */
    bakedLight: { x: number; y: number };
    /** Mean linear luminance before, after the shadow came out, and as written (after the range was applied). */
    meanBefore: number;
    meanUnshaded: number;
    meanAfter: number;
}

/**
 * The colour with its crack shadow taken out. The picture's log luminance is fitted as
 * `c + a log(occlusion) + bx nx + by ny`; the occlusion part is divided out with power min(a, 1) (a picture darker in
 * its cracks than shadow explains keeps the rest as colour: dirt and damp are albedo), and the tilt with the normal,
 * which is a light baked in from one side, is divided out whole. The occlusion counts light bounced inside the crack
 * for a surface of the picture's own mean reflectance. The mean is then brought inside `range` (linear luminance).
 * `shadow` and `light` are the shares of the two that are taken out (bark.ts says when either stays in the colour).
 */
export function delight(colour: Picture, ao: Plane, normal: Slopes, range: [number, number], shadow = 1, light = 1): Delight {
    const { w, h } = colour;
    const n = w * h;
    const lin = colour.ch.slice(0, 3).map((c) => {
        const p = plane(w, h);
        for (let i = 0; i < n; i++) p.d[i] = srgbToLinear(c.d[i]!);
        return p;
    }) as [Plane, Plane, Plane];
    const lum = plane(w, h);
    for (let i = 0; i < n; i++) lum.d[i] = 0.2126 * lin[0].d[i]! + 0.7152 * lin[1].d[i]! + 0.0722 * lin[2].d[i]!;
    const meanBefore = stats(lum).mean;
    // occlusion with bounced light, for a surface as bright as the picture
    const rho = Math.min(0.6, meanBefore);
    const logAo = plane(w, h);
    const nx = plane(w, h);
    const ny = plane(w, h);
    for (let i = 0; i < n; i++) {
        const a = ao.d[i]!;
        logAo.d[i] = Math.log(Math.max(0.02, a / (1 - rho * (1 - a))));
        const gx = normal.gx.d[i]!;
        const gy = normal.gy.d[i]!;
        const len = Math.hypot(gx, gy, 1);
        nx.d[i] = -gx / len;
        ny.d[i] = gy / len;
    }
    // least squares on [1, logAo, nx, ny]
    const cols = [logAo, nx, ny];
    const m = new Float64Array(16);
    const v = new Float64Array(4);
    for (let i = 0; i < n; i += 3) {
        const row = [1, cols[0]!.d[i]!, cols[1]!.d[i]!, cols[2]!.d[i]!];
        const y = Math.log(Math.max(lum.d[i]!, 1e-4));
        for (let a = 0; a < 4; a++) {
            v[a]! += row[a]! * y;
            for (let b = 0; b < 4; b++) m[a * 4 + b]! += row[a]! * row[b]!;
        }
    }
    const coef = solve4(m, v);
    const power = coef[1]!;
    const removed = shadow * Math.max(0, Math.min(1, power));
    const lx = Math.max(-1.5, Math.min(1.5, coef[2]!));
    const ly = Math.max(-1.5, Math.min(1.5, coef[3]!));
    const out = [plane(w, h), plane(w, h), plane(w, h)] as [Plane, Plane, Plane];
    let sum = 0;
    for (let i = 0; i < n; i++) {
        const shade = Math.exp(removed * logAo.d[i]! + light * (lx * nx.d[i]! + ly * ny.d[i]!));
        const k = 1 / Math.max(0.2, Math.min(3, shade));
        for (let c = 0; c < 3; c++) out[c]!.d[i] = lin[c]!.d[i]! * k;
        sum += lum.d[i]! * k;
    }
    const meanUnshaded = sum / n;
    const target = Math.max(range[0], Math.min(range[1], meanUnshaded));
    const gain = target / meanUnshaded;
    for (const c of out) for (let i = 0; i < n; i++) c.d[i] = linearToSrgb(Math.min(1, c.d[i]! * gain));
    return {
        albedo: { w, h, ch: out },
        occlusionPower: power,
        removedPower: removed,
        bakedLight: { x: lx, y: ly },
        meanBefore,
        meanUnshaded,
        meanAfter: target,
    };
}

function solve4(m: Float64Array, v: Float64Array): number[] {
    const a = Array.from({ length: 4 }, (_, r) => [m[r * 4]!, m[r * 4 + 1]!, m[r * 4 + 2]!, m[r * 4 + 3]!, v[r]!]);
    for (let c = 0; c < 4; c++) {
        let p = c;
        for (let r = c + 1; r < 4; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
        [a[c], a[p]] = [a[p]!, a[c]!];
        const d = a[c]![c]!;
        if (Math.abs(d) < 1e-12) continue;
        for (let r = 0; r < 4; r++) {
            if (r === c) continue;
            const f = a[r]![c]! / d;
            for (let k = c; k < 5; k++) a[r]![k]! -= f * a[c]![k]!;
        }
    }
    return a.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[4]! / row[i]!));
}

export interface Spread {
    mean: number;
    /** Standard deviation over mean of the linear luminance. */
    relative: number;
    p5: number;
    p95: number;
}

/** The spread of a colour picture's linear luminance. */
export function luminanceSpread(lum: Plane): Spread {
    const st = stats(lum);
    return { mean: st.mean, relative: st.mean > 0 ? st.std / st.mean : 0, p5: percentile(lum, 0.05), p95: percentile(lum, 0.95) };
}

/**
 * The distance between plates across the picture, in px: the tile's width over the number of main cracks a line
 * across it meets (the median over the lines). A crack counts where the colour's crack prior lies more than
 * one and a half spreads below its mean. Plates vary, so this is a measure to set the scale by, not a period:
 * count the plates across by eye when in doubt and pass the count.
 */
export function plateSpacing(prior: Plane): number {
    const { w, h } = prior;
    const st = stats(prior);
    const limit = st.mean - 1.5 * st.std;
    const counts: number[] = [];
    for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 256))) {
        let c = 0;
        for (let x = 0; x < w; x++) {
            if (prior.d[y * w + x]! < limit && prior.d[y * w + ((x + w - 1) % w)]! >= limit) c++;
        }
        counts.push(c);
    }
    counts.sort((a, b) => a - b);
    const median = counts[counts.length >> 1] ?? 0;
    return median > 0 ? w / median : w / 8;
}
