// Sag: every side axis bends under the wood and needles it carries, and its young wood turns back towards its set angle.
// docs/tree-architecture.md, "Set-point angles plus sag make the droop-then-upturn branch".
//
// The wood is a growing beam (Fournier et al. 1991, Alméras et al. 2005, as in the report's bending pass). A year bends
// each piece of wood by the load it gained that year, on the section it has that year: θ = creep · ΔM · ℓ / (E · π r⁴ / 4).
// The bend of earlier years stays in the wood, which has since grown round it: the wood holds the moment of the shape it
// has bent to, so the same load twice bends once, and a limb that has bent until it hangs does not spring back because
// its load now hangs closer. A load that falls lets the wood spring back by as much. The nodes are where the wood hangs
// after the year, and the next year's light reads them there. The stem does not bend.
//
// The ground is level at the stem's foot. Wood lies on it and never below: a shoot whose end would pass below its own
// radius turns up until it rests there, whatever moved it (its own bend, the wood it grows on, or growth). The ground
// carries a shoot that rests on it and all that grows beyond that point, so the wood nearer the stem holds none of it.
import { needlePart, type Axis, type Branches, type LeafNumbers } from './branches';

type V3 = [number, number, number];

/** The profile's `sag.*` inputs. */
export interface SagNumbers {
    /** Young's modulus of green wood along the grain. */
    stiffnessGPa: number;
    /** Green wood's density. */
    woodKgM3: number;
    /** Fresh needles per square metre of one-sided needle area. */
    needleKgM2: number;
    /** What years under a load add to its first bend: the long-term deflection over the elastic one. */
    creep: number;
    /** The part of the way back to its set angle that young wood turns in a year. */
    rightPart: number;
    /** Years that new wood can still turn. Older wood keeps its shape. */
    rightYears: number;
    /** A thinner shoot bends as if it had this radius: needles and bark hold a shoot more than its wood alone. */
    leastRadiusM: number;
}

const G = 9.81;
const DEG = Math.PI / 180;

/** Rigid moves, x -> q · x + t, twelve numbers each: q, a 3 by 3 rotation row by row, then t. */
const STRIDE = 12;

/** The rotation about the unit axis (x, y, z) by `angle`, row by row (Rodrigues), into `r`. */
function rotation(r: Float64Array, x: number, y: number, z: number, angle: number): void {
    const c = Math.cos(angle), s = Math.sin(angle), v = 1 - c;
    r[0] = c + x * x * v; r[1] = x * y * v - z * s; r[2] = x * z * v + y * s;
    r[3] = x * y * v + z * s; r[4] = c + y * y * v; r[5] = y * z * v - x * s;
    r[6] = x * z * v - y * s; r[7] = y * z * v + x * s; r[8] = c + z * z * v;
}

/** The move at `o` becomes itself followed by the rotation `r` about the point (ax, ay, az). */
function then(m: Float64Array, o: number, r: Float64Array, ax: number, ay: number, az: number): void {
    const q0 = m[o]!, q1 = m[o + 1]!, q2 = m[o + 2]!, q3 = m[o + 3]!, q4 = m[o + 4]!, q5 = m[o + 5]!, q6 = m[o + 6]!, q7 = m[o + 7]!, q8 = m[o + 8]!;
    const tx = m[o + 9]! - ax, ty = m[o + 10]! - ay, tz = m[o + 11]! - az;
    for (let i = 0; i < 3; i++) {
        const a = r[3 * i]!, b = r[3 * i + 1]!, c = r[3 * i + 2]!, row = o + 3 * i;
        m[row] = a * q0 + b * q3 + c * q6;
        m[row + 1] = a * q1 + b * q4 + c * q7;
        m[row + 2] = a * q2 + b * q5 + c * q8;
        m[o + 9 + i] = a * tx + b * ty + c * tz + (i === 0 ? ax : i === 1 ? ay : az);
    }
}

const place = (m: Float64Array, o: number, p: readonly number[]): V3 => [
    m[o]! * p[0]! + m[o + 1]! * p[1]! + m[o + 2]! * p[2]! + m[o + 9]!,
    m[o + 3]! * p[0]! + m[o + 4]! * p[1]! + m[o + 5]! * p[2]! + m[o + 10]!,
    m[o + 6]! * p[0]! + m[o + 7]! * p[1]! + m[o + 8]! * p[2]! + m[o + 11]!,
];
const turn = (m: Float64Array, o: number, d: readonly number[]): V3 => [
    m[o]! * d[0]! + m[o + 1]! * d[1]! + m[o + 2]! * d[2]!,
    m[o + 3]! * d[0]! + m[o + 4]! * d[1]! + m[o + 5]! * d[2]!,
    m[o + 6]! * d[0]! + m[o + 7]! * d[1]! + m[o + 8]! * d[2]!,
];

/** Where each axis' nodes begin in arrays that hold every node of the tree, and one past the last node. */
export function firsts(axes: readonly Axis[]): Int32Array {
    const first = new Int32Array(axes.length + 1);
    for (let i = 0; i < axes.length; i++) first[i + 1] = first[i]! + axes[i]!.nodes.length;
    return first;
}

/** Whether wood of this radius at this point rests on the ground. */
const resting = (p: readonly number[], radiusM: number): boolean => p[2]! <= radiusM + 1e-6;

/** The moment that each side axis' wood carries about each of its nodes, as the tree stands: (x, y) of the horizontal
 *  moment vector in newton metres, two numbers a node, at 2 · (first[i] + k). The wood beyond a node is the rest of the
 *  axis and all that grows on it beyond that node. Dead wood carries no needles. The stem's nodes get none. A node that
 *  rests on the ground carries nothing: the ground holds what lies beyond it. */
export function moments(axes: readonly Axis[], n: SagNumbers, leaves: LeafNumbers, radii: readonly Float64Array[], year: number, first = firsts(axes)): Float64Array {
    // weight and first moment of weight (kg and kg·m) carried at each node, from the axes that begin on its shoot
    const carried = new Float64Array(4 * first[axes.length]!), out = new Float64Array(2 * first[axes.length]!);
    for (let i = axes.length - 1; i > 0; i--) {
        const a = axes[i]!, { nodes } = a, r = radii[i]!, base = first[i]!, live = a.died === undefined;
        let w = 0, sx = 0, sy = 0, sz = 0;
        for (let k = nodes.length - 1; k >= 0; k--) {
            const p = nodes[k]!.p, at = base + k, grounded = resting(p, r[k]!);
            if (grounded) { w = 0; sx = 0; sy = 0; sz = 0; }
            out[2 * at] = -G * (sy - w * p[1]);
            out[2 * at + 1] = G * (sx - w * p[0]);
            if (k === 0) break;
            const q = nodes[k - 1]!.p, lengthM = nodes[k]!.along - nodes[k - 1]!.along, rm = (r[k]! + r[k - 1]!) / 2;
            const needles = live ? needlePart(year - nodes[k]!.year, leaves.yearsKept) * (leaves.areaPerShoot + leaves.areaPerM * lengthM) : 0;
            const kg = n.woodKgM3 * Math.PI * rm * rm * lengthM + n.needleKgM2 * needles, on = grounded ? 0 : 1;
            w += kg + on * carried[4 * at]!;
            sx += kg * (p[0] + q[0]) / 2 + on * carried[4 * at + 1]!;
            sy += kg * (p[1] + q[1]) / 2 + on * carried[4 * at + 2]!;
            sz += kg * (p[2] + q[2]) / 2 + on * carried[4 * at + 3]!;
        }
        if (a.parent < 0) continue;
        const to = 4 * (first[a.parent]! + a.from.node);
        carried[to]! += w; carried[to + 1]! += sx; carried[to + 2]! += sy; carried[to + 3]! += sz;
    }
    return out;
}

/** One year of sag, after the year's growth and shedding. `radii` are the axes' radii as forkRadii gives them now.
 *  `setDeg` is the set angle of an axis that has not yet turned towards one of its own. */
export function sagYear(branches: Branches, n: SagNumbers, leaves: LeafNumbers, radii: readonly Float64Array[], setDeg: number, year: number): void {
    const { axes } = branches, first = firsts(axes), m = moments(axes, n, leaves, radii, year, first), e = n.stiffnessGPa * 1e9;
    // each node's move, and whether it moves at all; the stem's nodes stand still
    const moves = new Float64Array(STRIDE * first[axes.length]!), moved = new Uint8Array(first[axes.length]!), r = new Float64Array(9);
    for (let i = 1; i < axes.length; i++) {
        const a = axes[i]!, { nodes } = a, ri = radii[i]!, last = nodes.length - 1, base = first[i]!;
        const held = a.held ?? [];
        while (held.length < 2 * nodes.length) held.push(0);
        a.held = held;
        // the axis' foot moves as the parent's wood it stands on
        const from = a.parent === 0 ? -1 : first[a.parent]! + a.from.node;
        let going = from >= 0 && moved[from] === 1;
        if (going) moves.copyWithin(STRIDE * base, STRIDE * from, STRIDE * from + STRIDE);
        else moves.set(IDENTITY, STRIDE * base);
        moved[base] = going ? 1 : 0;
        let q = nodes[0]!.p;
        if (going) nodes[0] = { ...nodes[0]!, p: place(moves, STRIDE * base, q) };
        const bends = a.died === undefined, rights = bends && a.growing, aim = (a.setDeg ?? setDeg) * DEG;
        for (let k = 1; k <= last; k++) {
            const o = STRIDE * (base + k), p = nodes[k]!.p;
            moves.copyWithin(o, o - STRIDE, o);
            if (bends) {
                // the mean of the moments at the shoot's two ends, less what its wood already holds
                const at = 2 * (base + k), dx = (m[at - 2]! + m[at]!) / 2 - held[2 * k]!, dy = (m[at - 1]! + m[at + 1]!) / 2 - held[2 * k + 1]!;
                const rm = Math.max(n.leastRadiusM, (ri[k]! + ri[k - 1]!) / 2), lengthM = nodes[k]!.along - nodes[k - 1]!.along;
                const size = Math.hypot(dx, dy), bend = n.creep * size * lengthM / (e * Math.PI * rm ** 4 / 4);
                if (size > 0 && bend > 0) {
                    // the shoot turns about the level axis of the moment, carried along with the wood below it this
                    // year, but never past straight down, nor up
                    const [x, y, z] = turn(moves, o, [dx / size, dy / size, 0]), [ax, ay, az] = turn(moves, o, [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!]);
                    const down = Math.acos(Math.max(-1, Math.min(1, -az / Math.hypot(ax, ay, az))));
                    const angle = Math.min(bend, x * ay - y * ax < 0 ? down : Math.PI - down), [fx, fy, fz] = place(moves, o, q);
                    rotation(r, x, y, z, angle);
                    then(moves, o, r, fx, fy, fz);
                    going = true;
                }
            }
            if (rights && year - nodes[k]!.year < n.rightYears && n.rightPart > 0) {
                const [fx, fy, fz] = place(moves, o, q), [tx, ty, tz] = place(moves, o, p), dx = tx - fx, dy = ty - fy, flat = Math.hypot(dx, dy);
                if (flat > 1e-9) {
                    const angle = n.rightPart * (Math.atan2(flat, tz - fz) - aim);
                    rotation(r, dy / flat, -dx / flat, 0, angle);
                    then(moves, o, r, fx, fy, fz);
                    going = true;
                }
            }
            // the ground: the shoot's end rests at its radius, its foot already lies on or above it. It turns up in the
            // plane it hangs in; a shoot that hangs straight down turns up the way it pointed before this year's moves.
            const floor = ri[k]!;
            if (moves[o + 6]! * p[0]! + moves[o + 7]! * p[1]! + moves[o + 8]! * p[2]! + moves[o + 11]! < floor - 1e-9) {
                const [fx, fy, fz] = place(moves, o, q), [tx, ty, tz] = place(moves, o, p);
                {
                    const dx = tx - fx, dy = ty - fy, dz = tz - fz, len = Math.hypot(dx, dy, dz);
                    let [hx, hy] = Math.hypot(dx, dy) > 0.01 * len ? [dx, dy] : [p[0]! - q[0]!, p[1]! - q[1]!];
                    const h = Math.hypot(hx, hy) || 1;
                    hx /= h; hy /= h;
                    const up = Math.max(-1, Math.min(1, (floor - fz) / len)), across = Math.sqrt(1 - up * up);
                    const [ex, ey, ez] = [hx * across * len, hy * across * len, up * len];
                    let [x, y, z] = [dy * ez - dz * ey, dz * ex - dx * ez, dx * ey - dy * ex];
                    const size = Math.hypot(x, y, z);
                    if (size > 1e-12) {
                        x /= size; y /= size; z /= size;
                        rotation(r, x, y, z, Math.acos(Math.max(-1, Math.min(1, (dx * ex + dy * ey + dz * ez) / (len * len)))));
                        then(moves, o, r, fx, fy, fz);
                        going = true;
                    }
                }
            }
            q = p;
            if (going) {
                moved[base + k] = 1;
                nodes[k] = { ...nodes[k]!, p: place(moves, o, p) };
            }
        }
        if (moved[base + last] === 1) a.dir = turn(moves, STRIDE * (base + last), a.dir);
        if (a.buds.some(b => moved[base + b.node] === 1)) {
            a.buds = a.buds.map(b => {
                const o = STRIDE * (base + b.node);
                return moved[base + b.node] === 1 ? { ...b, p: place(moves, o, b.p), dir: turn(moves, o, b.dir), out: turn(moves, o, b.out) } : b;
            });
        }
    }
    // what the wood holds from now on: the moment of the shape it has bent to
    const bent = moments(axes, n, leaves, radii, year, first);
    for (let i = 1; i < axes.length; i++) {
        const held = axes[i]!.held!, at = 2 * first[i]!;
        for (let k = 1; 2 * k < held.length; k++) {
            held[2 * k] = (bent[at + 2 * k - 2]! + bent[at + 2 * k]!) / 2;
            held[2 * k + 1] = (bent[at + 2 * k - 1]! + bent[at + 2 * k + 1]!) / 2;
        }
    }
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
