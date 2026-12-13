// Sets out of the intake, written as the pictures a tree program asks for: the tree lab draws a species when
// <id>.png, <id>-normal.png, <id>-rough.png, <id>-bark.jpg, <id>-bark-normal.jpg and <id>-bark-rough.png lie in
// <models>/<id>/ (scripts/lab-app/treegen.ts), and takes <id>-ao.png, <id>-trans.png, <id>-bark-ao.jpg and
// <id>-bark-height.png when they are there.
//
// The one bark slot is filled in one of two ways, by how the species' generator settings lay bark on the stem:
//   a tile         the species has `materials.barkTileM`: the laid tile as it is, tiling round and up the stem.
//   a trunk picture  the species has none (pine): the picture runs once from the stem's foot to its top and twice round
//                  it, and the limbs take its upper end. Such a picture is drawn here out of tiles: the lower bark from
//                  the foot, the upper bark above, each laid a whole number of times across so that it closes round
//                  the stem. One picture over a whole stem is far coarser up the stem than round it; see `trunkPicture`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BarkSet } from './bark';
import { cropPlane, type Picture, type Plane, plane, readPicture, resizePicture, stats, writeJpeg, writePng } from './image';

export interface BarkSetOnDisk extends BarkSet {
    json: { name: string; license: string; source?: Record<string, unknown>; species?: Record<string, unknown>; plateWidthMetres?: number };
}

/** A bark set as `writeBarkSet` left it. */
export function readBarkSet(dir: string): BarkSetOnDisk {
    const json = JSON.parse(readFileSync(join(dir, 'set.json'), 'utf8')) as BarkSetOnDisk['json'] & {
        tile: { px: [number, number]; metres: [number, number] };
        maps: { height: { blackMetres: number; whiteMetres: number } };
    };
    const h01 = readPicture(join(dir, 'height.png')).ch[0]!;
    const { blackMetres: lo, whiteMetres: hi } = json.maps.height;
    return {
        px: json.tile.px,
        metres: json.tile.metres,
        albedo: readPicture(join(dir, 'albedo.png')),
        normal: readPicture(join(dir, 'normal.png')),
        height: { w: h01.w, h: h01.h, d: h01.d.map((v) => lo + v * (hi - lo)) },
        ao: readPicture(join(dir, 'ao.png')).ch[0]!,
        roughness: readPicture(join(dir, 'roughness.png')).ch[0]!,
        json,
    };
}

export interface TrunkOptions {
    /** Metres the picture covers: across (half the stem's girth where the picture goes twice round) and up the stem. */
    across: number;
    up: number;
    /** How much taller than true the lower bark is drawn. One picture over 16 m of stem has under 8 mm a pixel up the
     *  stem: plates at their true height would be six pixels tall. Drawn taller, they stay plates. */
    stretch: number;
    /** The upper bark: the share of the stem's height where the first of it shows and where the last plate ends. */
    upper?: { set: BarkSet; from: number; full: number; stretch: number };
    size: number;
}

export interface TrunkPicture extends BarkSet {
    report: string[];
}

interface Shown {
    w: number;
    h: number;
    /** colour r g b, slope x, slope y, height in metres, ao, roughness */
    ch: Float32Array[];
    across: number;
    scale: number;
}

/** A tile reduced to the size it has in the trunk picture: `n` times across its width, box filtered, slopes rescaled. */
function shown(set: BarkSet, opt: TrunkOptions, stretch: number): Shown {
    const n = Math.max(1, Math.round(opt.across / set.metres[0]));
    const scale = opt.across / (n * set.metres[0]);
    const w = Math.round(opt.size / n);
    const h = Math.max(1, Math.round((opt.size * set.metres[1] * scale * stretch) / opt.up));
    const [sw, sh] = [set.albedo.w, set.albedo.h];
    const src: ((i: number) => number)[] = [
        (i) => set.albedo.ch[0]!.d[i]!,
        (i) => set.albedo.ch[1]!.d[i]!,
        (i) => set.albedo.ch[2]!.d[i]!,
        // the slopes of the surface as it is shown: flatter where the tile is drawn larger
        (i) => -(set.normal.ch[0]!.d[i]! * 2 - 1) / Math.max(0.05, set.normal.ch[2]!.d[i]! * 2 - 1) / scale,
        (i) => -(set.normal.ch[1]!.d[i]! * 2 - 1) / Math.max(0.05, set.normal.ch[2]!.d[i]! * 2 - 1) / (scale * stretch),
        (i) => set.height.d[i]!,
        (i) => set.ao.d[i]!,
        (i) => set.roughness.d[i]!,
    ];
    const ch = src.map(() => new Float32Array(w * h));
    const count = new Float32Array(w * h);
    for (let y = 0; y < sh; y++) {
        const by = Math.min(h - 1, Math.floor((y * h) / sh));
        for (let x = 0; x < sw; x++) {
            const k = by * w + Math.min(w - 1, Math.floor((x * w) / sw));
            const i = y * sw + x;
            count[k]! += 1;
            for (let c = 0; c < src.length; c++) ch[c]![k]! += src[c]!(i);
        }
    }
    for (let k = 0; k < w * h; k++) for (const c of ch) c[k] = c[k]! / Math.max(1, count[k]!);
    return { w, h, ch, across: n, scale };
}

/**
 * One picture for a whole stem, foot at the bottom: the lower bark's tile laid from the foot, and above
 * `upper.from` of the height the upper bark, coming in first in the cracks between the plates.
 */
export function trunkPicture(lower: BarkSet, opt: TrunkOptions): TrunkPicture {
    const S = opt.size;
    const lo = shown(lower, opt, opt.stretch);
    const up = opt.upper ? shown(opt.upper.set, opt, opt.upper.stretch) : undefined;
    const out = Array.from({ length: 8 }, () => new Float32Array(S * S));
    // the lower bark's height from 0 (the bottom of a crack) to 1, to let the upper bark in at the cracks first
    let hMin = Infinity;
    let hMax = -Infinity;
    for (const v of lo.ch[5]!) {
        hMin = Math.min(hMin, v);
        hMax = Math.max(hMax, v);
    }
    const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    for (let y = 0; y < S; y++) {
        const fromFoot = S - 1 - y;
        const v = (fromFoot + 0.5) / S;
        const ly = lo.h - 1 - (fromFoot % lo.h);
        const uy = up ? up.h - 1 - (fromFoot % up.h) : 0;
        const t = opt.upper ? (v - opt.upper.from) / Math.max(1e-6, opt.upper.full - opt.upper.from) : -1;
        for (let x = 0; x < S; x++) {
            const li = ly * lo.w + (x % lo.w);
            let m = 0;
            if (up && t > -0.2) m = smooth(t * 1.6 - 0.3 + (0.5 - (lo.ch[5]![li]! - hMin) / (hMax - hMin || 1)) * 0.6);
            const ui = up ? uy * up.w + (x % up.w) : 0;
            const o = y * S + x;
            for (let c = 0; c < 8; c++) out[c]![o] = m > 0 && up ? lo.ch[c]![li]! * (1 - m) + up.ch[c]![ui]! * m : lo.ch[c]![li]!;
        }
    }
    const pl = (d: Float32Array): Plane => ({ w: S, h: S, d });
    const nx = plane(S, S);
    const ny = plane(S, S);
    const nz = plane(S, S);
    for (let i = 0; i < S * S; i++) {
        const sx = out[3]![i]!;
        const sy = out[4]![i]!;
        const len = Math.hypot(sx, sy, 1);
        nx.d[i] = (-sx / len) * 0.5 + 0.5;
        ny.d[i] = (-sy / len) * 0.5 + 0.5;
        nz.d[i] = (1 / len) * 0.5 + 0.5;
    }
    const mmUp = (opt.up / S) * 1000;
    const report = [
        `trunk picture: ${opt.across} m across (twice round a stem ${((opt.across * 2) / Math.PI).toFixed(2)} m thick), ${opt.up} m up; a pixel is ${((opt.across / S) * 1000).toFixed(1)} mm across and ${mmUp.toFixed(1)} mm up the stem`,
        `lower bark: ${lo.across} tiles across at ${(lo.scale * 100).toFixed(0)} % of its true size, drawn ${opt.stretch} times taller (a tile is ${lo.h} px tall in the picture)`,
        ...(up && opt.upper
            ? [
                  `upper bark: ${up.across} tiles across at ${(up.scale * 100).toFixed(0)} % of its true size, drawn ${opt.upper.stretch} times taller; it comes in from ${(opt.upper.from * 100).toFixed(0)} % of the height (${(opt.upper.from * opt.up).toFixed(1)} m), in the cracks first, and is alone from ${(opt.upper.full * 100).toFixed(0)} % (${(opt.upper.full * opt.up).toFixed(1)} m)`,
              ]
            : []),
    ];
    return {
        px: [S, S],
        metres: [opt.across, opt.up],
        albedo: { w: S, h: S, ch: [pl(out[0]!), pl(out[1]!), pl(out[2]!)] },
        normal: { w: S, h: S, ch: [nx, ny, nz] },
        height: pl(out[5]!),
        ao: pl(out[6]!),
        roughness: pl(out[7]!),
        report,
    };
}

/** Pieces of a trunk picture drawn back at their true proportion: the foot, where the barks meet, the top. */
export function trunkProof(t: TrunkPicture, at: number[], metresUp = 2.2, pxAcross = 420): Picture[] {
    const S = t.albedo.w;
    return at.map((v) => {
        const rows = Math.max(2, Math.round((metresUp / t.metres[1]) * S));
        const y0 = Math.min(S - rows, Math.max(0, Math.round((1 - v) * S - rows / 2)));
        const piece: Picture = { w: S, h: rows, ch: t.albedo.ch.map((c) => cropPlane(c, 0, y0, S, rows)) };
        return resizePicture(piece, pxAcross, Math.round((pxAcross * metresUp) / t.metres[0]));
    });
}

export interface LabInstall {
    id: string;
    /** A spray or tuft atlas folder (albedo, normal, roughness, ao, thickness, atlas.json). */
    atlas: string;
    bark: BarkSet;
    /** What goes into <id>.json beside the sprites: where the pictures come from and how the files were made. */
    about: Record<string, unknown>;
}

/** Writes the lab's pictures for one species into `<models>/<id>/`; returns the files written. */
export function installLab(models: string, o: LabInstall): string[] {
    const dir = join(models, o.id);
    mkdirSync(dir, { recursive: true });
    const written: string[] = [];
    const png = (tail: string, pic: Picture): void => {
        writePng(join(dir, o.id + tail), pic);
        written.push(o.id + tail);
    };
    const jpg = (tail: string, pic: Picture, quality: number): void => {
        writeJpeg(join(dir, o.id + tail), pic, quality);
        written.push(o.id + tail);
    };
    const grey = (p: Plane): Picture => ({ w: p.w, h: p.h, ch: [p] });
    const read = (f: string): Picture => readPicture(join(o.atlas, f));
    png('.png', read('albedo.png'));
    png('-normal.png', read('normal.png'));
    png('-rough.png', read('roughness.png'));
    if (existsSync(join(o.atlas, 'ao.png'))) png('-ao.png', read('ao.png'));
    if (existsSync(join(o.atlas, 'thickness.png'))) {
        // translucency: what light a leaf lets through, white where one thin layer stands alone
        const th = read('thickness.png').ch[0]!;
        png('-trans.png', grey({ w: th.w, h: th.h, d: th.d.map((v) => 1 - v) }));
    }
    jpg('-bark.jpg', o.bark.albedo, 93);
    jpg('-bark-normal.jpg', o.bark.normal, 96);
    png('-bark-rough.png', grey(o.bark.roughness));
    jpg('-bark-ao.jpg', grey(o.bark.ao), 93);
    const st = stats(o.bark.height);
    png('-bark-height.png', grey({ w: o.bark.height.w, h: o.bark.height.h, d: o.bark.height.d.map((v) => (v - st.min) / (st.max - st.min || 1)) }));
    const atlas = JSON.parse(readFileSync(join(o.atlas, 'atlas.json'), 'utf8')) as { sprites: unknown[] };
    writeFileSync(join(dir, `${o.id}.json`), JSON.stringify({ ...o.about, barkHeightMetres: [Number(st.min.toFixed(5)), Number(st.max.toFixed(5))], sprites: atlas.sprites }, null, 1) + '\n');
    written.push(`${o.id}.json`);
    return written;
}

/** Names a bark set cannot take: `<id>-bark-<set>.jpg` would be one of the default bark's own files. */
const TAKEN = ['normal', 'rough', 'ao', 'height'];

/**
 * One more bark set for a species, beside its default bark: `<id>-bark-<set>.jpg`, `-normal.jpg`, `-rough.png`,
 * `-ao.jpg` and `-height.png` in `<models>/<id>/`, which a preset picks with `bark.set` in the generator's
 * species.json. The species' other pictures are left as they are; `<id>.json`, which `install` wrote, gets the set
 * under `barkSets` (where it comes from, its height in metres, its files). Returns the files written.
 */
export function installBarkSet(models: string, o: { id: string; set: string; bark: BarkSet; about: Record<string, unknown> }): string[] {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.set) || TAKEN.includes(o.set)) throw new Error(`a bark set's name is lower-case letters, digits and hyphens, and not one of ${TAKEN.join(', ')} (those are the default bark's files): "${o.set}"`);
    const dir = join(models, o.id);
    const about = join(dir, `${o.id}.json`);
    if (!existsSync(about)) throw new Error(`${about} is not there: install the species first (its atlas and default bark), then add bark sets`);
    const written: string[] = [];
    const name = (tail: string): string => `${o.id}-bark-${o.set}${tail}`;
    const grey = (p: Plane): Picture => ({ w: p.w, h: p.h, ch: [p] });
    const jpg = (tail: string, pic: Picture, quality: number): void => {
        writeJpeg(join(dir, name(tail)), pic, quality);
        written.push(name(tail));
    };
    const png = (tail: string, pic: Picture): void => {
        writePng(join(dir, name(tail)), pic);
        written.push(name(tail));
    };
    jpg('.jpg', o.bark.albedo, 93);
    jpg('-normal.jpg', o.bark.normal, 96);
    png('-rough.png', grey(o.bark.roughness));
    jpg('-ao.jpg', grey(o.bark.ao), 93);
    const st = stats(o.bark.height);
    png('-height.png', grey({ w: o.bark.height.w, h: o.bark.height.h, d: o.bark.height.d.map((v) => (v - st.min) / (st.max - st.min || 1)) }));
    const json = JSON.parse(readFileSync(about, 'utf8')) as { barkSets?: Record<string, unknown> };
    json.barkSets = { ...json.barkSets, [o.set]: { ...o.about, heightMetres: [Number(st.min.toFixed(5)), Number(st.max.toFixed(5))], files: [...written] } };
    writeFileSync(about, JSON.stringify(json, null, 1) + '\n');
    written.push(`${o.id}.json`);
    return written;
}
