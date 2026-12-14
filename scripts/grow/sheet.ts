// Grown trees side by side at one scale: stems with their feet, branches, needles, a scale in metres. Seen from the
// side, or a part of each tree from straight above. Drawn here in Bun, without Unity.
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
    /** The width shown of each tree, metres, with the stem in the middle. Default: the whole tree. */
    wideM?: number;
    /** Seen from straight above: the wood between `fromM` and `toM`, `wideM` across. */
    above?: boolean;
    /** False: wood only. */
    needles?: boolean;
}

/** The foot the generator gives a preset with this stem and seed. */
export function footOf(growth: GrowthSettings, seed: number, dbhM: number): Foot {
    const params = resolveParams(presetPart(growth, 'foot')), rng = new TreeRng((seed ^ 0x6f6f7421) >>> 0);
    return growFoot(params.foot, dbhM, () => rng.next(), params.flare.fluting, params.flare.rootExposure);
}

type Rgb = readonly [number, number, number];
const SKY: Rgb = [0.83, 0.86, 0.88], GROUND: Rgb = [0.3, 0.33, 0.24], LINE: Rgb = [0.72, 0.76, 0.79], INK: Rgb = [0.08, 0.08, 0.08], WOOD: Rgb = [0.55, 0.39, 0.28];
/** Dead branches and stubs: grey, as wood that has lost its bark. */
const DEAD: Rgb = [0.56, 0.56, 0.58];
/** Samples per pixel side. */
const FINE = 3;
const LABEL_PX = 62, AXIS_PX = 76;

/** Pine needles as strokes. These shape the picture only: the tree has no needle length until its leaves are built. */
const NEEDLE = { lengthM: 0.05, thickM: 0.0012, leaveDeg: 45 };
/** The area of the strokes over a shoot's one-sided needle area. Flat needles turned every way show half their area on
 *  average, and strokes turned every way show pi/4 of theirs. */
const SEEN_PART = 0.5 / (Math.PI / 4);
const NEEDLE_RGB: Rgb = [0.27, 0.4, 0.21];

/** A point in the picture's frame, metres: to the right, up the picture, towards the viewer. */
type Seen = readonly [number, number, number];

/** The samples of one tree's cell: the nearest thing at each, and its colour. */
class Cell {
    readonly w: number;
    readonly h: number;
    private readonly near: Float32Array;
    private readonly rgb: Uint8Array;
    /** The cell's corner is at (left, top), metres. `scale` is samples a metre. */
    constructor(readonly left: number, readonly top: number, readonly scale: number, w: number, h: number) {
        this.w = w * FINE; this.h = h * FINE;
        this.near = new Float32Array(this.w * this.h).fill(-Infinity);
        this.rgb = new Uint8Array(this.w * this.h * 3);
    }
    private set(at: number, depth: number, colour: Rgb, light: number): void {
        if (depth <= this.near[at]!) return;
        this.near[at] = depth;
        for (let c = 0; c < 3; c++) this.rgb[at * 3 + c] = Math.min(255, colour[c]! * light * 255);
    }
    /** A round tapered piece between two points. */
    round(a: Seen, b: Seen, ra: number, rb: number, colour: Rgb, light = 1): void {
        const k = this.scale, ax = (a[0] - this.left) * k, ay = (this.top - a[1]) * k, bx = (b[0] - this.left) * k, by = (this.top - b[1]) * k;
        // never thinner than a sample, or thin twigs break into dots
        const wa = Math.max(0.5, ra * k), wb = Math.max(0.5, rb * k), most = Math.max(wa, wb), dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy, len = Math.sqrt(long) || 1;
        for (let y = Math.max(0, Math.floor(Math.min(ay, by) - most)); y <= Math.min(this.h - 1, Math.ceil(Math.max(ay, by) + most)); y++)
            for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - most)); x <= Math.min(this.w - 1, Math.ceil(Math.max(ax, bx) + most)); x++) {
                const px = x + 0.5 - ax, py = y + 0.5 - ay, t = long > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / long)) : 0;
                const ox = px - t * dx, oy = py - t * dy, wide = wa + (wb - wa) * t, off = Math.hypot(ox, oy);
                if (off > wide) continue;
                const out = Math.sqrt(1 - (off / wide) ** 2), side = long > 0 ? (ox * -dy + oy * dx) / len / wide : 0;
                // lit from the upper left: the part of the surface that faces there
                const face = -0.5 * side * -dy / len - 0.35 * side * dx / len + 0.79 * out;
                this.set(y * this.w + x, a[2] + (b[2] - a[2]) * t + wide * out / k, colour, light * (0.4 + 0.65 * Math.max(0, face)));
            }
    }
    /** One row of the stem, `left` to `right` in metres: the foot is not round. */
    row(y: number, left: number, right: number, depth: number): void {
        const l = (left - this.left) * this.scale, r = (right - this.left) * this.scale;
        for (let x = Math.max(0, Math.ceil(l - 0.5)); x < Math.min(this.w, r - 0.5); x++) {
            const u = (x + 0.5 - l) / (r - l) * 2 - 1, out = Math.sqrt(Math.max(0, 1 - u * u));
            this.set(y * this.w + x, depth + (right - left) / 2 * out, WOOD, 0.35 + 0.65 * Math.max(0, -0.55 * u + 0.83 * out));
        }
    }
    /** The colour of one pixel and how much of it is covered. */
    pixel(x: number, y: number): { colour: Rgb; part: number } | undefined {
        const sum = [0, 0, 0];
        let n = 0;
        for (let i = 0; i < FINE; i++) for (let j = 0; j < FINE; j++) {
            const at = (y * FINE + i) * this.w + x * FINE + j;
            if (this.near[at] === -Infinity) continue;
            n++;
            for (let c = 0; c < 3; c++) sum[c]! += this.rgb[at * 3 + c]! / 255;
        }
        return n ? { colour: [sum[0]! / n, sum[1]! / n, sum[2]! / n], part: n / (FINE * FINE) } : undefined;
    }
}

/** One ring of a stem in the picture: its two edges, its height and its distance towards the viewer, metres. */
interface Ring { left: number; right: number; z: number; near: number }

function rings(growth: GrowthSettings, { seed, tree }: SheetTree, see: (p: readonly number[]) => Seen, rightDeg: number): Ring[] {
    const a = rightDeg * Math.PI / 180, { stem } = tree, foot = tree.dbhM > 0 ? footOf(growth, seed, tree.dbhM) : undefined;
    const out: Ring[] = [];
    for (let i = 0; i < stem.length; i++) {
        const b = stem[i]!, from = stem[i - 1], sb = see(b.p), sa = from ? see(from.p) : sb;
        // the foot's curve needs a ring every other centimetre, the stem one a node
        const steps = from && foot && from.p[2] < foot.topM * 1.4 ? Math.max(1, Math.ceil((b.p[2] - from.p[2]) / 0.02)) : 1;
        for (let k = from ? 1 : steps; k <= steps; k++) {
            const t = k / steps, mix = (x: number, y: number): number => x + (y - x) * t;
            const z = mix(sa[1], sb[1]), x = mix(sa[0], sb[0]), r = from ? mix(from.radiusM, b.radiusM) : b.radiusM;
            let left = 1, right = 1;
            if (foot && z < foot.topM * 1.4) {
                const width = Array.from({ length: 72 }, (_, j) => { const az = j * Math.PI / 36; return footRadius(foot, az, z) * Math.cos(az - a); });
                left = -Math.min(...width); right = Math.max(...width);
            }
            out.push({ left: x - r * left, right: x + r * right, z, near: mix(sa[2], sb[2]) });
        }
    }
    return out;
}

/** The needles of one shoot, round it and forwards. `seen` turns a direction into the picture's frame as it does a point. */
function needles(cell: Cell, from: readonly number[], to: readonly number[], areaM2: number, see: (p: readonly number[]) => Seen): void {
    const d = [0, 1, 2].map(c => to[c]! - from[c]!), long = Math.hypot(...d);
    if (long <= 0) return;
    const dir = d.map(x => x / long), low = Math.abs(dir[2]!) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const cross = (a: number[], b: number[]): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const s0 = cross(dir, low), sl = Math.hypot(...s0), side = s0.map(x => x / sl), top = cross(dir, side);
    // a stroke is at least a sample wide: far away there are fewer of them, so that the shoot stays as dense
    const count = Math.max(1, Math.round(SEEN_PART * areaM2 / (NEEDLE.lengthM * Math.max(NEEDLE.thickM, 1 / cell.scale))));
    for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count, at = i * 2.399963 + from[0]! * 50, fine = Math.abs(Math.sin(i * 12.9898 + from[1]! * 78.233)) , leave = (NEEDLE.leaveDeg + 20 * (fine - 0.5)) * Math.PI / 180, l = NEEDLE.lengthM * (0.8 + 0.4 * fine);
        const p = from.map((x, c) => x + d[c]! * t), q = p.map((x, c) => x + l * (dir[c]! * Math.cos(leave) + Math.sin(leave) * (side[c]! * Math.cos(at) + top[c]! * Math.sin(at))));
        cell.round(see(p), see(q), NEEDLE.thickM / 2, NEEDLE.thickM / 2, NEEDLE_RGB, 0.7 + 0.35 * fine + 0.25 * Math.sin(at) * side[2]! + 0.25 * (q[2]! - p[2]!) / l);
    }
}

/** The trees from left to right in the order given, with the seed, the age and the size under each. */
export function drawSheet(growth: GrowthSettings, trees: SheetTree[], view: SheetView = {}): Picture {
    const px = view.px ?? 1400, a = (view.rightDeg ?? 0) * Math.PI / 180, above = view.above ?? false, leaves = view.needles ?? true;
    const fromM = view.fromM ?? 0, toM = view.toM ?? Math.max(...trees.map(t => t.tree.heightM)) * 1.04;
    if (above && !view.wideM) throw Error('A view from above needs the width to show');
    const scale = px / (above ? view.wideM! : toM - fromM), reach = leaves ? NEEDLE.lengthM : 0;
    const see = (p: readonly number[]): Seen => {
        const right = p[0]! * Math.cos(a) + p[1]! * Math.sin(a), away = -p[0]! * Math.sin(a) + p[1]! * Math.cos(a);
        return above ? [right, away, p[2]!] : [right, p[2]!, -away];
    };
    // each tree has room for its own lean and crown, and its label under it
    const gap = Math.max(0.025 * px, 14) / scale, least = 124 / scale;
    let x = AXIS_PX / scale;
    const drawn = trees.map(t => {
        const all = rings(growth, t, see, view.rightDeg ?? 0), ring = above ? [] : all.filter((r, i) => (all[i + 1]?.z ?? r.z) >= fromM && (all[i - 1]?.z ?? r.z) <= toM);
        const { stem } = t.tree, middleM = (fromM + Math.min(toM, t.tree.heightM)) / 2, mid = see((stem.find(n => n.p[2] >= middleM) ?? stem[stem.length - 1]!).p);
        let left = Math.min(0, ...ring.map(r => r.left)), right = Math.max(0, ...ring.map(r => r.right));
        if (view.wideM) { left = mid[0] - view.wideM / 2; right = mid[0] + view.wideM / 2; }
        else for (const b of t.tree.branches) for (const n of b.nodes) if (n.p[2] >= fromM && n.p[2] <= toM) { const at = see(n.p)[0]; left = Math.min(left, at - reach); right = Math.max(right, at + reach); }
        const pad = Math.max(0, least - (right - left)) / 2, at = x + pad - left;
        x += right - left + 2 * pad + gap;
        return { ring, left, right, at, middle: at + (left + right) / 2, topM: above ? mid[1] + view.wideM! / 2 : toM };
    });
    const w = Math.ceil(x * scale), h = px + LABEL_PX, rgb = [0, 1, 2].map(c => plane(w, h, SKY[c]!));
    const put = (i: number, colour: Rgb, part: number): void => { for (let c = 0; c < 3; c++) rgb[c]!.d[i] = rgb[c]!.d[i]! * (1 - part) + colour[c]! * part; };

    const lowM = above ? 0 : fromM, highM = above ? view.wideM! : toM;
    const stepM = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10].find(s => s * scale >= 60) ?? 10, marks: { y: number; text: string }[] = [];
    for (let m = Math.ceil(lowM / stepM - 1e-9) * stepM; m <= highM; m += stepM) {
        const y = Math.round(px - (m - lowM) * scale);
        if (y < 0 || y > px) continue;
        if (y < px) for (let i = AXIS_PX - 8; i < w; i++) put(y * w + i, LINE, 1);
        marks.push({ y, text: `${+m.toFixed(2)} m` });
    }
    for (let y = px; y < h; y++) for (let i = 0; i < w; i++) put(y * w + i, y < px + 3 && fromM === 0 && !above ? GROUND : [1, 1, 1], 1);

    drawn.forEach((d, n) => {
        const { tree } = trees[n]!, startPx = Math.floor((d.at + d.left) * scale), cw = Math.min(w - startPx, Math.ceil((d.right - d.left) * scale) + 2);
        const cell = new Cell(startPx / scale - d.at, d.topM, scale * FINE, cw, px);
        for (let i = 1; i < d.ring.length; i++) {
            const a0 = d.ring[i - 1]!, b0 = d.ring[i]!, low = (toM - a0.z) * cell.scale, high = (toM - b0.z) * cell.scale;
            for (let s = Math.max(0, Math.ceil(high - 0.5)); s < Math.min(cell.h, low - 0.5); s++) {
                const t = low > high ? (low - s - 0.5) / (low - high) : 0, mix = (p: number, q: number): number => p + (q - p) * t;
                cell.row(s, mix(a0.left, b0.left), mix(a0.right, b0.right), mix(a0.near, b0.near));
            }
        }
        const axes = [{ nodes: tree.stem, needles: tree.needles, stem: true, colour: WOOD }, ...tree.branches.map(b => ({ nodes: b.nodes, needles: b.needles, stem: false, colour: b.died === undefined ? WOOD : DEAD }))];
        for (const axis of axes) for (let i = 1; i < axis.nodes.length; i++) {
            const p = axis.nodes[i - 1]!, q = axis.nodes[i]!;
            if (Math.max(p.p[2], q.p[2]) < fromM - reach || Math.min(p.p[2], q.p[2]) > toM + reach) continue;
            if (above || !axis.stem) cell.round(see(p.p), see(q.p), p.radiusM, q.radiusM, axis.colour);
            if (leaves && axis.needles[i]! > 0) needles(cell, p.p, q.p, axis.needles[i]! * ((tree.inputs['leaves.areaPerShoot'] ?? 0) + (tree.inputs['leaves.areaPerM'] ?? 0) * (q.along - p.along)), see);
        }
        for (const stub of tree.stubs) {
            const k = Math.max(1, tree.stem.findIndex(n => n.along >= stub.along)), lo = tree.stem[k - 1]!, hi = tree.stem[k]!, t = (stub.along - lo.along) / (hi.along - lo.along);
            const p = lo.p.map((x, c) => x + (hi.p[c]! - x) * t), q = p.map((x, c) => x + stub.dir[c]! * stub.reachM);
            if (p[2]! >= fromM && p[2]! <= toM) cell.round(see(p), see(q), stub.radiusM, stub.radiusM, DEAD);
        }
        for (let y = 0; y < px; y++) for (let i = 0; i < cw; i++) { const c = cell.pixel(i, y); if (c) put(y * w + startPx + i, c.colour, c.part); }
    });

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
        const middle = drawn[n]!.middle * scale;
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
