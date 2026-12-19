import { blur, plane, type Plane } from './image';

/** Colour under the cut-out parts taken from the leaf nearby, so that no fringe shows when the picture is mipmapped. */
export function bleed(rgb: Plane[], alpha: Plane): Plane[] {
    const solid = plane(alpha.w, alpha.h);
    for (let i = 0; i < solid.d.length; i++) solid.d[i] = alpha.d[i]! >= 0.5 ? 1 : 0;
    const filled = rgb.map(p => { const q = plane(p.w, p.h); q.d.set(p.d); return q; });
    let left = solid.d.reduce((n, v) => n + (1 - v), 0);
    for (const sigma of [2, 6, 18, 54]) {
        if (!left) break;
        const w = blur(solid, sigma);
        const sums = rgb.map(p => { const q = plane(p.w, p.h); for (let i = 0; i < q.d.length; i++) q.d[i] = p.d[i]! * solid.d[i]!; return blur(q, sigma); });
        for (let i = 0; i < solid.d.length; i++) {
            if (solid.d[i] || w.d[i]! < 1e-4) continue;
            for (let c = 0; c < rgb.length; c++) filled[c]!.d[i] = sums[c]!.d[i]! / w.d[i]!;
            left--;
        }
        for (let i = 0; i < solid.d.length; i++) if (w.d[i]! >= 1e-4) solid.d[i] = 1;
    }
    return filled;
}
