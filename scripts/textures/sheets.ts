// The species sheets of the texture library: for each tree what to ask the image generator for, at what scale, and the
// features to check the answer against before it is converted. `request.ts` turns a sheet into the requests;
// REQUESTS.md explains the template. A new species is a new entry here and nothing else.
//
// The features are for a look by a person or an agent. Nothing in the intake measures a species, with one exception:
// `colour`, the foliage's colour in numbers, which the atlas is graded to and checked against (colour.ts).

import type { BarkColour, FoliageColour } from './colour';

/** What one foliage picture shows. See UNITS for what the intake does with each. */
export type Unit = 'leaf' | 'leaflet' | 'needle-shoot' | 'needle-bundle' | 'scale-spray' | 'frond-leaflet';

export interface UnitKind {
    /** What the picture shows, in the request's words. */
    shows: string;
    /** How the unit lies in the picture. */
    pose: string;
    /** What the intake builds from it. */
    becomes: string;
    /** What is built today, and what is not. */
    today: string;
}

export const UNITS: Record<Unit, UnitKind> = {
    leaf: {
        shows: 'one single leaf with its whole stalk',
        pose: 'The leaf fills most of the picture, its stalk pointing down.',
        becomes: 'a leaf set (albedo, normal, thickness, back side); sprays are built from leaf sets by the species\' rules',
        today: 'built: `leaf`, then `spray`',
    },
    leaflet: {
        shows: 'one single leaflet of the compound leaf',
        pose: 'The leaflet fills most of the picture, its foot (where it sat on the leaf\'s middle stalk) pointing down.',
        becomes: 'a leaf set; the compound leaf is built from leaflets on its middle stalk by rule, and that leaf is the spray\'s shoot',
        today: 'built: `leaf --unit leaflet`, then `spray --rules ash` (one compound leaf per shoot)',
    },
    'needle-shoot': {
        shows: 'one single shoot with its needles, cut off',
        pose: 'The twig runs up the middle of the picture with its cut end at the bottom; every needle is whole and inside the picture.',
        becomes: 'a shoot set (the gaps between the needles stay open, the normal rounds each needle); sprays are shoots set on a twig',
        today: 'intake built: `leaf --unit needle-shoot`. Not built: the spray rules that set shoots on a twig',
    },
    'needle-bundle': {
        shows: 'one single needle bundle: the needles that grow together from one sheath',
        pose: 'The needles lie spread a little apart, the sheath end pointing down; they fill most of the picture\'s height.',
        becomes: 'a bundle set; a tuft is bundles set all round a twig by rule',
        today: 'built for Scots pine: `leaf --unit needle-bundle`, then `spray --rules pine` (tuft.ts: branchlets of bundles all round the shoots). Not built: the tuft rules of the other pines',
    },
    'scale-spray': {
        shows: 'one single spray tip of scale-leaved shoots, cut off',
        pose: 'The spray lies spread out with its cut end at the bottom; every shoot tip is inside the picture.',
        becomes: 'a spray-tip set (gaps stay open, the normal rounds each cord); sprays are tips set on a twig',
        today: 'intake built: `leaf --unit scale-spray`. Not built: the spray rules that set tips on a twig',
    },
    'frond-leaflet': {
        shows: 'one single leaflet of the frond',
        pose: 'The leaflet lies along the picture, its foot at the bottom.',
        becomes: 'a leaf set; the frond is geometry the tree generator builds (a stalk some metres long with leaflets in a V)',
        today: 'later: the intake takes the leaflet as a `leaf`; the frond itself is not a card and is not built',
    },
};

export interface FoliagePiece {
    id: string;
    unit: Unit;
    /** What it is, as the request names it. */
    subject: string;
    /** The features the picture must show, as "shape; colour and surface": the under side's request keeps the shape. */
    look: string;
    /** The under side, when one is asked for; `backDiffers` when it cannot be derived from the upper side. */
    back?: string;
    backDiffers?: boolean;
    /** Metres from the foot of the stalk (or the cut end) to the tip: the intake's `--length`. */
    lengthM: number;
    /** How many pictures of the upper side, and of the under side. */
    count: number;
    backs: number;
}

export interface BarkPiece {
    id: string;
    /** Where on the tree this bark sits. */
    where: string;
    look: string;
    /** Metres the picture is asked to show across: the intake's `--picture-width`. */
    pictureWidthM: number;
    /** Radius of the stem the proof cylinder is drawn at. */
    radiusM: number;
    /** The range the albedo's mean (linear) is kept in, for a bark lighter or darker than most: the intake's `--albedo-range`. */
    albedoRange?: [number, number];
    /**
     * Depth of the relief in metres (2nd to 98th percentile): the intake's `--relief`. For a bark whose normal picture
     * does not measure it: a generated normal's strength is its generator's, not the bark's.
     */
    reliefM?: number;
}

export interface Sheet {
    id: string;
    latin: string;
    common: string;
    swedish?: string;
    region: 'north' | 'pebble beach' | 'california' | 'iberia';
    foliage: FoliagePiece[];
    /** How the leaves sit on the twig, in words, and the nearest spray rules there are today. */
    arrangement: string;
    rules: string;
    /** A whole picture to judge species and proportions against; it is not converted. */
    reference?: string;
    bark: BarkPiece[];
    /** Three to five features each: a picture that misses them is the wrong species and goes back. */
    checks: { foliage: string[]; bark: string[] };
    /**
     * The foliage's colour, measured, not chosen: the atlas' mean and the crown's lit and shaded colour in a picture
     * (colour.ts FoliageColour). A tuft atlas is graded to `albedo`; the atlas check and `install` fail an atlas that
     * is off it, and `crown` fails a lab render that is off `crown`. A species without one is checked for nothing.
     */
    colour?: FoliageColour;
    /**
     * The bark's colour, measured, not chosen (colour.ts BarkColour): one for the species, held by the bark pieces
     * named in `pieces`. The `bark` command grades such a piece's albedo to it, and its check and `install` fail a
     * set that is off it. A piece outside `pieces` is another bark (pine's orange upper bark) and is held to nothing.
     */
    barkColour?: BarkColour & { pieces: string[] };
    notes?: string;
}

const twig = (look: string, widthM = 0.05, radiusM = 0.006): BarkPiece => ({ id: 'twig', where: 'twigs', look, pictureWidthM: widthM, radiusM });

export const SHEETS: Sheet[] = [
    {
        id: 'oak', latin: 'Quercus robur', common: 'Pedunculate oak', swedish: 'ek', region: 'north',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'pedunculate oak (Quercus robur) leaf',
            look: 'blade widest above the middle, 4 to 6 rounded lobes on each side with rounded notches reaching about half way to the midrib, two small ear-shaped lobes at the base, a very short stalk; dark green, matt',
            back: 'paler blue-green, matt, the veins raised', lengthM: 0.11, count: 5, backs: 2,
        }],
        arrangement: 'single leaves in a spiral, crowded at the shoot\'s tip', rules: 'oak',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'grey-brown, deep vertical fissures between hard ridges, the ridges broken by short cross cracks into long rectangular blocks', pictureWidthM: 0.6, radiusM: 0.35 },
            { id: 'young', where: 'young stems and boughs 10 to 25 cm thick', look: 'grey, mostly smooth with a dull silver sheen, shallow narrow vertical cracks just starting to open', pictureWidthM: 0.3, radiusM: 0.08 },
            twig('smooth grey-brown skin with small pale lenticels (short pale dashes) and a few leaf scars, no cracks'),
        ],
        checks: {
            foliage: [
                'lobes are rounded, with no points or bristle tips (points: a red oak or a maple)',
                'the stalk is under 1 cm (a long stalk: sessile oak)',
                'two small ears where the blade meets the stalk',
                'the blade is widest above its middle',
                'one midrib, one side vein into each lobe',
            ],
            bark: [
                'the fissures run up and down',
                'the ridges are broken into blocks, not long unbroken strips',
                'nothing flakes off in plates, nothing is smooth',
            ],
        },
    },
    {
        id: 'birch', latin: 'Betula pendula', common: 'Silver birch', swedish: 'vårtbjörk', region: 'north',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'silver birch (Betula pendula) leaf',
            look: 'small triangular to diamond-shaped blade with a nearly straight base and a long drawn-out tip, the margin doubly toothed (large teeth with small teeth on them), thin, a slender stalk about a third as long as the blade; fresh light green',
            back: 'paler green, matt', lengthM: 0.07, count: 5, backs: 2,
        }],
        arrangement: 'single leaves, alternate, hanging on long stalks from thin drooping twigs', rules: 'beech (nearest; a birch needs more hang and a spiral: own rules to write)',
        bark: [
            { id: 'white', where: 'the trunk from about 2 m up, and the boughs', look: 'white, smooth, a thin papery skin peeling in fine horizontal curls, scattered dark horizontal lenticel dashes, a few black triangular marks where branches sat', pictureWidthM: 0.5, radiusM: 0.15, albedoRange: [0.35, 0.75] },
            { id: 'base', where: 'the lowest 1 to 2 m of an old tree', look: 'black, hard, deeply cracked into rough rugged diamond-shaped blocks, a little white bark left between them', pictureWidthM: 0.6, radiusM: 0.25, albedoRange: [0.02, 0.15] },
            twig('thin, dark red-brown, slightly glossy skin with small pale resin warts', 0.03, 0.003),
        ],
        checks: {
            foliage: [
                'the outline is a triangle or a diamond with a straight or wedge-shaped base (heart-shaped: lime; round: aspen)',
                'teeth of two sizes',
                'the tip is drawn out long',
                'the stalk is slender, about a third of the blade',
                '5 to 7 pairs of straight side veins, each ending in a large tooth',
            ],
            bark: [
                'the white skin\'s marks and peeling run across the trunk, not up and down',
                'the base is black and rugged, not white',
                'dark diamonds all over a smooth pale trunk: that is an aspen or a poplar',
            ],
        },
        notes: 'Three bark pictures. Where the white bark gives way to the black base is the tree generator\'s to place and blend by height, not a picture\'s.',
    },
    {
        id: 'ash', latin: 'Fraxinus excelsior', common: 'European ash', swedish: 'ask', region: 'north',
        foliage: [{
            id: 'leaflet', unit: 'leaflet', subject: 'leaflet of a European ash (Fraxinus excelsior) leaf',
            look: 'lance-shaped, a long pointed tip, a finely and evenly toothed margin, a wedge-shaped foot with no stalk of its own; dull dark green',
            back: 'paler, matt, the midrib raised', lengthM: 0.08, count: 5, backs: 2,
        }],
        arrangement: 'compound leaves 20 to 35 cm long in opposite pairs on stout twigs; each leaf has 4 to 6 pairs of leaflets and one at its end', rules: 'ash',
        reference: 'One whole compound leaf of a European ash (Fraxinus excelsior): a grooved middle stalk with 4 to 6 opposite pairs of leaflets and one leaflet at its end',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'pale grey, a regular net of interlacing ridges with narrow diamond-shaped furrows between them', pictureWidthM: 0.6, radiusM: 0.3 },
            { id: 'young', where: 'young stems and boughs', look: 'smooth pale grey-green skin with faint lenticels, no cracks', pictureWidthM: 0.3, radiusM: 0.08 },
            twig('smooth grey-green skin with pale lenticels', 0.08, 0.007),
        ],
        checks: {
            foliage: [
                'the leaflet has no stalk of its own',
                'fine, even teeth; a long tip',
                'on the whole leaf: an odd number of leaflets, 9 to 13, in opposite pairs',
                'leaflets 5 to 11 cm (3 to 6 cm with coarse teeth: rowan)',
            ],
            bark: [
                'ridges weave into a net of narrow diamonds',
                'pale grey, not brown',
                'young bark is smooth and grey-green',
            ],
        },
    },
    {
        id: 'aspen', latin: 'Populus tremula', common: 'Aspen', swedish: 'asp', region: 'north',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'aspen (Populus tremula) leaf',
            look: 'a nearly round blade about as wide as long, the margin with a few coarse blunt wavy teeth, a short blunt tip, a long thin stalk as long as the blade; grey-green, matt, hairless',
            back: 'paler grey-green, matt', lengthM: 0.1, count: 5, backs: 2,
        }],
        arrangement: 'single leaves, alternate, hanging and turning on long flattened stalks', rules: 'beech (nearest; long stalks and more hang: own rules to write)',
        bark: [
            { id: 'smooth', where: 'the trunk above the base, and the boughs', look: 'smooth pale greenish-grey skin with dark diamond-shaped lenticels in horizontal rows', pictureWidthM: 0.5, radiusM: 0.15, albedoRange: [0.15, 0.5] },
            { id: 'base', where: 'the lowest metres of an old tree', look: 'dark grey, rough, furrowed into coarse ridges', pictureWidthM: 0.6, radiusM: 0.25 },
            twig('smooth, glossy brown skin', 0.03, 0.003),
        ],
        checks: {
            foliage: [
                'the blade is round (triangular: black poplar; heart-shaped: lime)',
                'the teeth are few, coarse, blunt and wavy',
                'the stalk is as long as the blade',
                'three main veins from the base',
            ],
            bark: [
                'smooth and greenish-grey, with dark diamonds',
                'no white papery skin (that is a birch)',
                'the base is dark and furrowed',
            ],
        },
    },
    {
        id: 'lime', latin: 'Tilia cordata', common: 'Small-leaved lime', swedish: 'skogslind', region: 'north',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'small-leaved lime (Tilia cordata) leaf',
            look: 'heart-shaped blade, slightly lopsided at its base, the margin finely and sharply toothed, a short abrupt point, a long thin stalk; dark green and smooth',
            back: 'bluish grey-green, with small tufts of rust-brown hair where the side veins meet the midrib', backDiffers: true, lengthM: 0.09, count: 5, backs: 2,
        }],
        arrangement: 'single leaves in two rows, the spray flat', rules: 'beech',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'grey-brown, long narrow shallow vertical ridges with flat tops, fine and regular', pictureWidthM: 0.6, radiusM: 0.3 },
            { id: 'young', where: 'young stems and boughs', look: 'smooth grey skin, no cracks', pictureWidthM: 0.3, radiusM: 0.08 },
            twig('smooth olive-brown to reddish skin, slightly glossy', 0.04, 0.004),
        ],
        checks: {
            foliage: [
                'a heart with an uneven base',
                'fine, sharp, even teeth',
                'a short abrupt tip',
                'on the back: rust-brown tufts in the vein forks (white tufts: another lime)',
                'the blade is 4 to 7 cm',
            ],
            bark: [
                'narrow flat-topped ridges, shallow',
                'regular, not blocky',
                'young bark is smooth and grey',
            ],
        },
    },
    {
        id: 'maple', latin: 'Acer platanoides', common: 'Norway maple', swedish: 'skogslönn', region: 'north',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'Norway maple (Acer platanoides) leaf',
            look: 'a palmate blade with 5 lobes, each lobe with a few large teeth drawn out into long fine points, rounded notches between the lobes, the margin smooth between the teeth, five main veins fanning from the base, a long stalk; bright green, slightly glossy',
            back: 'paler, slightly glossy, the veins raised', lengthM: 0.22, count: 5, backs: 2,
        }],
        arrangement: 'opposite pairs on long stalks, each pair turned from the last', rules: 'maple',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'grey-brown, shallow narrow vertical ridges woven into a fine regular net, nothing flaking', pictureWidthM: 0.5, radiusM: 0.3 },
            { id: 'young', where: 'young stems and boughs', look: 'smooth grey-brown skin with fine pale vertical lines', pictureWidthM: 0.3, radiusM: 0.08 },
            twig('smooth olive-brown to red-brown skin', 0.05, 0.005),
        ],
        checks: {
            foliage: [
                'five lobes',
                'few teeth, each ending in a hair-fine point',
                'the margin between the teeth is smooth (saw-toothed all along: sycamore maple)',
                'five main veins from one point',
                'the stalk is about as long as the blade',
            ],
            bark: [
                'a fine net of shallow ridges',
                'no plates flaking off (that is a sycamore maple)',
                'young bark is smooth',
            ],
        },
    },
    {
        id: 'willow', latin: 'Salix alba', common: 'White willow', swedish: 'vitpil', region: 'north',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'white willow (Salix alba) leaf',
            look: 'a narrow lance-shaped blade 6 to 8 times as long as wide, widest at its middle, a long fine tip, a very finely toothed margin, a short stalk; grey-green with a silky sheen',
            back: 'silvery white, covered in fine silky hairs', backDiffers: true, lengthM: 0.09, count: 5, backs: 2,
        }],
        arrangement: 'single leaves in a spiral on long slender shoots', rules: 'oak (nearest; even spacing along a long shoot: own rules to write)',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'grey-brown, deep fissures between thick ridges that cross into a coarse net', pictureWidthM: 0.7, radiusM: 0.35 },
            { id: 'young', where: 'young stems and boughs', look: 'smooth grey-green skin', pictureWidthM: 0.3, radiusM: 0.08 },
            twig('slender, smooth, yellow-olive to brown skin', 0.03, 0.003),
        ],
        checks: {
            foliage: [
                '6 to 8 times as long as wide',
                'fine teeth all along',
                'the back is silvery white (green and glossy on both sides: crack willow)',
                'the stalk is under 1 cm',
            ],
            bark: [
                'thick ridges crossing into a coarse net',
                'deep fissures',
                'grey-brown',
            ],
        },
    },
    {
        id: 'pine', latin: 'Pinus sylvestris', common: 'Scots pine', swedish: 'tall', region: 'north',
        foliage: [{
            id: 'bundle', unit: 'needle-bundle', subject: 'needle pair of a Scots pine (Pinus sylvestris)',
            look: 'two stiff, slightly twisted needles 5 cm long joined at their foot in a short grey-brown sheath, fine pale lines along them; blue-grey-green',
            lengthM: 0.055, count: 4, backs: 0,
        }],
        arrangement: 'needle pairs all round the shoot in a dense spiral, the last two or three years\' needles kept', rules: 'pine',
        colour: {
            albedo: [57, 75, 37],
            crown: { lit: [93, 103, 77], shaded: [63, 71, 50] },
            lab: { preset: 'full', seed: 1 },
            from: 'Marcus wants the look of the forest pines in NatureManufacture\'s Mountain Environment: dark, saturated green (2026-12-14). Crown: their Forest_pine_03, '
                + 'drawn by Unity\'s HDRP in the lab\'s light with no grading or fog, the lightest and the darkest 30 % of its foliage; Forest_pine_05 gives 93, 104, 76 and 62, 71, 48. '
                + 'Albedo: the one that gives pine/full the same hue in that light (84 degrees against their 83), found by drawing it at three. Measured only; no pixel copied. '
                + 'It is the living needles\' mean: dry needles and twigs have their own colours, and the species states no leaf tint. '
                + 'The needle picture\'s own blue-grey-green is the studio\'s and the generator\'s: the crown is graded to this.',
        },
        barkColour: {
            albedo: [40, 37, 36],
            contrast: 34,
            pieces: ['lower', 'young'],
            from: 'The bark the course draws the pine with: the grey lower two fifths of its trunk picture (linear mean as sRGB 88, 83, 82; luminance at the 95th percentile 34 times that at the 5th) '
                + 'under the course material\'s tint 0.5, 0.5, 0.5 (0.214 in linear light) is 40, 37, 36. In Marcus\'s picture of pine/windswept on Omberg in GSPro (2026-12-13) the stems stand in shade '
                + 'against the sky at 45, 33, 39, as a bark that dark does. Measured only; no pixel copied. A sunlit photograph of a young pine\'s bark is about four times as light: '
                + 'the darkness is the course\'s. The orange upper bark has no target yet.',
        },
        reference: 'One shoot end of a Scots pine (Pinus sylvestris), 15 cm long, with its needle pairs standing all round the twig',
        bark: [
            { id: 'lower', where: 'the lower trunk', look: 'thick grey-brown to red-brown plates with deep dark fissures between them, the plates built of thin flaking layers', pictureWidthM: 0.7, radiusM: 0.25 },
            { id: 'upper', where: 'the upper trunk and the boughs', look: 'thin, smooth orange to ochre skin flaking off in papery scales', pictureWidthM: 0.4, radiusM: 0.1 },
            { id: 'young', where: 'the stem of a young tree, up to about 25 cm thick', look: 'small grey to grey-brown scaly plates 1 to 3 cm across with thin cinnamon fissures between them, no large plates, no orange', pictureWidthM: 0.5, radiusM: 0.11, reliefM: 0.0045 },
            twig('grey-brown skin, rough with the scale-like feet of fallen needles', 0.05, 0.005),
        ],
        checks: {
            foliage: [
                'two needles in a bundle (three: Monterey pine; five: a white pine)',
                '4 to 7 cm long (over 10 cm: black, maritime or stone pine)',
                'twisted, blue-grey-green',
                'a short sheath at the foot',
            ],
            bark: [
                'lower: thick plates and deep fissures',
                'upper: thin, orange, papery',
                'the two do not look like the same bark',
                'young: small grey scales, no plates and no orange',
            ],
        },
        notes: 'Two trunk pictures, and the young stem\'s scales. Where the plates give way to the orange skin (about half way up) is the tree generator\'s to place and blend.',
    },
    {
        id: 'spruce', latin: 'Picea abies', common: 'Norway spruce', swedish: 'gran', region: 'north',
        foliage: [{
            id: 'shoot', unit: 'needle-shoot', subject: 'side shoot of a Norway spruce (Picea abies), seen from above',
            look: 'an orange-brown twig with single needles 1 to 2 cm long, stiff, four-sided and sharply pointed, standing forward and out to both sides, each on a small woody peg; dark glossy green',
            back: 'slightly paler green, with the needles parted to both sides so that the twig shows along the middle',
            lengthM: 0.1, count: 4, backs: 1,
        }],
        arrangement: 'single needles all round the shoot, parted beneath; side shoots in flat or hanging sprays', rules: 'none yet (shoots on a twig)',
        bark: [
            { id: 'trunk', where: 'trunk', look: 'red-brown to grey-brown, thin rounded scales flaking off, no deep fissures', pictureWidthM: 0.5, radiusM: 0.2 },
            { id: 'young', where: 'young stems', look: 'smooth copper-brown skin with fine scales', pictureWidthM: 0.25, radiusM: 0.05 },
            twig('orange-brown, grooved, rough with small pegs', 0.03, 0.003),
        ],
        checks: {
            foliage: [
                'needles sit one by one, not in bundles',
                'stiff and pointed, the same green on every side (flat, blunt, two white bands beneath: a fir)',
                '1 to 2.5 cm long',
                'the twig is orange-brown',
            ],
            bark: [
                'thin rounded scales',
                'no deep fissures',
                'red-brown to grey-brown',
            ],
        },
    },
    {
        id: 'juniper', latin: 'Juniperus communis', common: 'Common juniper', swedish: 'en', region: 'north',
        foliage: [{
            id: 'shoot', unit: 'needle-shoot', subject: 'shoot of a common juniper (Juniperus communis)',
            look: 'needles in whorls of three, 1 to 1.5 cm long, straight and very sharp, standing straight out from the twig, each with one broad white band along its upper side; blue-green',
            lengthM: 0.08, count: 4, backs: 0,
        }],
        arrangement: 'needles in whorls of three; short side shoots all round', rules: 'none yet (shoots on a twig)',
        bark: [
            { id: 'stem', where: 'stems', look: 'red-brown to grey-brown, thin and fibrous, peeling in long narrow vertical strips', pictureWidthM: 0.3, radiusM: 0.05 },
            twig('thin, three-edged, brown', 0.02, 0.002),
        ],
        checks: {
            foliage: [
                'needles, not scales (the common juniper has no scale leaves; scales: another juniper or a cypress)',
                'three needles at each node',
                'one white band on the upper side',
                'the needles stand out at nearly a right angle',
            ],
            bark: [
                'long narrow fibrous strips',
                'red-brown beneath',
                'thin: no plates',
            ],
        },
    },
    {
        id: 'monterey-cypress', latin: 'Hesperocyparis macrocarpa', common: 'Monterey cypress', region: 'pebble beach',
        foliage: [{
            id: 'spray', unit: 'scale-spray', subject: 'spray tip of a Monterey cypress (Hesperocyparis macrocarpa, also Cupressus macrocarpa)',
            look: 'cord-like shoots 1.5 to 2 mm thick, round in section, covered in tiny blunt scale leaves pressed flat to the shoot in four rows, the shoots branching to all sides; deep bright green',
            lengthM: 0.1, count: 4, backs: 0,
        }],
        arrangement: 'scale-leaved cords branching in all directions, not in flat fans', rules: 'none yet (spray tips on a twig)',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'grey-brown, fibrous, long shallow vertical ridges and furrows, weathered silver-grey on the ridges', pictureWidthM: 0.6, radiusM: 0.4 },
            { id: 'young', where: 'boughs and young stems', look: 'red-brown, thin fibrous vertical strips', pictureWidthM: 0.3, radiusM: 0.06 },
        ],
        checks: {
            foliage: [
                'scale leaves, no needles',
                'the shoots are round cords (flat fan-like sprays: a thuja or a Lawson cypress)',
                'branching to all sides',
                'the scales are blunt, 1 to 2 mm',
            ],
            bark: [
                'fibrous, in long vertical ridges',
                'no plates',
                'grey over red-brown',
            ],
        },
    },
    {
        id: 'monterey-pine', latin: 'Pinus radiata', common: 'Monterey pine', region: 'pebble beach',
        foliage: [{
            id: 'bundle', unit: 'needle-bundle', subject: 'needle bundle of a Monterey pine (Pinus radiata)',
            look: 'three slender needles 10 to 14 cm long joined at their foot in a sheath; bright grass green',
            lengthM: 0.125, count: 4, backs: 0,
        }],
        arrangement: 'bundles of three all round the shoot, dense', rules: 'none yet (a tuft as `pine` in tuft.ts, with this pine\'s growth and its own sprite list)',
        bark: [
            { id: 'trunk', where: 'trunk', look: 'dark grey-brown to nearly black, thick, deeply furrowed into long rough ridges', pictureWidthM: 0.8, radiusM: 0.35, albedoRange: [0.02, 0.15] },
            { id: 'bough', where: 'boughs and the upper trunk', look: 'grey-brown, thinner, in scaly plates', pictureWidthM: 0.4, radiusM: 0.1 },
        ],
        checks: {
            foliage: [
                'three needles in a bundle (two: Scots, stone or maritime pine)',
                '8 to 15 cm long',
                'slender, bright green',
            ],
            bark: [
                'very dark',
                'long deep furrows',
                'thick ridges, not flat plates',
            ],
        },
    },
    {
        id: 'coast-live-oak', latin: 'Quercus agrifolia', common: 'Coast live oak', region: 'pebble beach',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'coast live oak (Quercus agrifolia) leaf, pressed flat',
            look: 'a small oval leathery blade, the margin with spine-tipped teeth like a holly leaf, a short stalk; dark glossy green',
            back: 'paler and dull, with small tufts of pale hair in the vein forks', backDiffers: true, lengthM: 0.05, count: 5, backs: 2,
        }],
        arrangement: 'single leaves in a spiral, evergreen, the blades cupped (edges turned down)', rules: 'oak (nearest; the cupped blade is a rule to add)',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'dark grey, broad smooth-topped ridges with deep narrow furrows between them', pictureWidthM: 0.7, radiusM: 0.4 },
            { id: 'young', where: 'boughs and young stems', look: 'smooth pale grey skin', pictureWidthM: 0.4, radiusM: 0.08 },
        ],
        checks: {
            foliage: [
                'spine-tipped teeth, like holly',
                'oval, 2 to 6 cm, not lobed',
                'leathery; glossy above',
                'on the back: pale tufts in the vein forks',
            ],
            bark: [
                'broad smooth ridges, deep furrows',
                'dark grey',
                'young bark smooth and pale',
            ],
        },
    },
    {
        id: 'blue-gum', latin: 'Eucalyptus globulus', common: 'Blue gum', region: 'california',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'adult leaf of a blue gum (Eucalyptus globulus)',
            look: 'a long narrow sickle-shaped leathery blade with a smooth margin, a clear pale midrib and one fine vein running just inside the margin, a long tapering tip, a stalk 2 to 3 cm long; dull blue-green',
            back: 'the same dull blue-green as the upper side', lengthM: 0.22, count: 5, backs: 1,
        }],
        arrangement: 'single leaves, alternate, hanging straight down on their stalks', rules: 'beech (nearest; leaves hang edge-on: own rules to write)',
        bark: [
            { id: 'upper', where: 'the trunk above the base, and the boughs', look: 'smooth, in sharp-edged patches of cream, pale grey and blue-grey where long ribbons of old bark have come off', pictureWidthM: 0.8, radiusM: 0.3, albedoRange: [0.2, 0.6] },
            { id: 'base', where: 'the lowest metres of the trunk', look: 'rough, grey-brown, furrowed bark that stays on', pictureWidthM: 0.6, radiusM: 0.4 },
        ],
        checks: {
            foliage: [
                'curved like a sickle',
                'a smooth margin',
                'the same colour on both sides',
                'round stalkless blue-white leaves are the young tree\'s: not wanted',
            ],
            bark: [
                'smooth patches of several pale colours',
                'patch edges run mostly up and down',
                'the base is rough and darker',
            ],
        },
    },
    {
        id: 'stone-pine', latin: 'Pinus pinea', common: 'Stone pine', region: 'iberia',
        foliage: [{
            id: 'bundle', unit: 'needle-bundle', subject: 'needle pair of a stone pine (Pinus pinea)',
            look: 'two stout needles 12 to 15 cm long joined at their foot in a sheath; mid green',
            lengthM: 0.14, count: 4, backs: 0,
        }],
        arrangement: 'needle pairs all round the shoot, dense', rules: 'none yet (a tuft as `pine` in tuft.ts, with this pine\'s growth and its own sprite list)',
        bark: [
            { id: 'trunk', where: 'trunk', look: 'large flat plates of orange-brown to red-brown separated by deep dark fissures, the plates\' faces flaking in thin layers', pictureWidthM: 1.0, radiusM: 0.35 },
            { id: 'bough', where: 'boughs', look: 'thinner red-brown scaly plates', pictureWidthM: 0.5, radiusM: 0.12 },
        ],
        checks: {
            foliage: [
                'two needles in a bundle',
                '10 to 18 cm long, stout',
                'mid green, not blue-grey',
            ],
            bark: [
                'large flat plates',
                'orange-brown faces, dark fissures',
                'thin layers flaking on the plates',
            ],
        },
    },
    {
        id: 'cork-oak', latin: 'Quercus suber', common: 'Cork oak', region: 'iberia',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'cork oak (Quercus suber) leaf, pressed flat',
            look: 'an oval leathery blade, the margin wavy with a few small spine-tipped teeth, a short stalk; dark green, slightly glossy',
            back: 'covered in grey-white felt', backDiffers: true, lengthM: 0.06, count: 5, backs: 2,
        }],
        arrangement: 'single leaves in a spiral, evergreen', rules: 'oak (nearest)',
        bark: [
            { id: 'cork', where: 'the trunk above the harvest line and the thick boughs', look: 'thick pale grey cork in deep rugged vertical ridges with wide furrows, spongy, red-brown inside the furrows', pictureWidthM: 0.8, radiusM: 0.3, albedoRange: [0.12, 0.45] },
            { id: 'stripped', where: 'the trunk from the ground to the harvest line, after the cork is taken', look: 'an even surface with no ridges, red-brown to dark wine-brown, with fine vertical lines', pictureWidthM: 0.6, radiusM: 0.27 },
            { id: 'bough', where: 'thin boughs', look: 'thin grey cork in narrow ridges', pictureWidthM: 0.3, radiusM: 0.05 },
        ],
        checks: {
            foliage: [
                'oval and leathery, 4 to 7 cm',
                'few small teeth, a wavy margin',
                'the back is grey-white felt',
            ],
            bark: [
                'cork: thick, pale, deeply ridged, soft-looking',
                'stripped: smooth and red-brown, no ridges',
                'the two meet at a sharp line round the trunk on the tree',
            ],
        },
        notes: 'Two trunk pictures. The harvest line (a sharp ring 2 to 3 m up, below the first fork) is the tree generator\'s to place.',
    },
    {
        id: 'holm-oak', latin: 'Quercus ilex', common: 'Holm oak', region: 'iberia',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'holm oak (Quercus ilex) leaf, pressed flat',
            look: 'a lance-shaped to oval leathery blade, the margin smooth or with a few small teeth, a short stalk; dark glossy green',
            back: 'densely felted, grey-white', backDiffers: true, lengthM: 0.06, count: 5, backs: 2,
        }],
        arrangement: 'single leaves in a spiral, evergreen', rules: 'oak (nearest)',
        bark: [
            { id: 'trunk', where: 'trunk and thick boughs', look: 'dark grey to black, finely cracked into small square plates', pictureWidthM: 0.5, radiusM: 0.3, albedoRange: [0.02, 0.15] },
            { id: 'young', where: 'boughs and young stems', look: 'smooth grey skin', pictureWidthM: 0.3, radiusM: 0.06 },
        ],
        checks: {
            foliage: [
                'leathery, not lobed',
                'dark and glossy above',
                'grey-white felt beneath',
                '4 to 8 cm',
            ],
            bark: [
                'small square plates',
                'very dark',
                'shallow cracks',
            ],
        },
    },
    {
        id: 'olive', latin: 'Olea europaea', common: 'Olive', region: 'iberia',
        foliage: [{
            id: 'leaf', unit: 'leaf', subject: 'olive (Olea europaea) leaf',
            look: 'a narrow lance-shaped leathery blade with a smooth margin, a short point and a very short stalk; grey-green',
            back: 'silvery white, covered in tiny scales, the midrib clear', backDiffers: true, lengthM: 0.07, count: 5, backs: 2,
        }],
        arrangement: 'opposite pairs on slender grey twigs, evergreen', rules: 'maple (nearest: pairs; short stalks, little hang: own rules to write)',
        bark: [
            { id: 'trunk', where: 'old trunk', look: 'grey, gnarled, deeply and unevenly furrowed, twisting ridges', pictureWidthM: 0.6, radiusM: 0.3 },
            { id: 'young', where: 'boughs and young stems', look: 'smooth grey skin', pictureWidthM: 0.3, radiusM: 0.05 },
        ],
        checks: {
            foliage: [
                'narrow, a smooth margin',
                'grey-green above, silvery white beneath',
                'a very short stalk',
                '4 to 10 cm',
            ],
            bark: [
                'grey',
                'uneven twisting furrows',
                'no regular plates',
            ],
        },
    },
    {
        id: 'date-palm', latin: 'Phoenix canariensis', common: 'Canary Island date palm', region: 'california',
        foliage: [{
            id: 'leaflet', unit: 'frond-leaflet', subject: 'leaflet of a Canary Island date palm (Phoenix canariensis) frond, pressed flat',
            look: 'a long narrow stiff strap with a pointed tip and one fold line down its middle; deep green',
            lengthM: 0.4, count: 3, backs: 0,
        }],
        arrangement: 'fronds 4 to 6 m long, each with 80 to 100 leaflets on either side, folded in a V', rules: 'none (the frond is the tree generator\'s geometry)',
        bark: [
            { id: 'trunk', where: 'trunk', look: 'a regular pattern of diamond-shaped scars of old leaf feet in spiral rows, brown-grey', pictureWidthM: 0.9, radiusM: 0.4 },
        ],
        checks: {
            foliage: [
                'a strap, many times longer than wide',
                'one fold line down the middle',
                'a stiff pointed tip',
            ],
            bark: [
                'diamond scars in regular rows',
                'no fibres or hanging leaf stalks',
                'brown-grey',
            ],
        },
        notes: 'Later: a palm is not built from cards. Kept here so the list of units is whole.',
    },
];

export function sheet(id: string): Sheet {
    const s = SHEETS.find((x) => x.id === id);
    if (!s) throw new Error(`no species sheet "${id}" (there are: ${SHEETS.map((x) => x.id).join(', ')})`);
    return s;
}
