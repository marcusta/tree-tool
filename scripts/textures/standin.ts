// Stand-in leaves: a drawn leaf laid on drawn paper and "photographed" with what a phone photograph has (light falling
// off across the sheet, a soft shadow beside the leaf, dust specks, the leaf lying askew, sensor noise). They prove the
// leaf intake and the spray chain until real single leaves exist; they are not meant to be shipped on a tree.

import { blur, linearToSrgb, type Picture, plane, srgbToLinear } from './image';
import { mulberry32 } from './synth';

export interface StandInOptions {
    size?: number;
    seed?: number;
    /** Draw the under side (paler, veins standing out). */
    back?: boolean;
    /** Degrees the leaf lies turned from upright. */
    turn?: number;
}

/** Smooth noise in -1..1 from a lattice of hashed values. */
function noise(x: number, y: number, seed: number): number {
    const hash = (ix: number, iy: number): number => {
        let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2147483647);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return (((n ^ (n >>> 16)) >>> 0) / 4294967295) * 2 - 1;
    };
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(x0, y0) * (1 - sx) + hash(x0 + 1, y0) * sx;
    const b = hash(x0, y0 + 1) * (1 - sx) + hash(x0 + 1, y0 + 1) * sx;
    return a * (1 - sy) + b * sy;
}

interface Shape {
    /** Half width at t (0 base of the blade .. 1 tip) on a side (-1 left, 1 right), as a share of the length. */
    half: (t: number, side: number) => number;
    /** Side veins: where each leaves the midrib and where it meets the rim (t values), per side. */
    veins: { from: number; to: number; side: number }[];
}

function oakShape(rand: () => number): Shape {
    const lobes = 4.5;
    const phase = [rand() * 0.3, 0.5 + rand() * 0.3];
    const env = (t: number): number => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.75) * (0.42 + 0.58 * t) * 0.36;
    const half = (t: number, side: number): number => {
        if (t <= 0 || t >= 1) return 0;
        const p = phase[side > 0 ? 1 : 0]!;
        const wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * (lobes * t + p));
        // rounded lobes, narrower sinuses
        const lobe = 1 - 0.42 * Math.pow(wave, 1.6) * Math.min(1, t * 6) * Math.min(1, (1 - t) * 5);
        return env(t) * lobe + 0.012 * Math.min(1, t * 20);
    };
    const veins: Shape['veins'] = [];
    for (const side of [-1, 1]) {
        const p = phase[side > 0 ? 1 : 0]!;
        for (let k = 0; k < 6; k++) {
            const to = (k + 0.5 - p) / lobes; // lobe tips: where the wave is lowest
            if (to < 0.12 || to > 0.93) continue;
            veins.push({ from: Math.max(0.03, to - 0.11), to, side });
        }
    }
    return { half, veins };
}

function ovateShape(rand: () => number): Shape {
    const skew = (rand() - 0.5) * 0.04;
    const half = (t: number, side: number): number => {
        if (t <= 0 || t >= 1) return 0;
        const body = Math.pow(t, 0.55) * Math.pow(1 - t, 0.8) * 0.62;
        const teeth = 1 + 0.035 * Math.sin(2 * Math.PI * 22 * t) * Math.min(1, t * 8);
        return body * teeth * (1 + side * skew);
    };
    const veins: Shape['veins'] = [];
    for (const side of [-1, 1]) for (let k = 0; k < 8; k++) veins.push({ from: 0.06 + k * 0.105 + (side > 0 ? 0.03 : 0), to: 0.17 + k * 0.105 + (side > 0 ? 0.03 : 0), side });
    return { half, veins: veins.filter((v) => v.to < 0.95) };
}

/** A square "photograph" (sRGB, no alpha) of one drawn leaf on white paper. */
export function standInLeaf(kind: 'oak' | 'ovate', opt: StandInOptions = {}): Picture {
    const S = opt.size ?? 1024;
    const seed = opt.seed ?? 1;
    const rand = mulberry32(seed * 7919 + (kind === 'oak' ? 1 : 2));
    const shape = kind === 'oak' ? oakShape(rand) : ovateShape(rand);
    const turn = ((opt.turn ?? 14 + rand() * 10) * Math.PI) / 180;
    const length = S * 0.74;
    const stalk = 0.07;
    const bend = (rand() - 0.5) * 0.05;
    // the leaf's frame in the picture: the blade's base, its up direction
    const upx = Math.sin(turn);
    const upy = -Math.cos(turn);
    const cx = S / 2 - upx * length * 0.45;
    const cy = S / 2 - upy * length * 0.45;
    const front = srgbToLinearRgb(kind === 'oak' ? [58, 98, 44] : [72, 118, 48]);
    const under = srgbToLinearRgb(kind === 'oak' ? [126, 150, 104] : [138, 164, 110]);
    const veinFront = srgbToLinearRgb([150, 172, 92]);
    const veinBack = srgbToLinearRgb([186, 198, 140]);
    const stalkCol = srgbToLinearRgb([122, 128, 70]);
    const blade = opt.back ? under : front;
    const veinCol = opt.back ? veinBack : veinFront;

    /** Leaf colour (linear) at a picture point, or undefined outside the leaf. */
    const leafAt = (px: number, py: number): [number, number, number] | undefined => {
        const dx = px - cx;
        const dy = py - cy;
        const t = (dx * upx + dy * upy) / length;
        let s = (dx * -upy + dy * upx) / length;
        s -= bend * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
        if (t < -stalk || t > 1) return undefined;
        if (t < 0.015) {
            const halfStalk = 0.0075 + 0.003 * Math.max(0, -t / stalk);
            if (Math.abs(s) < halfStalk) return stalkCol;
            if (t < 0) return undefined;
        }
        const side = s < 0 ? -1 : 1;
        const half = shape.half(t, side);
        if (Math.abs(s) >= half) return undefined;
        // veins
        let v = Math.exp(-(s * s) / (2 * (0.007 * (1.15 - t)) ** 2));
        for (const vein of shape.veins) {
            if (vein.side !== side) continue;
            const ex = shape.half(vein.to, side) * side;
            const ax = 0;
            const ay = vein.from;
            const bx = ex;
            const by = vein.to;
            const wx = bx - ax;
            const wy = by - ay;
            const k = Math.max(0, Math.min(1, ((s - ax) * wx + (t - ay) * wy) / (wx * wx + wy * wy)));
            const d = Math.hypot(s - (ax + wx * k), t - (ay + wy * k));
            const width = 0.0042 * (1 - 0.6 * k);
            v = Math.max(v, 0.85 * Math.exp(-(d * d) / (2 * width * width)));
        }
        const fineNet = Math.max(0, noise(px * 0.11, py * 0.11, seed + 5)) * 0.12;
        v = Math.min(1, v + fineNet * (opt.back ? 1.4 : 0.6));
        const mottle = 1 + 0.1 * noise(px / (S * 0.09), py / (S * 0.09), seed + 1) + 0.05 * noise(px / (S * 0.02), py / (S * 0.02), seed + 2);
        const rim = 1 - 0.1 * Math.exp(-(half - Math.abs(s)) / 0.01);
        const out: [number, number, number] = [0, 0, 0];
        for (let c = 0; c < 3; c++) out[c] = (blade[c]! * mottle * rim) * (1 - v) + veinCol[c]! * v;
        return out;
    };

    // coverage and colour, 3 x 3 samples a pixel
    const cover = plane(S, S);
    const col = [plane(S, S), plane(S, S), plane(S, S)];
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            let hit = 0;
            const acc = [0, 0, 0];
            for (let j = 0; j < 3; j++) {
                for (let i = 0; i < 3; i++) {
                    const c = leafAt(x + (i + 0.5) / 3, y + (j + 0.5) / 3);
                    if (!c) continue;
                    hit++;
                    acc[0]! += c[0];
                    acc[1]! += c[1];
                    acc[2]! += c[2];
                }
            }
            if (!hit) continue;
            const o = y * S + x;
            cover.d[o] = hit / 9;
            for (let c = 0; c < 3; c++) col[c]!.d[o] = acc[c]! / hit;
        }
    }
    // the photograph: paper, the leaf's shadow on it, light falling off, specks, noise
    const shadowSrc = plane(S, S);
    const ox = Math.round(S * 0.012);
    const oy = Math.round(S * 0.016);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) shadowSrc.d[y * S + x] = cover.d[Math.max(0, y - oy) * S + Math.max(0, x - ox)]!;
    const shadow = blur(shadowSrc, S * 0.012);
    const paper = srgbToLinearRgb([236, 234, 229]);
    const specks: { x: number; y: number; r: number }[] = [];
    for (let k = 0; k < 14; k++) specks.push({ x: rand() * S, y: rand() * S, r: 1 + rand() * 2.2 });
    const out = [plane(S, S), plane(S, S), plane(S, S)];
    const noiseRand = mulberry32(seed + 99);
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            const o = y * S + x;
            const light = 1.07 - 0.2 * ((x / S) * 0.6 + (y / S) * 0.4) - 0.05 * Math.hypot(x / S - 0.5, y / S - 0.5);
            const sheen = 1 + 0.07 * Math.sin((x * 0.8 + y * 0.6) / (S * 0.3));
            let speck = 0;
            for (const sp of specks) speck = Math.max(speck, Math.min(1, Math.max(0, sp.r + 0.5 - Math.hypot(x - sp.x, y - sp.y))));
            const a = cover.d[o]!;
            for (let c = 0; c < 3; c++) {
                const ground = paper[c]! * (1 - 0.3 * shadow.d[o]!) * (1 - speck * (c === 2 ? 0.75 : 0.7));
                const leaf = col[c]!.d[o]! * sheen;
                const v = (leaf * a + ground * (1 - a)) * light * (1 + 0.012 * (noiseRand() * 2 - 1));
                out[c]!.d[o] = linearToSrgb(Math.min(1, Math.max(0, v)));
            }
        }
    }
    return { w: S, h: S, ch: out };
}

function srgbToLinearRgb(c: [number, number, number]): [number, number, number] {
    return [srgbToLinear(c[0] / 255), srgbToLinear(c[1] / 255), srgbToLinear(c[2] / 255)];
}
