// Sag: a beam that bends under its load as the beam formulas say, keeps the bend of earlier years, springs back when the
// load falls and never passes straight down; and pines whose old limbs lie as Mäkelä 1997 has them.
import { expect, test } from 'bun:test';
import { startBranches, type Branches, type LeafNumbers } from './branches';
import { grow, growAges, startTree, withoutBranches, withoutSag, type GrownTree } from './grow';
import { profile } from './profiles';
import { moments, sagYear, type SagNumbers } from './sag';
import { stream } from './settings';
import { treeFaults } from './sound';
import type { StemNode } from './stem';

type V3 = [number, number, number];

const NO_NEEDLES: LeafNumbers = { yearsKept: 3, areaPerM: 0, areaPerShoot: 0 };
const WOOD: SagNumbers = { stiffnessGPa: 8, woodKgM3: 900, needleKgM2: 0, creep: 1, rightPart: 0, rightYears: 2, leastRadiusM: 0 };

/** A level beam of `count` shoots out along x from a stem, `heightM` up, and its radii. */
function beam(count: number, lengthM: number, radiusM: number, year = 0, growing = false, heightM = 1): { branches: Branches; radii: Float64Array[] } {
    const stem: StemNode[] = [{ year: 0, p: [0, 0, 0], along: 0 }, { year: 0, p: [0, 0, 2], along: 2 }];
    const branches = startBranches(stem, 1);
    const nodes: StemNode[] = Array.from({ length: count + 1 }, (_, k) => ({ year, p: [k * lengthM / count, 0, heightM], along: k * lengthM / count }));
    branches.axes.push({ id: '1.1', parent: 0, from: { node: 1, along: 1 }, order: 1, nodes, share: 1, growing, idle: 0, short: 0, lead: 1, scars: new Map(), dir: [1, 0, 0], buds: [], chance: stream(1, 'beam') });
    return { branches, radii: [Float64Array.of(0.1, 0.1), new Float64Array(count + 1).fill(radiusM)] };
}
const tip = (b: Branches, i = 1): V3 => b.axes[i]!.nodes.at(-1)!.p;

test('a level beam bends under its own weight as the cantilever formula says: w L^4 / (8 E I)', () => {
    const { branches, radii } = beam(200, 1, 0.01);
    sagYear(branches, WOOD, NO_NEEDLES, radii, 70, 1);
    const w = WOOD.woodKgM3 * 9.81 * Math.PI * 0.01 ** 2, i = Math.PI * 0.01 ** 4 / 4;
    expect(1 - tip(branches)[2]).toBeCloseTo(w / (8 * WOOD.stiffnessGPa * 1e9 * i), 4);
    // the creep factor scales the bend
    const twice = beam(200, 1, 0.01);
    sagYear(twice.branches, { ...WOOD, creep: 2 }, NO_NEEDLES, twice.radii, 70, 1);
    expect((1 - tip(twice.branches)[2]) / (1 - tip(branches)[2])).toBeCloseTo(2, 2);
});

test('the same load a second year bends no more, and stiffer wood bends less', () => {
    const { branches, radii } = beam(50, 2, 0.01);
    sagYear(branches, WOOD, NO_NEEDLES, radii, 70, 1);
    const first = 1 - tip(branches)[2];
    sagYear(branches, WOOD, NO_NEEDLES, radii, 70, 2);
    expect(Math.abs(1 - tip(branches)[2] - first)).toBeLessThan(first / 100);
    const stiff = beam(50, 2, 0.01);
    sagYear(stiff.branches, { ...WOOD, stiffnessGPa: 10 }, NO_NEEDLES, stiff.radii, 70, 1);
    expect(1 - tip(stiff.branches)[2]).toBeCloseTo(first * 8 / 10, 4);
});

test('a load that falls lets the wood spring back', () => {
    const { branches, radii } = beam(50, 1, 0.005), leaves: LeafNumbers = { yearsKept: 3, areaPerM: 0.05, areaPerShoot: 0 };
    sagYear(branches, { ...WOOD, woodKgM3: 0, needleKgM2: 0.4 }, leaves, radii, 70, 1);
    const loaded = 1 - tip(branches)[2];
    expect(loaded).toBeGreaterThan(0.005);
    sagYear(branches, { ...WOOD, woodKgM3: 0 }, leaves, radii, 70, 2);
    expect(Math.abs(1 - tip(branches)[2])).toBeLessThan(loaded / 100);
});

test('a soft beam hangs, no shoot bends past straight down, and a hanging beam stays as it hangs', () => {
    const { branches, radii } = beam(40, 2, 0.002, 0, false, 3), soft = { ...WOOD, stiffnessGPa: 0.01 };
    sagYear(branches, soft, NO_NEEDLES, radii, 70, 1);
    const hung = structuredClone(branches.axes[1]!.nodes.map(n => n.p));
    expect(hung.at(-1)![2]).toBeLessThan(3 - 1.9);
    for (let k = 1; k < hung.length; k++) expect(hung[k]![0] - hung[k - 1]![0]).toBeGreaterThanOrEqual(-1e-9);
    for (let year = 2; year <= 10; year++) sagYear(branches, soft, NO_NEEDLES, radii, 70, year);
    branches.axes[1]!.nodes.forEach((n, k) => n.p.forEach((c, j) => expect(c).toBeCloseTo(hung[k]![j]!, 9)));
});

test('a branch moves with the wood it grows on: its foot stays on that shoot, and it hangs lower than its foot dropped', () => {
    const { branches, radii } = beam(20, 2, 0.01);
    const nodes: StemNode[] = Array.from({ length: 11 }, (_, k) => ({ year: 0, p: [1, k * 0.05, 1], along: k * 0.05 }));
    branches.axes.push({ id: '1.1/1.1', parent: 1, from: { node: 10, along: 1 }, order: 2, nodes, share: 1, growing: false, idle: 0, short: 0, lead: 1, scars: new Map(), dir: [0, 1, 0], buds: [], chance: stream(1, 'twig') });
    radii.push(new Float64Array(11).fill(0.004));
    sagYear(branches, WOOD, NO_NEEDLES, radii, 70, 1);
    const on = branches.axes[1]!.nodes[10]!.p, foot = branches.axes[2]!.nodes[0]!.p;
    expect(Math.hypot(foot[0] - on[0], foot[1] - on[1], foot[2] - on[2])).toBeLessThan(1e-12);
    expect(on[2]).toBeLessThan(1);
    expect(tip(branches, 2)[2]).toBeLessThan(on[2]);
});

test('young wood turns part of the way back to its set angle; older wood keeps its shape', () => {
    const young = beam(10, 1, 0.01, 0, true), weightless = { ...WOOD, woodKgM3: 0, rightPart: 0.3 };
    young.branches.axes[1]!.setDeg = 45;
    sagYear(young.branches, weightless, NO_NEEDLES, young.radii, 70, 1);
    const [a, b] = young.branches.axes[1]!.nodes, d = [0, 1, 2].map(c => b!.p[c]! - a!.p[c]!);
    expect(Math.acos(d[2]! / Math.hypot(...d)) * 180 / Math.PI).toBeCloseTo(90 - 0.3 * 45, 6);
    const old = beam(10, 1, 0.01, -5, true);
    old.branches.axes[1]!.setDeg = 45;
    sagYear(old.branches, weightless, NO_NEEDLES, old.radii, 70, 1);
    expect(tip(old.branches)).toEqual([1, 0, 1]);
});

test('a limb that hangs to the ground lies on it: no wood below its radius, and the part on the ground stays level', () => {
    const { branches, radii } = beam(40, 3, 0.01, 0, false, 0.5), soft = { ...WOOD, stiffnessGPa: 0.01 };
    for (let year = 1; year <= 3; year++) {
        sagYear(branches, soft, NO_NEEDLES, radii, 70, year);
        const ps = branches.axes[1]!.nodes.map(n => n.p);
        for (const p of ps) expect(p[2]).toBeGreaterThanOrEqual(0.01 - 1e-9);
        // it reaches the ground near the foot and runs on along it, still away from the stem
        expect(ps.at(-1)![2]).toBeCloseTo(0.01, 9);
        expect(ps.at(-1)![0]).toBeGreaterThan(2);
    }
});

test('the ground carries what lies on it: a beam on the ground holds no moment, the same beam in the air does', () => {
    const high = beam(10, 1, 0.01, 0, false, 1), low = beam(10, 1, 0.01, 0, false, 0.01);
    const at = (b: Branches, r: Float64Array[]): number => Math.hypot(...moments(b.axes, WOOD, NO_NEEDLES, r, 1).slice(4, 6));
    const w = WOOD.woodKgM3 * 9.81 * Math.PI * 0.01 ** 2;
    expect(at(high.branches, high.radii)).toBeCloseTo(w / 2, 6);
    expect(at(low.branches, low.radii)).toBe(0);
});

test('dead wood that its parent carries down is lifted by the ground too', () => {
    const { branches, radii } = beam(20, 2, 0.002, 0, false, 0.3);
    const nodes: StemNode[] = Array.from({ length: 11 }, (_, k) => ({ year: 0, p: [2, k * 0.05, 0.3], along: k * 0.05 }));
    branches.axes.push({ id: '1.1/1.1', parent: 1, from: { node: 20, along: 2 }, order: 2, nodes, share: 1, growing: false, idle: 0, short: 0, lead: 1, scars: new Map(), dir: [0, 1, 0], buds: [], chance: stream(1, 'twig'), died: 0 });
    radii.push(new Float64Array(11).fill(0.001));
    sagYear(branches, { ...WOOD, stiffnessGPa: 0.01 }, NO_NEEDLES, radii, 70, 1);
    for (const n of branches.axes[2]!.nodes) expect(n.p[2]).toBeGreaterThanOrEqual(0.001 - 1e-9);
});

const { growth } = profile('pinus-sylvestris');
const site = { curve: 'hagglund-1974-pine', index: 24 } as const;

test('a run that stops at 30 is the first 30 years of a longer run', () => {
    const [alone] = growAges(growth, { seed: 3, site }, [30]), [early] = growAges(growth, { seed: 3, site }, [30, 45]);
    expect(alone).toEqual(early!);
}, 60_000);

test('a branch below the ground is a fault of the tree', () => {
    const t = grow(growth, { seed: 1, site, age: 20 });
    expect(treeFaults(t)).toEqual([]);
    const b = t.branches.find(x => x.nodes.length > 1)!, n = b.nodes.at(-1)!;
    b.nodes[b.nodes.length - 1] = { ...n, p: [n.p[0], n.p[1], n.radiusM / 2] };
    expect(treeFaults(t)).toEqual(['1 branches reach below the ground']);
}, 60_000);

test('sag needs branches', () => {
    expect(() => startTree({ ...withoutBranches(growth), mechanisms: [...withoutBranches(growth).mechanisms, 'sag'] }, { seed: 1, site })).toThrow(/sag on without branches/);
});

/** The median angle from straight up of the living limbs at least 20 years old, over their first metre. */
function oldLimbDeg(t: GrownTree): number {
    const deg = t.branches.filter(b => b.order === 1 && b.died === undefined && t.age - b.nodes[0]!.year >= 20).map(({ nodes }) => {
        const out = nodes.find(n => n.along >= 1) ?? nodes.at(-1)!, d = [0, 1, 2].map(c => out.p[c]! - nodes[0]!.p[c]!);
        return Math.acos(d[2]! / Math.hypot(...d)) * 180 / Math.PI;
    }).sort((x, y) => x - y);
    return deg[Math.floor(deg.length / 2)]!;
}

test('old limbs of open 70-year pines lie at 70 to 90 degrees from straight up, as Mäkelä 1997 has them; rigid wood leaves them steeper', () => {
    const median = (xs: number[]): number => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)]!;
    const bent = [1, 2, 3, 4, 5].map(seed => oldLimbDeg(grow(growth, { seed, site, age: 70 })));
    const rigid = [1, 2, 3, 4, 5].map(seed => oldLimbDeg(grow(withoutSag(growth), { seed, site, age: 70 })));
    expect(median(bent)).toBeGreaterThanOrEqual(70);
    expect(median(bent)).toBeLessThanOrEqual(90);
    expect(median(bent)).toBeGreaterThan(median(rigid) + 10);
}, 60_000);
