// Proof pictures for a bark set: the source as it was used against the finished set, on a lit trunk under a low sun
// from two sides, and as flat sheets of one size to show the repeat.

import { join } from 'node:path';
import type { BarkSet } from './bark';
import { contactSheet, cropPlane, type Picture, type Plane, plane, resizePicture, writePng } from './image';
import type { LeafSet } from './leaf';
import { type Material, renderCylinder, renderSheet, strip } from './render';
import { previewSprite } from './spray';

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

const stretch = (p: Plane): Picture => {
    let min = Infinity;
    let max = -Infinity;
    for (const v of p.d) {
        if (v < min) min = v;
        if (v > max) max = v;
    }
    return grey({ w: p.w, h: p.h, d: p.d.map((v) => (v - min) / (max - min || 1)) });
};

export const BARK_CELLS = [
    'source colour', 'source normal (grey when none was given)', 'albedo', 'normal', 'height (black lowest)',
    'ao', 'roughness', 'albedo repeated 3 x 3, unlit', 'three tiles across under a low sun', 'on a stem of the set\'s radius, low sun from the left',
];

/** One picture of a bark set for a single look: the source, every map, the tile repeated, the lit renders. */
export function barkSheet(source: { colour: Picture; normal?: Picture }, set: BarkSet, radius = 0.25, cell = 320): Picture {
    const m = materialOf(set);
    const small = resizePicture(set.albedo, Math.floor(cell / 3), Math.floor(cell / 3), true);
    const side = small.w * 3;
    const nine: Picture = { w: side, h: side, ch: small.ch.slice(0, 3).map(() => plane(side, side)) };
    for (let c = 0; c < 3; c++) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) nine.ch[c]!.d[y * side + x] = small.ch[c]!.d[(y % small.h) * small.w + (x % small.w)]!;
    const none: Picture = grey(plane(8, 8, 0.5));
    return contactSheet(
        [
            source.colour,
            source.normal ?? none,
            set.albedo,
            set.normal,
            stretch(set.height),
            grey(set.ao),
            grey(set.roughness),
            nine,
            renderSheet(m, { metresAcross: set.metres[0] * 3, light: { azimuth: -55, elevation: 20 }, size: cell }),
            renderCylinder(m, { radius, light: { azimuth: -62, elevation: 16 }, width: cell, height: cell }),
        ],
        cell,
        5,
    );
}

export const LEAF_CELLS = [
    'source picture', 'albedo with its alpha (checks show through)', 'colour without alpha: what lies under the edge', 'normal', 'thickness (white stops light)',
    'back side albedo', 'back side normal', 'lit from the front', 'lit from behind (light through the leaf)',
];

/** One picture of a leaf set for a single look. */
export function leafSheet(source: Picture, set: LeafSet, cell = 300): Picture {
    const S = set.size;
    const lit = previewSprite({
        id: 'leaf', weight: 1, w: S, h: S, metres: [set.metres, set.metres], leaves: 1,
        albedo: set.albedo, normal: set.normal, depth: plane(S, S), depthMetres: [0, 0], thickness: set.thickness, ao: plane(S, S, 1), roughness: plane(S, S, set.roughness.front), cover: 0,
    });
    const half = (x0: number): Picture => ({ w: S, h: S, ch: lit.ch.map((c) => cropPlane(c, x0, 0, S, S)) });
    const rgb = (p: Picture): Picture => ({ w: p.w, h: p.h, ch: p.ch.slice(0, 3) });
    return contactSheet(
        [source, set.albedo, rgb(set.albedo), set.normal, grey(set.thickness), set.albedoBack, set.normalBack, half(0), half(lit.w - S)],
        cell,
        5,
    );
}
