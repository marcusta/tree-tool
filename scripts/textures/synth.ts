// A larger tile laid out of a source picture by example (image quilting): patches of the source are placed on a grid,
// each chosen to match what already lies under its edges, and stitched to it along a seam of least difference.
// The result wraps. Patches are kept from continuing their neighbour's place in the source, also when counted in the
// source's own repeat period: a source that repeats inside itself would otherwise be laid out again as it is.

import { type Plane, plane, resizePlane } from './image';
import { leastCostSeam } from './tile';

export interface QuiltOptions {
    /** Side of the laid tile in px. */
    size: number;
    /** Patch size in px, about two plates across and three down for bark. */
    patchX: number;
    patchY: number;
    /** The share of a patch that overlaps its neighbour. */
    overlap?: number;
    /** The source's own repeat period in px, when it has one. */
    periodX?: number;
    periodY?: number;
    seed: number;
}

export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Lays `src` (planes of one size; the first `guideCount` are what matching and seams are judged on) into a tile of
 * `opt.size` px that wraps. Returns the laid planes in the same order.
 */
export function quilt(src: Plane[], guideCount: number, opt: QuiltOptions): Plane[] {
    const N = opt.size;
    const sw = src[0]!.w;
    const sh = src[0]!.h;
    const ov = opt.overlap ?? 0.28;
    const minPatch = Math.min(opt.patchX, opt.patchY);
    const f = minPatch >= 128 ? 8 : minPatch >= 64 ? 4 : minPatch >= 32 ? 2 : 1;
    if (N % f) throw new Error('quilt size must be a multiple of the matching step');
    const grid = (patch: number): { at: number[]; size: number; overlap: number } => {
        const o = Math.max(2 * f, Math.round((patch * ov) / f) * f);
        const count = Math.max(2, Math.round(N / Math.max(f, patch - o)));
        const at: number[] = [];
        for (let i = 0; i < count; i++) at.push(Math.round((i * N) / (count * f)) * f);
        let step = 0;
        for (let i = 0; i < count; i++) step = Math.max(step, (i + 1 < count ? at[i + 1]! : N) - at[i]!);
        return { at, size: step + o, overlap: o };
    };
    const gx = grid(opt.patchX);
    const gy = grid(opt.patchY);
    const Bx = gx.size;
    const By = gy.size;
    if (Bx > sw || By > sh) throw new Error('the source is smaller than a patch');
    const bx = Bx / f;
    const by = By / f;
    const rw = Math.floor(sw / f);
    const rh = Math.floor(sh / f);
    const n = N / f;
    const guides = src.slice(0, guideCount);
    const srcSmall = guides.map((g) => resizePlane(g, rw, rh));
    const ng = guides.length;
    // the source's matching copy with its guides side by side, for the search's inner loop
    const feat = new Float32Array(rw * rh * ng);
    for (let g = 0; g < ng; g++) for (let i = 0; i < rw * rh; i++) feat[i * ng + g] = srcSmall[g]!.d[i]!;
    const outSmall = guides.map(() => plane(n, n));
    const filledSmall = new Uint8Array(n * n);
    const out = src.map(() => plane(N, N));
    const filled = new Uint8Array(N * N);
    const rand = mulberry32(opt.seed);
    const perX = opt.periodX ? opt.periodX / f : undefined;
    const perY = opt.periodY ? opt.periodY / f : undefined;
    const wrapDist = (d: number, per?: number): number => {
        if (!per) return Math.abs(d);
        const m = ((d % per) + per) % per;
        return Math.min(m, per - m);
    };
    const placed: { cx: number; cy: number }[][] = gy.at.map(() => []);
    const used: { cx: number; cy: number }[] = [];
    const candW = rw - bx + 1;
    const candH = rh - by + 1;
    const errs = new Float32Array(candW * candH);

    for (let j = 0; j < gy.at.length; j++) {
        for (let i = 0; i < gx.at.length; i++) {
            const X = gx.at[i]!;
            const Y = gy.at[j]!;
            const px = X / f;
            const py = Y / f;
            // what already lies under the patch, at matching size
            const offList: number[] = [];
            const valList: number[] = [];
            for (let y = 0; y < by; y++) {
                for (let x = 0; x < bx; x++) {
                    const o = ((py + y) % n) * n + ((px + x) % n);
                    if (!filledSmall[o]) continue;
                    offList.push((y * rw + x) * ng);
                    for (const g of outSmall) valList.push(g.d[o]!);
                }
            }
            const offs = Int32Array.from(offList);
            const vals = Float32Array.from(valList);
            // places in the source this patch may not come from: where a neighbour's own source would continue
            const banned: { cx: number; cy: number }[] = [];
            const left = i > 0 ? placed[j]![i - 1] : undefined;
            if (left) banned.push({ cx: left.cx + (X - gx.at[i - 1]!) / f, cy: left.cy });
            const top = j > 0 ? placed[j - 1]![i] : undefined;
            if (top) banned.push({ cx: top.cx, cy: top.cy + (Y - gy.at[j - 1]!) / f });
            const first = i === gx.at.length - 1 ? placed[j]![0] : undefined;
            if (first) banned.push({ cx: first.cx - (N - X) / f, cy: first.cy });
            const firstRow = j === gy.at.length - 1 ? placed[0]![i] : undefined;
            if (firstRow) banned.push({ cx: firstRow.cx, cy: firstRow.cy - (N - Y) / f });
            const isBanned = (cx: number, cy: number): boolean =>
                banned.some((b) => wrapDist(cx - b.cx, perX) < bx * 0.4 && wrapDist(cy - b.cy, perY) < by * 0.4);

            let pick: { cx: number; cy: number };
            if (!offs.length) {
                pick = { cx: Math.floor(rand() * candW), cy: Math.floor(rand() * candH) };
            } else {
                let best = Infinity;
                const count = offs.length;
                for (let cy = 0; cy < candH; cy++) {
                    for (let cx = 0; cx < candW; cx++) {
                        const at = cy * candW + cx;
                        if (isBanned(cx, cy)) {
                            errs[at] = Infinity;
                            continue;
                        }
                        // a source place used before (counted in the source's period) costs more each time
                        let uses = 0;
                        for (const u of used) if (wrapDist(cx - u.cx, perX) < bx * 0.4 && wrapDist(cy - u.cy, perY) < by * 0.4) uses++;
                        const weight = 1 + 0.2 * uses;
                        const limit = (best * 1.15) / weight;
                        const base = (cy * rw + cx) * ng;
                        let e = 0;
                        for (let k = 0; k < count && e <= limit; k++) {
                            const sAt = base + offs[k]!;
                            const vAt = k * ng;
                            for (let g = 0; g < ng; g++) {
                                const d = feat[sAt + g]! - vals[vAt + g]!;
                                e += d * d;
                            }
                        }
                        e *= weight;
                        errs[at] = e;
                        if (e < best) best = e;
                    }
                }
                const near: number[] = [];
                for (let at = 0; at < errs.length; at++) if (errs[at]! <= best * 1.08 + 1e-9) near.push(at);
                const chosen = near[Math.floor(rand() * near.length)] ?? 0;
                pick = { cx: chosen % candW, cy: Math.floor(chosen / candW) };
            }
            placed[j]!.push(pick);
            used.push(pick);

            // Paste at full size, with a seam through every band that already holds something.
            const SX = pick.cx * f;
            const SY = pick.cy * f;
            const feather = 3;
            const diff = (x: number, y: number): number => {
                const o = ((Y + y) % N) * N + ((X + x) % N);
                const s = (SY + y) * sw + SX + x;
                let e = 0;
                for (let g = 0; g < guideCount; g++) {
                    const d = src[g]!.d[s]! - out[g]!.d[o]!;
                    e += d * d;
                }
                return e;
            };
            const bandL = i > 0 ? gx.at[i - 1]! + Bx - X : 0;
            const bandT = j > 0 ? gy.at[j - 1]! + By - Y : 0;
            const bandR = i === gx.at.length - 1 ? X + Bx - N : 0;
            const bandB = j === gy.at.length - 1 ? Y + By - N : 0;
            const seamL = bandL ? leastCostSeam(By, bandL, feather, (l, a) => diff(a, l), false) : undefined;
            const seamT = bandT ? leastCostSeam(Bx, bandT, feather, (l, a) => diff(l, a), false) : undefined;
            const seamR = bandR ? leastCostSeam(By, bandR, feather, (l, a) => diff(Bx - bandR + a, l), false) : undefined;
            const seamB = bandB ? leastCostSeam(Bx, bandB, feather, (l, a) => diff(l, By - bandB + a), false) : undefined;
            for (let y = 0; y < By; y++) {
                for (let x = 0; x < Bx; x++) {
                    const o = ((Y + y) % N) * N + ((X + x) % N);
                    let m = 1;
                    if (filled[o]) {
                        if (seamL && x < bandL) m *= smooth((x - seamL[y]!) / feather / 2 + 0.5);
                        if (seamT && y < bandT) m *= smooth((y - seamT[x]!) / feather / 2 + 0.5);
                        if (seamR && x >= Bx - bandR) m *= 1 - smooth((x - (Bx - bandR) - seamR[y]!) / feather / 2 + 0.5);
                        if (seamB && y >= By - bandB) m *= 1 - smooth((y - (By - bandB) - seamB[x]!) / feather / 2 + 0.5);
                    }
                    if (m <= 0) continue;
                    const s = (SY + y) * sw + SX + x;
                    for (let c = 0; c < src.length; c++) out[c]!.d[o] = out[c]!.d[o]! * (1 - m) + src[c]!.d[s]! * m;
                    filled[o] = 1;
                }
            }
            // the matching copy of what now lies there
            for (let y = 0; y < by; y++) {
                for (let x = 0; x < bx; x++) {
                    const oy = (py + y) % n;
                    const ox = (px + x) % n;
                    for (let g = 0; g < guideCount; g++) {
                        let s = 0;
                        for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) s += out[g]!.d[(oy * f + v) * N + ox * f + u]!;
                        outSmall[g]!.d[oy * n + ox] = s / (f * f);
                    }
                    filledSmall[oy * n + ox] = 1;
                }
            }
        }
    }
    return out;
}
