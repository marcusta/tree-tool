// An age series out of one bark set: twig, young stem, mature stem, lower trunk. The same pattern at another plate
// size and relief, the maps computed again from the changed height so they still agree. What one picture cannot give
// (a twig's own skin, a trunk foot's moss and flare) is named in README.md.

import type { BarkSet } from './bark';
import { blur, linearToSrgb, type Picture, type Plane, plane, srgbToLinear, stats } from './image';
import { barkRoughness, normalPicture, occlusion, slopesFromHeight } from './maps';

export interface AgeRecipe {
    id: string;
    /** Plate width as a multiple of the mature one. */
    plate: number;
    /** Slope of the relief as a multiple of the mature one (depth against plate width). */
    relief: number;
    /** Px the cracks are widened by (the plates worn back), on the base tile. */
    widen: number;
    /** How much of the height's plate-scale shape is taken out (1: only the fine grain stays). */
    smooth: number;
    /** How far the colour is drawn toward its local mean (cracks and stains fade on young bark). */
    flatten: number;
    roughness: number;
    /** A stem radius in metres the age belongs to, for the proof picture. */
    radius: number;
    note: string;
}

export const AGES: AgeRecipe[] = [
    { id: 'twig', plate: 0.1, relief: 0.25, widen: 0, smooth: 0.85, flatten: 0.75, roughness: 0.7, radius: 0.008, note: 'twig: the pattern at a tenth of its size, nearly smooth, colour evened out' },
    { id: 'young', plate: 0.4, relief: 0.5, widen: 0, smooth: 0.3, flatten: 0.4, roughness: 0.8, radius: 0.06, note: 'young stem: small plates, shallow cracks' },
    { id: 'mature', plate: 1, relief: 1, widen: 0, smooth: 0, flatten: 0, roughness: 0.86, radius: 0.25, note: 'mature stem: the source as it is' },
    { id: 'lower-trunk', plate: 1.5, relief: 1.35, widen: 2, smooth: 0, flatten: 0, roughness: 0.9, radius: 0.45, note: 'lower trunk: wider plates, deeper and wider cracks' },
];

/** The lowest value within `r` px (a square window), wrapping: plates worn back, cracks widened. */
function erode(p: Plane, r: number): Plane {
    if (r <= 0) return p;
    const { w, h } = p;
    const tmp = plane(w, h);
    const out = plane(w, h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let m = Infinity;
            for (let i = -r; i <= r; i++) m = Math.min(m, p.d[y * w + ((x + i + w) % w)]!);
            tmp.d[y * w + x] = m;
        }
    }
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let m = Infinity;
            for (let i = -r; i <= r; i++) m = Math.min(m, tmp.d[((y + i + h) % h) * w + x]!);
            out.d[y * w + x] = m;
        }
    }
    return blur(out, 0.8, true);
}

export function ageVariant(base: BarkSet, plateWidth: number, r: AgeRecipe): BarkSet {
    const [w, h] = base.px;
    const mpp0 = base.metres[0] / w;
    const spacing = plateWidth / mpp0; // px from crack to crack on the base tile
    let hpx: Plane = { w, h, d: base.height.d.map((v) => v / mpp0) };
    if (r.widen) hpx = erode(hpx, r.widen);
    if (r.smooth > 0) {
        const broad = blur(hpx, spacing / 6, true);
        hpx = { w, h, d: hpx.d.map((v, i) => v - r.smooth * broad.d[i]!) };
    }
    const mean = stats(hpx).mean;
    hpx = { w, h, d: hpx.d.map((v) => (v - mean) * r.relief) };
    const slopes = slopesFromHeight(hpx);
    const ao = blur(occlusion(hpx, Math.round(spacing)), 0.7, true);
    const roughness = barkRoughness(hpx, ao, spacing / 2, r.roughness);
    let albedo: Picture = base.albedo;
    if (r.flatten > 0) {
        albedo = {
            w,
            h,
            ch: base.albedo.ch.map((c) => {
                const lin: Plane = { w, h, d: c.d.map(srgbToLinear) };
                const around = blur(lin, spacing / 2, true);
                return { w, h, d: lin.d.map((v, i) => linearToSrgb(v + r.flatten * (around.d[i]! - v))) };
            }),
        };
    }
    const mpp = mpp0 * r.plate;
    return {
        px: [w, h],
        metres: [w * mpp, h * mpp],
        albedo,
        normal: normalPicture(slopes),
        height: { w, h, d: hpx.d.map((v) => v * mpp) },
        ao,
        roughness,
    };
}

export function ageSeries(base: BarkSet, plateWidth: number): { id: string; note: string; radius: number; plateWidth: number; set: BarkSet }[] {
    return AGES.map((r) => ({ id: r.id, note: r.note, radius: r.radius, plateWidth: plateWidth * r.plate, set: ageVariant(base, plateWidth, r) }));
}
