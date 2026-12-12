// Pictures as float planes, with the readers and writers the texture intake needs: PNG in and out (8 and 16 bit),
// baseline JPEG in. No dependency: the PNG side uses node:zlib, the JPEG decoder is written out here.
// A plane holds one channel, row by row from the top, values 0..1 unless said otherwise.

import { deflateSync, inflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

export interface Plane {
    w: number;
    h: number;
    d: Float32Array;
}

/** A picture: 1 (grey), 3 (RGB) or 4 (RGBA) planes of one size. Colour planes are stored as read (sRGB code / 255). */
export interface Picture {
    w: number;
    h: number;
    ch: Plane[];
}

export function plane(w: number, h: number, fill = 0): Plane {
    const d = new Float32Array(w * h);
    if (fill !== 0) d.fill(fill);
    return { w, h, d };
}

export function clonePlane(p: Plane): Plane {
    return { w: p.w, h: p.h, d: new Float32Array(p.d) };
}

export function picture(ch: Plane[]): Picture {
    const first = ch[0];
    if (!first) throw new Error('a picture needs a plane');
    return { w: first.w, h: first.h, ch };
}

export function mapPlane(p: Plane, f: (v: number, i: number) => number): Plane {
    const out = plane(p.w, p.h);
    for (let i = 0; i < p.d.length; i++) out.d[i] = f(p.d[i]!, i);
    return out;
}

export const srgbToLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
export const linearToSrgb = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** Linear luminance (Rec. 709) of an sRGB picture; a grey picture is taken as sRGB grey. */
export function luminance(pic: Picture): Plane {
    const out = plane(pic.w, pic.h);
    const r = pic.ch[0]!.d;
    if (pic.ch.length < 3) {
        for (let i = 0; i < r.length; i++) out.d[i] = srgbToLinear(r[i]!);
        return out;
    }
    const g = pic.ch[1]!.d;
    const b = pic.ch[2]!.d;
    for (let i = 0; i < r.length; i++) {
        out.d[i] = 0.2126 * srgbToLinear(r[i]!) + 0.7152 * srgbToLinear(g[i]!) + 0.0722 * srgbToLinear(b[i]!);
    }
    return out;
}

// ---------------------------------------------------------------------------------------------------------------
// PNG

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

let crcTable: Uint32Array | undefined;
function crc32(buf: Uint8Array, start: number, end: number): number {
    if (!crcTable) {
        crcTable = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            crcTable[n] = c >>> 0;
        }
    }
    let c = 0xffffffff;
    for (let i = start; i < end; i++) c = crcTable[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

export function decodePng(bytes: Uint8Array): Picture {
    for (let i = 0; i < 8; i++) if (bytes[i] !== PNG_SIG[i]) throw new Error('not a PNG file');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 8;
    let w = 0;
    let h = 0;
    let depth = 8;
    let colourType = 0;
    let interlace = 0;
    let palette: Uint8Array | undefined;
    let trns: Uint8Array | undefined;
    const idat: Uint8Array[] = [];
    while (pos < bytes.length) {
        const len = view.getUint32(pos);
        const type = String.fromCharCode(bytes[pos + 4]!, bytes[pos + 5]!, bytes[pos + 6]!, bytes[pos + 7]!);
        const body = bytes.subarray(pos + 8, pos + 8 + len);
        if (type === 'IHDR') {
            w = view.getUint32(pos + 8);
            h = view.getUint32(pos + 12);
            depth = body[8]!;
            colourType = body[9]!;
            interlace = body[12]!;
        } else if (type === 'PLTE') palette = body;
        else if (type === 'tRNS') trns = body;
        else if (type === 'IDAT') idat.push(body);
        else if (type === 'IEND') break;
        pos += 12 + len;
    }
    if (interlace) throw new Error('interlaced PNG is not supported: save it without interlacing');
    if (depth !== 8 && depth !== 16) throw new Error(`PNG bit depth ${depth} is not supported (8 or 16)`);
    const samples = colourType === 0 ? 1 : colourType === 2 ? 3 : colourType === 3 ? 1 : colourType === 4 ? 2 : 4;
    const bps = depth / 8;
    const bpp = samples * bps;
    const stride = w * bpp;
    const total = idat.reduce((n, c) => n + c.length, 0);
    const packed = new Uint8Array(total);
    let o = 0;
    for (const c of idat) {
        packed.set(c, o);
        o += c.length;
    }
    const raw = inflateSync(packed);
    const cur = new Uint8Array(stride);
    let prev = new Uint8Array(stride);
    const rows = new Uint8Array(stride * h);
    for (let y = 0; y < h; y++) {
        const base = y * (stride + 1);
        const filter = raw[base]!;
        for (let x = 0; x < stride; x++) {
            const v = raw[base + 1 + x]!;
            const a = x >= bpp ? cur[x - bpp]! : 0;
            const b = prev[x]!;
            const c = x >= bpp ? prev[x - bpp]! : 0;
            let r: number;
            if (filter === 0) r = v;
            else if (filter === 1) r = v + a;
            else if (filter === 2) r = v + b;
            else if (filter === 3) r = v + ((a + b) >> 1);
            else {
                const p = a + b - c;
                const pa = Math.abs(p - a);
                const pb = Math.abs(p - b);
                const pc = Math.abs(p - c);
                r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
            }
            cur[x] = r & 0xff;
        }
        rows.set(cur, y * stride);
        prev = new Uint8Array(cur);
    }
    const n = w * h;
    const sample = (i: number, s: number): number => {
        const at = i * bpp + s * bps;
        return bps === 1 ? rows[at]! / 255 : ((rows[at]! << 8) | rows[at + 1]!) / 65535;
    };
    const out: Plane[] = [];
    if (colourType === 3) {
        if (!palette) throw new Error('PNG palette missing');
        const hasA = !!trns;
        for (let s = 0; s < (hasA ? 4 : 3); s++) out.push(plane(w, h));
        for (let i = 0; i < n; i++) {
            const idx = rows[i]!;
            for (let s = 0; s < 3; s++) out[s]!.d[i] = palette[idx * 3 + s]! / 255;
            if (hasA) out[3]!.d[i] = (trns![idx] ?? 255) / 255;
        }
    } else {
        for (let s = 0; s < samples; s++) {
            const p = plane(w, h);
            for (let i = 0; i < n; i++) p.d[i] = sample(i, s);
            out.push(p);
        }
        if (colourType === 4) {
            // grey + alpha -> RGBA
            const [g, a] = out as [Plane, Plane];
            return { w, h, ch: [g, clonePlane(g), clonePlane(g), a] };
        }
    }
    return { w, h, ch: out };
}

const to8 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

/** PNG bytes of a picture. `bits` 16 is written for grey pictures only (heights, depths). */
export function encodePng(pic: Picture, bits: 8 | 16 = 8): Uint8Array {
    const { w, h } = pic;
    const samples = pic.ch.length;
    if (samples !== 1 && samples !== 3 && samples !== 4) throw new Error('a PNG takes 1, 3 or 4 planes');
    if (bits === 16 && samples !== 1) throw new Error('16 bit is written for grey pictures only');
    const bps = bits / 8;
    const bpp = samples * bps;
    const stride = w * bpp;
    const rows = new Uint8Array(stride * h);
    for (let s = 0; s < samples; s++) {
        const d = pic.ch[s]!.d;
        if (bits === 8) for (let i = 0; i < w * h; i++) rows[i * bpp + s] = to8(d[i]!);
        else {
            for (let i = 0; i < w * h; i++) {
                const v = d[i]!;
                const q = v <= 0 ? 0 : v >= 1 ? 65535 : Math.round(v * 65535);
                rows[i * 2] = q >> 8;
                rows[i * 2 + 1] = q & 0xff;
            }
        }
    }
    // Per row the filter with the smallest sum of absolute values, of None, Sub, Up and Paeth.
    const raw = new Uint8Array((stride + 1) * h);
    const cand = [new Uint8Array(stride), new Uint8Array(stride), new Uint8Array(stride), new Uint8Array(stride)];
    const filterIds = [0, 1, 2, 4];
    for (let y = 0; y < h; y++) {
        const at = y * stride;
        const sums = [0, 0, 0, 0];
        for (let x = 0; x < stride; x++) {
            const v = rows[at + x]!;
            const a = x >= bpp ? rows[at + x - bpp]! : 0;
            const b = y > 0 ? rows[at - stride + x]! : 0;
            const c = x >= bpp && y > 0 ? rows[at - stride + x - bpp]! : 0;
            const p = a + b - c;
            const pa = Math.abs(p - a);
            const pb = Math.abs(p - b);
            const pc = Math.abs(p - c);
            const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            const vals = [v, (v - a) & 0xff, (v - b) & 0xff, (v - paeth) & 0xff];
            for (let k = 0; k < 4; k++) {
                const f = vals[k]!;
                cand[k]![x] = f;
                sums[k]! += f < 128 ? f : 256 - f;
            }
        }
        let best = 0;
        for (let k = 1; k < 4; k++) if (sums[k]! < sums[best]!) best = k;
        raw[y * (stride + 1)] = filterIds[best]!;
        raw.set(cand[best]!, y * (stride + 1) + 1);
    }
    const z = deflateSync(raw, { level: 6 });
    const chunks: Uint8Array[] = [];
    const chunk = (type: string, body: Uint8Array): void => {
        const c = new Uint8Array(12 + body.length);
        const v = new DataView(c.buffer);
        v.setUint32(0, body.length);
        for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i);
        c.set(body, 8);
        v.setUint32(8 + body.length, crc32(c, 4, 8 + body.length));
        chunks.push(c);
    };
    const ihdr = new Uint8Array(13);
    const iv = new DataView(ihdr.buffer);
    iv.setUint32(0, w);
    iv.setUint32(4, h);
    ihdr[8] = bits;
    ihdr[9] = samples === 1 ? 0 : samples === 3 ? 2 : 6;
    chunk('IHDR', ihdr);
    chunk('IDAT', z);
    chunk('IEND', new Uint8Array(0));
    const size = 8 + chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(size);
    out.set(PNG_SIG, 0);
    let o = 8;
    for (const c of chunks) {
        out.set(c, o);
        o += c.length;
    }
    return out;
}

// ---------------------------------------------------------------------------------------------------------------
// JPEG, baseline and extended sequential Huffman (what cameras, phones and the image generators write).
// Progressive files are refused with a message that says so.

const ZIGZAG = [
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
    35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47,
    55, 62, 63,
];

interface JpegComponent {
    id: number;
    h: number;
    v: number;
    tq: number;
    td: number;
    ta: number;
    pred: number;
    bw: number; // blocks per row
    bh: number;
    data: Float32Array; // bw*8 x bh*8
}

export function decodeJpeg(bytes: Uint8Array): Picture {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('not a JPEG file');
    const qt: Float32Array[] = [];
    const huff: Uint16Array[] = []; // index: class * 4 + id; entry: (length << 8) | symbol, by the next 16 bits
    let comps: JpegComponent[] = [];
    let width = 0;
    let height = 0;
    let restart = 0;
    let adobeTransform = -1;
    let pos = 2;
    const u16 = (p: number): number => (bytes[p]! << 8) | bytes[p + 1]!;
    const cosTable = new Float32Array(64);
    for (let x = 0; x < 8; x++) {
        for (let u = 0; u < 8; u++) {
            cosTable[x * 8 + u] = Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u === 0 ? Math.SQRT1_2 : 1) * 0.5;
        }
    }
    let done = false;
    while (pos < bytes.length && !done) {
        if (bytes[pos] !== 0xff) {
            pos++;
            continue;
        }
        const marker = bytes[pos + 1]!;
        pos += 2;
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xff) continue;
        if (marker === 0xd9) break;
        const len = u16(pos);
        const seg = pos + 2;
        const end = pos + len;
        if (marker === 0xdb) {
            let p = seg;
            while (p < end) {
                const pq = bytes[p]! >> 4;
                const id = bytes[p]! & 15;
                p++;
                const t = new Float32Array(64);
                for (let i = 0; i < 64; i++) {
                    t[ZIGZAG[i]!] = pq ? u16(p) : bytes[p]!;
                    p += pq ? 2 : 1;
                }
                qt[id] = t;
            }
        } else if (marker === 0xc0 || marker === 0xc1) {
            if (bytes[seg] !== 8) throw new Error('JPEG precision other than 8 bit is not supported');
            height = u16(seg + 1);
            width = u16(seg + 3);
            const n = bytes[seg + 5]!;
            comps = [];
            for (let i = 0; i < n; i++) {
                const p = seg + 6 + i * 3;
                comps.push({
                    id: bytes[p]!,
                    h: bytes[p + 1]! >> 4,
                    v: bytes[p + 1]! & 15,
                    tq: bytes[p + 2]!,
                    td: 0,
                    ta: 0,
                    pred: 0,
                    bw: 0,
                    bh: 0,
                    data: new Float32Array(0),
                });
            }
        } else if (marker === 0xc2 || (marker >= 0xc5 && marker <= 0xcf && marker !== 0xc8 && marker !== 0xcc)) {
            throw new Error(
                marker === 0xc2
                    ? 'progressive JPEG is not supported: save the picture as a baseline JPEG or as PNG'
                    : 'this JPEG coding (lossless or arithmetic) is not supported: save it as PNG',
            );
        } else if (marker === 0xc4) {
            let p = seg;
            while (p < end) {
                const tc = bytes[p]! >> 4;
                const th = bytes[p]! & 15;
                p++;
                const counts = bytes.subarray(p, p + 16);
                p += 16;
                const table = new Uint16Array(65536);
                let code = 0;
                for (let l = 1; l <= 16; l++) {
                    for (let k = 0; k < counts[l - 1]!; k++) {
                        const sym = bytes[p++]!;
                        const first = code << (16 - l);
                        const span = 1 << (16 - l);
                        table.fill((l << 8) | sym, first, first + span);
                        code++;
                    }
                    code <<= 1;
                }
                huff[tc * 4 + th] = table;
            }
        } else if (marker === 0xdd) {
            restart = u16(seg);
        } else if (marker === 0xee) {
            if (len >= 14) adobeTransform = bytes[seg + 11]!;
        } else if (marker === 0xda) {
            const ns = bytes[seg]!;
            const scan: JpegComponent[] = [];
            for (let i = 0; i < ns; i++) {
                const cid = bytes[seg + 1 + i * 2]!;
                const tables = bytes[seg + 2 + i * 2]!;
                const comp = comps.find((c) => c.id === cid);
                if (!comp) throw new Error('JPEG scan names an unknown component');
                comp.td = tables >> 4;
                comp.ta = tables & 15;
                scan.push(comp);
            }
            if (ns !== comps.length) throw new Error('JPEG with several scans is not supported: save it as PNG');
            const hmax = Math.max(...comps.map((c) => c.h));
            const vmax = Math.max(...comps.map((c) => c.v));
            const mcuW = Math.ceil(width / (8 * hmax));
            const mcuH = Math.ceil(height / (8 * vmax));
            for (const c of comps) {
                c.bw = mcuW * c.h;
                c.bh = mcuH * c.v;
                c.data = new Float32Array(c.bw * 8 * c.bh * 8);
                c.pred = 0;
            }
            pos = end;
            // The bit reader: 0xFF00 is a stuffed 0xFF; any other marker ends the data (zeros are fed).
            let bitBuf = 0;
            let bitCnt = 0;
            const fill = (): void => {
                while (bitCnt <= 24) {
                    let b = 0;
                    if (pos < bytes.length) {
                        b = bytes[pos]!;
                        if (b === 0xff) {
                            if (bytes[pos + 1] === 0) pos += 2;
                            else b = 0;
                        } else pos++;
                    }
                    bitBuf |= b << (24 - bitCnt);
                    bitCnt += 8;
                }
            };
            const receive = (n: number): number => {
                if (n === 0) return 0;
                fill();
                const v = bitBuf >>> (32 - n);
                bitBuf <<= n;
                bitCnt -= n;
                return v;
            };
            const decode = (table: Uint16Array): number => {
                fill();
                const e = table[bitBuf >>> 16]!;
                const l = e >> 8;
                if (l === 0) throw new Error('JPEG data is damaged (bad Huffman code)');
                bitBuf <<= l;
                bitCnt -= l;
                return e & 0xff;
            };
            const extend = (v: number, n: number): number => (n > 0 && v < 1 << (n - 1) ? v - (1 << n) + 1 : v);
            const block = new Float32Array(64);
            const tmp = new Float32Array(64);
            const decodeBlock = (c: JpegComponent, bx: number, by: number): void => {
                const dc = huff[c.td];
                const ac = huff[4 + c.ta];
                const q = qt[c.tq];
                if (!dc || !ac || !q) throw new Error('JPEG table missing');
                block.fill(0);
                const t = decode(dc);
                c.pred += extend(receive(t), t);
                block[0] = c.pred * q[0]!;
                for (let k = 1; k < 64; ) {
                    const rs = decode(ac);
                    const r = rs >> 4;
                    const s = rs & 15;
                    if (s === 0) {
                        if (r === 15) {
                            k += 16;
                            continue;
                        }
                        break;
                    }
                    k += r;
                    if (k > 63) break;
                    const z = ZIGZAG[k]!;
                    block[z] = extend(receive(s), s) * q[z]!;
                    k++;
                }
                // inverse DCT, rows then columns
                for (let y = 0; y < 8; y++) {
                    for (let x = 0; x < 8; x++) {
                        let s = 0;
                        for (let u = 0; u < 8; u++) s += block[y * 8 + u]! * cosTable[x * 8 + u]!;
                        tmp[y * 8 + x] = s;
                    }
                }
                const stride = c.bw * 8;
                for (let x = 0; x < 8; x++) {
                    for (let y = 0; y < 8; y++) {
                        let s = 0;
                        for (let v = 0; v < 8; v++) s += tmp[v * 8 + x]! * cosTable[y * 8 + v]!;
                        c.data[(by * 8 + y) * stride + bx * 8 + x] = s + 128;
                    }
                }
            };
            const mcus = mcuW * mcuH;
            for (let m = 0; m < mcus; m++) {
                if (restart && m > 0 && m % restart === 0) {
                    bitBuf = 0;
                    bitCnt = 0;
                    while (pos < bytes.length - 1 && !(bytes[pos] === 0xff && bytes[pos + 1]! >= 0xd0 && bytes[pos + 1]! <= 0xd7)) pos++;
                    pos += 2;
                    for (const c of comps) c.pred = 0;
                }
                const mx = m % mcuW;
                const my = (m / mcuW) | 0;
                for (const c of scan) {
                    for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) decodeBlock(c, mx * c.h + h, my * c.v + v);
                }
            }
            done = true;
            continue;
        }
        pos = end;
    }
    if (!width || !comps.length) throw new Error('JPEG has no picture');
    const hmax = Math.max(...comps.map((c) => c.h));
    const vmax = Math.max(...comps.map((c) => c.v));
    // Every component to full size (chroma by linear interpolation between sample centres).
    const full = comps.map((c) => {
        const out = plane(width, height);
        const cw = c.bw * 8;
        const chh = c.bh * 8;
        const sx = c.h / hmax;
        const sy = c.v / vmax;
        if (sx === 1 && sy === 1) {
            for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out.d[y * width + x] = c.data[y * cw + x]!;
            return out;
        }
        const usedW = Math.ceil(width * sx);
        const usedH = Math.ceil(height * sy);
        for (let y = 0; y < height; y++) {
            const fy = Math.min(Math.max((y + 0.5) * sy - 0.5, 0), usedH - 1);
            const y0 = Math.floor(fy);
            const y1 = Math.min(y0 + 1, Math.min(usedH, chh) - 1);
            const ty = fy - y0;
            for (let x = 0; x < width; x++) {
                const fx = Math.min(Math.max((x + 0.5) * sx - 0.5, 0), usedW - 1);
                const x0 = Math.floor(fx);
                const x1 = Math.min(x0 + 1, Math.min(usedW, cw) - 1);
                const tx = fx - x0;
                const a = c.data[y0 * cw + x0]! * (1 - tx) + c.data[y0 * cw + x1]! * tx;
                const b = c.data[y1 * cw + x0]! * (1 - tx) + c.data[y1 * cw + x1]! * tx;
                out.d[y * width + x] = a * (1 - ty) + b * ty;
            }
        }
        return out;
    });
    const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
    if (full.length === 1) return { w: width, h: height, ch: [mapPlane(full[0]!, (v) => clamp01(v / 255))] };
    if (full.length !== 3) throw new Error('JPEG with four components (CMYK) is not supported: save it as RGB');
    const [yp, cb, cr] = full as [Plane, Plane, Plane];
    const r = plane(width, height);
    const g = plane(width, height);
    const b = plane(width, height);
    for (let i = 0; i < width * height; i++) {
        if (adobeTransform === 0) {
            r.d[i] = clamp01(yp.d[i]! / 255);
            g.d[i] = clamp01(cb.d[i]! / 255);
            b.d[i] = clamp01(cr.d[i]! / 255);
            continue;
        }
        const yy = yp.d[i]!;
        const u = cb.d[i]! - 128;
        const v = cr.d[i]! - 128;
        r.d[i] = clamp01((yy + 1.402 * v) / 255);
        g.d[i] = clamp01((yy - 0.344136 * u - 0.714136 * v) / 255);
        b.d[i] = clamp01((yy + 1.772 * u) / 255);
    }
    return { w: width, h: height, ch: [r, g, b] };
}

// ---------------------------------------------------------------------------------------------------------------
// JPEG out: baseline, 8 bit, no subsampling, the standard's own tables. For the pictures a program asks for as .jpg.

const hex = (s: string): number[] => s.trim().split(/\s+/).map((v) => parseInt(v, 16));
const Q_LUM = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const Q_CHROMA = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...new Array<number>(32).fill(99)];
const DC_BITS = [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0]];
const DC_VALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const AC_BITS = [[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77]];
const AC_VALS = [
    hex(`01 02 03 00 04 11 05 12 21 31 41 06 13 51 61 07 22 71 14 32 81 91 a1 08 23 42 b1 c1 15 52 d1 f0
         24 33 62 72 82 09 0a 16 17 18 19 1a 25 26 27 28 29 2a 34 35 36 37 38 39 3a 43 44 45 46 47 48 49
         4a 53 54 55 56 57 58 59 5a 63 64 65 66 67 68 69 6a 73 74 75 76 77 78 79 7a 83 84 85 86 87 88 89
         8a 92 93 94 95 96 97 98 99 9a a2 a3 a4 a5 a6 a7 a8 a9 aa b2 b3 b4 b5 b6 b7 b8 b9 ba c2 c3 c4 c5
         c6 c7 c8 c9 ca d2 d3 d4 d5 d6 d7 d8 d9 da e1 e2 e3 e4 e5 e6 e7 e8 e9 ea f1 f2 f3 f4 f5 f6 f7 f8
         f9 fa`),
    hex(`00 01 02 03 11 04 05 21 31 06 12 41 51 07 61 71 13 22 32 81 08 14 42 91 a1 b1 c1 09 23 33 52 f0
         15 62 72 d1 0a 16 24 34 e1 25 f1 17 18 19 1a 26 27 28 29 2a 35 36 37 38 39 3a 43 44 45 46 47 48
         49 4a 53 54 55 56 57 58 59 5a 63 64 65 66 67 68 69 6a 73 74 75 76 77 78 79 7a 82 83 84 85 86 87
         88 89 8a 92 93 94 95 96 97 98 99 9a a2 a3 a4 a5 a6 a7 a8 a9 aa b2 b3 b4 b5 b6 b7 b8 b9 ba c2 c3
         c4 c5 c6 c7 c8 c9 ca d2 d3 d4 d5 d6 d7 d8 d9 da e2 e3 e4 e5 e6 e7 e8 e9 ea f2 f3 f4 f5 f6 f7 f8
         f9 fa`),
];

/** Code and length for every symbol of a Huffman table given as the file stores it. */
function huffCodes(bits: number[], vals: number[]): { code: Uint16Array; size: Uint8Array } {
    if (bits.reduce((s, v) => s + v, 0) !== vals.length || new Set(vals).size !== vals.length) throw new Error('a JPEG Huffman table is not whole');
    const code = new Uint16Array(256);
    const size = new Uint8Array(256);
    let c = 0;
    let k = 0;
    for (let len = 1; len <= 16; len++) {
        for (let i = 0; i < bits[len - 1]!; i++) {
            code[vals[k]!] = c++;
            size[vals[k]!] = len;
            k++;
        }
        c <<= 1;
    }
    return { code, size };
}

/** A picture (grey, or RGB; alpha is dropped) as a baseline JPEG. `quality` 1..100. */
export function encodeJpeg(pic: Picture, quality = 92): Uint8Array {
    const { w, h } = pic;
    const grey = pic.ch.length < 3;
    const comps = grey ? 1 : 3;
    const scale = quality < 50 ? 5000 / quality : 200 - 2 * quality;
    const qt = [Q_LUM, Q_CHROMA].map((t) => t.map((v) => Math.min(255, Math.max(1, Math.floor((v * scale + 50) / 100)))));
    const dc = DC_BITS.map((b) => huffCodes(b, DC_VALS));
    const ac = AC_BITS.map((b, i) => huffCodes(b, AC_VALS[i]!));
    const out: number[] = [];
    const u16be = (v: number): void => void out.push((v >> 8) & 255, v & 255);
    const marker = (m: number, body: number[]): void => {
        out.push(0xff, m);
        u16be(body.length + 2);
        for (const v of body) out.push(v);
    };
    out.push(0xff, 0xd8);
    marker(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
    for (let t = 0; t < (grey ? 1 : 2); t++) marker(0xdb, [t, ...ZIGZAG.map((z) => qt[t]![z]!)]);
    marker(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, comps, ...Array.from({ length: comps }, (_, i) => [i + 1, 0x11, i === 0 ? 0 : 1]).flat()]);
    for (let t = 0; t < (grey ? 1 : 2); t++) {
        marker(0xc4, [t, ...DC_BITS[t]!, ...DC_VALS]);
        marker(0xc4, [0x10 | t, ...AC_BITS[t]!, ...AC_VALS[t]!]);
    }
    marker(0xda, [comps, ...Array.from({ length: comps }, (_, i) => [i + 1, i === 0 ? 0 : 0x11]).flat(), 0, 63, 0]);
    // the planes as Y, Cb, Cr in 0..255 less 128
    const n = w * h;
    const planes: Float32Array[] = [];
    const to255 = (v: number): number => Math.min(255, Math.max(0, v * 255));
    if (grey) planes.push(Float32Array.from(pic.ch[0]!.d, (v) => to255(v) - 128));
    else {
        const y = new Float32Array(n);
        const cb = new Float32Array(n);
        const cr = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const r = to255(pic.ch[0]!.d[i]!);
            const g = to255(pic.ch[1]!.d[i]!);
            const b = to255(pic.ch[2]!.d[i]!);
            y[i] = 0.299 * r + 0.587 * g + 0.114 * b - 128;
            cb[i] = -0.168736 * r - 0.331264 * g + 0.5 * b;
            cr[i] = 0.5 * r - 0.418688 * g - 0.081312 * b;
        }
        planes.push(y, cb, cr);
    }
    const cosT = new Float32Array(64);
    for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) cosT[u * 8 + x] = Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u === 0 ? Math.SQRT1_2 : 1) * 0.5;
    let acc = 0;
    let nbits = 0;
    const put = (code: number, len: number): void => {
        acc = (acc << len) | (code & ((1 << len) - 1));
        nbits += len;
        while (nbits >= 8) {
            const byte = (acc >> (nbits - 8)) & 255;
            out.push(byte);
            if (byte === 255) out.push(0);
            nbits -= 8;
        }
        acc &= (1 << nbits) - 1;
    };
    const category = (v: number): number => {
        let a = Math.abs(v);
        let c = 0;
        while (a) {
            a >>= 1;
            c++;
        }
        return c;
    };
    const block = new Float32Array(64);
    const tmp = new Float32Array(64);
    const coef = new Int32Array(64);
    const last = new Int32Array(comps);
    for (let by = 0; by < h; by += 8) {
        for (let bx = 0; bx < w; bx += 8) {
            for (let ci = 0; ci < comps; ci++) {
                const src = planes[ci]!;
                const t = ci === 0 ? 0 : 1;
                for (let y = 0; y < 8; y++) {
                    const row = Math.min(h - 1, by + y) * w;
                    for (let x = 0; x < 8; x++) block[y * 8 + x] = src[row + Math.min(w - 1, bx + x)]!;
                }
                // rows, then columns
                for (let y = 0; y < 8; y++) {
                    for (let u = 0; u < 8; u++) {
                        let sum = 0;
                        for (let x = 0; x < 8; x++) sum += block[y * 8 + x]! * cosT[u * 8 + x]!;
                        tmp[y * 8 + u] = sum;
                    }
                }
                for (let u = 0; u < 8; u++) {
                    for (let v = 0; v < 8; v++) {
                        let sum = 0;
                        for (let y = 0; y < 8; y++) sum += tmp[y * 8 + u]! * cosT[v * 8 + y]!;
                        coef[v * 8 + u] = Math.round(sum / qt[t]![v * 8 + u]!);
                    }
                }
                const diff = coef[0]! - last[ci]!;
                last[ci] = coef[0]!;
                const cat = category(diff);
                put(dc[t]!.code[cat]!, dc[t]!.size[cat]!);
                if (cat) put(diff < 0 ? diff + (1 << cat) - 1 : diff, cat);
                let run = 0;
                for (let k = 1; k < 64; k++) {
                    const v = coef[ZIGZAG[k]!]!;
                    if (v === 0) {
                        run++;
                        continue;
                    }
                    while (run > 15) {
                        put(ac[t]!.code[0xf0]!, ac[t]!.size[0xf0]!);
                        run -= 16;
                    }
                    const c = category(v);
                    const sym = (run << 4) | c;
                    put(ac[t]!.code[sym]!, ac[t]!.size[sym]!);
                    put(v < 0 ? v + (1 << c) - 1 : v, c);
                    run = 0;
                }
                if (run) put(ac[t]!.code[0]!, ac[t]!.size[0]!);
            }
        }
    }
    if (nbits) put(0x7f, 8 - nbits);
    out.push(0xff, 0xd9);
    return Uint8Array.from(out);
}

// ---------------------------------------------------------------------------------------------------------------
// Files

export function readPicture(path: string): Picture {
    const bytes = new Uint8Array(readFileSync(path));
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return decodePng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return decodeJpeg(bytes);
    throw new Error(`${path}: neither a PNG nor a JPEG file`);
}

export function writePng(path: string, pic: Picture, bits: 8 | 16 = 8): void {
    writeFileSync(path, encodePng(pic, bits));
}

export function writeJpeg(path: string, pic: Picture, quality = 92): void {
    writeFileSync(path, encodeJpeg(pic, quality));
}

// ---------------------------------------------------------------------------------------------------------------
// Sampling and resizing

const wrapIndex = (i: number, n: number): number => ((i % n) + n) % n;
const clampIndex = (i: number, n: number): number => (i < 0 ? 0 : i >= n ? n - 1 : i);

/** Bilinear sample at pixel-centre coordinates (x 0 = the centre of the first pixel). */
export function sampleBilinear(p: Plane, x: number, y: number, wrap: boolean): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const ix0 = wrap ? wrapIndex(x0, p.w) : clampIndex(x0, p.w);
    const ix1 = wrap ? wrapIndex(x0 + 1, p.w) : clampIndex(x0 + 1, p.w);
    const iy0 = wrap ? wrapIndex(y0, p.h) : clampIndex(y0, p.h);
    const iy1 = wrap ? wrapIndex(y0 + 1, p.h) : clampIndex(y0 + 1, p.h);
    const a = p.d[iy0 * p.w + ix0]! * (1 - tx) + p.d[iy0 * p.w + ix1]! * tx;
    const b = p.d[iy1 * p.w + ix0]! * (1 - tx) + p.d[iy1 * p.w + ix1]! * tx;
    return a * (1 - ty) + b * ty;
}

/**
 * A plane at a new size. Each axis is filtered on its own with a triangle kernel as wide as the larger of the two
 * pixel sizes, so it is linear interpolation going up and an area average going down. `wrap` treats the plane as a tile.
 */
export function resizePlane(p: Plane, w: number, h: number, wrap = false): Plane {
    const axis = (src: Float32Array, sw: number, sh: number, dw: number): Float32Array => {
        const out = new Float32Array(dw * sh);
        const scale = sw / dw;
        const support = Math.max(1, scale);
        for (let x = 0; x < dw; x++) {
            const centre = (x + 0.5) * scale - 0.5;
            const lo = Math.ceil(centre - support);
            const hi = Math.floor(centre + support);
            const idx: number[] = [];
            const wts: number[] = [];
            let sum = 0;
            for (let i = lo; i <= hi; i++) {
                const wt = 1 - Math.abs(i - centre) / support;
                if (wt <= 0) continue;
                idx.push(wrap ? wrapIndex(i, sw) : clampIndex(i, sw));
                wts.push(wt);
                sum += wt;
            }
            for (let y = 0; y < sh; y++) {
                let s = 0;
                for (let k = 0; k < idx.length; k++) s += src[y * sw + idx[k]!]! * wts[k]!;
                out[y * dw + x] = s / sum;
            }
        }
        return out;
    };
    const transpose = (src: Float32Array, sw: number, sh: number): Float32Array => {
        const out = new Float32Array(sw * sh);
        for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) out[x * sh + y] = src[y * sw + x]!;
        return out;
    };
    const a = axis(p.d, p.w, p.h, w); // w x p.h
    const at = transpose(a, w, p.h); // p.h x w
    const b = axis(at, p.h, w, h); // h x w
    return { w, h, d: transpose(b, h, w) };
}

export function resizePicture(pic: Picture, w: number, h: number, wrap = false): Picture {
    return { w, h, ch: pic.ch.map((c) => resizePlane(c, w, h, wrap)) };
}

/** A rectangle out of a plane; with `wrap` the rectangle may run over the edges of a tile. */
export function cropPlane(p: Plane, x0: number, y0: number, w: number, h: number, wrap = false): Plane {
    const out = plane(w, h);
    for (let y = 0; y < h; y++) {
        const sy = wrap ? wrapIndex(y0 + y, p.h) : clampIndex(y0 + y, p.h);
        for (let x = 0; x < w; x++) {
            const sx = wrap ? wrapIndex(x0 + x, p.w) : clampIndex(x0 + x, p.w);
            out.d[y * w + x] = p.d[sy * p.w + sx]!;
        }
    }
    return out;
}

/** One pass of a box average `size` px wide (odd) along x, by a running sum. */
function boxPass(src: Float32Array, w: number, h: number, size: number, wrap: boolean): Float32Array {
    const out = new Float32Array(w * h);
    const r = (size - 1) >> 1;
    const inv = 1 / size;
    for (let y = 0; y < h; y++) {
        const o = y * w;
        const at = (x: number): number => src[o + (wrap ? ((x % w) + w) % w : x < 0 ? 0 : x >= w ? w - 1 : x)]!;
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += at(i);
        for (let x = 0; x < w; x++) {
            out[o + x] = sum * inv;
            sum += at(x + r + 1) - at(x - r);
        }
    }
    return out;
}

function transposed(src: Float32Array, w: number, h: number): Float32Array {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + y] = src[y * w + x]!;
    return out;
}

/**
 * Gaussian blur. `wrap` for tiles, else the edge pixel is repeated. Small blurs by the kernel itself; from a sigma of
 * 2.5 px by three box averages, which comes within a few percent of it and does not slow down with the size.
 */
export function blur(p: Plane, sigma: number, wrap = false): Plane {
    if (sigma <= 0) return clonePlane(p);
    const { w, h } = p;
    if (sigma >= 2.5) {
        const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
        let lower = Math.floor(ideal);
        if (lower % 2 === 0) lower--;
        const upper = lower + 2;
        const m = Math.round((12 * sigma * sigma - 3 * lower * lower - 12 * lower - 9) / (-4 * lower - 4));
        let d: Float32Array = p.d;
        for (let i = 0; i < 3; i++) d = boxPass(d, w, h, i < m ? lower : upper, wrap);
        d = transposed(d, w, h);
        for (let i = 0; i < 3; i++) d = boxPass(d, h, w, i < m ? lower : upper, wrap);
        return { w, h, d: transposed(d, h, w) };
    }
    const radius = Math.max(1, Math.ceil(sigma * 3));
    const k = new Float32Array(radius * 2 + 1);
    let sum = 0;
    for (let i = -radius; i <= radius; i++) {
        const v = Math.exp((-i * i) / (2 * sigma * sigma));
        k[i + radius] = v;
        sum += v;
    }
    for (let i = 0; i < k.length; i++) k[i]! /= sum;
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let s = 0;
            for (let i = -radius; i <= radius; i++) {
                const xx = wrap ? wrapIndex(x + i, w) : clampIndex(x + i, w);
                s += p.d[y * w + xx]! * k[i + radius]!;
            }
            tmp[y * w + x] = s;
        }
    }
    for (let y = 0; y < h; y++) {
        for (let i = -radius; i <= radius; i++) {
            const yy = wrap ? wrapIndex(y + i, h) : clampIndex(y + i, h);
            const kv = k[i + radius]!;
            const src = yy * w;
            const dst = y * w;
            for (let x = 0; x < w; x++) out[dst + x]! += tmp[src + x]! * kv;
        }
    }
    return { w, h, d: out };
}

export interface Stats {
    mean: number;
    std: number;
    min: number;
    max: number;
}

export function stats(p: Plane, mask?: Plane): Stats {
    let n = 0;
    let s = 0;
    let s2 = 0;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < p.d.length; i++) {
        if (mask && mask.d[i]! < 0.5) continue;
        const v = p.d[i]!;
        n++;
        s += v;
        s2 += v * v;
        if (v < min) min = v;
        if (v > max) max = v;
    }
    const mean = n ? s / n : 0;
    return { mean, std: n ? Math.sqrt(Math.max(0, s2 / n - mean * mean)) : 0, min, max };
}

/** The value below which the fraction `q` of the plane's values lie (by a 4096-bin histogram of min..max). */
export function percentile(p: Plane, q: number, mask?: Plane): number {
    const st = stats(p, mask);
    if (!(st.max > st.min)) return st.min;
    const bins = 4096;
    const hist = new Float64Array(bins);
    let n = 0;
    const scale = (bins - 1) / (st.max - st.min);
    for (let i = 0; i < p.d.length; i++) {
        if (mask && mask.d[i]! < 0.5) continue;
        hist[Math.round((p.d[i]! - st.min) * scale)]! += 1;
        n++;
    }
    let acc = 0;
    for (let b = 0; b < bins; b++) {
        acc += hist[b]!;
        if (acc >= q * n) return st.min + b / scale;
    }
    return st.max;
}

/** Pearson correlation of two planes of one size. */
export function correlation(a: Plane, b: Plane, mask?: Plane): number {
    let n = 0;
    let sa = 0;
    let sb = 0;
    let saa = 0;
    let sbb = 0;
    let sab = 0;
    for (let i = 0; i < a.d.length; i++) {
        if (mask && mask.d[i]! < 0.5) continue;
        const x = a.d[i]!;
        const y = b.d[i]!;
        n++;
        sa += x;
        sb += y;
        saa += x * x;
        sbb += y * y;
        sab += x * y;
    }
    if (!n) return 0;
    const cov = sab / n - (sa / n) * (sb / n);
    const va = saa / n - (sa / n) ** 2;
    const vb = sbb / n - (sb / n) ** 2;
    return va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0;
}

/** Pictures side by side on one sheet (all scaled to `cell` px), `cols` per row, for looking at. */
export function contactSheet(pics: Picture[], cell: number, cols: number, gap = 4): Picture {
    const rows = Math.ceil(pics.length / cols);
    const w = cols * cell + (cols + 1) * gap;
    const h = rows * cell + (rows + 1) * gap;
    const out = [plane(w, h, 0.5), plane(w, h, 0.5), plane(w, h, 0.5)];
    pics.forEach((pic, i) => {
        const small = resizePicture(pic, cell, Math.round((cell * pic.h) / pic.w));
        const ox = gap + (i % cols) * (cell + gap);
        const oy = gap + Math.floor(i / cols) * (cell + gap);
        const alpha = small.ch.length === 4 ? small.ch[3]! : undefined;
        for (let y = 0; y < Math.min(small.h, cell); y++) {
            for (let x = 0; x < small.w; x++) {
                const a = alpha ? alpha.d[y * small.w + x]! : 1;
                const checker = ((x >> 4) + (y >> 4)) & 1 ? 0.62 : 0.42;
                for (let c = 0; c < 3; c++) {
                    const src = small.ch[small.ch.length >= 3 ? c : 0]!.d[y * small.w + x]!;
                    out[c]!.d[(oy + y) * w + ox + x] = src * a + checker * (1 - a);
                }
            }
        }
    });
    return { w, h, ch: out };
}
