// Trees from the simulator, many at a time, to learn which settings give which tree (docs/tree-simulator.md, "The
// experiment tool"). Runs in Bun, without Unity.
//
//   bun run grow -- try pine --age 70 --seeds 100 --vary stem.leanPart=0.2..0.6
//   bun run grow -- sheet pine --ages 20,70,140 --count 4
//
// Both: --site 24 (site index, metres at 100 years), --planted, --light 90:0.8 (the open side in degrees : how much more
// open, 0 to 1), --light 90:0.8@30 (from year 30; may be repeated), --set stem.leanPart=0.5 (may be repeated),
// --weather 5 (every tree has the same good and bad years), --bare (stems without branches), --name <folder under
// out/grow>.
// try: --vary name=low..high, or name=a,b,c (may be repeated: one number is varied at a time), --steps 3. Besides the
// profile's inputs: site.index and light.asymmetry.
// sheet: --first 1 (the first seed), --seeds 3,7 (these seeds), --right 0 (the compass angle to the right), --from 0
// --to 3 (the heights shown, metres), --wide 0.8 (the width shown of each tree, metres), --above (that part from
// straight above; needs --wide), --no-needles, --px 1400.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { growAges, SIMULATOR_VERSION, withoutBranches } from '../packages/trees/simulator/grow';
import { overrideFault, type Profile } from '../packages/trees/simulator/profile';
import { profile } from '../packages/trees/simulator/profiles';
import type { SideLight, TreeSettings } from '../packages/trees/simulator/settings';
import { siteNote, type Hagglund } from '../packages/trees/simulator/site';
import { species } from '../packages/trees/species';
import { measure, quantile, type Measures } from './grow/measure';
import { drawSheet } from './grow/sheet';
import { writePng } from './textures/image';

/** Recipes are judged on these seeds, so no trial may use them. */
const RESERVED = [1001, 1100] as const;
const OUT = path.join(import.meta.dir, '../out/grow');
const COMMON = ['site', 'planted', 'light', 'set', 'weather', 'bare', 'name'];
/** Options without a value. */
const FLAGS = ['planted', 'bare', 'above', 'no-needles'];
const OPTIONS: Record<string, string[]> = { try: [...COMMON, 'age', 'seeds', 'vary', 'steps'], sheet: [...COMMON, 'age', 'ages', 'count', 'first', 'seeds', 'right', 'from', 'to', 'wide', 'above', 'no-needles', 'px'] };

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

/** The settings every tree of a run shares. */
export function readTree(o: Options): Omit<TreeSettings, 'seed'> & { site: Hagglund } {
    const light = (o.light ?? []).map((text): SideLight => {
        const m = /^(-?[\d.]+):([\d.]+)(?:@(\d+))?$/.exec(text);
        if (!m) throw Error(`--light '${text}' is not <degrees>:<0 to 1>, with @<year> after it or not`);
        const asymmetry = Number(m[2]);
        if (!(asymmetry <= 1)) throw Error(`--light '${text}': ${m[2]} is outside 0 to 1`);
        return { towardsDeg: Number(m[1]), asymmetry, fromYear: m[3] ? Number(m[3]) : 1 };
    }).sort((a, b) => a.fromYear - b.fromYear);
    return {
        site: { curve: 'hagglund-1974-pine', index: one(o, 'site', 24), regeneration: o.planted ? 'planted' : 'natural' },
        ...(light.length ? { light } : {}),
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
    const taken = seeds.find(s => s >= RESERVED[0] && s <= RESERVED[1]);
    if (taken !== undefined) throw Error(`Seed ${taken}: ${RESERVED[0]} to ${RESERVED[1]} are kept for judging recipes`);
}

const short = (x: number): string => x === 0 ? '0' : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : Math.abs(x) >= 0.1 ? x.toFixed(2) : x.toPrecision(2);
/** A compass angle has no median. */
const SPREAD_SKIP = new Set(['topTowardsDeg']);

function runTry(id: string, p: Profile, o: Options): void {
    const age = whole(one(o, 'age', 70), '--age'), seeds = trialSeeds(1, one(o, 'seeds', 100)), steps = whole(one(o, 'steps', 3), '--steps'), tree = readTree(o);
    const trials: (Trial | undefined)[] = [undefined, ...(o.vary ?? []).flatMap(v => readVary(v, steps, p))];
    const name = o.name?.at(-1) ?? `${id}-${age}`, dir = folder(name), label = (t: Trial | undefined): string => t ? `${t.name}=${t.value}` : 'profile';
    const start = performance.now();
    const runs = trials.map(trial => seeds.map(seed => {
        const grown = growAges(p.growth, { ...withTrial(tree, trial), seed }, [age])[0]!;
        return { seed, measures: measure(grown), inputs: grown.inputs };
    }));
    const perTree = (performance.now() - start) / (trials.length * seeds.length);

    const columns = Object.keys(runs[0]![0]!.measures), inputs = Object.keys(runs[0]![0]!.inputs);
    const rows = runs.flatMap((run, i) => run.map(r => [label(trials[i]), r.seed, age, ...columns.map(c => +r.measures[c]!.toPrecision(7)), ...inputs.map(c => r.inputs[c]!)].join(',')));
    writeFileSync(path.join(dir, 'trees.csv'), `${['setting', 'seed', 'age', ...columns, ...inputs].join(',')}\n${rows.join('\n')}\n`);
    writeFileSync(path.join(dir, 'run.json'), `${JSON.stringify({ ...identity(id, p), age, seeds: [seeds[0], seeds.at(-1)], tree, trials: trials.filter(t => t), command: process.argv.slice(2).join(' ') }, null, 2)}\n`);

    console.log(`${id}, ${age} years, seeds ${seeds[0]} to ${seeds.at(-1)}: median (10 % to 90 %). ${perTree.toFixed(2)} ms a tree.`);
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
    const optional = (name: string): number | undefined => o[name] ? one(o, name, 0) : undefined;
    const pic = drawSheet(p.growth, trees, { rightDeg: optional('right'), fromM: optional('from'), toM: optional('to'), px: optional('px'), wideM: optional('wide'), above: o.above !== undefined, needles: !o['no-needles'] });
    const dir = folder(o.name?.at(-1) ?? `${id}-sheet`), file = path.join(dir, 'sheet.png');
    writePng(file, pic);
    writeFileSync(path.join(dir, 'run.json'), `${JSON.stringify({ ...identity(id, p), ages, seeds, tree, command: process.argv.slice(2).join(' '), trees: trees.map(t => ({ seed: t.seed, age: t.tree.age, ...roundAll(measure(t.tree)), inputs: t.tree.inputs })) }, null, 2)}\n`);
    for (const age of ages) { const note = siteNote(tree.site, age); if (note) console.log(`Note: ${note}.`); }
    console.log(`${path.relative(process.cwd(), file)} (${pic.w} x ${pic.h})`);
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
        if ((command !== 'try' && command !== 'sheet') || !id) throw Error('bun run grow -- try <species> [options] | sheet <species> [options]   (scripts/grow.ts lists the options)');
        const name = species(id).profile;
        if (!name) throw Error(`The species '${id}' has no profile, so the simulator cannot grow it`);
        const o = readOptions(command, rest), p = profile(name);
        (command === 'try' ? runTry : runSheet)(id, o.bare ? { ...p, growth: withoutBranches(p.growth) } : p, o);
    } catch (e) { console.error((e as Error).message); process.exit(1); }
}
