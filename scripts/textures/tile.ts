// The unique tile inside a picture: find the period the pattern repeats with, cut one period out and close it along a
// seam of least difference so that it tiles. A picture with no repeat goes through the same cut with its own width
// minus an overlap band as the period: a photograph becomes a tile the same way.

import { blur, type Plane, plane, resizePlane } from './image';

/** Correlation of a plane with itself moved by (dx, dy), over the part where both exist, every `stride` px. */
export function lagCorrelation(p: Plane, dx: number, dy: number, stride = 1): number {
    const x0 = Math.max(0, -dx);
    const x1 = Math.min(p.w, p.w - dx);
    const y0 = Math.max(0, -dy);
    const y1 = Math.min(p.h, p.h - dy);
    let n = 0;
    let sa = 0;
    let sb = 0;
    let saa = 0;
    let sbb = 0;
    let sab = 0;
    for (let y = y0; y < y1; y += stride) {
        const ra = y * p.w;
        const rb = (y + dy) * p.w + dx;
        for (let x = x0; x < x1; x += stride) {
            const a = p.d[ra + x]!;
            const b = p.d[rb + x]!;
            n++;
            sa += a;
            sb += b;
            saa += a * a;
            sbb += b * b;
            sab += a * b;
        }
    }
    if (n < 16) return 0;
    const va = saa / n - (sa / n) ** 2;
    const vb = sbb / n - (sb / n) ** 2;
    return va > 0 && vb > 0 ? (sab / n - (sa / n) * (sb / n)) / Math.sqrt(va * vb) : 0;
}

export interface AxisPeriod {
    /** Pixels between repeats along the axis; undefined when the picture does not repeat along it. */
    period?: number;
    /** Correlation of the picture with itself one period on (the best found when there is no repeat). */
    correlation: number;
    /** How far the repeat sits off the axis, in px (a sheared repeat; the cut ignores it, the seam absorbs it). */
    offAxis: number;
}

export interface Period {
    x: AxisPeriod;
    y: AxisPeriod;
}

/** A repeat counts when the picture correlates with itself, one period on, at least this much. */
export const REPEAT_THRESHOLD = 0.35;

/**
 * The repeat period of a pattern along x and along y, from the correlation of its detail with itself.
 * A coarse search on a small copy, then a fine one at full size around the coarse answer.
 */
export function findPeriod(lum: Plane): Period {
    const smallSize = 256;
    const f = Math.max(1, Math.round(Math.max(lum.w, lum.h) / smallSize));
    const sw = Math.round(lum.w / f);
    const sh = Math.round(lum.h / f);
    const small = resizePlane(lum, sw, sh);
    const low = blur(small, Math.max(sw, sh) / 24);
    const detail = plane(sw, sh);
    for (let i = 0; i < detail.d.length; i++) detail.d[i] = small.d[i]! - low.d[i]!;
    const lowFull = resizePlane(low, lum.w, lum.h);
    const detailFull = plane(lum.w, lum.h);
    for (let i = 0; i < detailFull.d.length; i++) detailFull.d[i] = lum.d[i]! - lowFull.d[i]!;

    const axis = (alongX: boolean): AxisPeriod => {
        const n = alongX ? sw : sh;
        const from = Math.max(4, Math.round(n / 8));
        const to = Math.round(n * 0.8);
        const corr: number[] = [];
        for (let lag = from; lag <= to; lag++) corr.push(lagCorrelation(detail, alongX ? lag : 0, alongX ? 0 : lag));
        let best = 0;
        for (let i = 1; i < corr.length; i++) if (corr[i]! > corr[best]!) best = i;
        const top = corr[best]!;
        if (top < REPEAT_THRESHOLD) return { correlation: top, offAxis: 0 };
        // The shortest lag that is a peak nearly as high as the highest: the period, not a multiple of it.
        let pick = best;
        for (let i = 1; i < corr.length - 1; i++) {
            if (corr[i]! >= 0.85 * top && corr[i]! >= corr[i - 1]! && corr[i]! >= corr[i + 1]!) {
                pick = i;
                break;
            }
        }
        const coarse = (from + pick) * f;
        let bestLag = coarse;
        let bestOff = 0;
        let bestCorr = -1;
        const stride = Math.max(1, Math.round(Math.max(lum.w, lum.h) / 700));
        for (let d = -f; d <= f; d++) {
            for (let o = -f; o <= f; o++) {
                const c = lagCorrelation(detailFull, alongX ? coarse + d : o, alongX ? o : coarse + d, stride);
                if (c > bestCorr) {
                    bestCorr = c;
                    bestLag = coarse + d;
                    bestOff = o;
                }
            }
        }
        return { period: bestLag, correlation: bestCorr, offAxis: bestOff };
    };
    return { x: axis(true), y: axis(false) };
}

export interface TileCut {
    /** Top left corner of the tile in the source. */
    x0: number;
    y0: number;
    /** The tile's size in source pixels. */
    w: number;
    h: number;
    /** The width of the bands the seams run in. */
    bandX: number;
    bandY: number;
    /** Mean absolute difference (of the guide planes) along each seam, against the same measure for a straight cut. */
    seamX: { cut: number; straight: number };
    seamY: { cut: number; straight: number };
    period: Period;
}

/**
 * The seam of least cost through a band: for every line of the band (`lines` of them, each `band` wide) the place
 * the cut goes. `cost(line, across)` is the price of cutting there. The seam moves at most one px per line and stays
 * `margin` px inside the band. With `closed` it ends where it began, so the cut itself tiles.
 */
export function leastCostSeam(lines: number, band: number, margin: number, cost: (line: number, across: number) => number, closed: boolean): Int32Array {
    const lo = margin;
    const hi = band - margin - 1;
    if (hi < lo) throw new Error('seam band is narrower than its margins');
    const run = (start?: number): Int32Array => {
        const acc = new Float64Array(lines * band).fill(Infinity);
        const from = new Int8Array(lines * band);
        for (let a = lo; a <= hi; a++) if (start === undefined || a === start) acc[a] = cost(0, a);
        for (let l = 1; l < lines; l++) {
            for (let a = lo; a <= hi; a++) {
                let best = acc[(l - 1) * band + a]!;
                let step = 0;
                if (a > lo && acc[(l - 1) * band + a - 1]! < best) {
                    best = acc[(l - 1) * band + a - 1]!;
                    step = -1;
                }
                if (a < hi && acc[(l - 1) * band + a + 1]! < best) {
                    best = acc[(l - 1) * band + a + 1]!;
                    step = 1;
                }
                acc[l * band + a] = best + cost(l, a);
                from[l * band + a] = step;
            }
        }
        let end = lo;
        if (start === undefined) {
            for (let a = lo; a <= hi; a++) if (acc[(lines - 1) * band + a]! < acc[(lines - 1) * band + end]!) end = a;
        } else {
            // closed: the last line within one px of the first
            end = Math.min(hi, Math.max(lo, start));
            for (const a of [start - 1, start, start + 1]) {
                if (a >= lo && a <= hi && acc[(lines - 1) * band + a]! < acc[(lines - 1) * band + end]!) end = a;
            }
        }
        const path = new Int32Array(lines);
        let a = end;
        for (let l = lines - 1; l >= 0; l--) {
            path[l] = a;
            a += from[l * band + a]!;
        }
        return path;
    };
    const free = run();
    return closed ? run(free[0]!) : free;
}

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Cuts one period out of the planes and closes it along seams of least difference.
 * `guides` are the planes the seam is judged on (colour, and the normal's x and y when there is one);
 * `payload` are all planes to cut, in the same pixels. Returns the cut planes in payload order.
 */
export function cutTile(guides: Plane[], payload: Plane[], period: Period, feather = 6): { planes: Plane[]; cut: TileCut } {
    const g0 = guides[0]!;
    const W = g0.w;
    const H = g0.h;
    const defaultBand = (n: number): number => Math.max(4 * feather, Math.round(n / 8));
    const Px = period.x.period ?? W - defaultBand(W);
    const Py = period.y.period ?? H - defaultBand(H);
    const bandX = Math.min(W - Px, Math.max(4 * feather, Math.round(Px / 8)));
    const bandY = Math.min(H - Py, Math.max(4 * feather, Math.round(Py / 8)));
    if (bandX < 4 * feather || bandY < 4 * feather) throw new Error('the picture leaves no room for a seam: period too close to its size');

    const diffAt = (xa: number, ya: number, xb: number, yb: number): number => {
        let s = 0;
        for (const g of guides) {
            const d = g.d[ya * W + xa]! - g.d[yb * W + xb]!;
            s += d * d;
        }
        return s;
    };
    // Where to start: the corner whose two bands differ least, on a coarse grid.
    const freeX = W - Px - bandX;
    const freeY = H - Py - bandY;
    const tries = 6;
    let x0 = 0;
    let y0 = 0;
    let bestCost = Infinity;
    for (let iy = 0; iy <= (freeY > 0 ? tries : 0); iy++) {
        for (let ix = 0; ix <= (freeX > 0 ? tries : 0); ix++) {
            const cx = Math.round((freeX * ix) / tries);
            const cy = Math.round((freeY * iy) / tries);
            let s = 0;
            let n = 0;
            for (let y = cy; y < cy + Py; y += 7) {
                for (let x = cx; x < cx + bandX; x += 3) {
                    s += diffAt(x, y, x + Px, y);
                    n++;
                }
            }
            for (let y = cy; y < cy + bandY; y += 3) {
                for (let x = cx; x < cx + Px; x += 7) {
                    s += diffAt(x, y, x, y + Py);
                    n++;
                }
            }
            if (s / n < bestCost) {
                bestCost = s / n;
                x0 = cx;
                y0 = cy;
            }
        }
    }

    // Seam 1, running down: closes the tile across. Done over the tile's height plus the band the second seam needs.
    const rows = Py + bandY;
    const seamDown = leastCostSeam(rows, bandX, feather, (l, a) => diffAt(x0 + a, y0 + l, x0 + Px + a, y0 + l), false);
    const straightX = meanCost(rows, (l) => diffAt(x0 + (bandX >> 1), y0 + l, x0 + Px + (bandX >> 1), y0 + l));
    const cutX = meanCost(rows, (l) => diffAt(x0 + seamDown[l]!, y0 + l, x0 + Px + seamDown[l]!, y0 + l));
    const closeAcross = (p: Plane): Plane => {
        const out = plane(Px, rows);
        for (let y = 0; y < rows; y++) {
            const src = (y0 + y) * W + x0;
            const s = seamDown[y]!;
            for (let x = 0; x < Px; x++) {
                if (x >= bandX) {
                    out.d[y * Px + x] = p.d[src + x]!;
                    continue;
                }
                // left of the seam: what follows the tile's right edge; right of it: the tile's own start
                const t = smooth((x - s) / feather / 2 + 0.5);
                out.d[y * Px + x] = p.d[src + Px + x]! * (1 - t) + p.d[src + x]! * t;
            }
        }
        return out;
    };
    const guidesAcross = guides.map(closeAcross);
    const diffDown = (x: number, a: number): number => {
        let s = 0;
        for (const g of guidesAcross) {
            const d = g.d[a * Px + x]! - g.d[(a + Py) * Px + x]!;
            s += d * d;
        }
        return s;
    };
    // Seam 2, running across: closes the tile up and down, and ends where it starts.
    const seamAcross = leastCostSeam(Px, bandY, feather, (l, a) => diffDown(l, a), true);
    const straightY = meanCost(Px, (l) => diffDown(l, bandY >> 1));
    const cutY = meanCost(Px, (l) => diffDown(l, seamAcross[l]!));
    const closeDown = (p: Plane): Plane => {
        const out = plane(Px, Py);
        for (let x = 0; x < Px; x++) {
            const s = seamAcross[x]!;
            for (let y = 0; y < Py; y++) {
                if (y >= bandY) {
                    out.d[y * Px + x] = p.d[y * Px + x]!;
                    continue;
                }
                const t = smooth((y - s) / feather / 2 + 0.5);
                out.d[y * Px + x] = p.d[(y + Py) * Px + x]! * (1 - t) + p.d[y * Px + x]! * t;
            }
        }
        return out;
    };
    const planes = payload.map((p) => closeDown(closeAcross(p)));
    return {
        planes,
        cut: {
            x0,
            y0,
            w: Px,
            h: Py,
            bandX,
            bandY,
            seamX: { cut: Math.sqrt(cutX), straight: Math.sqrt(straightX) },
            seamY: { cut: Math.sqrt(cutY), straight: Math.sqrt(straightY) },
            period,
        },
    };
}

function meanCost(lines: number, cost: (line: number) => number): number {
    let s = 0;
    for (let l = 0; l < lines; l++) s += cost(l);
    return s / lines;
}

/**
 * How strongly a tile's pattern comes back inside the tile itself: the highest correlation of its detail with itself
 * at any shift longer than `minLag` px (wrapping, as the tile is laid). Near 1 means the eye finds the repeat at that
 * shift; a pattern with no repeat inside the tile stays low.
 */
export function repeatScore(lum: Plane, minLag: number): { score: number; dx: number; dy: number } {
    const size = 128;
    const small = resizePlane(lum, size, size, true);
    const low = blur(small, size / 16, true);
    const d = new Float32Array(size * size);
    let mean = 0;
    for (let i = 0; i < d.length; i++) {
        d[i] = small.d[i]! - low.d[i]!;
        mean += d[i]!;
    }
    mean /= d.length;
    let varSum = 0;
    for (let i = 0; i < d.length; i++) {
        d[i]! -= mean;
        varSum += d[i]! * d[i]!;
    }
    const min = (minLag * size) / lum.w;
    let best = { score: -1, dx: 0, dy: 0 };
    for (let dy = 0; dy <= size / 2; dy++) {
        for (let dx = -size / 2 + 1; dx <= size / 2; dx++) {
            if (Math.hypot(dx, dy) < min) continue;
            let s = 0;
            for (let y = 0; y < size; y++) {
                const yb = ((y + dy) % size) * size;
                for (let x = 0; x < size; x++) s += d[y * size + x]! * d[yb + ((x + dx + size) % size)]!;
            }
            const c = s / varSum;
            if (c > best.score) best = { score: c, dx: Math.round((dx * lum.w) / size), dy: Math.round((dy * lum.h) / size) };
        }
    }
    return best;
}
