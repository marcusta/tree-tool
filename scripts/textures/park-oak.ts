// The park oak's pictures (species park-oak): six single leaves in an atlas of three columns and two rows, one leaf
// per sprite, and the park broadleaf's bark. Each leaf's stem lies where the species' sprite base says.
//
//   bun scripts/textures/park-oak.ts [--leaves original|oak] [--from <dir>] [--models <dir>]
//
//   original  ambientCG LeafSet016 (CC0, 2048 x 2048): LeafSet016Color.jpg, Opacity.jpg, NormalGL.jpg and
//             Roughness.jpg in --from (default: ~/github/3d-scenes-for-vms/park-three/generated, where the park scene
//             keeps its copies). Taken as they are.
//   oak       six oak leaves cut from Marcus's own sheets in <models>/../textures/oak-leafs (a colour sheet with alpha
//             and a normal sheet, 2048 x 2048, drawn alike): each leaf turned upright, its outline cut, its stem moved
//             to LeafSet016's point in its cell (so the same sprites serve both), into a 900 x 600 atlas. Its normal
//             keeps the veins only: the leaf's fold is in the mesh.
//
// Writes <models>/park-oak/: park-oak.png (colour, alpha), -normal.png, -rough.png, park-oak.json (sprites, licence,
// source) and the bark files copied from <models>/park-broadleaf/ under park-oak's names.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { species } from '../../packages/trees/species';
import { blur, linearToSrgb, type Picture, type Plane, picture, plane, readPicture, sampleBilinear, srgbToLinear, writePng } from './image';

const args = process.argv.slice(2);
const value = (flag: string): string | undefined => { const i = args.indexOf(`--${flag}`); return i >= 0 ? args[i + 1] : undefined; };
const leaves = value('leaves') ?? 'original';
if (leaves !== 'original' && leaves !== 'oak') throw Error('--leaves must be original or oak');
const models = resolve(value('models') ?? join(import.meta.dir, '../../../tree-tool-models/models'));
const from = resolve(value('from') ?? join(homedir(), 'github/3d-scenes-for-vms/park-three/generated'));
const out = join(models, 'park-oak');

/** Colour under the cut-out parts taken from the leaf nearby, so that no fringe shows when the picture is mipmapped. */
function bleed(rgb: Plane[], alpha: Plane): Plane[] {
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

/** PIL's affine transform: output pixel (x, y) takes the input at (a x + b y + c, d x + e y + f), pixel areas. */
function affine(p: Plane, w: number, h: number, t: number[]): Plane {
    const o = plane(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const sx = t[0]! * (x + 0.5) + t[1]! * (y + 0.5) + t[2]!, sy = t[3]! * (x + 0.5) + t[4]! * (y + 0.5) + t[5]!;
        o.d[y * w + x] = sx < 0 || sy < 0 || sx > p.w || sy > p.h ? 0 : sampleBilinear(p, sx - 0.5, sy - 0.5, false);
    }
    return o;
}

/** A polygon filled (even-odd, at pixel centres). */
function polygon(w: number, h: number, xy: number[]): Plane {
    const o = plane(w, h), n = xy.length / 2;
    for (let y = 0; y < h; y++) {
        const cy = y + 0.5, xs: number[] = [];
        for (let i = 0; i < n; i++) {
            const x0 = xy[2 * i]!, y0 = xy[2 * i + 1]!, x1 = xy[(2 * i + 2) % xy.length]!, y1 = xy[(2 * i + 3) % xy.length]!;
            if ((y0 <= cy) !== (y1 <= cy)) xs.push(x0 + (cy - y0) / (y1 - y0) * (x1 - x0));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2)
            for (let x = Math.max(0, Math.ceil(xs[k]! - 0.5)); x <= Math.min(w - 1, Math.floor(xs[k + 1]! - 0.5)); x++) o.d[y * w + x] = 1;
    }
    return o;
}

/** The darkest of each 3 x 3. */
function erode(p: Plane): Plane {
    const o = plane(p.w, p.h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        let m = 1;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(p.w - 1, Math.max(0, x + dx)), yy = Math.min(p.h - 1, Math.max(0, y + dy));
            m = Math.min(m, p.d[yy * p.w + xx]!);
        }
        o.d[y * p.w + x] = m;
    }
    return o;
}

const paste = (into: Plane, tile: Plane, x0: number, y0: number): void => {
    for (let y = 0; y < tile.h; y++) for (let x = 0; x < tile.w; x++) into.d[(y0 + y) * into.w + x0 + x] = tile.d[y * tile.w + x]!;
};
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Six oak leaves from Marcus's sheets, at LeafSet016's stem points: the port of the park scene's prepare-leaves.py. */
function oakAtlas(dir: string): { colour: Plane[]; alpha: Plane; normal: Plane[]; rough: Plane } {
    const sheet = readPicture(join(dir, 'Gemini_Generated_Image(2)-a.png'));
    const nsheet = readPicture(join(dir, 'Gemini_Generated_Image(1).jpeg'));
    if (sheet.w !== 2048 || sheet.h !== 2048 || nsheet.w !== 2048 || nsheet.h !== 2048 || sheet.ch.length < 4)
        throw Error('expected two aligned 2048 x 2048 oak sheets, the colour one with alpha');
    // base and tip in half-size sheet coordinates; the stem and outline in a 300 px upright crop, tip at (150, 30)
    const cuts: [[number, number, number, number], [number, number], number[]][] = [
        [[591, 503, 574, 604], [152, 255], [149,254,150,244,135,240,126,216,131,201,107,186,105,178,129,169,121,155,90,131,86,112,92,106,120,104,111,68,116,56,136,60,146,37,157,37,169,25,183,31,191,48,204,47,210,55,204,85,209,90,229,89,235,98,231,111,207,132,206,143,230,145,235,153,224,166,193,177,184,191,199,202,193,211,181,216,176,234,164,243,156,244,155,254]],
        [[556, 637, 554, 750], [149, 263], [146,262,146,249,133,243,117,210,127,198,117,187,95,178,94,170,116,162,111,151,83,133,78,117,84,113,105,115,93,83,92,68,100,62,116,68,119,45,132,32,153,43,160,41,168,65,176,67,190,63,195,71,185,110,190,114,205,111,217,118,213,132,182,155,177,169,196,175,199,183,170,201,181,214,166,240,151,249,152,262]],
        [[388, 375, 401, 456], [151, 262], [148,261,147,251,130,247,120,219,103,206,117,196,75,180,68,169,77,164,103,159,91,141,69,125,64,103,71,96,99,102,91,65,96,56,113,58,120,37,134,31,146,49,165,52,174,80,197,78,207,86,204,103,193,125,200,135,222,139,228,150,220,162,182,181,204,197,200,207,179,211,181,229,170,244,154,252,154,261]],
        [[452, 413, 505, 520], [153, 261], [150,260,150,245,137,241,125,200,103,181,121,169,105,148,79,133,75,117,82,114,108,116,102,97,89,75,91,65,114,66,123,40,133,41,145,28,163,49,175,46,182,55,180,84,201,83,210,93,205,106,183,140,186,147,206,152,200,166,177,179,172,193,188,202,173,218,171,235,155,246,155,260]],
        [[170, 824, 39, 852], [144, 275], [142,274,142,266,130,252,130,229,118,214,119,207,133,205,124,190,107,177,108,166,127,165,117,146,102,133,117,110,109,95,104,71,110,63,126,70,130,46,144,34,154,35,169,56,182,55,188,66,184,89,191,94,207,88,213,98,209,111,188,141,190,152,211,150,219,158,210,173,178,191,172,204,191,207,192,216,171,229,163,253,147,266,146,274]],
        [[748, 334, 832, 417], [153, 257], [150,256,151,244,140,235,133,206,141,194,129,179,114,164,113,154,134,151,129,138,105,111,104,96,110,91,134,97,130,62,136,51,151,55,161,38,179,35,190,53,201,56,204,78,224,77,230,87,227,100,209,131,231,139,234,148,222,160,192,171,191,182,206,194,199,203,178,209,175,231,156,246,155,256]],
    ];
    const stems = [[0.524, 0.91], [0.403, 0.849], [0.348, 0.848], [0.609, 0.886], [0.609, 0.868], [0.416, 0.887]];
    const centres = [0.46, 0.54, 0.64, 0.47, 0.29, 0.46], widths = [0.65, 0.56, 0.66, 0.56, 0.51, 0.55];
    const W = 900, H = 600, C = 300, mid = 128 / 255;
    const colour = [plane(W, H), plane(W, H), plane(W, H)], alpha = plane(W, H), normal = [plane(W, H), plane(W, H), plane(W, H)];
    cuts.forEach(([[x, y, u, v], [sx, sy], outline], i) => {
        const a = (x - u) / 120, b = (y - v) / 120;
        const crop = (p: Plane): Plane => affine(p, C, C, [b, a, 2 * u - 150 * b - 30 * a, -a, b, 2 * v + 150 * a - 30 * b]);
        const mask = erode(((m, s) => { for (let k = 0; k < m.d.length; k++) m.d[k] = Math.min(m.d[k]!, s.d[k]!); return m; })(polygon(C, C, outline), crop(sheet.ch[3]!)));
        for (let yy = sy - 12; yy <= sy + 2; yy++) for (let xx = sx - 2; xx < sx + 2; xx++) mask.d[yy * C + xx] = 1;   // the stem
        const rgb = sheet.ch.slice(0, 3).map(crop);
        // the normal turned with the picture, then its veins only (what is left over its blur)
        const c = b / Math.hypot(a, b), s = a / Math.hypot(a, b);
        const [nr, ng] = nsheet.ch.slice(0, 2).map(crop) as [Plane, Plane];
        const turned = [plane(C, C), plane(C, C)];
        for (let k = 0; k < C * C; k++) {
            turned[0]!.d[k] = clamp01(c * nr.d[k]! - s * ng.d[k]! + mid * (1 - c + s));
            turned[1]!.d[k] = clamp01(s * nr.d[k]! + c * ng.d[k]! + mid * (1 - c - s));
        }
        const veins = turned.map(p => { const lo = blur(p, 8); const q = plane(C, C); for (let k = 0; k < q.d.length; k++) q.d[k] = clamp01(p.d[k]! - lo.d[k]! + mid); return q; });
        veins.push(plane(C, C, 250 / 255));
        // the stem to LeafSet016's point, the midrib leaning to the cell's middle at the tip
        const [su, sv] = stems[i] as [number, number];
        const shear = (su - centres[i]!) / (sv - 0.09), scale = (sy - 30) / (C * (sv - 0.09)), w = widths[i]!;
        const warp = [w, -w * shear, sx - w * (C * su - C * sv * shear), 0, scale, 30 - 27 * scale];
        const x0 = C * (i % 3), y0 = C * Math.floor(i / 3);
        rgb.forEach((p, k) => paste(colour[k]!, affine(p, C, C, warp), x0, y0));
        veins.forEach((p, k) => paste(normal[k]!, affine(p, C, C, warp), x0, y0));
        paste(alpha, blur(affine(mask, C, C, warp), 0.85), x0, y0);
    });
    // the park scene's material for these leaves: colour x (1.86, 1.67, 0.96), normal x (0.65, -0.65), roughness 0.5
    [1.86, 1.67, 0.96].forEach((f, k) => { const d = colour[k]!.d; for (let i = 0; i < d.length; i++) d[i] = linearToSrgb(clamp01(srgbToLinear(d[i]!) * f)); });   // in linear light, as the scene's material
    for (let i = 0; i < W * H; i++) {
        const nx = (normal[0]!.d[i]! * 2 - 1) * 0.65, ny = -(normal[1]!.d[i]! * 2 - 1) * 0.65, nz = normal[2]!.d[i]! * 2 - 1;
        const l = Math.hypot(nx, ny, nz) || 1;
        normal[0]!.d[i] = (nx / l + 1) / 2; normal[1]!.d[i] = (ny / l + 1) / 2; normal[2]!.d[i] = (nz / l + 1) / 2;
    }
    return { colour, alpha, normal, rough: plane(W, H, 0.5) };
}

function leafSet016(dir: string): { colour: Plane[]; alpha: Plane; normal: Plane[]; rough: Plane } {
    const read = (f: string): Picture => {
        const path = join(dir, f);
        if (!existsSync(path)) throw Error(`${path} is missing: give the folder with ambientCG's LeafSet016 (2K) with --from`);
        return readPicture(path);
    };
    return { colour: read('LeafSet016Color.jpg').ch.slice(0, 3), alpha: read('LeafSet016Opacity.jpg').ch[0]!, normal: read('LeafSet016NormalGL.jpg').ch.slice(0, 3), rough: read('LeafSet016Roughness.jpg').ch[0]! };
}

const set = leaves === 'oak' ? oakAtlas(join(models, '../textures/oak-leafs')) : leafSet016(from);
mkdirSync(out, { recursive: true });
writePng(join(out, 'park-oak.png'), picture([...bleed(set.colour, set.alpha), set.alpha]));
writePng(join(out, 'park-oak-normal.png'), picture(set.normal));
writePng(join(out, 'park-oak-rough.png'), picture([set.rough]));
const barkFrom = join(models, 'park-broadleaf');
for (const tail of ['-bark.jpg', '-bark-normal.jpg', '-bark-rough.png', '-bark-ao.jpg', '-bark-height.png'])
    copyFileSync(join(barkFrom, `park-broadleaf${tail}`), join(out, `park-oak${tail}`));
const broadleaf = JSON.parse(readFileSync(join(barkFrom, 'park-broadleaf.json'), 'utf8')) as { barkHeightMetres?: number[] };
const source = leaves === 'oak'
    ? 'Marcus Andersson\'s own work: the oak leaves cut from leaf sheets and the bark generated by him with Google Gemini image generation ("Nano Banana"), made into maps with tree-tool\'s scripts/textures (park-oak.ts --leaves oak)'
    : 'Leaves: ambientCG LeafSet016 (https://ambientcg.com/a/LeafSet016, CC0). Bark: Marcus Andersson\'s own work, generated by him with Google Gemini image generation ("Nano Banana"), made into maps with tree-tool\'s scripts/textures';
writeFileSync(join(out, 'park-oak.json'), JSON.stringify({
    name: 'park-oak', license: 'CC0-1.0', source, leaves,
    ...(broadleaf.barkHeightMetres ? { barkHeightMetres: broadleaf.barkHeightMetres } : {}),
    sprites: species('park-oak').materials.sprites,
}, null, 1) + '\n');
console.log(`${out}: park-oak.png, -normal.png, -rough.png, the bark and park-oak.json (${leaves} leaves)`);
