// A species' profile (profiles/<species>.json) laid over its category (profiles/categories/<category>.json), checked.
// The format and its reasons: docs/tree-simulator.md, "Species are configuration" and "The profile holds the numbers".
//
// The result keeps two things apart. `growth` is what the simulator reads: mechanisms and inputs, with no species in it,
// so a profile under another name grows the same tree. `targets` are what the checks read; the simulator never gets them.
import { isMechanism, MECHANISMS, unitLimits, unitOf, type Mechanism } from './inputs';

export type Range = readonly [number, number];

/** One number the tree grows by. */
export interface Input {
    /** The default. Without it each tree draws its own number from `range`. */
    value?: number;
    /** The bounds of every other value: a preset's, a recipe's, an experiment's. */
    range?: Range;
    /** Standard deviation between branches. A tree can override it as `<name>.sd`. */
    sd?: number;
    /** 'whorl': `range` bounds the number at each whorl, and the bud rule sets it there. */
    scope?: 'whorl';
    /** 'E' (estimate), 'S:<key>' (read in the source) or 's:<key>' (seen in an excerpt of it); keys: profiles/sources.json. */
    src: string;
}

export const CONTEXTS = ['open', 'stand', 'edge'] as const;
export interface Target {
    context: typeof CONTEXTS[number];
    /** Holds only when the trees' median diameter at 1.3 m is in this range, centimetres: from the first number, below the
     *  second. A context may have several such targets side by side. */
    dbhCm?: Range;
    /** A measured number to compare with, and its own source mark. */
    reference?: { value: number; src: string };
    /** null: no limit at that end. */
    range: readonly [number | null, number | null];
    /** The source mark of `range`. */
    src: string;
    /** The day Marcus approved `range`, YYYY-MM-DD. Without it the range is a proposal and blocks nothing. */
    approved?: string;
}

export interface GrowthSettings { mechanisms: Mechanism[]; inputs: Record<string, Input> }
export interface Profile { id: string; category: string; growth: GrowthSettings; targets: Record<string, Target[]> }

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Category and species merged into one checked profile. Throws one error that lists every fault found. */
export function loadProfile(species: unknown, category: unknown, sources: Record<string, unknown>): Profile {
    const faults: string[] = [];
    const fail = (what: string): void => { faults.push(what); };
    const object = (x: unknown, what: string): Json => {
        if (x === undefined) return {};
        if (isObject(x)) return x;
        fail(`${what} is not an object`);
        return {};
    };
    const knownKeys = (o: Json, known: string[], what: string): void => {
        for (const k of Object.keys(o)) if (!known.includes(k)) fail(`${what}: unknown field '${k}'`);
    };
    const checkSource = (src: unknown, what: string): void => {
        if (src === undefined) return fail(`${what}: no source mark`);
        const mark = typeof src === 'string' ? /^(?:E|[Ss]:(.+))$/.exec(src) : null;
        if (!mark) return fail(`${what}: the source mark ${JSON.stringify(src)} is not E, S:<key> or s:<key>`);
        if (mark[1] !== undefined && !Object.hasOwn(sources, mark[1])) fail(`${what}: the source '${mark[1]}' is not in sources.json`);
    };
    /** True when the range is two numbers in order. */
    const checkRange = (range: unknown, what: string): range is Range => {
        const [low, high] = Array.isArray(range) && range.length === 2 ? range as unknown[] : [];
        if (!isNumber(low) || !isNumber(high)) { fail(`${what}: the range is not two numbers`); return false; }
        if (low > high) { fail(`${what}: the range ${low} to ${high} is reversed`); return false; }
        return true;
    };

    const sp = object(species, 'the species'), cat = object(category, 'the category');
    const id = typeof sp.id === 'string' && sp.id ? sp.id : (fail('the species has no id'), '?');
    knownKeys(sp, ['id', 'category', 'inputs', 'targets'], 'the species');
    knownKeys(cat, ['id', 'mechanisms', 'inputs'], 'the category');
    if (sp.category !== cat.id) fail(`the species names the category '${sp.category}', the category is '${cat.id}'`);

    const mechanisms: Mechanism[] = [];
    for (const m of Array.isArray(cat.mechanisms) ? cat.mechanisms : (fail('the category has no list of mechanisms'), [])) {
        if (typeof m === 'string' && isMechanism(m)) mechanisms.push(m);
        else fail(`the category enables '${m}', which the simulator does not have`);
    }

    // a species' entry replaces the category's whole entry: a range never stays behind with another value's source
    const inputs: Record<string, Input> = {};
    for (const [name, entry] of Object.entries({ ...object(cat.inputs, 'the category\'s inputs'), ...object(sp.inputs, 'the species\' inputs') })) {
        const unit = unitOf(name);
        if (!unit) { fail(`${name}: no mechanism has this input`); continue; }
        if (!isObject(entry)) { fail(`${name}: the input is not an object`); continue; }
        if ('approved' in entry) fail(`${name}: an input cannot be approved, only a target's range can`);
        knownKeys(entry, ['value', 'range', 'sd', 'scope', 'src', 'approved'], name);
        checkSource(entry.src, name);
        if (entry.value === undefined && entry.range === undefined) fail(`${name}: neither a value nor a range`);
        const limits = unitLimits(unit);
        const checkNumber = (x: number, what: string): void => {
            if (x < limits.min || x > limits.max) fail(`${name}: ${what} ${x} is outside ${limits.min} to ${limits.max} (${unit})`);
            if (limits.whole && !Number.isInteger(x)) fail(`${name}: ${what} ${x} is not a whole number (${unit})`);
        };
        const ranged = entry.range !== undefined && checkRange(entry.range, name) ? entry.range : undefined;
        if (ranged) for (const x of ranged) checkNumber(x, 'the range\'s');
        if (entry.value !== undefined) {
            if (!isNumber(entry.value)) fail(`${name}: the value is not a number`);
            else {
                checkNumber(entry.value, 'the value');
                if (ranged && (entry.value < ranged[0] || entry.value > ranged[1])) fail(`${name}: the value ${entry.value} is outside its range ${ranged[0]} to ${ranged[1]}`);
            }
        }
        if (entry.sd !== undefined && !(isNumber(entry.sd) && entry.sd >= 0)) fail(`${name}: sd is not a number of 0 or more`);
        if (entry.scope !== undefined) {
            if (entry.scope !== 'whorl') fail(`${name}: the scope '${entry.scope}' is not 'whorl'`);
            else if (!ranged) fail(`${name}: the scope 'whorl' needs a range`);
        }
        inputs[name] = entry as unknown as Input;
    }
    for (const m of mechanisms) for (const name of Object.keys(MECHANISMS[m])) if (!Object.hasOwn(inputs, name)) fail(`${name}: missing, and the mechanism '${m}' is on`);

    const targets: Record<string, Target[]> = {};
    for (const [name, list] of Object.entries(object(sp.targets, 'the targets'))) {
        if (!Array.isArray(list)) { fail(`target ${name}: not a list`); continue; }
        for (const t of list) {
            if (!isObject(t)) { fail(`target ${name}: an entry is not an object`); continue; }
            const what = `target ${name} (${t.context})`;
            knownKeys(t, ['context', 'dbhCm', 'reference', 'range', 'src', 'approved'], what);
            if (!(CONTEXTS as readonly unknown[]).includes(t.context)) fail(`${what}: the context is not one of ${CONTEXTS.join(', ')}`);
            if (t.dbhCm !== undefined) checkRange(t.dbhCm, `${what}: dbhCm`);
            const ends = Array.isArray(t.range) && t.range.length === 2 ? t.range as unknown[] : [];
            if (ends.filter(x => x === null).length === 1) { if (!ends.some(isNumber)) fail(`${what}: the range is not two numbers`); }
            else checkRange(t.range, what);
            checkSource(t.src, what);
            if (t.reference !== undefined) {
                const ref = object(t.reference, `${what}: the reference`);
                if (!isNumber(ref.value)) fail(`${what}: the reference has no number`);
                checkSource(ref.src, `${what}, its reference`);
            }
            if (t.approved !== undefined && !isDay(t.approved)) fail(`${what}: approved is not a date (YYYY-MM-DD)`);
        }
        // two targets that hold for the same trees would leave it to their order which one counts
        const held = (list as Target[]).map(t => ({ context: t.context, from: t.dbhCm?.[0] ?? -Infinity, to: t.dbhCm?.[1] ?? Infinity }));
        held.forEach((a, i) => { if (held.slice(0, i).some(b => b.context === a.context && a.from < b.to && b.from < a.to)) fail(`target ${name} (${a.context}): two entries hold for the same trees`); });
        targets[name] = list as Target[];
    }

    if (faults.length) throw Error(`Profile '${id}':\n${faults.map(f => `- ${f}`).join('\n')}`);
    return { id, category: cat.id as string, growth: { mechanisms, inputs }, targets };
}

function isDay(x: unknown): boolean {
    if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
    const day = new Date(`${x}T00:00:00Z`);
    return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(x);
}

/** Why `value` may not stand in for an input's own, or undefined when it may: outside the input's range, or its unit's.
 *  `<name>.sd` is the spread of an input that has one. */
export function overrideFault(growth: GrowthSettings, name: string, value: number): string | undefined {
    const spread = /^(.+)\.sd$/.exec(name)?.[1];
    if (spread !== undefined) {
        const unit = unitOf(spread);
        if (!unit || growth.inputs[spread]?.sd === undefined) return `${name}: not a spread of this profile`;
        return value >= 0 && value <= unitLimits(unit).max ? undefined : `${name}: ${value} is outside 0 to ${unitLimits(unit).max}`;
    }
    const input = growth.inputs[name], unit = unitOf(name);
    if (!input || !unit) return `${name}: not an input of this profile`;
    const { min, max, whole } = unitLimits(unit), [low, high] = input.range ?? [min, max];
    if (whole && !Number.isInteger(value)) return `${name}: ${value} is not a whole number`;
    return value >= low && value <= high ? undefined : `${name}: ${value} is outside ${low} to ${high}`;
}
