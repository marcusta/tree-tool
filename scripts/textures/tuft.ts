// Needle tufts: a pine's branchlets built in three dimensions out of needle bundles and drawn from the side into
// sprites. A pine grows one shoot a year, and at the end of each a whorl of side shoots; the needles of the last three
// or four years stand all round the shoot in a dense spiral, the older wood below is bare. A branchlet is that
// growth run for a few years from one foot. The drawing is spray.ts': every bundle is a card with a known place and
// pose, so the sprite gets a normal, a depth, a thickness and occlusion from the geometry, and no sunlight.
//
// A sprite is made for the card it is shown on: half a metre high, a branch end of one to three tufts, each a
// bottle brush on its shoot. A whole branchlet on such a card has needles half their length, and from twenty metres
// each of its round tufts is a flat disc.
//
// The sprites go where a tree generator already expects them: every sprite of the rules names its rectangle and its
// foot in the atlas (packages/trees TreeSprite). The generator makes every card as tall as its setting says whatever
// the rectangle's size, so every rectangle's height stands for the same length, `cardM`.

import { atlasColour, gainTo, type RGB, toLinear, toSrgb, words } from './colour';
import type { LeafSet } from './leaf';
import { blur, type Plane, plane } from './image';
import { mulberry32 } from './synth';
import { add, alphaBox, cross, dot, drawSpray, mul, rad, type SprayAtlas, type SprayGeometry, type Sprite, type Triangle, turn, unit, type Vec, type Vertex } from './spray';

export interface TuftSpec {
    id: string;
    /** How often the generator picks this sprite against the others. */
    weight: number;
    /** u0, v0, u1, v1 in the atlas, origin bottom left, and where the branchlet's foot is. */
    rect: [number, number, number, number];
    base: [number, number];
    /** Degrees the branchlet leans from the rectangle's up, to the right. */
    lean: number;
    /** Years the leader has grown from the top of the bare foot: the needled years and the bare ones under them. */
    age: number;
    /** Side shoots at a node of bare wood on the leader; side shoots carry about half as many. */
    whorl: number;
    /** Degrees a side shoot leaves its parent at. */
    fork: number;
    /** A side shoot's yearly growth against its parent's: its tuft is that much shorter. */
    side: number;
    /** The share of the card's height that is bare older wood below the first needles. */
    bare: number;
    /** A dead branch end: every needle left on it is dry, and only `dry.left` of the last two years' are left. */
    dry?: boolean;
}

export interface TuftRules {
    name: string;
    /** Metres every sprite rectangle's height stands for. */
    cardM: number;
    /** Bundles on a metre of shoot, and the degrees one stands round the shoot from the one before. */
    perM: number;
    spiral: number;
    /** Years of needles kept; the share of bundles still there and their brightness, newest year first (the brightness at a year's middle, a line between). */
    years: number;
    keep: number[];
    tone: number[];
    /** Metres a leader grows in a year, and how much that varies. */
    growthM: number;
    /**
     * The share of side shoots kept at a node inside the needled length. A real shoot has a whorl at every node; the
     * young shoots of the upper ones stand inside the brush and round it to a ball, which from afar is a disc. 0 =
     * side shoots only where the wood is bare: every one a tuft of its own.
     */
    innerWhorl: number;
    /** The widest a branch end is drawn, against the card's height, whatever its rectangle: a wide one is a plate face-on. */
    maxWide: number;
    /**
     * A year's length on wood that has lost its needles, against a needled year's. Over 1 the tufts stand apart at
     * the ends of bare twigs, which is what a Scots pine shows; a branchlet is fitted to its rectangle by this wood
     * alone, the needled shoot ends keep their size.
     */
    oldWood: number;
    /** The needled years grow with the branchlet when it is fitted to its rectangle, not its bare wood alone: the card is needles from foot to tip. */
    fitGrowth?: boolean;
    growthSpread: number;
    /** Degrees between a bundle and its shoot: on this year's shoot, on the oldest needled one; and how much it varies. */
    angle: [number, number];
    angleSpread: number;
    sizeSpread: number;
    /**
     * A needle's width in the card against its true width. A Scots pine's needle is 1.6 mm wide: under two px of a
     * 4096 px atlas whose rectangles stand for 0.8 m, and gone from the first mip. Wider, it survives the alpha test.
     */
    widen: number;
    /** How much one bundle's colour differs from the next (a part of it): in a mass of like needles this is what still shows them. */
    toneSpread: number;
    /** How far a bundle's green swings towards yellow and back towards blue-green, 0 (all one hue) to 1. */
    hueSpread: number;
    /**
     * Needles that are dying or dead: the share of each year's that are (newest year first; a needle dies on the
     * oldest wood), their colour from the palest to the darkest (sRGB), and the share of needles a dead branch end
     * still has (`TuftSpec.dry`).
     */
    dry: { share: number[]; /** Bundles that follow each other round a shoot and dry together. */ run: number; colours: [number, number, number][]; left: number };
    /** The twigs' colour against the wood's own (the bark set's mean, or the rules'): in a crown the twigs stand in shade. */
    woodTone: number;
    /**
     * Shade inside the mass of needles, from how much of the card is covered within `radiusM` of a point: `inner` is
     * the occlusion deep inside (the outermost needles get 1), and `bake` is how much of that also goes into the
     * colour (a sun-lit card shows no occlusion map: without it a tuft is as bright inside as at its tips). `foot`
     * is the colour at the card's foot against its top: the foot is the side towards the limb, the underside of the
     * crown's shell, and a fall over the whole card is what is left of the shade when the card is twenty pixels.
     */
    shade: { inner: number; radiusM: number; bake: number; foot: number };
    /** Light through the tuft: only where needles stand alone within `radiusM`, the outer fringe; `most` is its value there. */
    through: { radiusM: number; most: number };
    /** How strongly a side shoot's tip turns back toward the branchlet's own direction, 0 to 1. */
    upturn: number;
    /** How far the side shoots are turned back into the card's plane, 0 (all round) to 1 (flat). */
    flatten: number;
    twig: { colour: [number, number, number]; newColour: [number, number, number]; radius: number; /** How much thicker a year older is, a part of the newest. */ thicken: number; wander: number };
    bud: { colour: [number, number, number]; lengthM: number; radiusM: number; side: number };
    sprites: TuftSpec[];
}

export const TUFTS: Record<string, TuftRules> = {
    // Scots pine. The first six rectangles are the ones the generator's pine settings name (packages/trees/species.json,
    // pine, materials.sprites); two pairs of them overlap, and what lies in an overlap is left empty in both. Every
    // sprite is a branch end for a card of 0.6 to 0.9 m: a leading shoot with side shoots from its nodes, all in the
    // card's plane, with air between the shoots and between the needles. The `dry` ones are dead branch ends, which
    // the generator puts on weak inner shoots.
    pine: {
        name: 'pine', cardM: 0.47, perM: 250, spiral: 137.5, years: 5, keep: [1, 1, 0.9, 0.7, 0.45], tone: [1.25, 1.08, 0.92, 0.82, 0.74],
        growthM: 0.088, innerWhorl: 0.6, maxWide: 1.6, oldWood: 0.6, fitGrowth: true, growthSpread: 0.2, angle: [42, 66], angleSpread: 12, sizeSpread: 0.16, widen: 1.45, upturn: 0.15, flatten: 0.85,
        toneSpread: 0.35, hueSpread: 0.4,
        dry: { share: [0, 0.02, 0.07, 0.2, 0.4], run: 5, colours: [[168, 154, 70], [112, 88, 48]], left: 0.5 },
        woodTone: 1, shade: { inner: 0.7, radiusM: 0.035, bake: 0.15, foot: 0.85 }, through: { radiusM: 0.012, most: 0.8 },
        twig: { colour: [92, 62, 42], newColour: [112, 82, 48], radius: 0.0009, thicken: 0.18, wander: 0.2 },
        bud: { colour: [112, 76, 50], lengthM: 0.01, radiusM: 0.0017, side: 2 },
        sprites: [
            { id: 'tuft-wide', weight: 5, rect: [0.48, 0.04, 0.76, 0.215], base: [0.615, 0.04], lean: 0, age: 5, whorl: 2, fork: 58, side: 0.75, bare: 0.04 },
            { id: 'fan', weight: 3, rect: [0.085, 0.49, 0.325, 0.715], base: [0.2, 0.495], lean: -10, age: 5, whorl: 2, fork: 56, side: 0.7, bare: 0.04 },
            { id: 'spire', weight: 4, rect: [0.22, 0.315, 0.385, 0.575], base: [0.3, 0.32], lean: 6, age: 5, whorl: 1.8, fork: 50, side: 0.6, bare: 0.04 },
            { id: 'twig-a', weight: 2, rect: [0.085, 0.72, 0.245, 0.995], base: [0.098, 0.727], lean: 17, age: 5, whorl: 1.4, fork: 50, side: 0.6, bare: 0.06 },
            { id: 'twig-b', weight: 2, rect: [0.245, 0.725, 0.415, 0.995], base: [0.308, 0.73], lean: 4, age: 5, whorl: 2, fork: 52, side: 0.65, bare: 0.06 },
            { id: 'spray', weight: 2, rect: [0.59, 0.21, 0.745, 0.42], base: [0.74, 0.21], lean: -30, age: 5, whorl: 1.6, fork: 52, side: 0.65, bare: 0.04 },
            { id: 'dry-a', weight: 1, dry: true, rect: [0.63, 0.73, 0.76, 0.87], base: [0.72, 0.735], lean: -14, age: 5, whorl: 1.6, fork: 46, side: 0.7, bare: 0.1 },
            { id: 'dry-b', weight: 1, dry: true, rect: [0.56, 0.66, 0.67, 0.76], base: [0.619, 0.661], lean: 0, age: 5, whorl: 1.6, fork: 46, side: 0.7, bare: 0.1 },
            { id: 'dry-c', weight: 1, dry: true, rect: [0.75, 0.605, 0.955, 0.87], base: [0.912, 0.612], lean: -14, age: 5, whorl: 1.6, fork: 46, side: 0.7, bare: 0.1 },
        ],
    },
};

const Z: Vec = [0, 0, 1];

/**
 * Builds one branchlet by the rules; `vigour` scales every year's growth (the needles keep their size). `inRoom`
 * says where a needle may be: a bundle whose foot or point falls outside is left off. The wood has its own run of
 * random numbers, so the same seed at another vigour is the same branchlet grown longer.
 */
export function buildTuft(
    sets: LeafSet[],
    rules: TuftRules,
    spec: Pick<TuftSpec, 'lean' | 'age' | 'whorl' | 'fork' | 'side' | 'bare' | 'dry'>,
    seed: number,
    vigour = 1,
    inRoom?: (x: number, y: number) => boolean,
    woodRoom?: (x: number, y: number) => boolean,
): SprayGeometry & { footTriangles: number; leader: Vec[] } {
    const woodRand = mulberry32(seed);
    const jitter = (spread: number): number => (woodRand() * 2 - 1) * spread;
    const rand = mulberry32(seed * 7919 + 13);
    const needleJitter = (spread: number): number => (rand() * 2 - 1) * spread;
    const boxes = sets.map(alphaBox);
    const means = sets.map(meanColour);
    const triangles: Triangle[] = [];
    const leaves: SprayGeometry['leaves'] = [];
    /** The points of the branchlet's own leading shoot. */
    const leader: Vec[] = [];
    const main: Vec = unit([Math.sin(rad(spec.lean)), Math.cos(rad(spec.lean)), 0]);

    /** A length of wood from a to b, round across, as a ribbon facing the viewer. */
    const wood = (a: Vec, b: Vec, ra: number, rb: number, colour: [number, number, number]): void => {
        const d = unit(add(b, mul(a, -1)));
        let side = cross(d, Z);
        if (Math.hypot(...side) < 1e-3) side = [1, 0, 0];
        side = unit(side);
        const vert = (p: Vec, across: number, r: number): Vertex => ({ p: add(p, mul(side, across * r)), u: across, v: 0, t: side, b: d, n: Z });
        const v0 = vert(a, -1, ra);
        const v1 = vert(a, 1, ra);
        const v2 = vert(b, -1, rb);
        const v3 = vert(b, 1, rb);
        const size = (ra + rb) / 2;
        triangles.push({ a: v0, b: v1, c: v3, leaf: -1, size, colour }, { a: v0, b: v3, c: v2, leaf: -1, size, colour });
    };

    /** What turns a bundle of mean colour `mean` into a dry one, `k` 0 (the palest straw) to 1 (the darkest brown). */
    const dryCast = (mean: Vec, k: number): Vec => {
        const [pale, dark] = [rules.dry.colours[0]!, rules.dry.colours[rules.dry.colours.length - 1]!];
        return [0, 1, 2].map((c) => (toLinear(pale[c]! / 255) * (1 - k) + toLinear(dark[c]! / 255) * k) / Math.max(1e-4, mean[c]!)) as Vec;
    };
    /** A green bundle's swing, -1 (towards yellow) to 1 (towards blue-green); its lightness stays about the same. */
    const hueCast = (k: number): Vec => [1 - 0.5 * rules.hueSpread * k, 1 + 0.06 * rules.hueSpread * k, 1 + 0.5 * rules.hueSpread * k];

    /** One bundle: its foot at `at`, pointing along `m`. A needle is round, so its card is turned about `m` to face the viewer. */
    const bundle = (at: Vec, m: Vec, scale: number, tint: number, dry: boolean): void => {
        const li = Math.floor(rand() * sets.length);
        const flip = rand() < 0.5 ? 1 : -1;
        const set = sets[li]!;
        const box = boxes[li]!;
        if (inRoom) {
            const len = set.lengthMetres * scale;
            if (!inRoom(at[0], at[1]) || !inRoom(at[0] + m[0] * len, at[1] + m[1] * len)) return;
        }
        const cast = dry ? dryCast(means[li]!, rand()) : hueCast(rand() * 2 - 1);
        let n = add(Z, mul(m, -dot(Z, m)));
        if (Math.hypot(...n) < 0.05) n = cross(m, [1, 0, 0]);
        n = unit(n);
        // a pair lies either way up
        const X = mul(cross(m, n), flip);
        const size = set.metres * scale;
        const wide = size * rules.widen;
        const rows = 3;
        const grid: Vertex[][] = [];
        for (let r = 0; r <= rows; r++) {
            const v = box[1] + ((box[3] - box[1]) * r) / rows;
            const ly = (v - set.base[1]) * size;
            const row: Vertex[] = [];
            for (let c = 0; c <= 1; c++) {
                const u = box[0] + (box[2] - box[0]) * c;
                row.push({ p: add(add(at, mul(X, (u - set.base[0]) * wide)), mul(m, ly)), u, v, t: X, b: m, n: cross(X, m) });
            }
            grid.push(row);
        }
        for (let r = 0; r < rows; r++) {
            const a = grid[r]![0]!;
            const b = grid[r]![1]!;
            const d = grid[r + 1]![0]!;
            const e = grid[r + 1]![1]!;
            triangles.push({ a, b, c: e, leaf: li, size, tint, cast }, { a, b: e, c: d, leaf: li, size, tint, cast });
        }
        leaves.push({ leaf: li, at, along: m, normal: n, scale, under: false });
    };

    const bud = (at: Vec, d: Vec, k: number): void => {
        const steps = 4;
        for (let i = 0; i < steps; i++) {
            const r = (t: number): number => rules.bud.radiusM * k * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.35 * t);
            wood(add(at, mul(d, (rules.bud.lengthM * k * i) / steps)), add(at, mul(d, (rules.bud.lengthM * k * (i + 1)) / steps)), r(i / steps), r((i + 1) / steps), rules.bud.colour);
        }
    };

    /** A frame round an axis: two unit vectors across it, the first in the card's plane where there is one. */
    const frame = (axis: Vec): [Vec, Vec] => {
        let inPlane = cross(Z, axis);
        if (Math.hypot(...inPlane) < 1e-3) inPlane = [1, 0, 0];
        inPlane = unit(inPlane);
        return [inPlane, unit(cross(axis, inPlane))];
    };

    /** A shoot grown `age` years from `origin`: a year's length at a time, needles on the last years, a whorl at each node. */
    /** The colour's tone `years` back from a shoot's tip: the rules' value at the middle of each year, a line between. */
    const toneAt = (years: number): number => {
        const t = rules.tone;
        const k = Math.min(t.length - 1, Math.max(0, years - 0.5));
        const i = Math.min(t.length - 2, Math.floor(k));
        return t.length < 2 ? t[0] ?? 1 : t[i]! + (t[i + 1]! - t[i]!) * (k - i);
    };

    const shoot = (origin: Vec, dir: Vec, age: number, vig: number, order: number, grow = 1): void => {
        let p = origin;
        let d = unit(dir);
        let azimuth = woodRand() * Math.PI * 2;
        for (let y = age; y >= 1; y--) {
            const segAge = y - 1; // years since this length grew
            const len = rules.growthM * (1 + jitter(rules.growthSpread)) * (segAge === 0 ? 0.85 * grow : segAge >= rules.years ? rules.oldWood * vig : grow);
            const steps = 5;
            const pts: Vec[] = [p];
            const dirs: Vec[] = [];
            for (let i = 0; i < steps; i++) {
                const [inPlane] = frame(d);
                // a side shoot turns its tip back toward the branchlet's own way; every shoot wanders a little
                if (order > 0) d = unit(add(d, mul(main, (rules.upturn * 0.9) / steps / Math.max(1, age))));
                d = unit(add(add(d, mul(inPlane, jitter(rules.twig.wander) * 0.3)), mul(Z, jitter(rules.twig.wander) * 0.3 * (1 - rules.flatten))));
                dirs.push(d);
                pts.push(add(pts[i]!, mul(d, len / steps)));
            }
            const radius = rules.twig.radius * (1 + rules.twig.thicken * segAge) * (order === 0 ? 1.15 : 1);
            const colour = segAge === 0 ? rules.twig.newColour : rules.twig.colour;
            for (let i = 0; i < steps; i++) wood(pts[i]!, pts[i + 1]!, radius, radius, colour);
            if (order === 0) leader.push(...pts);
            if (segAge < rules.years) {
                const count = Math.round(rules.perM * len * (rules.keep[segAge] ?? 0.5) * (!spec.dry ? 1 : segAge < 2 ? rules.dry.left : 0));
                let dying = false;
                for (let k = 0; k < count; k++) {
                    if (k % rules.dry.run === 0) dying = rand() < (rules.dry.share[segAge] ?? 0);
                    const s = (k + rand()) / count;
                    const f = Math.min(steps - 1e-6, s * steps);
                    const i = Math.floor(f);
                    const at = add(pts[i]!, mul(add(pts[i + 1]!, mul(pts[i]!, -1)), f - i));
                    const axis = dirs[i]!;
                    const [inPlane, out] = frame(axis);
                    azimuth += rad(rules.spiral);
                    const radial = unit(add(mul(inPlane, Math.cos(azimuth)), mul(out, Math.sin(azimuth))));
                    const share = rules.years > 1 ? segAge / (rules.years - 1) : 0;
                    // this year's needles close about the bud at the shoot's very end
                    const close = segAge === 0 && s > 0.8 ? 1 - 0.5 * ((s - 0.8) / 0.2) : 1;
                    const toShoot = rad(Math.max(12, (rules.angle[0] + (rules.angle[1] - rules.angle[0]) * share + needleJitter(rules.angleSpread)) * close));
                    const m = unit(add(mul(axis, Math.cos(toShoot)), mul(radial, Math.sin(toShoot))));
                    const scale = (1 + needleJitter(rules.sizeSpread)) * (segAge === 0 ? 0.92 : 1);
                    const dry = spec.dry || dying;
                    bundle(add(at, mul(radial, radius * 0.7)), turn(m, radial, rad(needleJitter(8))), scale, (dry ? 1 : toneAt(segAge + 1 - s)) * (1 + needleJitter(rules.toneSpread)), dry);
                }
            }
            p = pts[steps]!;
            if (y > 1) {
                // the node: a whorl of side shoots, each a year younger than what is left of this one
                const want = (order === 0 ? spec.whorl : spec.whorl * 0.5) * (segAge < rules.years ? rules.innerWhorl : 1);
                const sides = Math.max(0, Math.floor(want + woodRand()) - (order > 1 ? 1 : 0));
                const [inPlane, out] = frame(d);
                // flat rules: the side shoots to the left and right in the card's plane, none at the viewer
                const start = rules.flatten > 0.5 ? (woodRand() < 0.5 ? 0 : Math.PI) : woodRand() * Math.PI * 2;
                for (let k = 0; k < sides; k++) {
                    const sideVig = vig * spec.side * (1 + jitter(0.12));
                    const sideGrow = grow * spec.side * (1 + jitter(0.1));
                    const fork = rad(spec.fork + jitter(9));
                    const turned = jitter(0.4);
                    // a side shoot that would grow out of the card's room goes to the other side, or is not there
                    for (const flip of [0, Math.PI]) {
                        const az = start + (k / sides) * Math.PI * 2 + turned + flip;
                        const radial = unit(add(mul(inPlane, Math.cos(az)), mul(out, Math.sin(az) * (1 - rules.flatten))));
                        const way = unit(add(mul(d, Math.cos(fork)), mul(radial, Math.sin(fork))));
                        const reach = rules.growthM * (Math.min(y - 1, rules.years) * sideGrow + Math.max(0, y - 1 - rules.years) * rules.oldWood * sideVig) * 0.9;
                        const run = unit(add(way, mul(main, rules.upturn * 0.4)));
                        // about where it would run: a third, two thirds and all of its length
                        if (woodRoom && [1 / 3, 2 / 3, 1].some((t) => !woodRoom(p[0] + run[0] * reach * t, p[1] + run[1] * reach * t))) {
                            if (sides > 1) break; // its place on the other side is another's
                            continue;
                        }
                        shoot(p, way, y - 1, sideVig, order + 1, sideGrow);
                        break;
                    }
                }
            }
        }
        // the buds for next year: one at the end, small ones round it
        bud(p, d, 1);
        const [inPlane, out] = frame(d);
        for (let k = 0; k < rules.bud.side; k++) {
            const az = (k / rules.bud.side) * Math.PI * 2 + woodRand();
            const radial = unit(add(mul(inPlane, Math.cos(az)), mul(out, Math.sin(az))));
            bud(add(p, mul(radial, rules.bud.radiusM * 0.8)), unit(add(d, mul(radial, 0.45))), 0.66);
        }
    };

    // the bare older wood, then the growth
    const bareLen = spec.bare * rules.cardM;
    const steps = 4;
    let p: Vec = [0, 0, 0];
    const footRadius = rules.twig.radius * (1 + rules.twig.thicken * spec.age) * 1.15;
    for (let i = 0; i < steps; i++) {
        const q = add(p, mul(unit(add(main, [jitter(rules.twig.wander) * 0.2, 0, 0])), bareLen / steps));
        wood(p, q, footRadius * (1 - 0.05 * i), footRadius * (1 - 0.05 * (i + 1)), rules.twig.colour);
        p = q;
    }
    const footTriangles = triangles.length;
    shoot(p, main, spec.age, vigour, 0, rules.fitGrowth ? vigour : 1);
    return { triangles, leaves, footTriangles, leader };
}

/** A bundle set's mean colour over its drawn pixels, in linear light. */
function meanColour(set: LeafSet): Vec {
    const [r, g, b, a] = set.albedo.ch;
    const sum: Vec = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < a!.d.length; i++) {
        if (a!.d[i]! < 0.5) continue;
        n++;
        sum[0] += toLinear(r!.d[i]!);
        sum[1] += toLinear(g!.d[i]!);
        sum[2] += toLinear(b!.d[i]!);
    }
    return n ? mul(sum, 1 / n) : [1, 1, 1];
}

/** The part of each sprite's rectangle that another sprite's rectangle also covers, in the atlas' u, v. */
function overlaps(specs: TuftSpec[], i: number): [number, number, number, number][] {
    const [a0, b0, a1, b1] = specs[i]!.rect;
    const out: [number, number, number, number][] = [];
    specs.forEach((o, k) => {
        if (k === i) return;
        const u0 = Math.max(a0, o.rect[0]);
        const v0 = Math.max(b0, o.rect[1]);
        const u1 = Math.min(a1, o.rect[2]);
        const v1 = Math.min(b1, o.rect[3]);
        if (u1 > u0 && v1 > v0) out.push([u0, v0, u1, v1]);
    });
    return out;
}

/** The room a branchlet has, in metres from its foot: the rectangle, and the parts of it to stay out of. */
function room(rules: TuftRules, specs: TuftSpec[], i: number): { box: [number, number, number, number]; keepOut: [number, number, number, number][] } {
    const s = specs[i]!;
    const [u0, v0, u1, v1] = s.rect;
    const perV = rules.cardM / (v1 - v0); // metres per unit of the atlas
    const toM = (u: number, v: number): [number, number] => [(u - s.base[0]) * perV, (v - s.base[1]) * perV];
    const [x0, y0] = toM(u0, v0);
    const [x1, y1] = toM(u1, v1);
    // no wider than the rules allow, the foot in the middle of what is left where the rectangle gives the room
    const wide = rules.maxWide * rules.cardM;
    const left = Math.max(x0, Math.min(-wide / 2, x1 - wide));
    return {
        box: [left, y0, Math.min(x1, left + wide), y1],
        keepOut: overlaps(specs, i).map(([a, b, c, d]) => [...toM(a, b), ...toM(c, d)] as [number, number, number, number]),
    };
}

/** Is the point in the room, `pad` metres clear of its sides and of the parts to stay out of? */
const inside = (r: ReturnType<typeof room>, pad: number) => (x: number, y: number): boolean => {
    if (x < r.box[0] + pad || x > r.box[2] - pad || y < r.box[1] + pad || y > r.box[3] - pad) return false;
    for (const k of r.keepOut) if (x > k[0] - pad && x < k[2] + pad && y > k[1] - pad && y < k[3] + pad) return false;
    return true;
};

/**
 * The branchlet of a sprite, grown as large as its room takes: the same seed at a rising vigour, and the largest at
 * which its leading shoot stays half a needle clear of the room's sides (the foot may stand at a side: two of the
 * generator's sprites have their foot in a corner). Side shoots that would leave the room are not grown, and needles
 * that would cross a side are left off.
 */
export function fitTuft(sets: LeafSet[], rules: TuftRules, specs: TuftSpec[], i: number, seed: number): { geo: SprayGeometry; vigour: number } {
    const r = room(rules, specs, i);
    const needle = inside(r, rules.cardM * 0.004);
    const woodOk = inside(r, sets[0]!.lengthMetres * 0.5);
    const nearFoot = rules.cardM * 0.15;
    let best: { geo: SprayGeometry; vigour: number } | undefined;
    for (let vigour = 0.3; vigour <= 3; vigour *= 1.05) {
        const geo = buildTuft(sets, rules, specs[i]!, seed, vigour, needle, woodOk);
        // the leading shoot decides (close to the foot it may stand at a side, as the foot does); a side shoot that
        // would leave the room was not grown, and what a bend still carries over a side is not drawn
        const ok = geo.leader.every((q) => Math.hypot(q[0], q[1]) <= nearFoot || woodOk(q[0], q[1]));
        // not the first that fails: at a larger growth the side shoot that left the room is one of those left out
        if (ok) best = { geo, vigour };
    }
    return best ?? { geo: buildTuft(sets, rules, specs[i]!, seed, 0.3, needle, woodOk), vigour: 0.3 };
}

/** The rules with the wood toned as the needles' shade asks: a twig inside a crown is not lit as the bark sample was. */
function toned(rules: TuftRules): TuftRules {
    const t = (c: [number, number, number]): [number, number, number] => [c[0] * rules.woodTone, c[1] * rules.woodTone, c[2] * rules.woodTone];
    return { ...rules, twig: { ...rules.twig, colour: t(rules.twig.colour), newColour: t(rules.twig.newColour) } };
}

/**
 * The bundle sets with their colour multiplied (red, green, blue, in linear light). A bundle on white paper has the
 * needle's form and markings and the studio's colour: the crown's colour is the species' target (sheets.ts `colour`),
 * and `tuftAtlas` finds the gain that brings the drawn atlas to it.
 */
function graded(sets: LeafSet[], gain: RGB): LeafSet[] {
    if (gain.every((g) => g === 1)) return sets;
    const grade = (pic: LeafSet['albedo']): LeafSet['albedo'] => ({
        ...pic,
        ch: pic.ch.map((c, k) => (k < 3 ? { w: c.w, h: c.h, d: c.d.map((v) => toSrgb(toLinear(v) * gain[k]!)) } : c)),
    });
    return sets.map((s) => ({ ...s, albedo: grade(s.albedo), albedoBack: grade(s.albedoBack) }));
}

const smooth = (a: number, b: number, v: number): number => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

/**
 * The shade and the light through a drawn branchlet, from how full the card is round each point: deep in the mass
 * the occlusion is `shade.inner` and nothing shines through; at the fringe, where needles stand alone, occlusion is 1
 * and light comes through. Part of the shade goes into the colour.
 */
function shadeMass(sp: Sprite, rules: TuftRules, pxPerM: number): void {
    const w = sp.albedo.w;
    const h = sp.albedo.h;
    const alpha: Plane = { w, h, d: sp.albedo.ch[3]!.d };
    const mass = blur(alpha, rules.shade.radiusM * pxPerM);
    const near = blur(alpha, rules.through.radiusM * pxPerM);
    const lin = (v: number): number => Math.pow(v, 2.2);
    const srgb = (v: number): number => Math.pow(v, 1 / 2.2);
    for (let i = 0; i < w * h; i++) {
        const deep = smooth(0.18, 0.8, mass.d[i]!);
        sp.ao.d[i] = 1 - (1 - rules.shade.inner) * deep;
        sp.thickness.d[i] = 1 - rules.through.most * (1 - smooth(0.2, 0.6, near.d[i]!));
        const up = 1 - Math.floor(i / w) / h; // 0 at the card's foot, 1 at its top
        const dim = (1 - rules.shade.bake * deep) * (rules.shade.foot + (1 - rules.shade.foot) * smooth(0.08, 0.8, up));
        for (let c = 0; c < 3; c++) sp.albedo.ch[c]!.d[i] = srgb(lin(sp.albedo.ch[c]!.d[i]!) * dim);
    }
}

/**
 * The sprites of a tuft rule set in one square atlas, each in the rectangle the rules name. `colour` is the species'
 * target for the atlas' mean (sRGB 0 to 255, sheets.ts `colour.albedo`): the needles are graded until the drawn
 * atlas has it. Without it the needles keep the bundle pictures' colour, and `gain` is 1.
 */
export function tuftAtlas(bundles: LeafSet[], given: TuftRules, opt: { size?: number; seed?: number; colour?: RGB } = {}): SprayAtlas & { gain: RGB } {
    const rules = toned(given);
    const size = opt.size ?? 4096;
    const seed = opt.seed ?? 1;
    let gain: RGB = [1, 1, 1];
    if (!opt.colour) return { ...drawAtlas(bundles, rules, size, seed), gain };
    // The target is the living needles': while the gain is sought no needle is dry and the twigs have the target's
    // colour, or the needles would make up for all that brown and come out blue. Three rounds, the last at twice the
    // size, where the needles are drawn finer.
    const alive = { ...rules, dry: { ...rules.dry, share: [] }, sprites: rules.sprites.filter((s) => !s.dry),
        twig: { ...rules.twig, colour: opt.colour, newColour: opt.colour }, bud: { ...rules.bud, colour: opt.colour } };
    for (const most of [1024, 1024, 2048]) {
        const k = gainTo(opt.colour, atlasColour(drawAtlas(graded(bundles, gain), alive, Math.min(size, most), seed).albedo).mean);
        gain = [gain[0] * k[0], gain[1] * k[1], gain[2] * k[2]];
    }
    const atlas = drawAtlas(graded(bundles, gain), rules, size, seed);
    atlas.report.push(
        `colour: the living needles (without twigs) graded to the species' target ${words(opt.colour)} (the mean in linear light): the bundle pictures' colour times ${gain.map((g) => g.toFixed(2)).join(', ')} (red, green, blue); with the dry ones the atlas' mean is ${words(atlasColour(atlas.albedo).mean)}`,
    );
    return { ...atlas, gain };
}

function drawAtlas(sets: LeafSet[], rules: TuftRules, size: number, seed: number): SprayAtlas {
    const full = (fill = 0): Plane => plane(size, size, fill);
    const albedo = [full(), full(), full(), full()];
    const normal = [full(0.5), full(0.5), full(1)];
    const depth = full();
    const thickness = full();
    const ao = full(1);
    const roughness = full(0.6);
    const sprites: SprayAtlas['sprites'] = [];
    const parts: Sprite[] = [];
    const report: string[] = [];
    rules.sprites.forEach((spec, i) => {
        const [u0, v0, u1, v1] = spec.rect;
        const ox = Math.round(u0 * size);
        const oy = Math.round((1 - v1) * size); // rows from the top of the picture
        const w = Math.round(u1 * size) - ox;
        const h = Math.round((1 - v0) * size) - oy;
        const { geo, vigour } = fitTuft(sets, rules, rules.sprites, i, seed * 1000 + i);
        const sp = drawSpray(geo, sets, rules, spec, w, h, { foot: [(spec.base[0] - u0) / (u1 - u0), (spec.base[1] - v0) / (v1 - v0)], metresHigh: rules.cardM });
        shadeMass(sp, rules, h / rules.cardM);
        // what lies in another sprite's rectangle is left empty
        let cleared = 0;
        const a = sp.albedo.ch[3]!;
        for (const [a0, b0, a1, b1] of overlaps(rules.sprites, i)) {
            const x0 = Math.max(0, Math.floor(a0 * size) - ox);
            const x1 = Math.min(w, Math.ceil(a1 * size) - ox);
            const y0 = Math.max(0, Math.floor((1 - b1) * size) - oy);
            const y1 = Math.min(h, Math.ceil((1 - b0) * size) - oy);
            for (let y = y0; y < y1; y++) {
                for (let x = x0; x < x1; x++) {
                    if (a.d[y * w + x]! > 0.1) cleared++;
                    a.d[y * w + x] = 0;
                }
            }
        }
        let covered = 0;
        for (let k = 0; k < a.d.length; k++) covered += a.d[k]!;
        sp.cover = covered / (w * h);
        parts.push(sp);
        const put = (dst: Plane, src: Plane): void => {
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) dst.d[(oy + y) * size + ox + x] = src.d[y * w + x]!;
        };
        sp.albedo.ch.forEach((c, k) => put(albedo[k]!, c));
        sp.normal.ch.forEach((c, k) => put(normal[k]!, c));
        put(depth, sp.depth);
        put(thickness, sp.thickness);
        put(ao, sp.ao);
        put(roughness, sp.roughness);
        const bands = 16;
        const profile: [number, number][] = [];
        for (let b = 0; b < bands; b++) {
            let lo = w;
            let hi = -1;
            const yTop = h - Math.round(((b + 1) * h) / bands);
            const yBot = h - Math.round((b * h) / bands);
            for (let y = yTop; y < yBot; y++) {
                for (let x = 0; x < w; x++) {
                    if (a.d[y * w + x]! < 0.1) continue;
                    lo = Math.min(lo, x);
                    hi = Math.max(hi, x);
                }
            }
            if (hi < 0) {
                // an empty band takes the foot's column
                lo = Math.round((spec.base[0] - u0) * size) - 1;
                hi = lo + 1;
            }
            profile.push([Number(((ox + lo) / size).toFixed(4)), Number(((ox + hi + 1) / size).toFixed(4))]);
        }
        sprites.push({
            id: spec.id,
            rect: spec.rect,
            base: spec.base,
            weight: spec.weight,
            profile,
            metres: [Number(sp.metres[0].toFixed(4)), Number(sp.metres[1].toFixed(4))],
            depthMetres: [Number(sp.depthMetres[0].toFixed(4)), Number(sp.depthMetres[1].toFixed(4))],
            leaves: sp.leaves,
            cover: Number(sp.cover.toFixed(3)),
            ...(spec.dry ? { dry: true } : {}),
        });
        const needlePx = (sets[0]!.lengthMetres / rules.cardM) * h;
        report.push(
            `${sp.id}: ${sp.leaves} bundles, ${(sp.metres[0] * 100).toFixed(0)} x ${(sp.metres[1] * 100).toFixed(0)} cm in ${w} x ${h} px (a needle about ${needlePx.toFixed(0)} px long), grown at ${vigour.toFixed(2)} of the rules' yearly growth to fill its rectangle, needles cover ${(sp.cover * 100).toFixed(0)} %${cleared ? `, ${cleared} px cut away where another sprite's rectangle lies over this one` : ''}`,
        );
    });
    return { size, albedo: { w: size, h: size, ch: albedo }, normal: { w: size, h: size, ch: normal }, depth, thickness, ao, roughness, sprites, rules, report, parts };
}

/** One shoot end by the rules, alone and as large as the sprite takes: what a reference picture of a shoot is held against. `gain`: the atlas' (tuftAtlas). */
export function shootEnd(bundles: LeafSet[], given: TuftRules, w: number, h: number, seed = 1, gain: RGB = [1, 1, 1]): Sprite {
    const rules = toned(given);
    const sets = graded(bundles, gain);
    const geo = buildTuft(sets, rules, { lean: 0, age: 2, whorl: 0, fork: 0, side: 0, bare: 0.035 }, seed, 0.5);
    return drawSpray(geo, sets, rules, { id: 'shoot-end', weight: 0 }, w, h);
}
