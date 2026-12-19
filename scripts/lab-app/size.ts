// Size first: a tree asked for by its measures (how tall, how wide a crown, where the branches start) instead of by
// the generator's own parameters. The answers are turned into a recipe by building the tree, measuring it as it
// stands (packages/trees/parts.ts treeMeasures) and correcting the parameters, a few rounds: a grown tree does not hit
// a measure exactly, and the seed moves it by a metre or so.
//
//   asked            measured in the built tree                   parameter the fit turns
//   heightM          ground to the top of the first level         heightM
//   crownWidthM      the leaves from above, mean width all round  crownRadiusM
//   branchesFromM    the lowest branch's foot on the stem         crownBase (a part of the height)
//
// A simulated tree (TreeParams.simulated) has its branches where its buds sat, so no crown base moves them: its
// first branch is raised by cutting its lowest whorls (skipWhorls, packages/trees/simulator/cut.ts), a whole number
// of them, and lands on the whorl nearest the asked height.
//
// Any of the three may be left out. A size not given follows the height: the tree's own proportions as the preset
// builds it (its `normal` measures) are kept, so a taller tree gets a wider crown and a higher first branch, while a
// crown width given alone leaves the height where it was. The stem's radius follows too: the preset's, times the
// square root of how much taller times how much wider the tree is asked to be.
//
// A parameter the recipe's `set` already holds (heightM, crownRadiusM, crownBase, trunkRadiusM: a slider moved by
// hand; skipWhorls on a simulated tree) is pinned: the fit leaves it alone, and the rows show how far the tree then
// lands from what was asked.
import { DEFAULT_LODS, generateTreeParts, type TreeMesh, type TreeParams } from '../../packages/trees/generator';
import { TREE_CONTROL_GROUPS } from '../../packages/trees/controls';
import { treeMeasures, treeParts } from '../../packages/trees/parts';
import { presetLods, presetParams, species } from '../../packages/trees/species';
import type { Recipe } from '../lab-link/tree';

export type SizeKey = 'heightM' | 'crownWidthM' | 'branchesFromM';
export type Size = Partial<Record<SizeKey, number>>;

/** A tree's measures as its first level draws it, metres. */
export interface Built { heightM: number; crownWidthM: number; branchesFromM: number; lowestLeavesM: number; stemDiameterM: number }

/** The questions, as data for the panel and the agent's command. `param` is the generator parameter each one turns. */
export const QUESTIONS: { key: SizeKey; label: string; unit: string; min: number; max: number; step: number; param: string; hint: string }[] = [
    { key: 'heightM', label: 'Height', unit: 'm', min: 2, max: 30, step: 0.5, param: 'heightM', hint: 'The whole tree, from the ground to its top, metres' },
    { key: 'crownWidthM', label: 'Crown width', unit: 'm', min: 1, max: 30, step: 0.5, param: 'crownRadiusM', hint: 'The leaves seen from above: their mean width all round, metres' },
    { key: 'branchesFromM', label: 'Branches from', unit: 'm', min: 0, max: 15, step: 0.25, param: 'crownBase', hint: 'How high up the lowest branch leaves the stem, metres' },
];

export interface FitRow {
    key: SizeKey; label: string; unit: string;
    /** What the tree was to measure: the answer, or what followed from the height when none was given. */
    asked: number; given: boolean;
    built: number;
    /** The parameter that was turned, the value it got, whether a hand-set value kept the fit from turning it, and
     *  whether it stopped at the end of its slider. */
    param: string; value: number; pinned: boolean; atLimit: boolean;
    /** Turning the parameter did not move the measure: the species does not take it (park-broadleaf's limbs are
     *  drawn from a guide, so its first branch follows the height). */
    fixed: boolean;
}

export interface Fit {
    /** The recipe that builds the tree: the given one with the fitted parameters in `set`. */
    recipe: Recipe;
    rows: FitRow[];
    /** The parameters the fit chose (not the hand-set ones): the panel shows them on their sliders without pinning. */
    derived: { path: string; value: number }[];
    built: Built;
    /** The tree as the recipe builds it with no size asked: what the questions are pre-filled with. */
    normal: Built;
    rounds: number;
    ms: number;
}

const FIT_PARAMS = ['heightM', 'crownRadiusM', 'crownBase', 'trunkRadiusM'] as const;
type FitParam = typeof FIT_PARAMS[number];

function paramsOf(recipe: Recipe): TreeParams {
    const params = presetParams(recipe.species, recipe.preset);
    for (const [key, v] of Object.entries(recipe.set)) { const keys = key.split('.'), last = keys.pop()!; (keys.reduce<any>((o, k) => o[k], params))[last] = v; }
    return params;
}

type Parts = ReturnType<typeof generateTreeParts>;

/** A built tree's measures: its first level's mesh, where the skeleton's branches lie in it, and the meshes' scale. */
export function builtOf(mesh: TreeMesh, spans: Parts['spans'][number], skeleton: Parts['skeleton'], scale: number): Built {
    return builtFrom(treeMeasures(mesh, spans, treeParts(skeleton), scale));
}
/** The summary of a tree's measures (packages/trees/parts.ts treeMeasures). */
export function builtFrom(m: ReturnType<typeof treeMeasures>): Built {
    return {
        heightM: m.heightM, crownWidthM: m.crown?.meanM ?? 0, branchesFromM: m.firstBranchM ?? 0,
        lowestLeavesM: m.crown?.baseM ?? 0, stemDiameterM: m.trunk[0]?.diameterM ?? 0,
    };
}

const cache = new Map<string, Built>();

/** The recipe's tree measured: its first level alone is built (what the measures are taken in). */
export function measure(recipe: Recipe): Built {
    const key = JSON.stringify([recipe.species, recipe.preset, recipe.seed, Object.entries(recipe.set).sort()]);
    const had = cache.get(key);
    if (had) return had;
    const sp = species(recipe.species);
    const lod0 = (presetLods(sp, recipe.preset) ?? DEFAULT_LODS)[0]!;
    const made = generateTreeParts(paramsOf(recipe), sp.materials, recipe.seed, [lod0]);
    const built = builtOf(made.tree.lods[0]!, made.spans[0]!, made.skeleton, made.scale);
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(key, built);
    return built;
}

const limits = new Map(TREE_CONTROL_GROUPS.flatMap(g => g.controls).map(c => [c.path, c] as const));
const clamp = (path: string, v: number): number => { const c = limits.get(path); return c ? Math.min(c.max, Math.max(c.min, v)) : v; };
const atLimit = (path: string, v: number): boolean => { const c = limits.get(path); return !!c && (v <= c.min + 1e-9 || v >= c.max - 1e-9); };
const round = (v: number, digits: number): number => Number(v.toFixed(digits));

/** How far a built tree is from the asked one: the worst of the three, as a part of the asked measure (the first
 *  branch against the height, so a tree asked to branch from the ground can be judged too). `skip`: measures left
 *  out, because nothing can turn them. */
export function miss(built: Built, asked: Record<SizeKey, number>, skip: ReadonlySet<SizeKey> = new Set()): number {
    return Math.max(
        skip.has('heightM') ? 0 : Math.abs(built.heightM - asked.heightM) / asked.heightM,
        skip.has('crownWidthM') ? 0 : Math.abs(built.crownWidthM - asked.crownWidthM) / Math.max(asked.crownWidthM, 0.1),
        skip.has('branchesFromM') ? 0 : Math.abs(built.branchesFromM - asked.branchesFromM) / asked.heightM);
}

/** Close enough to stop: every measure within 2 % (the first branch within 2 % of the height). A crown's width moves
 *  by a per cent or two between two neighbouring radii, so a tighter aim only costs rounds. */
export const CLOSE = 0.02;
/** A tree is built again until it is close, at most this many times and, after the second, only while this much time
 *  is left (a round is 10 to 50 ms for most species, 350 ms for one whose limbs are traced from a guide). */
export const MAX_ROUNDS = 12;
export const BUDGET_MS = 2000;

/** The count of low whorls to cut (skipWhorls) whose tree has its first branch nearest `asked`. `at` measures the tree
 *  of a count. The first branch only rises with the count, so the count is found by halving: at most five trees. A
 *  count that leaves no branch is never chosen. `atLimit`: no count reaches the asked height (it is below the uncut
 *  tree's first branch, or above the last whorl the slider can leave). */
export function whorlsFor(asked: number, at: (count: number) => Built): { count: number; built: Built; atLimit: boolean; trees: number } {
    const c = limits.get('skipWhorls')!, seen = new Map<number, Built>();
    const tree = (n: number): Built => { let b = seen.get(n); if (!b) seen.set(n, b = at(n)); return b; };
    const first = (n: number): number => { const z = tree(n).branchesFromM; return n > c.min && !(z > 0) ? Infinity : z; };
    if (first(c.min) >= asked) return { count: c.min, built: tree(c.min), atLimit: first(c.min) - asked > 0.01, trees: seen.size };
    // first(lo) < asked <= first(hi); the count past the slider's end stands for a tree no count gives
    let lo = c.min, hi = c.max + 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (first(mid) >= asked) hi = mid; else lo = mid; }
    const above = hi <= c.max && Number.isFinite(first(hi));
    const count = above && first(hi) - asked < asked - first(lo) ? hi : lo;
    return { count, built: tree(count), atLimit: !above, trees: seen.size };
}

/** The recipe for a tree of the asked size, or null when no size is asked. `build` measures a recipe's tree (the
 *  generator; a test hands in its own). */
export function fitSize(recipe: Recipe, size: Size | undefined, build: (r: Recipe) => Built = measure, budgetMs = BUDGET_MS): Fit | null {
    const given = (k: SizeKey) => typeof size?.[k] === 'number' && Number.isFinite(size[k]!) && size[k]! >= 0;
    if (!QUESTIONS.some(q => given(q.key))) return null;
    if (given('heightM') && size!.heightM! <= 0) throw Error('size: heightM must be over 0');
    const t0 = performance.now();
    const pinned = new Set(FIT_PARAMS.filter(p => p in recipe.set));
    const normal = build(recipe), p0 = paramsOf(recipe);

    // what the tree is to measure: the answers, the rest following the height
    const H = given('heightM') ? size!.heightM! : normal.heightM, k = H / normal.heightM;
    const asked: Record<SizeKey, number> = {
        heightM: H,
        crownWidthM: given('crownWidthM') ? size!.crownWidthM! : normal.crownWidthM * k,
        branchesFromM: given('branchesFromM') ? size!.branchesFromM! : normal.branchesFromM * k,
    };

    // a first guess from the tree's own proportions, then corrected against what gets built
    const widthRatio = normal.crownWidthM > 0 ? asked.crownWidthM / normal.crownWidthM : 1;
    const p: Record<FitParam, number> = {
        heightM: p0.heightM * k,
        crownRadiusM: normal.crownWidthM > 0 ? p0.crownRadiusM * widthRatio : asked.crownWidthM / 2,
        crownBase: p0.crownBase + (asked.branchesFromM / H - normal.branchesFromM / normal.heightM),
        trunkRadiusM: p0.trunkRadiusM * Math.sqrt(k * widthRatio),
    };
    const settle = () => {
        for (const name of FIT_PARAMS) p[name] = pinned.has(name) ? (p0 as unknown as Record<string, number>)[name]! : round(clamp(name, p[name]), name === 'crownBase' || name === 'trunkRadiusM' ? 3 : 2);
    };
    const recipeNow = (): Recipe => ({ ...recipe, set: Object.fromEntries(Object.entries({ ...recipe.set, ...Object.fromEntries(FIT_PARAMS.filter(n => !pinned.has(n)).map(n => [n, p[n]])) }).sort(([a], [b]) => a.localeCompare(b))) });

    const paramOf: Record<SizeKey, FitParam> = { heightM: 'heightM', crownWidthM: 'crownRadiusM', branchesFromM: 'crownBase' };
    const keys = QUESTIONS.map(q => q.key);
    // a measure nothing can turn is left out of the aim: its parameter is hand-set, or turning it moved nothing
    const fixed = new Set<SizeKey>();
    // a simulated tree takes no crown base: its first branch is found after the rounds, by cutting whorls
    const grown = !!p0.simulated?.profile;
    if (grown) { fixed.add('branchesFromM'); p.crownBase = p0.crownBase; }
    else if (given('branchesFromM') && !pinned.has('crownBase')) {
        // does the species take the parameter at all? One tree with it well away from the preset's tells.
        const probe = build({ ...recipe, set: { ...recipe.set, crownBase: p0.crownBase > 0.4 ? p0.crownBase - 0.2 : p0.crownBase + 0.2 } });
        if (Math.abs(probe.branchesFromM - normal.branchesFromM) < 1e-4) { fixed.add('branchesFromM'); p.crownBase = p0.crownBase; }
    }
    // the aim is the measures that were given; one nothing can turn is left out of it (its parameter is hand-set, or
    // turning it moved nothing). A measure not given gets its parameter from the tree's proportions and is left there.
    const out = () => new Set(keys.filter(key => !given(key) || fixed.has(key) || pinned.has(paramOf[key])));
    let best: { recipe: Recipe; built: Built; p: Record<FitParam, number>; miss: number } | null = null, rounds = 0;
    let last: { built: Built; p: Record<FitParam, number> } | null = null;
    while (rounds < MAX_ROUNDS && (rounds < 2 || performance.now() - t0 < budgetMs)) {
        settle();
        const r = recipeNow(), built = build(r);
        rounds++;
        if (last) for (const key of keys) {
            const param = paramOf[key];
            if (!pinned.has(param) && Math.abs(p[param] - last.p[param]) > 1e-6 && Math.abs(built[key] - last.built[key]) < 1e-4) fixed.add(key);
        }
        last = { built, p: { ...p } };
        const e = miss(built, asked, out());
        if (!best || e < best.miss) best = { recipe: r, built, p: { ...p }, miss: e };
        if (e <= CLOSE) break;
        const before = JSON.stringify(p);
        const aim = out();
        if (built.heightM > 0 && !aim.has('heightM')) p.heightM *= asked.heightM / built.heightM;
        if (built.crownWidthM > 0 && !aim.has('crownWidthM')) p.crownRadiusM *= asked.crownWidthM / built.crownWidthM;
        if (!aim.has('branchesFromM')) p.crownBase += (asked.branchesFromM - built.branchesFromM) / Math.max(built.heightM, 0.1);
        settle();
        if (JSON.stringify(p) === before) break;   // nothing left to turn: pinned, or at the ends of the sliders
    }
    const end = best!;
    const cutPinned = 'skipWhorls' in recipe.set;
    let cut: ReturnType<typeof whorlsFor> | undefined;
    if (grown && given('branchesFromM') && !cutPinned) {
        const uncut = end.built;
        cut = whorlsFor(asked.branchesFromM, n => n === p0.skipWhorls ? uncut : build({ ...end.recipe, set: { ...end.recipe.set, skipWhorls: n } }));
        end.recipe = { ...end.recipe, set: Object.fromEntries(Object.entries({ ...end.recipe.set, skipWhorls: cut.count }).sort(([a], [b]) => a.localeCompare(b))) };
        end.built = cut.built;
        rounds += cut.trees;
    }
    return {
        recipe: end.recipe, built: end.built, normal, rounds, ms: Math.round(performance.now() - t0),
        rows: QUESTIONS.map(q => {
            if (q.key === 'branchesFromM' && grown && (cut || cutPinned)) return { key: q.key, label: q.label, unit: q.unit, asked: round(asked[q.key], 2), given: given(q.key), built: round(end.built[q.key], 2),
                param: 'skipWhorls', value: cut ? cut.count : p0.skipWhorls, pinned: cutPinned, atLimit: !!cut?.atLimit, fixed: false };
            const param = paramOf[q.key];
            return { key: q.key, label: q.label, unit: q.unit, asked: round(asked[q.key], 2), given: given(q.key), built: round(end.built[q.key], 2),
                param, value: end.p[param], pinned: pinned.has(param), atLimit: !pinned.has(param) && atLimit(param, end.p[param]), fixed: fixed.has(q.key) };
        }),
        derived: [...FIT_PARAMS.filter(n => !pinned.has(n)).map(n => ({ path: n as string, value: end.p[n] })), ...(cut ? [{ path: 'skipWhorls', value: cut.count }] : [])],
    };
}
