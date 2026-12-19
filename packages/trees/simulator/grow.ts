// A tree grown year by year from a profile's growth settings, one tree's settings and a seed.
//
// It gets no targets, no pictures and no triangle budget, and no species name. It does not know how old the tree will
// be asked to become: `startTree` takes no age, so the tree at 70 is the same on the way to 120.
import { STAND_APART } from './light';
import type { GrowthSettings } from './profile';
import { treeInputs, type TreeSettings } from './settings';
import type { Stub } from './shedding';
import { siteHeight } from './site';
import type { StemNode } from './stem';
import { createSim, freeSim, snapshotSim, stepSimYear, stepSimYears } from '../wasm/bridge';
import type { Mechanism } from './inputs';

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

function packSimArgs(growth: GrowthSettings, tree: TreeSettings, inputs: Record<string, number>, branched: boolean, sags: boolean) {
    // Validate site curve in TS so error messages remain identical.
    siteHeight(tree.site);
    const num = (k: string): number => inputs[k] ?? 0;
    const whorlRange = growth.inputs['buds.perWhorl']?.range ?? [0, 100];
    const perWhorl = inputs['buds.perWhorl'];
    const cfg = new Float64Array(75);
    cfg[0] = tree.seed >>> 0;
    cfg[1] = (tree.weather ?? tree.seed) >>> 0;
    cfg[2] = branched ? 1 : 0;
    cfg[3] = sags ? 1 : 0;
    if (tree.site.curve === 'hagglund-1974-pine') {
        cfg[4] = 0;
        cfg[5] = tree.site.index;
        cfg[6] = tree.site.regeneration === 'planted' ? 1 : 0;
    } else {
        cfg[4] = 1;
    }
    // StemNumbers (7..19)
    cfg[7] = num('stem.yearSpread'); cfg[8] = num('stem.yearMemory'); cfg[9] = num('stem.girthPart');
    cfg[10] = num('stem.taperBend'); cfg[11] = num('stem.taperButt'); cfg[12] = num('stem.taperMid');
    cfg[13] = num('stem.taperTop'); cfg[14] = num('stem.tipM'); cfg[15] = num('stem.leanMaxDeg');
    cfg[16] = num('stem.leanPart'); cfg[17] = num('stem.turnPart'); cfg[18] = num('stem.wanderDeg');
    // ShootNumbers (19..28)
    cfg[19] = num('shoots.sidePart'); cfg[20] = num('shoots.sidePart.sd'); cfg[21] = num('shoots.yearSpread');
    cfg[22] = num('shoots.followPart'); cfg[23] = num('shoots.leastM'); cfg[24] = num('shoots.setDeg');
    cfg[25] = num('shoots.turnPart'); cfg[26] = num('shoots.liftDeg'); cfg[27] = num('shoots.wanderDeg');
    // BudNumbers (28..47)
    cfg[28] = perWhorl !== undefined ? 1 : 0; cfg[29] = perWhorl ?? 0;
    cfg[30] = num('buds.countBase'); cfg[31] = num('buds.countPerM'); cfg[32] = num('buds.countSpread');
    cfg[33] = num('buds.branchPart'); cfg[34] = num('buds.leastShootM'); cfg[35] = num('buds.zoneM');
    cfg[36] = num('buds.leaveDeg'); cfg[37] = num('buds.leaveDeg.sd'); cfg[38] = num('buds.leaveAtM');
    cfg[39] = num('buds.leavePerM'); cfg[40] = num('buds.leaveMostDeg'); cfg[41] = num('buds.turnDeg');
    cfg[42] = num('buds.turnDeg.sd'); cfg[43] = num('buds.flankPart'); cfg[44] = num('buds.endLossPart');
    cfg[45] = whorlRange[0]; cfg[46] = whorlRange[1];
    // LeafNumbers (47..50)
    cfg[47] = num('leaves.yearsKept'); cfg[48] = num('leaves.areaPerM'); cfg[49] = num('leaves.areaPerShoot');
    // GirthNumbers (50..53)
    cfg[50] = num('girth.fork'); cfg[51] = num('girth.tipM'); cfg[52] = num('girth.metreM');
    // LightNumbers (53..57)
    cfg[53] = num('light.min'); cfg[54] = num('light.minOfBest'); cfg[55] = num('light.extinction'); cfg[56] = num('light.cellM');
    // VigourNumbers (57..63)
    cfg[57] = num('vigour.lambda'); cfg[58] = num('vigour.power'); cfg[59] = num('vigour.woodPerM');
    cfg[60] = num('vigour.gather'); cfg[61] = num('vigour.rivalPart'); cfg[62] = num('vigour.memoryYears');
    // SheddingNumbers (63..68)
    cfg[63] = num('shedding.yearsToDeath'); cfg[64] = num('shedding.deadYears'); cfg[65] = num('shedding.deadSpread');
    cfg[66] = num('shedding.stubM'); cfg[67] = num('shedding.stubM.sd');
    // SagNumbers (68..75)
    cfg[68] = num('sag.stiffnessGPa'); cfg[69] = num('sag.woodKgM3'); cfg[70] = num('sag.needleKgM2');
    cfg[71] = num('sag.creep'); cfg[72] = num('sag.rightPart'); cfg[73] = num('sag.rightYears'); cfg[74] = num('sag.leastRadiusM');

    const pts: number[] = [];
    if (tree.site.curve === 'points') for (const [a, h] of tree.site.points) pts.push(a, h);
    const lights: number[] = [];
    for (const l of tree.light ?? []) lights.push(l.fromYear, l.towardsDeg, l.asymmetry);
    const neighbours: number[] = [];
    for (const n of tree.neighbours ?? []) {
        neighbours.push(
            n.fromYear,
            n.toYear ?? Infinity,
            n.towardsDeg !== undefined ? 1 : 0,
            n.towardsDeg ?? 0,
            n.widthDeg !== undefined ? 1 : 0,
            n.widthDeg ?? 0,
            n.shade,
            n.apart ?? STAND_APART,
            n.height ?? 1,
        );
    }
    const damages: number[] = [];
    for (const d of tree.damage ?? []) {
        if (d.type === 'limb_break') damages.push(0, d.year, d.count, d.towardsDeg !== undefined ? 1 : 0, d.towardsDeg ?? 0);
        else damages.push(1, d.year, d.lostM, d.tops ?? 1, 0);
    }
    return { cfg, pts, lights, neighbours, damages };
}

function validateAndStart(growth: GrowthSettings, tree: TreeSettings, owner?: object): { handle: number; inputs: Record<string, number> } {
    if (!growth.mechanisms.includes('stem')) throw Error("The profile does not have the mechanism 'stem' on.");
    const inputs = treeInputs(growth, tree);
    const some = BRANCHED.filter(m => growth.mechanisms.includes(m));
    if (some.length && !hasBranches(growth)) throw Error(`The profile has ${some.join(', ')} on. Branches need ${BRANCHED.join(', ')} together.`);
    const sags = growth.mechanisms.includes('sag');
    if (sags && !some.length) throw Error(`The profile has sag on without branches. Sag needs ${BRANCHED.join(', ')}.`);
    const args = packSimArgs(growth, tree, inputs, some.length > 0, sags);
    return { handle: createSim(args.cfg, args.pts, args.lights, args.neighbours, args.damages, owner), inputs };
}

/** A tree at year 0. `year` grows one more, `now` gives the tree as it stands. */
export function startTree(growth: GrowthSettings, tree: TreeSettings): TreeGrowth {
    const owner = {};
    const { handle, inputs } = validateAndStart(growth, tree, owner);
    return {
        year() { void owner; stepSimYear(handle); },
        now() { void owner; return snapshotSim(handle, inputs); },
    };
}

/** The same tree at each of the ages, grown in one run. */
export function growAges(growth: GrowthSettings, tree: TreeSettings, ages: number[]): GrownTree[] {
    for (const a of ages) if (!Number.isInteger(a) || a < 0) throw Error(`The age ${a} is not a whole number of years.`);
    const { handle, inputs } = validateAndStart(growth, tree);
    try {
        const unique = [...new Set(ages)].sort((a, b) => a - b);
        const at = new Map<number, GrownTree>();
        let cur = 0;
        for (const target of unique) {
            if (target > cur) {
                stepSimYears(handle, target - cur);
                cur = target;
            }
            at.set(target, snapshotSim(handle, inputs));
        }
        return ages.map(a => at.get(a)!);
    } finally {
        freeSim(handle);
    }
}

export const grow = (growth: GrowthSettings, tree: TreeSettings & { age: number }): GrownTree => growAges(growth, tree, [tree.age])[0]!;
