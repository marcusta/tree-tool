// The third level of configuration: one tree. And the numbers that tree grows by, drawn from its species' ranges.
import { unitLimits, unitOf } from './inputs';
import { overrideFault, type GrowthSettings, type Range } from './profile';
import { TreeRng } from '../rng';
import type { Neighbours } from './light';
import type { Damage } from './shedding';
import type { SiteCurve } from './site';

/** From `fromYear` on, the stem leans towards a more open side. Without it the neighbours decide. */
export interface SideLight {
    fromYear: number;
    /** Where the open side is, degrees: 0 along x, 90 along y. */
    towardsDeg: number;
    /** 0 = as much sky on every side, 1 = all of it on one. */
    asymmetry: number;
}

export interface TreeSettings {
    seed: number;
    site: SiteCurve;
    /** The seed of the site's good and bad years. Trees with the same one have the same years. Default: the tree's own. */
    weather?: number;
    /** In order of `fromYear`. It moves the stem only: shade on the branches comes from `neighbours`. Default: what the
     *  neighbours leave open. */
    light?: SideLight[];
    /** The trees round it. Default: none, an open-grown tree. */
    neighbours?: Neighbours[];
    /** What breaks, and when. */
    damage?: Damage[];
    /** Numbers in place of the profile's, each within its range there. */
    inputs?: Record<string, number>;
}

/** A stream of random numbers of its own for each purpose, so that a new draw in one never moves another. */
export function stream(seed: number, purpose: string): TreeRng {
    let h = (0x811c9dc5 ^ seed) >>> 0;
    for (let i = 0; i < purpose.length; i++) h = Math.imul(h ^ purpose.charCodeAt(i), 0x01000193) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    return new TreeRng((h ^ (h >>> 13)) >>> 0);
}

/** The tree's own numbers: its override, else the profile's value, else one draw from the profile's range. An input with
 *  an `sd` has that under `<name>.sd`. One set at each whorl has no number of the tree's own, unless the tree overrides it. */
export function treeInputs(growth: GrowthSettings, tree: Pick<TreeSettings, 'seed' | 'inputs'>): Record<string, number> {
    const faults = Object.entries(tree.inputs ?? {}).map(([name, x]) => overrideFault(growth, name, x)).filter(f => f !== undefined);
    if (faults.length) throw Error(`The tree's inputs:\n${faults.map(f => `- ${f}`).join('\n')}`);
    const draw = (name: string, [low, high]: Range): number => {
        const u = stream(tree.seed, name).next();
        return unitLimits(unitOf(name)!).whole ? low + Math.floor(u * (high - low + 1)) : low + u * (high - low);
    };
    return Object.fromEntries(Object.entries(growth.inputs).flatMap(([name, { value, range, sd, scope }]): [string, number][] => {
        const own = tree.inputs?.[name] ?? value ?? (scope === 'whorl' ? undefined : draw(name, range!));
        return [...(own === undefined ? [] : [[name, own] as [string, number]]), ...(sd === undefined ? [] : [[`${name}.sd`, tree.inputs?.[`${name}.sd`] ?? sd] as [string, number]])];
    }));
}
