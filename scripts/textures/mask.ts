// Mask work for cut-out pictures (leaves, sprays): connected parts, distance to the edge, and colour drawn out
// under the edge so that a mip-mapped or filtered edge never picks up the background.

import { type Plane, plane } from './image';

export interface Parts {
    /** Per pixel the part's number, 0 for outside. */
    labels: Int32Array;
    /** Pixel count per part; index 0 unused. */
    areas: number[];
}

/** The connected parts (four neighbours) of the pixels where `inside` is set. */
export function parts(w: number, h: number, inside: Uint8Array): Parts {
    const labels = new Int32Array(w * h);
    const areas = [0];
    const stack: number[] = [];
    for (let start = 0; start < w * h; start++) {
        if (!inside[start] || labels[start]) continue;
        const id = areas.length;
        let area = 0;
        labels[start] = id;
        stack.push(start);
        while (stack.length) {
            const i = stack.pop()!;
            area++;
            const x = i % w;
            if (x > 0 && inside[i - 1] && !labels[i - 1]) {
                labels[i - 1] = id;
                stack.push(i - 1);
            }
            if (x < w - 1 && inside[i + 1] && !labels[i + 1]) {
                labels[i + 1] = id;
                stack.push(i + 1);
            }
            if (i >= w && inside[i - w] && !labels[i - w]) {
                labels[i - w] = id;
                stack.push(i - w);
            }
            if (i < w * (h - 1) && inside[i + w] && !labels[i + w]) {
                labels[i + w] = id;
                stack.push(i + w);
            }
        }
        areas.push(area);
    }
    return { labels, areas };
}

/**
 * One clean shape out of a rough mask: the largest part (or the part under `seed`) is kept, every other part is a
 * loose speck and goes, and holes smaller than `holeShare` of the shape are filled.
 */
export function cleanMask(w: number, h: number, rough: Uint8Array, seed?: [number, number], holeShare = 0.01): { mask: Uint8Array; specks: number; holes: number } {
    const p = parts(w, h, rough);
    let keep = 0;
    if (seed) keep = p.labels[Math.round(seed[1]) * w + Math.round(seed[0])] ?? 0;
    if (!keep) for (let id = 1; id < p.areas.length; id++) if (!keep || p.areas[id]! > p.areas[keep]!) keep = id;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = p.labels[i] === keep ? 1 : 0;
    const outside = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) outside[i] = mask[i] ? 0 : 1;
    const o = parts(w, h, outside);
    const touchesEdge = new Set<number>();
    for (let x = 0; x < w; x++) {
        touchesEdge.add(o.labels[x]!);
        touchesEdge.add(o.labels[(h - 1) * w + x]!);
    }
    for (let y = 0; y < h; y++) {
        touchesEdge.add(o.labels[y * w]!);
        touchesEdge.add(o.labels[y * w + w - 1]!);
    }
    const area = p.areas[keep] ?? 0;
    let holes = 0;
    const fill = new Set<number>();
    for (let id = 1; id < o.areas.length; id++) {
        if (touchesEdge.has(id) || o.areas[id]! > area * holeShare) continue;
        fill.add(id);
        holes++;
    }
    if (fill.size) for (let i = 0; i < mask.length; i++) if (fill.has(o.labels[i]!)) mask[i] = 1;
    return { mask, specks: Math.max(0, p.areas.length - 2), holes };
}

/** For every pixel inside the mask its distance in px to the nearest pixel outside (chamfer 3-4); 0 outside. */
export function distanceInside(w: number, h: number, mask: Uint8Array): Plane {
    const big = 1e9;
    const d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = mask[i] ? big : 0;
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (!d[i]) continue;
            d[i] = Math.min(d[i]!, at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
        }
    }
    for (let y = h - 1; y >= 0; y--) {
        for (let x = w - 1; x >= 0; x--) {
            const i = y * w + x;
            if (!d[i]) continue;
            d[i] = Math.min(d[i]!, at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
        }
    }
    for (let i = 0; i < d.length; i++) d[i]! /= 3;
    return { w, h, d };
}

/**
 * Draws the planes' values out from where `weight` is 1 over everything where it is less (push-pull over a pyramid):
 * each uncovered pixel gets the average of the nearest covered ones, smoothly. Covered pixels keep their value.
 */
export function bleed(planes: Plane[], weight: Plane): Plane[] {
    const { w, h } = weight;
    interface Level {
        w: number;
        h: number;
        wt: Float32Array;
        v: Float32Array[];
    }
    const levels: Level[] = [{ w, h, wt: new Float32Array(weight.d), v: planes.map((p) => p.d.map((x, i) => x * weight.d[i]!)) }];
    while (levels[levels.length - 1]!.w > 1 || levels[levels.length - 1]!.h > 1) {
        const a = levels[levels.length - 1]!;
        const nw = Math.max(1, Math.ceil(a.w / 2));
        const nh = Math.max(1, Math.ceil(a.h / 2));
        const wt = new Float32Array(nw * nh);
        const v = planes.map(() => new Float32Array(nw * nh));
        for (let y = 0; y < a.h; y++) {
            for (let x = 0; x < a.w; x++) {
                const o = (y >> 1) * nw + (x >> 1);
                const i = y * a.w + x;
                wt[o]! += a.wt[i]!;
                for (let c = 0; c < v.length; c++) v[c]![o]! += a.v[c]![i]!;
            }
        }
        // a coarse pixel counts as covered once it holds one covered fine pixel
        for (let o = 0; o < wt.length; o++) {
            const s = wt[o]!;
            if (s > 1) {
                for (let c = 0; c < v.length; c++) v[c]![o]! /= s;
                wt[o] = 1;
            }
        }
        levels.push({ w: nw, h: nh, wt, v });
    }
    for (let l = levels.length - 2; l >= 0; l--) {
        const a = levels[l]!;
        const b = levels[l + 1]!;
        for (let y = 0; y < a.h; y++) {
            for (let x = 0; x < a.w; x++) {
                const i = y * a.w + x;
                const wa = a.wt[i]!;
                if (wa >= 1) continue;
                // bilinear from the coarser level
                const fx = Math.min(b.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5));
                const fy = Math.min(b.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
                const x0 = Math.floor(fx);
                const y0 = Math.floor(fy);
                const x1 = Math.min(b.w - 1, x0 + 1);
                const y1 = Math.min(b.h - 1, y0 + 1);
                const tx = fx - x0;
                const ty = fy - y0;
                const taps = [
                    [y0 * b.w + x0, (1 - tx) * (1 - ty)],
                    [y0 * b.w + x1, tx * (1 - ty)],
                    [y1 * b.w + x0, (1 - tx) * ty],
                    [y1 * b.w + x1, tx * ty],
                ] as const;
                let ws = 0;
                for (const [o, k] of taps) ws += b.wt[o]! * k;
                for (let c = 0; c < a.v.length; c++) {
                    let s = 0;
                    for (const [o, k] of taps) s += b.v[c]![o]! * k;
                    const up = ws > 0 ? s / ws : 0;
                    a.v[c]![i] = a.v[c]![i]! + (1 - wa) * up;
                }
                a.wt[i] = ws > 0 ? 1 : wa;
            }
        }
    }
    const top = levels[0]!;
    return planes.map((_, c) => ({ w, h, d: top.v[c]! }));
}

/** A mask as a plane of 0 and 1. */
export function maskPlane(w: number, h: number, mask: Uint8Array): Plane {
    const p = plane(w, h);
    for (let i = 0; i < mask.length; i++) p.d[i] = mask[i]!;
    return p;
}
