// Proof pictures for a bark set: the source as it was used against the finished set, on a lit trunk under a low sun
// from two sides, and as flat sheets of one size to show the repeat.

import { join } from 'node:path';
import type { BarkSet } from './bark';
import { contactSheet, type Picture, writePng } from './image';
import { type Material, renderCylinder, renderSheet, strip } from './render';

export const materialOf = (set: BarkSet): Material => ({ albedo: set.albedo, normal: set.normal, ao: set.ao, roughness: set.roughness, metres: set.metres });

const grey = (p: { w: number; h: number; d: Float32Array }): Picture => ({ w: p.w, h: p.h, ch: [p] });

/** Writes cylinder.png, repeat.png and maps.png into `dir`; returns their paths. */
export function barkProof(dir: string, before: Material, tile: BarkSet, laid: BarkSet | undefined, radius = 0.25): string[] {
    const sets: Material[] = [before, materialOf(tile), ...(laid ? [materialOf(laid)] : [])];
    const rows: Picture[] = [];
    for (const azimuth of [-62, 62]) {
        rows.push(strip(sets.map((m) => renderCylinder(m, { radius, light: { azimuth, elevation: 16 }, width: 420, height: 640 }))));
    }
    const cylinder = join(dir, 'proof-cylinder.png');
    writePng(cylinder, strip(rows, 0, true));
    // Sheets four unique tiles wide: the source picture twice (it holds the pattern twice), the tile four times,
    // the laid tile as often as it fits.
    const across = tile.metres[0] * 4;
    const sheets = sets.map((m) => renderSheet(m, { metresAcross: across, light: { azimuth: -55, elevation: 24 }, size: 720 }));
    const repeat = join(dir, 'proof-repeat.png');
    writePng(repeat, strip(sheets));
    const h01 = (() => {
        let min = Infinity;
        let max = -Infinity;
        for (const v of tile.height.d) {
            if (v < min) min = v;
            if (v > max) max = v;
        }
        return { w: tile.height.w, h: tile.height.h, d: tile.height.d.map((v) => (v - min) / (max - min || 1)) };
    })();
    const maps = join(dir, 'proof-maps.png');
    writePng(maps, contactSheet([tile.albedo, tile.normal, grey(h01), grey(tile.ao), grey(tile.roughness)], 512, 5));
    return [cylinder, repeat, maps];
}
