// A tree for an engine with a wind shader of its own (Godot 4, Unity 6): a .glb with its detail levels and a
// shadow mesh, the species' pictures beside it, and the engine's files.
//
//   bun run engine -- <species>/<preset> --textures <folder> --out <folder> [--seed <n>] [--name <file name>] [--root-exposure <0..1>]
//     [--bark-size <0.5..2>] [--bark-variation <0..0.4>] [--bark-relief <0..2>] [--bark-parallax <0..0.08>]
//     [--lod0 '<json>']   fields of the first level's TreeLodSpec put over the preset's, e.g. '{"twig":0}'
//     [--lod1 '<json>'] [--lod2 '<json>']   the same for the other levels, e.g. --lod2 '{"cards":0.2,"cardScale":1.8}'
//                          (every --lodN given is written to tree.json lodOverrides)
//     [--bark-stem-occlusion <0..1>]   the species' barkLook.stemOcclusion (how dark the bark's hollows are) put over
//                                       the species'; written to tree.json bark.look
//     [--set <path>=<value>]...   a preset parameter put over the preset's, e.g. --set needles.sizeM=0.3 --set grown.clumps=90;
//                                  only paths that hold a number or a boolean; written to tree.json paramOverrides
//     [--leaf-back-face-view <0..1>]   Unity 6: the leaf material's Back Face View (tree.json leaves.backFaceView;
//                                      unset = 0, off): cards seen from behind against the sun stay green, not cream
//     [--leaf-crown-shade <0..1>]   Unity 6: the leaf material's Crown Shade (tree.json leaves.crownShade; unset = the
//                                   shader's 0.35): how much of the vertex shade (the crown's, and needles.skyShade's
//                                   sky exposure) darkens the leaves' colour, so their sun and sky light alike
//     [--leaf-under-lift <0..1>]   Unity 6: the leaf material's Under Lift (tree.json leaves.underLift; unset = 0, off):
//                                  seen from below, looking up, the leaves keep less of that darkening and turn warmer
//     [--leaf-safe-view <0..0.9>]   Unity 6: the leaf material's Safe View (tree.json leaves.safeView; unset = 0, off):
//                                   every card's normal bent towards the eye until it faces it by this much at least
//     [--leaf-world-face-view <0|1>]   Unity 6: the leaf material's World Face View (tree.json leaves.worldFaceView;
//                                      unset = 0, off): Face View's floor held by the final world normal, not the
//                                      tangent-space one, so a card with a skewed frame does not face away and go cream
//     [--leaf-sky-reflection <0..1>]   Unity 6: the leaf material's Sky Reflection (tree.json leaves.skyReflection; unset
//                                      = the species' leafSkyReflection, else 1, HDRP's own): the share of the sky's
//                                      glancing reflection the leaves keep (lower lets a dark crown's shade follow its picture)
//     [--bark-crown-shade <0..1>]   Unity 6: the bark material's Crown Shade (tree.json bark.look.crownShade and
//                                   crownBaseM, the lowest leaf's height; unset = 0, off): the wood's vertex shade
//                                   (needles.woodShade) darkens its colour from the lowest leaf up
//     [--only branch:auto | branch:<id> | shoot:auto | shoot:<card number>]   one part of the tree in place of the tree
//                          (packages/trees/parts.ts): a branch with all it carries and the piece of its parent at
//                          its foot (auto = a branch off a bough that carries about a twenty-fifth of the leaves), or
//                          one leaf card with its small twig and the wood it sits on (auto = the card of middle
//                          length). The same vertices as in the tree, every level, moved so that the part's middle
//                          is 3 m above the origin. <out>/part.json says what was kept, its bounds with and without
//                          the piece of wood it sits on (`own`), where its forks are and, for a shoot, the card's axes (Unity axes); tree.json keeps
//                          `only`. The tree's height stays the whole tree's.
//     [--part-move <x,y,z>]   with --only: the part moved by this (the generator's axes, metres) in place of to the
//                          middle; part.json's `move` of an earlier export, so that the part stands where it stood
//                          then whatever its shape is now (scripts/lab.ts --lock)
//     [--part-anchor <x,y,z>]   with --only: where the part's anchor was in the tree at an earlier export (part.json's
//                          `anchor`: a branch's foot, a shoot's card); part.json then has `lock`: how far the part
//                          with this id is from there now, and which part is nearest to it (ids are numbers in the
//                          generator's order: a change to the generator may give them to other branches)
//     [--parts]   also <out>/parts.json: every branch (the leaf sprays' own small twigs counted, not listed) with its
//                 id, parent, order, length, radii, foot and what it carries: for picking an id for --only.
//                 footGapM is the skeleton's (the foot to its parent's centre line), meshGapM the finished mesh's at
//                 each level: how far the foot ring's vertices lie outside the wood they should sit in (null: not
//                 drawn at that level)
//     [--measures]   also <out>/measures.json: the tree's sizes as LOD0 draws it (height, the crown's width and
//                 outline, the lowest leaves, the first branch, the stem's width at 1.3 m and 0.3 m; Unity axes where
//                 named so), what it is made of, and at each level how many branch feet stand open in the mesh and
//                 how far the leaf cards are from the points they hang from (packages/trees/parts.ts)
//
// <folder> holds the species' pictures, named after the species: <id>.png (leaf atlas, alpha = cut-out),
// <id>-normal.png, <id>-rough.png, <id>-bark.jpg, <id>-bark-normal.jpg, <id>-bark-rough.png, and when there are such:
// <id>-ao.png, <id>-trans.png (leaf translucency), <id>-bark-ao.jpg, <id>-bark-height.png (tree-tool-models/models/<id>).
// The .glb has nodes LOD0, LOD1, LOD2 (the species' levels) and Shadow (a sparse cut-out crown drawn into shadow maps
// only, the same for every level: the shadow never pops). Godot: the .tscn and shaders beside it (engine-godot.ts).
// Unity 6 HDRP: unity/TreeTool, to copy into a project's Assets as TreeTool and build there (engine-unity.ts).
import { copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_LODS, generateTreeParts, triangles, type TreeLodSpec, type TreeMesh, type V3 } from '../packages/trees/generator';
import { cutMesh, jointSummary, meshCardGaps, meshJoints, selectPart, subtree, treeMeasures, treeParts, type MeshJoint } from '../packages/trees/parts';
import { TREE_CONTROL_GROUPS, writeParam } from '../packages/trees/controls';
import { leafPictureFiles, presetLods, presetParams, species } from '../packages/trees/species';
import { treeGlb } from '../packages/trees/export/gltf';
import { treeFbx, type ShaderChannels } from '../packages/trees/export/fbx';
import { godotFiles, LOD_END } from './engine-godot';
import { barkByGirth, barkGraph, barkTilings, type TilingBarkFiles, leavesGraph, type UnityTreeConfig } from './engine-unity';

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const target = args.find(a => !a.startsWith('--') && a.includes('/'));
const texDir = value('textures'), outDir = value('out');
if (!target || !texDir || !outDir) {
    console.error('Usage: bun run engine -- <species>/<preset> --textures <folder> --out <folder> [--seed <n>] [--name <file>] [--root-exposure <0..1>] [--bark-size <n>] [--bark-variation <n>] [--bark-relief <n>] [--bark-parallax <n>] [--set <path>=<value>]... [--only branch:auto|branch:<id>|shoot:auto|shoot:<card>] [--part-move <x,y,z>] [--part-anchor <x,y,z>] [--parts] [--measures]');
    process.exit(1);
}
const [speciesId, preset] = target.split('/') as [string, string];
const seed = Number(value('seed') ?? 1);
const name = value('name') ?? speciesId.replace(/-/g, '_');

/** The shadow crown: few, large cards on a bare frame. */
export const SHADOW_LOD: TreeLodSpec = { trunk: 6, limb: 3, side: 0, twig: 0, cards: 0.18, cardScale: 1.85, cardRows: 1, cardCols: 1, segStep: 6, sideMinM: 0 };

const sp = species(speciesId);
const levels = [...(presetLods(sp, preset) ?? DEFAULT_LODS)];
const lodOverrides: Record<string, Partial<TreeLodSpec>> = {};
for (let i = 0; i < levels.length; i++) {
    if (!args.includes(`--lod${i}`)) continue;
    const raw = value(`lod${i}`);
    let over: Partial<TreeLodSpec>;
    try { over = JSON.parse(raw ?? ''); } catch { throw Error(`--lod${i} must be a JSON object of TreeLodSpec fields, not ${raw}`); }
    const known = Object.keys(DEFAULT_LODS[0]!).concat('cardCols', 'budget', 'smooth', 'twigKeep', 'thinEven', 'collarMinM', 'shoulder', 'smallFoot', 'collarBark', 'seam', 'barkBlend', 'leafCount', 'leafGrid', 'leafStem');
    for (const [k, v] of Object.entries(over)) if (!known.includes(k) || typeof v !== 'number') throw Error(`--lod${i}: ${k} is not a numeric TreeLodSpec field`);
    levels[i] = { ...levels[i]!, ...over };
    lodOverrides[`LOD${i}`] = over;
}
const params = presetParams(speciesId, preset);
const exposure = value('root-exposure');
if (args.includes('--root-exposure')) {
    if (!exposure?.trim() || !(Number(exposure) >= 0 && Number(exposure) <= 1)) throw Error('--root-exposure must be between 0 and 1');
    params.flare.rootExposure = Number(exposure);
}
for (const c of TREE_CONTROL_GROUPS.flatMap(g => g.controls)) {
    if (!c.path.startsWith('bark.')) continue;
    const key = c.path.slice(5);
    const flag = 'bark-' + (key === 'normalScale' ? 'relief' : key);
    if (!args.includes('--' + flag)) continue;
    const raw = value(flag);
    if (!raw?.trim() || !(Number(raw) >= c.min && Number(raw) <= c.max)) throw Error(`--${flag} must be between ${c.min} and ${c.max}`);
    writeParam(params, c.path, Number(raw));
}
/** Every number or boolean in the parameters, by its dotted path (arrays left out). */
function leafPaths(o: unknown, at = ''): Map<string, number | boolean> {
    const out = new Map<string, number | boolean>();
    if (typeof o !== 'object' || o === null || Array.isArray(o)) return out;
    for (const [k, v] of Object.entries(o)) {
        const p = at ? `${at}.${k}` : k;
        if (typeof v === 'number' || typeof v === 'boolean') out.set(p, v);
        else for (const [q, w] of leafPaths(v, p)) out.set(q, w);
    }
    return out;
}
const distance = (a: string, b: string) => {
    const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        let prev = d[0]!; d[0] = i;
        for (let j = 1; j <= b.length; j++) { const t = d[j]!; d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
    }
    return d[b.length]!;
};
const paramOverrides: Record<string, number | boolean> = {};
const known = leafPaths(params);
args.forEach((a, i) => {
    if (a !== '--set') return;
    const raw = args[i + 1] ?? '', eq = raw.indexOf('=');
    const key = eq > 0 ? raw.slice(0, eq).trim() : raw.trim(), text = eq > 0 ? raw.slice(eq + 1).trim() : '';
    if (eq <= 0) throw Error(`--set takes <path>=<value>, not '${raw}'`);
    if (!known.has(key)) {
        const near = [...known.keys()].sort((x, y) => distance(key, x) - distance(key, y)).slice(0, 6);
        throw Error(`--set: ${key} is not a number or boolean parameter of ${speciesId}/${preset}; nearest: ${near.join(', ')}`);
    }
    const now = known.get(key)!;
    let v: number | boolean;
    if (typeof now === 'boolean') {
        if (text !== 'true' && text !== 'false') throw Error(`--set ${key}: a boolean (now ${now}), so true or false, not '${text}'`);
        v = text === 'true';
    } else {
        v = Number(text);
        if (!text || !Number.isFinite(v)) throw Error(`--set ${key}: a number (now ${now}), not '${text}'`);
    }
    const keys = key.split('.'), last = keys.pop()!;
    (keys.reduce<any>((o, k) => o[k], params))[last] = v;
    paramOverrides[key] = v;
});
let backFaceView: number | undefined;
if (args.includes('--leaf-back-face-view')) {
    const raw = value('leaf-back-face-view');
    if (!raw?.trim() || !(Number(raw) >= 0 && Number(raw) <= 1)) throw Error('--leaf-back-face-view must be between 0 and 1');
    backFaceView = Number(raw);
}
let crownShade: number | undefined;
if (args.includes('--leaf-crown-shade')) {
    const raw = value('leaf-crown-shade');
    if (!raw?.trim() || !(Number(raw) >= 0 && Number(raw) <= 1)) throw Error('--leaf-crown-shade must be between 0 and 1');
    crownShade = Number(raw);
}
const unitFlag = (flag: string, max = 1): number | undefined => {
    if (!args.includes(`--${flag}`)) return undefined;
    const raw = value(flag);
    if (!raw?.trim() || !(Number(raw) >= 0 && Number(raw) <= max)) throw Error(`--${flag} must be between 0 and ${max}`);
    return Number(raw);
};
const underLift = unitFlag('leaf-under-lift'), safeView = unitFlag('leaf-safe-view', 0.9), worldFaceView = unitFlag('leaf-world-face-view') ?? (speciesId === 'park-oak' ? 1 : undefined), skyReflectionFlag = unitFlag('leaf-sky-reflection'), barkCrownShade = unitFlag('bark-crown-shade');
const { normalScale, parallax } = params.bark;
const barkLook = { ...sp.barkLook, normalScale, parallax };
if (args.includes('--bark-stem-occlusion')) {
    const raw = value('bark-stem-occlusion');
    if (!raw?.trim() || !(Number(raw) >= 0 && Number(raw) <= 1)) throw Error('--bark-stem-occlusion must be between 0 and 1');
    barkLook.stemOcclusion = Number(raw);
}
if (barkByGirth(speciesId, sp, params.bark.tileM, texDir)) params.bark = { ...params.bark, byGirth: true };
const made = generateTreeParts(params, sp.materials, seed, [...levels, SHADOW_LOD]);
let tree = made.tree;
const names = [...levels.map((_, i) => `LOD${i}`), 'Shadow'];
mkdirSync(outDir, { recursive: true });

// ---- one part of the tree (--only), and the list to pick from (--parts) ----
const only = value('only');
if (args.includes('--only') && !only?.trim()) throw Error('--only takes branch:auto, branch:<id>, shoot:auto or shoot:<card number>');
const num = (x: number, digits = 4) => Number(x.toFixed(digits));
/** Generator space (z up) to Unity's (y up, as the FBX comes in). */
const toUnity = ([x, y, z]: V3): V3 => [num(-x), num(z), num(-y)];
const PART_MIDDLE_M = 3;
const xyz = (flag: string): V3 | undefined => {
    if (!args.includes(`--${flag}`)) return undefined;
    const v = (value(flag) ?? '').split(',').map(Number);
    if (v.length !== 3 || v.some(x => !Number.isFinite(x))) throw Error(`--${flag} takes x,y,z in metres, not '${value(flag)}'`);
    return v as V3;
};
const partMove = xyz('part-move'), partAnchor = xyz('part-anchor');
if ((partMove || partAnchor) && !only) throw Error('--part-move and --part-anchor go with --only');
const wholeTriangles = Object.fromEntries(tree.lods.map((m, i) => [names[i]!, { wood: m.bark.length / 3, leaves: m.leaves.length / 3 }]));
if (only || args.includes('--parts') || args.includes('--measures')) {
    const parts = treeParts(made.skeleton), k = made.scale;
    // every branch's foot in each level's finished mesh (the shadow mesh left out)
    const joints: (MeshJoint | null)[][] = levels.map((_, i) => meshJoints(tree.lods[i]!, made.spans[i]!, parts));
    const mmOf = (m: number) => num(m, 4);
    const counted = (only?: number[]) => Object.fromEntries(levels.map((_, i) => {
        const s = jointSummary(parts, joints[i]!, only);
        const tidy = (c: { joints: number; open: number; worstM: number; worst: string | null }) => ({ joints: c.joints, open: c.open, worstM: mmOf(c.worstM), worst: c.worst });
        return [names[i]!, { ...tidy(s), byKind: Object.fromEntries(Object.entries(s.byKind).map(([kind, c]) => [kind, tidy(c)])) }];
    }));
    const cardGaps = levels.map((_, i) => meshCardGaps(tree.lods[i]!, made.spans[i]!, made.skeleton, k));
    const cardsCounted = (only?: number[]) => Object.fromEntries(levels.map((_, i) => {
        const gaps = (only ? only.map(c => cardGaps[i]![c]!) : cardGaps[i]!).filter((g): g is number => g !== null).sort((a, b) => a - b);
        return [names[i]!, { drawn: gaps.length, medianGapM: gaps.length ? mmOf(gaps[gaps.length >> 1]!) : null, worstGapM: gaps.length ? mmOf(gaps[gaps.length - 1]!) : null }];
    }));
    if (args.includes('--measures')) {
        const m = treeMeasures(tree.lods[0]!, made.spans[0]!, parts, k);
        const flat = ([x, y]: [number, number]) => { const u = toUnity([x, y, 0]); return [u[0], u[2]]; };
        writeFileSync(path.join(outDir, 'measures.json'), JSON.stringify({
            target, seed, heightM: num(m.heightM, 2),
            crown: m.crown && { baseM: num(m.crown.baseM, 2), widestM: num(m.crown.widestM, 2), acrossM: num(m.crown.acrossM, 2), meanM: num(m.crown.meanM, 2), hullUnity: m.crown.hull.map(flat) },
            firstBranchM: m.firstBranchM === null ? null : num(m.firstBranchM, 2), firstBranch: m.firstBranch,
            trunk: m.trunk.map(t => ({ atM: t.atM, diameterM: num(t.diameterM, 3), centreUnity: flat(t.centre) })),
            branches: { limbs: made.skeleton.limbs.length, sides: made.skeleton.sides.length, twigs: made.skeleton.twigs.filter(b => !b.leafTwig).length,
                leafTwigs: parts.filter(p => p.leafTwig).length },
            cards: made.skeleton.cards.length, triangles: wholeTriangles,
            // gap: how far a foot ring's vertex lies outside the wood it should sit in; open: a gap over 0.1 mm
            joints: counted(), cardGaps: cardsCounted(),
        }, null, 1) + '\n');
    }
    if (args.includes('--parts')) {
        const list = parts.filter(p => !p.leafTwig).map(p => {
            const own = subtree(parts, parts.indexOf(p));
            const leafTwigs = own.branches.filter(b => parts[b]!.leafTwig).length;
            return { id: p.id, parent: p.parent < 0 ? null : parts[p.parent]!.id, order: p.order, lengthM: num(p.branch.len * k, 2), footRadiusM: num(p.branch.radii[0]! * k),
                parentRadiusM: num(p.parentRadiusM * k), footGapM: num(p.gapM * k), meshGapM: joints.map(level => { const j = level[parts.indexOf(p)]; return j ? mmOf(j.gapM) : null; }),
                foot: p.branch.pts[0]!.map(x => num(x * k, 2)),
                branches: own.branches.length - leafTwigs - 1, leafTwigs, cards: own.cards.length };
        });
        writeFileSync(path.join(outDir, 'parts.json'), '[\n' + list.map(p => ' ' + JSON.stringify(p)).join(',\n') + '\n]\n');
    }
    if (only) {
        const cut = selectPart(made.skeleton, parts, only);
        const box = (xyz: number[]): [V3, V3] => {
            const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < xyz.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, xyz[i]!); hi[i % 3] = Math.max(hi[i % 3]!, xyz[i]!); }
            return [lo, hi];
        };
        // the part itself (what the cameras frame) and the part with the piece of wood it sits on, at the first level
        const own = cutMesh(tree.lods[0]!, made.spans[0]!, { ...cut, near: [] }, k).positions;
        const [ownLo, ownHi] = box(own);
        const [lo, hi] = box(cutMesh(tree.lods[0]!, made.spans[0]!, cut, k).positions);
        const move: V3 = partMove ?? [num(-(ownLo[0] + ownHi[0]) / 2), num(-(ownLo[1] + ownHi[1]) / 2), num(PART_MIDDLE_M - (ownLo[2] + ownHi[2]) / 2)];
        const placed = (p: V3): V3 => [p[0] * k + move[0], p[1] * k + move[1], p[2] * k + move[2]];
        tree = { ...tree, lods: tree.lods.map((m, i) => cutMesh(m, made.spans[i]!, cut, k, move, placed(cut.foot))) };
        const on = cut.kind === 'branch' ? parts.find(p => p.id === cut.id)! : parts[cut.branches[0] ?? cut.near[0]!.branch]!;
        const leafTwigs = cut.branches.filter(b => parts[b]!.leafTwig).length;
        const moved = (p: V3): V3 => [p[0] + move[0], p[1] + move[1], p[2] + move[2]];
        const unityBox = (lo: V3, hi: V3) => { const a = toUnity(moved(lo)), b = toUnity(moved(hi)); return { min: a.map((x, i) => Math.min(x, b[i]!)), max: a.map((x, i) => Math.max(x, b[i]!)) }; };
        // the part by name and by place: what a later export is asked for, and checked against
        const card = cut.kind === 'shoot' ? made.skeleton.cards[cut.cards[0]!]! : undefined;
        const anchorOf = (p: V3): V3 => [num(p[0] * k, 3), num(p[1] * k, 3), num(p[2] * k, 3)];
        const anchor = anchorOf(card ? card.p : cut.foot);
        const away = (p: V3) => Math.hypot(p[0] * k - partAnchor![0], p[1] * k - partAnchor![1], p[2] * k - partAnchor![2]);
        let lock: { offM: number; nearest: { id: string; offM: number } } | undefined;
        if (partAnchor) {
            let best = { id: cut.id, offM: Infinity };
            if (card) made.skeleton.cards.forEach((c, i) => { const d = away(c.p); if (d < best.offM) best = { id: `card${i}`, offM: d }; });
            else for (const p of parts) { if (p.leafTwig || p.parent < 0) continue; const d = away(p.branch.pts[0]!); if (d < best.offM) best = { id: p.id, offM: d }; }
            lock = { offM: num(away(card ? card.p : cut.foot), 3), nearest: { id: best.id, offM: num(best.offM, 3) } };
        }
        // the feet in each level's mesh: a joint by the branch whose foot it is, the card of a shoot's `leaf`
        const branchOf = (name: string) => parts.findIndex(p => p.id === name.replace(/^.*-/, ''));
        const jointGap = (name: string) => {
            if (name === 'leaf') return { meshGapM: Object.fromEntries(levels.map((_, i) => { const g = cardGaps[i]![cut.cards[0]!]; return [names[i]!, g === null || g === undefined ? null : mmOf(g)]; })) };
            const b = name === 'foot' ? parts.indexOf(on) : name === 'mount' ? cut.branches[0]! : branchOf(name);
            return { meshGapM: Object.fromEntries(levels.map((_, i) => [names[i]!, joints[i]![b] ? mmOf(joints[i]![b]!.gapM) : null])),
                meshOutside: Object.fromEntries(levels.map((_, i) => [names[i]!, joints[i]![b] ? `${joints[i]![b]!.outside}/${joints[i]![b]!.ring}` : null])) };
        };
        writeFileSync(path.join(outDir, 'part.json'), JSON.stringify({
            only, spec: card ? `shoot:${cut.cards[0]}` : `branch:${cut.id}`, kind: cut.kind, id: cut.id, on: on.id, parent: on.parent < 0 ? null : parts[on.parent]!.id, order: on.order,
            move, anchor, ...(lock ? { lock } : {}),
            footRadiusM: num(on.branch.radii[0]! * k), parentRadiusM: num(on.parentRadiusM * k),
            // the feet inside the part, counted at each level, and its cards' distance from where they hang
            joints: counted(cut.branches), cardGaps: cardsCounted(cut.cards),
            lengthM: num((cut.kind === 'branch' ? on.branch.len : made.skeleton.cards[cut.cards[0]!]!.len) * k, 3),
            branches: cut.branches.length - leafTwigs, leafTwigs, cards: cut.cards.length,
            triangles: Object.fromEntries(tree.lods.map((m, i) => [names[i]!, { wood: m.bark.length / 3, leaves: m.leaves.length / 3 }])),
            unity: {
                ...unityBox(lo, hi),
                // some four hundred of its vertices: a camera is fitted to them, not to the box round them
                own: { ...unityBox(ownLo, ownHi), points: Array.from({ length: Math.ceil(own.length / 3 / Math.ceil(own.length / 1200)) }, (_, i) => 3 * i * Math.ceil(own.length / 1200))
                    .map(i => toUnity(moved([own[i]!, own[i + 1]!, own[i + 2]!]))) },
                foot: toUnity(placed(cut.foot)),
                ...(cut.frame ? { frame: { a: toUnity(cut.frame.a), w: toUnity(cut.frame.w), n: toUnity(cut.frame.n) } } : {}),
                // a direction: the mapping without the move
                joints: cut.joints.map(j => ({ name: j.name, at: toUnity(placed(j.at)), along: toUnity(j.along), out: toUnity(j.out),
                    radiusM: num(j.radiusM * k), parentRadiusM: num(j.parentRadiusM * k), gapM: num(j.gapM * k), ...jointGap(j.name), ...(j.face ? { face: toUnity(j.face) } : {}) })),
            },
        }, null, 1) + '\n');
    }
}
if (barkCrownShade !== undefined) {
    const m = tree.lods[0]!;
    let low = Infinity;
    for (const i of m.leaves) low = Math.min(low, m.positions[3 * i + 2]!);
    Object.assign(barkLook, { crownShade: barkCrownShade, crownBaseM: Number((Number.isFinite(low) ? low : 0).toFixed(2)) });
}

// the preset's bark set (bark.set): '' the species' own pictures (<id>-bark*), else <id>-bark-<set>* beside them
const barkSet = (params.bark as { set?: string }).set ?? '';
const bk = `${speciesId}-bark${barkSet ? `-${barkSet}` : ''}`;
const required = {
    leaf: `${speciesId}.png`, leafNormal: `${speciesId}-normal.png`, leafRough: `${speciesId}-rough.png`,
    bark: `${bk}.jpg`, barkNormal: `${bk}-normal.jpg`, barkRough: `${bk}-rough.png`,
};
const optional = { leafAo: `${speciesId}-ao.png`, leafTrans: `${speciesId}-trans.png`, barkAo: `${bk}-ao.jpg`, barkHeight: `${bk}-height.png` };
mkdirSync(path.join(outDir, 'textures'), { recursive: true });
const files: Partial<Record<keyof typeof required | keyof typeof optional, string>> & typeof required = { ...required };
// the leaves from species.json's leafPictures (packages/trees/atlas), never from the textures folder then
const leafAtlas = leafPictureFiles(speciesId), ATLAS = path.join(import.meta.dir, '../packages/trees/atlas');
const fromAtlas = new Map<string, string>(leafAtlas ? [[required.leaf, leafAtlas.leaf], [required.leafNormal, leafAtlas.leafNormal],
    [required.leafRough, leafAtlas.leafRough], [optional.leafAo, leafAtlas.leafAo], [optional.leafTrans, leafAtlas.leafTrans]] : []);
/** A picture's full path: a leaf with leafPictures under ATLAS, anything else in the textures folder. */
const source = (f: string) => fromAtlas.has(f) ? path.join(ATLAS, fromAtlas.get(f)!) : path.join(texDir, f);
for (const [key, f] of Object.entries({ ...required, ...optional })) {
    const from = source(f);
    if (!existsSync(from)) {
        if (key in required) throw Error(`No ${from}${barkSet && key.startsWith('bark') ? ` (the preset's bark set '${barkSet}': ${bk}.jpg, -normal.jpg, -rough.png)` : ''}`);
        continue;
    }
    copyFileSync(from, path.join(outDir, 'textures', f));
    (files as Record<string, string>)[key] = f;
}
const t = (f: string, clamp = false) => ({ uri: `textures/${f}`, clamp });
const glb = treeGlb(tree.lods.map((mesh, i) => ({ name: names[i]!, mesh })), {
    bark: { name: sp.materials.bark, baseColor: t(files.bark), normal: t(files.barkNormal), roughness: t(files.barkRough), ...(files.barkAo ? { occlusion: t(files.barkAo) } : {}) },
    leaves: { name: sp.materials.leaves, baseColor: t(files.leaf, true), normal: t(files.leafNormal, true), roughness: t(files.leafRough, true),
        ...(files.leafAo ? { occlusion: t(files.leafAo, true) } : {}), alphaCutoff: 0.4, doubleSided: true },
}, `tree-tool ${speciesId}/${preset} seed ${seed}`);
writeFileSync(path.join(outDir, `${name}.glb`), glb);
const counts = tree.lods.map((m, i) => `${names[i]} ${triangles(m)} (bark ${m.bark.length / 3}, leaves ${m.leaves.length / 3})`);
for (const [file, text] of Object.entries(godotFiles({ name, files: files as Record<string, string>, heightM: tree.heightM, lods: levels.length, leafTint: sp.leafTint, leafSheen: sp.leafSheen, barkLook }))) {
    mkdirSync(path.dirname(path.join(outDir, file)), { recursive: true });
    writeFileSync(path.join(outDir, file), text);
}

// ---- Unity 6 HDRP: unity/TreeTool ----
/** The wind data as vertex colours: r flutter, g sway, b phase (0 where nothing moves), a the crown or stem's shade. */
function windChannels(mesh: TreeMesh): ShaderChannels {
    const n = mesh.positions.length / 3, rgba = new Float32Array(n * 4), w = mesh.wind;
    for (let i = 0; i < n; i++) {
        const flutter = w[3 * i]!, sway = w[3 * i + 1]!;
        rgba.set([flutter, sway, flutter || sway ? w[3 * i + 2]! : 0, mesh.shade?.[i] ?? 1], 4 * i);
    }
    // TreeMesh.lead (TreeLodSpec.barkBlend): the parent's bark in uv set 2, its weight in uv set 3 x (the bark
    // shader's Bark Blend); a level without it has zeros there: its own bark everywhere
    const lead = mesh.lead;
    if (!lead) return { uv2: null, uv3: null, rgba };
    const uv2 = new Float32Array(2 * n), uv3 = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) { uv2[2 * i] = lead[3 * i]!; uv2[2 * i + 1] = lead[3 * i + 1]!; uv3[2 * i] = lead[3 * i + 2]!; }
    return { uv2, uv3, rgba };
}
const unityRoot = path.join(outDir, 'unity', 'TreeTool');
const treeDir = path.join(unityRoot, 'Trees', name);
for (const d of ['Shaders', 'Editor', 'Runtime']) mkdirSync(path.join(unityRoot, d), { recursive: true });
mkdirSync(path.join(treeDir, 'textures', 'source~'), { recursive: true });
const fbx = treeFbx({
    id: name, build: { ...tree, lods: tree.lods.slice(0, levels.length) }, materials: sp.materials, channels: windChannels, stems: false,
    extra: [{ name: `${name}_Shadow`, mesh: tree.lods[levels.length]!, channels: windChannels(tree.lods[levels.length]!) }],
});
writeFileSync(path.join(treeDir, `${name}.fbx`), fbx);
/** Pictures Unity imports as they are go in textures/, the ones the builder packs into mask maps in source~. */
const place = (f: string | undefined, packed: boolean) => {
    if (!f) return undefined;
    const rel = packed ? `textures/source~/${f}` : `textures/${f}`;
    copyFileSync(source(f), path.join(treeDir, rel));
    return rel;
};
// the species' lower and upper bark (species.json), when the preset draws with the trunk picture and the set is there
const tilings = barkTilings(sp, { stemHeightM: made.skeleton.stemHeight * made.scale, trunkRadiusM: params.trunkRadiusM, barkTopV: params.barkTopV, tileM: params.bark.tileM ?? 0, byGirth: params.bark.byGirth });
const tilingBark = (set: string | undefined, tiling: number[] | null): TilingBarkFiles | undefined => {
    const file = (tail: string) => `${speciesId}-bark-${set}${tail}`, has = (tail: string) => existsSync(path.join(texDir, file(tail)));
    if (!tiling || !has('.jpg')) return undefined;
    return { albedo: place(file('.jpg'), false)!, normal: place(file('-normal.jpg'), false)!, rough: place(file('-rough.png'), true)!,
        ao: has('-ao.jpg') ? place(file('-ao.jpg'), true) : undefined, height: has('-height.png') ? place(file('-height.png'), true) : undefined, tiling };
};
const lower = tilingBark(sp.lowerBark?.set, tilings.lower), upper = tilingBark(sp.upperBark?.set, tilings.upper);
const config: UnityTreeConfig = {
    name, fbx: `${name}.fbx`, heightM: Number(tree.heightM.toFixed(2)), trunkRadiusM: params.trunkRadiusM,
    lodEndM: LOD_END.slice(0, levels.length),
    leaves: { albedo: place(files.leaf, false)!, normal: place(files.leafNormal, false)!, rough: place(files.leafRough, true)!,
        ao: place(files.leafAo, true), trans: place(files.leafTrans, true), ...(sp.leafTint ? { tint: sp.leafTint } : {}), ...(sp.leafSheen !== undefined ? { sheen: sp.leafSheen } : {}),
        ...(backFaceView !== undefined ? { backFaceView } : {}), ...(crownShade !== undefined ? { crownShade } : {}),
        ...(underLift !== undefined ? { underLift } : {}), ...(safeView !== undefined ? { safeView } : {}),
        ...(worldFaceView !== undefined ? { worldFaceView } : {}),
        // --leaf-sky-reflection, else the species' leafSkyReflection (species.json, read loosely until species.ts declares it)
        ...((skyReflectionFlag ?? (sp as { leafSkyReflection?: number }).leafSkyReflection) !== undefined
            ? { skyReflection: skyReflectionFlag ?? (sp as { leafSkyReflection?: number }).leafSkyReflection } : {}),
        ...(sp.leafOneNormal ? { oneNormal: true } : {}) },
    bark: { albedo: place(files.bark, false)!, normal: place(files.barkNormal, false)!, rough: place(files.barkRough, true)!,
        ao: place(files.barkAo, true), height: place(files.barkHeight, true), look: { ...barkLook, overrideRelief: true }, ...(lower ? { lower } : {}), ...(upper ? { upper } : {}) },
};
writeFileSync(path.join(treeDir, `${name}.tree.json`), JSON.stringify({ ...config,
    ...(Object.keys(paramOverrides).length ? { paramOverrides } : {}), ...(Object.keys(lodOverrides).length ? { lodOverrides } : {}), ...(only ? { only } : {}) }, null, 2) + '\n');
writeFileSync(path.join(unityRoot, 'Shaders', 'TreeToolLeaves.shadergraph'), leavesGraph(tree.heightM));
writeFileSync(path.join(unityRoot, 'Shaders', 'TreeToolBark.shadergraph'), barkGraph(tree.heightM));
cpSync(path.join(import.meta.dir, 'unity'), unityRoot, { recursive: true });

console.log(`${path.join(outDir, name + '.glb')}: ${tree.heightM.toFixed(1)} m${only ? ` (only ${only})` : ''}\n  ${counts.join('\n  ')}`);
