// A recipe: tree settings as ranges, and what the trees promise to look like (docs/tree-simulator.md, "Example: a pine
// with heavy limbs hanging on one side"). Each seed draws its own settings from the ranges, so a seed is one whole tree.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stream, type TreeSettings } from '../../packages/trees/simulator/settings';
import type { SiteCurve } from '../../packages/trees/simulator/site';
import { SIDES } from './contexts';
import type { Summary } from './pool';

/** One number, or the ends of a range that each tree draws from. */
type Span = number | [number, number];
export interface Recipe {
    id: string;
    /** The profile's name. */
    species: string;
    tree: {
        age: Span;
        site?: SiteCurve;
        neighbours?: { side?: string; widthDeg?: Span; fromAge: Span; toAge?: Span; shade: Span }[];
        damage?: ({ type: 'limb_break'; side?: string; age: Span; count: Span } | { type: 'top_break'; age: Span; lostM: Span; tops?: Span })[];
    };
    promises: {
        /** The part of the living limb wood on one half of the crown. */
        limbVolumeShare?: { side: string; min: number };
        /** The thickest living limb points to that half, is this much of the stem and hangs this far below its foot. */
        thickestLimb?: { side: string; minOfStem?: number; minTipBelowFootM?: number };
    };
    hitRate: { min: number; evaluationSeeds: [number, number] };
    /** Examples for the lab. */
    seeds: number[];
}

const FOLDER = path.join(import.meta.dir, 'recipes');
const SITE: SiteCurve = { curve: 'hagglund-1974-pine', index: 24, regeneration: 'natural' };

export function readRecipe(id: string): Recipe {
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id)) throw Error(`'${id}' is not a recipe's name, such as pine/edge-south`);
    let text: string;
    try { text = readFileSync(path.join(FOLDER, `${id}.json`), 'utf8'); } catch { throw Error(`There is no recipe scripts/grow/recipes/${id}.json`); }
    const r = JSON.parse(text) as Recipe;
    if (r.id !== id) throw Error(`The recipe in ${id}.json calls itself '${r.id}'`);
    checkRecipe(r);
    return r;
}

/** Throws one error that lists every fault. */
export function checkRecipe(r: Recipe): void {
    const faults: string[] = [], side = (name: string | undefined, what: string): void => { if (name !== undefined && !Object.hasOwn(SIDES, name)) faults.push(`${what}: the side '${name}' is not one of ${Object.keys(SIDES).join(', ')}`); };
    const known = (o: object, names: string[], what: string): void => { for (const k of Object.keys(o)) if (!names.includes(k)) faults.push(`${what}: unknown field '${k}'`); };
    const span = (x: Span | undefined, what: string, least: number, most = Infinity): void => {
        if (x === undefined) return;
        const [low, high] = Array.isArray(x) ? x : [x, x];
        if (!(Number.isFinite(low) && Number.isFinite(high) && low <= high && low >= least && high <= most)) faults.push(`${what}: ${JSON.stringify(x)} is not a number or a range between ${least} and ${most}`);
    };
    known(r, ['id', 'species', 'tree', 'promises', 'hitRate', 'seeds'], 'the recipe');
    known(r.tree, ['age', 'site', 'neighbours', 'damage'], 'tree');
    span(r.tree.age ?? NaN, 'tree.age', 1);
    for (const [i, n] of (r.tree.neighbours ?? []).entries()) {
        const what = `neighbours ${i + 1}`;
        known(n, ['side', 'widthDeg', 'fromAge', 'toAge', 'shade'], what);
        side(n.side, what); span(n.shade, `${what}, shade`, 0, 1); span(n.fromAge, `${what}, fromAge`, 0); span(n.toAge, `${what}, toAge`, 0); span(n.widthDeg, `${what}, widthDeg`, 0, 360);
    }
    for (const [i, d] of (r.tree.damage ?? []).entries()) {
        const what = `damage ${i + 1}`;
        known(d, d.type === 'limb_break' ? ['type', 'side', 'age', 'count'] : ['type', 'age', 'lostM', 'tops'], what);
        span(d.age, `${what}, age`, 1);
        if (d.type === 'limb_break') { side(d.side, what); span(d.count, `${what}, count`, 1); }
        else if (d.type === 'top_break') { span(d.lostM, `${what}, lostM`, 0); span(d.tops, `${what}, tops`, 1); }
        else faults.push(`${what}: the type is not limb_break or top_break`);
    }
    known(r.promises, ['limbVolumeShare', 'thickestLimb'], 'promises');
    if (!Object.keys(r.promises).length) faults.push('the recipe promises nothing');
    side(r.promises.limbVolumeShare?.side, 'limbVolumeShare'); side(r.promises.thickestLimb?.side, 'thickestLimb');
    if (!(r.hitRate?.min >= 0 && r.hitRate.min <= 1)) faults.push('hitRate.min is not 0 to 1');
    if (faults.length) throw Error(`Recipe '${r.id}':\n${faults.map(f => `- ${f}`).join('\n')}`);
}

/** The settings of one seed's tree. Every number has its own draw, so a range changed in one place moves nothing else. */
export function recipeTree(r: Recipe, seed: number): { tree: TreeSettings; age: number } {
    const draw = (span: Span, what: string): number => Array.isArray(span) ? span[0] + stream(seed, `recipe.${what}`).next() * (span[1] - span[0]) : span;
    const whole = (span: Span, what: string): number => Array.isArray(span) ? Math.min(span[1], Math.floor(draw([span[0], span[1] + 1], what))) : span;
    const neighbours = r.tree.neighbours?.map((n, i) => ({
        // the loop counts the first summer as year 1
        fromYear: Math.max(1, whole(n.fromAge, `neighbours.${i}.fromAge`)), ...(n.toAge === undefined ? {} : { toYear: whole(n.toAge, `neighbours.${i}.toAge`) }),
        shade: draw(n.shade, `neighbours.${i}.shade`), ...(n.side === undefined ? {} : { towardsDeg: SIDES[n.side]! }), ...(n.widthDeg === undefined ? {} : { widthDeg: draw(n.widthDeg, `neighbours.${i}.widthDeg`) }),
    }));
    const damage = r.tree.damage?.map((d, i): NonNullable<TreeSettings['damage']>[number] => {
        const year = whole(d.age, `damage.${i}.age`);
        return d.type === 'limb_break' ? { type: d.type, year, count: whole(d.count, `damage.${i}.count`), ...(d.side === undefined ? {} : { towardsDeg: SIDES[d.side]! }) }
            : { type: d.type, year, lostM: draw(d.lostM, `damage.${i}.lostM`), ...(d.tops === undefined ? {} : { tops: whole(d.tops, `damage.${i}.tops`) }) };
    });
    return { age: whole(r.tree.age, 'age'), tree: { seed, site: r.tree.site ?? SITE, ...(neighbours ? { neighbours } : {}), ...(damage ? { damage } : {}) } };
}

/** The half of the crown the recipe's wood share is measured on. */
export const recipeSide = (r: Recipe): number | undefined => r.promises.limbVolumeShare && SIDES[r.promises.limbVolumeShare.side];

/** Each promise and whether this tree keeps it. A tree is a hit when all are true. */
export function judge(r: Recipe, s: Pick<Summary, 'thickest' | 'woodTowards'>): Record<string, boolean> {
    const { limbVolumeShare: share, thickestLimb: limb } = r.promises, t = s.thickest, out: Record<string, boolean> = {};
    if (share) out[`at least ${share.min} of the limb wood to the ${share.side}`] = (s.woodTowards ?? 0) >= share.min;
    if (limb) {
        const near = t && Math.cos((t.towardsDeg - SIDES[limb.side]!) * Math.PI / 180) > 0;
        out[`the thickest limb points ${limb.side}`] = !!near;
        if (limb.minOfStem !== undefined) out[`the thickest limb is at least ${limb.minOfStem} of the stem`] = !!t && t.ofStem >= limb.minOfStem;
        if (limb.minTipBelowFootM !== undefined) out[`its tip is at least ${limb.minTipBelowFootM} m below its foot`] = !!t && t.tipBelowFootM >= limb.minTipBelowFootM;
    }
    return out;
}
