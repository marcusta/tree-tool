// The reduction (docs/tree-simulator.md, "The last step: from the whole tree to a drawable one"): from a grown tree,
// with every shoot it has, to what each level of detail draws. A branch is drawn when the needles it carries (its
// own and its branches') reach further from its foot than the level's reach, the furthest first, and only where the
// branch it grows on is drawn: a finer level holds every branch of a coarser one, and no needled shoot is further than
// the reach from drawn wood. Every needled shoot goes to a card on the nearest drawn wood that carries it: the cards
// of a level hold the grown tree's one-sided needle area, each card as much as its picture shows at the size it is
// drawn. Shoots on the same wood within one card size (ReduceLevel.cardM) of each other share their cards.
//
// No generator values are imported: generator.ts builds the branches and cards from what this file chooses.

import type { V3 } from './generator';
import type { GrownTree } from './simulator/grow';
import { TreeRng } from './rng';

/** What one level may draw (TreeLodSpec): its triangle budget, the size of its cards, and how its wood is meshed. */
export interface ReduceLevel {
    budget: number;
    /** A card's drawn height on average, metres. */
    cardM: number;
    /** Sides of a tube: limbs on the stem, side branches, twigs (0 = that class is not drawn). */
    limb: number; side: number; twig: number;
    segStep: number;
    /** Points put into each span of a limb on the stem (TreeLodSpec.smooth). */
    smooth: number;
    /** Triangles of one card: 2 · rows · columns. */
    cardTriangles: number;
    /** Radius from which a branch gets a collar (TreeLodSpec.collarMinM); 0 = none. */
    collarMinM: number;
}

/** A sprite as the reduction sees it: its real size and one-sided leaf area (TreeSprite.sizeM, leafAreaM2). */
export interface ReduceSprite { sizeM: number; leafAreaM2: number; weight: number }

/** A card the reduction places: on `support` (a grown branch's index, -1 the stem) at `along` metres from its foot,
 *  its foot at `p`, aimed along `a`, its picture `sprite` drawn `len` metres high, holding `areaM2` of needles. */
export interface PlannedCard { support: number; along: number; p: V3; a: V3; w: V3; len: number; sprite: number; areaM2: number }

/** Below this radius a branch is a twig, as in the whorled crown. */
export const TWIG_BELOW_M = 0.011;
/** The wood keeps a grown node where leaving it out moves the centre line more than this, metres, */
export const LINE_TOLERANCE_M = 0.02;
/** and where the span would grow longer than this. */
export const LINE_SPAN_M = 0.8;
/** A dead branch is drawn as if its wood reached this share as far as a needled one's needles: bare wood shows less. */
export const DEAD_SHARE = 0.5;
/** Triangles a collar adds to a tube of `sides` sides (its rings), for the estimate only. */
const COLLAR_RINGS = 4;

export type WoodClass = 'limb' | 'side' | 'twig';

export class Reduction {
    readonly footR: number[];
    readonly parent: number[];
    readonly kind: WoodClass[];
    /** How far from its foot each branch's needles reach, metres (DEAD_SHARE of its wood's reach for a bare one). */
    readonly reach: number[];
    /** The grown nodes each branch's wood is drawn through (LINE_TOLERANCE_M, LINE_SPAN_M), first and last kept. */
    readonly kept: number[][];
    /** One-sided needle area of the whole tree, m². */
    readonly areaM2: number;
    private readonly shoots: { branch: number; k: number; c: V3; areaM2: number }[] = [];
    private readonly sortedReaches: number[];

    constructor(readonly tree: GrownTree) {
        const perM = tree.inputs['leaves.areaPerM'] ?? 0, perShoot = tree.inputs['leaves.areaPerShoot'] ?? 0;
        this.footR = tree.branches.map(b => Math.max(b.nodes[0]!.radiusM, b.nodes[1]?.radiusM ?? 0));
        this.parent = tree.branches.map(b => b.parent);
        // a twig carries twigs only, so that wood that carries other wood comes first (skeletonBranches)
        this.kind = [];
        tree.branches.forEach((b, i) => this.kind.push(b.parent < 0 ? 'limb' : this.footR[i]! >= TWIG_BELOW_M && this.kind[b.parent] !== 'twig' ? 'side' : 'twig'));
        const add = (branch: number, nodes: { p: V3; along: number }[], needles: number[]) => {
            for (let k = 1; k < nodes.length; k++) {
                const part = needles[k] ?? 0;
                if (part <= 0) continue;
                const a = nodes[k - 1]!, b = nodes[k]!;
                this.shoots.push({ branch, k, c: mid(a.p, b.p), areaM2: part * (perShoot + perM * (b.along - a.along)) });
            }
        };
        add(-1, tree.stem, tree.needles);
        tree.branches.forEach((b, i) => add(i, b.nodes, b.needles));
        this.areaM2 = this.shoots.reduce((s, x) => s + x.areaM2, 0);
        // the furthest needled point and the furthest wood of each branch with its branches, from its foot; children
        // come after their parents, so from the last back
        const n = tree.branches.length, needled = new Array<number>(n).fill(-1), wood = new Array<number>(n).fill(0);
        for (let i = n - 1; i >= 0; i--) {
            const b = tree.branches[i]!, foot = b.nodes[0]!.p;
            b.nodes.forEach((node, k) => {
                const d = dist(node.p, foot);
                wood[i] = Math.max(wood[i]!, d);
                if ((b.needles[k] ?? 0) > 0) needled[i] = Math.max(needled[i]!, d);
            });
            const p = b.parent;
            if (p < 0) continue;
            const d = dist(foot, tree.branches[p]!.nodes[0]!.p);
            wood[p] = Math.max(wood[p]!, d + wood[i]!);
            if (needled[i]! >= 0) needled[p] = Math.max(needled[p]!, d + needled[i]!);
        }
        this.reach = needled.map((r, i) => r >= 0 ? r : DEAD_SHARE * wood[i]!);
        this.sortedReaches = [...new Set(this.reach)].sort((a, b) => a - b);
        this.kept = tree.branches.map(b => simplify(b.nodes, LINE_TOLERANCE_M, LINE_SPAN_M));
    }

    /** The branches whose needles reach further than `reach`, each only where its parent is drawn. */
    drawn(level: ReduceLevel, reach: number): boolean[] {
        const out: boolean[] = new Array(this.reach.length).fill(false);
        this.reach.forEach((r, i) => {
            const p = this.parent[i]!;
            out[i] = r > reach && sidesOf(level, this.kind[i]!) > 0 && (p < 0 || out[p]!);
        });
        return out;
    }

    /** Triangles the wood of `drawn` comes to at this level, the stem not counted. */
    woodTriangles(level: ReduceLevel, drawn: boolean[]): number {
        const children = new Array(drawn.length).fill(0);
        drawn.forEach((d, i) => { if (d && this.parent[i]! >= 0) children[this.parent[i]!]++; });
        let sum = 0;
        drawn.forEach((d, i) => {
            if (!d) return;
            const kind = this.kind[i]!, sides = sidesOf(level, kind), spans = this.kept[i]!.length - 1;
            let segs = level.segStep <= 1 ? spans + children[i] : Math.ceil(spans / level.segStep) + children[i];
            if (kind === 'limb') segs *= 1 + level.smooth;
            sum += 2 * sides * segs;
            if (level.collarMinM > 0 && this.footR[i]! >= level.collarMinM) sum += 2 * sides * COLLAR_RINGS;
        });
        return sum;
    }

    /** The shortest reach (not below `floor`) whose wood stays within `woodBudget` triangles; Infinity draws none. */
    reachFor(level: ReduceLevel, woodBudget: number, floor = 0): number {
        const sr = this.sortedReaches;
        let first = 0, hi0 = sr.length;
        while (first < hi0) { const m = (first + hi0) >> 1; if (sr[m]! > floor) hi0 = m; else first = m + 1; }
        const count = 1 + (sr.length - first);
        const at = (idx: number): number => idx === 0 ? floor : sr[first + idx - 1]!;
        let lo = 0, hi = count;   // at(hi) fits (hi = count: nothing drawn)
        while (lo < hi) {
            const m = (lo + hi) >> 1;
            if (this.woodTriangles(level, this.drawn(level, at(m))) <= woodBudget) hi = m; else lo = m + 1;
        }
        return hi < count ? at(hi) : Infinity;
    }

    /** The triangles a level's cards come to, about: groups that hold less than a card's area still take one. */
    cardTriangles(level: ReduceLevel, sprites: ReduceSprite[]): number {
        return Math.ceil(1.4 * this.areaM2 / meanCardArea(level, sprites)) * level.cardTriangles;
    }

    /** The cards of one level on the wood `drawn`: every needled shoot on the nearest drawn wood that carries it,
     *  shoots near each other on the same wood on one card or a few, as many as the level's card size gives. */
    cards(level: ReduceLevel, drawn: boolean[], sprites: ReduceSprite[], seed: number): PlannedCard[] {
        const living = sprites.map((s, i) => [s, i] as const).filter(([s]) => s.leafAreaM2 > 0 && s.sizeM > 0 && s.weight > 0);
        if (!living.length) throw Error('The reduction needs sprites with sizeM and leafAreaM2.');
        const total = living.reduce((s, [x]) => s + x.weight, 0), meanArea = meanCardArea(level, sprites);
        const R = level.cardM, branches = this.tree.branches;
        const groups = new Map<string, { support: number; shoots: { c: V3; areaM2: number; along: number }[] }>();
        const invR = 1 / R;
        for (const s of this.shoots) {
            let j = s.branch, child = -1;
            while (j >= 0 && !drawn[j]) { child = j; j = this.parent[j]!; }
            const along = child < 0 ? (s.branch < 0 ? this.tree.stem : branches[s.branch]!.nodes)[s.k - 1]!.along : branches[child]!.along;
            const c = s.c;
            const key = `${j}:${Math.floor(along * invR)}:${Math.floor(c[0] * invR)},${Math.floor(c[1] * invR)},${Math.floor(c[2] * invR)}`;
            let g = groups.get(key);
            if (!g) groups.set(key, g = { support: j, shoots: [] });
            g.shoots.push({ c, areaM2: s.areaM2, along });
        }
        const rng = new TreeRng(seed);
        const pick = (): number => {
            let x = rng.next() * total;
            for (const [s, i] of living) { x -= s.weight; if (x <= 0) return i; }
            return living[living.length - 1]![1];
        };
        const out: PlannedCard[] = [];
        for (const g of [...groups.values()]) {
            const A = g.shoots.reduce((s, x) => s + x.areaM2, 0);
            const along = g.shoots.reduce((s, x) => s + x.along * x.areaM2, 0) / A;
            const nodes = g.support < 0 ? this.tree.stem : branches[g.support]!.nodes;
            const p = pointAt(nodes, along), centre = g.shoots.reduce<V3>((s, x) => addS(s, x.c, x.areaM2 / A), [0, 0, 0]);
            const D = unitOr(sub(centre, p), tangentAt(nodes, along));
            // the group's shoots in turn round the way from the foot to their middle, cut into cards of equal area
            const n = Math.max(1, Math.round(A / meanArea));
            const [e1, e2] = basis(D);
            const turn = g.shoots.map(x => { const d = sub(x.c, p); return { ...x, ang: Math.atan2(dot(d, e2), dot(d, e1)) }; }).sort((a, b) => a.ang - b.ang);
            let at = 0;
            for (let c = 0; c < n; c++) {
                const part: typeof turn = [];
                let sum = 0;
                while (at < turn.length && (!part.length || c === n - 1 || sum + turn[at]!.areaM2 / 2 <= A / n)) { part.push(turn[at]!); sum += turn[at++]!.areaM2; }
                if (!part.length) continue;
                const Ac = part.reduce((s, x) => s + x.areaM2, 0), cc = part.reduce<V3>((s, x) => addS(s, x.c, x.areaM2 / Ac), [0, 0, 0]);
                const a = unitOr(sub(cc, p), D), sprite = pick(), sp = sprites[sprite]!;
                const len = Math.sqrt(Ac / sp.leafAreaM2) * sp.sizeM;
                // Keep the aim at the shoots. Turn the face far enough to show horizontal sprays in side views.
                let w = cross(a, [0, 0, 1]);
                if (Math.hypot(...w) < 0.2) w = cross(a, [1, 0, 0]);
                const roll = rng.uniform(-1.25, 1.25);
                w = unitOr(addS(mulS(unitOr(w, [1, 0, 0]), Math.cos(roll)), cross(a, unitOr(w, [1, 0, 0])), Math.sin(roll)), [1, 0, 0]);
                out.push({ support: g.support, along, p, a, w, len, sprite, areaM2: Ac });
            }
        }
        return out;
    }
}

export const sidesOf = (level: ReduceLevel, kind: WoodClass): number => kind === 'limb' ? level.limb : kind === 'side' ? level.side : level.twig;

/** The point at `along` metres on a line of nodes. */
export function pointAt(nodes: readonly { p: V3; along: number }[], along: number): V3 {
    const i = nodes.findIndex(n => n.along >= along);
    if (i <= 0) return [...nodes[i < 0 ? nodes.length - 1 : 0]!.p] as V3;
    const a = nodes[i - 1]!, b = nodes[i]!, t = b.along > a.along ? (along - a.along) / (b.along - a.along) : 1;
    return [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t];
}

function tangentAt(nodes: readonly { p: V3; along: number }[], along: number): V3 {
    const i = Math.max(1, Math.min(nodes.length - 1, nodes.findIndex(n => n.along >= along)));
    return nodes.length > 1 ? unitOr(sub(nodes[i]!.p, nodes[i - 1]!.p), [0, 0, 1]) : [0, 0, 1];
}

const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addS = (a: V3, b: V3, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mulS = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unitOr = (a: V3, or: V3): V3 => { const n = Math.hypot(a[0], a[1], a[2]); return n > 1e-9 ? mulS(a, 1 / n) : or; };
function basis(d: V3): [V3, V3] {
    const e1 = unitOr(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]), [1, 0, 0]);
    return [e1, cross(d, e1)];
}

/** The needle area of the mean picture at the level's card size, square metres. */
function meanCardArea(level: ReduceLevel, sprites: ReduceSprite[]): number {
    const living = sprites.filter(s => s.leafAreaM2 > 0 && s.sizeM > 0 && s.weight > 0);
    if (!living.length) throw Error('The reduction needs sprites with sizeM and leafAreaM2.');
    return living.reduce((s, x) => s + x.weight * x.leafAreaM2 * (level.cardM / x.sizeM) ** 2, 0) / living.reduce((s, x) => s + x.weight, 0);
}

/** The nodes a line is drawn through (Douglas-Peucker): the ends, and every node that is further than `tol` from the
 *  line drawn without it or that would leave a span longer than `maxM`. Indices, in order. */
export function simplify(nodes: readonly { p: V3; along: number }[], tol: number, maxM: number): number[] {
    const keep = new Set([0, nodes.length - 1]);
    const split = (a: number, b: number): void => {
        if (b - a < 2) return;
        const A = nodes[a]!.p, B = nodes[b]!.p, d = sub(B, A), L2 = Math.max(1e-12, dot(d, d));
        let far = -1, worst = -1;
        for (let k = a + 1; k < b; k++) {
            const q = sub(nodes[k]!.p, A), t = Math.max(0, Math.min(1, dot(q, d) / L2)), e = dist(nodes[k]!.p, addS(A, d, t));
            if (e > worst) { worst = e; far = k; }
        }
        const long = nodes[b]!.along - nodes[a]!.along > maxM;
        if (worst <= tol && !long) return;
        const at = worst > tol ? far : (a + b) >> 1;
        keep.add(at); split(a, at); split(at, b);
    };
    split(0, nodes.length - 1);
    return [...keep].sort((x, y) => x - y);
}
