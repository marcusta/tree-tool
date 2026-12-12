// One part of a tree on its own: a branch with everything it carries, or a single leaf shoot, cut out of the tree's
// meshes as the very geometry that stands in the tree (the same vertices, normals, uv, shade and wind; only moved).
// For judging one part at a time: scripts/engine.ts --only, scripts/lab.ts.
// And what a finished mesh measures (further down): how each branch's foot sits in the wood it grows from at one
// level (meshJoints), how far each leaf card is from the point it hangs from (meshCardGaps), and the tree's sizes
// (treeMeasures: height, crown, first branch, stem): scripts/engine.ts --measures and --parts.
//
// The skeleton keeps no parent links, so they are found here by where each branch's foot lies: on the centre line
// of a branch that comes before it in skeletonBranches. `gapM` is how far off that line the foot is (0 for a
// branch that grew out of its parent's own point).

import { skeletonBranches, type Branch, type Skeleton, type TreeMesh, type TreeSpans, type V3 } from './generator';

export type PartKind = 'trunk' | 'limb' | 'side' | 'twig' | 'stub';

export interface TreePart {
    /** The kind and its number in the skeleton's list of that kind: limb3, side41, twig907; `trunk` for the stem. */
    id: string;
    kind: PartKind;
    branch: Branch;
    /** The small twig one leaf spray hangs on. */
    leafTwig: boolean;
    /** Index of the branch it grows from in the same list, -1 for the stem. */
    parent: number;
    /** Where on the parent its foot sits: the parent's point index, with a fraction between two points. */
    at: number;
    /** Metres from the foot to the parent's centre line, and the parent's radius there. */
    gapM: number;
    parentRadiusM: number;
    /** 0 for the stem, 1 for what grows from it, and so on. */
    order: number;
    children: number[];
    /** The leaf cards that sit on this branch (indices into the skeleton's cards). */
    cards: number[];
}

/** A fork to look at: where a branch leaves its parent, the parent's direction there and the branch's own.
 *  face: for a leaf card on its wood, the card's normal (the side to look at it from). */
export interface PartJoint { name: string; at: V3; along: V3; out: V3; radiusM: number; parentRadiusM: number; gapM: number; face?: V3 }

/** What to keep of a tree: whole branches, cards, and the wood of other branches that reaches into a ball (every
 *  triangle of theirs with a point in it: the piece of the parent a part sits on). In the skeleton's space. */
export interface PartCut {
    kind: 'branch' | 'shoot';
    /** The branch's id, or card<n> for a shoot. */
    id: string;
    branches: number[];
    cards: number[];
    near: { branch: number; centre: V3; radiusM: number }[];
    /** The part's foot: where it leaves the wood that carries it. */
    foot: V3;
    /** The forks worth a close look, the part's own foot first. */
    joints: PartJoint[];
    /** A shoot's card: the way it points, the way across it and its normal. */
    frame?: { a: V3; w: V3; n: V3 };
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = len(a); return n > 1e-12 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 1]; };
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const CELL = 0.3;
/** How much of the wood a shoot sits on goes with it: enough to see the mount, little enough that the shoot fills a picture. */
const SHOOT_WOOD_M = 0.08;

/** Every branch of the skeleton with its parent, its children and its cards, in skeletonBranches order. */
export function treeParts(sk: Skeleton): TreePart[] {
    const list = skeletonBranches(sk);
    const kinds: [PartKind, number][] = [['trunk', 1], ['limb', sk.limbs.length], ['side', sk.sides.length], ['twig', sk.twigs.length], ['stub', sk.stubs.length]];
    const parts: TreePart[] = [];
    for (const [kind, count] of kinds) for (let k = 0; k < count; k++) {
        const branch = list[parts.length]!;
        parts.push({ id: kind === 'trunk' ? 'trunk' : `${kind}${k}`, kind, branch, leafTwig: !!branch.leafTwig, parent: -1, at: 0, gapM: 0, parentRadiusM: 0, order: 0, children: [], cards: [] });
    }
    // the segments of every branch that can carry another, in a grid
    const grid = new Map<string, number[]>();   // cell -> branch, segment pairs
    const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
    const cellOf = (v: number): number => Math.floor(v / CELL);
    parts.forEach((part, b) => {
        if (part.leafTwig || part.kind === 'stub') return;
        const pts = part.branch.pts;
        for (let s = 0; s + 1 < pts.length; s++) {
            const p = pts[s]!, q = pts[s + 1]!;
            for (let x = cellOf(Math.min(p[0], q[0])); x <= cellOf(Math.max(p[0], q[0])); x++)
                for (let y = cellOf(Math.min(p[1], q[1])); y <= cellOf(Math.max(p[1], q[1])); y++)
                    for (let z = cellOf(Math.min(p[2], q[2])); z <= cellOf(Math.max(p[2], q[2])); z++) {
                        const k = key(x, y, z), cell = grid.get(k);
                        if (cell) cell.push(b, s); else grid.set(k, [b, s]);
                    }
        }
    });
    /** The nearest point on the wood of the branches before `before`. A branch met at its own foot is a sister that
     *  leaves the same point, not the parent. */
    const nearest = (p: V3, before: number): { branch: number; at: number; gap: number } => {
        let best = { branch: 0, at: 0, gap: Infinity };
        const cx = cellOf(p[0]), cy = cellOf(p[1]), cz = cellOf(p[2]);
        for (let reach = 1; reach <= 64; reach *= 2) {
            for (let x = cx - reach; x <= cx + reach; x++) for (let y = cy - reach; y <= cy + reach; y++) for (let z = cz - reach; z <= cz + reach; z++) {
                const cell = grid.get(key(x, y, z));
                if (!cell) continue;
                for (let i = 0; i < cell.length; i += 2) {
                    const b = cell[i]!, s = cell[i + 1]!;
                    if (b >= before) continue;
                    const pts = parts[b]!.branch.pts, a = pts[s]!, ab = sub(pts[s + 1]!, a), l2 = dot(ab, ab);
                    const t = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
                    if (s === 0 && t < 1e-9 && b > 0) continue;
                    const gap = len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]));
                    if (gap < best.gap || (gap === best.gap && b < best.branch)) best = { branch: b, at: s + t, gap };
                }
            }
            if (best.gap <= reach * CELL) break;   // nothing nearer can lie outside the cells searched
        }
        return best;
    };
    for (let b = 1; b < parts.length; b++) {
        const part = parts[b]!, hit = nearest(part.branch.pts[0]!, b);
        const parent = parts[hit.branch]!, i = Math.min(Math.floor(hit.at), parent.branch.radii.length - 2);
        part.parent = hit.branch; part.at = hit.at; part.gapM = hit.gap;
        part.parentRadiusM = lerp(parent.branch.radii[i]!, parent.branch.radii[i + 1]!, hit.at - i);
        part.order = parent.order + 1;
        parent.children.push(b);
    }
    // a card on a leaf twig starts at the twig's last point (the same point, not a copy); the others sit on the wood
    const twigEnd = new Map<V3, number>();
    parts.forEach((part, b) => { if (part.leafTwig) twigEnd.set(part.branch.pts[part.branch.pts.length - 1]!, b); });
    sk.cards.forEach((card, c) => { parts[twigEnd.get(card.p) ?? nearest(card.p, parts.length).branch]!.cards.push(c); });
    return parts;
}

/** A branch and all that grows from it: branch indices (the branch first) and the cards they carry. */
export function subtree(parts: TreePart[], root: number): { branches: number[]; cards: number[] } {
    const branches = [root], cards: number[] = [];
    for (let i = 0; i < branches.length; i++) {
        const part = parts[branches[i]!]!;
        cards.push(...part.cards);
        branches.push(...part.children);
    }
    return { branches, cards };
}

/** A branch to stand for the crown's branching: off a bough, not off the stem, and carrying nearest a twenty-fifth of
 *  the tree's leaf cards (some hundred sprays on a park tree: several orders of forks, small enough to see whole). */
export function typicalBranch(parts: TreePart[]): number {
    const total = parts.reduce((s, p) => s + p.cards.length, 0), want = total / 25;
    let best = -1, off = Infinity;
    parts.forEach((part, b) => {
        if (part.order < 2 || part.leafTwig || part.kind === 'stub') return;
        const d = Math.abs(subtree(parts, b).cards.length - want);
        if (d < off) { off = d; best = b; }
    });
    if (best < 0) throw Error('No branch off a bough in this tree');
    return best;
}

/** A leaf shoot to stand for the others: of the cards on a small twig of their own (any card when there are none),
 *  the one of middle length. */
export function typicalShoot(parts: TreePart[], sk: Skeleton): number {
    let cards = parts.flatMap(p => (p.leafTwig ? p.cards : []));
    if (!cards.length) cards = sk.cards.map((_, c) => c);
    if (!cards.length) throw Error('No leaf cards in this tree');
    return cards.sort((a, b) => sk.cards[a]!.len - sk.cards[b]!.len || a - b)[cards.length >> 1]!;
}

const tangent = (b: Branch, at: number): V3 => {
    const i = Math.max(0, Math.min(Math.floor(at), b.pts.length - 2));
    return unit(sub(b.pts[i + 1]!, b.pts[i]!));
};
const jointOf = (parts: TreePart[], b: number, name: string): PartJoint => {
    const part = parts[b]!, pts = part.branch.pts;
    return { name, at: pts[0]!, along: tangent(parts[part.parent]!.branch, part.at), out: unit(sub(pts[1]!, pts[0]!)),
        radiusM: part.branch.radii[0]!, parentRadiusM: part.parentRadiusM, gapM: part.gapM };
};

/** A branch with all it carries, and the piece of its parent it grows from (a ball of five parent radii round the
 *  foot, a quarter of a metre at least). Joints: its own foot, the `forks` thickest forks inside it, and one leaf
 *  twig's foot. */
export function branchCut(parts: TreePart[], root: number, forks = 5): PartCut {
    const part = parts[root]!;
    if (part.parent < 0) throw Error('The stem is the whole tree: pick a branch');
    const { branches, cards } = subtree(parts, root);
    const inner = branches.slice(1).filter(b => !parts[b]!.leafTwig).sort((a, b) => parts[b]!.branch.radii[0]! - parts[a]!.branch.radii[0]! || a - b).slice(0, forks);
    const leafTwig = branches.find(b => parts[b]!.leafTwig);
    return {
        kind: 'branch', id: part.id, branches, cards, foot: part.branch.pts[0]!,
        near: [{ branch: part.parent, centre: part.branch.pts[0]!, radiusM: Math.max(0.25, 5 * part.parentRadiusM) }],
        joints: [jointOf(parts, root, 'foot'), ...inner.map((b, k) => jointOf(parts, b, `fork${k + 1}-${parts[b]!.id}`)),
            ...(leafTwig !== undefined ? [jointOf(parts, leafTwig, `leaftwig-${parts[leafTwig]!.id}`)] : [])],
    };
}

/** One leaf card, the small twig it hangs on when it has one, and the wood within SHOOT_WOOD_M of where that leaves its
 *  shoot. Joints: the twig on the wood (`mount`) and the card on the twig (`leaf`); a card straight on the wood has
 *  the one (`leaf`). */
export function shootCut(parts: TreePart[], sk: Skeleton, card: number): PartCut {
    const c = sk.cards[card];
    if (!c) throw Error(`No card ${card}: the tree has ${sk.cards.length}`);
    const on = parts.findIndex(p => p.cards.includes(card)), part = parts[on]!;
    const frame = { a: unit(c.a), w: unit(c.w), n: unit(cross(c.w, c.a)) };
    if (!part.leafTwig) {
        const pts = part.branch.pts;
        let at = 0, gap = Infinity;   // where on its wood the card sits
        for (let s = 0; s + 1 < pts.length; s++) {
            const ab = sub(pts[s + 1]!, pts[s]!), t = Math.max(0, Math.min(1, dot(sub(c.p, pts[s]!), ab) / Math.max(1e-12, dot(ab, ab))));
            const d = len(sub(c.p, [pts[s]![0] + ab[0] * t, pts[s]![1] + ab[1] * t, pts[s]![2] + ab[2] * t]));
            if (d < gap) { gap = d; at = s + t; }
        }
        const i = Math.min(Math.floor(at), pts.length - 2), r = lerp(part.branch.radii[i]!, part.branch.radii[i + 1]!, at - i);
        return { kind: 'shoot', id: `card${card}`, branches: [], cards: [card], foot: c.p, near: [{ branch: on, centre: c.p, radiusM: SHOOT_WOOD_M }],
            joints: [{ name: 'leaf', at: c.p, along: tangent(part.branch, at), out: c.a, radiusM: r, parentRadiusM: r, gapM: gap, face: frame.n }], frame };
    }
    const pts = part.branch.pts, radii = part.branch.radii, last = pts.length - 1;
    return { kind: 'shoot', id: `card${card}`, branches: [on], cards: [card], foot: pts[0]!, near: [{ branch: part.parent, centre: pts[0]!, radiusM: SHOOT_WOOD_M }],
        joints: [jointOf(parts, on, 'mount'),
            { name: 'leaf', at: c.p, along: unit(sub(pts[last]!, pts[last - 1]!)), out: c.a, radiusM: radii[last]!, parentRadiusM: radii[last]!, gapM: len(sub(c.p, pts[last]!)), face: frame.n }], frame };
}

/** `branch:auto`, `branch:<id>` (limb3, side41, twig907), `shoot:auto` or `shoot:<card number>`. */
export function selectPart(sk: Skeleton, parts: TreePart[], spec: string): PartCut {
    const [what, which] = spec.split(':');
    if (what === 'branch' && which) {
        const b = which === 'auto' ? typicalBranch(parts) : parts.findIndex(p => p.id === which);
        if (b < 0) throw Error(`No branch ${which} in this tree (see parts.json: engine.ts --parts)`);
        return branchCut(parts, b);
    }
    if (what === 'shoot' && which && (which === 'auto' || /^\d+$/.test(which))) return shootCut(parts, sk, which === 'auto' ? typicalShoot(parts, sk) : Number(which));
    throw Error(`--only takes branch:auto, branch:<id>, shoot:auto or shoot:<card number>, not '${spec}'`);
}

/** The point of triangle abc nearest to p (Ericson, Real-Time Collision Detection 5.1.5). */
function nearestOnTriangle(p: V3, a: V3, b: V3, c: V3): V3 {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
    const d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const at = (o: V3, u: V3, s: number, v: V3 = [0, 0, 0], t = 0): V3 => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(a, ab, d1 / (d1 - d3));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(a, ac, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return at(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
    const sum = va + vb + vc;
    return sum > 0 ? at(a, ab, vb / sum, ac, vc / sum) : a;
}

/** The cut's triangles out of one level's mesh, moved by `move`. `scale` is the meshes' scale from the skeleton
 *  (generateTreeParts). A level that draws nothing of the cut in one of its two sub-meshes gets a triangle a fifth
 *  of a millimetre wide at `anchor` there (cut out by the leaf picture's alpha at uv 0, 0): a mesh without bark or
 *  without leaves comes into an engine with one material slot fewer, and the other material lands on it. */
export function cutMesh(mesh: TreeMesh, spans: TreeSpans, cut: PartCut, scale = 1, move: V3 = [0, 0, 0], anchor: V3 = [0, 0, 0]): TreeMesh {
    const out: TreeMesh = { positions: [], normals: [], uv: [], uv3: [], alpha: [], wind: [], bark: [], leaves: [], ...(mesh.shade ? { shade: [] } : {}), ...(mesh.cardPivots ? { cardPivots: [] } : {}) };
    const remap = new Map<number, number>();
    const take = (i: number): number => {
        let j = remap.get(i);
        if (j !== undefined) return j;
        j = out.alpha.length;
        remap.set(i, j);
        out.positions.push(mesh.positions[3 * i]! + move[0], mesh.positions[3 * i + 1]! + move[1], mesh.positions[3 * i + 2]! + move[2]);
        out.normals.push(mesh.normals[3 * i]!, mesh.normals[3 * i + 1]!, mesh.normals[3 * i + 2]!);
        out.uv.push(mesh.uv[2 * i]!, mesh.uv[2 * i + 1]!); out.uv3.push(mesh.uv3[2 * i]!, mesh.uv3[2 * i + 1]!);
        out.alpha.push(mesh.alpha[i]!);
        out.wind.push(mesh.wind[3 * i]!, mesh.wind[3 * i + 1]!, mesh.wind[3 * i + 2]!);
        out.shade?.push(mesh.shade![i]!);
        return j;
    };
    for (const b of cut.branches) for (let k = spans.wood[2 * b]!; k < spans.wood[2 * b + 1]!; k++) out.bark.push(take(mesh.bark[k]!));
    for (const { branch, centre, radiusM } of cut.near) {
        const c: V3 = [centre[0] * scale, centre[1] * scale, centre[2] * scale], r = radiusM * scale;
        for (let k = spans.wood[2 * branch]!; k < spans.wood[2 * branch + 1]!; k += 3) {
            const [i0, i1, i2] = [mesh.bark[k]!, mesh.bark[k + 1]!, mesh.bark[k + 2]!];
            const at = (i: number): V3 => [mesh.positions[3 * i]!, mesh.positions[3 * i + 1]!, mesh.positions[3 * i + 2]!];
            if (len(sub(nearestOnTriangle(c, at(i0), at(i1), at(i2)), c)) <= r) out.bark.push(take(i0), take(i1), take(i2));
        }
    }
    const keep = new Set(cut.cards);
    for (let c = 0, drawn = 0; 2 * c < spans.cards.length; c++) {
        const from = spans.cards[2 * c]!, to = spans.cards[2 * c + 1]!;
        if (to === from) continue;
        if (keep.has(c)) {
            for (let k = from; k < to; k++) out.leaves.push(take(mesh.leaves[k]!));
            const pivot = mesh.cardPivots?.[drawn];
            if (pivot) out.cardPivots!.push([pivot[0] + move[0], pivot[1] + move[1], pivot[2] + move[2]]);
        }
        drawn++;
    }
    for (const list of [out.bark, out.leaves]) {
        if (list.length) continue;
        const first = out.alpha.length;
        for (const [dx, dy] of [[0, 0], [0.0002, 0], [0, 0.0002]] as const) {
            out.positions.push(anchor[0] + dx, anchor[1] + dy, anchor[2]); out.normals.push(0, 0, 1);
            out.uv.push(0, 0); out.uv3.push(0, 0); out.alpha.push(0); out.wind.push(0, 0, 0); out.shade?.push(1);
        }
        list.push(first, first + 1, first + 2);
    }
    return out;
}

// ---- how the parts sit together in a finished mesh ----
// TreePart.gapM is the skeleton's: a foot on its parent's centre line. A level's mesh is another matter: it skips
// centre-line points (segStep), goes round in few sides, and may not draw the parent at all. These measure the
// vertices and triangles of the mesh itself.

/** A branch's foot in one level's mesh: `on` the branch whose wood it should sit in (its parent, or the nearest one
 *  before it that the level draws), `gapM` the furthest any vertex of its foot ring lies outside that wood (0: the
 *  whole ring is inside it, nothing shows), `outside` how many of the ring's `ring` vertices lie outside. */
export interface MeshJoint { on: number; gapM: number; outside: number; ring: number }

/** A gap under this is no gap: a tenth of a millimetre, the mesh's own rounding. */
export const OPEN_JOINT_M = 0.0001;

const pointAt = (m: TreeMesh, i: number): V3 => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!];
const drawn = (spans: TreeSpans, b: number): boolean => spans.wood[2 * b + 1]! > spans.wood[2 * b]!;
const ringMiddle = (mesh: TreeMesh, first: number, count: number): V3 => {
    const c: V3 = [0, 0, 0];
    for (let k = 0; k < count - 1; k++) { const p = pointAt(mesh, first + k); c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    return [c[0] / (count - 1), c[1] / (count - 1), c[2] / (count - 1)];
};

/** A branch's wood as a closed body: its triangles, and a lid over each of its two end rings. */
function solidOf(mesh: TreeMesh, spans: TreeSpans, b: number): V3[] {
    const tris: V3[] = [];
    for (let k = spans.wood[2 * b]!; k < spans.wood[2 * b + 1]!; k++) tris.push(pointAt(mesh, mesh.bark[k]!));
    for (const e of [0, 2]) {
        const first = spans.rings[4 * b + e]!, count = spans.rings[4 * b + e + 1]!;
        if (count < 3) continue;
        const c = ringMiddle(mesh, first, count);
        for (let k = 0; k + 1 < count; k++) tris.push(pointAt(mesh, first + k), pointAt(mesh, first + k + 1), c);
    }
    return tris;
}

// up and aside: from a bough's foot it meets the stem's upper wood, never the roots on the ground
const RAY: V3 = unit([0.5377, 0.3141, 0.7826]);
/** How far p lies outside a closed body: 0 inside it (a ray from p leaves through an odd number of its triangles). */
function outsideBy(p: V3, tris: V3[]): number {
    let crossings = 0, nearest = Infinity;
    for (let t = 0; t < tris.length; t += 3) {
        const a = tris[t]!, b = tris[t + 1]!, c = tris[t + 2]!;
        nearest = Math.min(nearest, len(sub(nearestOnTriangle(p, a, b, c), p)));
        // Moeller-Trumbore
        const e1 = sub(b, a), e2 = sub(c, a), h = cross(RAY, e2), det = dot(e1, h);
        if (Math.abs(det) < 1e-18) continue;
        const s = sub(p, a), u = dot(s, h) / det;
        if (u < 0 || u > 1) continue;
        const q = cross(s, e1), v = dot(RAY, q) / det;
        if (v < 0 || u + v > 1) continue;
        if (dot(e2, q) / det > 1e-12) crossings++;
    }
    return crossings % 2 ? 0 : nearest;
}

/** Every branch's foot in one level's mesh (null: the stem, and a branch the level does not draw). */
export function meshJoints(mesh: TreeMesh, spans: TreeSpans, parts: TreePart[]): (MeshJoint | null)[] {
    const solids = new Map<number, V3[]>();
    return parts.map((part, b) => {
        if (part.parent < 0 || !drawn(spans, b)) return null;
        let on = part.parent;
        while (on > 0 && !drawn(spans, on)) on = parts[on]!.parent;
        let solid = solids.get(on);
        if (!solid) solids.set(on, solid = solidOf(mesh, spans, on));
        const first = spans.rings[4 * b]!, ring = spans.rings[4 * b + 1]! - 1;
        let gapM = 0, outside = 0;
        for (let k = 0; k < ring; k++) {
            const out = outsideBy(pointAt(mesh, first + k), solid);
            if (out > OPEN_JOINT_M) outside++;
            gapM = Math.max(gapM, out);
        }
        return { on, gapM, outside, ring };
    });
}

/** Every leaf card in one level's mesh: how far the card's surface is from the point it hangs from (the end of its
 *  twig, or the point on the wood it was set on), in the mesh's metres. null: a card the level does not draw.
 *  `scale` is the meshes' scale from the skeleton. */
export function meshCardGaps(mesh: TreeMesh, spans: TreeSpans, sk: Skeleton, scale = 1): (number | null)[] {
    return sk.cards.map((card, c) => {
        const from = spans.cards[2 * c]!, to = spans.cards[2 * c + 1]!;
        if (to === from) return null;
        const hang: V3 = [card.p[0] * scale, card.p[1] * scale, card.p[2] * scale];
        let gap = Infinity;
        for (let k = from; k < to; k += 3)
            gap = Math.min(gap, len(sub(nearestOnTriangle(hang, pointAt(mesh, mesh.leaves[k]!), pointAt(mesh, mesh.leaves[k + 1]!), pointAt(mesh, mesh.leaves[k + 2]!)), hang)));
        return gap;
    });
}

export interface JointCount { joints: number; open: number; worstM: number; worst: string | null }
/** The feet of one level counted: how many the level draws, how many of them stand open (a gap over
 *  OPEN_JOINT_M), the widest gap and whose it is; and the same by kind (the leaf sprays' small twigs as leafTwig).
 *  `only` keeps the count to some branches (a part's own). */
export function jointSummary(parts: TreePart[], joints: (MeshJoint | null)[], only?: number[]): JointCount & { byKind: Record<string, JointCount> } {
    const all: JointCount = { joints: 0, open: 0, worstM: 0, worst: null }, byKind: Record<string, JointCount> = {};
    const count = (to: JointCount, id: string, gap: number): void => {
        to.joints++;
        if (gap > OPEN_JOINT_M) to.open++;
        if (gap > to.worstM) { to.worstM = gap; to.worst = id; }
    };
    for (const b of only ?? parts.map((_, i) => i)) {
        const j = joints[b], part = parts[b]!;
        if (!j) continue;
        count(all, part.id, j.gapM);
        count(byKind[part.leafTwig ? 'leafTwig' : part.kind] ??= { joints: 0, open: 0, worstM: 0, worst: null }, part.id, j.gapM);
    }
    return { ...all, byKind };
}

// ---- the tree's sizes ----

export interface TreeMeasures {
    heightM: number;
    /** The leaves: the lowest of them, and their width seen from the side: the widest way, square to that, and the
     *  mean all round. `hull` is their outline seen from above (x, y), for the width from any side. null: no leaves. */
    crown: { baseM: number; widestM: number; acrossM: number; meanM: number; hull: [number, number][] } | null;
    /** The lowest foot of a branch on the stem (dead stubs left out), and whose it is. */
    firstBranchM: number | null;
    firstBranch: string | null;
    /** The stem cut level at some heights: the mean width of the cut through its middle, and that middle (x, y). */
    trunk: { atM: number; diameterM: number; centre: [number, number] }[];
}

/** The outline of some points seen from above, counter-clockwise (Andrew's monotone chain). */
function hullOf(points: [number, number][]): [number, number][] {
    const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const turn = (o: [number, number], a: [number, number], b: [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list: [number, number][]): [number, number][] => {
        const h: [number, number][] = [];
        for (const q of list) {
            while (h.length >= 2 && turn(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop();
            h.push(q);
        }
        h.pop();
        return h;
    };
    return [...half(p), ...half(p.reverse())];
}

/** How wide an outline is along the direction at `deg` degrees from x. */
export function hullWidth(hull: [number, number][], deg: number): number {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    let lo = Infinity, hi = -Infinity;
    for (const [x, y] of hull) { const d = x * c + y * s; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    return hull.length ? hi - lo : 0;
}

/** The sizes of a tree as one level's mesh draws it (the first level: the tree as it stands), in the mesh's metres:
 *  height, the crown's width and lowest leaves, the height of the first branch, and the stem's width at `trunkAtM`
 *  (breast height and just over the root swell). `scale` is the meshes' scale from the skeleton. */
export function treeMeasures(mesh: TreeMesh, spans: TreeSpans, parts: TreePart[], scale = 1, trunkAtM: number[] = [1.3, 0.3]): TreeMeasures {
    let heightM = 0;
    for (let i = 2; i < mesh.positions.length; i += 3) heightM = Math.max(heightM, mesh.positions[i]!);
    const seen = new Set<number>(), leafPoints: [number, number][] = [];
    let baseM = Infinity;
    for (const i of mesh.leaves) {
        if (seen.has(i)) continue;
        seen.add(i);
        leafPoints.push([mesh.positions[3 * i]!, mesh.positions[3 * i + 1]!]);
        baseM = Math.min(baseM, mesh.positions[3 * i + 2]!);
    }
    let crown: TreeMeasures['crown'] = null;
    if (leafPoints.length >= 3) {
        const hull = hullOf(leafPoints);
        let widestM = 0, widestAt = 0, sum = 0;
        for (let deg = 0; deg < 180; deg++) {
            const w = hullWidth(hull, deg);
            sum += w;
            if (w > widestM) { widestM = w; widestAt = deg; }
        }
        crown = { baseM, widestM, acrossM: hullWidth(hull, widestAt + 90), meanM: sum / 180, hull };
    }
    let firstBranchM: number | null = null, firstBranch: string | null = null;
    for (const part of parts) {
        if (part.parent !== 0 || part.kind === 'stub') continue;
        const z = part.branch.pts[0]![2] * scale;
        if (firstBranchM === null || z < firstBranchM) { firstBranchM = z; firstBranch = part.id; }
    }
    const trunk = trunkAtM.filter(h => h < heightM).map(atM => {
        // where the stem's triangles cross the level
        const cut: [number, number][] = [];
        for (let k = spans.wood[0]!; k < spans.wood[1]!; k += 3) {
            const t = [pointAt(mesh, mesh.bark[k]!), pointAt(mesh, mesh.bark[k + 1]!), pointAt(mesh, mesh.bark[k + 2]!)];
            for (let e = 0; e < 3; e++) {
                const a = t[e]!, b = t[(e + 1) % 3]!;
                if ((a[2] - atM) * (b[2] - atM) >= 0) continue;
                const f = (atM - a[2]) / (b[2] - a[2]);
                cut.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]);
            }
        }
        const cx = cut.reduce((s, p) => s + p[0], 0) / Math.max(1, cut.length), cy = cut.reduce((s, p) => s + p[1], 0) / Math.max(1, cut.length);
        const radius = cut.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / Math.max(1, cut.length);
        return { atM, diameterM: 2 * radius, centre: [cx, cy] as [number, number] };
    });
    return { heightM, crown, firstBranchM, firstBranch, trunk };
}
