// Shoots, buds and needle years: every axis above the stem, grown a year at a time.
// docs/tree-architecture.md, "Where laterals form" (the whorl), "Set-point angles plus sag" (the angle at birth).
//
// A year's shoot ends in a whorl of side buds. Each breaks the year after and becomes an axis of its own, which then
// grows one shoot a year from its end. A shoot's length is the leader's that year times the axis' share. Light does not
// enter until part 4, so every bud breaks and nothing is shed: an older tree keeps branches that a real one would have
// dropped. Wood that has grown does not move until part 5.
import type { TreeRng } from '../rng';
import { stream } from './settings';
import type { StemNode } from './stem';

type V3 = [number, number, number];

/** The profile's `shoots.*` inputs. `sd` is the spread between branches. */
export interface ShootNumbers {
    /** A side shoot's first length over its parent's shoot the same year. */
    sidePart: number;
    'sidePart.sd': number;
    /** What an axis loses of its share of the leader's length each year. */
    slowing: number;
    /** How much one axis' year differs from its share: standard deviation over mean. */
    yearSpread: number;
    /** An axis whose shoot would be shorter stops for good. When the leader's is, the whole tree rests that year. */
    leastM: number;
    /** The angle from straight up that a side axis turns towards. */
    setDeg: number;
    /** The part of the way there that its new shoot turns in a year. */
    turnPart: number;
    /** What each year turns it by chance, standard deviation. */
    wanderDeg: number;
}

/** The profile's `buds.*` inputs. */
export interface BudNumbers {
    /** Every whorl of the leader gets this many, when a tree sets it. Else the rule below does, within `whorlRange`. */
    perWhorl?: number;
    /** Buds in a whorl: `countBase + countPerM * shoot length`, plus a logistic draw of scale `countSpread`
     *  (the form of Mä97's equation 8, with even steps between the counts). */
    countBase: number;
    countPerM: number;
    countSpread: number;
    /** Buds on a side axis' shoot over the leader's at the same length. */
    branchPart: number;
    /** A shorter shoot carries no side buds. */
    leastShootM: number;
    /** How far below the shoot's end the whorl reaches. */
    zoneM: number;
    /** A side shoot's angle to its parent at birth, for a first shoot of `leaveAtM`. Longer shoots sit steeper, by
     *  `leavePerM` degrees a metre, and `leaveMostDeg` is the most the length can change the angle either way. */
    leaveDeg: number;
    'leaveDeg.sd': number;
    leaveAtM: number;
    leavePerM: number;
    leaveMostDeg: number;
    /** A whorl is turned this much clockwise from the one below. `sd` is how far each bud sits from its even place. */
    turnDeg: number;
    'turnDeg.sd': number;
    /** How far the side buds of a side axis are drawn to its flanks: 0 even round it, 1 all in the flat. */
    flankPart: number;
    /** The chance each year that a side axis' end bud dies. The first side bud then takes its place. */
    endLossPart: number;
}

export interface BranchNumbers { shoots: ShootNumbers; buds: BudNumbers; whorlRange: readonly [number, number] }

/** A side bud: where it sits on its axis, and which way it points round it. */
interface Bud { id: string; node: number; along: number; p: V3; /** The axis' direction there. */ dir: V3; /** Straight out from the axis. */ out: V3 }

/** One axis. Axis 0 is the stem: its nodes are the stem's own. */
export interface Axis {
    /** The stem is ''. A side axis adds the year its bud was formed and the bud's number: '5.2/8.1'. It never changes. */
    id: string;
    /** Index of the axis it grows from, -1 for the stem. */
    parent: number;
    /** Where on that axis it begins: on the shoot that ends in `node`, `along` metres from that axis' own start. */
    from: { node: number; along: number };
    order: number;
    nodes: StemNode[];
    /** Its shoots' length over the leader's. */
    share: number;
    /** False when its end no longer grows. */
    growing: boolean;
    dir: V3;
    /** Formed on the last shoot: they break next year. */
    buds: Bud[];
    /** Draws its shoots. Each whorl draws from a stream of its own, so that more buds do not change the shoots. */
    chance: TreeRng;
}

export interface Branches { axes: Axis[]; /** Shoots grown, the stem's aside. */ shoots: number; /** The compass angle of the first whorl's first bud, radians. */ turn: number }

/** Without shedding the shoots multiply until memory ends. The run stops here instead, with a reason. */
export const MOST_SHOOTS = 400_000;

const RAD = Math.PI / 180;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const blend = (a: V3, s: number, b: V3, t: number): V3 => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
const between = (a: V3, b: V3): V3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];

export function startBranches(stem: StemNode[], seed: number): Branches {
    const chance = stream(seed, 'whorls');
    return { axes: [{ id: '', parent: -1, from: { node: 0, along: 0 }, order: 0, nodes: stem, share: 1, growing: true, dir: [0, 0, 1], buds: [], chance }], shoots: 0, turn: chance.uniform(0, 2 * Math.PI) };
}

/** A multiple with mean 1 and this standard deviation, never below 0. */
function factor(rng: TreeRng, spread: number): number {
    const sd = Math.sqrt(Math.log(1 + spread * spread));
    return Math.exp(rng.normal(sd) - sd * sd / 2);
}

/** How many side buds a shoot of this length forms. `u` is one even draw, so that a longer shoot never has fewer at the
 *  same draw. */
export function budCount(n: BranchNumbers, shootM: number, order: number, u: number): number {
    if (shootM < n.buds.leastShootM) return 0;
    if (order === 0 && n.buds.perWhorl !== undefined) return n.buds.perWhorl;
    const [low, high] = n.whorlRange, v = Math.min(1 - 1e-9, Math.max(1e-9, u));
    const count = n.buds.countBase + n.buds.countPerM * shootM + n.buds.countSpread * Math.log(v / (1 - v));
    return order === 0 ? Math.max(low, Math.min(high, Math.round(count))) : Math.max(0, Math.min(high, Math.round(count * n.buds.branchPart)));
}

/** A side shoot's mean angle to its parent at birth, degrees. */
export const leaveAngle = (n: BudNumbers, shootM: number): number =>
    n.leaveDeg - Math.max(-n.leaveMostDeg, Math.min(n.leaveMostDeg, n.leavePerM * (shootM - n.leaveAtM)));

/** The buds near the end of an axis' last shoot. */
function formBuds(axis: Axis, n: BranchNumbers, firstTurn: number, seed: number): Bud[] {
    const { dir, nodes } = axis, node = nodes.length - 1, end = nodes[node]!, start = nodes[node - 1]!, shootM = end.along - start.along;
    if (shootM < n.buds.leastShootM) return [];
    const chance = stream(seed, `${axis.id}@${end.year}`);
    const count = budCount(n, shootM, axis.order, chance.next()), zone = Math.min(n.buds.zoneM, shootM / 3);
    // round the stem the turn is the compass angle, round a side axis it counts from one flank
    const stem = axis.order === 0, side = unit(stem || Math.abs(dir[2]) > 0.999 ? blend([1, 0, 0], 1, dir, -dir[0]) : cross(dir, [0, 0, 1])), top = cross(dir, side);
    const turn = stem ? firstTurn - n.buds.turnDeg * RAD * end.year : chance.uniform(0, 2 * Math.PI), flat = stem ? 1 : Math.max(0.001, 1 - n.buds.flankPart);
    return Array.from({ length: count }, (_, k) => {
        const at = turn + 2 * Math.PI * k / count + chance.normal(n.buds['turnDeg.sd'] * RAD), along = end.along - zone * chance.next();
        return {
            id: `${axis.id}${axis.id && '/'}${end.year}.${k}`, node, along, dir, out: unit(blend(side, Math.cos(at), top, Math.sin(at) * flat)),
            p: blend(start.p, 1, between(start.p, end.p), (along - start.along) / shootM),
        };
    });
}

/** The way the next shoot grows: part of the way from its axis' angle towards the set angle, and a little by chance. */
function turned(dir: V3, n: ShootNumbers, chance: TreeRng): V3 {
    const slope = Math.acos(Math.max(-1, Math.min(1, dir[2]))), flat = Math.hypot(dir[0], dir[1]), next = slope + n.turnPart * (n.setDeg * RAD - slope);
    const aim: V3 = flat < 1e-6 ? dir : [dir[0] / flat * Math.sin(next), dir[1] / flat * Math.sin(next), Math.cos(next)];
    return unit(blend(aim, 1, chance.normal3(n.wanderDeg * RAD), 1));
}

function addShoot(branches: Branches, axis: Axis, year: number, shootM: number): void {
    const last = axis.nodes[axis.nodes.length - 1]!;
    axis.nodes.push({ year, p: blend(last.p, 1, axis.dir, shootM), along: last.along + shootM });
    branches.shoots++;
}

/** One year of every side axis. Call it when the stem has grown the year's shoot. */
export function branchYear(branches: Branches, n: BranchNumbers, seed: number): void {
    const { axes } = branches, stem = axes[0]!, tip = stem.nodes[stem.nodes.length - 1]!, below = stem.nodes[stem.nodes.length - 2]!;
    const leaderM = tip.along - below.along, { year } = tip, before = axes.length;
    // a year when not even the leader grows: every bud waits
    if (leaderM < n.shoots.leastM) return;
    stem.dir = unit(between(below.p, tip.p));
    for (let i = 0; i < before; i++) {
        const axis = axes[i]!, broken = axis.buds;
        let endLost = false;
        if (i > 0 && axis.growing) {
            axis.share *= 1 - n.shoots.slowing;
            const shootM = leaderM * axis.share * factor(axis.chance, n.shoots.yearSpread);
            endLost = axis.chance.next() < n.buds.endLossPart;
            axis.growing = !endLost && shootM >= n.shoots.leastM;
            if (axis.growing) {
                axis.dir = turned(axis.dir, n.shoots, axis.chance);
                addShoot(branches, axis, year, shootM);
            }
        }
        axis.buds = [];
        broken.forEach((bud, k) => {
            const chance = stream(seed, bud.id), part = Math.max(0.1, Math.min(1, n.shoots.sidePart + chance.normal(n.shoots['sidePart.sd'])));
            const share = axis.share * (endLost && k === 0 ? 1 : part), shootM = leaderM * share * factor(chance, n.shoots.yearSpread);
            if (shootM < n.shoots.leastM) return;
            const angle = Math.max(5, Math.min(90, leaveAngle(n.buds, shootM) + chance.normal(n.buds['leaveDeg.sd']))) * RAD;
            const child: Axis = {
                id: bud.id, parent: i, from: { node: bud.node, along: bud.along }, order: axis.order + 1, nodes: [{ year: year - 1, p: bud.p, along: 0 }],
                share, growing: true, dir: blend(bud.dir, Math.cos(angle), bud.out, Math.sin(angle)), buds: [], chance,
            };
            addShoot(branches, child, year, shootM);
            axes.push(child);
        });
        if (branches.shoots > MOST_SHOOTS) throw Error(`More than ${MOST_SHOOTS} shoots at ${year} years. Until part 4 sheds branches, an older tree can only grow without them.`);
    }
    for (const axis of axes) if (axis.growing) axis.buds = formBuds(axis, n, branches.turn, seed);
}

/** How much of its needles a shoot carries, by its age in years (0 = this summer's): all of them, then half in their
 *  last year (E: the oldest needles thin out rather than fall at once). */
export const needlePart = (shootAge: number, yearsKept: number): number => shootAge < yearsKept - 1 ? 1 : shootAge < yearsKept ? 0.5 : 0;
