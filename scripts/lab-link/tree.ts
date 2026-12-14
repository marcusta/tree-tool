// A recipe's tree for the lab link: the same tree scripts/engine.ts exports, made in this process and packed as mesh
// buffers for the receiver in Unity (scripts/unity-lab-link/Editor/TreeLabLink.cs), with no FBX in between.
//
// A recipe is what a saved tree is built from again: species, preset, seed and `set`, the preset parameters put over
// the preset's (the pairs engine.ts takes as --set path=value: any number or boolean of the preset's parameters).
//
// What is the same as in the export, and where it comes from:
//   the levels          the species' (presetLods) or the generator's, then engine.ts' SHADOW_LOD (read from its text)
//   the vertex data     positions, the generator's own normals, one uv set, and the wind data as vertex colours
//                       (r flutter, g sway, b phase, a shade: engine.ts windChannels), in Unity's axes as the FBX
//                       comes in: generator (x, y, z) -> (-x, z, -y), each triangle turned the other way round;
//                       and the tangents the importer would make from them (tangents.ts)
//   the build numbers   heightM, trunkRadiusM, lodEndM and the bark's relief, as engine.ts writes them to tree.json
// engine.ts is a command, not a module, so these few lines are written a second time here; `matches` in a Save's
// answer (link.ts) tells when the two have drifted apart.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_LODS, generateTreeParts, triangles, type TreeLodSpec, type TreeMesh, type TreeParams } from '../../packages/trees/generator';
type TreeParts = ReturnType<typeof generateTreeParts>;
import { TREE_CONTROL_GROUPS } from '../../packages/trees/controls';
import { presetLods, presetParams, SPECIES, species } from '../../packages/trees/species';
import { LOD_END } from '../engine-godot';
import { barkByGirth } from '../engine-unity';
import { mikkTangents } from './tangents';

export const repo = path.resolve(import.meta.dir, '..', '..');

export interface Recipe {
    species: string;
    preset: string;
    seed: number;
    /** Preset parameter path -> value, as engine.ts --set takes them. */
    set: Record<string, number | boolean>;
}

export interface LevelCount { total: number; wood: number; leaves: number }

export interface LinkTree {
    recipe: Recipe;
    /** The asset name engine.ts gives the tree: the species id with underscores. */
    name: string;
    heightM: number;
    trunkRadiusM: number;
    /** The stem's own height, which its bark picture is laid along. */
    stemHeightM: number;
    lodEndM: number[];
    /** LOD0.. and Shadow, in that order. */
    levels: { name: string; mesh: TreeMesh }[];
    triangles: Record<string, LevelCount>;
    counts: { limbs: number; sides: number; twigs: number; cards: number };
    /** Material values that follow the recipe (the rest is the species' and comes with its built materials). */
    materialProps: { bark: Record<string, number>; leaves: Record<string, number> };
    /** What the tree's sizes are measured from (packages/trees/parts.ts treeMeasures): the skeleton, where its
     *  branches lie in the first level's mesh, and the meshes' scale from the skeleton. */
    parts: { skeleton: TreeParts['skeleton']; spans: TreeParts['spans'][number]; scale: number };
    ms: { generator: number };
}

/** Every number or boolean in the parameters, by its dotted path (arrays left out): what --set can name. */
export function leafPaths(o: unknown, at = ''): Map<string, number | boolean> {
    const out = new Map<string, number | boolean>();
    if (typeof o !== 'object' || o === null || Array.isArray(o)) return out;
    for (const [k, v] of Object.entries(o)) {
        const p = at ? `${at}.${k}` : k;
        if (typeof v === 'number' || typeof v === 'boolean') out.set(p, v);
        else for (const [q, w] of leafPaths(v, p)) out.set(q, w);
    }
    return out;
}

/** A recipe from loose input (a request body, command line pieces), checked against the species file as it is now. */
export function checkRecipe(input: unknown): Recipe {
    const r = input as Partial<Recipe> | null;
    if (!r || typeof r !== 'object') throw Error('A recipe is { species, preset, seed, set }');
    if (typeof r.species !== 'string' || !SPECIES[r.species]) throw Error(`No tree species '${r.species}' (${Object.keys(SPECIES).join(', ')})`);
    if (typeof r.preset !== 'string' || !SPECIES[r.species]!.presets[r.preset]) throw Error(`${r.species} has no preset '${r.preset}' (${Object.keys(SPECIES[r.species]!.presets).join(', ')})`);
    const seed = r.seed ?? 1;
    if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0) throw Error('The seed must be a non-negative integer');
    const known = leafPaths(presetParams(r.species, r.preset));
    const set: Record<string, number | boolean> = {};
    for (const key of Object.keys(r.set ?? {}).sort()) {
        const v = (r.set as Record<string, unknown>)[key], now = known.get(key);
        if (now === undefined) throw Error(`set: ${key} is not a number or boolean parameter of ${r.species}/${r.preset}`);
        if (typeof v !== typeof now || (typeof v === 'number' && !Number.isFinite(v))) throw Error(`set: ${key} is a ${typeof now} (now ${now}), not ${JSON.stringify(v)}`);
        set[key] = v as number | boolean;
    }
    return { species: r.species, preset: r.preset, seed, set };
}

/** The recipe as engine.ts arguments (after the target): what Save and a later rebuild pass on. */
export const engineArgs = (r: Recipe): string[] => ['--seed', String(r.seed), ...Object.entries(r.set).flatMap(([k, v]) => ['--set', `${k}=${v}`])];

let engineText: string | null = null;
/** engine.ts' text handed in by a program built into one file (scripts/lab-app), which has no repo to read it from. */
export const useEngineText = (text: string) => { engineText = text; };

/** engine.ts' shadow level, read from its text: importing the file would run the export. */
function shadowLod(): TreeLodSpec {
    const text = engineText ?? readFileSync(path.join(repo, 'scripts', 'engine.ts'), 'utf8');
    const m = /export const SHADOW_LOD: TreeLodSpec = (\{[^}]*\});/.exec(text);
    if (!m) throw Error('scripts/engine.ts no longer holds SHADOW_LOD as one object literal: scripts/lab-link/tree.ts reads it from there');
    const spec: Record<string, number> = {};
    for (const [, key, value] of m[1]!.matchAll(/(\w+)\s*:\s*(-?[\d.]+)/g)) spec[key!] = Number(value);
    return spec as unknown as TreeLodSpec;
}

/** Where the species' pictures for the engine export are: the models repo beside this one, as scripts/lab.ts has it. */
export const texturesDir = (speciesId: string, given?: string): string => given ?? path.resolve(repo, '..', 'tree-tool-models', 'models', speciesId);

export function makeTree(recipe: Recipe, textures?: string): LinkTree {
    const t0 = performance.now();
    const sp = species(recipe.species);
    const params: TreeParams = presetParams(recipe.species, recipe.preset);
    for (const [key, v] of Object.entries(recipe.set)) {
        const keys = key.split('.'), last = keys.pop()!;
        (keys.reduce<any>((o, k) => o[k], params))[last] = v;
    }
    if (barkByGirth(recipe.species, sp, params.bark.tileM, texturesDir(recipe.species, textures))) params.bark = { ...params.bark, byGirth: true };
    const lods = [...(presetLods(sp, recipe.preset) ?? DEFAULT_LODS)];
    const made = generateTreeParts(params, sp.materials, recipe.seed, [...lods, shadowLod()]);
    const names = [...lods.map((_, i) => `LOD${i}`), 'Shadow'];
    const name = recipe.species.replace(/-/g, '_');
    const heightM = Number(made.tree.heightM.toFixed(2));
    // as engine.ts' tree.json and TreeToolBuilder.Build have it: the relief is the preset's (overrideRelief), and
    // there is no parallax without a height picture
    const hasHeight = existsSync(path.join(texturesDir(recipe.species, textures), `${recipe.species}-bark-height.png`));
    return {
        recipe, name, heightM, trunkRadiusM: params.trunkRadiusM, stemHeightM: made.skeleton.stemHeight * made.scale, lodEndM: LOD_END.slice(0, lods.length),
        levels: made.tree.lods.map((mesh, i) => ({ name: names[i]!, mesh })),
        triangles: Object.fromEntries(made.tree.lods.map((m, i) => [names[i]!, { total: triangles(m), wood: m.bark.length / 3, leaves: m.leaves.length / 3 }])),
        counts: made.tree.counts,
        materialProps: {
            bark: { _TreeHeight: heightM, _NormalScale: params.bark.normalScale, _Parallax: hasHeight ? params.bark.parallax : 0 },
            leaves: { _TreeHeight: heightM },
        },
        parts: { skeleton: made.skeleton, spans: made.spans[0]!, scale: made.scale },
        ms: { generator: Math.round(performance.now() - t0) },
    };
}

// ---- the mesh buffers ----------------------------------------------------------------------------------------------
// "TLL2", the header's byte length (u32), the header (JSON, padded with spaces to 4 bytes), then per mesh at its
// `offset` from the end of the header: positions (3 f32 per vertex), normals (3 f32), tangents (4 f32: the importer's
// Mikk tangents, tangents.ts), uv (2 f32), colours (4 u8), the bark's triangle indices (u32) and the leaves'.
// Little-endian throughout. A vertex whose triangles need two tangents is there twice, as in the imported FBX.

export interface PackedMesh { name: string; vertices: number; bark: number; leaves: number; offset: number }

/** The tree's levels as buffers; `header` gets `meshes` and is sent with them. `ms` is filled in: tangents. */
export function packTree(tree: LinkTree, header: Record<string, unknown>, ms: { tangents?: number } = {}): Uint8Array {
    const meshes: PackedMesh[] = [], parts: { pos: Float32Array; nrm: Float32Array; tan: Float32Array; uv: Float32Array; col: Uint8Array; idx: Uint32Array; added: number[] }[] = [];
    let size = 0, tangentMs = 0;
    for (const { name, mesh } of tree.levels) {
        const n = mesh.positions.length / 3;
        const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = Float32Array.from(mesh.uv), col = new Uint8Array(n * 4);
        const p = mesh.positions, q = mesh.normals, w = mesh.wind, shade = mesh.shade;
        for (let i = 0; i < n; i++) {
            pos[3 * i] = -p[3 * i]!; pos[3 * i + 1] = p[3 * i + 2]!; pos[3 * i + 2] = -p[3 * i + 1]!;
            const a = q[3 * i]!, b = q[3 * i + 1]!, c = q[3 * i + 2]!, l = Math.hypot(a, b, c) || 1;
            nrm[3 * i] = -a / l; nrm[3 * i + 1] = c / l; nrm[3 * i + 2] = -b / l;
            const flutter = w[3 * i]!, sway = w[3 * i + 1]!;
            col[4 * i] = Math.round(255 * flutter); col[4 * i + 1] = Math.round(255 * sway);
            col[4 * i + 2] = Math.round(255 * (flutter || sway ? w[3 * i + 2]! : 0)); col[4 * i + 3] = Math.round(255 * (shade?.[i] ?? 1));
        }
        const idx = new Uint32Array(mesh.bark.length + mesh.leaves.length);
        let o = 0;
        for (const list of [mesh.bark, mesh.leaves]) for (let i = 0; i < list.length; i += 3) {
            idx[o++] = list[i]!; idx[o++] = list[i + 2]!; idx[o++] = list[i + 1]!;
        }
        const t0 = performance.now();
        const { tangents, added } = mikkTangents(pos, nrm, uv, idx);
        tangentMs += performance.now() - t0;
        const vertices = n + added.length;
        meshes.push({ name: `${tree.name}_${name}`, vertices, bark: mesh.bark.length, leaves: mesh.leaves.length, offset: size });
        parts.push({ pos, nrm, tan: tangents, uv, col, idx, added });
        size += vertices * 52 + idx.length * 4;
    }
    ms.tangents = Math.round(tangentMs);
    const text = new TextEncoder().encode(JSON.stringify({ ...header, meshes }));
    const headLength = (text.length + 3) & ~3;
    const out = new Uint8Array(8 + headLength + size);
    out.set([0x54, 0x4c, 0x4c, 0x32]);
    new DataView(out.buffer).setUint32(4, headLength, true);
    out.fill(0x20, 8, 8 + headLength);
    out.set(text, 8);
    parts.forEach((m, k) => {
        const n = m.pos.length / 3, all = meshes[k]!.vertices;
        let at = 8 + headLength + meshes[k]!.offset;
        /** One per-vertex array into the buffer, the split vertices' copies after it. */
        const put = (data: Float32Array | Uint8Array, per: number) => {
            const to = data instanceof Uint8Array ? new Uint8Array(out.buffer, at, all * per) : new Float32Array(out.buffer, at, all * per);
            to.set(data);
            m.added.forEach((v, i) => { for (let c = 0; c < per; c++) to[(n + i) * per + c] = data[v * per + c]!; });
            at += all * per * (data instanceof Uint8Array ? 1 : 4);
        };
        put(m.pos, 3); put(m.nrm, 3);
        new Float32Array(out.buffer, at, all * 4).set(m.tan); at += all * 16;
        put(m.uv, 2); put(m.col, 4);
        new Uint32Array(out.buffer, at, m.idx.length).set(m.idx);
    });
    return out;
}

// ---- what page, receiver and agent share ---------------------------------------------------------------------------

/** The species with their presets, and the sliders as packages/trees/controls.ts has them now. */
export function controlList() {
    return {
        species: Object.fromEntries(Object.entries(SPECIES).map(([id, sp]) => [id, { name: sp.name, presets: Object.keys(sp.presets) }])),
        groups: TREE_CONTROL_GROUPS,
    };
}

/** A recipe's value for every slider, and every other number or boolean --set can name. */
export function recipeValues(recipe: Recipe): { controls: Record<string, number>; settable: Record<string, number | boolean> } {
    const tree = presetParams(recipe.species, recipe.preset);
    const all = leafPaths(tree);
    for (const [k, v] of Object.entries(recipe.set)) all.set(k, v);
    const controls: Record<string, number> = {};
    for (const c of TREE_CONTROL_GROUPS.flatMap(g => g.controls)) { const v = all.get(c.path); if (typeof v === 'number') controls[c.path] = v; }
    return { controls, settable: Object.fromEntries(all) };
}
