// Grown trees side by side at one scale, seen from the side: stems with their feet, the ground, a scale in metres.
// Drawn here in Bun, without Unity.
import { footRadius, growFoot, type Foot } from '../../packages/trees/foot';
import { resolveParams, TreeRng } from '../../packages/trees/generator';
import type { GrownTree } from '../../packages/trees/simulator/grow';
import { presetPart } from '../../packages/trees/simulator/presets';
import type { GrowthSettings } from '../../packages/trees/simulator/profile';
import { picture, plane, type Picture } from '../textures/image';

export interface SheetTree { seed: number; tree: GrownTree }
export interface SheetView {
    /** The compass angle that is to the right in the picture, degrees. */
    rightDeg?: number;
    /** The heights the picture shows, metres. Default: the ground to over the tallest tree. */
    fromM?: number;
    toM?: number;
    /** The picture's height in pixels, labels aside. */
    px?: number;
}

/** The foot the generator gives a preset with this stem and seed. */
export function footOf(growth: GrowthSettings, seed: number, dbhM: number): Foot {
    const params = resolveParams(presetPart(growth, 'foot')), rng = new TreeRng((seed ^ 0x6f6f7421) >>> 0);
    return growFoot(params.foot, dbhM, () => rng.next(), params.flare.fluting, params.flare.rootExposure);
}

type Rgb = readonly [number, number, number];
const SKY: Rgb = [0.83, 0.86, 0.88], GROUND: Rgb = [0.3, 0.33, 0.24], LINE: Rgb = [0.72, 0.76, 0.79], INK: Rgb = [0.08, 0.08, 0.08], WOOD: Rgb = [0.55, 0.39, 0.28];
/** Samples per pixel side. */
const FINE = 3;
const LABEL_PX = 62, AXIS_PX = 76;

/** One ring of a stem in the picture: its two edges and its height, metres. */
interface Ring { left: number; right: number; z: number }

function rings(growth: GrowthSettings, { seed, tree }: SheetTree, rightDeg: number): Ring[] {
    const a = rightDeg * Math.PI / 180, { stem } = tree, foot = tree.dbhM > 0 ? footOf(growth, seed, tree.dbhM) : undefined;
    const across = (n: { p: readonly number[] }): number => n.p[0]! * Math.cos(a) + n.p[1]! * Math.sin(a);
    const out: Ring[] = [];
    for (let i = 0; i < stem.length; i++) {
        const b = stem[i]!, from = stem[i - 1];
        // the foot's curve needs a ring every other centimetre, the stem one a node
        const steps = from && foot && from.p[2] < foot.topM * 1.4 ? Math.max(1, Math.ceil((b.p[2] - from.p[2]) / 0.02)) : 1;
        for (let k = from ? 1 : steps; k <= steps; k++) {
            const t = k / steps, mix = (x: number, y: number): number => x + (y - x) * t;
            const z = from ? mix(from.p[2], b.p[2]) : b.p[2], x = from ? mix(across(from), across(b)) : across(b), r = from ? mix(from.radiusM, b.radiusM) : b.radiusM;
            let left = 1, right = 1;
            if (foot && z < foot.topM * 1.4) {
                const width = Array.from({ length: 72 }, (_, j) => { const az = j * Math.PI / 36; return footRadius(foot, az, z) * Math.cos(az - a); });
                left = -Math.min(...width); right = Math.max(...width);
            }
            out.push({ left: x - r * left, right: x + r * right, z });
        }
    }
    return out;
}

/** The trees from left to right in the order given, with the seed, the age and the size under each. */
export function drawSheet(growth: GrowthSettings, trees: SheetTree[], view: SheetView = {}): Picture {
    const fromM = view.fromM ?? 0, toM = view.toM ?? Math.max(...trees.map(t => t.tree.heightM)) * 1.04, px = view.px ?? 1400, scale = px / (toM - fromM);
    const drawn = trees.map(t => rings(growth, t, view.rightDeg ?? 0).filter((r, i, all) => (all[i + 1]?.z ?? r.z) >= fromM && (all[i - 1]?.z ?? r.z) <= toM));
    // each tree has room for its own lean, and its label under it
    const gap = Math.max(0.025 * px, 14) / scale, least = 124 / scale;
    let x = AXIS_PX / scale;
    const places = drawn.map(d => {
        const left = Math.min(0, ...d.map(r => r.left)), right = Math.max(0, ...d.map(r => r.right)), pad = Math.max(0, least - (right - left)) / 2;
        const at = x + pad - left;
        x += right - left + 2 * pad + gap;
        return { at, middle: at + (left + right) / 2 };
    });
    const w = Math.ceil(x * scale), h = px + LABEL_PX, rgb = [0, 1, 2].map(c => plane(w, h, SKY[c]!));
    const put = (i: number, colour: Rgb, part: number): void => { for (let c = 0; c < 3; c++) rgb[c]!.d[i] = rgb[c]!.d[i]! * (1 - part) + colour[c]! * part; };

    const stepM = [0.1, 0.25, 0.5, 1, 2, 5, 10].find(s => s * scale >= 60) ?? 10, marks: { y: number; text: string }[] = [];
    for (let m = Math.ceil(fromM / stepM - 1e-9) * stepM; m <= toM; m += stepM) {
        const y = Math.round(px - (m - fromM) * scale);
        if (y < 0 || y > px) continue;
        if (y < px) for (let i = AXIS_PX - 8; i < w; i++) put(y * w + i, LINE, 1);
        marks.push({ y, text: `${+m.toFixed(2)} m` });
    }
    for (let y = px; y < h; y++) for (let i = 0; i < w; i++) put(y * w + i, y < px + 3 && fromM === 0 ? GROUND : [1, 1, 1], 1);

    const cover = new Float32Array(w * px), light = new Float32Array(w * px);
    drawn.forEach((d, n) => {
        for (let i = 1; i < d.length; i++) {
            const a = d[i - 1]!, b = d[i]!, low = px - (a.z - fromM) * scale, high = px - (b.z - fromM) * scale;
            for (let s = Math.max(0, Math.ceil(high * FINE - 0.5)); s < Math.min(px * FINE, low * FINE - 0.5); s++) {
                const y = (s + 0.5) / FINE, t = low > high ? (low - y) / (low - high) : 0;
                const left = (places[n]!.at + a.left + (b.left - a.left) * t) * scale, right = (places[n]!.at + a.right + (b.right - a.right) * t) * scale;
                for (let p = Math.max(0, Math.floor(left)); p <= Math.min(w - 1, Math.floor(right)); p++) {
                    const part = (Math.min(p + 1, right) - Math.max(p, left)) / FINE, at = (s / FINE | 0) * w + p;
                    if (part <= 0) continue;
                    // a round stem lit from the upper left
                    const u = Math.max(-1, Math.min(1, (p + 0.5 - left) / (right - left) * 2 - 1));
                    cover[at]! += part;
                    light[at]! += part * (0.35 + 0.65 * Math.max(0, -0.55 * u + 0.83 * Math.sqrt(1 - u * u)));
                }
            }
        }
    });
    for (let i = 0; i < cover.length; i++) if (cover[i]! > 0) { const l = light[i]! / cover[i]!; put(i, [WOOD[0] * l, WOOD[1] * l, WOOD[2] * l], Math.min(1, cover[i]!)); }

    const write = (text: string, middle: number, top: number): void => {
        const left = Math.round(middle - text.length * 12 / 2);
        [...text].forEach((c, n) => (GLYPHS[c] ?? []).forEach((row, y) => {
            for (let b = 0; b < 5; b++) if (row >> (4 - b) & 1) for (let k = 0; k < 4; k++) {
                const px2 = left + n * 12 + b * 2 + (k & 1), py = top + y * 2 + (k >> 1);
                if (px2 >= 0 && px2 < w && py >= 0 && py < h) put(py * w + px2, INK, 1);
            }
        }));
    };
    for (const m of marks) write(m.text, AXIS_PX / 2 - 2, Math.max(0, Math.min(px - 14, m.y - 7)));
    trees.forEach(({ seed, tree }, n) => {
        const middle = places[n]!.middle * scale;
        write(`seed ${seed}`, middle, px + 6);
        write(`${tree.age} y ${tree.heightM.toFixed(tree.heightM < 10 ? 1 : 0)} m`, middle, px + 24);
        write(`${(tree.dbhM * 100).toFixed(0)} cm`, middle, px + 42);
    });
    return picture(rgb);
}

/** Five by seven pixels, one number a row, the letters the labels use. */
const GLYPHS: Record<string, number[]> = {
    '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14], '2': [14, 17, 1, 2, 4, 8, 31], '3': [31, 2, 4, 2, 1, 17, 14], '4': [2, 6, 10, 18, 31, 2, 2],
    '5': [31, 16, 30, 1, 1, 17, 14], '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8], '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
    '.': [0, 0, 0, 0, 0, 12, 12], '-': [0, 0, 0, 31, 0, 0, 0], 'c': [0, 0, 14, 16, 16, 17, 14], 'd': [1, 1, 13, 19, 17, 17, 15], 'e': [0, 0, 14, 17, 31, 16, 14], 'm': [0, 0, 26, 21, 21, 17, 17], 's': [0, 0, 14, 16, 14, 1, 30], 'y': [0, 0, 17, 17, 15, 1, 14],
};
