// The tree lab app's generator: the tree generator, the control list and the lab's views as one program, with no
// browser and no repo beside it. Built into one file by scripts/lab-app/build.ts (bun build --compile); run from the
// repo it is `bun scripts/lab-app/treegen.ts`.
//
//   treegen serve [--textures <folder of species folders>]
//       The app (scripts/unity-lab-app) starts this and speaks to it over stdin and stdout. One request per line, as
//       JSON; one answer per request: its byte length (u32, little-endian), then the bytes. An answer is JSON, or for
//       `tree` the mesh buffers scripts/lab-link/tree.ts packs ("TLL2": header JSON, then the meshes).
//         { "cmd": "controls" }                        species with presets (each with `available`: its bark and leaf
//                                                      pictures are here, and `missing`), the slider groups, the lab's views
//         { "cmd": "about" }                           whether this build is behind: the commit its generator is from
//                                                      and which of the generator's files changed in the repo since
//                                                      (treegen.json beside the program, written by build.ts), the
//                                                      species whose pictures differ from the library's; `line` in words
//         { "cmd": "values", "recipe": {..} }          the recipe's value for every slider, and the tree's measures
//                                                      as it builds (what the size questions are pre-filled with)
//         { "cmd": "fit", "recipe": {..}, "size": {..} }   size first (size.ts): the recipe for a tree of the asked
//             measures ({ heightM?, crownWidthM?, branchesFromM? }), and asked against built for each
//         { "cmd": "sets", "views": [..], "maxPx"?, "still"? }   views as shot sets
//         { "cmd": "tree", "recipe": {..}, "size"?: {..}, "views"?: [..], "maxPx"?, "still"? }
//             the tree; the header holds its numbers, what its materials are made from (the pictures' paths and the
//             values scripts/engine.ts writes to tree.json), `overlay` (what stands beside the tree for scale:
//             scale.ts) and the views as shot sets (the lab's fixed views, and `scale` / `scale-bare`). With `size` the tree is
//             fitted to it first: the header's recipe is then the fitted one and `fit` tells asked against built
//         { "cmd": "export", "recipe": {..}, "size"?: {..}, "out": "<folder>", "name"?: "<file name>" }
//             the tree as scripts/engine.ts exports it for Unity 6 (FBX, tree.json, pictures, shader graphs), with
//             recipe.json beside it
//   treegen <species>/<preset> ...        the agent's command: see scripts/lab-app/client.ts
//
// A recipe is { species, preset, seed, set } (scripts/lab-link/tree.ts).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
// @ts-expect-error the export script's own text, not the module: its shadow level is read from it (tree.ts)
import engineText from '../engine.ts' with { type: 'text' };
import labSetsJson from '../lab-sets.json';
// @ts-expect-error the builder and the wind component as text: an export carries them, as scripts/engine.ts' does
import builderText from '../unity/Editor/TreeToolBuilder.cs' with { type: 'text' };
// @ts-expect-error
import windText from '../unity/Runtime/TreeToolWind.cs' with { type: 'text' };
import { checkRecipe, controlList, makeTree, packTree, recipeValues, useEngineText, type LinkTree, type Recipe } from '../lab-link/tree';
import { setsFor, useLabSets, viewList } from '../lab-link/link';
import { leafPictureFiles, species } from '../../packages/trees/species';
import { presetParams } from '../../packages/trees/species';
import { treeFbx, type ShaderChannels } from '../../packages/trees/export/fbx';
import type { TreeMesh } from '../../packages/trees/generator';
import { barkByGirth, barkGraph, barkTilings, leavesGraph } from '../engine-unity';
import { client } from './client';
import { builtFrom, fitSize, measure, QUESTIONS, type Fit, type Size } from './size';
import { frameOf, measuresOf, scaleSet, sceneOf, SCALE_VIEWS, useScaleSets } from './scale';
import { isTreegen } from './platform';

useEngineText(engineText as string);
useLabSets(labSetsJson);
useScaleSets(JSON.stringify(labSetsJson));

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

/** The folder of species folders (park-broadleaf/park-broadleaf.png ...): --textures, `models` beside the program,
 *  or the models repo beside this one. */
function modelsDir(): string {
    const given = flag('textures') ?? process.env.TREE_LAB_TEXTURES;
    if (given) return path.resolve(given);
    const beside = path.join(path.dirname(process.execPath), 'models');
    if (existsSync(beside)) return beside;
    return path.resolve(import.meta.dir, '..', '..', '..', 'tree-tool-models', 'models');
}

// ---- whether this build is behind the repo and the picture library ----

/** What build.ts writes beside the treegen.exe it places (treegen.json): the commit the generator was built from, its
 *  input files with their hashes, the repo and the picture library it came from. */
type Stamp = { commit: string; uncommitted: string[]; builtAt: string; repo: string; library: string; inputs: Record<string, string> };

function stamp(): Stamp | null {
    const file = path.join(path.dirname(process.execPath), 'treegen.json');
    try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Stamp : null; } catch { return null; }
}

const hashes = new Map<string, { key: string; hash: string }>();
/** A file's content hash, read again only when its size or write time changed. */
function hashOf(file: string): string | null {
    if (!existsSync(file)) return null;
    const s = statSync(file), key = `${s.size}:${s.mtimeMs}`, known = hashes.get(file);
    if (known?.key === key) return known.hash;
    const hash = Bun.hash(readFileSync(file)).toString(16);
    hashes.set(file, { key, hash });
    return hash;
}

/** The picture files of each species in a folder of species folders, as build.ts copies them. */
function pictureFiles(dir: string): Map<string, string[]> {
    const out = new Map<string, string[]>();
    if (!existsSync(dir)) return out;
    for (const sp of readdirSync(dir)) {
        const d = path.join(dir, sp);
        if (!statSync(d).isDirectory()) continue;
        const files = readdirSync(d).filter(f => f.startsWith(sp) && /\.(png|jpg|json)$/i.test(f));
        if (files.length) out.set(sp, files.sort());
    }
    return out;
}

/** The commit a repo's HEAD names, read from .git without git. */
function headOf(repo: string): string | null {
    try {
        const git = path.join(repo, '.git'), head = readFileSync(path.join(git, 'HEAD'), 'utf8').trim();
        if (!head.startsWith('ref: ')) return head.slice(0, 7);
        const ref = head.slice(5), loose = path.join(git, ref);
        if (existsSync(loose)) return readFileSync(loose, 'utf8').trim().slice(0, 7);
        const packed = readFileSync(path.join(git, 'packed-refs'), 'utf8').split(/\r?\n/).find(l => l.endsWith(' ' + ref));
        return packed ? packed.slice(0, 7) : null;
    } catch { return null; }
}

/** This build against the repo it was built from and the picture library: which commit its generator is from,
 *  which of the generator's files have changed in the repo since, and the species whose pictures here differ from
 *  the library's. `line` says it in words, with the command that brings the build up to date. */
function about() {
    const st = stamp(), here = modelsDir().replace(/\\/g, '/');
    const library = (st?.library ?? (isTreegen(process.execPath) ? '' : path.resolve(import.meta.dir, '..', '..', '..', 'tree-tool-models', 'models'))).replace(/\\/g, '/');
    const changed = st && existsSync(st.repo) ? Object.entries(st.inputs).filter(([f, h]) => hashOf(path.join(st.repo, f)) !== h).map(([f]) => f) : [];
    const differ: string[] = [];
    if (library && existsSync(library) && path.resolve(library) !== path.resolve(here)) {
        const mine = pictureFiles(here), theirs = pictureFiles(library);
        for (const sp of new Set([...mine.keys(), ...theirs.keys()])) {
            const a = mine.get(sp) ?? [], b = theirs.get(sp) ?? [];
            if (a.join('|') !== b.join('|') || a.some(f => hashOf(path.join(here, sp, f)) !== hashOf(path.join(library, sp, f)))) differ.push(sp);
        }
    }
    const repoNow = st && existsSync(st.repo) ? headOf(st.repo) : null;
    const generator = { commit: st ? st.commit + (st.uncommitted.length ? '+' : '') : 'working tree', builtAt: st?.builtAt ?? '', uncommitted: st?.uncommitted ?? [], repo: st?.repo ?? '', repoNow, changed, stale: changed.length > 0 };
    const pics = { here, library, differ, stale: differ.length > 0 };
    const stale = generator.stale || pics.stale;
    const dir = path.dirname(process.execPath).replace(/\\/g, '/');
    const parts = [
        generator.stale ? `the generator is from ${generator.commit}, and ${changed.length} of its files changed in ${st!.repo} since (${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ', ...' : ''})` : '',
        pics.stale ? `its pictures differ from the library's (${library}) for ${differ.join(', ')}` : '',
    ].filter(Boolean);
    // a tiling bark whose pictures are not here is not drawn: the stem then takes the trunk picture, drawn out over its height
    const noTiling = missingTilingBarks();
    const line = (stale
        ? `This lab build (${dir}) is out of date: ${parts.join('; ')}. Bring it up to date: cd ${st?.repo ?? 'D:/tree-tool'} && bun scripts/lab-app/build.ts --refresh --out "${dir}"`
        : `This lab build is up to date: generator ${generator.commit}${library ? ', pictures as the library\'s' : ''}.`)
        + (noTiling.length ? ` Tiling bark missing (the stem is drawn with the stretched trunk picture instead): ${noTiling.join(', ')} in ${here}.` : '');
    return { ok: true, stale, line, generator, pictures: pics, missingBarks: noTiling };
}

/** The tiling barks (lowerBark, upperBark) of the species that can be drawn here whose pictures are not beside the program. */
function missingTilingBarks(): string[] {
    return Object.keys(controlList().species).filter(id => !missingPictures(id).length).flatMap(id => {
        const sp = species(id);
        return [sp.lowerBark?.set, sp.upperBark?.set].filter(set => set && !existsSync(path.join(modelsDir(), id, `${id}-bark-${set}.jpg`))).map(set => `${id}/${id}-bark-${set}.jpg`);
    });
}

// ---- what the tree's materials are made from: scripts/engine.ts' tree.json, with the pictures where they lie ----

const REQUIRED = { leaf: '.png', leafNormal: '-normal.png', leafRough: '-rough.png', bark: '-bark.jpg', barkNormal: '-bark-normal.jpg', barkRough: '-bark-rough.png' };
const OPTIONAL = { leafAo: '-ao.png', leafTrans: '-trans.png', barkAo: '-bark-ao.jpg', barkHeight: '-bark-height.png' };

/** The drawn pictures in the repo (packages/trees/atlas), or `atlas` beside the program. */
function atlasDir(): string {
    return isTreegen(process.execPath) ? path.join(path.dirname(process.execPath), 'atlas') : path.resolve(import.meta.dir, '../../packages/trees/atlas');
}

/** Where a picture of a species is, by role: the leaves from atlasDir() when species.json gives leafPictures (never
 *  from the models folder then), everything else from the species folder (`dir`, default modelsDir()/<id>). */
function pictureFile(speciesId: string, key: string, tail: string, dir = path.join(modelsDir(), speciesId)): string {
    const leaf = key.startsWith('leaf') ? leafPictureFiles(speciesId) : null;
    return (leaf ? path.join(atlasDir(), leaf[key as keyof typeof leaf]) : path.join(dir, speciesId + tail)).replace(/\\/g, '/');
}

/** The pictures a species needs (bark and leaves: REQUIRED) that are not where this program looks for them, by full
 *  path; none missing: the species can be drawn. Read from the files each time, so a species whose pictures come in
 *  (scripts/textures/intake.ts, then the build copies them beside the program) is drawn without a change here. */
function missingPictures(speciesId: string): string[] {
    return Object.entries(REQUIRED).map(([key, tail]) => pictureFile(speciesId, key, tail)).filter(f => !existsSync(f));
}

/** A species that cannot be drawn here stops a request with what is missing and where it was looked for. */
function requireDrawable(speciesId: string) {
    const missing = missingPictures(speciesId);
    if (!missing.length) return;
    const can = Object.keys(controlList().species).filter(id => !missingPictures(id).length);
    throw Error(`'${speciesId}' cannot be drawn here: ${missing.length} of its ${Object.keys(REQUIRED).length} bark and leaf pictures are missing ` +
        `(${missing.map(f => path.basename(f)).join(', ')}), looked for in ${path.join(modelsDir(), speciesId).replace(/\\/g, '/')}. ` +
        `Species that can be drawn: ${can.join(', ') || 'none'}.`);
}

/** The pictures by role, with a preset's bark set (bark.set, '' = the species' own): <id>-bark-<set>.jpg, -normal.jpg,
 *  -rough.png and the optional -ao.jpg, -height.png in place of <id>-bark*. A set whose required files are missing stops
 *  the request with their names; nothing falls back to the species' own bark. */
function pictures(speciesId: string, barkSet = '', presetDir?: string): Record<keyof typeof REQUIRED, string> & Partial<Record<keyof typeof OPTIONAL, string>> {
    requireDrawable(speciesId);
    const dir0 = presetDir ?? path.join(modelsDir(), speciesId), out: Record<string, string> = {};
    const tailOf = (key: string, tail: string) => barkSet && key.startsWith('bark') ? tail.replace('-bark', `-bark-${barkSet}`) : tail;
    const missing: string[] = [];
    for (const [key, tail] of Object.entries({ ...REQUIRED, ...OPTIONAL })) {
        const file = pictureFile(speciesId, key, tailOf(key, tail), dir0);
        if (existsSync(file)) out[key] = file;
        else if (key in REQUIRED) missing.push(path.basename(file));
    }
    if (missing.length) throw Error(`The preset's bark set '${barkSet}' of ${speciesId} has no ${missing.join(', ')} in ${dir0.replace(/\\/g, '/')}.`);
    return out as ReturnType<typeof pictures>;
}

/** As engine.ts' `config` (tree.json), the pictures by full path. */
function materialConfig(tree: LinkTree) {
    const sp = species(tree.recipe.species);
    const params = presetParams(tree.recipe.species, tree.recipe.preset);
    // the leaves from species.json's leafPictures (pictureFile); pine/grown takes its bark from atlas/pine-grown too
    const grown = tree.recipe.species === 'pine' && tree.recipe.preset === 'grown';
    const f = pictures(tree.recipe.species, params.bark.set, grown ? path.join(atlasDir(), 'pine-grown') : undefined);
    for (const [key, v] of Object.entries(tree.recipe.set)) { const keys = key.split('.'), last = keys.pop()!; (keys.reduce<any>((o, k) => o[k], params))[last] = v; }
    const { normalScale, parallax } = params.bark;
    // the species' lower and upper bark, when the preset draws with the trunk picture and the models folder holds the set
    const tilings = barkTilings(sp, { stemHeightM: tree.stemHeightM, trunkRadiusM: tree.trunkRadiusM, barkTopV: params.barkTopV, tileM: params.bark.tileM ?? 0,
        byGirth: barkByGirth(tree.recipe.species, sp, params.bark.tileM ?? 0, path.join(modelsDir(), tree.recipe.species)) });
    const tilingBark = (set: string | undefined, tiling: number[] | null) => {
        if (!set || !tiling || !existsSync(path.join(modelsDir(), tree.recipe.species, `${tree.recipe.species}-bark-${set}.jpg`))) return null;
        const p = pictures(tree.recipe.species, set);
        return { albedo: p.bark, normal: p.barkNormal, rough: p.barkRough, ao: p.barkAo ?? '', height: p.barkHeight ?? '', tiling };
    };
    const lower = tilingBark(sp.lowerBark?.set, tilings.lower), upper = tilingBark(sp.upperBark?.set, tilings.upper);
    return {
        name: tree.name, heightM: tree.heightM, trunkRadiusM: tree.trunkRadiusM, lodEndM: tree.lodEndM,
        leaves: { albedo: f.leaf, normal: f.leafNormal, rough: f.leafRough, ao: f.leafAo ?? '', trans: f.leafTrans ?? '',
            ...(sp.leafTint ? { tint: sp.leafTint } : {}), sheen: sp.leafSheen ?? -1, backFaceView: -1, crownShade: -1,
            skyReflection: (sp as { leafSkyReflection?: number }).leafSkyReflection ?? -1, worldFaceView: tree.recipe.species === 'park-oak' ? 1 : 0, oneNormal: sp.leafOneNormal ?? false },
        bark: { albedo: f.bark, normal: f.barkNormal, rough: f.barkRough, ao: f.barkAo ?? '', height: f.barkHeight ?? '',
            look: { ...sp.barkLook, normalScale, parallax, overrideRelief: true }, ...(lower ? { lower } : {}), ...(upper ? { upper } : {}) },
    };
}

// ---- the commands ----

type Request = { cmd: string; recipe?: unknown; seed?: number; size?: Size; views?: string[]; maxPx?: number; still?: boolean; out?: string; name?: string };

/** The recipe a request builds: its own, or with `size` the one fitted to the asked measures. */
function resolve(req: Request): { recipe: Recipe; fit: Fit | null } {
    // seed: this seed in place of the recipe's (the app's seed gallery asks for one recipe at many seeds)
    const given = checkRecipe(Number.isInteger(req.seed) && req.recipe && typeof req.recipe === 'object' ? { ...req.recipe, seed: req.seed } : req.recipe);
    requireDrawable(given.species);   // before the fit's rounds: a tree that cannot be drawn is not fitted either
    const fit = fitSize(given, req.size);
    return { recipe: fit?.recipe ?? given, fit };
}
const fitOut = (fit: Fit | null) => fit && { rows: fit.rows, derived: fit.derived, rounds: fit.rounds, ms: fit.ms };

function controls() {
    const list = controlList();
    return {
        // every species, each with whether its pictures are here (the app lists only those that are) and if not which
        species: Object.entries(list.species).map(([id, s]) => { const missing = missingPictures(id); return { id, name: s.name, presets: s.presets, available: !missing.length, missing }; }),
        pictures: modelsDir().replace(/\\/g, '/'),
        groups: list.groups,
        questions: QUESTIONS, scaleViews: SCALE_VIEWS,
        views: viewList().map(v => { const shot = setsFor([v.view])[0]!.shots[0]!; return { ...v, from: shot.from, at: shot.at }; }),
    };
}

function values(recipe: Recipe) {
    const v = recipeValues(recipe), m = measure(recipe);
    return { recipe, controls: Object.entries(v.controls).map(([path, value]) => ({ path, value })),
        sizes: QUESTIONS.map(q => ({ key: q.key, value: Number(m[q.key].toFixed(2)) })), built: m };
}

function tree(req: Request): Uint8Array {
    const tFit = performance.now(), { recipe, fit } = resolve(req), t0 = performance.now();
    const made = makeTree(recipe, path.join(modelsDir(), recipe.species));
    const ms: { tangents?: number } = {};
    const header = {
        name: made.name, recipe, recipeText: JSON.stringify(recipe), heightM: made.heightM, trunkRadiusM: made.trunkRadiusM, lodEndM: made.lodEndM,
        triangles: made.triangles, levels: Object.entries(made.triangles).map(([name, t]) => ({ name, ...t })), counts: made.counts,
        config: materialConfig(made), sets: [] as unknown[],
        fit: fitOut(fit), built: null as unknown, overlay: null as unknown, scaleFrame: null as unknown,
        ms: { fit: Math.round(t0 - tFit), generator: made.ms.generator, measure: 9999999, tangents: 9999999, pack: 9999999 },
    };
    // the times are part of the header, and the buffers are laid out after it: packed with room for them, then
    // written again with the times in
    // the tree's measures as it stands, whether or not a size was asked
    const tMeasure = performance.now();
    const { full, measures } = measuresOf(made), scene = sceneOf(measures, recipe);
    header.built = Object.fromEntries(Object.entries(builtFrom(full)).map(([k, v]) => [k, Number(v.toFixed(2))]));
    // what stands beside it for scale (the app draws it when its Scale switch is on), and the views asked for: the
    // lab's fixed cameras, and the scale pictures, which are laid out round this tree
    header.overlay = scene.overlay;
    header.scaleFrame = frameOf(scene);
    const o = { maxPx: req.maxPx || undefined, still: req.still }, views = req.views ?? [];
    header.sets = [...setsFor(views.filter(v => !SCALE_VIEWS.includes(v)), o), ...views.filter(v => SCALE_VIEWS.includes(v)).map(v => scaleSet(v, scene, o))];
    header.ms.measure = Math.round(performance.now() - tMeasure);
    const packed = packTree(made, header, ms);
    const room = new DataView(packed.buffer).getUint32(4, true);
    const { meshes } = JSON.parse(new TextDecoder().decode(packed.subarray(8, 8 + room))) as { meshes: unknown };
    header.ms.tangents = ms.tangents ?? 0;
    header.ms.pack = Math.max(0, Math.round(performance.now() - t0) - made.ms.generator - header.ms.measure - header.ms.tangents);
    const text = new TextEncoder().encode(JSON.stringify({ ...header, meshes }));
    packed.fill(0x20, 8, 8 + room);
    packed.set(text, 8);
    return packed;
}

/** The wind data as vertex colours, as engine.ts windChannels. */
function windChannels(mesh: TreeMesh): ShaderChannels {
    const n = mesh.positions.length / 3, rgba = new Float32Array(n * 4), w = mesh.wind;
    for (let i = 0; i < n; i++) {
        const flutter = w[3 * i]!, sway = w[3 * i + 1]!;
        rgba.set([flutter, sway, flutter || sway ? w[3 * i + 2]! : 0, mesh.shade?.[i] ?? 1], 4 * i);
    }
    return { uv2: null, uv3: null, rgba };
}

/** The Unity 6 part of scripts/engine.ts' export, written by the generator's own writers: <out>/TreeTool/Trees/<name>
 *  (FBX, tree.json, pictures) and <out>/TreeTool/Shaders, to copy into a project's Assets and build there. */
function exportTree(req: Request) {
    const { recipe, fit } = resolve(req);
    if (!req.out) throw Error('export needs out: the folder to write to');
    const made = makeTree(recipe, path.join(modelsDir(), recipe.species)), sp = species(recipe.species), cfg = materialConfig(made);
    const name = req.name?.replace(/[^A-Za-z0-9_]+/g, '_') || made.name;
    const root = path.join(req.out, 'TreeTool'), dir = path.join(root, 'Trees', name);
    mkdirSync(path.join(dir, 'textures', 'source~'), { recursive: true });
    for (const d of ['Shaders', 'Editor', 'Runtime']) mkdirSync(path.join(root, d), { recursive: true });
    writeFileSync(path.join(root, 'Editor', 'TreeToolBuilder.cs'), builderText as string);
    writeFileSync(path.join(root, 'Runtime', 'TreeToolWind.cs'), windText as string);
    const lods = made.levels.slice(0, -1).map(l => l.mesh), shadow = made.levels[made.levels.length - 1]!.mesh;
    const fbx = treeFbx({
        id: name, build: { lods, heightM: made.heightM, counts: made.counts, stem: [] }, materials: sp.materials, channels: windChannels, stems: false,
        extra: [{ name: `${name}_Shadow`, mesh: shadow, channels: windChannels(shadow) }],
    });
    writeFileSync(path.join(dir, `${name}.fbx`), fbx);
    const place = (file: string, packed: boolean) => {
        if (!file) return undefined;
        const rel = `${packed ? 'textures/source~' : 'textures'}/${path.basename(file)}`;
        copyFileSync(file, path.join(dir, rel));
        return rel;
    };
    const placeBark = (b: NonNullable<typeof cfg.bark.lower>) => ({ ...b, albedo: place(b.albedo, false), normal: place(b.normal, false), rough: place(b.rough, true), ao: place(b.ao, true), height: place(b.height, true) });
    const config = {
        name, fbx: `${name}.fbx`, heightM: made.heightM, trunkRadiusM: made.trunkRadiusM, lodEndM: made.lodEndM,
        leaves: { ...cfg.leaves, albedo: place(cfg.leaves.albedo, false), normal: place(cfg.leaves.normal, false), rough: place(cfg.leaves.rough, true), ao: place(cfg.leaves.ao, true), trans: place(cfg.leaves.trans, true) },
        bark: { ...cfg.bark, albedo: place(cfg.bark.albedo, false), normal: place(cfg.bark.normal, false), rough: place(cfg.bark.rough, true), ao: place(cfg.bark.ao, true), height: place(cfg.bark.height, true),
            ...(cfg.bark.lower ? { lower: placeBark(cfg.bark.lower) } : {}), ...(cfg.bark.upper ? { upper: placeBark(cfg.bark.upper) } : {}) },
        ...(Object.keys(recipe.set).length ? { paramOverrides: recipe.set } : {}),
    };
    for (const k of ['sheen', 'backFaceView', 'crownShade', 'skyReflection'] as const) if (config.leaves[k] === -1) delete (config.leaves as Record<string, unknown>)[k];
    writeFileSync(path.join(dir, `${name}.tree.json`), JSON.stringify(config, null, 2) + '\n');
    writeFileSync(path.join(dir, 'recipe.json'), JSON.stringify(recipe, null, 1) + '\n');
    writeFileSync(path.join(root, 'Shaders', 'TreeToolLeaves.shadergraph'), leavesGraph(made.heightM));
    writeFileSync(path.join(root, 'Shaders', 'TreeToolBark.shadergraph'), barkGraph(made.heightM));
    return { ok: true, name, folder: dir.replace(/\\/g, '/'), fbxBytes: fbx.length, triangles: made.triangles, heightM: made.heightM, recipe, fit: fitOut(fit) };
}

function answer(req: Request): Uint8Array | object {
    switch (req.cmd) {
        case 'controls': return controls();
        case 'about': return about();
        case 'values': return values(checkRecipe(req.recipe));
        case 'sets': return { sets: setsFor(req.views ?? [], { maxPx: req.maxPx || undefined, still: req.still }) };
        case 'tree': return tree(req);
        case 'export': return exportTree(req);
        case 'fit': {
            const given = checkRecipe(req.recipe), fit = fitSize(given, req.size);
            if (!fit) throw Error('fit needs size: { heightM?, crownWidthM?, branchesFromM? }, at least one of them');
            return { ok: true, recipe: fit.recipe, rows: fit.rows, derived: fit.derived, built: fit.built, normal: fit.normal, rounds: fit.rounds, ms: fit.ms };
        }
        default: throw Error(`No command '${req.cmd}' (controls, about, values, sets, tree, export, fit)`);
    }
}

async function serve() {
    const out = Bun.stdout.writer();
    const send = (bytes: Uint8Array) => {
        const head = new Uint8Array(4);
        new DataView(head.buffer).setUint32(0, bytes.length, true);
        out.write(head); out.write(bytes);
        return out.flush();
    };
    for await (const line of console) {
        if (!line.trim()) continue;
        let reply: Uint8Array | object;
        try { reply = answer(JSON.parse(line) as Request); }
        catch (e) { reply = { ok: false, error: (e as Error).message }; }
        await send(reply instanceof Uint8Array ? reply : new TextEncoder().encode(JSON.stringify(reply)));
    }
}

if (args[0] === 'serve') await serve();
else if (args[0] === 'once') {
    // one request from the command line, the answer to stdout (JSON) or to --to <file> (a tree's buffers)
    const reply = answer(JSON.parse(args[1] ?? '{}') as Request);
    if (reply instanceof Uint8Array) { const to = flag('to'); if (to) writeFileSync(to, reply); console.log(JSON.stringify({ ok: true, bytes: reply.length, to })); }
    else console.log(JSON.stringify(reply, null, 1));
} else process.exit(await client(args));
