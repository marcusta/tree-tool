// Where a pine's needle cards sit: along the outer shoots and round their ends, each with its foot on the wood.
//
// A needle lives 3 to 4 years (docs/tree-architecture.md), so only the outer end of a branch carries any, and the wood
// behind is bare. A branch gets a card at its tip that starts some way back on the wood, so that the twig runs into the
// needles, and cards to either side back along it wherever no other twig already fills the place. The innermost cards
// of a shaded branch are the first to dry.

import type { TreeRng, V3 } from './generator';

export interface ShootRules {
    /** Length of a full card and the farthest from a tip that a card has its foot, metres. */
    cardM: number;
    needledM: number;
    /** Metres of wood between two side cards. */
    stepM: number;
    /** The most of a branch's length that has cards, 0..1: behind it the wood is bare. */
    part: number;
    /** How much a shoot turns up from its wood, and how much it strays. */
    upward: number;
    scatter: number;
    /** The part of the shaded branches' innermost cards that are dry; in the light a tenth of it. */
    dry: number;
}

/** One living branch: its wood from foot to tip, its points where another branch leaves it, and the part of the open
 *  sky its tip has. `round` = a shoot that stands up and has its cards on all sides (the stem's leader). */
export interface Shoot { pts: V3[]; forks?: number[]; sky: number; round?: boolean }

/** A card: its foot on the wood, the way its picture's twig runs, the way its width runs, its length in metres.
 *  `back` = metres of wood from the foot to the tip, `point` = the wood's point nearest behind it. */
export interface NeedleMount { p: V3; axis: V3; across: V3; len: number; dry: boolean; back: number; point: number }

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = length(a); return n > 1e-9 ? mul(a, 1 / n) : a; };
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const UP: V3 = [0, 0, 1];

/** Under this part of the open sky a branch is weak: shorter cards, one at the tip, and dry needles innermost. */
export const WEAK_SKY = 0.45;
/** How far back on the wood the tip's card has its foot, and how near a fork a side card may be, as parts of cardM. */
const SET_BACK = 0.3, CLEAR = 0.2;

export function mountNeedles(shoot: Shoot, rules: ShootRules, r: TreeRng): NeedleMount[] {
    const { pts } = shoot, { cardM } = rules, out: NeedleMount[] = [];
    const along = [0];
    for (let i = 1; i < pts.length; i++) along.push(along[i - 1]! + length(sub(pts[i]!, pts[i - 1]!)));
    const total = along[along.length - 1]!, weak = 1 - clamp01((shoot.sky - 0.5 * WEAK_SKY) / WEAK_SKY);
    /** The wood `back` metres from the tip: its point and its direction. */
    const wood = (back: number): { p: V3; d: V3; point: number } => {
        const s = Math.max(0, total - back);
        let i = 0;
        while (i < pts.length - 2 && along[i + 1]! <= s) i++;
        const way = sub(pts[i + 1]!, pts[i]!);
        return { p: add(pts[i]!, mul(way, (s - along[i]!) / Math.max(1e-6, along[i + 1]! - along[i]!))), d: unit(way), point: i };
    };
    /** `turn` = radians off the wood, `roll` = radians its face is turned from straight up. */
    const put = (back: number, side: V3, turn: number, roll: number, len: number, dry = false): void => {
        const { p, d, point } = wood(back);
        let axis = add(mul(d, Math.cos(turn)), mul(side, Math.sin(turn)));
        axis = unit(add(add(axis, mul(UP, dry ? -0.2 : rules.upward)), mul(unit(r.normal3()), 0.3 * rules.scatter)));
        let flat = cross(axis, UP);
        flat = length(flat) < 0.2 ? unit(cross(axis, unit(r.normal3()))) : unit(flat);
        const face = cross(flat, axis);
        out.push({ p, axis, across: add(mul(flat, Math.cos(roll)), mul(face, Math.sin(roll))), len, dry, back: Math.min(back, total), point });
    };
    /** Square to the wood: to the left or right of it, more often over it than under it. */
    const sideOf = (d: V3, sign: number): V3 => {
        const flat = cross(d, UP), e = length(flat) < 0.2 ? unit(cross(d, unit(r.normal3()))) : unit(flat);
        const tilt = shoot.round ? r.uniform(-Math.PI, Math.PI) : r.uniform(-0.3, 0.7);
        return unit(add(mul(e, sign * Math.cos(tilt)), mul(cross(e, d), Math.sin(tilt))));
    };

    const size = cardM * (1 - 0.25 * weak);
    const end = wood(0).d;
    put(Math.min(SET_BACK * size, 0.9 * total), sideOf(end, 1), r.uniform(-0.2, 0.2), r.uniform(-0.75, 0.75), size * r.uniform(0.9, 1.15));
    // a shoot in the light is a brush: a second card through the first, standing on edge
    if (r.next() >= 0.35 + weak) put(Math.min(0.5 * SET_BACK * size, 0.5 * total), sideOf(end, 1), r.uniform(-0.25, 0.25), (r.next() < 0.5 ? -1 : 1) * r.uniform(1, 1.5), size * r.uniform(0.75, 0.95));

    const reach = Math.min(shoot.round ? total : rules.part * total, rules.needledM);
    const forks = (shoot.forks ?? []).map(i => total - along[i]!);
    const backs: number[] = [];
    for (let back = rules.stepM * r.uniform(0.8, 1.2) + 0.5 * SET_BACK * size; back < reach; back += rules.stepM * r.uniform(0.8, 1.2)) {
        if (!forks.some(f => Math.abs(f - back) < CLEAR * cardM)) backs.push(back);
    }
    let sign = r.next() < 0.5 ? -1 : 1;
    backs.forEach((back, i) => {
        const inner = back / Math.max(reach, 1e-6), dry = i === backs.length - 1 && inner > 0.5 && r.next() < rules.dry * (0.1 + 0.9 * weak);
        sign = -sign;
        put(back, sideOf(wood(back).d, sign), r.uniform(0.75, 1.15), r.uniform(-1.05, 1.05), size * (0.95 - 0.25 * inner) * r.uniform(0.85, 1.1), dry);
    });
    return out;
}
