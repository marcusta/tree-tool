// A radix-2 FFT in one and two dimensions, for the periodic solves of the texture intake (height from slopes,
// derivatives of a tile). Sizes are powers of two.

export const isPowerOfTwo = (n: number): boolean => n > 0 && (n & (n - 1)) === 0;

/** In place. `inverse` leaves the result unscaled: divide by n yourself (fft2 does). */
export function fft1(re: Float64Array, im: Float64Array, inverse: boolean): void {
    const n = re.length;
    if (!isPowerOfTwo(n)) throw new Error(`FFT size ${n} is not a power of two`);
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
            const tr = re[i]!;
            re[i] = re[j]!;
            re[j] = tr;
            const ti = im[i]!;
            im[i] = im[j]!;
            im[j] = ti;
        }
    }
    for (let len = 2; len <= n; len <<= 1) {
        const ang = ((inverse ? 2 : -2) * Math.PI) / len;
        const wr = Math.cos(ang);
        const wi = Math.sin(ang);
        const half = len >> 1;
        for (let i = 0; i < n; i += len) {
            let cr = 1;
            let ci = 0;
            for (let k = 0; k < half; k++) {
                const a = i + k;
                const b = a + half;
                const xr = re[b]! * cr - im[b]! * ci;
                const xi = re[b]! * ci + im[b]! * cr;
                re[b] = re[a]! - xr;
                im[b] = im[a]! - xi;
                re[a]! += xr;
                im[a]! += xi;
                const nr = cr * wr - ci * wi;
                ci = cr * wi + ci * wr;
                cr = nr;
            }
        }
    }
}

export interface Spectrum {
    w: number;
    h: number;
    re: Float64Array;
    im: Float64Array;
}

function transform2(s: Spectrum, inverse: boolean): void {
    const { w, h, re, im } = s;
    const rr = new Float64Array(w);
    const ri = new Float64Array(w);
    for (let y = 0; y < h; y++) {
        const o = y * w;
        for (let x = 0; x < w; x++) {
            rr[x] = re[o + x]!;
            ri[x] = im[o + x]!;
        }
        fft1(rr, ri, inverse);
        for (let x = 0; x < w; x++) {
            re[o + x] = rr[x]!;
            im[o + x] = ri[x]!;
        }
    }
    const cr = new Float64Array(h);
    const ci = new Float64Array(h);
    for (let x = 0; x < w; x++) {
        for (let y = 0; y < h; y++) {
            cr[y] = re[y * w + x]!;
            ci[y] = im[y * w + x]!;
        }
        fft1(cr, ci, inverse);
        for (let y = 0; y < h; y++) {
            re[y * w + x] = cr[y]!;
            im[y * w + x] = ci[y]!;
        }
    }
    if (inverse) {
        const k = 1 / (w * h);
        for (let i = 0; i < re.length; i++) {
            re[i]! *= k;
            im[i]! *= k;
        }
    }
}

export function fft2(w: number, h: number, values: ArrayLike<number>): Spectrum {
    const s: Spectrum = { w, h, re: Float64Array.from(values), im: new Float64Array(w * h) };
    transform2(s, false);
    return s;
}

/** The real part of the inverse transform. The spectrum is used up. */
export function ifft2(s: Spectrum): Float32Array {
    transform2(s, true);
    return Float32Array.from(s.re);
}

/** Angular frequency (radians per pixel) of bin i out of n, in -pi..pi. */
export const angular = (i: number, n: number): number => (2 * Math.PI * (i < n / 2 ? i : i - n)) / n;
