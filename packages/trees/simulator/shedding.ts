// What the tree loses: ends that no longer grow, dead wood that falls, limbs and tops that break.
// docs/tree-architecture.md, "Branch autonomy", "Dead branches" and "Wind, snow and damage".
//
// An end dies in branches.ts, when it has gone too many years without a shoot. Here an axis dies when neither its end nor
// anything on it lives. Its dead wood stays some years, longer the thicker it is, and then falls with all it carries. The
// wood below keeps what the fallen part needed as a scar, so it never gets thinner. On the stem a stub stays until the
// stem has grown over it.
import type { Axis, Branches } from './branches';
import { stream } from './settings';
import type { StemGrowth } from './stem';

type V3 = [number, number, number];

/** The profile's `shedding.*` inputs. */
export interface SheddingNumbers {
    /** An end that has gone this many years in a row without a shoot dies. */
    yearsToDeath: number;
    /** How long a dead branch of 2 cm stays on. Thinner ones fall sooner and thicker ones later, in proportion. */
    deadYears: number;
    /** How much one branch differs from that: standard deviation over mean. */
    deadSpread: number;
    /** How far the stub of a branch of 2 cm or more stands out from the stem when it falls. Thinner ones break off
     *  nearer the bark, in proportion. */
    stubM: number;
    'stubM.sd': number;
}

/** What a fallen branch leaves on the stem. */
export interface Stub { /** Metres along the stem. */ along: number; dir: V3; radiusM: number; /** From the stem's centre line to its end. */ reachM: number; year: number }

/** Something that breaks in the winter after a year's growth. */
export type Damage =
    /** The thickest living limbs on one side of the stem. Without `towardsDeg`, on any side. */
    | { type: 'limb_break'; year: number; count: number; towardsDeg?: number }
    /** The stem, at the first living whorl at least `lostM` below the tip. `tops` of the whorl's branches rise to replace it. */
    | { type: 'top_break'; year: number; lostM: number; tops?: number };

const FULL_M = 0.02, SHORTEST = 0.25, LONGEST = 2;
/** Thinner branches leave no stub. */
const STUB_RADIUS_M = 0.003;
/** The slope of a risen branch's next shoot over its last one's (E: it stands almost upright in two or three years). */
const RISEN = 0.3;

/** Marks the axes on which nothing lives any more, and settles when each falls. `radii` as forkRadii gives them. */
export function settleDead(branches: Branches, n: SheddingNumbers, radii: readonly Float64Array[], year: number, seed: number): void {
    const { axes } = branches, alive = axes.map(a => a.growing);
    alive[0] = true;
    for (let i = axes.length - 1; i > 0; i--) if (alive[i]) alive[axes[i]!.parent] = true;
    axes.forEach((axis, i) => {
        if (alive[i] || axis.died !== undefined) return;
        const thick = Math.max(SHORTEST, Math.min(LONGEST, 2 * radii[i]![0]! / FULL_M));
        axis.died = year;
        axis.falls = year + Math.max(1, Math.round(n.deadYears * thick * Math.max(0.2, 1 + stream(seed, `${axis.id}#falls`).normal(n.deadSpread))));
    });
}

/** Takes away these axes and all that grows on them. Their parents keep scars, the stem stubs as well. */
function drop(branches: Branches, gone: Set<number>, n: SheddingNumbers, radii: readonly Float64Array[], fork: number, year: number, seed: number): void {
    const { axes } = branches, place = new Int32Array(axes.length), kept: Axis[] = [];
    axes.forEach((axis, i) => {
        if (i > 0 && (gone.has(i) || place[axis.parent] === -1)) {
            place[i] = -1;
            branches.shoots -= axis.nodes.length - 1;
            // a branch of a branch that fell goes with it
            if (place[axis.parent] === -1) return;
            const parent = axes[axis.parent]!, radiusM = radii[i]![0]!, node = axis.from.node;
            parent.scars.set(node, (parent.scars.get(node) ?? 0) + radiusM ** fork);
            if (axis.parent === 0 && radiusM >= STUB_RADIUS_M) {
                const a = axis.nodes[0]!.p, b = axis.nodes[1]!.p, l = axis.nodes[1]!.along, out = Math.max(0.005, Math.min(1, 2 * radiusM / FULL_M) * (n.stubM + stream(seed, `${axis.id}#stub`).normal(n['stubM.sd'])));
                branches.stubs.push({ along: axis.from.along, dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], radiusM, reachM: radii[0]![node]! + out, year });
            }
            return;
        }
        place[i] = kept.length;
        kept.push(axis);
    });
    for (const axis of kept) if (axis.parent >= 0) axis.parent = place[axis.parent]!;
    axes.splice(0, axes.length, ...kept);
}

/** The dead branches whose time is up. */
export function fallDead(branches: Branches, n: SheddingNumbers, radii: readonly Float64Array[], fork: number, year: number, seed: number): void {
    const gone = new Set<number>();
    branches.axes.forEach((a, i) => { if (a.falls !== undefined && a.falls <= year) gone.add(i); });
    if (gone.size) drop(branches, gone, n, radii, fork, year, seed);
}

/** One damage, after the year's growth. Gives the stem node it broke at, for a top. Nothing happens when the tree has
 *  nothing that can break so. */
export function breakWood(branches: Branches, stem: StemGrowth, damage: Damage, n: SheddingNumbers, radii: readonly Float64Array[], fork: number, year: number, seed: number): number | undefined {
    const { axes } = branches;
    if (damage.type === 'limb_break') {
        const side = damage.towardsDeg === undefined ? undefined : damage.towardsDeg * Math.PI / 180;
        const limbs = axes.flatMap((a, i) => {
            if (a.parent !== 0 || a.died !== undefined) return [];
            const p = a.nodes[0]!.p, q = a.nodes[1]!.p;
            return side === undefined || (q[0] - p[0]) * Math.cos(side) + (q[1] - p[1]) * Math.sin(side) > 0 ? [i] : [];
        }).sort((i, j) => radii[j]![0]! - radii[i]![0]!).slice(0, damage.count);
        if (limbs.length) drop(branches, new Set(limbs), n, radii, fork, year, seed);
        return undefined;
    }
    const tip = stem.nodes[stem.nodes.length - 1]!, whorls = axes.flatMap(a => a.parent === 0 && a.growing && stem.nodes[a.from.node]!.along <= tip.along - damage.lostM ? [a.from.node] : []);
    if (!whorls.length) return undefined;
    // the stem ends at the whorl's highest living branch, which becomes the leader
    const node = Math.max(...whorls), ring = axes.filter(a => a.parent === 0 && a.growing && a.from.node === node).sort((a, b) => b.from.along - a.from.along), next = ring[0]!;
    const lost = radii[0]![node + 1]! ** fork, cut = next.from.along;
    drop(branches, new Set(axes.flatMap((a, i) => a.parent === 0 && (a.from.node > node || a.from.along > cut) ? [i] : [])), n, radii, fork, year, seed);
    const trunk = axes[0]!, at = axes.indexOf(next);
    branches.stubs = branches.stubs.filter(s => s.along <= cut);
    stem.nodes.splice(node, Infinity, { year: stem.nodes[node]!.year, p: next.nodes[0]!.p, along: cut }, ...next.nodes.slice(1).map(x => ({ ...x, along: x.along + cut })));
    for (const key of [...trunk.scars.keys()]) if (key > node) trunk.scars.delete(key);
    for (const year of [...branches.born.keys()]) if (year > stem.nodes[node]!.year) branches.born.delete(year);
    trunk.scars.set(node, (trunk.scars.get(node) ?? 0) + lost);
    for (const [key, scar] of next.scars) trunk.scars.set(key + node, (trunk.scars.get(key + node) ?? 0) + scar);
    for (const a of axes) if (a.parent === at) { a.parent = 0; a.from = { node: a.from.node + node, along: a.from.along + cut }; lower(axes, a); }
    trunk.buds = next.buds.map(b => ({ ...b, node: b.node + node, along: b.along + cut }));
    axes.splice(at, 1);
    for (const a of axes) if (a.parent > at) a.parent--;
    const slope = Math.acos(Math.max(-1, Math.min(1, next.dir[2]))) * RISEN, flat = Math.hypot(next.dir[0], next.dir[1]) || 1;
    stem.tilt = [next.dir[0] / flat * slope, next.dir[1] / flat * slope];
    for (const a of ring.slice(1, damage.tops ?? 1)) if (axes.includes(a)) { a.rises = true; a.share = 1; }
    return node;
}

/** What grew on the branch that became the stem is one order lower than it was. */
function lower(axes: readonly Axis[], top: Axis): void {
    const under = new Set([top]);
    top.order--;
    for (const a of axes) if (a.parent > 0 && a !== top && under.has(axes[a.parent]!)) { under.add(a); a.order--; }
}

/** So many dead whorls in a row are a gap in the crown (E, the rule of forest inventories). */
const APART = 2;

/** The stem node where the crown begins: the lowest whorl with a living branch that is no straggler. Living whorls below a
 *  gap are stragglers when they are no more than the dead ones in the gap. A whole crown below a thin spot near the top of
 *  an old tree is still the crown. Undefined for a stem without a living branch. */
export function crownNode(axes: readonly Pick<Axis, 'parent' | 'from' | 'died' | 'scars'>[]): number | undefined {
    const living = new Set(axes.flatMap((a, i) => i > 0 && a.parent === 0 && a.died === undefined ? [a.from.node] : []));
    if (!living.size) return undefined;
    // a year's shoot that never had branches is no whorl
    const bare = new Set([...axes[0]!.scars.keys(), ...axes.flatMap((a, i) => i > 0 && a.parent === 0 ? [a.from.node] : [])]);
    let base = Math.max(...living), empty = 0;
    for (let k = base - 1; k > 0; k--) {
        if (!living.has(k)) { if (bare.has(k)) empty++; continue; }
        if (empty >= APART) {
            let group = 0, low = k;
            for (let j = k, gap = 0; j > 0 && gap < APART; j--) if (living.has(j)) { group++; low = j; } else if (bare.has(j)) gap++;
            if (group <= empty) break;
            k = low;
        }
        base = k;
        empty = 0;
    }
    return base;
}
