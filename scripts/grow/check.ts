// `check`: the same 20 seeds in each context at 40, 70 and 120 years, measured against the profile's targets
// (docs/tree-simulator.md, "Targets are checked"). A range without Marcus's approval is reported and blocks nothing.
import type { Profile, Target } from '../../packages/trees/simulator/profile';
import type { SiteCurve } from '../../packages/trees/simulator/site';
import { STANDS, type StandName } from './contexts';
import { quantile, standCrownM } from './measure';
import { growAll, type Done, type Summary } from './pool';

/** Kept for this: no trial uses them, so numbers tuned on trials are checked on other trees. */
export const CHECK_SEEDS = [2001, 2020] as const;
export const CHECK_AGES = [40, 70, 120];
const SITE: SiteCurve = { curve: 'hagglund-1974-pine', index: 24, regeneration: 'natural' };
/** An approved median may move this much from its saved one. */
const DRIFT = 0.05;
/** A limb thicker than this part of the stem is reported by itself. */
const FORK = 1 / 3;
/** Mä97: the part of a whorl's branches that is left after a number of years. */
const survival = (years: number): number => Math.exp(-0.015 * years);

/** What a target's name measures. Undefined: the tree has none. */
const MEASURE: Record<string, (s: Summary) => number | undefined> = {
    footWidth: s => s.footWidth,
    crownToStand: s => s.measures.crownM === undefined || !s.measures.dbhCm ? undefined : s.measures.crownM / standCrownM(s.measures.dbhCm),
    liveCrownRatio: s => s.measures.liveCrownRatio,
    limbPart: s => s.measures.limbs ? s.measures.limbPart : undefined,
    lowLimbPart: s => s.measures.lowLimbPart || undefined,
    sapwoodPart: s => s.measures.sapwoodPart,
};
/** Targets that nothing measures yet. */
const LATER: Record<string, string> = { oldLimbDeg: 'limbs do not sag until part 5' };

export interface Row {
    target: string; context: StandName; age: number; range?: Target['range']; approved?: string; trees: number;
    median?: number; low?: { x: number; seed: number }; high?: { x: number; seed: number };
    /** 'not measured' has its reason in `why`. */
    verdict: 'in range' | 'below' | 'above' | 'not measured' | 'no range'; why?: string;
}
export interface Report { rows: Row[]; faults: string[]; survival: { context: StandName; age: number; whorlAge: string; born: number; living: number; curve: number }[]; forks: string[]; timing: Record<string, { medianMs: number; slowestMs: number; seed: number }>; blocks: string[] }
export type Baseline = Record<string, number>;

const within = (x: number, [low, high]: Target['range']): Row['verdict'] => low !== null && x < low ? 'below' : high !== null && x > high ? 'above' : 'in range';
export const rowKey = (r: Pick<Row, 'target' | 'context' | 'age'>): string => `${r.target} ${r.context} ${r.age}`;

export async function runCheck(p: Profile, baseline: Baseline = {}): Promise<{ report: Report; seeds: number[]; contexts: typeof STANDS; site: SiteCurve }> {
    const seeds = Array.from({ length: CHECK_SEEDS[1] - CHECK_SEEDS[0] + 1 }, (_, i) => CHECK_SEEDS[0] + i), names = Object.keys(STANDS) as StandName[];
    const done = await growAll(names.flatMap(name => seeds.map(seed => ({ growth: p.growth, tree: { seed, site: SITE, ...STANDS[name] }, ages: CHECK_AGES }))));
    return { report: report(p, Object.fromEntries(names.map((name, i) => [name, done.slice(i * seeds.length, (i + 1) * seeds.length)])) as Record<StandName, Done[]>, seeds, baseline), seeds, contexts: STANDS, site: SITE };
}

/** `grown[context][k]` is the tree of `seeds[k]`, one summary an age. */
export function report(p: Profile, grown: Partial<Record<StandName, Done[]>>, seeds: number[], baseline: Baseline = {}): Report {
    const out: Report = { rows: [], faults: [], survival: [], forks: [], timing: {}, blocks: [] };
    for (const [context, trees] of Object.entries(grown) as [StandName, Done[]][]) {
        const ms = trees.map(t => t.ms), slow = ms.indexOf(Math.max(...ms));
        if (ms.length) out.timing[context] = { medianMs: quantile(ms, 0.5), slowestMs: ms[slow]!, seed: seeds[slow]! };
        trees.forEach((t, k) => {
            const dead = new Set<number>();
            for (const s of t.ages) {
                for (const f of s.faults) out.faults.push(`${context}, seed ${seeds[k]}, ${s.age} years: ${f}`);
                for (const w of s.whorls) { if (w.living && dead.has(w.year)) out.faults.push(`${context}, seed ${seeds[k]}, ${s.age} years: the whorl of year ${w.year} lives again`); if (!w.living) dead.add(w.year); }
                if ((s.measures.limbPart ?? 0) > FORK) out.forks.push(`${context}, seed ${seeds[k]}, ${s.age} years: ${s.measures.limbPart!.toFixed(2)}`);
            }
        });
        const ages = trees[0]?.ages.map(s => s.age) ?? [];
        ages.forEach((age, a) => {
            const at = trees.map(t => t.ages[a]!), dbhs = at.flatMap(s => s.measures.dbhCm ?? []).sort((x, y) => x - y), dbhCm = dbhs.length ? quantile(dbhs, 0.5) : 0;
            for (const target of new Set([...Object.keys(p.targets), ...Object.keys(MEASURE)])) {
                const t = p.targets[target]?.find(x => x.context === context && (!x.dbhCm || dbhCm >= x.dbhCm[0] && dbhCm < x.dbhCm[1])), base = { target, context, age, ...(t ? { range: t.range } : {}), ...(t?.approved ? { approved: t.approved } : {}) };
                const get = MEASURE[target];
                if (!get) { out.rows.push({ ...base, trees: 0, verdict: 'not measured', why: LATER[target] ?? 'check has no measure of this name' }); continue; }
                const xs = at.flatMap((s, k) => { const x = get(s); return x === undefined || !Number.isFinite(x) ? [] : [{ x, seed: seeds[k]! }]; }).sort((m, n) => m.x - n.x);
                // trees without the thing measured are a result, not a pass
                if (!xs.length) { out.rows.push({ ...base, trees: 0, verdict: 'not measured', why: 'no tree has it' }); continue; }
                const median = quantile(xs.map(x => x.x), 0.5);
                out.rows.push({ ...base, trees: xs.length, median, low: xs[0], high: xs.at(-1), verdict: t ? within(median, t.range) : 'no range' });
            }
            for (let from = 0; from < age; from += 10) {
                const ws = at.flatMap(s => s.whorls).filter(w => age - w.year >= from && age - w.year < from + 10), born = ws.reduce((s, w) => s + w.born, 0);
                // the curve at each whorl's own age, weighted as the branches are
                if (born) out.survival.push({ context, age, whorlAge: `${from}-${from + 9}`, born, living: ws.reduce((s, w) => s + w.living, 0) / born, curve: ws.reduce((s, w) => s + w.born * survival(age - w.year), 0) / born });
            }
        });
    }
    out.blocks.push(...out.faults);
    for (const r of out.rows) {
        if (!r.approved) continue;
        if (r.verdict !== 'in range') out.blocks.push(`${rowKey(r)} years: ${r.verdict === 'not measured' ? `not measured (${r.why})` : `${r.median!.toFixed(3)} is ${r.verdict} ${JSON.stringify(r.range)}`}`);
        const was = baseline[rowKey(r)];
        if (was !== undefined && r.median !== undefined && Math.abs(r.median - was) > DRIFT * Math.abs(was)) out.blocks.push(`${rowKey(r)} years: the median went from ${was} to ${r.median.toFixed(3)}, over ${DRIFT * 100} %`);
    }
    return out;
}
