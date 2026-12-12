// Leaf intake: a picture of one flat leaf on a plain background (white paper under a phone, a scanner's lid, an image
// generator's sheet, or a cut-out with alpha) in, the maps a leaf needs out, the leaf upright with its stalk at the
// bottom centre. The steps: mask, loose specks out, light evened, pose, colour drawn out under the edge, a normal from
// the midrib, the veins and the blade's fold, a thickness map for light through the leaf, the back side from the front.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { blur, cropPlane, linearToSrgb, type Picture, type Plane, percentile, plane, readPicture, sampleBilinear, srgbToLinear, writePng } from './image';
import { type Provenance, provenanceJson } from './check';
import { normalPicture } from './maps';
import { bleed, cleanMask, distanceInside, maskPlane, parts } from './mask';

/**
 * What the picture shows. A `leaf` or a `leaflet` is a blade: holes are closed, the midrib and the veins are looked
 * for and shape the normal. A `needle-shoot`, a `needle-bundle` or a `scale-spray` is many thin parts: the gaps
 * between them stay open, and the normal rounds each part across its width.
 */
export type LeafUnit = 'leaf' | 'leaflet' | 'needle-shoot' | 'needle-bundle' | 'scale-spray';
const isBlade = (u: LeafUnit): boolean => u === 'leaf' || u === 'leaflet';

export interface LeafOptions {
    /** The leaf's length in metres, stalk end to tip. */
    length: number;
    /** Side of the square the leaf is written into, px. */
    size?: number;
    /** Where the stalk is in the picture; 'auto' looks for the thin end and falls back to the picture's bottom. */
    petiole?: 'auto' | 'bottom' | 'top' | 'left' | 'right';
    /** A rectangle of the picture to work in (x, y, w, h), for a leaf cut out of a larger picture. */
    crop?: [number, number, number, number];
    /** A point on the leaf (in the cropped picture), when the largest shape is not the one wanted. */
    seed?: [number, number];
    unit?: LeafUnit;
    /** Source px from the shape's edge whose colour is not trusted (a pale halo of background): replaced from inside. */
    rim?: number;
}

/** What the intake measured on the way: the check report is made from these. */
export interface LeafNumbers {
    unit: LeafUnit;
    ownAlpha: boolean;
    specks: number;
    holes: number;
    /** Other shapes in the picture at least a tenth as large as the one kept. */
    otherParts: number;
    /** Px of the kept shape on the picture's (or the crop's) edge. */
    touchesBorder: number;
    /** The background's brightness, lightest against darkest, as a share; null with an own alpha. */
    lightRange: number | null;
    /** The shape's brightness tilt, lightest side against darkest, as a share. */
    tilt: number;
    stalkFound: boolean;
    /** Share of the length the midrib was seen on; 0 for a unit that has none. */
    midribSeen: number;
    sourceLengthPx: number;
    setLengthPx: number;
    /** Brightness of the source's outermost 2 px against the colour 4 to 8 px inside. */
    sourceRim: number;
    /** Brightness just outside the written alpha edge against just inside. */
    edgeLum: number;
    /** Share of the square the shape fills. */
    fill: number;
}

export interface LeafSet {
    size: number;
    /** Metres the square covers. */
    metres: number;
    lengthMetres: number;
    widthMetres: number;
    /** Front: sRGB colour with alpha, colour drawn out under the edge. */
    albedo: Picture;
    normal: Picture;
    /** 1 is thick (midrib, stalk), low is the thin blade: what stops light going through. */
    thickness: Plane;
    /** The under side, as seen from below: mirrored left to right. */
    albedoBack: Picture;
    normalBack: Picture;
    /** Where the stalk starts and where the tip is, as shares of the square from its bottom left. */
    base: [number, number];
    tip: [number, number];
    /** The midrib from base to tip, as shares of the square from its bottom left. */
    midrib: [number, number][];
    roughness: { front: number; back: number };
    unit: LeafUnit;
    numbers?: LeafNumbers;
    report: string[];
}

const lum3 = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Otsu's threshold of values in 0..max. */
function otsu(values: Float32Array, max: number): number {
    const bins = 256;
    const hist = new Float64Array(bins);
    for (const v of values) hist[Math.min(bins - 1, Math.max(0, Math.floor((v / max) * bins)))]! += 1;
    const total = values.length;
    let sumAll = 0;
    for (let i = 0; i < bins; i++) sumAll += i * hist[i]!;
    let wB = 0;
    let sumB = 0;
    let best = 0;
    let bestVar = -1;
    for (let i = 0; i < bins; i++) {
        wB += hist[i]!;
        if (!wB) continue;
        const wF = total - wB;
        if (!wF) break;
        sumB += i * hist[i]!;
        const mB = sumB / wB;
        const mF = (sumAll - sumB) / wF;
        const between = wB * wF * (mB - mF) ** 2;
        if (between > bestVar) {
            bestVar = between;
            best = i;
        }
    }
    return ((best + 1) / bins) * max;
}

/** Least squares fit of `1, x, y` (and `x2, xy, y2` with `quadratic`) to values at points; returns the evaluator. */
function fitSurface(xs: number[], ys: number[], vs: number[], quadratic: boolean): (x: number, y: number) => number {
    const terms = (x: number, y: number): number[] => (quadratic ? [1, x, y, x * x, x * y, y * y] : [1, x, y]);
    const k = quadratic ? 6 : 3;
    const m = Array.from({ length: k }, () => new Float64Array(k + 1));
    for (let i = 0; i < xs.length; i++) {
        const t = terms(xs[i]!, ys[i]!);
        for (let a = 0; a < k; a++) {
            m[a]![k]! += t[a]! * vs[i]!;
            for (let b = 0; b < k; b++) m[a]![b]! += t[a]! * t[b]!;
        }
    }
    for (let c = 0; c < k; c++) {
        let p = c;
        for (let r = c + 1; r < k; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
        [m[c], m[p]] = [m[p]!, m[c]!];
        const d = m[c]![c]!;
        if (Math.abs(d) < 1e-12) continue;
        for (let r = 0; r < k; r++) {
            if (r === c) continue;
            const f = m[r]![c]! / d;
            for (let j = c; j <= k; j++) m[r]![j]! -= f * m[c]![j]!;
        }
    }
    const coef = m.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[k]! / row[i]!));
    return (x, y) => terms(x, y).reduce((s, t, i) => s + t * coef[i]!, 0);
}

export function leafIntake(source: Picture, opt: LeafOptions): LeafSet {
    const S = opt.size ?? 512;
    const unit = opt.unit ?? 'leaf';
    const blade = isBlade(unit);
    const report: string[] = [];
    let pic = source;
    if (opt.crop) {
        const [cx, cy, cw, ch] = opt.crop;
        pic = { w: cw, h: ch, ch: source.ch.map((c) => cropPlane(c, cx, cy, cw, ch)) };
    }
    const { w, h } = pic;
    const n = w * h;
    if (pic.ch.length < 3) throw new Error('the leaf picture must be in colour');
    const lin = pic.ch.slice(0, 3).map((c) => ({ w, h, d: c.d.map(srgbToLinear) })) as [Plane, Plane, Plane];

    // 1. The mask. A cut-out brings its own; otherwise the border of the picture is the background, and a pixel is
    //    leaf when its colour (brightness set aside, so a shadow on the paper stays paper) is far from it,
    //    or when it is much darker than any shadow.
    const alphaIn = pic.ch[3];
    let transparent = 0;
    if (alphaIn) for (let i = 0; i < n; i++) if (alphaIn.d[i]! < 0.5) transparent++;
    const hasAlpha = !!alphaIn && transparent > n * 0.02;
    const rough = new Uint8Array(n);
    let background: [number, number, number] | undefined;
    if (hasAlpha) {
        for (let i = 0; i < n; i++) rough[i] = alphaIn!.d[i]! >= 0.5 ? 1 : 0;
        report.push('mask: from the picture\'s own alpha');
    } else {
        const ring = Math.max(2, Math.round(Math.min(w, h) * 0.03));
        const samples: number[][] = [[], [], []];
        for (let y = 0; y < h; y += 2) {
            for (let x = 0; x < w; x += 2) {
                if (x >= ring && x < w - ring && y >= ring && y < h - ring) continue;
                for (let c = 0; c < 3; c++) samples[c]!.push(lin[c]!.d[y * w + x]!);
            }
        }
        const median = (a: number[]): number => a.sort((p, q) => p - q)[a.length >> 1]!;
        background = [median(samples[0]!), median(samples[1]!), median(samples[2]!)];
        const bgL = lum3(...background);
        const soft = lin.map((c) => blur(c, 1)) as [Plane, Plane, Plane];
        const chroma = new Float32Array(n);
        const dark = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const r = soft[0].d[i]!;
            const g = soft[1].d[i]!;
            const b = soft[2].d[i]!;
            const l = Math.max(1e-4, lum3(r, g, b));
            chroma[i] = Math.hypot(r / l - background[0] / bgL, g / l - background[1] / bgL, b / l - background[2] / bgL);
            dark[i] = l / bgL;
        }
        const limit = Math.max(0.08, otsu(chroma, 1.5));
        for (let i = 0; i < n; i++) rough[i] = chroma[i]! > limit || dark[i]! < 0.4 ? 1 : 0;
        report.push(`mask: against the border's colour (linear ${background.map((v) => v.toFixed(2)).join(', ')}), colour distance over ${limit.toFixed(2)}`);
    }
    const cleaned = cleanMask(w, h, rough, opt.seed, blade ? 0.01 : 0);
    const mask = cleaned.mask;
    let area = 0;
    for (let i = 0; i < n; i++) area += mask[i]!;
    if (area < 64) throw new Error('no leaf found in the picture');
    // other shapes of a size with the kept one (a second leaf, a cluster's neighbour), and the kept shape on the edge
    const all = parts(w, h, rough);
    let otherParts = -1; // the kept shape is one of them
    for (let id = 1; id < all.areas.length; id++) if (all.areas[id]! >= area * 0.1) otherParts++;
    otherParts = Math.max(0, otherParts);
    let touchesBorder = 0;
    for (let x = 0; x < w; x++) touchesBorder += mask[x]! + mask[(h - 1) * w + x]!;
    for (let y = 0; y < h; y++) touchesBorder += mask[y * w]! + mask[y * w + w - 1]!;
    let lightRange: number | null = null;
    report.push(`loose specks removed: ${cleaned.specks}; small holes filled: ${cleaned.holes}`);

    // 2. Light evened out. The plain background is the measure of the light across the picture: a smooth surface is
    //    fitted to its brightness away from the leaf and its shadow, and divided out. Then the leaf's own brightness
    //    is levelled along and across (a tilt only: its markings stay).
    const dist = distanceInside(w, h, mask);
    if (background) {
        const far = new Uint8Array(n);
        const grown = blur(maskPlane(w, h, mask), Math.max(4, Math.min(w, h) * 0.04));
        const xs: number[] = [];
        const ys: number[] = [];
        const vs: number[] = [];
        const step = Math.max(1, Math.round(Math.min(w, h) / 200));
        for (let y = 0; y < h; y += step) {
            for (let x = 0; x < w; x += step) {
                const i = y * w + x;
                if (grown.d[i]! > 0.02 || rough[i]) continue;
                far[i] = 1;
                xs.push(x / w - 0.5);
                ys.push(y / h - 0.5);
                vs.push(Math.log(Math.max(1e-4, lum3(lin[0].d[i]!, lin[1].d[i]!, lin[2].d[i]!))));
            }
        }
        if (xs.length > 200) {
            const fit = fitSurface(xs, ys, vs, true);
            const centre = fit(0, 0);
            let lo = Infinity;
            let hi = -Infinity;
            for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) {
                    const f = fit(x / w - 0.5, y / h - 0.5) - centre;
                    lo = Math.min(lo, f);
                    hi = Math.max(hi, f);
                    const k = Math.exp(-f);
                    const i = y * w + x;
                    for (const c of lin) c.d[i]! *= k;
                }
            }
            lightRange = Math.exp(hi - lo) - 1;
            report.push(`light across the background: ${((Math.exp(lo) - 1) * 100).toFixed(0)} % to +${((Math.exp(hi) - 1) * 100).toFixed(0)} %, divided out`);
        } else report.push('light across the background: too little background to measure');
    }
    let tilt = 0;
    {
        const xs: number[] = [];
        const ys: number[] = [];
        const vs: number[] = [];
        // thin parts (needles) have no pixel 3 px inside: take what there is
        const deep = area > 0 && blade ? 3 : 1;
        for (let y = 0; y < h; y += 2) {
            for (let x = 0; x < w; x += 2) {
                const i = y * w + x;
                if (dist.d[i]! < deep) continue;
                xs.push(x / w - 0.5);
                ys.push(y / h - 0.5);
                vs.push(Math.log(Math.max(1e-4, lum3(lin[0].d[i]!, lin[1].d[i]!, lin[2].d[i]!))));
            }
        }
        const fit = fitSurface(xs, ys, vs, false);
        const centre = fit(0, 0);
        let lo = Infinity;
        let hi = -Infinity;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                const f = fit(x / w - 0.5, y / h - 0.5) - centre;
                if (mask[i]) {
                    lo = Math.min(lo, f);
                    hi = Math.max(hi, f);
                }
                // thin parts are not levelled: along a bundle the tilt is its sheath against its needles, not the light
                if (!blade) continue;
                const k = Math.exp(-f);
                for (const c of lin) c.d[i]! *= k;
            }
        }
        tilt = Math.exp(hi - lo) - 1;
        report.push(`brightness tilt over the ${blade ? 'leaf' : 'shape'}: ${(tilt * 100).toFixed(0)} % from its darkest side to its lightest, ${blade ? 'levelled' : 'left as it is (thin parts: the tilt is as likely their own colour)'}`);
    }
    // the rim as the source has it: a pale halo of background shows as a rim lighter than the colour inside
    let sourceRim = 1;
    {
        let rimSum = 0;
        let rimCount = 0;
        let inSum = 0;
        let inCount = 0;
        for (let i = 0; i < n; i++) {
            const d = dist.d[i]!;
            if (d <= 0) continue;
            const l = lum3(lin[0].d[i]!, lin[1].d[i]!, lin[2].d[i]!);
            if (d <= 2) {
                rimSum += l;
                rimCount++;
            } else if (d >= 4 && d <= 8) {
                inSum += l;
                inCount++;
            }
        }
        if (rimCount && inCount) sourceRim = rimSum / rimCount / (inSum / inCount);
    }

    // 3. Pose: the long axis of the shape, the stalk end at the bottom.
    let mx = 0;
    let my = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) (mx += x), (my += y);
    mx /= area;
    my /= area;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (!mask[y * w + x]) continue;
            sxx += (x - mx) ** 2;
            syy += (y - my) ** 2;
            sxy += (x - mx) * (y - my);
        }
    }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    let ax = Math.cos(angle);
    let ay = Math.sin(angle);
    // extent and width along the axis
    const slices = 100;
    let tMin = Infinity;
    let tMax = -Infinity;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (!mask[y * w + x]) continue;
            const t = (x - mx) * ax + (y - my) * ay;
            tMin = Math.min(tMin, t);
            tMax = Math.max(tMax, t);
        }
    }
    const lo = new Float32Array(slices).fill(Infinity);
    const hi = new Float32Array(slices).fill(-Infinity);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (!mask[y * w + x]) continue;
            const t = (x - mx) * ax + (y - my) * ay;
            const s = -(x - mx) * ay + (y - my) * ax;
            const k = Math.min(slices - 1, Math.floor(((t - tMin) / (tMax - tMin)) * slices));
            lo[k] = Math.min(lo[k]!, s);
            hi[k] = Math.max(hi[k]!, s);
        }
    }
    const width = Array.from({ length: slices }, (_, k) => (hi[k]! >= lo[k]! ? hi[k]! - lo[k]! + 1 : 0));
    const widest = Math.max(...width);
    const thinRun = (fromEnd: boolean): number => {
        let c = 0;
        for (let k = 0; k < slices; k++) {
            if (width[fromEnd ? slices - 1 - k : k]! < widest * 0.12) c++;
            else break;
        }
        return c;
    };
    const runStart = thinRun(false);
    const runEnd = thinRun(true);
    let baseAtStart: boolean; // the stalk is at tMin
    let stalkFound = false;
    const want = opt.petiole ?? 'auto';
    if (want === 'auto' && !blade) {
        // thin parts: the foot is where they join (a bundle's sheath, a shoot's cut twig), the end the shape is
        // narrow across; at the other end the needles stand apart. A needle's point is thin too, so the thin end says nothing.
        const end = Math.max(2, Math.round(slices * 0.1));
        const mean = (from: number): number => width.slice(from, from + end).reduce((s, v) => s + v, 0) / end;
        const spanStart = mean(0);
        const spanEnd = mean(slices - end);
        if (Math.min(spanStart, spanEnd) < Math.max(spanStart, spanEnd) * 0.7) {
            baseAtStart = spanStart < spanEnd;
            stalkFound = true;
            report.push(`foot: found as the end where the parts join (${Math.round(Math.min(spanStart, spanEnd))} px across there, ${Math.round(Math.max(spanStart, spanEnd))} px at the other end)`);
        } else {
            baseAtStart = ay < 0;
            if (Math.abs(ay) < 0.3) baseAtStart = ax > 0 ? true : false;
            report.push('foot: both ends are as wide; taken as the lower end of the picture (say --petiole when that is wrong)');
        }
    } else if (want === 'auto') {
        if (Math.max(runStart, runEnd) >= 3 && runStart !== runEnd) {
            baseAtStart = runStart > runEnd;
            stalkFound = true;
            report.push(`stalk: found as the thin end (${Math.max(runStart, runEnd)} % of the length)`);
        } else {
            baseAtStart = ay < 0; // the end lower in the picture (rows run down, so the larger y)
            if (Math.abs(ay) < 0.3) baseAtStart = ax > 0 ? true : false;
            report.push('stalk: no thin end found; taken as the lower end of the picture (say --petiole when that is wrong)');
        }
    } else {
        const dir = { bottom: [0, 1], top: [0, -1], left: [-1, 0], right: [1, 0] }[want] as [number, number];
        baseAtStart = ax * dir[0] + ay * dir[1] < 0;
        report.push(`stalk: ${want} of the picture, as told`);
    }
    if (baseAtStart) {
        // turn the axis to run from tip to base, so t grows toward the base
        ax = -ax;
        ay = -ay;
        [tMin, tMax] = [-tMax, -tMin];
        width.reverse();
    }
    // Now t runs from the tip (tMin) to the base (tMax). The base is where the shape ends; its centre across:
    const endCentre = (atBase: boolean): [number, number] => {
        let sx = 0;
        let sy = 0;
        let c = 0;
        const span = (tMax - tMin) * 0.015;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (!mask[y * w + x]) continue;
                const t = (x - mx) * ax + (y - my) * ay;
                if (atBase ? t >= tMax - span : t <= tMin + span) {
                    sx += x;
                    sy += y;
                    c++;
                }
            }
        }
        return [sx / c, sy / c];
    };
    const basePt = endCentre(true);
    const tipPt = endCentre(false);
    const lengthPx = Math.hypot(tipPt[0] - basePt[0], tipPt[1] - basePt[1]);
    // the frame of the square: up = base -> tip
    const ux = (tipPt[0] - basePt[0]) / lengthPx;
    const uy = (tipPt[1] - basePt[1]) / lengthPx;
    const rx = -uy; // right of the leaf as seen (picture rows run down)
    const ry = ux;
    const marginV = 0.03;
    const scale = lengthPx / (S * (1 - 2 * marginV)); // source px per square px
    const metres = opt.length / (1 - 2 * marginV);
    report.push(`pose: turned ${((Math.atan2(ux, -uy) * 180) / Math.PI).toFixed(0)} degrees to upright; ${lengthPx.toFixed(0)} px long in the source, ${(S * (1 - 2 * marginV)).toFixed(0)} px in the set`);

    // 4. Into the square. Colour is first drawn out under the edge in the source, so that the turn and the resize
    //    never mix background into the rim.
    const trusted = plane(w, h);
    const rimPx = opt.rim ?? 2;
    let anyDeep = false;
    for (let i = 0; i < n; i++) {
        trusted.d[i] = dist.d[i]! >= rimPx ? 1 : 0;
        if (trusted.d[i]) anyDeep = true;
    }
    if (!anyDeep) for (let i = 0; i < n; i++) trusted.d[i] = mask[i]!;
    let srcColour = bleed(lin, trusted);
    let srcMask = maskPlane(w, h, mask);
    if (scale > 1.5) {
        srcColour = srcColour.map((c) => blur(c, scale * 0.4));
        srcMask = blur(srcMask, scale * 0.4);
    }
    const toSource = (u: number, v: number): [number, number] => {
        // u, v in square px, v measured up from the bottom
        const along = (v - marginV * S) * scale;
        const across = (u - S / 2) * scale;
        return [basePt[0] + ux * along + rx * across, basePt[1] + uy * along + ry * across];
    };
    const col = [plane(S, S), plane(S, S), plane(S, S)] as [Plane, Plane, Plane];
    const cover = plane(S, S);
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            const [sx, sy] = toSource(x + 0.5, S - (y + 0.5));
            const i = y * S + x;
            const inside = sx >= 0 && sy >= 0 && sx <= w - 1 && sy <= h - 1;
            cover.d[i] = inside ? sampleBilinear(srcMask, sx, sy, false) : 0;
            for (let c = 0; c < 3; c++) col[c]!.d[i] = sampleBilinear(srcColour[c]!, sx, sy, false);
        }
    }
    const inside = new Uint8Array(S * S);
    for (let i = 0; i < inside.length; i++) inside[i] = cover.d[i]! >= 0.5 ? 1 : 0;
    const shape = cleanMask(S, S, inside, undefined, blade ? 0.01 : 0).mask;
    const edge = distanceInside(S, S, shape);
    // alpha: the cover's own soft edge, nothing outside the cleaned shape's reach
    const near = blur(maskPlane(S, S, shape), 1.5);
    const alpha = plane(S, S);
    for (let i = 0; i < alpha.d.length; i++) {
        const a = Math.min(1, Math.max(0, (cover.d[i]! - 0.25) / 0.5));
        alpha.d[i] = near.d[i]! > 0.02 ? a : 0;
    }
    // colour once more out from the sure inside, over the soft edge and the whole background
    const sure = plane(S, S);
    let anySure = false;
    for (let i = 0; i < sure.d.length; i++) {
        sure.d[i] = edge.d[i]! >= 1.5 ? 1 : 0;
        if (sure.d[i]) anySure = true;
    }
    if (!anySure) for (let i = 0; i < sure.d.length; i++) sure.d[i] = shape[i]!;
    const colour = bleed(col, sure);

    // 5. Midrib and veins. The midrib starts as the shape's centre line and is moved onto the vein seen in the
    //    picture when there is one; veins are the thin lines lighter (or darker) than the blade.
    const L = plane(S, S);
    for (let i = 0; i < L.d.length; i++) L.d[i] = Math.log(Math.max(1e-4, lum3(colour[0]!.d[i]!, colour[1]!.d[i]!, colour[2]!.d[i]!)));
    const fine = blur(L, S * 0.004);
    const wide = blur(L, S * 0.016);
    const ridge = plane(S, S);
    for (let i = 0; i < ridge.d.length; i++) ridge.d[i] = edge.d[i]! > S * 0.012 ? fine.d[i]! - wide.d[i]! : 0;
    const centre = new Float32Array(S).fill(NaN);
    for (let y = 0; y < S; y++) {
        let sx = 0;
        let c = 0;
        for (let x = 0; x < S; x++) {
            if (shape[y * S + x]) {
                sx += x;
                c++;
            }
        }
        if (c) centre[y] = sx / c;
    }
    const smoothLine = (line: Float32Array, sigma: number): Float32Array => {
        const out = new Float32Array(line.length).fill(NaN);
        const r = Math.ceil(sigma * 3);
        for (let y = 0; y < line.length; y++) {
            if (Number.isNaN(line[y]!)) continue;
            let s = 0;
            let ws = 0;
            for (let k = -r; k <= r; k++) {
                const v = line[y + k];
                if (v === undefined || Number.isNaN(v)) continue;
                const wt = Math.exp((-k * k) / (2 * sigma * sigma));
                s += v * wt;
                ws += wt;
            }
            out[y] = s / ws;
        }
        return out;
    };
    const geo = smoothLine(centre, S * 0.06);
    // polarity: is the line down the middle lighter or darker than the blade?
    let along = 0;
    let rows = 0;
    for (let y = 0; y < S; y++) {
        if (Number.isNaN(geo[y]!)) continue;
        let best = 0;
        for (let k = -Math.round(S * 0.05); k <= Math.round(S * 0.05); k++) {
            const v = ridge.d[y * S + Math.round(geo[y]!) + k] ?? 0;
            if (Math.abs(v) > Math.abs(best)) best = v;
        }
        along += best;
        rows++;
    }
    const sign = along >= 0 ? 1 : -1;
    const seen = new Float32Array(S).fill(NaN);
    let found = 0;
    const spread = percentile({ w: S, h: S, d: ridge.d.map((v) => Math.abs(v)) }, 0.9);
    for (let y = 0; y < S; y++) {
        if (Number.isNaN(geo[y]!)) continue;
        let bestX = geo[y]!;
        let best = 0;
        for (let k = -Math.round(S * 0.06); k <= Math.round(S * 0.06); k++) {
            const x = Math.round(geo[y]!) + k;
            const v = (ridge.d[y * S + x] ?? 0) * sign;
            if (v > best) {
                best = v;
                bestX = x;
            }
        }
        if (blade && best > spread * 1.5) {
            seen[y] = bestX;
            found++;
        } else seen[y] = geo[y]!;
    }
    // a side vein's foot can pull single rows off the midrib: the median over a stretch puts them back
    const steady = new Float32Array(S).fill(NaN);
    const reach = Math.round(S * 0.04);
    for (let y = 0; y < S; y++) {
        if (Number.isNaN(seen[y]!)) continue;
        const win: number[] = [];
        for (let k = -reach; k <= reach; k++) {
            const v = seen[y + k];
            if (v !== undefined && !Number.isNaN(v)) win.push(v);
        }
        win.sort((a, b) => a - b);
        steady[y] = win[win.length >> 1]!;
    }
    const midLine = found > rows * 0.4 ? smoothLine(steady, S * 0.03) : geo;
    report.push(
        !blade
            ? `unit: ${unit}: no midrib or veins looked for; each part is rounded across its width, the gaps stay open`
            : found > rows * 0.4
            ? `midrib: seen in the picture on ${Math.round((found / rows) * 100)} % of the length (${sign > 0 ? 'lighter' : 'darker'} than the blade)`
            : 'midrib: not seen in the picture; the centre line of the shape is used',
    );
    const veins = plane(S, S);
    if (blade) for (let i = 0; i < veins.d.length; i++) veins.d[i] = Math.min(1, Math.max(0, (ridge.d[i]! * sign) / (spread * 3 || 1)));
    // the midrib itself, tapering from the base to the tip
    const rib = plane(S, S);
    const ribDist = plane(S, S, 1e6);
    for (let y = 0; y < S; y++) {
        const c = midLine[y]!;
        if (Number.isNaN(c)) continue;
        const t = 1 - y / S; // 0 at the bottom (base) .. 1 at the tip
        const half = S * (0.012 - 0.008 * t);
        for (let x = 0; x < S; x++) {
            const d = Math.abs(x - c);
            ribDist.d[y * S + x] = d;
            rib.d[y * S + x] = blade && shape[y * S + x] ? Math.exp(-(d * d) / (2 * half * half)) : 0;
        }
    }

    // 6. Height, in px of the square, then the normal. The blade folds up from the midrib (a shallow V), the veins
    //    lie in grooves on the upper side, the blade swells between them, and the rim turns down a little.
    const veinSoft = blur(veins, 0.8);
    const veinWide = blur(veins, S * 0.012);
    const grain = blur(L, 0.7);
    const grainWide = blur(L, 2.5);
    const foldSlope = 0.12;
    // a needle, a cord of scale leaves: round across its width, up to this half width in px
    const round = S * 0.02;
    const heightOf = (back: boolean): Plane => {
        const out = plane(S, S);
        for (let i = 0; i < out.d.length; i++) {
            if (!shape[i]) continue;
            if (!blade) {
                const e = Math.min(round, edge.d[i]!);
                out.d[i] = Math.sqrt(e * (2 * round - e)) + 0.5 * (grain.d[i]! - grainWide.d[i]!) * S * 0.01;
                continue;
            }
            const d = ribDist.d[i]!;
            const fold = foldSlope * Math.sqrt(d * d + (S * 0.01) ** 2);
            const groove = S * 0.0045 * Math.max(veinSoft.d[i]!, rib.d[i]!);
            const swell = S * 0.004 * (1 - Math.min(1, veinWide.d[i]! * 4));
            const rim = -S * 0.003 * Math.exp(-edge.d[i]! / (S * 0.02));
            const micro = 0.5 * (grain.d[i]! - grainWide.d[i]!) * S * 0.01;
            // from below the fold is a ridge and the veins stand out
            out.d[i] = back ? -fold + groove * 1.6 - swell * 0.5 - rim + micro * 0.5 : fold - groove + swell + rim + micro;
        }
        return blur(out, 0.6);
    };
    const normalOf = (hgt: Plane): Picture => {
        const gx = plane(S, S);
        const gy = plane(S, S);
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const i = y * S + x;
                if (!shape[i]) continue;
                const l = shape[i - 1] && x > 0 ? hgt.d[i - 1]! : hgt.d[i]!;
                const r = shape[i + 1] && x < S - 1 ? hgt.d[i + 1]! : hgt.d[i]!;
                const u = y > 0 && shape[i - S] ? hgt.d[i - S]! : hgt.d[i]!;
                const dn = y < S - 1 && shape[i + S] ? hgt.d[i + S]! : hgt.d[i]!;
                gx.d[i] = (r - l) / 2;
                gy.d[i] = (dn - u) / 2;
            }
        }
        const [bx, by] = bleed([gx, gy], maskPlane(S, S, shape));
        return normalPicture({ gx: bx!, gy: by! });
    };
    const normal = normalOf(heightOf(false));

    // 7. Thickness: the blade lets light through, veins less, the midrib and the stalk none.
    const thickness = plane(S, S);
    for (let i = 0; i < thickness.d.length; i++) {
        const v = blade ? 0.22 + 0.45 * Math.min(1, veinWide.d[i]! * 3 + veinSoft.d[i]! * 0.6) + 0.8 * rib.d[i]! : 0.55 + 0.45 * Math.min(1, edge.d[i]! / round);
        thickness.d[i] = Math.min(1, v);
    }
    // the stalk: below the blade the shape is only a few px wide
    for (let y = 0; y < S; y++) {
        let c = 0;
        for (let x = 0; x < S; x++) c += shape[y * S + x]!;
        if (blade && c > 0 && c < S * 0.05) for (let x = 0; x < S; x++) if (shape[y * S + x]) thickness.d[y * S + x] = 1;
    }
    const [thickOut] = bleed([thickness], maskPlane(S, S, shape));

    // 8. The under side from the upper: paler, greyer, duller, the veins lighter and standing out; mirrored, as seen
    //    from below.
    const mirror = (p: Plane): Plane => {
        const out = plane(S, S);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out.d[y * S + x] = p.d[y * S + S - 1 - x]!;
        return out;
    };
    const backCol = [plane(S, S), plane(S, S), plane(S, S)];
    for (let i = 0; i < S * S; i++) {
        const r = colour[0]!.d[i]!;
        const g = colour[1]!.d[i]!;
        const b = colour[2]!.d[i]!;
        const l = lum3(r, g, b);
        const lift = blade ? 1.25 + 0.35 * veinSoft.d[i]! + 0.3 * rib.d[i]! : 1.08;
        const grey = blade ? 0.42 : 0.15;
        const mixTo = (v: number, tint: number): number => (v + grey * (l * tint - v)) * lift;
        backCol[0]!.d[i] = mixTo(r, 0.98);
        backCol[1]!.d[i] = mixTo(g, 1.03);
        backCol[2]!.d[i] = mixTo(b, 0.96);
    }
    const srgb = (p: Plane): Plane => ({ w: S, h: S, d: p.d.map((v) => linearToSrgb(Math.min(1, Math.max(0, v)))) });
    const normalBack = normalOf(heightOf(true));
    const flipNormal = (pic3: Picture): Picture => {
        // mirrored picture: the red channel turns with it
        const r = mirror(pic3.ch[0]!);
        return { w: S, h: S, ch: [{ w: S, h: S, d: r.d.map((v) => 1 - v) }, mirror(pic3.ch[1]!), mirror(pic3.ch[2]!)] };
    };

    // the numbers of the shape
    let minX = S;
    let maxX = 0;
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            if (!shape[y * S + x]) continue;
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
        }
    }
    const midrib: [number, number][] = [];
    for (let k = 0; k <= 16; k++) {
        const y = Math.round(S * (1 - marginV) - (k / 16) * S * (1 - 2 * marginV));
        const yy = Math.min(S - 1, Math.max(0, y));
        const c = midLine[yy];
        if (c !== undefined && !Number.isNaN(c)) midrib.push([Number((c / S).toFixed(4)), Number((1 - yy / S).toFixed(4))]);
    }
    let cover01 = 0;
    for (let i = 0; i < shape.length; i++) cover01 += shape[i]!;
    report.push(`shape: ${(opt.length * 1000).toFixed(0)} mm long, ${(((maxX - minX + 1) / S) * metres * 1000).toFixed(0)} mm wide, fills ${((cover01 / (S * S)) * 100).toFixed(0)} % of its square`);
    const edgeLum = (() => {
        // how far the colour just outside the edge is from the colour just inside: the fringe a mip would show
        let inS = 0;
        let outS = 0;
        let ci = 0;
        let co = 0;
        const outsideDist = distanceInside(S, S, shape.map((v) => (v ? 0 : 1)) as Uint8Array);
        for (let i = 0; i < S * S; i++) {
            const l = lum3(colour[0]!.d[i]!, colour[1]!.d[i]!, colour[2]!.d[i]!);
            if (edge.d[i]! > 0 && edge.d[i]! <= 3) {
                inS += l;
                ci++;
            } else if (outsideDist.d[i]! > 0 && outsideDist.d[i]! <= 3) {
                outS += l;
                co++;
            }
        }
        return ci && co ? outS / co / (inS / ci) : 1;
    })();
    report.push(`colour under the edge: outside the rim ${(edgeLum * 100).toFixed(0)} % of the brightness just inside it (100 % = no fringe)`);

    return {
        size: S,
        metres,
        lengthMetres: opt.length,
        widthMetres: ((maxX - minX + 1) / S) * metres,
        albedo: { w: S, h: S, ch: [...colour.map(srgb), alpha] },
        normal,
        thickness: thickOut!,
        albedoBack: { w: S, h: S, ch: [...backCol.map((c) => srgb(mirror(c))), mirror(alpha)] },
        normalBack: flipNormal(normalBack),
        base: [0.5, marginV],
        tip: [0.5, 1 - marginV],
        midrib,
        roughness: { front: 0.45, back: 0.7 },
        unit,
        numbers: {
            unit,
            ownAlpha: hasAlpha,
            specks: cleaned.specks,
            holes: cleaned.holes,
            otherParts,
            touchesBorder,
            lightRange,
            tilt,
            stalkFound,
            midribSeen: blade && rows ? found / rows : 0,
            sourceLengthPx: lengthPx,
            setLengthPx: S * (1 - 2 * marginV),
            sourceRim,
            edgeLum,
            fill: cover01 / (S * S),
        },
        report,
    };
}

export interface LeafInfo {
    name: string;
    pictures: Record<string, string>;
    provenance: Provenance;
}

export function writeLeafSet(dir: string, set: LeafSet, info: LeafInfo): void {
    mkdirSync(dir, { recursive: true });
    writePng(join(dir, 'albedo.png'), set.albedo);
    writePng(join(dir, 'normal.png'), set.normal);
    writePng(join(dir, 'thickness.png'), { w: set.size, h: set.size, ch: [set.thickness] });
    writePng(join(dir, 'albedo-back.png'), set.albedoBack);
    writePng(join(dir, 'normal-back.png'), set.normalBack);
    const json = {
        kind: 'leaf',
        name: info.name,
        ...provenanceJson(info.provenance, Object.fromEntries(Object.entries(info.pictures).map(([k, v]) => [k, basename(v)]))),
        unit: set.unit,
        px: set.size,
        metres: Number(set.metres.toFixed(5)),
        lengthMetres: set.lengthMetres,
        widthMetres: Number(set.widthMetres.toFixed(5)),
        base: set.base,
        tip: set.tip,
        midrib: set.midrib,
        roughness: set.roughness,
        maps: {
            albedo: 'albedo.png',
            normal: 'normal.png',
            thickness: 'thickness.png',
            albedoBack: 'albedo-back.png',
            normalBack: 'normal-back.png',
        },
        notes: [
            'the leaf stands upright, stalk at the bottom centre; positions are shares of the square from its bottom left',
            'normals are Unity tangent space (red right, green up); the back maps are mirrored, as seen from below',
            'thickness: 1 stops light, low lets it through',
            'roughness, thickness and the back side are modelled from the front picture, not measured',
        ],
        report: set.report,
    };
    writeFileSync(join(dir, 'leaf.json'), JSON.stringify(json, null, 4) + '\n');
}

export function readLeafSet(dir: string): LeafSet {
    const json = JSON.parse(readFileSync(join(dir, 'leaf.json'), 'utf8')) as {
        px: number;
        metres: number;
        lengthMetres: number;
        widthMetres: number;
        base: [number, number];
        tip: [number, number];
        midrib: [number, number][];
        roughness: { front: number; back: number };
        unit?: LeafUnit;
        report: string[];
    };
    return {
        size: json.px,
        metres: json.metres,
        lengthMetres: json.lengthMetres,
        widthMetres: json.widthMetres,
        albedo: readPicture(join(dir, 'albedo.png')),
        normal: readPicture(join(dir, 'normal.png')),
        thickness: readPicture(join(dir, 'thickness.png')).ch[0]!,
        albedoBack: readPicture(join(dir, 'albedo-back.png')),
        normalBack: readPicture(join(dir, 'normal-back.png')),
        base: json.base,
        tip: json.tip,
        midrib: json.midrib,
        roughness: json.roughness,
        unit: json.unit ?? 'leaf',
        report: json.report,
    };
}
