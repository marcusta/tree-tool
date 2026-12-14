// Trees from the simulator, many at a time, to learn which settings give which tree (docs/tree-simulator.md, "The
// experiment tool"). Runs in Bun, without Unity.
//
//   bun run grow -- try pine --age 70 --seeds 100 --vary stem.leanPart=0.2..0.6
//   bun run grow -- sheet pine --ages 20,70,140 --count 4 --context stand
//   bun run grow -- check pine
//   bun run grow -- recipe pine/edge-south
//   bun run grow -- sheet pine/edge-south --count 12
//
// try and sheet: --site 24 (site index, metres at 100 years), --planted, --light 90:0.8 (the open side in degrees : how much more
// open, 0 to 1), --light 90:0.8@30 (from year 30; may be repeated), --set stem.leanPart=0.5 (may be repeated),
// --context open, stand, edge or released (neighbours as `check` has them, scripts/grow/contexts.ts),
// --neighbours 0.85 (they take that part of the light, all round and all its life), --neighbours 0.85:90 (on the half round
// 90 degrees), --neighbours 0.85:90/120@20-50 (120 degrees wide, year 20 to 50; may be repeated),
// --limb-break 30:3 (the three thickest limbs, year 30), --limb-break 30:3:90 (on that side),
// --top-break 40:2 (the top 2 m, year 40), --top-break 40:2:3 (three branches take its place),
// --weather 5 (every tree has the same good and bad years), --bare (stems without branches), --name <folder under
// out/grow>.
// try: --vary name=low..high, or name=a,b,c (may be repeated: one number is varied at a time), --steps 3. Besides the
// profile's inputs: site.index and light.asymmetry.
// sheet: --first 1 (the first seed), --seeds 3,7 (these seeds), --right 0 (the compass angle to the right), --from 0
// --to 3 (the heights shown, metres), --wide 0.8 (the width shown of each tree, metres), --above (that part from
// straight above; needs --wide), --no-needles, --px 1400.
// check: no options. 20 seeds of its own in every context at 40, 70 and 120 years, against the profile's targets.
// recipe: --seeds 100 (trial seeds from 1), --judge (the seeds kept for judging, 1001 to 1100, when the settings are
// frozen). sheet of a recipe draws the trees that keep every promise: --count, --first, --all (the others too), and the
// options for the view.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus } from 'node:os';
import path from 'node:path';
import { growAges, SIMULATOR_VERSION, withoutBranches } from '../packages/trees/simulator/grow';
import { overrideFault, type Profile } from '../packages/trees/simulator/profile';
import { profile } from '../packages/trees/simulator/profiles';
import type { Neighbours } from '../packages/trees/simulator/light';
import type { SideLight, TreeSettings } from '../packages/trees/simulator/settings';
import type { Damage } from '../packages/trees/simulator/shedding';
import { siteNote, type Hagglund } from '../packages/trees/simulator/site';
import { species } from '../packages/trees/species';
import { CHECK_SEEDS, rowKey, runCheck, type Baseline } from './grow/check';
import { STANDS, type StandName } from './grow/contexts';
import { measure, quantile, thickestLimb, woodTowards, type Measures } from './grow/measure';
import { growAll } from './grow/pool';
import { judge, readRecipe, recipeSide, recipeTree } from './grow/recipe';
import { drawSheet, type SheetTree } from './grow/sheet';
import { writePng } from './textures/image';

/** Recipes are judged on these seeds, so no trial may use them. */
const RESERVED = [1001, 1100] as const;
const OUT = path.join(import.meta.dir, '../out/grow');
const COMMON = ['site', 'planted', 'context', 'neighbours', 'limb-break', 'top-break', 'light', 'set', 'weather', 'bare', 'name'];
/** Options without a value. */
const FLAGS = ['planted', 'bare', 'above', 'no-needles', 'judge', 'all'];
const VIEW = ['right', 'from', 'to', 'wide', 'above', 'no-needles', 'px'];
const OPTIONS: Record<string, string[]> = {
    try: [...COMMON, 'age', 'seeds', 'vary', 'steps'],
    sheet: [...COMMON, 'age', 'ages', 'count', 'first', 'seeds', ...VIEW],
    check: ['name'], recipe: ['seeds', 'judge', 'name'], recipeSheet: ['count', 'first', 'all', 'name', ...VIEW],
};

export type Options = Record<string, string[]>;

export function readOptions(command: string, args: string[]): Options {
    const out: Options = {};
    for (let i = 0; i < args.length; i++) {
        const name = args[i]!.startsWith('--') ? args[i]!.slice(2) : '';
        if (!OPTIONS[command]!.includes(name)) throw Error(`'${args[i]}' is not an option of ${command} (${OPTIONS[command]!.map(o => `--${o}`).join(' ')})`);
        const next = FLAGS.includes(name) ? 'yes' : args[++i];
        if (next === undefined || next.startsWith('--')) throw Error(`--${name} needs a value`);
        (out[name] ??= []).push(next);
    }
    return out;
}

const number = (text: string, what: string): number => {
    const x = Number(text);
    if (text.trim() === '' || !Number.isFinite(x)) throw Error(`${what}: '${text}' is not a number`);
    return x;
};
const one = (o: Options, name: string, fallback: number): number => o[name] ? number(o[name]!.at(-1)!, `--${name}`) : fallback;
const whole = (x: number, what: string): number => { if (!Number.isInteger(x) || x < 1) throw Error(`${what}: ${x} is not a whole number of 1 or more`); return x; };

/** name=x pairs. */
const pair = (text: string, what: string): [string, string] => {
    const at = text.indexOf('=');
    if (at < 1) throw Error(`${what} '${text}' is not name=value`);
    return [text.slice(0, at), text.slice(at + 1)];
};

const shape = (text: string, name: string, form: RegExp, says: string): RegExpExecArray => {
    const m = form.exec(text);
    if (!m) throw Error(`--${name} '${text}' is not ${says}`);
    return m;
};

function readNeighbours(o: Options): Neighbours[] {
    const name = o.context?.at(-1);
    if (name !== undefined && !Object.hasOwn(STANDS, name)) throw Error(`--context '${name}' is not one of ${Object.keys(STANDS).join(', ')}`);
    const fixed: Partial<TreeSettings> = name === undefined ? {} : STANDS[name as StandName];
    return [...fixed.neighbours ?? [], ...(o.neighbours ?? []).map((text): Neighbours => {
        const m = shape(text, 'neighbours', /^([\d.]+)(?::(-?[\d.]+)(?:\/([\d.]+))?)?(?:@(\d+)(?:-(\d+))?)?$/, '<shade 0 to 1>, with :<degrees>, /<width> and @<from>-<to year> after it or not');
        if (!(Number(m[1]) <= 1)) throw Error(`--neighbours '${text}': the shade ${m[1]} is outside 0 to 1`);
        return {
            fromYear: Math.max(1, Number(m[4] ?? 1)), ...(m[5] ? { toYear: Number(m[5]) } : {}), shade: Number(m[1]),
            ...(m[2] ? { towardsDeg: Number(m[2]) } : {}), ...(m[3] ? { widthDeg: Number(m[3]) } : {}),
        };
    })];
}

function readDamage(o: Options): Damage[] {
    return [
        ...(o['limb-break'] ?? []).map((text): Damage => {
            const m = shape(text, 'limb-break', /^(\d+):(\d+)(?::(-?[\d.]+))?$/, '<year>:<limbs>, with :<degrees> after it or not');
            return { type: 'limb_break', year: Number(m[1]), count: Number(m[2]), ...(m[3] ? { towardsDeg: Number(m[3]) } : {}) };
        }),
        ...(o['top-break'] ?? []).map((text): Damage => {
            const m = shape(text, 'top-break', /^(\d+):([\d.]+)(?::(\d+))?$/, '<year>:<metres>, with :<new tops> after it or not');
            return { type: 'top_break', year: Number(m[1]), lostM: Number(m[2]), ...(m[3] ? { tops: Number(m[3]) } : {}) };
        }),
    ];
}

/** The settings every tree of a run shares. */
export function readTree(o: Options): Omit<TreeSettings, 'seed'> & { site: Hagglund } {
    const light = (o.light ?? []).map((text): SideLight => {
        const m = /^(-?[\d.]+):([\d.]+)(?:@(\d+))?$/.exec(text);
        if (!m) throw Error(`--light '${text}' is not <degrees>:<0 to 1>, with @<year> after it or not`);
        const asymmetry = Number(m[2]);
        if (!(asymmetry <= 1)) throw Error(`--light '${text}': ${m[2]} is outside 0 to 1`);
        return { towardsDeg: Number(m[1]), asymmetry, fromYear: m[3] ? Number(m[3]) : 1 };
    }).sort((a, b) => a.fromYear - b.fromYear);
    const neighbours = readNeighbours(o), damage = readDamage(o);
    return {
        site: { curve: 'hagglund-1974-pine', index: one(o, 'site', 24), regeneration: o.planted ? 'planted' : 'natural' },
        ...(light.length ? { light } : {}),
        ...(neighbours.length ? { neighbours } : {}),
        ...(damage.length ? { damage } : {}),
        ...(o.weather ? { weather: one(o, 'weather', 0) } : {}),
        ...(o.set ? { inputs: Object.fromEntries(o.set.map(s => { const [name, x] = pair(s, '--set'); return [name, number(x, name)]; })) } : {}),
    };
}

/** One number changed: 'stem.leanPart' = 0.4. */
export interface Trial { name: string; value: number }

/** The trials of one --vary: the numbers listed, or `steps` of them from low to high. Refused outside the profile's range. */
export function readVary(text: string, steps: number, p: Profile): Trial[] {
    const [name, spec] = pair(text, '--vary'), ends = spec.split('..');
    const values = ends.length === 2 ? Array.from({ length: steps }, (_, i) => {
        const [low, high] = ends.map(e => number(e, name)) as [number, number];
        return +(steps === 1 ? low : low + (high - low) * i / (steps - 1)).toFixed(6);
    }) : spec.split(',').map(v => number(v, name));
    if (name !== 'site.index' && name !== 'light.asymmetry') {
        const faults = values.map(v => overrideFault(p.growth, name, v)).filter(f => f !== undefined);
        if (faults.length) throw Error(`--vary ${text}:\n${faults.map(f => `- ${f}`).join('\n')}`);
    } else if (name === 'light.asymmetry' && values.some(v => v < 0 || v > 1)) throw Error(`--vary ${text}: light.asymmetry is 0 to 1`);
    return values.map(value => ({ name, value }));
}

export function withTrial(tree: Omit<TreeSettings, 'seed'> & { site: Hagglund }, trial: Trial | undefined): Omit<TreeSettings, 'seed'> {
    if (!trial) return tree;
    if (trial.name === 'site.index') return { ...tree, site: { ...tree.site, index: trial.value } };
    if (trial.name === 'light.asymmetry') return { ...tree, light: (tree.light ?? [{ fromYear: 1, towardsDeg: 0, asymmetry: 0 }]).map(l => ({ ...l, asymmetry: trial.value })) };
    return { ...tree, inputs: { ...tree.inputs, [trial.name]: trial.value } };
}

function trialSeeds(first: number, count: number): number[] {
    const seeds = Array.from({ length: whole(count, 'the number of seeds') }, (_, i) => first + i);
    refuseReserved(seeds);
    return seeds;
}
function refuseReserved(seeds: number[]): void {
    for (const [[low, high], use] of [[RESERVED, 'judging recipes'], [CHECK_SEEDS, 'check']] as const) {
        const taken = seeds.find(s => s >= low && s <= high);
        if (taken !== undefined) throw Error(`Seed ${taken}: ${low} to ${high} are kept for ${use}`);
    }
}

const short = (x: number): string => x === 0 ? '0' : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : Math.abs(x) >= 0.1 ? x.toFixed(2) : x.toPrecision(2);
/** A compass angle has no median. */
const SPREAD_SKIP = new Set(['topTowardsDeg', 'heavyDeg']);

async function runTry(id: string, p: Profile, o: Options): Promise<void> {
    const age = whole(one(o, 'age', 70), '--age'), seeds = trialSeeds(1, one(o, 'seeds', 100)), steps = whole(one(o, 'steps', 3), '--steps'), tree = readTree(o);
    const trials: (Trial | undefined)[] = [undefined, ...(o.vary ?? []).flatMap(v => readVary(v, steps, p))];
    const name = o.name?.at(-1) ?? `${id}-${age}`, dir = folder(name), label = (t: Trial | undefined): string => t ? `${t.name}=${t.value}` : 'profile';
    const done = await growAll(trials.flatMap(trial => seeds.map(seed => ({ growth: p.growth, tree: { ...withTrial(tree, trial), seed }, ages: [age] }))));
    const runs = trials.map((_, i) => seeds.map((seed, k) => ({ seed, ...done[i * seeds.length + k]!.ages[0]! })));
    const perTree = quantile(done.map(d => d.ms), 0.5);

    const columns = Object.keys(runs[0]![0]!.measures), inputs = Object.keys(runs[0]![0]!.inputs);
    const rows = runs.flatMap((run, i) => run.map(r => [label(trials[i]), r.seed, age, ...columns.map(c => +r.measures[c]!.toPrecision(7)), ...inputs.map(c => r.inputs[c]!)].join(',')));
    writeFileSync(path.join(dir, 'trees.csv'), `${['setting', 'seed', 'age', ...columns, ...inputs].join(',')}\n${rows.join('\n')}\n`);
    writeFileSync(path.join(dir, 'run.json'), `${JSON.stringify({ ...identity(id, p), age, seeds: [seeds[0], seeds.at(-1)], tree, trials: trials.filter(t => t), command: process.argv.slice(2).join(' ') }, null, 2)}\n`);

    console.log(`${id}, ${age} years, seeds ${seeds[0]} to ${seeds.at(-1)}: median (10 % to 90 %). ${perTree.toFixed(0)} ms a tree.`);
    const note = siteNote(tree.site, age);
    if (note) console.log(`Note: ${note}.`);
    console.table(Object.fromEntries(columns.filter(c => !SPREAD_SKIP.has(c)).map(c => [c, Object.fromEntries(runs.map((run, i) => {
        const xs = run.map(r => r.measures[c]!);
        return [label(trials[i]), `${short(quantile(xs, 0.5))} (${short(quantile(xs, 0.1))} to ${short(quantile(xs, 0.9))})`];
    }))])));
    if (runs.length > 1) {
        console.log('The same seed with the setting and with the profile: the median change, and how many of the trees grew.');
        console.table(Object.fromEntries(columns.filter(c => !SPREAD_SKIP.has(c)).map(c => [c, Object.fromEntries(runs.slice(1).map((run, i) => {
            const change = run.map((r, k) => r.measures[c]! - runs[0]![k]!.measures[c]!), up = change.filter(d => d > 1e-9).length;
            return [label(trials[i + 1]), `${quantile(change, 0.5) > 0 ? '+' : ''}${short(quantile(change, 0.5))} (${up} of ${change.length})`];
        }))])));
    }
    console.log(path.relative(process.cwd(), path.join(dir, 'trees.csv')));
}

function runSheet(id: string, p: Profile, o: Options): void {
    const ages = (o.ages?.at(-1) ?? o.age?.at(-1) ?? '70').split(',').map(a => whole(number(a, '--ages'), '--ages')), tree = readTree(o);
    const seeds = o.seeds ? o.seeds.at(-1)!.split(',').map(s => whole(number(s, '--seeds'), '--seeds')) : trialSeeds(whole(one(o, 'first', 1), '--first'), one(o, 'count', 12));
    refuseReserved(seeds);
    const grown = seeds.map(seed => growAges(p.growth, { ...tree, seed }, ages));
    const trees = ages.flatMap((_, a) => seeds.map((seed, s) => ({ seed, tree: grown[s]![a]! })));
    for (const age of ages) { const note = siteNote(tree.site, age); if (note) console.log(`Note: ${note}.`); }
    saveSheet(o.name?.at(-1) ?? `${id}-sheet`, id, p, trees, o, { ages, seeds, tree });
}

function saveSheet(name: string, id: string, p: Profile, trees: SheetTree[], o: Options, how: object): void {
    const optional = (name: string): number | undefined => o[name] ? one(o, name, 0) : undefined;
    const pic = drawSheet(p.growth, trees, { rightDeg: optional('right'), fromM: optional('from'), toM: optional('to'), px: optional('px'), wideM: optional('wide'), above: o.above !== undefined, needles: !o['no-needles'] });
    const dir = folder(name), file = path.join(dir, 'sheet.png');
    writePng(file, pic);
    writeFileSync(path.join(dir, 'run.json'), `${JSON.stringify({ ...identity(id, p), ...how, command: process.argv.slice(2).join(' '), trees: trees.map(t => ({ seed: t.seed, age: t.tree.age, ...roundAll(measure(t.tree)), inputs: t.tree.inputs })) }, null, 2)}\n`);
    console.log(`${path.relative(process.cwd(), file)} (${pic.w} x ${pic.h})`);
}

/** A recipe's trees side by side: those that keep every promise, or every tree with --all. */
function runRecipeSheet(id: string, o: Options): void {
    const recipe = readRecipe(id), p = profile(recipe.species), side = recipeSide(recipe), count = whole(one(o, 'count', 12), '--count'), first = whole(one(o, 'first', 1), '--first'), trees: SheetTree[] = [], most = o.all ? count : count * 10;
    let grown = 0;
    for (let seed = first; trees.length < count && grown < most; seed++, grown++) {
        refuseReserved([seed]);
        const { tree, age } = recipeTree(recipe, seed), t = growAges(p.growth, tree, [age])[0]!;
        if (o.all || Object.values(judge(recipe, { thickest: thickestLimb(t), ...(side === undefined ? {} : { woodTowards: woodTowards(t, side) }) })).every(Boolean)) trees.push({ seed, tree: t });
    }
    if (!trees.length) throw Error(`None of seeds ${first} to ${first + grown - 1} keeps every promise of ${id}. 'recipe ${id}' shows which ones fail, and --all draws the trees`);
    if (trees.length < count) console.log(`${trees.length} of seeds ${first} to ${first + grown - 1} keep every promise.`);
    saveSheet(o.name?.at(-1) ?? `${id.replace('/', '-')}-sheet`, id, p, trees, o, { recipe, seeds: trees.map(t => t.seed) });
}

async function runRecipe(id: string, o: Options): Promise<void> {
    const recipe = readRecipe(id), p = profile(recipe.species), side = recipeSide(recipe), [from, to] = recipe.hitRate.evaluationSeeds;
    if (o.judge && o.seeds) throw Error('--judge has its own seeds');
    const seeds = o.judge ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : trialSeeds(1, one(o, 'seeds', 100));
    const cases = seeds.map(seed => recipeTree(recipe, seed));
    const done = await growAll(cases.map(({ tree, age }) => ({ growth: p.growth, tree, ages: [age], ...(side === undefined ? {} : { towardsDeg: side }) })));
    const rows = done.map((d, i) => ({ seed: seeds[i]!, ...cases[i]!, kept: judge(recipe, d.ages[0]!), thickest: d.ages[0]!.thickest, woodTowards: d.ages[0]!.woodTowards, faults: d.ages[0]!.faults }));
    const hits = rows.filter(r => Object.values(r.kept).every(Boolean)), name = o.name?.at(-1) ?? id.replace('/', '-'), dir = folder(name);
    writeFileSync(path.join(dir, 'recipe.json'), `${JSON.stringify({ ...identity(recipe.species, p), recipe, judged: !!o.judge, hits: hits.map(r => r.seed), trees: rows }, null, 2)}\n`);
    console.log(`${id}, ${o.judge ? 'the judging' : 'trial'} seeds ${seeds[0]} to ${seeds.at(-1)}. Trees that keep each promise:`);
    for (const promise of Object.keys(rows[0]!.kept)) console.log(`  ${String(rows.filter(r => r.kept[promise]).length).padStart(4)}  ${promise}`);
    console.log(`  ${String(hits.length).padStart(4)}  all of them: ${(100 * hits.length / rows.length).toFixed(0)} %, where the recipe wants ${recipe.hitRate.min * 100} %${hits.length ? `. Seeds ${hits.slice(0, 12).map(r => r.seed).join(', ')}${hits.length > 12 ? ' ...' : ''}` : ''}`);
    const limbless = rows.filter(r => !r.thickest).length, broken = rows.filter(r => r.faults.length);
    if (limbless) console.log(`  ${String(limbless).padStart(4)}  have no living limb`);
    for (const r of broken) console.log(`  seed ${r.seed} is not sound: ${r.faults.join('; ')}`);
    console.log(path.relative(process.cwd(), path.join(dir, 'recipe.json')));
    if (broken.length) process.exitCode = 1;
}

const BASELINES = path.join(import.meta.dir, 'grow/baselines');

async function runChecks(id: string, p: Profile, o: Options): Promise<void> {
    const file = path.join(BASELINES, `${id}.json`), baseline = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Baseline : {};
    const { report, ...how } = await runCheck(p, baseline), dir = folder(o.name?.at(-1) ?? `${id}-check`);
    const span = (r: readonly [number | null, number | null]): string => r[0] === null ? `at most ${r[1]}` : r[1] === null ? `at least ${r[0]}` : `${r[0]} to ${r[1]}`;
    console.log(`${id}, seeds ${how.seeds[0]} to ${how.seeds.at(-1)} in each context: the median of the trees, and the lowest and highest with their seeds.`);
    console.table(report.rows.filter(r => r.range || r.median !== undefined).map(r => ({
        measure: r.target, context: r.context, age: r.age, median: r.median === undefined ? '' : short(r.median), lowest: r.low ? `${short(r.low.x)} (${r.low.seed})` : '', highest: r.high ? `${short(r.high.x)} (${r.high.seed})` : '',
        range: r.range ? `${span(r.range)}${r.approved ? ', approved' : ''}` : '', result: r.why ?? r.verdict,
    })));
    console.log('First-order branches still alive, by the age of their whorl, and exp(-0.015 x age) (Mä97) at the same ages:');
    for (const context of Object.keys(how.contexts)) for (const age of new Set(report.survival.map(s => s.age))) console.log(`  ${context.padEnd(9)}${String(age).padStart(4)} y  ${report.survival.filter(s => s.context === context && s.age === age).map(s => `${s.whorlAge.split('-')[0]}: ${(100 * s.living).toFixed(0)}/${(100 * s.curve).toFixed(0)}`).join('  ')}`);
    if (report.forks.length) console.log(`Thickest limb over a third of the stem, ${report.forks.length} cases:\n  ${report.forks.join('\n  ')}`);
    console.log(`Time for a tree to ${Math.max(...report.rows.map(r => r.age))} years, ${Math.max(1, availableParallelism() - 1)} at a time: ${Object.entries(report.timing).map(([c, t]) => `${c} ${short(t.medianMs)} ms (slowest ${short(t.slowestMs)}, seed ${t.seed})`).join(', ')}. ${cpus()[0]?.model}, Bun ${Bun.version}.`);
    writeFileSync(path.join(dir, 'check.json'), `${JSON.stringify({ ...identity(id, p), ...how, ...report }, null, 2)}\n`);
    // what a baseline file holds, for Marcus to approve
    writeFileSync(path.join(dir, 'medians.json'), `${JSON.stringify(Object.fromEntries(report.rows.filter(r => r.approved && r.median !== undefined).map(r => [rowKey(r), +r.median!.toPrecision(4)])), null, 2)}\n`);
    console.log(path.relative(process.cwd(), path.join(dir, 'check.json')));
    if (report.blocks.length) { console.log(`Blocks a commit:\n${report.blocks.map(b => `- ${b}`).join('\n')}`); process.exitCode = 1; } else console.log('Nothing blocks a commit: the trees are sound, and every approved range holds.');
}

const roundAll = (m: Measures): Measures => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, +v.toPrecision(4)]));
/** What grew the trees: enough to grow them again, and to see that they would not be the same. */
const identity = (id: string, p: Profile) => ({ species: id, profile: p.id, profileHash: Bun.hash(JSON.stringify(p.growth)).toString(16), simulator: SIMULATOR_VERSION });

function folder(name: string): string {
    if (!/^[\w.-]+$/.test(name) || /^\.+$/.test(name)) throw Error(`--name '${name}' is not a plain folder name`);
    const dir = path.join(OUT, name);
    mkdirSync(dir, { recursive: true });
    return dir;
}

if (import.meta.main) {
    const [command, id, ...rest] = process.argv.slice(2);
    try {
        if (!command || !['try', 'sheet', 'check', 'recipe'].includes(command) || !id) throw Error('bun run grow -- try | sheet | check <species> [options], or recipe | sheet <species>/<recipe> [options]   (scripts/grow.ts lists the options)');
        if (command === 'recipe') await runRecipe(id, readOptions('recipe', rest));
        else if (command === 'sheet' && id.includes('/')) runRecipeSheet(id, readOptions('recipeSheet', rest));
        else {
            const name = species(id).profile;
            if (!name) throw Error(`The species '${id}' has no profile, so the simulator cannot grow it`);
            const o = readOptions(command, rest), p = profile(name);
            if (command === 'check') await runChecks(id, p, o);
            else await (command === 'try' ? runTry : runSheet)(id, o.bare ? { ...p, growth: withoutBranches(p.growth) } : p, o);
        }
    } catch (e) { console.error((e as Error).message); process.exit(1); }
}
