// One part of a tree on its own (parts.ts): asking for the parts changes nothing in the tree, every branch has the
// parent it grew from, and a cut holds exactly the triangles of what it names. And what is measured in a finished
// mesh: a foot inside its parent's wood has no gap, one beside it has the gap it stands off by; the tree's sizes.
import { expect, test } from 'bun:test';
import { generateTree, generateTreeParts, nearestOnTriangle, scaffoldGuides, spreadGuides, type TreeMesh } from './generator';
import { branchCut, cutMesh, hullWidth, jointSummary, meshCardGaps, meshJoints, selectPart, shootCut, subtree, treeMeasures, treeParts, typicalBranch, typicalShoot, type TreePart } from './parts';
import { presetLods, presetParams, species } from './species';

const sp = species('park-broadleaf'), params = presetParams('park-broadleaf', 'park'), lods = presetLods(sp, 'park')!;
const grown = generateTreeParts(params, sp.materials, 1, lods), parts = treeParts(grown.skeleton);
// the boughs this tree is built on: the drawn ones and those that reach the rest of its crown (the first limbs)
const scaffold = scaffoldGuides(params, 1);

const sound = (m: TreeMesh): void => {
    const n = m.alpha.length;
    expect(m.positions.length).toBe(3 * n);
    expect(m.normals.length).toBe(3 * n);
    expect(m.uv.length).toBe(2 * n);
    expect(m.wind.length).toBe(3 * n);
    expect(m.shade?.length).toBe(n);
    const used = new Set([...m.bark, ...m.leaves]);
    expect(used.size).toBe(n);   // no vertex left over
    expect(Math.max(...used)).toBe(n - 1);
};

test('the tree with its parts is the tree without them, and the spans cover every triangle', () => {
    const plain = generateTree(params, sp.materials, 1, lods);
    grown.tree.lods.forEach((m, i) => {
        expect(m.positions).toEqual(plain.lods[i]!.positions);
        expect(m.bark).toEqual(plain.lods[i]!.bark);
        expect(m.leaves).toEqual(plain.lods[i]!.leaves);
        const s = grown.spans[i]!;
        let wood = 0, cards = 0;
        for (let k = 0; k < s.wood.length; k += 2) wood += s.wood[k + 1]! - s.wood[k]!;
        for (let k = 0; k < s.cards.length; k += 2) cards += s.cards[k + 1]! - s.cards[k]!;
        expect(wood).toBe(m.bark.length);
        expect(cards).toBe(m.leaves.length);
    });
});

test('a grown crown: every branch leaves the wood of a thicker one before it, every card sits on a branch', () => {
    expect(parts[0]!.id).toBe('trunk');
    for (let b = 1; b < parts.length; b++) {
        const p = parts[b]!;
        expect(p.parent).toBeLessThan(b);
        expect(p.gapM).toBeLessThan(1e-9);   // out of the parent's own point
        expect(p.order).toBe(parts[p.parent]!.order + 1);
        expect(parts[p.parent]!.leafTwig).toBe(false);
        expect(parts[p.parent]!.children).toContain(b);
        if (p.leafTwig) expect(p.cards.length).toBe(1);
    }
    expect(parts.reduce((s, p) => s + p.cards.length, 0)).toBe(grown.skeleton.cards.length);
    expect(subtree(parts, 0).branches.length).toBe(parts.length);
});

test('a pine: limbs off the stem, side branches off limbs, twigs off side branches', () => {
    const pine = treeParts(generateTreeParts(presetParams('pine', 'full'), species('pine').materials, 1).skeleton);
    const parentKinds = (kind: string) => [...new Set(pine.filter(p => p.kind === kind).map(p => pine[p.parent]!.kind))];
    expect(parentKinds('limb')).toEqual(['trunk']);
    // side branches and twigs fork again: each hangs on thicker wood or its own kind, never on the stem
    expect(parentKinds('side').sort()).toEqual(['limb', 'side']);
    expect(parentKinds('twig').sort()).toEqual(['limb', 'side', 'twig']);
    for (const p of pine.slice(1)) expect(p.gapM).toBeLessThan(0.01);
});

test('a branch cut holds the branch, all it carries and the piece of its parent at its foot', () => {
    const b = typicalBranch(parts), cut = branchCut(parts, b), own = subtree(parts, b);
    expect(parts[b]!.order).toBeGreaterThanOrEqual(2);
    expect(own.cards.length).toBeGreaterThan(grown.skeleton.cards.length / 50);
    expect(own.cards.length).toBeLessThan(grown.skeleton.cards.length / 12);
    expect(cut.joints[0]!.name).toBe('foot');
    expect(cut.joints.length).toBeGreaterThan(3);
    const m = grown.tree.lods[0]!, s = grown.spans[0]!;
    const span = (list: number[], i: number) => list[2 * i + 1]! - list[2 * i]!;
    const part = cutMesh(m, s, cut, grown.scale, [5, 0, -2]);
    sound(part);
    const woodOwn = own.branches.reduce((n, x) => n + span(s.wood, x), 0);
    expect(part.leaves.length).toBe(own.cards.reduce((n, c) => n + span(s.cards, c), 0));
    expect(part.bark.length).toBeGreaterThan(woodOwn);                                   // a piece of the parent
    expect(part.bark.length).toBeLessThan(woodOwn + span(s.wood, parts[b]!.parent));      // not all of it
    // the same geometry, moved: the cut's first vertex is the branch's first in the tree
    const first = m.bark[s.wood[2 * b]!]!;
    expect(part.positions.slice(0, 3)).toEqual([m.positions[3 * first]! + 5, m.positions[3 * first + 1]!, m.positions[3 * first + 2]! - 2]);
    expect(part.normals.slice(0, 3)).toEqual(m.normals.slice(3 * first, 3 * first + 3));
});

test('a shoot cut holds one card, its own small twig and the wood it sits on', () => {
    const full = generateTreeParts(params, sp.materials, 1, [{ ...lods[0]!, twig: 3, cards: 1, thinEven: 0 }]);
    const fullParts = treeParts(full.skeleton);
    const c = typicalShoot(fullParts, full.skeleton), cut = shootCut(fullParts, full.skeleton, c);
    expect(cut.cards).toEqual([c]);
    expect(cut.branches.length).toBe(1);
    expect(fullParts[cut.branches[0]!]!.leafTwig).toBe(true);
    expect(cut.joints.map(j => j.name)).toEqual(['mount', 'leaf']);
    const s = full.spans[0]!, part = cutMesh(full.tree.lods[0]!, s, cut, full.scale);
    sound(part);
    expect(part.leaves.length).toBe(s.cards[2 * c + 1]! - s.cards[2 * c]!);
    const twig = cut.branches[0]!;
    expect(part.bark.length).toBeGreaterThan(s.wood[2 * twig + 1]! - s.wood[2 * twig]!);
    expect(selectPart(full.skeleton, fullParts, 'shoot:auto').id).toBe(`card${c}`);
    expect(selectPart(full.skeleton, fullParts, `shoot:${c}`).id).toBe(`card${c}`);
    expect(() => selectPart(full.skeleton, fullParts, 'leaf:3')).toThrow();
});

test('a level that draws none of the cut in a sub-mesh still has a triangle there', () => {
    const cut = shootCut(parts, grown.skeleton, typicalShoot(parts, grown.skeleton));
    const far = grown.tree.lods.length - 1;   // no twigs drawn, most cards dropped
    const s = { wood: grown.spans[far]!.wood.map(() => 0), cards: grown.spans[far]!.cards.map(() => 0), rings: grown.spans[far]!.rings.map(() => 0) };
    const part = cutMesh(grown.tree.lods[far]!, s, cut, grown.scale, [0, 0, 0], [1, 2, 3]);
    expect(part.bark.length).toBe(3);
    expect(part.leaves.length).toBe(3);
    expect(part.positions.slice(0, 3)).toEqual([1, 2, 3]);
    sound(part);
});

/** Two straight tubes of `sides` sides as one level's mesh: a parent up z (radius 0.1, 0 to 2 m), and a child
 *  (radius 0.03) out along x from `foot`. */
function twoTubes(foot: [number, number, number], sides = 6) {
    const mesh: TreeMesh = { positions: [], normals: [], uv: [], uv3: [], alpha: [], wind: [], bark: [], leaves: [] };
    const spans = { wood: [] as number[], cards: [] as number[], rings: [] as number[] };
    const tube = (from: [number, number, number], axis: 'x' | 'z', length: number, radius: number): void => {
        const first = mesh.positions.length / 3, woodFrom = mesh.bark.length;
        for (const along of [0, length]) for (let k = 0; k <= sides; k++) {
            const a = 2 * Math.PI * k / sides, u = radius * Math.cos(a), v = radius * Math.sin(a);
            mesh.positions.push(...(axis === 'z' ? [from[0] + u, from[1] + v, from[2] + along] : [from[0] + along, from[1] + u, from[2] + v]));
        }
        for (let k = 0; k < sides; k++) {
            const a = first + k, b = a + 1, c = a + sides + 1, d = c + 1;
            mesh.bark.push(a, b, d, a, d, c);
        }
        spans.wood.push(woodFrom, mesh.bark.length);
        spans.rings.push(first, sides + 1, first + sides + 1, sides + 1);
    };
    tube([0, 0, 0], 'z', 2, 0.1);
    tube(foot, 'x', 1, 0.03);
    const part = (id: string, parent: number): TreePart => ({ id, kind: parent < 0 ? 'trunk' : 'limb', branch: { pts: [], radii: [], len: 0 }, leafTwig: false, parent, at: 0, gapM: 0, parentRadiusM: 0, order: parent + 1, children: [], cards: [] });
    return { mesh, spans, parts: [part('trunk', -1), part('limb0', 0)] };
}

test('a foot inside its parent\'s wood has no gap in the mesh; one that stands off has the gap it stands off by', () => {
    const inside = twoTubes([0, 0, 1]);
    const [stem, foot] = meshJoints(inside.mesh, inside.spans, inside.parts);
    expect(stem).toBeNull();
    expect(foot).toEqual({ on: 0, gapM: 0, outside: 0, ring: 6 });
    expect(jointSummary(inside.parts, [stem!, foot!])).toMatchObject({ joints: 1, open: 0, worstM: 0, worst: null });

    // the whole ring 5 cm clear of the parent's corner on the x axis: its nearest vertex 5 cm off, its furthest
    // (3 cm to the side) 5.83 cm off the flat beside that corner
    const off = twoTubes([0.15, 0, 1]);
    const joints = meshJoints(off.mesh, off.spans, off.parts);
    expect(joints[1]!.outside).toBe(6);
    expect(joints[1]!.gapM).toBeGreaterThan(0.05);
    expect(joints[1]!.gapM).toBeLessThan(0.0584);
    expect(jointSummary(off.parts, joints)).toMatchObject({ joints: 1, open: 1, worst: 'limb0', byKind: { limb: { joints: 1, open: 1 } } });

    // past the parent's far end: outside, though on its centre line (the skeleton's gap would be 0)
    const past = twoTubes([0, 0, 2.02]);
    expect(meshJoints(past.mesh, past.spans, past.parts)[1]!.gapM).toBeGreaterThan(0.019);

    // a parent the level does not draw: measured against the wood before it... here there is none but the stem itself
    const bare = twoTubes([0, 0, 1]);
    bare.spans.wood[2] = bare.spans.wood[3] = 0;
    expect(meshJoints(bare.mesh, bare.spans, bare.parts)[1]).toBeNull();
});

test('every foot and card a level draws is measured, and the tree\'s sizes are the mesh\'s', () => {
    grown.tree.lods.forEach((mesh, i) => {
        const spans = grown.spans[i]!, joints = meshJoints(mesh, spans, parts);
        const drawn = parts.filter((p, b) => p.parent >= 0 && spans.wood[2 * b + 1]! > spans.wood[2 * b]!).length;
        expect(joints.filter(j => j).length).toBe(drawn);
        for (const j of joints) if (j) { expect(j.gapM).toBeGreaterThanOrEqual(0); expect(j.outside).toBeLessThanOrEqual(j.ring); expect(j.gapM > 0.0001).toBe(j.outside > 0); }
        const count = jointSummary(parts, joints);
        expect(count.joints).toBe(drawn);
        expect(Object.values(count.byKind).reduce((n, c) => n + c.joints, 0)).toBe(drawn);
        expect(count.worstM).toBe(Math.max(0, ...joints.map(j => j?.gapM ?? 0)));
        const gaps = meshCardGaps(mesh, spans, grown.skeleton, grown.scale);
        gaps.forEach((g, c) => expect(g === null).toBe(spans.cards[2 * c + 1] === spans.cards[2 * c]));
        // a card is at most its own length from the point it hangs from
        gaps.forEach((g, c) => { if (g !== null) expect(g).toBeLessThan(grown.skeleton.cards[c]!.len * grown.scale * lods[i]!.cardScale); });
    });
    const m = treeMeasures(grown.tree.lods[0]!, grown.spans[0]!, parts, grown.scale);
    expect(m.heightM).toBeCloseTo(grown.tree.heightM, 1);
    expect(m.crown!.acrossM).toBeLessThanOrEqual(m.crown!.widestM);
    expect(m.crown!.meanM).toBeLessThanOrEqual(m.crown!.widestM);
    expect(m.crown!.widestM).toBeLessThan(3 * m.heightM);
    expect(m.crown!.baseM).toBeLessThan(m.heightM);
    expect(m.firstBranchM!).toBeGreaterThan(0);
    expect(m.firstBranchM!).toBeLessThan(m.heightM);
    expect(parts.find(p => p.id === m.firstBranch)!.parent).toBe(0);
    // the stem at breast height: a cut through the stem's own triangles, near twice its radius there
    const breast = m.trunk.find(t => t.atM === 1.3)!, tr = grown.skeleton.trunk;
    const k = tr.pts.findIndex(p => p[2] * grown.scale >= 1.3);
    expect(breast.diameterM).toBeGreaterThan(1.2 * tr.radii[k]! * grown.scale);
    expect(breast.diameterM).toBeLessThan(3.5 * tr.radii[k - 1]! * grown.scale);
    expect(Math.hypot(...breast.centre)).toBeLessThan(0.5);
});

// The unshaped branch starts at its parent's centre. A collar replaces that first ring
// with an asymmetric rim just inside the bark. Check both the anchor and the actual contact.
const withoutCollars = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, collarMinM: 0 })));

test('grown branch collars meet the parent mesh without moving the leaf cards or opening other joints', () => {
    const off = withoutCollars;
    const mesh = grown.tree.lods[0]!, spans = grown.spans[0]!, plain = off.tree.lods[0]!;
    const before = meshJoints(plain, off.spans[0]!, parts), after = meshJoints(mesh, spans, parts);
    let collars = 0;
    for (let b = 1; b < parts.length; b++) {
        const size = (wood: number[]) => wood[2 * b + 1]! - wood[2 * b]!;
        if (before[b]?.outside === 0) expect(after[b]!.outside).toBe(0);
        if (size(spans.wood) === size(off.spans[0]!.wood)) continue;
        expect(parts[b]!.branch.radii[0]!).toBeGreaterThanOrEqual(lods[0]!.collarMinM!);
        expect(after[b]!.outside).toBe(0);
        collars++;
    }
    expect(collars).toBeGreaterThan(0);
    const leaves = (m: TreeMesh) => m.positions.slice(m.leaves[0]! * 3);
    expect(leaves(mesh)).toEqual(leaves(plain));
    for (let i = 1; i < lods.length; i++) expect(grown.tree.lods[i]).toEqual(off.tree.lods[i]);
});

// The parent's own wood swells towards a branch of a collar's girth (lod.shoulder): the same rings and triangles,
// some of the parent's vertices further out, nothing else moved but the collars that sit on that wood.
test('a parent swells towards its thick branches with the rings it has, and nothing else moves', () => {
    expect(lods[0]!.shoulder).toBeGreaterThan(0);
    const flat = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, shoulder: 0 })));
    const mesh = grown.tree.lods[0]!, spans = grown.spans[0]!, plain = flat.tree.lods[0]!;
    // no ring added, no triangle: the same index lists, level for level; the farther levels are untouched
    expect(mesh.bark).toEqual(plain.bark);
    expect(mesh.leaves).toEqual(plain.leaves);
    for (let i = 1; i < lods.length; i++) expect(grown.tree.lods[i]).toEqual(flat.tree.lods[i]);
    const leaves = (m: TreeMesh) => m.positions.slice(m.leaves[0]! * 3);
    expect(leaves(mesh)).toEqual(leaves(plain));
    const at = (m: TreeMesh, i: number): [number, number, number] => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!];
    const far = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    const moved = (b: number): number[] => {
        const ids = new Set<number>();
        for (let k = spans.wood[2 * b]!; k < spans.wood[2 * b + 1]!; k++) ids.add(mesh.bark[k]!);
        return [...ids].filter(i => far(at(mesh, i), at(plain, i)) > 1e-7);
    };
    // the feet a parent can swell towards: grown out of its own point, of a collar's girth
    const thick = (b: number) => parts[b]!.parent > 0 && !parts[b]!.leafTwig && parts[b]!.gapM < 1e-9 && parts[b]!.branch.support?.length === 1
        && parts[b]!.branch.radii[0]! >= lods[0]!.collarMinM!;
    const scale = grown.scale;
    /** How far a point is from a branch's centre line. */
    const offLine = (p: number[], b: number): number => {
        const pts = parts[b]!.branch.pts;
        let best = Infinity;
        for (let s = 0; s + 1 < pts.length; s++) {
            const a = pts[s]!.map(x => x * scale), ab = pts[s + 1]!.map((x, k) => x * scale - a[k]!), l2 = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2;
            const t = Math.max(0, Math.min(1, ((p[0]! - a[0]!) * ab[0]! + (p[1]! - a[1]!) * ab[1]! + (p[2]! - a[2]!) * ab[2]!) / l2));
            best = Math.min(best, far(p, a.map((x, k) => x + ab[k]! * t)));
        }
        return best;
    };
    let swollen = 0, most = 0;
    for (let b = 1; b < parts.length; b++) {
        const ids = moved(b);
        if (!ids.length) continue;
        // its own collar, when it has one, sits on its parent's swollen wood: four rings from its foot ring on
        const collar = spans.wood[2 * b + 1]! - spans.wood[2 * b]! !== withoutCollars.spans[0]!.wood[2 * b + 1]! - withoutCollars.spans[0]!.wood[2 * b]!;
        const tubeFrom = spans.rings[4 * b]! + (collar ? 4 * spans.rings[4 * b + 1]! : 0);
        const own = ids.filter(i => i >= tubeFrom);
        if (own.length < ids.length) expect(moved(parts[b]!.parent).length).toBeGreaterThan(0);
        if (!own.length) continue;
        // its own tube moved: then a thick branch grows from it, and every moved vertex went out from its centre line
        expect(parts[b]!.children.some(thick)).toBe(true);
        swollen++;
        for (const i of own) {
            const step = offLine(at(mesh, i), b) - offLine(at(plain, i), b);
            expect(step).toBeGreaterThan(0);
            most = Math.max(most, step);
        }
    }
    expect(swollen).toBeGreaterThan(8);
    expect(most).toBeGreaterThan(0.005);
    expect(most).toBeLessThan(0.05);
    // and no foot that sat in its parent's wood stands out of it now
    const before = meshJoints(plain, flat.spans[0]!, parts), after = meshJoints(mesh, spans, parts);
    for (let b = 1; b < parts.length; b++) if (before[b]?.outside === 0) expect(after[b]!.outside).toBe(0);
});

test('the bark is led over a collar from the parent: its rim is lit as the parent, nothing but collared branches changes', () => {
    expect(lods[0]!.collarBark).toBe(1);
    const off = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, collarBark: 0 })));
    const mesh = grown.tree.lods[0]!, spans = grown.spans[0]!, plain = off.tree.lods[0]!;
    expect(mesh.bark).toEqual(plain.bark);
    expect(mesh.leaves).toEqual(plain.leaves);
    for (let i = 1; i < lods.length; i++) expect(grown.tree.lods[i]).toEqual(off.tree.lods[i]);
    const collared = (b: number): boolean => spans.wood[2 * b + 1]! - spans.wood[2 * b]! !== withoutCollars.spans[0]!.wood[2 * b + 1]! - withoutCollars.spans[0]!.wood[2 * b]!;
    const owner = new Map<number, number>();
    parts.forEach((_p, b) => { for (let k = spans.wood[2 * b]!; k < spans.wood[2 * b + 1]!; k++) owner.set(mesh.bark[k]!, b); });
    const same = (a: ArrayLike<number>, c: ArrayLike<number>, v: number, n: number): boolean => { for (let k = 0; k < n; k++) if (Math.abs(a[n * v + k]! - c[n * v + k]!) > 1e-9) return false; return true; };
    const changed = new Set<number>();
    for (let v = 0; v < mesh.leaves[0]!; v++) {
        if (same(mesh.positions, plain.positions, v, 3) && same(mesh.normals, plain.normals, v, 3) && same(mesh.uv, plain.uv, v, 2)) continue;
        changed.add(owner.get(v)!);
    }
    expect(changed.size).toBeGreaterThanOrEqual(8);   // 10 on this tree (fewer thick grown branches since the scaffold reaches the shell)
    for (const b of changed) expect(collared(b)).toBe(true);
    // the rim of a led collar points the way its parent's bark does there (out from the parent's centre line), more
    // than a rim that is partly the branch's own round
    const rim = (m: TreeMesh, s: typeof spans, b: number): number => {
        const p = parts[b]!, pp = parts[p.parent]!.branch.pts, foot = p.branch.pts[0]!, j = pp.indexOf(foot);
        const way = [pp[j + 1]![0] - pp[j - 1]![0], pp[j + 1]![1] - pp[j - 1]![1], pp[j + 1]![2] - pp[j - 1]![2]], wl = Math.hypot(...way);
        let sum = 0;
        const first = s.rings[4 * b]!, count = s.rings[4 * b + 1]! - 1;
        for (let k = 0; k < count; k++) {
            const v = first + k, d = [0, 1, 2].map(a => m.positions[3 * v + a]! / grown.scale - foot[a]!);
            const along = (d[0]! * way[0]! + d[1]! * way[1]! + d[2]! * way[2]!) / wl, out = d.map((x, a) => x - along * way[a]! / wl), ol = Math.hypot(...out);
            sum += (m.normals[3 * v]! * out[0]! + m.normals[3 * v + 1]! * out[1]! + m.normals[3 * v + 2]! * out[2]!) / ol;
        }
        return sum / count;
    };
    let led = 0, before = 0;
    for (const b of changed) { led += rim(mesh, spans, b); before += rim(plain, off.spans[0]!, b); }
    expect(led / changed.size).toBeGreaterThan(0.9);
    expect(led).toBeGreaterThan(before);
});

test('welded boughs meet in seams lit as one fold: normals and shade of the stem and its boughs only, and the leader closed on the stem', () => {
    expect(lods[0]!.seam).toBeGreaterThan(0);
    const off = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, seam: 0 })));
    const mesh = grown.tree.lods[0]!, spans = grown.spans[0]!, plain = off.tree.lods[0]!, plainSpans = off.spans[0]!;
    sound(mesh);
    for (let i = 1; i < lods.length; i++) expect(grown.tree.lods[i]).toEqual(off.tree.lods[i]);
    expect(mesh.leaves.length).toBe(plain.leaves.length);
    // a part's vertices in the order they were made
    const vertices = (m: TreeMesh, s: typeof spans, b: number): number[] => [...new Set(m.bark.slice(s.wood[2 * b]!, s.wood[2 * b + 1]!))].sort((x, y) => x - y);
    const guides = scaffold.length, welded = (b: number): boolean => parts[b]!.kind === 'trunk' || (parts[b]!.kind === 'limb' && Number(parts[b]!.id.slice(4)) < guides);
    const leader = parts.findIndex(p => p.kind === 'limb' && p.parent === 0 && p.at > parts[0]!.branch.pts.length - 1 - 1e-6);
    expect(leader).toBeGreaterThan(0);
    let leaned = 0, shaded = 0, sharpest = 1;
    parts.forEach((part, b) => {
        const mine = vertices(mesh, spans, b), was = vertices(plain, plainSpans, b);
        if (b === leader) {
            // one ring more under its foot (a ring's last vertex is a copy of its first), two triangles a side
            expect(mine.length).toBe(was.length + lods[0]!.limb + 1);
            expect(spans.wood[2 * b + 1]! - spans.wood[2 * b]!).toBe(plainSpans.wood[2 * b + 1]! - plainSpans.wood[2 * b]! + 6 * lods[0]!.limb);
            return;
        }
        expect(mine.length).toBe(was.length);
        for (let k = 0; k < mine.length; k++) {
            const v = mine[k]!, w = was[k]!;
            for (let a = 0; a < 3; a++) expect(mesh.positions[3 * v + a]).toBe(plain.positions[3 * w + a]!);
            expect(mesh.uv[2 * v]).toBe(plain.uv[2 * w]!);
            const turn = mesh.normals[3 * v]! * plain.normals[3 * w]! + mesh.normals[3 * v + 1]! * plain.normals[3 * w + 1]! + mesh.normals[3 * v + 2]! * plain.normals[3 * w + 2]!;
            const dark = mesh.shade![v]! / plain.shade![w]!;
            if (!welded(b)) {
                if (turn < 1 - 1e-9 || dark !== 1) throw Error(`${part.id} changed and is not welded`);
                continue;
            }
            expect(dark).toBeLessThanOrEqual(1);
            expect(dark).toBeGreaterThan(0.1);
            expect(turn).toBeGreaterThan(0.5);   // a normal leans, never turns round: within 60 degrees of what it was
            if (turn < 1 - 1e-6) leaned++;
            if (dark < 1) shaded++;
            sharpest = Math.min(sharpest, dark);
        }
    });
    expect(leaned).toBeGreaterThan(100);
    expect(shaded).toBeGreaterThan(40);
    expect(sharpest).toBeLessThan(0.7);   // some crotch is deep enough to lose a third of its sky
    // the leader's foot is inside the stem now; before, its first ring stood centimetres off the stem's last
    const now = meshJoints(mesh, spans, parts)[leader]!, before = meshJoints(plain, plainSpans, parts)[leader]!;
    expect(before.gapM).toBeGreaterThan(0.03);
    expect(now.gapM).toBeLessThan(0.002);
    expect(mesh.bark.length - plain.bark.length).toBe(6 * lods[0]!.limb);
});

test('a branch carries its parent\'s bark over its joint for a shader to blend: beside the mesh, which is as it was', () => {
    expect(lods[0]!.barkBlend).toBeGreaterThan(0);
    const off = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, barkBlend: 0 })));
    const mesh = grown.tree.lods[0]!, spans = grown.spans[0]!, lead = mesh.lead!;
    // nothing a shader without the blend reads has changed, and the farther levels carry nothing
    expect(off.tree.lods[0]!.lead).toBeUndefined();
    expect({ ...mesh, lead: undefined }).toEqual({ ...off.tree.lods[0]!, lead: undefined });
    for (let i = 1; i < lods.length; i++) expect(grown.tree.lods[i]).toEqual(off.tree.lods[i]);
    expect(lead.length).toBe(3 * mesh.alpha.length);
    const vertices = (b: number): number[] => [...new Set(mesh.bark.slice(spans.wood[2 * b]!, spans.wood[2 * b + 1]!))];
    const at = (v: number): number[] => [mesh.positions[3 * v]!, mesh.positions[3 * v + 1]!, mesh.positions[3 * v + 2]!];
    // the stem and the leaves have no parent: no weight there
    for (const v of vertices(0)) expect(lead[3 * v + 2]).toBe(0);
    for (const v of mesh.leaves) expect(lead[3 * v + 2]).toBe(0);
    let blended = 0, full = 0, checked = 0, worst = 0;
    const kinds = new Set<string>();
    parts.forEach((part, b) => {
        if (!b) return;
        const mine = vertices(b), weights = mine.map(v => lead[3 * v + 2]!);
        for (const w of weights) { expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(1); }
        if (!weights.some(w => w > 0)) return;
        blended++;
        kinds.add(part.kind);
        expect(part.leafTwig).toBe(false);
        // the weight is at the joint: the branch's far end has its own bark alone
        const foot = part.branch.pts[0]!.map(x => x * grown.scale), off = (v: number): number => Math.hypot(...at(v).map((x, k) => x - foot[k]!));
        expect(lead[3 * mine.reduce((far, v) => off(v) > off(far) ? v : far) + 2]).toBe(0);
        // where most of the parent's bark shows at the parent's side, it is the bark the parent has there: the same
        // place in its texture as the nearest point of the parent's side (give or take whole turns round the parent).
        // A vertex sunk in the parent's wood is not seen: it takes the bark of where the branch comes out, so that
        // the span from it to the first vertex outside is one piece of the parent's bark.
        const line = parts[part.parent]!.branch;
        const sunk = (v: number): number => {
            const p = at(v).map(x => x / grown.scale);
            let deepest = Infinity;
            for (let j = 0; j + 1 < line.pts.length; j++) {
                const a = line.pts[j]!, ab = [0, 1, 2].map(k => line.pts[j + 1]![k]! - a[k]!), ap = [0, 1, 2].map(k => p[k]! - a[k]!);
                const t = Math.max(0, Math.min(1, (ap[0]! * ab[0]! + ap[1]! * ab[1]! + ap[2]! * ab[2]!) / (ab[0]! * ab[0]! + ab[1]! * ab[1]! + ab[2]! * ab[2]!)));
                const r = line.radii[j]! + (line.radii[j + 1]! - line.radii[j]!) * t;
                deepest = Math.min(deepest, Math.hypot(ap[0]! - ab[0]! * t, ap[1]! - ab[1]! * t, ap[2]! - ab[2]! * t) / r - 1);
            }
            return -deepest;   // in parts of the parent's radius; under 0 = outside it
        };
        for (const v of mine) {
            if (lead[3 * v + 2]! < 0.6 || sunk(v) > 0) continue;
            // the parent's bark at the point of its side nearest the vertex
            const p = at(v) as [number, number, number];
            let nearest = Infinity, pu = 0, pv = 0;
            for (let k = spans.wood[2 * part.parent]!; k < spans.wood[2 * part.parent + 1]!; k += 3) {
                const c = [0, 1, 2].map(q => at(mesh.bark[k + q]!) as [number, number, number]);
                const on = nearestOnTriangle(p, c[0]!, c[1]!, c[2]!), d = Math.hypot(p[0] - on[0], p[1] - on[1], p[2] - on[2]);
                if (d >= nearest) continue;
                nearest = d;
                // its place in the triangle, by the areas opposite each corner
                const area = (a: number[], b: number[], o: number[]): number => Math.hypot(
                    (a[1]! - o[1]!) * (b[2]! - o[2]!) - (a[2]! - o[2]!) * (b[1]! - o[1]!), (a[2]! - o[2]!) * (b[0]! - o[0]!) - (a[0]! - o[0]!) * (b[2]! - o[2]!),
                    (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!));
                const w = [area(c[1]!, c[2]!, on), area(c[2]!, c[0]!, on), area(c[0]!, c[1]!, on)], sum = w[0]! + w[1]! + w[2]! || 1;
                pu = pv = 0;
                for (let q = 0; q < 3; q++) { pu += w[q]! / sum * mesh.uv[2 * mesh.bark[k + q]!]!; pv += w[q]! / sum * mesh.uv[2 * mesh.bark[k + q]! + 1]!; }
            }
            if (nearest > 0.08) continue;   // past the stem's open top: the bark goes on as the stem would, there is none to compare
            full++;
            const du = lead[3 * v]! - pu, dv = lead[3 * v + 1]! - pv;
            worst = Math.max(worst, Math.abs(du - Math.round(du)), Math.abs(dv));
            checked++;
        }
    });
    expect(blended).toBeGreaterThan(20);   // the welded boughs and the branches with a collar
    expect(kinds.has('limb')).toBe(true); expect(kinds.has('side')).toBe(true);
    expect(full).toBeGreaterThan(50);   // 70 on this tree
    expect(worst).toBeLessThan(0.1);   // within a tenth of a repeat of the parent's bark
    expect(checked).toBe(full);
    // a part cut out for the lab keeps it
    const cut = branchCut(parts, parts.findIndex(p => p.id === 'limb9')), part = cutMesh(mesh, spans, cut, grown.scale);
    expect(part.lead!.length).toBe(3 * part.alpha.length);
    expect(part.lead!.filter((_w, i) => i % 3 === 2 && _w > 0).length).toBeGreaterThan(10);
});

test('a branch too thin for a collar stands on its parent\'s wood: only its first ring moves, into the parent, never out of it', () => {
    expect(lods[0]!.smallFoot).toBeGreaterThan(1);
    const off = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, smallFoot: 0 })));
    const mesh = grown.tree.lods[0]!, spans = grown.spans[0]!, plain = off.tree.lods[0]!;
    // no ring added, no triangle; the farther levels are untouched
    expect(mesh.bark).toEqual(plain.bark);
    expect(mesh.leaves).toEqual(plain.leaves);
    for (let i = 1; i < lods.length; i++) expect(grown.tree.lods[i]).toEqual(off.tree.lods[i]);
    const at = (m: TreeMesh, i: number): number[] => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!];
    const far = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    const firstRing = new Map<number, number>();   // vertex -> the branch whose first ring it is in
    parts.forEach((_p, b) => { for (let k = 0; b && k < spans.rings[4 * b + 1]!; k++) firstRing.set(spans.rings[4 * b]! + k, b); });
    const seated = new Set<number>();
    let widest = 0;
    for (let v = 0; v < mesh.leaves[0]!; v++) {
        if (far(at(mesh, v), at(plain, v)) < 1e-7) continue;
        const b = firstRing.get(v);
        expect(b).toBeDefined();   // nothing but first rings
        const p = parts[b!]!, parent = parts[p.parent]!;
        expect(p.leafTwig).toBe(false);
        expect(p.branch.support?.length).toBe(1);
        seated.add(b!);
        // the ring's point lies in the round of the parent at the foot: off its centre line by less than its radius
        const foot = p.branch.pts[0]!, pp = parent.branch.pts, j = pp.indexOf(foot);
        expect(j).toBeGreaterThan(0); expect(j).toBeLessThan(pp.length - 1);
        const way = [pp[j + 1]![0] - pp[j - 1]![0], pp[j + 1]![1] - pp[j - 1]![1], pp[j + 1]![2] - pp[j - 1]![2]], wl = Math.hypot(...way);
        const d = at(mesh, v).map((x, k) => x / grown.scale - foot[k]!), along = (d[0]! * way[0]! + d[1]! * way[1]! + d[2]! * way[2]!) / wl;
        const out = Math.sqrt(Math.max(0, d[0]! * d[0]! + d[1]! * d[1]! + d[2]! * d[2]! - along * along));
        expect(out).toBeLessThan(parent.branch.radii[j]!);
        // and no further along the branch than its second point
        expect(Math.hypot(...d)).toBeLessThan(far(p.branch.pts[1]!, foot) + parent.branch.radii[j]! * 2);
        widest = Math.max(widest, out / p.branch.radii[0]!);
    }
    expect(seated.size).toBeGreaterThan(50);   // drawn thin branches under the collar limit that stand on a round parent
    expect(widest).toBeGreaterThan(1.2);   // some stand wider than their own girth
    // a branch with a collar keeps its collar; the feet stand open no more than they did
    const open = (g: typeof grown): number => jointSummary(parts, meshJoints(g.tree.lods[0]!, g.spans[0]!, parts)).open;
    expect(open(grown)).toBeLessThan(open(off) * 1.05 + 1);
});

test('a grown shoot leaves along its parent\'s way and curves into its course: no branch, fork or leaf more or less', () => {
    const asGrown = generateTreeParts({ ...params, grown: { ...params.grown, leaveDeg: 0 } }, sp.materials, 1, lods);
    const before = treeParts(asGrown.skeleton);
    expect(params.grown.leaveDeg).toBeGreaterThan(0);
    expect(before.length).toBe(parts.length);
    const sub = (a: number[], b: number[]): number[] => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
    const between = (a: number[], b: number[]): number =>
        Math.acos(Math.max(-1, Math.min(1, (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (Math.hypot(...a) * Math.hypot(...b))))) * 180 / Math.PI;
    const guides = new Set(grown.skeleton.limbs.slice(0, scaffold.length));
    // the angle between a branch's first span and its parent's way at the foot; the turn at its first point
    const leaving = (all: TreePart[], own: Set<unknown>): { leave: number[]; offGuide: number[]; turn: number[] } => {
        const out = { leave: [] as number[], offGuide: [] as number[], turn: [] as number[] };
        all.forEach((p, b) => {
            if (!b || p.leafTwig || own.has(p.branch)) return;
            const pts = p.branch.pts, par = all[p.parent]!, pp = par.branch.pts, i = Math.min(Math.floor(p.at), pp.length - 2);
            const way = p.at - i < 1e-6 && i > 0 ? sub(pp[i + 1]!, pp[i - 1]!) : sub(pp[i + 1]!, pp[i]!);
            const a = between(sub(pts[1]!, pts[0]!), way);
            out.leave.push(a);
            if (p.parent === 0 || own.has(par.branch)) out.offGuide.push(a);
            if (pts.length > 2) out.turn.push(between(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[1]!)));
        });
        return out;
    };
    const median = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1]!;
    const share = (v: number[], over: number): number => v.filter(x => x > over).length / v.length;
    const was = leaving(before, new Set(asGrown.skeleton.limbs.slice(0, scaffold.length))), now = leaving(parts, guides);
    expect(now.leave.length).toBe(was.leave.length);
    expect(was.offGuide.length).toBeGreaterThan(40);
    // as they grew, most shoots on a guide stand straight out from their bud; now none does, on a guide or elsewhere
    expect(median(was.offGuide)).toBeGreaterThan(75);
    expect(share(was.offGuide, 80)).toBeGreaterThan(0.4);
    expect(median(now.offGuide)).toBeGreaterThan(40); expect(median(now.offGuide)).toBeLessThan(58);
    expect(Math.max(...now.leave)).toBeLessThan(75);
    // the narrower a fork, the less it is turned, fork by fork (with the bow limited, sagMaxDeg, shoots no longer
    // fall in beside their parents: the narrowest eighth of the forks as grown stands at 48 degrees, not at 27, so
    // that eighth is no longer the measure of a narrow fork)
    const turned = (from: number, to: number): number[] => was.leave.flatMap((a, k) => a >= from && a < to ? [Math.abs(now.leave[k]! - a)] : []);
    expect(turned(0, 40).length).toBeGreaterThan(15);
    expect(median(turned(0, 40))).toBeLessThan(8);
    expect(median(turned(0, 40))).toBeLessThan(0.5 * median(turned(60, 80)));
    // no corner at the first point: fewer sharp turns there than before, not more
    expect(share(now.turn, 20)).toBeLessThan(share(was.turn, 20));
    expect(median(now.turn)).toBeLessThanOrEqual(median(was.turn) + 1);
    // the same wood and leaves, moved: every branch with the points, girths and parent it had, every card within a metre and a half
    parts.forEach((p, b) => {
        expect(p.branch.pts.length).toBe(before[b]!.branch.pts.length);
        expect(p.branch.radii).toEqual(before[b]!.branch.radii);
        expect(p.parent).toBe(before[b]!.parent);
    });
    expect(grown.skeleton.cards.length).toBe(asGrown.skeleton.cards.length);
    let far = 0;
    grown.skeleton.cards.forEach((c, i) => { far = Math.max(far, Math.hypot(...sub(c.p, asGrown.skeleton.cards[i]!.p))); });
    expect(far).toBeGreaterThan(0.1); expect(far).toBeLessThan(1.5);
    // the guides are not touched
    grown.skeleton.limbs.slice(0, scaffold.length).forEach((g, i) => expect(g.pts).toEqual(asGrown.skeleton.limbs[i]!.pts));
    expect(grown.tree.lods[0]!.leaves.length).toBe(asGrown.tree.lods[0]!.leaves.length);
});

test('shoot curves recover growth lengths and spread sharp turns without adding branches or cards', () => {
    const off = generateTreeParts({ ...params, grown: { ...params.grown, bendRadiusM: 0 } }, sp.materials, 1, [lods[0]!]);
    const before = treeParts(off.skeleton);
    expect(grown.tree.counts).toEqual(off.tree.counts);
    const bends = (all: TreePart[]) => {
        let sharp = 0, maxError = 0;
        const limit = Math.cos(25 * Math.PI / 180);
        all.forEach(({ branch, leafTwig }, b) => {
            if (b <= scaffold.length || leafTwig) return;
            let prev: number[] | undefined;
            for (let i = 1; i < branch.pts.length; i++) {
                const span = branch.pts[i]!.map((v, k) => v - branch.pts[i - 1]![k]!);
                const len = Math.hypot(...span);
                maxError = Math.max(maxError, Math.abs(len - params.grown.stepM));
                if (prev) {
                    const dot = span[0]! * prev[0]! + span[1]! * prev[1]! + span[2]! * prev[2]!;
                    if (dot < limit * len * Math.hypot(...prev)) sharp++;
                }
                prev = span;
            }
        });
        return { sharp, maxError };
    };
    const was = bends(before), now = bends(parts);
    expect(was.maxError).toBeGreaterThan(0.01);
    expect(now.maxError).toBeLessThan(1e-8);
    expect(now.sharp).toBeLessThan(was.sharp);
});

test('load support thickens overloaded guide ends and reduces sag without growing more shoots', () => {
    // measured without the limit on the bow (sagMaxDeg): with it the same shoots are held up either way
    const free = { ...params.grown, sagMaxDeg: 0 };
    const off = generateTreeParts({ ...params, grown: { ...free, loadSupport: 0 } }, sp.materials, 1, lods);
    const on = generateTreeParts({ ...params, grown: free }, sp.materials, 1, lods), parts = treeParts(on.skeleton);
    const before = treeParts(off.skeleton);
    expect(on.tree.counts).toEqual(off.tree.counts);
    expect(grown.tree.counts).toEqual(off.tree.counts);
    const rise = ({ pts }: TreePart['branch']) => {
        const last = pts.length - 1;
        return pts[Math.round(0.75 * last)]![2] - pts[Math.round(0.25 * last)]![2];
    };
    let reinforced = 0, recovered = 0;
    parts.forEach(({ branch, leafTwig, id }, b) => {
        if (leafTwig || !b) return;
        const old = before[b]!.branch;
        expect(id).toBe(before[b]!.id);
        if (b <= scaffold.length) {
            expect(branch.pts).toEqual(old.pts);
            expect(branch.radii[0]).toBe(old.radii[0]);
            if (branch.radii.at(-1)! > old.radii.at(-1)!) reinforced++;
        } else if (old.len >= 2 && branch.radii[0]! > old.radii[0]! && rise(old) < 0 && rise(branch) > 0) {
            recovered++;
        }
    });
    expect(reinforced).toBeGreaterThan(0);
    expect(recovered).toBeGreaterThan(0);
});

test('tip lift turns free ends up without shifting forks, stretching wood or adding triangles', () => {
    const off = generateTreeParts({ ...params, grown: { ...params.grown, tipLift: 0 } }, sp.materials, 1, lods);
    const before = treeParts(off.skeleton);
    expect(grown.tree.counts).toEqual(off.tree.counts);
    grown.tree.lods.forEach((m, i) => {
        expect(Math.abs(m.bark.length - off.tree.lods[i]!.bark.length)).toBeLessThanOrEqual(0.02 * m.bark.length);
        expect(m.leaves.length).toBe(off.tree.lods[i]!.leaves.length);
    });
    let lifted = 0, hanging = 0;
    parts.forEach((p, b) => {
        if (p.leafTwig || !b) return;
        const old = before[b]!.branch, branch = p.branch;
        expect(p.parent).toBe(before[b]!.parent);
        expect(branch.pts.slice(0, 2)).toEqual(old.pts.slice(0, 2));
        expect(branch.len).toBeCloseTo(old.len, 9);
        if (old.len < 1 || old.pts.length < 4) return;
        const dz = (wood: typeof old, k: number) => wood.pts.at(-k)![2] - wood.pts.at(-k - 1)![2];
        if (dz(old, 1) < 0 && dz(branch, 1) > 0) lifted++;
        if (dz(branch, 3) < 0 && dz(branch, 1) < 0) hanging++;
    });
    expect(lifted).toBeGreaterThan(5);
    expect(hanging).toBeGreaterThan(lifted);
});

test('spending rings on bends reduces the worst centre-line error with fewer triangles and the same leaves', () => {
    const plain = lods.slice(0, 2).map(l => ({ ...l, collarMinM: 0, smallFoot: 0 }));
    const stride = generateTreeParts(params, sp.materials, 1, plain.map(l => ({ ...l, curveShare: 0 })));
    const curved = generateTreeParts(params, sp.materials, 1, plain);
    const worst = (g: typeof grown, level: number) => {
        const { rings, wood } = g.spans[level]!, m = g.tree.lods[level]!;
        let max = 0;
        parts.forEach(({ branch, kind, leafTwig }, i) => {
            if (leafTwig || (kind !== 'side' && kind !== 'twig') || wood[2 * i] === wood[2 * i + 1]) return;
            // Recover each drawn segment from the rings, excluding the duplicate vertex at the UV seam.
            const line: number[][] = [], stride = rings[4 * i + 1]!;
            for (let h = rings[4 * i]!; h <= rings[4 * i + 2]!; h += stride) {
                line.push([0, 1, 2].map(axis => {
                    let sum = 0;
                    for (let k = 0; k < stride - 1; k++) sum += m.positions[3 * (h + k) + axis]!;
                    return sum / ((stride - 1) * g.scale);
                }));
            }
            for (const p of branch.pts) {
                let best = Infinity;
                for (let j = 1; j < line.length; j++) {
                    const a = line[j - 1]!, v = line[j]!.map((x, k) => x - a[k]!);
                    const w = p.map((x, k) => x - a[k]!);
                    const t = Math.max(0, Math.min(1, w.reduce((s, x, k) => s + x * v[k]!, 0) / Math.hypot(...v) ** 2));
                    best = Math.min(best, Math.hypot(...w.map((x, k) => x - t * v[k]!)));
                }
                max = Math.max(max, best);
            }
        });
        return max;
    };
    const leaves = (m: TreeMesh) => m.positions.slice(m.leaves[0]! * 3);
    curved.tree.lods.forEach((m, i) => {
        expect(worst(curved, i)).toBeLessThan(worst(stride, i));
        expect(m.bark.length).toBeLessThan(stride.tree.lods[i]!.bark.length);
        expect(leaves(m)).toEqual(leaves(stride.tree.lods[i]!));
    });
});

test('simplifying a grown crown keeps the wood and ring centres that support its visible branches', () => {
    // plain first rings (no collar, no foot laid on the parent): the middle of every ring is its centre-line point
    const plainFeet = generateTreeParts(params, sp.materials, 1, lods.map(l => ({ ...l, collarMinM: 0, smallFoot: 0 })));
    plainFeet.tree.lods.forEach((mesh, level) => {
        const { rings, wood } = plainFeet.spans[level]!;
        const drawn = (i: number) => wood[2 * i + 1]! > wood[2 * i]!;
        const centres = parts.map(() => new Set<string>());
        const key = (x: number, y: number, z: number) => [x, y, z].map(v => Math.round(v * 1e6)).join(',');
        // Branch tubes have a fixed number of sides and repeat the seam vertex on each ring.
        parts.forEach((_, i) => {
            if (!i || !drawn(i)) return;
            const first = rings[4 * i]!, last = rings[4 * i + 2]!, stride = rings[4 * i + 1]!;
            for (let start = first; start <= last; start += stride) {
                const mid = (axis: number) => {
                    let sum = 0;
                    for (let k = 0; k < stride - 1; k++) sum += mesh.positions[3 * (start + k) + axis]!;
                    return sum / (stride - 1);
                };
                centres[i]!.add(key(mid(0), mid(1), mid(2)));
            }
        });
        let checked = 0;
        parts.forEach((part, i) => {
            if (!drawn(i) || part.parent <= 0) return;
            expect(drawn(part.parent)).toBe(true);
            const parent = parts[part.parent]!.branch, lo = Math.floor(part.at), hi = Math.ceil(part.at);
            // Recover the anchors independently from the skeleton, including a leaf twig between samples.
            for (const j of [lo, hi]) {
                if (Math.abs(j - part.at) >= 1 - 1e-8) continue;
                const [x, y, z] = parent.pts[j]!;
                const scale = plainFeet.scale;
                expect(centres[part.parent]!.has(key(x * scale, y * scale, z * scale))).toBe(true);
            }
            checked++;
        });
        expect(checked).toBeGreaterThan(0);
    });
});

test('a scaffold of its own per tree: the drawn boughs turned, stretched and moved within limits, the same for the same seed', () => {
    const drawn = params.boughGuides, end = (g: typeof drawn[number]) => g.points[g.points.length - 1]!;
    const az = (g: typeof drawn[number]) => Math.atan2(end(g)[1], end(g)[0]), gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    expect(params.guideSpread).toBe(1);
    // no spread: the drawn scaffold itself
    expect(spreadGuides({ ...params, guideSpread: 0 }, 1)).toBe(drawn);
    const turned: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
        const own = spreadGuides(params, seed);
        expect(own).toEqual(spreadGuides(params, seed));
        expect(own.length).toBe(drawn.length);
        own.forEach((g, i) => {
            const d = drawn[i]!;
            expect(g.parent).toBe(d.parent); expect(g.radius).toBe(d.radius); expect(g.points.length).toBe(d.points.length);
            if (d.at >= 0.98) expect(g.at).toBe(d.at);                       // the leader stays on the stem's top
            else expect(Math.abs(g.at - d.at)).toBeLessThanOrEqual(d.parent === -1 ? 0.0601 : 0.1201);
            for (const q of g.points) { expect(Math.hypot(q[0], q[1])).toBeLessThanOrEqual(0.8801); expect(q[2]).toBeLessThanOrEqual(0.9001); expect(q[2]).toBeGreaterThan(params.stemEndsAt * 0.5); }
            for (let k = 1; k < g.points.length; k++) if (d.points[k]![2] > d.points[k - 1]![2]) expect(g.points[k]![2]).toBeGreaterThanOrEqual(g.points[k - 1]![2]);   // what rose still rises
        });
        // the boughs off the stem keep at least 60 % of the gap they were drawn with
        const mains = drawn.flatMap((g, i) => g.parent === -1 ? [i] : []);
        for (const a of mains) for (const b of mains) if (a < b) expect(gap(az(own[a]!), az(own[b]!))).toBeGreaterThanOrEqual(0.6 * gap(az(drawn[a]!), az(drawn[b]!)) - 1e-9);
        turned.push(...own.map((g, i) => gap(az(g), az(drawn[i]!)) * 180 / Math.PI));
    }
    // a real spread: half the boughs turned more than 5 degrees, none thrown across the crown
    expect(turned.slice().sort((a, b) => a - b)[Math.floor(turned.length / 2)]!).toBeGreaterThan(5);
    expect(Math.max(...turned)).toBeLessThan(75);
    // two trees no longer share a scaffold, and one seed still gives one tree
    const one = generateTreeParts(params, sp.materials, 1, lods).skeleton, two = generateTreeParts(params, sp.materials, 2, lods).skeleton;
    const endOf = (sk: typeof one, i: number) => sk.limbs[i]!.pts[sk.limbs[i]!.pts.length - 1]!;
    const apart = drawn.map((_, i) => Math.hypot(endOf(one, i)[0] - endOf(two, i)[0], endOf(one, i)[1] - endOf(two, i)[1], endOf(one, i)[2] - endOf(two, i)[2]));
    expect(apart.filter(d => d > 0.5).length).toBeGreaterThanOrEqual(6);
    drawn.forEach((_, i) => expect(grown.skeleton.limbs[i]!.pts).toEqual(one.limbs[i]!.pts));
    // every bough still starts in its parent's wood
    drawn.forEach((g, i) => {
        const parent = g.parent === -1 ? one.trunk : one.limbs[g.parent]!, foot = one.limbs[i]!.pts[0]!;
        let best = Infinity, r = 0;
        parent.pts.forEach((q, k) => { const d = Math.hypot(q[0] - foot[0], q[1] - foot[1], q[2] - foot[2]); if (d < best) { best = d; r = parent.radii[k]!; } });
        expect(best).toBeLessThan(Math.max(r, 0.4));
    });
});

test('a shoot bows under its load only so far: fewer free ends hang, with the same forks, wood and leaves', () => {
    expect(params.grown.sagMaxDeg).toBe(20);
    const free = generateTreeParts({ ...params, grown: { ...params.grown, sagMaxDeg: 0 } }, sp.materials, 1, lods), was = treeParts(free.skeleton);
    const guides = scaffold.length;
    // the same tree but for the bow: every branch on the same parent at the same place, the same cards and triangles
    expect(parts.length).toBe(was.length);
    parts.forEach((part, b) => { expect(part.parent).toBe(was[b]!.parent); expect(part.at).toBeCloseTo(was[b]!.at, 6); expect(part.cards.length).toBe(was[b]!.cards.length); });
    for (let b = 1; b <= guides; b++) expect(parts[b]!.branch.pts).toEqual(was[b]!.branch.pts);
    expect(grown.skeleton.cards.length).toBe(free.skeleton.cards.length);
    grown.tree.lods.forEach((lod, i) => { expect(lod.leaves.length).toBe(free.tree.lods[i]!.leaves.length); expect(Math.abs(lod.bark.length - free.tree.lods[i]!.bark.length)).toBeLessThanOrEqual(0.06 * lod.bark.length); });
    const wood = (list: TreePart[]) => list.reduce((sum, part) => sum + (part.leafTwig ? 0 : part.branch.len), 0);
    expect(Math.abs(wood(parts) - wood(was)) / wood(was)).toBeLessThan(0.02);
    // the pitch of each free end's last 0.66 m, in degrees above level
    const pitches = (list: TreePart[]): number[] => list.flatMap((part, b) => {
        if (b <= guides || part.leafTwig || part.branch.len < 0.6 || part.children.some(c => !list[c]!.leafTwig)) return [];
        const pts = part.branch.pts, end = pts[pts.length - 1]!;
        let k = pts.length - 2, run = Math.hypot(end[0] - pts[k]![0], end[1] - pts[k]![1], end[2] - pts[k]![2]);
        while (k > 0 && run < 0.66) { run += Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1], pts[k]![2] - pts[k - 1]![2]); k--; }
        const d = [end[0] - pts[k]![0], end[1] - pts[k]![1], end[2] - pts[k]![2]];
        return [Math.atan2(d[2]!, Math.hypot(d[0]!, d[1]!)) * 180 / Math.PI];
    });
    const now = pitches(parts), before = pitches(was), share = (list: number[], under: number) => list.filter(x => x < under).length / list.length;
    expect(now.length).toBe(before.length);
    expect(share(before, -15)).toBeGreaterThan(0.42);            // what hung
    expect(share(now, -15)).toBeLessThan(share(before, -15) - 0.1);
    expect(share(now, -45)).toBeLessThan(0.5 * share(before, -45));
    expect(1 - share(now, 15)).toBeGreaterThan(1 - share(before, 15) + 0.05);   // and more of them point up
});

test('the scaffold reaches the whole crown: new boughs where the shell had no big wood, leaves nearer it, less wood', () => {
    const drawn = params.boughGuides.length;
    expect(params.guideReachM).toBe(2.6);
    expect(scaffoldGuides({ ...params, guideReachM: 0 }, 1)).toEqual(spreadGuides(params, 1));
    for (const seed of [1, 2, 3, 4]) {
        const all = scaffoldGuides(params, seed);
        expect(all).toEqual(scaffoldGuides(params, seed));
        expect(all.slice(0, drawn)).toEqual(spreadGuides(params, seed));
        expect(all.length).toBeGreaterThanOrEqual(drawn + 2); expect(all.length).toBeLessThanOrEqual(drawn + 12);
        all.slice(drawn).forEach((g, k) => {
            expect(g.parent).toBeGreaterThanOrEqual(0); expect(g.parent).toBeLessThan(drawn + k);   // on a bough before it, never on the stem
            expect(g.at).toBeGreaterThanOrEqual(0.2); expect(g.at).toBeLessThanOrEqual(0.85);
            expect(g.radius).toBeGreaterThanOrEqual(0.5); expect(g.radius).toBeLessThanOrEqual(0.65);
            const end = g.points[g.points.length - 1]!, first = g.points[0]!;
            expect(Math.hypot(end[0], end[1])).toBeLessThan(0.85); expect(end[2]).toBeLessThan(0.95); expect(end[2]).toBeGreaterThan(params.grown.base);
            expect(Math.hypot(end[0], end[1])).toBeGreaterThan(Math.hypot(first[0], first[1]));     // outwards
        });
    }
    // seed 1 with and without: the leaves' distance to the nearest bough, and the wood it takes to carry them
    const off = generateTreeParts({ ...params, guideReachM: 0 }, sp.materials, 1, lods);
    const far = (g: typeof grown, count: number): number[] => {
        const wood = g.skeleton.limbs.slice(0, count).flatMap(b => b.pts);
        return g.skeleton.cards.map(c => Math.min(...wood.map(q => Math.hypot(q[0] - c.p[0], q[1] - c.p[1], q[2] - c.p[2])))).sort((a, b) => a - b);
    };
    const now = far(grown, scaffold.length), was = far(off, drawn), q = (v: number[], f: number) => v[Math.floor(f * v.length)]!;
    expect(q(now, 0.9)).toBeLessThan(0.8 * q(was, 0.9));
    expect(q(now, 0.5)).toBeLessThan(0.85 * q(was, 0.5));
    expect(grown.tree.lods[0]!.bark.length).toBeLessThan(0.95 * off.tree.lods[0]!.bark.length);
    expect(Math.abs(grown.skeleton.cards.length - off.skeleton.cards.length)).toBeLessThan(0.1 * off.skeleton.cards.length);
    // every new bough starts in its parent's wood
    scaffold.slice(drawn).forEach((g, k) => {
        const parent = grown.skeleton.limbs[g.parent]!, foot = grown.skeleton.limbs[drawn + k]!.pts[0]!;
        expect(Math.min(...parent.pts.map(p => Math.hypot(p[0] - foot[0], p[1] - foot[1], p[2] - foot[2])))).toBeLessThan(0.4);
    });
});

test('an outline\'s width is its reach along the direction asked for', () => {
    const box: [number, number][] = [[-2, -1], [2, -1], [2, 1], [-2, 1]];
    expect(hullWidth(box, 0)).toBeCloseTo(4, 9);
    expect(hullWidth(box, 90)).toBeCloseTo(2, 9);
    expect(hullWidth(box, 45)).toBeCloseTo(6 * Math.SQRT1_2, 9);
});
