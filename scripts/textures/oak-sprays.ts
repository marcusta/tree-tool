// bun scripts/textures/oak-sprays.ts
// Bake the six LeafSet016 scans (ambientCG, https://ambientcg.com/a/LeafSet016, CC0)
// into sprays. The source maps are the original output of park-oak.ts in tree-tool-models.
import { join } from 'node:path';
import { species } from '../../packages/trees/species';
import { picture, plane, readPicture, sampleBilinear, writePng } from './image';
import { bleed } from './bleed';

const src = join(import.meta.dir, '../../../tree-tool-models/models/park-oak/park-oak');
const out = join(import.meta.dir, '../../packages/trees/atlas/park-oak');
const color = readPicture(src + '.png'), normal = readPicture(src + '-normal.png'), rough = readPicture(src + '-rough.png');
const sprites = species('park-oak').materials.sprites;
const size = 512, w = size * 3, h = size * 2;
const rgb = [plane(w, h), plane(w, h), plane(w, h)], alpha = plane(w, h);
const normals = [plane(w, h,0.5), plane(w, h,0.5), plane(w, h,1)], roughness = plane(w, h,0.7);
let seed = 91;
const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;

for (const sp of sprites) {
    const x0 = Math.round(sp.rect[0] * w), y0 = Math.round((1 - sp.rect[3]) * h);
    const bx = sp.base[0] * w - x0, by = (1 - sp.base[1]) * h - y0;
    const stem = (y: number) => bx + (size * 0.5 - bx) * (by - y) / (size * 0.5);
    for (let y = Math.round(by); y >= size * 0.28; y--) {
        const radius = 1 + 3 * y / size;
        for (let x = Math.ceil(stem(y) - radius); x <= stem(y) + radius; x++) {
            const i = (y0 + y) * w + x0 + x;
            alpha.d[i] = 1;
            rgb[0]!.d[i] = 0.42; rgb[1]!.d[i] = 0.32; rgb[2]!.d[i] = 0.14;
        }
    }
    // Alternate sides of the stem. Vary tilt, foreshortening and brightness independently.
    for (let k = 0; k < 13; k++) {
        const leaf = sprites[Math.floor(random() * sprites.length)]!;
        const [u0, v0, u1, v1] = leaf.rect;
        const cy = by - size * (0.09 + 0.037 * k), cx = stem(cy);
        const angle = k === 12 ? 0 : (k % 2 ? -1 : 1) * (1.63 - 0.09 * k + 1.04 * (random() - 0.5));
        const c = Math.cos(angle), s = Math.sin(angle), len = size * (0.245 + random() * 0.114);
        const width = len * (0.48 + 0.28 * random()), gain = 0.69 + 0.31 * random();
        const tilt = 0.65 * (random() - 0.5);
        for (let y = 5; y < size - 5; y++) for (let x = 5; x < size - 5; x++) {
            const across = ((x - cx) * c + (y - cy) * s) / width;
            const along = ((x - cx) * s - (y - cy) * c) / len;
            const u = leaf.base[0] + across * (u1 - u0), v = leaf.base[1] + along * (v1 - v0);
            if (u <= u0 || u >= u1 || v <= v0 || v >= v1) continue;
            const sample = (p: typeof alpha) => sampleBilinear(p, u * p.w - 0.5, (1 - v) * p.h - 0.5, false);
            const a = sample(color.ch[3]!);
            if (a < 0.4) continue;
            const i = (y0 + y) * w + x0 + x;
            alpha.d[i] = a;
            for (let j = 0; j < 3; j++) rgb[j]!.d[i] = sample(color.ch[j]!) * gain;
            const nx = sample(normal.ch[0]!) * 2 - 1 + tilt + 0.6 * across;
            const ny = sample(normal.ch[1]!) * 2 - 1 + 0.45 * (along - 0.4);
            const scale = 0.5 / Math.hypot(nx, ny, 1);
            normals[0]!.d[i] = 0.5 + (c * nx + s * ny) * scale;
            normals[1]!.d[i] = 0.5 + (c * ny - s * nx) * scale;
            normals[2]!.d[i] = 0.5 + scale;
            roughness.d[i] = sample(rough.ch[0]!);
        }
    }
}
writePng(out + '.png', picture([...bleed(rgb, alpha), alpha]));
writePng(out + '-normal.png', picture(normals));
writePng(out + '-rough.png', picture([roughness]));
