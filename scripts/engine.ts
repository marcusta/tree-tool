// A tree for an engine with a wind shader of its own (Godot 4, Unity 6): a .glb with its detail levels and a
// shadow mesh, the species' pictures beside it, and the engine's files.
//
//   bun run engine -- <species>/<preset> --textures <folder> --out <folder> [--seed <n>] [--name <file name>] [--root-exposure <0..1>]
//     [--bark-size <0.5..2>] [--bark-variation <0..0.4>] [--bark-relief <0..2>] [--bark-parallax <0..0.08>]
//
// <folder> holds the species' pictures, named after the species: <id>.png (leaf atlas, alpha = cut-out),
// <id>-normal.png, <id>-rough.png, <id>-bark.jpg, <id>-bark-normal.jpg, <id>-bark-rough.png, and when there are such:
// <id>-ao.png, <id>-trans.png (leaf translucency), <id>-bark-ao.jpg, <id>-bark-height.png (tree-tool-models/models/<id>).
// The .glb has nodes LOD0, LOD1, LOD2 (the species' levels) and Shadow (a sparse cut-out crown drawn into shadow maps
// only, the same for every level: the shadow never pops). Godot: the .tscn and shaders beside it (engine-godot.ts).
// Unity 6 HDRP: unity/TreeTool, to copy into a project's Assets as TreeTool and build there (engine-unity.ts).
import { copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_LODS, generateTree, triangles, type TreeLodSpec, type TreeMesh } from '../packages/trees/generator';
import { TREE_CONTROL_GROUPS, writeParam } from '../packages/trees/controls';
import { presetLods, presetParams, species } from '../packages/trees/species';
import { treeGlb } from '../packages/trees/export/gltf';
import { treeFbx, type ShaderChannels } from '../packages/trees/export/fbx';
import { godotFiles, LOD_END } from './engine-godot';
import { barkGraph, leavesGraph, type UnityTreeConfig } from './engine-unity';

const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const target = args.find(a => !a.startsWith('--') && a.includes('/'));
const texDir = value('textures'), outDir = value('out');
if (!target || !texDir || !outDir) {
    console.error('Usage: bun run engine -- <species>/<preset> --textures <folder> --out <folder> [--seed <n>] [--name <file>] [--root-exposure <0..1>] [--bark-size <n>] [--bark-variation <n>] [--bark-relief <n>] [--bark-parallax <n>]');
    process.exit(1);
}
const [speciesId, preset] = target.split('/') as [string, string];
const seed = Number(value('seed') ?? 1);
const name = value('name') ?? speciesId.replace(/-/g, '_');

/** The shadow crown: few, large cards on a bare frame. */
export const SHADOW_LOD: TreeLodSpec = { trunk: 6, limb: 3, side: 0, twig: 0, cards: 0.18, cardScale: 1.85, cardRows: 1, cardCols: 1, segStep: 6, sideMinM: 0 };

const sp = species(speciesId);
const levels = presetLods(sp, preset) ?? DEFAULT_LODS;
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
const { normalScale, parallax } = params.bark;
const barkLook = { ...sp.barkLook, normalScale, parallax };
const tree = generateTree(params, sp.materials, seed, [...levels, SHADOW_LOD]);
const names = [...levels.map((_, i) => `LOD${i}`), 'Shadow'];

const required = {
    leaf: `${speciesId}.png`, leafNormal: `${speciesId}-normal.png`, leafRough: `${speciesId}-rough.png`,
    bark: `${speciesId}-bark.jpg`, barkNormal: `${speciesId}-bark-normal.jpg`, barkRough: `${speciesId}-bark-rough.png`,
};
const optional = { leafAo: `${speciesId}-ao.png`, leafTrans: `${speciesId}-trans.png`, barkAo: `${speciesId}-bark-ao.jpg`, barkHeight: `${speciesId}-bark-height.png` };
mkdirSync(path.join(outDir, 'textures'), { recursive: true });
const files: Partial<Record<keyof typeof required | keyof typeof optional, string>> & typeof required = { ...required };
for (const [key, f] of Object.entries({ ...required, ...optional })) {
    const from = path.join(texDir, f);
    if (!existsSync(from)) {
        if (key in required) throw Error(`No ${from}`);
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
    return { uv2: null, uv3: null, rgba };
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
    copyFileSync(path.join(texDir, f), path.join(treeDir, rel));
    return rel;
};
const config: UnityTreeConfig = {
    name, fbx: `${name}.fbx`, heightM: Number(tree.heightM.toFixed(2)), trunkRadiusM: params.trunkRadiusM,
    lodEndM: LOD_END.slice(0, levels.length),
    leaves: { albedo: place(files.leaf, false)!, normal: place(files.leafNormal, false)!, rough: place(files.leafRough, true)!,
        ao: place(files.leafAo, true), trans: place(files.leafTrans, true), ...(sp.leafTint ? { tint: sp.leafTint } : {}), ...(sp.leafSheen !== undefined ? { sheen: sp.leafSheen } : {}) },
    bark: { albedo: place(files.bark, false)!, normal: place(files.barkNormal, false)!, rough: place(files.barkRough, true)!,
        ao: place(files.barkAo, true), height: place(files.barkHeight, true), look: { ...barkLook, overrideRelief: true } },
};
writeFileSync(path.join(treeDir, `${name}.tree.json`), JSON.stringify(config, null, 2) + '\n');
writeFileSync(path.join(unityRoot, 'Shaders', 'TreeToolLeaves.shadergraph'), leavesGraph(tree.heightM));
writeFileSync(path.join(unityRoot, 'Shaders', 'TreeToolBark.shadergraph'), barkGraph(tree.heightM));
cpSync(path.join(import.meta.dir, 'unity'), unityRoot, { recursive: true });

console.log(`${path.join(outDir, name + '.glb')}: ${tree.heightM.toFixed(1)} m\n  ${counts.join('\n  ')}`);
