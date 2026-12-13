// The lab link's work, shared by its server (start.ts) and its command (show.ts): a recipe's tree shown in the Unity 6
// tree lab through the receiver (scripts/unity-lab-link/Editor/TreeLabLink.cs), shot from the lab's named cameras
// (scripts/lab-sets.json), and saved through the lab's own run (scripts/lab.ts: engine.ts export, TreeToolBuilder).
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { engineArgs, makeTree, packTree, repo, texturesDir, type LevelCount, type LinkTree, type Recipe } from './tree';
import { species } from '../../packages/trees/species';
import { defaultProject } from '../lab-app/platform';

export interface LinkOptions {
    /** The lab project the receiver runs in: a copy of the tree lab, never the lab another session shoots in. */
    project: string;
    unityPort: number;
    /** Where pictures and saved trees go. */
    outDir: string;
    /** The species' pictures; unset = ../tree-tool-models/models/<species>. */
    textures?: string;
    /** golf-map's bridge client, for scripts/lab.ts; unset = lab.ts' own default. */
    bridge?: string;
}

export const DEFAULTS: LinkOptions = {
    project: process.env.TREE_LAB_LINK_PROJECT ?? defaultProject,
    unityPort: Number(process.env.TREE_LAB_LINK_PORT ?? 5192),
    outDir: path.join(repo, 'out', 'lab-link'),
};

// ---- the lab's cameras ---------------------------------------------------------------------------------------------

interface Shot { name: string; from: number[]; at: number[]; width?: number; height?: number; fov?: number }
interface LabSet { empty?: boolean; woodOnly?: boolean; lod?: number; sunScale?: number; skyScale?: number; sunShadows?: boolean; near?: number; ground?: boolean; still?: boolean;
    /** false: the lab's height fog off for these shots (what the fog adds to a crown, measured) */
    fog?: boolean;
    /** false: no bloom for these shots (HDRP's default profile glows the bright sky over a dark crown) */
    bloom?: boolean;
    leafProps?: Record<string, number | number[]>;
    /** the bark material's properties for these shots, as leafProps the leaves' */
    barkProps?: Record<string, number | number[]>; orbit?: unknown; joints?: unknown; shots?: Shot[] }
/** A set as the receiver takes it. */
export interface SendSet { name: string; woodOnly: boolean; lod: number; sunScale: number; skyScale: number; sunShadows: boolean; near: number; hideGround: boolean; still: boolean; noFog?: boolean; noBloom?: boolean;
    leafProps: { name: string; value?: number; vector?: number[] }[]; barkProps?: { name: string; value?: number; vector?: number[] }[]; shots: Required<Shot>[] }

let labSetsGiven: { shotSets: Record<string, LabSet> } | null = null;
/** lab-sets.json handed in by a program built into one file (scripts/lab-app), which has no repo to read it from. */
export const useLabSets = (json: unknown) => { labSetsGiven = json as { shotSets: Record<string, LabSet> }; };

/** lab-sets.json's shot sets that hold fixed cameras for a whole tree, read as the file is now. */
export function labSets(): Record<string, LabSet & { shots: Shot[] }> {
    const all = (labSetsGiven ?? JSON.parse(readFileSync(path.join(repo, 'scripts', 'lab-sets.json'), 'utf8'))).shotSets as Record<string, LabSet>;
    return Object.fromEntries(Object.entries(all).filter(([, s]) => !s.empty && s.shots?.length)) as Record<string, LabSet & { shots: Shot[] }>;
}

/** Every fixed view by name: `<set>-<shot>`. */
export function viewList(): { view: string; set: string; shot: string; width: number; height: number; fov: number }[] {
    return Object.entries(labSets()).flatMap(([set, s]) => s.shots.map(shot => ({ view: `${set}-${shot.name}`, set, shot: shot.name, width: shot.width ?? 1050, height: shot.height ?? 1330, fov: shot.fov ?? 40 })));
}

/** Views (`<set>-<shot>`, or `<set>` for all its shots) as sets to send. maxPx: no picture's longer side above this.
 *  still: the tree drawn without wind, whatever the set says (two pictures of one tree then agree). */
export function setsFor(views: string[], o: { maxPx?: number; still?: boolean } = {}): SendSet[] {
    const all = labSets(), out = new Map<string, SendSet>();
    for (const view of views) {
        const setName = Object.keys(all).filter(s => view === s || view.startsWith(`${s}-`)).sort((a, b) => b.length - a.length)
            .find(s => view === s || all[s]!.shots.some(x => `${s}-${x.name}` === view));
        if (!setName) throw Error(`No view ${view} in scripts/lab-sets.json (${viewList().map(v => v.view).join(', ')})`);
        const s = all[setName]!;
        if (!out.has(setName)) out.set(setName, {
            name: setName, woodOnly: s.woodOnly ?? false, lod: s.lod ?? -1, sunScale: s.sunScale ?? 1, skyScale: s.skyScale ?? 1, sunShadows: s.sunShadows ?? true,
            near: s.near ?? 0.1, hideGround: s.ground === false, still: o.still ?? s.still ?? false, ...(s.fog === false ? { noFog: true } : {}), ...(s.bloom === false ? { noBloom: true } : {}),
            leafProps: Object.entries(s.leafProps ?? {}).map(([name, v]) => Array.isArray(v) ? { name, vector: v } : { name, value: v }),
            ...(s.barkProps ? { barkProps: Object.entries(s.barkProps).map(([name, v]) => Array.isArray(v) ? { name, vector: v } : { name, value: v }) } : {}), shots: [],
        });
        for (const shot of s.shots) {
            if (view !== setName && view !== `${setName}-${shot.name}`) continue;
            const width = shot.width ?? 1050, height = shot.height ?? 1330, k = Math.min(1, (o.maxPx ?? Infinity) / Math.max(width, height));
            const set = out.get(setName)!;
            if (!set.shots.some(x => x.name === shot.name)) set.shots.push({ name: shot.name, from: shot.from, at: shot.at, width: Math.round(width * k), height: Math.round(height * k), fov: shot.fov ?? 40 });
        }
    }
    return [...out.values()];
}

// ---- the receiver --------------------------------------------------------------------------------------------------

export interface UnityShot { set: string; name: string; file: string; width: number; height: number; lod: number; screenHeight: number }
export interface UnityPrint {
    tree: string; lodSize: number; lodTransitions: number[]; lodFade: string;
    meshes: { name: string; attributes: string; shadows: string; motion: string; enabled: boolean; vertices: number; triangles: number[]; min: number[]; max: number[] }[];
    materials: { name: string; shader: string; values: string[] }[];
}
export interface UnityReply {
    ok: boolean; error?: string; project: string; scene: string; unity: string; tree?: string;
    ms: { wait: number; read: number; meshes: number; objects: number; shoot: number; total: number };
    shots: UnityShot[]; print?: UnityPrint;
}

async function unity(o: LinkOptions, route: string, body?: Uint8Array | string, timeoutS = 120): Promise<UnityReply> {
    let r: Response;
    try {
        r = await fetch(`http://127.0.0.1:${o.unityPort}/${route}`, body === undefined ? { signal: AbortSignal.timeout(5000) }
            : { method: 'POST', body: body as BodyInit, headers: { 'X-Tree-Lab-Link': '1' }, signal: AbortSignal.timeout(timeoutS * 1000) });
    } catch (e) {
        throw Error(`No answer from the tree lab's receiver on port ${o.unityPort} (${(e as Error).message}): is ${o.project} open in Unity? Start it with bun scripts/lab-link/start.ts`);
    }
    const reply = await r.json() as UnityReply;
    if (!reply.ok) throw Error(`Unity: ${reply.error}`);
    return reply;
}

/** The receiver's state, or null when none answers. */
export async function unityStatus(o: LinkOptions): Promise<UnityReply | null> {
    try { return await unity(o, 'status'); } catch { return null; }
}

// ---- the species' materials ----------------------------------------------------------------------------------------
// A shown tree wears copies of the materials TreeToolBuilder built for a tree of its species in the lab project (and
// the recipe's own values put on them: height, bark relief). They are built once per species through scripts/lab.ts,
// and again when what they are made from changes: the species' look, its pictures, the shader graphs or the builder.

const sha = (text: string | Uint8Array) => createHash('sha256').update(text).digest('hex');
const baseVariant = (speciesId: string) => `link-base-${speciesId}`;
const labFolder = (variant: string, seed: number) => `Assets/TreeTool/Trees/lab_${variant.replace(/[^A-Za-z0-9]+/g, '_')}_s${seed}`;

function lookKey(speciesId: string, o: LinkOptions): string {
    const sp = species(speciesId), dir = texturesDir(speciesId, o.textures);
    const pictures = existsSync(dir) ? readdirSync(dir).sort().map(f => { const s = statSync(path.join(dir, f)); return `${f}:${s.size}:${Math.round(s.mtimeMs)}`; }) : [];
    const sources = ['scripts/engine-unity.ts', 'scripts/shadergraph.ts', 'scripts/unity/Editor/TreeToolBuilder.cs'].map(f => sha(readFileSync(path.join(repo, f))));
    return sha(JSON.stringify([sp.leafTint, sp.leafSheen, sp.barkLook, pictures, sources]));
}

function runLab(args: string[], o: LinkOptions): string {
    const cmd = ['bun', 'scripts/lab.ts', ...args, '--project', o.project, ...(o.textures ? ['--textures', o.textures] : []), ...(o.bridge ? ['--bridge', o.bridge] : [])];
    const r = Bun.spawnSync(cmd, { cwd: repo, stdout: 'pipe', stderr: 'pipe' });
    if (r.exitCode !== 0) throw Error(`scripts/lab.ts failed:\n${r.stdout.toString()}${r.stderr.toString()}`.trim());
    return r.stdout.toString();
}

/** A script reload stops the receiver for some seconds (lab.ts copies TreeLab.cs and the builder in when they changed). */
async function waitForReceiver(o: LinkOptions, seconds = 90): Promise<void> {
    for (let i = 0; i < seconds; i++) {
        if (await unityStatus(o)) return;
        await Bun.sleep(1000);
    }
    throw Error(`The tree lab's receiver did not come back on port ${o.unityPort}`);
}

/** The species' built materials in the lab project (asset paths), built now when they are missing or stale. */
export async function speciesMaterials(recipe: Recipe, o: LinkOptions, log: (line: string) => void = () => {}): Promise<{ bark: string; leaves: string; builtMs?: number }> {
    const name = recipe.species.replace(/-/g, '_'), folder = labFolder(baseVariant(recipe.species), 1);
    const mats = { bark: `${folder}/${name}_Bark.mat`, leaves: `${folder}/${name}_Leaves.mat` };
    const dir = path.join(o.outDir, 'base', recipe.species), keyFile = path.join(dir, 'look.key'), key = lookKey(recipe.species, o);
    const there = existsSync(path.join(o.project, mats.bark)) && existsSync(path.join(o.project, mats.leaves));
    if (there && existsSync(keyFile) && readFileSync(keyFile, 'utf8') === key) return mats;
    log(`building ${recipe.species}'s materials in ${path.basename(o.project)} (once per species, and when its look changes)`);
    const t0 = performance.now();
    await unity(o, 'open', '{}');
    runLab([`${recipe.species}/${recipe.preset}`, '--out', dir, '--variant-name', baseVariant(recipe.species), '--probe'], o);
    await waitForReceiver(o);
    mkdirSync(dir, { recursive: true });
    writeFileSync(keyFile, key);
    return { ...mats, builtMs: Math.round(performance.now() - t0) };
}

// ---- show ----------------------------------------------------------------------------------------------------------

export interface Shown {
    recipe: Recipe;
    name: string;
    heightM: number;
    triangles: Record<string, LevelCount>;
    counts: LinkTree['counts'];
    /** Milliseconds: the generator, the tangents, packing the buffers, the way to Unity and back (less Unity's own
     *  time), Unity's wait for its main thread, reading the buffers, building the meshes, the objects, the pictures. */
    ms: { generator: number; pack: number; transfer: number; unityWait: number; unityRead: number; meshes: number; tangents: number; objects: number; picture: number; total: number; materialsBuilt?: number };
    bytes: number;
    pictures: UnityShot[];
    print?: UnityPrint;
}

const props = (values: Record<string, number>) => Object.entries(values).map(([name, value]) => ({ name, value }));

/** The recipe's tree made here, shown in the lab and shot from `sets`; the pictures land in `picturesDir`. */
export async function show(recipe: Recipe, sets: SendSet[], picturesDir: string, o: LinkOptions, log: (line: string) => void = () => {}): Promise<Shown> {
    const mats = await speciesMaterials(recipe, o, log);
    const t1 = performance.now();
    const tree = makeTree(recipe, o.textures);
    const t2 = performance.now();
    mkdirSync(picturesDir, { recursive: true });
    const packMs: { tangents?: number } = {};
    const body = packTree(tree, {
        name: tree.name, heightM: tree.heightM, trunkRadiusM: tree.trunkRadiusM, lodEndM: tree.lodEndM,
        bark: { asset: mats.bark, props: props(tree.materialProps.bark) }, leaves: { asset: mats.leaves, props: props(tree.materialProps.leaves) },
        outDir: picturesDir.replace(/\\/g, '/'), sets,
    }, packMs);
    const t3 = performance.now();
    const reply = await unity(o, 'show', body);
    const t4 = performance.now();
    const r = (x: number) => Math.round(x);
    return {
        recipe, name: tree.name, heightM: tree.heightM, triangles: tree.triangles, counts: tree.counts, bytes: body.length,
        ms: { generator: tree.ms.generator, tangents: packMs.tangents ?? 0, pack: r(t3 - t2) - (packMs.tangents ?? 0), transfer: r(t4 - t3 - reply.ms.total - reply.ms.wait), unityWait: r(reply.ms.wait), unityRead: r(reply.ms.read), meshes: r(reply.ms.meshes),
            objects: r(reply.ms.objects), picture: r(reply.ms.shoot), total: r(t4 - t1), ...(mats.builtMs ? { materialsBuilt: mats.builtMs } : {}) },
        pictures: reply.shots, print: reply.print,
    };
}

/** Whatever stands in the lab (a built prefab the lab's run placed, or a shown tree), shot with the same code. */
export async function shootPlaced(sets: SendSet[], picturesDir: string, o: LinkOptions): Promise<UnityReply> {
    mkdirSync(picturesDir, { recursive: true });
    return unity(o, 'shoot', JSON.stringify({ outDir: picturesDir.replace(/\\/g, '/'), sets }));
}

// ---- save ----------------------------------------------------------------------------------------------------------

/** What tells a shown tree from a built one, in the receiver's prints: one line per difference. */
export function printDifferences(shown: UnityPrint, built: UnityPrint): string[] {
    const out: string[] = [];
    const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
    if (!near(shown.lodSize, built.lodSize, 1e-3)) out.push(`LOD group size: shown ${shown.lodSize}, built ${built.lodSize}`);
    if (shown.lodFade !== built.lodFade) out.push(`LOD fade: shown ${shown.lodFade}, built ${built.lodFade}`);
    if (shown.lodTransitions.length !== built.lodTransitions.length || shown.lodTransitions.some((t, i) => !near(t, built.lodTransitions[i]!, 1e-5)))
        out.push(`LOD transitions: shown ${shown.lodTransitions.join(', ')}, built ${built.lodTransitions.join(', ')}`);
    for (const b of built.meshes) {
        const s = shown.meshes.find(m => m.name === b.name);
        if (!s) { out.push(`${b.name}: not in the shown tree`); continue; }
        if (s.triangles.join() !== b.triangles.join()) out.push(`${b.name} triangles (bark, leaves): shown ${s.triangles.join(', ')}, built ${b.triangles.join(', ')}`);
        const off = Math.max(...[0, 1, 2].flatMap(i => [Math.abs(s.min[i]! - b.min[i]!), Math.abs(s.max[i]! - b.max[i]!)]));
        if (off > 2e-3) out.push(`${b.name} bounds: ${off.toFixed(4)} m apart`);
        if (s.shadows !== b.shadows || s.motion !== b.motion) out.push(`${b.name} renderer: shown ${s.shadows}/${s.motion}, built ${b.shadows}/${b.motion}`);
        // the importer adds the FBX's two empty uv sets, which no Tree Tool shader reads; the rest must agree
        const attrs = (a: string) => a.split(' ').filter(x => !/^TexCoord[12]:/.test(x)).sort().join(' ');
        if (attrs(s.attributes) !== attrs(b.attributes)) out.push(`${b.name} vertex attributes: shown ${attrs(s.attributes)}, built ${attrs(b.attributes)}`);
    }
    for (const s of shown.meshes) if (!built.meshes.some(m => m.name === s.name)) out.push(`${s.name}: not in the built tree`);
    for (const b of built.materials) {
        const s = shown.materials.find(m => m.name === b.name);
        if (!s) { out.push(`material ${b.name}: not on the shown tree`); continue; }
        if (s.shader !== b.shader) out.push(`material ${b.name} shader: shown ${s.shader}, built ${b.shader}`);
        const have = new Map(s.values.map(v => [v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)]));
        for (const v of b.values) {
            const k = v.slice(0, v.indexOf('=')), val = v.slice(v.indexOf('=') + 1);
            // textures are each tree's own copies of the species' pictures: the built tree's name them after itself
            if (have.get(k) !== val && !/Map$|_mask$/i.test(k)) out.push(`material ${b.name} ${k}: shown ${have.get(k)}, built ${val}`);
        }
    }
    return out;
}

export interface Saved {
    name: string;
    recipe: Recipe;
    /** The built prefab in the lab project, and the folder with its recipe, run.json and pictures. */
    prefab: string;
    folder: string;
    project: string;
    rebuild: string;
    triangles: Record<string, LevelCount>;
    pictures: { view: string; shown: string; built: string }[];
    /** The shown tree against the built one: empty = the same triangles, bounds, LOD group and material values. */
    differences: string[];
    ms: { show: number; build: number; shoot: number };
}

/** The recipe's tree written through the lab's own run (engine.ts export, TreeToolBuilder.Build in the lab project) as
 *  Assets/TreeTool/Trees/lab_<name>_s<seed>, with recipe.json beside the prefab and in <outDir>/saved/<name>. The tree
 *  is shown first and the built one shot from the same views, both without wind, so the two can be told apart. */
export async function save(recipe: Recipe, name: string, views: string[], o: LinkOptions, log: (line: string) => void = () => {}): Promise<Saved> {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) throw Error('A saved tree\'s name is letters, digits, - and _');
    if (name.startsWith('link-base')) throw Error('link-base... names are the link\'s own');
    const folder = path.join(o.outDir, 'saved', name), sets = setsFor(views, { still: true }), setNames = [...new Set(sets.map(s => s.name))];
    const t0 = performance.now();
    const shown = await show(recipe, sets, path.join(folder, 'shown'), o, log);
    const t1 = performance.now();
    log(`building ${name} in ${path.basename(o.project)} through scripts/lab.ts`);
    const target = `${recipe.species}/${recipe.preset}`;
    const labArgs = [target, '--out', folder, '--seed', String(recipe.seed), '--variant-name', name, ...(Object.keys(recipe.set).length ? ['--params', JSON.stringify(recipe.set)] : []), '--shots', setNames.join(',')];
    runLab(labArgs, o);
    await waitForReceiver(o);
    const t2 = performance.now();
    const built = await shootPlaced(sets, path.join(folder, 'built'), o);
    const t3 = performance.now();
    const run = JSON.parse(readFileSync(path.join(folder, 'run.json'), 'utf8')) as { triangles: Record<string, LevelCount>; heightM: number; prefab: string };
    const differences = shown.print && built.print ? printDifferences(shown.print, built.print) : ['no print from Unity to compare'];
    for (const [level, c] of Object.entries(run.triangles)) {
        const s = shown.triangles[level];
        if (!s || s.total !== c.total || s.wood !== c.wood || s.leaves !== c.leaves) differences.push(`${level} triangles: shown ${JSON.stringify(s)}, engine.ts ${JSON.stringify(c)}`);
    }
    if (Math.abs(run.heightM - shown.heightM) > 0.051) differences.push(`height: shown ${shown.heightM} m, engine.ts ${run.heightM} m`);
    const rebuild = `bun scripts/lab.ts ${target} ${labArgs.slice(1).map(a => /[^\w./,:=-]/.test(a) ? `'${a}'` : a).join(' ')} --project ${o.project}`;
    const record = { name, recipe, engine: `bun scripts/engine.ts ${target} --textures ${texturesDir(recipe.species, o.textures)} --out <folder> ${engineArgs(recipe).join(' ')}`, rebuild,
        prefab: run.prefab, project: o.project, triangles: run.triangles, heightM: run.heightM, differencesFromShown: differences };
    writeFileSync(path.join(folder, 'recipe.json'), JSON.stringify(record, null, 1) + '\n');
    cpSync(path.join(folder, 'recipe.json'), path.join(o.project, path.dirname(run.prefab), 'recipe.json'));
    return {
        name, recipe, prefab: run.prefab, folder, project: o.project, rebuild, triangles: run.triangles, differences,
        pictures: shown.pictures.map(p => ({ view: p.name, shown: p.file, built: built.shots.find(b => b.name === p.name)?.file ?? '' })),
        ms: { show: Math.round(t1 - t0), build: Math.round(t2 - t1), shoot: Math.round(t3 - t2) },
    };
}
