// The check report: what the intake measured on a set, each number with its limit and a verdict, for an agent or a
// person to judge from. It measures the pictures. It does not measure the species, whether a picture reads as bark or
// as a leaf, or whether the scale is right: those are in `judge`, for a look against the species sheet.
//
// The limits come from the sets taken in so far (one generated bark, drawn stand-in leaves, one failed cut from a
// cluster). Move one when a set that looks right fails it, and say so in the commit.

import { writeFileSync } from 'node:fs';
import type { BarkNumbers } from './bark';
import { apart, type AtlasColour, type BarkColour, type BarkMeasure, type CrownColours, type FoliageColour, lab, type RGB, tinted, words } from './colour';
import { correlation, luminance, type Picture, type Plane, resizePlane } from './image';
import { readingWords } from './maps';
import type { LeafNumbers } from './leaf';

export type Verdict = 'pass' | 'warn' | 'fail';

export interface Check {
    id: string;
    what: string;
    value: number | string | null;
    /** The limit in words: what passes, what warns. */
    limit: string;
    verdict: Verdict;
    /** What a warn or a fail means, and what to do about it. */
    note?: string;
}

/** Where a set came from and what it may be used for. */
export interface Provenance {
    species?: { id?: string; latin: string; common: string };
    /** Who made the source picture and with what, in words. */
    by: string;
    model?: string;
    /** ISO date the source picture was made; `dateFrom` says whether it was given or read off the file. */
    date?: string;
    dateFrom?: 'given' | 'file time';
    /** The words given to the image generator. */
    prompt?: string;
    /** The species sheet's piece the picture answers, `oak/bark-trunk`. */
    request?: string;
    license: string;
}

export interface CheckReport {
    kind: 'bark' | 'leaf' | 'leaf-atlas' | 'crown';
    name: string;
    /** The worst verdict of the checks. */
    verdict: Verdict;
    checks: Check[];
    /** What no number here decides: look, and compare with the species sheet. */
    judge: string[];
    /** The contact sheet beside this file: its cells left to right, top to bottom. */
    sheet?: { file: string; cells: string[] };
}

const round = (v: number, d = 3): number => Number(v.toFixed(d));

/** Lower is better. */
const under = (id: string, what: string, value: number, pass: number, warn: number, note: string, unit = ''): Check => ({
    id,
    what,
    value: round(value),
    limit: `pass up to ${pass}${unit}, warn up to ${warn}${unit}`,
    verdict: value <= pass ? 'pass' : value <= warn ? 'warn' : 'fail',
    ...(value <= pass ? {} : { note }),
});

/** Higher is better. */
const over = (id: string, what: string, value: number, pass: number, warn: number, note: string, unit = ''): Check => ({
    id,
    what,
    value: round(value),
    limit: `pass from ${pass}${unit}, warn from ${warn}${unit}`,
    verdict: value >= pass ? 'pass' : value >= warn ? 'warn' : 'fail',
    ...(value >= pass ? {} : { note }),
});

const yes = (id: string, what: string, ok: boolean, bad: Verdict, value: string, limit: string, note: string): Check => ({
    id,
    what,
    value,
    limit,
    verdict: ok ? 'pass' : bad,
    ...(ok ? {} : { note }),
});

export function provenanceCheck(p: Provenance): Check {
    const missing: string[] = [];
    if (!p.species) missing.push('species');
    if (!p.model) missing.push('model');
    if (!p.date || p.dateFrom === 'file time') missing.push(p.date ? 'date (taken from the file\'s time)' : 'date');
    if (!p.prompt) missing.push('prompt');
    return yes(
        'provenance',
        'species, generator model, date and prompt are written in the set',
        missing.length === 0,
        'warn',
        missing.length ? `missing: ${missing.join(', ')}` : 'all there',
        'all four for a set that ships in the library',
        'give --request <species>/<piece> (or --species), --model, --date and --prompt or --prompt-file',
    );
}

export function provenanceJson(p: Provenance, pictures: Record<string, string>): Record<string, unknown> {
    return {
        species: p.species ?? null,
        source: {
            by: p.by,
            model: p.model ?? null,
            date: p.date ?? null,
            ...(p.dateFrom === 'file time' ? { dateFrom: 'the picture file\'s time, not given' } : {}),
            request: p.request ?? null,
            prompt: p.prompt ?? null,
            pictures,
        },
        license: p.license,
    };
}

/** How close a grey map is to the colour picture in grey: the correlation of the two, sign set aside. */
export function greyCopy(map: Picture, colour: Picture): number {
    const size = 256;
    const a = resizePlane(luminance(map.ch.length >= 3 ? map : { w: map.w, h: map.h, ch: [map.ch[0]!, map.ch[0]!, map.ch[0]!] }), size, size);
    const b = resizePlane(luminance(colour), size, size);
    return Math.abs(correlation(a, b));
}

/** How far a picture given as a normal map is from grey: the mean distance of blue from red and green. A normal map is mostly blue. */
export function normalColour(pic: Picture): number {
    if (pic.ch.length < 3) return 0;
    const [r, g, b] = pic.ch as [Plane, Plane, Plane];
    let sum = 0;
    for (let i = 0; i < r.d.length; i++) sum += b.d[i]! - (r.d[i]! + g.d[i]!) / 2;
    return sum / r.d.length;
}

/**
 * How alike the red and the green of a picture given as a normal map are (correlation, 0 to 1). Red and green are
 * the surface's slope across and its slope up: two measures that share little on bark (0.26 to 0.41 in the generated
 * normals taken in so far). A generator that writes the colour picture's brightness into every channel gives a
 * picture that looks like a normal map and has one measure in both (0.78 for the young pine's, 2026-12-13). That is
 * a warning, not a fault: on the young pine's stem the set made with such a normal read as flaking bark from 1 m in
 * the lab, and the set made from the colour alone as a pebbled skin.
 */
export function normalSameSlopes(pic: Picture): number {
    if (pic.ch.length < 3) return 1;
    return Math.abs(correlation(pic.ch[0]!, pic.ch[1]!));
}

export interface BarkFacts {
    numbers: BarkNumbers;
    /** Which of the written tiles this report is for. */
    which: 'tile' | 'laid';
    tilePx: number;
    tileMetres: number;
    plateWidthMetres: number;
    albedoRange: [number, number];
    /** Given as a normal map: how blue it is (see normalColour). */
    normalColour: number | null;
    /** Given as a normal map: how alike its red and green are (see normalSameSlopes). */
    normalSameSlopes?: number | null;
    /** Grey maps that came with the source, each with its likeness to the colour picture. */
    greyMaps: { name: string; likeness: number }[];
    /**
     * The bark colour this set is held to: the species' target for its piece and the species' bark tint; `unnamed`:
     * the pieces the species states a colour for, when the run named none (no `--request`).
     */
    colour?: { target?: BarkColour; tint?: RGB; unnamed?: string[] };
    provenance: Provenance;
}

/**
 * A bark albedo against the species' bark colour (sheets.ts `barkColour`): its mean under the species' bark tint, and
 * how far its light parts lie from its dark ones. A pale bark with grey cracks fails the second with the right mean.
 */
export function barkColourChecks(m: BarkMeasure, target?: BarkColour, tint?: RGB, unnamed?: string[]): Check[] {
    if (!target) {
        return [{
            id: 'bark-colour',
            what: `the albedo's mean colour ${words(m.mean)} (contrast ${round(m.contrast, 1)}) against the species' bark colour`,
            value: 'no target',
            limit: 'the species sheet states a bark colour for this piece',
            verdict: 'warn',
            note: unnamed?.length
                ? `the sheet states a bark colour for ${unnamed.join(', ')}, and this run names no piece: give --request <species>/<piece> and the albedo is graded to it`
                : 'no bark colour is stated for this piece (sheets.ts `barkColour`): nothing holds the stem to a colour. Measure the bark the course draws the species with and state it',
        }];
    }
    const shown = tinted(m.mean, tint);
    const colour = under('bark-colour', `the bark's base colour ${words(shown)}${tint ? ` (the albedo's mean ${words(m.mean)} under the species' bark tint)` : ''} against the species' target ${words(target.albedo)} (L*a*b* distance)`, apart(shown, target.albedo), 3, 6,
        'the bark is not the colour the species sheet states: run the bark set with its piece named (`--request <species>/<piece>`) and the albedo is graded to the target');
    // a colour given without a contrast (--albedo alone) holds the mean only
    if (!(target.contrast > 0)) return [colour];
    const share = m.contrast / target.contrast;
    const verdict: Verdict = share >= 0.8 && share <= 1.25 ? 'pass' : share >= 0.5 && share <= 2 ? 'warn' : 'fail';
    return [
        colour,
        {
            id: 'bark-contrast',
            what: `the albedo's light parts over its dark ones (luminance, 95th percentile over 5th) against the target's ${target.contrast}`,
            value: round(m.contrast, 1),
            limit: `pass ${round(target.contrast * 0.8, 1)} to ${round(target.contrast * 1.25, 1)}, warn ${round(target.contrast * 0.5, 1)} to ${round(target.contrast * 2, 1)}`,
            verdict,
            ...(verdict === 'pass' ? {} : { note: share < 1
                ? 'the fissures are not dark enough in the colour: the stem draws pale and flat, because the shader shades no crack by the sun. Run the bark set with its piece named and the albedo is graded to the target'
                : 'the bark is harsher than the target: run the bark set with its piece named and the albedo is graded to it' }),
        },
    ];
}

export function barkChecks(f: BarkFacts): CheckReport {
    const n = f.numbers;
    const c: Check[] = [];
    const px = n.tileSourcePx[0];
    c.push({
        id: 'repeat-in-source',
        what: 'the pattern repeats inside the source picture',
        value: n.period.x.period || n.period.y.period ? `every ${n.period.x.period ?? 'no repeat'} px across, ${n.period.y.period ?? 'no repeat'} px down` : 'no repeat found',
        limit: 'either is fine: one period is cut out',
        verdict: 'pass',
        ...(n.period.x.period || n.period.y.period ? { note: `the picture holds its pattern more than once: the unique tile is ${n.tileSourcePx.join(' x ')} px of it` } : {}),
    });
    c.push(over('source-detail', 'source px across the unique tile, against the px it is written at', px / f.tilePx, 1, 0.5, 'the unique tile is smaller than the set: it was enlarged and will look soft; ask for a larger picture or write a smaller set (--size)', ' x'));
    c.push(under('seam-across', 'difference across the cut seam, left to right', n.seam.across.cut, 0.2, 0.35, 'the seam may show: look at the tile repeated; a picture that does not tile at all cannot be repaired by a seam'));
    c.push(under('seam-down', 'difference across the cut seam, top to bottom', n.seam.down.cut, 0.25, 0.4, 'the seam may show: look at the tile repeated'));
    if (f.normalColour !== null) {
        c.push(over('normal-is-a-normal-map', 'the normal picture is mostly blue, as a normal map is', f.normalColour, 0.25, 0.1, 'the picture given as a normal map is grey or a colour picture: leave --normal out (the height then comes from the colour\'s cracks) or have it made again'));
    }
    if (f.normalSameSlopes !== undefined && f.normalSameSlopes !== null) {
        c.push(under('normal-two-slopes', 'how alike the normal picture\'s red and green are (two slopes of one surface share little)', f.normalSameSlopes, 0.5, 1,
            'red and green hold much the same picture: the colour\'s brightness written into both, not the slope across and the slope up. The relief made from it is the generator\'s guess. It can still read better than a height from the colour alone: run the set both ways (with and without --normal), install each to a folder of its own and judge the stem lit from 1 m in the lab'));
    }
    if (n.normal.unitErrorBefore !== null) {
        c.push({
            id: 'normal-unit-source',
            what: 'the source normal\'s vectors, mean distance from unit length',
            value: round(n.normal.unitErrorBefore),
            limit: 'any: the normal is rebuilt from the height',
            verdict: 'pass',
            ...(n.normal.unitErrorBefore > 0.03 ? { note: 'not unit length, as generated normal maps are: nothing to do, the written normal is rebuilt' } : {}),
        });
    }
    if (n.normal.integrableBefore !== null) {
        c.push(over('normal-is-a-surface', 'share of the source normal\'s slopes that a surface can have', n.normal.integrableBefore, 0.6, 0.35, 'much of the normal picture is not the slope of any surface: the height leans on the colour\'s cracks instead; under 0.35 leave --normal out or have it made again'));
    }
    const reading = n.normal.reading;
    if (reading) {
        const words = readingWords(reading);
        const turnedWords = [reading.flipRed ? 'red' : '', reading.flipGreen ? 'green' : ''].filter(Boolean).join(' and ');
        const shares = `a surface can have ${round(reading.integrable.asIs, 2)} of the slopes as the picture stands, ${round(reading.integrable.oneTurned, 2)} with one channel turned`;
        const differs = reading.found && reading.found.by !== 'none' && (reading.found.flipRed !== reading.flipRed || reading.found.flipGreen !== reading.flipGreen);
        let verdict: Verdict = 'pass';
        let note: string | undefined = turnedWords ? `the source normal stores ${words}: ${turnedWords} turned on the way in (the written normal is Unity's: red right, green up)` : undefined;
        if (reading.by === 'none') {
            verdict = 'warn';
            note = 'nothing in the picture says how the normal map stores its directions (its slopes fit a surface as well either way, and the colour has no cracks to go by): taken as red right, green up. Look at the stem under both suns; --flip-red, --flip-green when the relief is lit from the wrong side';
        } else if (reading.by === 'told' && differs) {
            verdict = 'warn';
            note = `told to read it as ${words}; the picture itself says ${readingWords(reading.found!)}: run again without --flip-red, --flip-green and --no-flip, and compare the stems`;
        } else if (reading.by !== 'told' && !reading.upDecided) {
            verdict = 'warn';
            note = `${note ? `${note}. ` : ''}The slopes say which channel is turned, but the colour's cracks are too faint to say whether the relief is the right way out: look at the height cell (cracks dark, flakes light); if it is inside out, turn both: ${reading.flipRed ? '' : '--flip-red '}${reading.flipGreen ? '' : '--flip-green'}${reading.flipRed && reading.flipGreen ? '--no-flip' : ''}`;
        }
        c.push({
            id: 'normal-reading',
            what: 'how the source normal stores its directions',
            value: `${words}, ${reading.by === 'told' ? 'as told' : reading.by === 'slopes' ? 'found from its slopes' : reading.by === 'cracks' ? 'found from the colour\'s cracks' : 'not found'} (${shares})`,
            limit: 'any: it is turned to red right, green up; warns when the picture does not say',
            verdict,
            ...(note ? { note } : {}),
        });
    }
    if (n.normal.keptFromSource) {
        c.push(over('normal-kept', 'the written normal against the source normal (the weaker direction)', Math.min(n.normal.keptFromSource.x, n.normal.keptFromSource.y), 0.7, 0.5, 'the written relief is not the source normal\'s: compare the two normal cells on the sheet'));
        if (n.normal.edgesTogether !== null) c.push(over('normal-fits-colour', 'the source normal is steep where the colour has its edges', n.normal.edgesTogether, 0.3, 0.12, 'the normal map and the colour picture do not show the same bark: look at both source cells; made apart, they must be made again together'));
    }
    c.push(under('normal-unit', 'the written normal, mean distance from unit length', n.normal.unitErrorAfter, 0.01, 0.03, 'the written normal is not unit length: a fault in the intake'));
    c.push(over('normal-fits-height', 'the written normal against the written height (the weaker direction)', Math.min(n.normal.agreementAfter.x, n.normal.agreementAfter.y), 0.95, 0.85, 'normal and height disagree: a fault in the intake, or a relief too deep for 8 bits'));
    const ratio = n.reliefMetres / f.plateWidthMetres;
    c.push({
        id: 'relief',
        what: 'depth of the relief against the width of a plate',
        value: round(ratio),
        limit: 'pass 0.05 to 0.45',
        verdict: ratio >= 0.05 && ratio <= 0.45 ? 'pass' : 'warn',
        ...(ratio >= 0.05 && ratio <= 0.45 ? {} : { note: `${(n.reliefMetres * 1000).toFixed(1)} mm deep on ${(f.plateWidthMetres * 1000).toFixed(0)} mm plates: set --relief in mm, or the scale is wrong` }),
    });
    const plates = f.tilePx / n.plateSpacingPx;
    c.push(over('plates-across', 'plates (or the bark\'s main marks) across the unique tile', plates, 6, 3, 'few plates in a tile: every one of them is seen again each tile; ask for a picture that shows a wider area', ''));
    const source = n.luminance.before.mean;
    c.push(yes(
        'albedo-level', 'mean of the source colour, linear, against the range the albedo is kept in', source >= f.albedoRange[0] * 0.9 && source <= f.albedoRange[1] * 1.1, 'warn',
        `${round(source)} (written ${round(n.luminance.after.mean)})`, `${f.albedoRange[0]} to ${f.albedoRange[1]}`,
        'the source was outside the range and the albedo was moved into it: right for a picture made too dark or too light, wrong for a bark that is white or black: then set --albedo-range (the species sheet gives one)',
    ));
    const shadow = under('shadow-in-colour', 'how much darker the source colour is in its cracks than their occlusion explains (power; 1 = no more than occlusion)', n.shadow.occlusionPower, 1.6, 3.2, 'the source colour carries crack shadow (or its cracks are a darker material): occlusion to the power 1 is taken out, the rest stays as colour; look at the cylinder in the sheet: cracks must not be black');
    // left in on purpose: the cracks' darkness is part of the colour the set is graded to
    c.push(n.shadow.removedPower === 0 ? { ...shadow, limit: 'any: none of it is taken out', verdict: 'pass', note: 'left in the colour: the albedo is graded to the bark\'s stated contrast, and the cracks\' darkness is part of it (the shader shades no crack by the sun; the occlusion map dims the sky\'s light only)' } : shadow);
    const tilt = Math.hypot(n.shadow.bakedLight.x, n.shadow.bakedLight.y);
    const light = under('light-in-colour', 'light from one side baked into the source colour (brightness against the normal\'s lean)', tilt, 0.4, 1.2, 'the source picture was lit from a side: that tilt is taken out; over 1.2 the picture has cast shadows and should be made again under even light');
    // a normal made of the colour's brightness cannot measure this: the fit is the brightness against itself
    c.push(n.shadow.lightOut === 0 ? { ...light, limit: 'not measured: the normal picture is the colour\'s brightness', verdict: 'pass', note: 'not taken out and not a measure here: the normal picture holds the colour\'s brightness in red and green (normal-two-slopes), so this is the brightness against itself. Look at the source for light from one side' } : light);
    // a set held to a bark colour has its darkest parts by that colour's contrast; another must not keep black cracks
    if (!f.colour?.target) c.push(over('albedo-darkest', 'the albedo\'s 5th percentile, linear', n.luminance.after.p5, 0.02, 0.01, 'the cracks are still near black in the albedo: shadow that could not be told from colour'));
    if (f.which === 'laid' || n.repeat.laid === null) c.push(...barkColourChecks(n.colour.albedo, f.colour?.target, f.colour?.tint, f.colour?.unnamed));
    const repeat = f.which === 'laid' && n.repeat.laid !== null ? n.repeat.laid : n.repeat.tile;
    c.push(under('repeat', `likeness of the ${f.which === 'laid' ? 'laid' : 'unique'} tile to itself moved by more than two plates`, repeat, 0.25, 0.4, 'a feature comes back inside the tile: look at the tile repeated; another --seed lays it differently'));
    if (f.which === 'tile' && n.repeat.laid === null) {
        c.push({ id: 'laid', what: 'a larger tile laid by example', value: 'none', limit: 'wanted for a trunk', verdict: 'warn', note: `the unique tile repeats every ${f.tileMetres.toFixed(2)} m: add --synth 2048` });
    }
    for (const g of f.greyMaps) {
        c.push({
            id: `grey-map-${g.name}`,
            what: `the ${g.name} map that came with the source, likeness to the colour picture in grey`,
            value: round(g.likeness, 2),
            limit: 'under 0.85 to be a map of its own',
            verdict: g.likeness < 0.85 ? 'pass' : 'warn',
            ...(g.likeness < 0.85 ? {} : { note: 'this map is the colour picture in grey, not a measurement: do not use it; the set\'s own map is computed from the height' }),
        });
    }
    c.push(provenanceCheck(f.provenance));
    return finish('bark', f.provenance, c, [
        'the species: hold the albedo against the species sheet\'s bark features (`request <species>`)',
        'the scale: on the cylinder, are the plates the size they are on this tree at this thickness?',
        `the plate count: ${plates.toFixed(1)} across the unique tile was counted from the cracks; count them on the albedo (--plates-across when it is wrong)`,
        'does it read as bark under both suns, or as a photograph wrapped on a pipe?',
    ]);
}

export function leafChecks(n: LeafNumbers, provenance: Provenance): CheckReport {
    const c: Check[] = [];
    const blade = n.unit === 'leaf' || n.unit === 'leaflet';
    c.push(yes('one-shape', 'one shape in the picture', n.otherParts === 0, 'fail', `${n.otherParts} other shape${n.otherParts === 1 ? '' : 's'} at least a tenth of the kept one`, 'none',
        'several leaves, or a cluster: the request was for one. Have it made again; to take one out of this picture anyway, --crop and --seed'));
    c.push(yes('whole', 'the shape is clear of the picture\'s edge', n.touchesBorder === 0, 'fail', `${n.touchesBorder} px on the edge`, 'none',
        'the shape is cut by the picture\'s edge, or the background was taken for the leaf: have it made again with room around it'));
    c.push(under('specks', 'loose specks removed', n.specks, 12, 60, 'the background is not plain: look at the alpha; many specks mean a textured or shadowed background', ''));
    if (n.lightRange !== null) c.push(under('light-even', 'brightness of the background, lightest against darkest', n.lightRange, 0.3, 0.7, 'the light falls off across the picture: it is divided out; over 0.7 have it made again under even light'));
    if (blade) c.push(under('tilt', 'brightness across the shape, lightest side against darkest', n.tilt, 0.4, 0.9, 'one side of the shape is much lighter: lit from a side, a shadow on it, or two leaves of different colour; over 0.9 it is not one flat evenly lit leaf'));
    else c.push(yes('foot', 'the foot is found as the end where the parts join', n.stalkFound, 'warn', n.stalkFound ? 'found' : 'not found', 'found', 'both ends of the shape are as wide: the lower end of the picture is taken as the foot (--petiole says which end); look at the albedo cell: the foot must be at the bottom'));
    if (blade) {
        c.push(yes('stalk', 'the stalk is found as the thin end', n.stalkFound, 'warn', n.stalkFound ? 'found' : 'not found', 'found',
            'no thin end: the stalk is hidden, cut off or missing; the lower end of the picture is taken (--petiole says which end)'));
        c.push(over('midrib', 'share of the length where the midrib is seen', n.midribSeen, 0.6, 0.3, 'the midrib is hardly seen: a blurred or painted leaf, a back side, or not one leaf; the centre line of the shape is used'));
    }
    c.push(over('source-detail', 'source px along the shape, against the px it is written at', n.sourceLengthPx / n.setLengthPx, 1, 0.5, 'the leaf is smaller in the source than in the set: enlarged, soft; ask for the leaf to fill the picture, or write a smaller set (--size)', ' x'));
    c.push(under('rim-source', 'the source\'s rim against the colour just inside it (1 = the same; over 1 = a pale halo)', n.sourceRim, 1.15, 1.4, 'a pale halo of background round the shape: colour is drawn out from further inside with --rim 4 (source px)'));
    c.push({
        id: 'colour-under-edge',
        what: 'colour just outside the alpha edge against just inside (1 = no fringe)',
        value: round(n.edgeLum),
        limit: 'pass 0.9 to 1.1, warn 0.8 to 1.25',
        verdict: n.edgeLum >= 0.9 && n.edgeLum <= 1.1 ? 'pass' : n.edgeLum >= 0.8 && n.edgeLum <= 1.25 ? 'warn' : 'fail',
        ...(n.edgeLum >= 0.9 && n.edgeLum <= 1.1 ? {} : { note: 'pale or dark colour under the transparent edge will show as a fringe at a distance: raise --rim' }),
    });
    c.push(provenanceCheck(provenance));
    return finish('leaf', provenance, c, [
        'the species: hold the albedo against the species sheet\'s foliage features (`request <species>`)',
        'is it one flat piece seen straight on, the side that was asked for?',
        'the length in metres given with --length',
        blade ? 'the veins in the normal: do they follow the veins in the colour?' : 'the open gaps between the needles or shoots in the alpha: are they kept?',
    ]);
}

/**
 * An atlas' colour against the species' target. Without a target the one check warns: nothing then knows what colour
 * the crown should be. `measured` is `atlasColour(albedo, target.albedo)`.
 */
export function colourChecks(measured: AtlasColour, target?: FoliageColour): Check[] {
    if (!target) {
        return [{
            id: 'foliage-colour',
            what: `the atlas' mean colour ${words(measured.mean)} against the species' target`,
            value: 'no target',
            limit: 'the species sheet states a colour target',
            verdict: 'warn',
            note: 'no colour is stated for this species (sheets.ts `colour`): nothing holds the crown to a colour. Measure the wanted crown in a picture and the albedo it is drawn with, and state both',
        }];
    }
    return [
        under('foliage-colour', `the atlas' mean colour ${words(measured.mean)} against the species' target ${words(target.albedo)} (L*a*b* distance)`, apart(measured.mean, target.albedo), 3, 6,
            'the foliage is not the colour the species sheet states: a tuft atlas is graded to it when the species is given (`--request` or `--species`); a leaf atlas takes its colour from the leaf pictures, which then are the wrong colour'),
        under('foliage-bluer', 'share of the coloured pixels more than 40 degrees to the blue side of the target\'s hue', measured.bluer ?? 0, 0.03, 0.1,
            'pale blue tips or teal needles: parts of the foliage are another colour than the target, whatever the mean says'),
    ];
}

export function atlasChecks(sprites: { id: string; leaves: number; cover: number; dry?: boolean }[], provenance: Provenance, colour?: { measured: AtlasColour; target?: FoliageColour }): CheckReport {
    const c: Check[] = [];
    for (const s of sprites) {
        c.push(over(`cover-${s.id}`, `${s.id}: share of its rectangle the leaves cover`, s.cover, s.dry ? 0.05 : 0.15, s.dry ? 0.03 : 0.08, 'a card that is mostly empty costs overdraw for little leaf: the rules give a thin spray (spacing, shoots)'));
    }
    if (colour) c.push(...colourChecks(colour.measured, colour.target));
    c.push(provenanceCheck(provenance));
    return finish('leaf-atlas', provenance, c, [
        'does each spray look like this species\' twig: leaves in pairs or singly, crowded at the tip or evenly spaced, hanging or held flat?',
        'back-lit: are overlaps and veins darker than the single blade?',
    ]);
}

/**
 * The crown as the tree lab renders it with the installed atlas, against the species' target (crown.ts). `black` is
 * the same view with the atlas painted black: what the lab's leaf material adds whatever the atlas' colour.
 */
export function crownChecks(name: string, target: FoliageColour, crown: CrownColours, bough: CrownColours, black: CrownColours, tint?: { lab?: RGB; species?: RGB }): CheckReport {
    const sheen = 'the lab\'s leaf material adds this whatever the atlas\' colour: the sky mirrored in every card. It is not the atlas, not its roughness map, and not the species\' leafSheen (at 0 the black atlas rendered 45 where it renders 47 at 1, 2026-12-13): what is left is in the Tree Tool leaf shader (scripts/engine-unity.ts), most likely its reflection at a glancing angle';
    const floor = lab(black.shaded)[0] - lab(target.crown.shaded)[0];
    // most of the shade's light is there with a black atlas too: the shade is the lab's, not the atlas'
    const veiled = lab(black.shaded)[0] > 0.6 * lab(crown.shaded)[0];
    const c: Check[] = [
        under('crown-lit', `the crown's lit part ${words(crown.lit)} against the target ${words(target.crown.lit)} (L*a*b* distance)`, apart(crown.lit, target.crown.lit), 8, 12,
            'the lit crown is not the target\'s colour: see foliage-colour in the atlas\' own check first; if that passes, the lab\'s light or leaf material moved'),
        under('crown-shaded', `the crown's shaded part ${words(crown.shaded)} against the target ${words(target.crown.shaded)} (L*a*b* distance)`, apart(crown.shaded, target.crown.shaded), 8, 12,
            veiled
                ? `the shade is lighter and greyer than the target, and an atlas painted black already renders ${words(black.shaded)} there: no atlas brings it down. ${sheen}`
                : 'the shaded crown is not the target\'s colour: see foliage-colour in the atlas\' own check first'),
        under('crown-bluer', 'share of the crown\'s coloured pixels more than 40 degrees to the blue side of the target\'s hue', crown.bluer, 0.05, 0.15, 'the crown reads blue-green or teal against the target'),
        under('bough-bluer', 'the same on a bough from 4 m', bough.bluer, 0.05, 0.15, 'pale blue tips or teal needles close up'),
        under('lab-adds', `an atlas painted black renders ${words(black.all)} (lit ${words(black.lit)}, shaded ${words(black.shaded)}): L* over the target's shade`, floor, 4, 1000, sheen),
    ];
    if (tint) {
        // the lab's leaf material must multiply the atlas by the species' tint and nothing else: a default tint in a
        // player moves every crown, and a target measured through it is wrong by that much
        const want = tint.species ?? [1, 1, 1];
        const off = tint.lab ? Math.max(...tint.lab.map((v, i) => Math.abs(v - want[i]!))) : -1;
        c.unshift(tint.lab
            ? under('lab-tint', `the lab's leaf material tints the atlas by ${tint.lab.join(', ')}; the species states ${tint.species ? tint.species.join(', ') : 'none (white)'}: largest difference`, off, 0.01, 0.01,
                'this player draws the leaves through a tint the species does not state (a player built before the leaf\'s fallback tint 0.86, 0.86, 0.84 went, 2026-12-13, or a new default): every colour above is moved by it. Build the player again (scripts/lab-app/build.ts --player) and run this again')
            : { id: 'lab-tint', what: 'the tint of the lab\'s leaf material', value: 'not reported', limit: 'the lab\'s /print names _Tint of the leaves', verdict: 'warn', note: 'the player did not say what tint its leaf material has: a default tint would move every colour above' });
    }
    const verdict: Verdict = c.some((x) => x.verdict === 'fail') ? 'fail' : c.some((x) => x.verdict === 'warn') ? 'warn' : 'pass';
    return {
        kind: 'crown', name, verdict, checks: c,
        judge: [
            'beside the reference picture: would you call them the same tree by colour, in the lit part and in the shade?',
            'the bough from 4 m: no pale blue tips, no teal; the light tip and the dark foot the same green',
        ],
    };
}

function finish(kind: CheckReport['kind'], p: Provenance, checks: Check[], judge: string[]): CheckReport {
    const verdict: Verdict = checks.some((x) => x.verdict === 'fail') ? 'fail' : checks.some((x) => x.verdict === 'warn') ? 'warn' : 'pass';
    return { kind, name: p.species ? `${p.species.common} (${p.species.latin})` : 'species not given', verdict, checks, judge };
}

/** The report as lines of text: every warn and fail with what to do, then the count and what is left to judge by eye. */
export function checkLines(r: CheckReport, all = false): string[] {
    const out: string[] = [];
    for (const k of r.checks) {
        if (k.verdict === 'pass' && !all && !k.note) continue;
        out.push(`${k.verdict.toUpperCase().padEnd(4)} ${k.what}: ${k.value} (${k.limit})${k.note ? `\n     ${k.note}` : ''}`);
    }
    const count = (v: Verdict): number => r.checks.filter((k) => k.verdict === v).length;
    out.push(`checks: ${count('pass')} pass, ${count('warn')} warn, ${count('fail')} fail`);
    out.push('to judge by eye (nothing measures these):');
    for (const j of r.judge) out.push(`  - ${j}`);
    return out;
}

export function writeCheck(path: string, r: CheckReport): void {
    writeFileSync(path, JSON.stringify(r, null, 2) + '\n');
}
