// A tree grown year by year from a profile's growth settings, one tree's settings and a seed.
//
// It gets no targets, no pictures and no triangle budget, and no species name. It does not know how old the tree will
// be asked to become: `startTree` takes no age, so the tree at 70 is the same on the way to 120.
import { branchYear, crownVigour, needlePart, startBranches, type Axis, type BranchNumbers, type BudNumbers, type LeafNumbers, type ShootNumbers } from './branches';
import { forkRadii, trunkRadii, type GirthNumbers } from './girth';
import { MECHANISMS, type Mechanism } from './inputs';
import { canopies, openSide, type LightNumbers } from './light';
import type { GrowthSettings } from './profile';
import { stream, treeInputs, type TreeSettings } from './settings';
import { sagYear, type SagNumbers } from './sag';
import { breakWood, crownNode, fallDead, settleDead, type SheddingNumbers, type Stub } from './shedding';
import { BREAST_M, siteHeight } from './site';
import { startStem, stemForm, stemYear, type StemNode, type StemNumbers } from './stem';
import type { VigourNumbers } from './vigour';

/** Raise it when the same settings no longer grow the same tree. Saved with every trial. */
export const SIMULATOR_VERSION = 7;

export interface GrownNode extends StemNode { radiusM: number }
/** A side axis: its wood from where it begins to its tip, a node at the end of each year. */
export interface GrownBranch {
    /** The same at every age of the same tree: the year each bud was formed and its number, '5.2/8.1'. */
    id: string;
    /** Index in `branches` of the one it grows from, -1 for the stem, and metres along that one to where it begins. */
    parent: number;
    along: number;
    /** 1 = grows from the stem. */
    order: number;
    /** False when its end is dead. Side branches may live on it. */
    growing: boolean;
    /** The year when nothing on it lived any more. Its wood is dead and bears no needles. */
    died?: number;
    /** The first node is where it begins, on the centre line of its parent. */
    nodes: GrownNode[];
    /** For each node, how much of its needles the shoot that ends there carries, 0 to 1. The first node has none. */
    needles: number[];
}

export interface GrownTree {
    age: number;
    /** The stem from the ground to the leader's tip: a node at the end of each year. */
    stem: GrownNode[];
    /** The needles on each of the stem's shoots, as GrownBranch.needles. */
    needles: number[];
    /** Every side axis, each after the one it grows from. Empty when the profile has no branches on. */
    branches: GrownBranch[];
    /** Every whorl the stem has formed, lowest first: the year of its shoot, how many branches it began with and how many live. */
    whorls: { year: number; along: number; born: number; living: number }[];
    /** What fallen branches have left on the stem and the stem has not yet grown over. */
    stubs: Stub[];
    /** Metres along the stem to where the living crown begins (shedding.ts, crownNode). Undefined without living branches. */
    crownFromM?: number;
    /** The tip's height above the ground. Along a leaning stem `lengthM` is longer. */
    heightM: number;
    lengthM: number;
    /** Diameter at breast height, 0 below it. */
    dbhM: number;
    /** Every number the tree grew by, drawn ones included. */
    inputs: Record<string, number>;
}

/** The part of the tree's numbers one mechanism reads, without its name in front. Without a spread it is 0. */
function numbersOf<T>(inputs: Record<string, number>, mechanism: Mechanism): T {
    return Object.fromEntries(Object.keys(MECHANISMS[mechanism]).flatMap(name => {
        const short = name.slice(mechanism.length + 1);
        return [[short, inputs[name]], [`${short}.sd`, inputs[`${name}.sd`] ?? 0]];
    })) as T;
}

/** Branches need all of these together: shoots without buds would never branch, and without shade nothing would end. */
const BRANCHED: readonly Mechanism[] = ['shoots', 'buds', 'leaves', 'girth', 'light', 'vigour', 'shedding'];
export const hasBranches = (growth: GrowthSettings): boolean => BRANCHED.every(m => growth.mechanisms.includes(m));
/** The same species grown as a bare stem, whose girth follows its height. */
export const withoutBranches = (growth: GrowthSettings): GrowthSettings => ({ ...growth, mechanisms: growth.mechanisms.filter(m => !BRANCHED.includes(m) && m !== 'sag') });
/** The same species with wood that does not bend. */
export const withoutSag = (growth: GrowthSettings): GrowthSettings => ({ ...growth, mechanisms: growth.mechanisms.filter(m => m !== 'sag') });

/** An axis' radius at a distance along it, straight between its nodes. */
export function radiusAt(nodes: readonly GrownNode[], alongM: number): number {
    const i = nodes.findIndex(n => n.along >= alongM);
    if (i < 0) return nodes[nodes.length - 1]!.radiusM;
    if (i === 0) return nodes[0]!.radiusM;
    const a = nodes[i - 1]!, b = nodes[i]!, t = b.along > a.along ? (alongM - a.along) / (b.along - a.along) : 1;
    return a.radiusM + (b.radiusM - a.radiusM) * t;
}

export interface TreeGrowth { year(): void; now(): GrownTree }

/** A tree at year 0. `year` grows one more, `now` gives the tree as it stands. */
export function startTree(growth: GrowthSettings, tree: TreeSettings): TreeGrowth {
    if (!growth.mechanisms.includes('stem')) throw Error("The profile does not have the mechanism 'stem' on.");
    const inputs = treeInputs(growth, tree), numbers = numbersOf<StemNumbers>(inputs, 'stem');
    const height = siteHeight(tree.site), weather = stream(tree.weather ?? tree.seed, 'weather'), chance = stream(tree.seed, 'leader');
    const stem = startStem(), some = BRANCHED.filter(m => growth.mechanisms.includes(m));
    if (some.length && !hasBranches(growth)) throw Error(`The profile has ${some.join(', ')} on. Branches need ${BRANCHED.join(', ')} together.`);
    const sags = growth.mechanisms.includes('sag');
    if (sags && !some.length) throw Error(`The profile has sag on without branches. Sag needs ${BRANCHED.join(', ')}.`);
    const branches = some.length ? startBranches(stem.nodes, tree.seed) : undefined, girth = numbersOf<GirthNumbers>(inputs, 'girth');
    const own: BranchNumbers = { shoots: numbersOf<ShootNumbers>(inputs, 'shoots'), buds: numbersOf<BudNumbers>(inputs, 'buds'), whorlRange: growth.inputs['buds.perWhorl']?.range ?? [0, 100] };
    const leaves = numbersOf<LeafNumbers>(inputs, 'leaves'), light = numbersOf<LightNumbers>(inputs, 'light'), vigour = numbersOf<VigourNumbers>(inputs, 'vigour'), shedding = numbersOf<SheddingNumbers>(inputs, 'shedding');
    const sag = sags ? numbersOf<SagNumbers>(inputs, 'sag') : undefined;
    let age = 0, bestM = 0, trunkM = new Float64Array(1);
    /** The stem's radii after a year, from all the axes' sums: wood never gets thinner. */
    const thicken = (axes: readonly Axis[], sums: readonly Float64Array[]): void => {
        const limbs = new Float64Array(stem.nodes.length);
        axes.forEach((a, i) => { if (a.parent === 0) limbs[a.from.node] = Math.max(limbs[a.from.node]!, sums[i]![0]!); });
        const now = trunkRadii(stem.nodes, sums[0]!, stemForm(numbers, stem.nodes[stem.nodes.length - 1]!.along), limbs);
        trunkM = now.map((r, i) => Math.max(r, trunkM[i] ?? 0));
    };
    return {
        year() {
            const beforeM = height(age);
            age++;
            const around = canopies(tree.neighbours ?? [], age, beforeM), told = tree.light?.filter(l => l.fromYear <= age).at(-1);
            const ends = branches && crownVigour(branches, light, vigour, leaves, around, age - 1);
            stemYear(stem, numbers, height(age) - beforeM, told ?? (around.length ? { fromYear: age, ...openSide(around, beforeM) } : undefined), weather, chance);
            if (!branches || !ends) return;
            const roseM = height(age) - beforeM;
            bestM = Math.max(bestM, roseM);
            const { axes } = branches, radii = (): Float64Array[] => forkRadii(axes, girth, numbers.tipM);
            branchYear(branches, own, ends, vigour.power, shedding.yearsToDeath, roseM > 0 ? bestM / roseM : 1, tree.seed);
            let wood = radii();
            settleDead(branches, shedding, wood, age, tree.seed);
            thicken(axes, wood);
            // a stub reaches out of the stem as it is, not as the sum has it
            const outer = (): Float64Array[] => [trunkM, ...wood.slice(1)];
            fallDead(branches, shedding, outer(), girth.fork, age, tree.seed);
            for (const d of tree.damage ?? []) if (d.year === age) {
                wood = radii();
                const broken = breakWood(branches, stem, d, shedding, outer(), girth.fork, age, tree.seed);
                if (broken !== undefined) trunkM = trunkM.slice(0, broken + 1);
                wood = radii();
                settleDead(branches, shedding, wood, age, tree.seed);
                thicken(axes, wood);
            }
            branches.stubs = branches.stubs.filter(s => s.reachM > radiusAt(stem.nodes.map((n, i) => ({ ...n, radiusM: trunkM[i]! })), s.along));
            if (sag) sagYear(branches, sag, leaves, radii(), own.shoots.setDeg, age);
        },
        now() {
            const tip = stem.nodes[stem.nodes.length - 1]!, form = stemForm(numbers, tip.along), radii = branches && forkRadii(branches.axes, girth, numbers.tipM);
            const grown = (nodes: StemNode[], radius: (i: number) => number): GrownNode[] => nodes.map((n, i) => ({ ...n, p: [...n.p], radiusM: radius(i) }));
            const needles = (nodes: StemNode[]): number[] => nodes.map((n, i) => i === 0 || !branches ? 0 : needlePart(age - n.year, leaves.yearsKept));
            const trunk = grown(stem.nodes, i => radii ? trunkM[i] ?? radii[0]![i]! : form(stem.nodes[i]!.along) / 2), crown = branches && crownNode(branches.axes);
            const living = new Map<number, number>();
            for (const a of branches?.axes ?? []) if (a.parent === 0 && a.died === undefined) living.set(a.from.node, (living.get(a.from.node) ?? 0) + 1);
            return {
                age, heightM: tip.p[2], lengthM: tip.along, dbhM: tip.along <= BREAST_M ? 0 : radii ? 2 * radiusAt(trunk, BREAST_M) : form(BREAST_M),
                stem: trunk, needles: needles(stem.nodes), inputs, whorls: stem.nodes.flatMap((n, i) => { const born = branches?.born.get(n.year); return born ? [{ year: n.year, along: n.along, born, living: living.get(i) ?? 0 }] : []; }),
                stubs: (branches?.stubs ?? []).map(s => ({ ...s })), ...(crown === undefined ? {} : { crownFromM: stem.nodes[crown]!.along }),
                branches: (branches?.axes ?? []).slice(1).map((a, i) => ({
                    id: a.id, parent: a.parent - 1, along: a.from.along, order: a.order, growing: a.growing, ...(a.died === undefined ? {} : { died: a.died }),
                    nodes: grown(a.nodes, k => radii![i + 1]![k]!), needles: a.died === undefined ? needles(a.nodes) : a.nodes.map(() => 0),
                })),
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
