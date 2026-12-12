// A small software renderer for judging a texture set without an engine: a lit cylinder (a trunk under a low sun)
// and a lit flat sheet with the tile repeated. Lambert plus a GGX highlight, a sky that the occlusion map dims.
// Not HDRP: good for comparing two sets under one light, not for the final look.

import { linearToSrgb, type Picture, type Plane, plane, resizePlane, sampleBilinear, srgbToLinear } from './image';

export interface Material {
    /** sRGB colour. */
    albedo: Picture;
    /** Unity tangent-space normal picture (need not be unit length: it is normalised as a shader would). */
    normal?: Picture;
    ao?: Plane;
    roughness?: Plane;
    /** Metres one picture covers, across and up. */
    metres: [number, number];
}

interface Prepared {
    w: number;
    h: number;
    rgb: [Plane, Plane, Plane]; // linear
    nx: Plane;
    ny: Plane;
    nz: Plane;
    ao: Plane;
    rough: Plane;
    metres: [number, number];
}

/** The material's maps at about `metresPerSample` a texel (a mip of them), colour linear, normals unit. */
function prepare(m: Material, metresPerSample: number): Prepared {
    const srcW = m.albedo.w;
    const srcH = m.albedo.h;
    const w = Math.max(8, Math.min(srcW, Math.round(m.metres[0] / metresPerSample)));
    const h = Math.max(8, Math.min(srcH, Math.round(m.metres[1] / metresPerSample)));
    const size = (p: Plane): Plane => (p.w === w && p.h === h ? p : resizePlane(p, w, h, true));
    const lin = (p: Plane): Plane => ({ w: p.w, h: p.h, d: p.d.map(srgbToLinear) });
    const rgb = m.albedo.ch.slice(0, 3).map((c) => size(lin(c))) as [Plane, Plane, Plane];
    const flat = (v: number): Plane => plane(w, h, v);
    let nx = flat(0);
    let ny = flat(0);
    let nz = flat(1);
    if (m.normal) {
        nx = size({ w: m.normal.w, h: m.normal.h, d: m.normal.ch[0]!.d.map((v) => v * 2 - 1) });
        ny = size({ w: m.normal.w, h: m.normal.h, d: m.normal.ch[1]!.d.map((v) => v * 2 - 1) });
        nz = size({ w: m.normal.w, h: m.normal.h, d: m.normal.ch[2]!.d.map((v) => v * 2 - 1) });
    }
    return { w, h, rgb, nx, ny, nz, ao: m.ao ? size(m.ao) : flat(1), rough: m.roughness ? size(m.roughness) : flat(0.85), metres: m.metres };
}

type Vec = [number, number, number];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec): Vec => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
};

export interface Light {
    /** Degrees round from the viewer: 0 behind the viewer, 90 from the right, -90 from the left. */
    azimuth: number;
    /** Degrees above the horizon. */
    elevation: number;
}

const SUN: Vec = [3.0, 2.85, 2.6];
const SKY: Vec = [0.3, 0.36, 0.46];
const GROUND: Vec = [0.1, 0.09, 0.07];

/** Shade one surface point. T, B, N: the surface's tangent (u), bitangent (v up) and normal; V toward the eye. */
function shade(p: Prepared, u: number, v: number, T: Vec, B: Vec, N: Vec, V: Vec, L: Vec, up: Vec, out: Float32Array, o: number): void {
    const x = u * p.w - 0.5;
    const y = (1 - v) * p.h - 0.5; // v runs up, rows run down
    const tx = sampleBilinear(p.nx, x, y, true);
    const ty = sampleBilinear(p.ny, x, y, true);
    const tz = sampleBilinear(p.nz, x, y, true);
    const n = norm([T[0] * tx + B[0] * ty + N[0] * tz, T[1] * tx + B[1] * ty + N[1] * tz, T[2] * tx + B[2] * ty + N[2] * tz]);
    const ao = sampleBilinear(p.ao, x, y, true);
    const rough = Math.max(0.05, sampleBilinear(p.rough, x, y, true));
    const nl = Math.max(0, dot(n, L)) * (dot(N, L) > 0 ? 1 : 0);
    const nv = Math.max(1e-3, dot(n, V));
    const H = norm([L[0] + V[0], L[1] + V[1], L[2] + V[2]]);
    const nh = Math.max(0, dot(n, H));
    const a = rough * rough;
    const a2 = a * a;
    const dd = nh * nh * (a2 - 1) + 1;
    const D = a2 / (Math.PI * dd * dd);
    const k = ((rough + 1) * (rough + 1)) / 8;
    const G = (nl / (nl * (1 - k) + k)) * (nv / (nv * (1 - k) + k));
    const F = 0.04 + 0.96 * Math.pow(1 - Math.max(0, dot(H, V)), 5);
    const spec = nl > 0 ? (D * G * F) / (4 * nl * nv) : 0;
    const skyMix = 0.5 + 0.5 * dot(n, up);
    for (let c = 0; c < 3; c++) {
        const albedo = sampleBilinear(p.rgb[c]!, x, y, true);
        const ambient = (SKY[c]! * skyMix + GROUND[c]! * (1 - skyMix)) * ao;
        out[o + c] = albedo * (SUN[c]! * nl / Math.PI * 2.2 + ambient) + SUN[c]! * spec * nl;
    }
}

function lightVector(l: Light): Vec {
    const az = (l.azimuth * Math.PI) / 180;
    const el = (l.elevation * Math.PI) / 180;
    return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

function finish(lin: Float32Array, w: number, h: number, ss: number, exposure: number): Picture {
    const ow = w / ss;
    const oh = h / ss;
    const ch = [plane(ow, oh), plane(ow, oh), plane(ow, oh)];
    for (let y = 0; y < oh; y++) {
        for (let x = 0; x < ow; x++) {
            for (let c = 0; c < 3; c++) {
                let s = 0;
                for (let v = 0; v < ss; v++) for (let u = 0; u < ss; u++) s += lin[((y * ss + v) * w + x * ss + u) * 3 + c]!;
                const e = (s / (ss * ss)) * exposure;
                ch[c]!.d[y * ow + x] = linearToSrgb(Math.min(1, e / (1 + 0.15 * e) * 1.15));
            }
        }
    }
    return { w: ow, h: oh, ch };
}

/** An upright cylinder of `radius` metres seen from the side, filling the picture's width. */
export function renderCylinder(m: Material, o: { radius: number; light: Light; width: number; height: number; exposure?: number }): Picture {
    const ss = 2;
    const W = o.width * ss;
    const Hh = o.height * ss;
    const metresPerPx = (2 * o.radius) / W;
    const p = prepare(m, metresPerPx * 1.0);
    const lin = new Float32Array(W * Hh * 3);
    const L = lightVector(o.light);
    const V: Vec = [0, 0, 1];
    const up: Vec = [0, 1, 0];
    const bg: Vec = [0.32, 0.35, 0.4];
    for (let y = 0; y < Hh; y++) {
        const ym = (Hh - 1 - y) * metresPerPx;
        for (let x = 0; x < W; x++) {
            const xm = ((x + 0.5) / W) * 2 - 1;
            const oo = (y * W + x) * 3;
            if (Math.abs(xm) >= 0.999) {
                lin[oo] = bg[0];
                lin[oo + 1] = bg[1];
                lin[oo + 2] = bg[2];
                continue;
            }
            const th = Math.asin(xm);
            const N: Vec = [Math.sin(th), 0, Math.cos(th)];
            const T: Vec = [Math.cos(th), 0, -Math.sin(th)];
            const u = (th * o.radius) / p.metres[0];
            const v = ym / p.metres[1];
            shade(p, u, v, T, up, N, V, L, up, lin, oo);
        }
    }
    return finish(lin, W, Hh, ss, o.exposure ?? 1);
}

/** A flat upright sheet `metresAcross` wide, seen straight on, the material repeated over it. */
export function renderSheet(m: Material, o: { metresAcross: number; light: Light; size: number; exposure?: number }): Picture {
    const ss = 2;
    const W = o.size * ss;
    const metresPerPx = o.metresAcross / W;
    const p = prepare(m, metresPerPx);
    const lin = new Float32Array(W * W * 3);
    const L = lightVector(o.light);
    const V: Vec = [0, 0, 1];
    const up: Vec = [0, 1, 0];
    const T: Vec = [1, 0, 0];
    const N: Vec = [0, 0, 1];
    for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
            shade(p, (x * metresPerPx) / p.metres[0], ((W - 1 - y) * metresPerPx) / p.metres[1], T, up, N, V, L, up, lin, (y * W + x) * 3);
        }
    }
    return finish(lin, W, W, ss, o.exposure ?? 1);
}

/** Pictures in a row (or a column) with a gap, on a dark ground. Heights (widths) may differ: the row is as tall as its tallest. */
export function strip(pics: Picture[], gap = 8, vertical = false): Picture {
    const long = pics.reduce((n, p) => n + (vertical ? p.h : p.w), 0) + gap * (pics.length + 1);
    const cross = Math.max(...pics.map((p) => (vertical ? p.w : p.h))) + gap * 2;
    const w = vertical ? cross : long;
    const h = vertical ? long : cross;
    const ch = [plane(w, h, 0.1), plane(w, h, 0.1), plane(w, h, 0.1)];
    let at = gap;
    for (const pic of pics) {
        const ox = vertical ? gap : at;
        const oy = vertical ? at : gap;
        for (let y = 0; y < pic.h; y++) {
            for (let x = 0; x < pic.w; x++) {
                const a = pic.ch.length === 4 ? pic.ch[3]!.d[y * pic.w + x]! : 1;
                for (let c = 0; c < 3; c++) {
                    const v = pic.ch[pic.ch.length >= 3 ? c : 0]!.d[y * pic.w + x]!;
                    const o = (oy + y) * w + ox + x;
                    ch[c]!.d[o] = v * a + ch[c]!.d[o]! * (1 - a);
                }
            }
        }
        at += (vertical ? pic.h : pic.w) + gap;
    }
    return { w, h, ch };
}
