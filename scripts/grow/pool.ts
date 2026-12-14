// Grows trees on every core and sends back their measures, not the trees: a whole tree is tens of megabytes to copy.
import { availableParallelism } from 'node:os';
import { footWidth } from '../../packages/trees/foot';
import { growAges, type GrownTree } from '../../packages/trees/simulator/grow';
import type { GrowthSettings } from '../../packages/trees/simulator/profile';
import type { TreeSettings } from '../../packages/trees/simulator/settings';
import { treeFaults } from '../../packages/trees/simulator/sound';
import { measure, thickestLimb, woodTowards, type Limb, type Measures } from './measure';
import { footOf } from './sheet';

export interface Job { growth: GrowthSettings; tree: TreeSettings; ages: number[]; /** Also measure the limb wood towards this angle. */ towardsDeg?: number }
export interface Summary {
    age: number; measures: Measures; inputs: Record<string, number>; whorls: GrownTree['whorls']; faults: string[]; footWidth?: number; thickest?: Limb; woodTowards?: number;
}
export interface Done { ages: Summary[]; ms: number }

export function growJob({ growth, tree, ages, towardsDeg }: Job): Done {
    const start = performance.now(), grown = growAges(growth, tree, ages), ms = performance.now() - start;
    return {
        ms, ages: grown.map(t => ({
            age: t.age, measures: measure(t), inputs: t.inputs, whorls: t.whorls, faults: treeFaults(t), thickest: thickestLimb(t),
            ...(t.dbhM > 0 ? { footWidth: footWidth(footOf(growth, tree.seed, t.dbhM)) } : {}),
            ...(towardsDeg === undefined ? {} : { woodTowards: woodTowards(t, towardsDeg) }),
        })),
    };
}

/** The jobs' results in the jobs' order. */
export async function growAll(jobs: Job[]): Promise<Done[]> {
    // one core is left for the rest of the computer; a few trees are not worth the start of the workers
    const count = Math.min(jobs.length, Math.max(1, availableParallelism() - 1));
    if (count < 3) return jobs.map(growJob);
    const out: Done[] = [], workers = Array.from({ length: count }, () => new Worker(new URL('./worker.ts', import.meta.url).href));
    let next = 0;
    try {
        await Promise.all(workers.map(w => new Promise<void>((done, fail) => {
            let at = -1;
            const give = (): void => { if (next >= jobs.length) return done(); at = next++; w.postMessage(jobs[at]); };
            w.onmessage = (e: MessageEvent<{ done?: Done; error?: string }>) => { if (e.data.done) { out[at] = e.data.done; give(); } else fail(Error(`Seed ${jobs[at]!.tree.seed}: ${e.data.error}`)); };
            w.onerror = e => fail(Error(e.message));
            give();
        })));
    } finally { for (const w of workers) w.terminate(); }
    return out;
}
