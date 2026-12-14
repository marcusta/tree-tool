// A tree grown year by year from a profile's growth settings, one tree's settings and a seed.
//
// It gets no targets, no pictures and no triangle budget, and no species name. It does not know how old the tree will
// be asked to become: `startTree` takes no age, so the tree at 70 is the same on the way to 120.
import { MECHANISMS, type Mechanism } from './inputs';
import type { GrowthSettings } from './profile';
import { stream, treeInputs, type TreeSettings } from './settings';
import { BREAST_M, siteHeight } from './site';
import { startStem, stemForm, stemYear, type StemNode, type StemNumbers } from './stem';

/** Raise it when the same settings no longer grow the same tree. Saved with every trial. */
export const SIMULATOR_VERSION = 2;

export interface GrownNode extends StemNode { radiusM: number }
export interface GrownTree {
    age: number;
    /** The stem from the ground to the leader's tip: a node at the end of each year. */
    stem: GrownNode[];
    /** The tip's height above the ground. Along a leaning stem `lengthM` is longer. */
    heightM: number;
    lengthM: number;
    /** Diameter at breast height, 0 below it. */
    dbhM: number;
    /** Every number the tree grew by, drawn ones included. */
    inputs: Record<string, number>;
}

/** The part of the tree's numbers one mechanism reads, without its name in front. */
function numbersOf<T>(inputs: Record<string, number>, mechanism: Mechanism): T {
    return Object.fromEntries(Object.keys(MECHANISMS[mechanism]).map(name => [name.slice(mechanism.length + 1), inputs[name]!])) as T;
}

export interface TreeGrowth { year(): void; now(): GrownTree }

/** A tree at year 0. `year` grows one more, `now` gives the tree as it stands. */
export function startTree(growth: GrowthSettings, tree: TreeSettings): TreeGrowth {
    if (!growth.mechanisms.includes('stem')) throw Error("The profile does not have the mechanism 'stem' on.");
    const inputs = treeInputs(growth, tree), numbers = numbersOf<StemNumbers>(inputs, 'stem');
    const height = siteHeight(tree.site), weather = stream(tree.weather ?? tree.seed, 'weather'), chance = stream(tree.seed, 'leader');
    const stem = startStem();
    let age = 0;
    return {
        year() {
            age++;
            stemYear(stem, numbers, height(age) - height(age - 1), tree.light?.filter(l => l.fromYear <= age).at(-1), weather, chance);
        },
        now() {
            const tip = stem.nodes[stem.nodes.length - 1]!, diameter = stemForm(numbers, tip.along);
            return {
                age, heightM: tip.p[2], lengthM: tip.along, dbhM: tip.along > BREAST_M ? diameter(BREAST_M) : 0,
                stem: stem.nodes.map(n => ({ ...n, p: [...n.p], radiusM: diameter(n.along) / 2 })), inputs,
            };
        },
    };
}

/** The same tree at each of the ages, grown in one run. */
export function growAges(growth: GrowthSettings, tree: TreeSettings, ages: number[]): GrownTree[] {
    for (const a of ages) if (!Number.isInteger(a) || a < 0) throw Error(`The age ${a} is not a whole number of years.`);
    const run = startTree(growth, tree), at = new Map<number, GrownTree>(), last = Math.max(0, ...ages);
    for (let y = 0; ; y++) {
        if (ages.includes(y)) at.set(y, run.now());
        if (y >= last) break;
        run.year();
    }
    return ages.map(a => at.get(a)!);
}

export const grow = (growth: GrowthSettings, tree: TreeSettings & { age: number }): GrownTree => growAges(growth, tree, [tree.age])[0]!;
