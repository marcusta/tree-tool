// Bark intake: a colour picture (and a normal picture when there is one) in, the texture set a trunk needs out.
// The steps do not care where the picture came from: an image generator's sheet that repeats inside itself,
// a photograph of a trunk, a scanned material. See README.md for the command.

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { normalSameSlopes, type Provenance, provenanceJson } from './check';
import { barkColour, gradeBark, type RGB } from './colour';
import { isPowerOfTwo } from './fft';
import { blur, correlation, luminance, type Picture, type Plane, percentile, plane, resizePlane, stats, writePng } from './image';
import {
    barkRoughness,
    crackPrior,
    decodeNormal,
    delight,
    edgesTogether,
    findNormalReading,
    luminanceSpread,
    type NormalReading,
    normalPicture,
    occlusion,
    plateSpacing,
    type Slopes,
    slopeAgreement,
    slopesByDifference,
    slopesFromHeight,
    slopesFromNormal,
    solveHeight,
    type Spread,
} from './maps';
import { quilt } from './synth';
import { cutTile, findPeriod, type Period, repeatScore } from './tile';

export interface BarkOptions {
    /**
     * The scale, one of two. `plateWidth`: metres from one crack to the next across the trunk, for a bark of plates.
     * `pictureWidth`: metres the whole source picture shows across, for a smooth bark or a picture asked for at a width.
     */
    plateWidth?: number;
    pictureWidth?: number;
    /**
     * How the normal picture stores its directions. Default `find`: read off the picture (maps.ts findNormalReading).
     * `told`: as `flipRed` and `flipGreen` say (both false: the picture is Unity's as it stands).
     */
    normalReading?: 'find' | 'told';
    /** The normal picture's red channel points left: turn it. */
    flipRed?: boolean;
    /** The normal picture's green channel points down the picture (DirectX convention): turn it. */
    flipGreen?: boolean;
    /** Side of the unique tile in px, a power of two. */
    size?: number;
    /** Side in px of a larger tile laid out of the source by example, to break the repeat; 0 for none. */
    synth?: number;
    /** Plates across the unique tile, counted by eye; default: measured from the cracks. */
    platesAcross?: number;
    /** Depth of the relief in metres (2nd to 98th percentile). Default: what the normal map's own slopes give. */
    relief?: number;
    /** The range the albedo's mean linear luminance is kept in. */
    albedoRange?: [number, number];
    /**
     * The share of the crack shadow that is taken out of the colour, 0 to 1. Default 1, and 0 when `colour` states a
     * contrast: the cracks' darkness is then part of the target. The shader shades no crack by the sun (a normal map
     * casts no shadow, the occlusion map dims the sky's light only), so an albedo without it draws as putty.
     */
    shadowOut?: number;
    /**
     * The share of the light from one side that is taken out of the colour. Default 1, and 0 when the normal picture
     * is the colour's brightness in red and green (check.ts normalSameSlopes over 0.5): the fit is then the
     * brightness against itself, and taking it out takes the picture's own contrast.
     */
    lightOut?: number;
    /** The colour the albedo is graded to: its mean, and its contrast when stated (colour.ts gradeBark). */
    colour?: { albedo: RGB; contrast?: number };
    seed?: number;
}

export interface BarkNumbers {
    period: Period;
    tileSourcePx: [number, number];
    seam: { across: { cut: number; straight: number }; down: { cut: number; straight: number } };
    plateSpacingPx: number;
    normal: {
        /** Mean distance from unit length of the source's stored vectors, and of the written normal picture's. */
        unitErrorBefore: number | null;
        unitErrorAfter: number;
        /** Share of the source normal map's slopes that any surface can have. */
        integrableBefore: number | null;
        /** How the source normal picture's channels were read, and what in the picture said so. */
        reading: NormalReading | null;
        /**
         * Correlation of the source normal's slopes, as read, with the slopes of the colour's crack structure, across
         * and down, at the scale of a plate.
         */
        colourSlopes: { x: number; y: number } | null;
        /** Correlation of the source normal's slopes with the slopes of the best height it allows (x, y). */
        agreementBefore: { x: number; y: number } | null;
        /** Correlation of the written normal picture's slopes with the written height's (x, y). */
        agreementAfter: { x: number; y: number };
        /** Correlation of the written normal's slopes with the source's: how much of the source's relief was kept. */
        keptFromSource: { x: number; y: number } | null;
        /** Correlation of the normal map's own height with the colour's cracks, at plate scale. */
        crackAgreement: number;
        /** Whether the source normal is steep where the colour has its edges (maps.ts edgesTogether): the two show the same bark. */
        edgesTogether: number | null;
    };
    reliefMetres: number;
    /** Metres from crack to crack: given, or the counted spacing at the picture's scale. */
    plateWidthMetres: number;
    luminance: { before: Spread; after: Spread };
    /** `removedPower`: the power of the occlusion taken out of the colour; `lightOut`: the share of the baked light taken out. */
    shadow: { occlusionPower: number; removedPower: number; bakedLight: { x: number; y: number }; lightOut: number };
    /**
     * The written albedo's colour (the set to use: the laid tile when there is one), the source picture's, and the
     * grade that took one to the other: the power on the luminance and the gain per channel.
     */
    colour: { albedo: ReturnType<typeof barkColour>; source: ReturnType<typeof barkColour>; grade: { power: number; gain: RGB } | null };
    /** Highest correlation of the tile with itself at a shift beyond two plates: the source, the unique tile, the laid tile. */
    repeat: { source: number; tile: number; laid: number | null };
}

export interface BarkSet {
    /** Side lengths in px and in metres. */
    px: [number, number];
    metres: [number, number];
    albedo: Picture;
    normal: Picture;
    /** Height in metres, zero mean. */
    height: Plane;
    ao: Plane;
    roughness: Plane;
}

export interface BarkResult {
    /** The unique tile: one period of the source. */
    tile: BarkSet;
    /** The larger tile laid by example, when asked for. */
    laid?: BarkSet;
    numbers: BarkNumbers;
}

const renormalise = (nx: Plane, ny: Plane, nz: Plane): void => {
    for (let i = 0; i < nx.d.length; i++) {
        const z = Math.max(nz.d[i]!, 0.05);
        const len = Math.hypot(nx.d[i]!, ny.d[i]!, z) || 1;
        nx.d[i]! /= len;
        ny.d[i]! /= len;
        nz.d[i] = z / len;
    }
};

interface Surface {
    set: BarkSet;
    spacing: number;
    integrable: number | null;
    colourSlopes: { x: number; y: number } | null;
    metresPerPx: number;
    agreementBefore: { x: number; y: number } | null;
    together: number | null;
    kept: { x: number; y: number } | null;
    crackAgreement: number;
    shadow: BarkNumbers['shadow'];
    spreadAfter: Spread;
    grade: { power: number; gain: RGB } | null;
    measured: ReturnType<typeof barkColour>;
    relief: number;
}

/**
 * The maps of one tile: colour planes (sRGB) and, when there is one, the normal's planes, all tiling.
 * `metresPerPx` unknown yet when `spacing` is not given: it is measured here and the plate width sets the scale.
 */
function surface(rgb: Plane[], normal: [Plane, Plane, Plane] | undefined, opt: BarkOptions, fixed: { spacing?: number; metresPerPx?: number } = {}): Surface {
    const w = rgb[0]!.w;
    const h = rgb[0]!.h;
    const colour: Picture = { w, h, ch: rgb };
    const lum = luminance(colour);
    const spacing = fixed.spacing ?? spacingOf(lum, opt);
    const prior = crackPrior(lum, spacing / 2);
    const metresPerPx = fixed.metresPerPx ?? opt.plateWidth! / spacing;
    let slopes: Slopes;
    if (normal) slopes = slopesFromNormal(...normal);
    else slopes = { gx: plane(w, h), gy: plane(w, h) };
    const solved = solveHeight(slopes, prior, spacing);
    const height = solved.height;
    let agreementBefore: Surface['agreementBefore'] = null;
    let colourSlopes: Surface['colourSlopes'] = null;
    let together: number | null = null;
    if (normal) {
        together = edgesTogether(lum, slopes);
        const fromColour = slopesFromHeight(prior);
        const soft = Math.max(1, spacing / 8);
        colourSlopes = {
            x: correlation(blur(slopes.gx, soft, true), blur(fromColour.gx, soft, true)),
            y: correlation(blur(slopes.gy, soft, true), blur(fromColour.gy, soft, true)),
        };
        // the best height the normal map allows on its own, for the "before" number
        const own = solveHeight(slopes, plane(w, h), 1e9).height;
        agreementBefore = slopeAgreement(slopes, slopesFromHeight(own));
    }
    const range = (p: Plane): number => percentile(p, 0.98) - percentile(p, 0.02);
    let depth = range(height) * metresPerPx;
    // The relief's strength. Told: that depth. With a normal map: its own strength, the mean slope of the height
    // brought back up to the normal map's (the solve drops the slopes no surface can have, which the eye had read
    // as relief). No normal map: the prior has no scale; a crack as deep as 15 % of the plate's width.
    let wanted = opt.relief ?? (normal ? depth : 0.15 * spacing * metresPerPx);
    if (normal && opt.relief === undefined) {
        const steep = (s: Slopes): number => {
            let sum = 0;
            for (let i = 0; i < s.gx.d.length; i++) sum += Math.hypot(s.gx.d[i]!, s.gy.d[i]!);
            return sum / s.gx.d.length;
        };
        const now = steep(slopesFromHeight(height));
        wanted = depth * Math.max(1, Math.min(1.5, now > 0 ? steep(slopes) / now : 1));
    }
    const k = depth > 0 ? wanted / depth : 1;
    if (k !== 1) for (let i = 0; i < height.d.length; i++) height.d[i]! *= k;
    depth = wanted;
    const out = slopesFromHeight(height);
    const ao = blur(occlusion(height, Math.round(spacing)), 0.7, true);
    const roughness = barkRoughness(height, ao, spacing / 2);
    const shade = delight(colour, ao, out, opt.albedoRange ?? [0.05, 0.3], opt.shadowOut ?? 1, opt.lightOut ?? 1);
    const grade = opt.colour ? gradeBark(shade.albedo, opt.colour) : null;
    const albedo = grade ? grade.albedo : shade.albedo;
    const metres = plane(w, h);
    for (let i = 0; i < metres.d.length; i++) metres.d[i] = height.d[i]! * metresPerPx;
    return {
        set: { px: [w, h], metres: [w * metresPerPx, h * metresPerPx], albedo, normal: normalPicture(out), height: metres, ao, roughness },
        spacing,
        integrable: normal ? solved.integrable : null,
        colourSlopes,
        metresPerPx,
        agreementBefore,
        together,
        kept: normal ? slopeAgreement(slopes, out) : null,
        crackAgreement: solved.priorAgreement,
        shadow: { occlusionPower: shade.occlusionPower, removedPower: shade.removedPower, bakedLight: shade.bakedLight, lightOut: opt.lightOut ?? 1 },
        spreadAfter: luminanceSpread(luminance(albedo)),
        grade: grade ? { power: grade.power, gain: grade.gain } : null,
        measured: barkColour(albedo),
        relief: depth,
    };
}

/** The plates' spacing in px, from the colour's cracks at a first guess of their scale. */
const spacingOf = (lum: Plane, opt: BarkOptions): number => (opt.platesAcross ? lum.w / opt.platesAcross : plateSpacing(blur(crackPrior(lum, lum.w / 24), 2, true)));

export function barkIntake(colour: Picture, normalPic: Picture | undefined, given: BarkOptions): BarkResult {
    const same = normalPic ? normalSameSlopes(normalPic) : null;
    const opt: BarkOptions = {
        ...given,
        shadowOut: given.shadowOut ?? (given.colour?.contrast ? 0 : 1),
        lightOut: given.lightOut ?? (same !== null && same > 0.5 ? 0 : 1),
    };
    const size = opt.size ?? 1024;
    if ((opt.plateWidth === undefined) === (opt.pictureWidth === undefined)) throw new Error('give the scale one way: --plate-width or --picture-width, in metres');
    if (!isPowerOfTwo(size)) throw new Error('--size must be a power of two');
    if (opt.synth && !isPowerOfTwo(opt.synth)) throw new Error('--synth must be a power of two');
    const rgb = colour.ch.slice(0, 3);
    if (rgb.length < 3) throw new Error('the colour picture must be RGB');
    const lum = luminance(colour);
    const period = findPeriod(lum);
    let nrm: [Plane, Plane, Plane] | undefined;
    let unitBefore: number | null = null;
    if (normalPic) {
        const sized =
            normalPic.w === colour.w && normalPic.h === colour.h
                ? normalPic
                : { w: colour.w, h: colour.h, ch: normalPic.ch.map((c) => resizePlane(c, colour.w, colour.h)) };
        const dec = decodeNormal(sized);
        unitBefore = dec.unitError;
        nrm = [dec.nx, dec.ny, dec.nz];
    }
    const guides = nrm ? [...rgb, nrm[0], nrm[1]] : rgb;
    const payload = nrm ? [...rgb, ...nrm] : rgb;
    const { planes, cut } = cutTile(guides, payload, period);
    const sized = planes.map((p) => resizePlane(p, size, size, true));
    const tileRgb = sized.slice(0, 3);
    const tileNrm = nrm ? (sized.slice(3, 6) as [Plane, Plane, Plane]) : undefined;
    if (tileNrm) renormalise(...tileNrm);
    let reading: NormalReading | null = null;
    if (nrm && tileNrm) {
        const tileLum = luminance({ w: size, h: size, ch: tileRgb });
        const spacing = spacingOf(tileLum, opt);
        const found = findNormalReading(...tileNrm, crackPrior(tileLum, spacing / 2), spacing);
        reading = opt.normalReading === 'told' || opt.flipRed || opt.flipGreen ? { ...found, flipRed: !!opt.flipRed, flipGreen: !!opt.flipGreen, by: 'told' } : found;
        // the source's planes too: the laid tile is quilted out of them
        const turn = (p: Plane): void => {
            for (let i = 0; i < p.d.length; i++) p.d[i] = -p.d[i]!;
        };
        if (reading.flipRed) for (const p of [nrm[0], tileNrm[0]]) turn(p);
        if (reading.flipGreen) for (const p of [nrm[1], tileNrm[1]]) turn(p);
        // what the picture itself said, kept beside what was told
        if (reading.by === 'told') reading = { ...reading, found: { flipRed: found.flipRed, flipGreen: found.flipGreen, by: found.by } };
    }
    // a picture given by its width: a tile px is that many source px, and a source px that many metres
    const pictureScale = opt.pictureWidth !== undefined ? { metresPerPx: (opt.pictureWidth / colour.w) * (cut.w / size) } : {};
    const tile = surface(tileRgb, tileNrm, opt, pictureScale);
    const scale = size / cut.w; // tile px per source px
    const minLag = 2 * tile.spacing;
    const repeatSource = repeatScore(lum, minLag / scale).score;
    const repeatTile = repeatScore(luminance({ w: size, h: size, ch: tileRgb }), minLag).score;

    let laid: Surface | undefined;
    let repeatLaid: number | null = null;
    if (opt.synth) {
        // Laid at the tile's own pixel density out of the whole source: all its variants of a plate take part.
        const srcW = Math.round(colour.w * scale);
        const srcH = Math.round(colour.h * (size / cut.h));
        const src = payload.map((p) => resizePlane(p, srcW, srcH));
        const laidPlanes = quilt(src, guides.length, {
            size: opt.synth,
            patchX: Math.round(tile.spacing * 3.2),
            patchY: Math.round(tile.spacing * 5),
            periodX: period.x.period ? period.x.period * scale : undefined,
            periodY: period.y.period ? period.y.period * (size / cut.h) : undefined,
            seed: opt.seed ?? 1,
        });
        const laidRgb = laidPlanes.slice(0, 3);
        const laidNrm = nrm ? (laidPlanes.slice(3, 6) as [Plane, Plane, Plane]) : undefined;
        if (laidNrm) renormalise(...laidNrm);
        laid = surface(laidRgb, laidNrm, opt, { spacing: tile.spacing, metresPerPx: tile.metresPerPx });
        repeatLaid = repeatScore(luminance({ w: opt.synth, h: opt.synth, ch: laidRgb }), minLag).score;
    }

    // What the written files hold, read back: 8 bit normal against 16 bit height.
    const written = decodeNormal(quantise(tile.set.normal));
    const hq = quantiseHeight(tile.set.height);
    const mpp = tile.set.metres[0] / tile.set.px[0];
    const hpx = plane(size, size);
    for (let i = 0; i < hpx.d.length; i++) hpx.d[i] = hq.d[i]! / mpp;
    const agreementAfter = slopeAgreement(slopesFromNormal(written.nx, written.ny, written.nz), slopesByDifference(hpx));

    return {
        tile: tile.set,
        laid: laid?.set,
        numbers: {
            period,
            tileSourcePx: [cut.w, cut.h],
            seam: { across: cut.seamX, down: cut.seamY },
            plateSpacingPx: tile.spacing,
            normal: {
                unitErrorBefore: unitBefore,
                unitErrorAfter: written.unitError,
                integrableBefore: tile.integrable,
                reading,
                colourSlopes: tile.colourSlopes,
                agreementBefore: tile.agreementBefore,
                agreementAfter,
                keptFromSource: tile.kept,
                crackAgreement: tile.crackAgreement,
                edgesTogether: tile.together,
            },
            reliefMetres: tile.relief,
            plateWidthMetres: tile.spacing * tile.metresPerPx,
            luminance: { before: luminanceSpread(lum), after: tile.spreadAfter },
            shadow: tile.shadow,
            colour: { albedo: (laid ?? tile).measured, source: barkColour({ w: colour.w, h: colour.h, ch: rgb }), grade: (laid ?? tile).grade },
            repeat: { source: repeatSource, tile: repeatTile, laid: repeatLaid },
        },
    };
}

const quantise = (pic: Picture): Picture => ({
    w: pic.w,
    h: pic.h,
    ch: pic.ch.map((c) => ({ w: c.w, h: c.h, d: c.d.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255) / 255) })),
});

/** The height as its 16 bit file holds it (in metres again). */
function quantiseHeight(height: Plane): Plane {
    const st = stats(height);
    const span = st.max - st.min || 1;
    return { w: height.w, h: height.h, d: height.d.map((v) => (Math.round(((v - st.min) / span) * 65535) / 65535) * span + st.min) };
}

export interface SetInfo {
    name: string;
    /** The source pictures by role (colour, normal). */
    pictures: Record<string, string>;
    provenance: Provenance;
    extra?: Record<string, unknown>;
}

/** Writes a set by role: albedo, normal, height (16 bit), ao, roughness and set.json. */
export function writeBarkSet(dir: string, set: BarkSet, info: SetInfo): void {
    mkdirSync(dir, { recursive: true });
    const st = stats(set.height);
    const span = st.max - st.min || 1;
    const h01 = { w: set.height.w, h: set.height.h, d: set.height.d.map((v) => (v - st.min) / span) };
    writePng(join(dir, 'albedo.png'), set.albedo);
    writePng(join(dir, 'normal.png'), set.normal);
    writePng(join(dir, 'height.png'), { w: h01.w, h: h01.h, ch: [h01] }, 16);
    writePng(join(dir, 'ao.png'), { w: set.ao.w, h: set.ao.h, ch: [set.ao] });
    writePng(join(dir, 'roughness.png'), { w: set.roughness.w, h: set.roughness.h, ch: [set.roughness] });
    const round = (v: number, d = 5): number => Number(v.toFixed(d));
    const json = {
        kind: 'bark',
        name: info.name,
        ...provenanceJson(info.provenance, Object.fromEntries(Object.entries(info.pictures).map(([k, v]) => [k, basename(v)]))),
        tile: {
            px: set.px,
            metres: set.metres.map((m) => round(m)),
            tiles: true,
        },
        maps: {
            albedo: { file: 'albedo.png', colourSpace: 'sRGB' },
            normal: { file: 'normal.png', convention: 'Unity tangent space: red right, green up, blue out', colourSpace: 'linear' },
            height: {
                file: 'height.png',
                bits: 16,
                colourSpace: 'linear',
                // metres = black + value * (white - black)
                blackMetres: round(st.min, 6),
                whiteMetres: round(st.max, 6),
            },
            ao: { file: 'ao.png', colourSpace: 'linear' },
            roughness: { file: 'roughness.png', colourSpace: 'linear', note: 'modelled from the height, not measured' },
        },
        ...(info.extra ?? {}),
    };
    writeFileSync(join(dir, 'set.json'), JSON.stringify(json, null, 4) + '\n');
}
