// One lab run: a tree exported, built in the Unity 6 tree lab and shot from named cameras, with a record of what
// was shot.
//
//   bun scripts/lab.ts <species>/<preset> --out <folder> --shots <set>[,<set>...] [--seed <n>] [--variant <name>]
//     [--textures <folder>] [--project <path>] [--bridge <call.ts>] [--twice] [--probe]
//     [--variant-name <name> [--params '<json>'] [--variant-json '<json>']]
//     [--only branch:auto | branch:<id> | shoot:auto | shoot:<card number>] [--parts] [--lock <file>]
//
// Steps: scripts/engine.ts exports the tree (with --twice a second time, to check that the FBX comes out byte for
// byte the same); the export's tree goes into the lab project as Assets/TreeTool/Trees/lab_<variant>_s<seed>
// (variants live side by side; the folder is replaced on every run); the lab builds its materials and prefab
// (Tools/Tree Tool/Lab/Build tree); then for each shot set lab.json is written and Apply and Shoot are run. The PNGs
// land in <out> as <set>-<shot>.png, beside run.json: commit, tag, hashes of the generator and species file, the
// variant and its overrides, triangles per LOD (wood and leaves), and every shot's camera and light.
// --probe also writes <out>/probe.json: the placed tree's bounds per mesh and sub-mesh, for placing cameras.
//
// Three things to look at, each on its own:
//   the whole tree without leaves     --shots bare                                (woodOnly: the bark sub-mesh alone)
//   one branch with all it carries    --only branch:auto --shots branch,branch-leaves,branch-joints
//   one leaf shoot                    --only shoot:auto --shots shoot,shoot-shape,shoot-joints
// --only (engine.ts --only, packages/trees/parts.ts) puts one part of the tree in the lab in place of the tree: the
// same vertices as in the tree, its middle 3 m above the origin, as a tree of its own beside the whole one
// (Assets/TreeTool/Trees/lab_<variant>_<only>_s<seed>). branch:auto is a branch off a bough that carries about a
// twenty-fifth of the leaves, shoot:auto the leaf card of middle length; --parts writes <out>/export/parts.json, every
// branch with its id, parent, size and what it carries, for picking a branch:<id> (leaf cards are numbered as the
// generator made them). run.json keeps `only` and the part (what was kept, its triangles, its forks).
//
// Sizes and gaps, measured in the finished meshes (engine.ts --measures, packages/trees/parts.ts): run.json's
// `measures` has the tree's height, crown width, lowest leaves, first branch and stem width, and at each level how
// many branch feet stand open (a vertex of the foot ring outside the wood it should sit in) and how far the leaf
// cards are from the points they hang from; a part's forks carry the same per level (part.unity.joints[].meshGapM).
// The lab scene shows them: beside whatever is placed stand a staff in bands (1 m; 10 cm or 1 cm for a part), a
// person 1.80 m tall (a golf ball beside a small part), lines at the tree's top, its first branch and its lowest
// leaves, a tape round the stem at 1.3 m, a bar as wide as the crown, and a panel of the numbers ("TreeLab scale" in
// the scene: there after every run, for looking in the Scene view). Pictures leave them out, but for the shot sets
// with `scale` (scale, scale-bare): one picture without perspective, square on, where a metre is as long everywhere.
//
// --lock <file>: the same part and the same cameras from run to run, whatever the generator does meanwhile. The first
// run writes the file: the part by id (branch:auto becomes branch:limb9) and by place (its anchor in the tree, and
// how it was moved into the lab), and every camera the run placed by what stood there (orbit and joints sets). A run
// with the file takes the part and the cameras from it (--only is then not given): the part stands where it stood,
// the cameras do not follow its new bounds, and a set the file has no cameras for gets them now and is added. Ids
// are numbers in the generator's order, so the run says how far the part's anchor is from where it was locked, and
// which part is nearest to that place now. Fixed shots (a set's `shots`) are as fixed as ever; `scale` sets are
// always fitted. Keep lock files where they last (scripts/lab-locks/), not under out/; delete one to lock anew.
//
// Shot sets and variants are data in lab-sets.json beside this script:
//   shotSets.<set> = { empty? (no tree: the sky and ground alone), woodOnly?, lod? (-1 = the lab's normal LOD switching), sunScale?, skyScale?, sunShadows?,
//                      shots?: [{ name, from, at, width, height, fov }],   (world metres, the tree at the origin)
//                      near? (the camera's near plane in metres, 0.1 unless set), ground?: false (the ground hidden
//                      for these shots: a camera may then look up from under it), still?: true (no wind on the
//                      placed tree: the wind shader moves a twig's tip some centimetres at any time, and a close-up
//                      of a fork should show the mesh as built), leafProps? (leaf material values for these shots,
//                      over the variant's: { "_EdgeFade": -2 } draws a card seen along its plane too, which the leaf
//                      shader otherwise fades out),
//                      orbit?: { views: [{ name, az, el }], fill?, fov?, width?, height? }: cameras round whatever is
//                        placed, aimed at the middle of its bounds (the lab's Probe, with woodOnly the wood's bounds;
//                        a part's own bounds, without the piece of wood it sits on)
//                        from azimuth az (degrees; x = cos az, z = sin az, as the sun's -50) and elevation el, as
//                        near as keeps the bounds (a part's own vertices) inside `fill` (0.8) of the picture; a
//                        shoot's view may have along: 'n' | '-n' | 'w' | 'a' in place of az and el: from over the
//                        card's upper side, its under side, from its side and from its far end,
//                      joints?: { count?, views?: ['a','b','c'], fov?, width?, height? }: with --only, close-ups of the
//                        part's forks (part.json: its own foot first, then its thickest forks, then one leaf twig; a
//                        shoot's mount and leaf): a = from square on to the fork's plane, b = from the other side,
//                        c = from between the parent's way on and the branch, looking into the crotch (a leaf card
//                        on its wood: a = its upper side, b = its under side, c = along its plane from the side);
//                        the picture is 14 parent radii wide at the fork (0.12 m at least),
//                      scale?: { az?, width?, height?, fill? }: one shot `<set>-front` without perspective from
//                        azimuth az (-18.5, the front camera's), level, fitted round the tree or part and the
//                        staff, person, lines and numbers beside it, which these shots show }
//   variants.<name> = { lod0?: { <TreeLodSpec field>: number } }          (passed to engine.ts --lod0)
//                     + params?: { <preset parameter path>: number | boolean }   (engine.ts --set path=value each),
//                       e.g. { "needles.sizeM": 0.3 }: a generator change beside the control, species.json untouched
//                     + engine?: [<engine.ts arguments>], e.g. ["--leaf-back-face-view", "1"]
//                     + optional lab-only overrides, set on the placed tree and the lab camera (the built assets stay
//                       as they are): leafProps?: { <leaf material property>: number | [x,y,z,w] } (a copy of the leaf
//                       material), motionVectors?: 'Camera'|'Object'|'ForceNoMotion', frameOff?: [<FrameSettingsField>]
//                     + only?: <part>: as --only on the command line (which wins)
//                     + sameTreeAs?: <variant>: no export or build, shoot that variant's tree as it stands in the project
//                       (for overrides that need no new export; run that variant once first)
// A variant on the command line, lab-sets.json untouched: --variant-name <name> with --params '{"needles.sizeM":0.3}'
// and/or --variant-json '<any variant fields>'; with --variant <base> as well it starts from that variant (its params
// and the command line's merged). run.json records it as given (adHoc: true).
// The lab project is TreeLabU6 with Assets/TreeToolLab/TreeLab.unity open; Unity is driven through golf-map's bridge
// client (unity/mcp/call.ts), found at ../golf-map unless --bridge names it.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

type Shot = { name: string; from: number[]; at: number[]; width?: number; height?: number; fov?: number; ortho?: number };
type Orbit = { views: { name: string; az?: number; el?: number; along?: string }[]; fill?: number; fov?: number; width?: number; height?: number };
type Joints = { count?: number; views?: string[]; fov?: number; width?: number; height?: number };
type ShotSet = { empty?: boolean; woodOnly?: boolean; lod?: number; sunScale?: number; skyScale?: number; sunShadows?: boolean; near?: number; ground?: boolean; still?: boolean; leafProps?: Record<string, number | number[]>; orbit?: Orbit; joints?: Joints; scale?: { az?: number; width?: number; height?: number; fill?: number }; shots?: Shot[] };
type Joint = { name: string; at: number[]; along: number[]; out: number[]; radiusM: number; parentRadiusM: number; gapM: number; meshGapM?: Record<string, number | null>; face?: number[] };
type Counted = Record<string, { joints: number; open: number; worstM: number; worst: string | null }>;
type CardGaps = Record<string, { drawn: number; medianGapM: number | null; worstGapM: number | null }>;
type Measures = { heightM: number; crown: { baseM: number; widestM: number; acrossM: number; meanM: number; hullUnity: number[][] } | null; firstBranchM: number | null; firstBranch: string | null;
    trunk: { atM: number; diameterM: number; centreUnity: number[] }[]; branches: Record<string, number>; cards: number; triangles: Record<string, { wood: number; leaves: number }>; joints: Counted; cardGaps: CardGaps };
type Lock = { comment?: string; target: string; seed: number; only: string | null; anchor?: number[]; move?: number[]; made?: string; commit?: string | null; shots: Record<string, Shot[]> };
type Part = { only: string; spec: string; kind: string; id: string; on: string; parent: string | null; lengthM: number; branches: number; leafTwigs: number; cards: number; move: number[]; anchor: number[];
    lock?: { offM: number; nearest: { id: string; offM: number } }; footRadiusM: number; parentRadiusM: number; joints: Counted; cardGaps: CardGaps; triangles: Record<string, { wood: number; leaves: number }>; unity: { min: number[]; max: number[]; own: { min: number[]; max: number[]; points: number[][] }; foot: number[]; joints: Joint[]; frame?: Record<string, number[]> } };
type Variant = { only?: string; lod0?: Record<string, number>; params?: Record<string, number | boolean>; engine?: string[]; sameTreeAs?: string; leafProps?: Record<string, number | number[]>; motionVectors?: string; frameOff?: string[] };
type Sets = { shotSets: Record<string, ShotSet>; variants: Record<string, Variant> };

const repo = path.resolve(import.meta.dir, '..');
const args = process.argv.slice(2);
const value = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const withValue = ['out', 'shots', 'seed', 'variant', 'variant-name', 'params', 'variant-json', 'textures', 'project', 'bridge', 'only', 'lock'];
const target = args.find((a, i) => !a.startsWith('--') && !withValue.includes(args[i - 1]?.slice(2) ?? ''));
const outArg = value('out');
const setNames = (value('shots') ?? '').split(',').filter(Boolean);
const probe = args.includes('--probe');
if (!target || !outArg || (!setNames.length && !probe)) {
    console.error('Usage: bun scripts/lab.ts <species>/<preset> --out <folder> --shots <set>[,<set>...] [--seed <n>] [--variant <name>] [--textures <folder>] [--project <path>] [--bridge <call.ts>] [--twice] [--probe] [--only branch:auto|branch:<id>|shoot:auto|shoot:<card>] [--parts] [--lock <file>]');
    process.exit(1);
}
const [speciesId, preset] = target.split('/') as [string, string];
const seed = Number(value('seed') ?? 1);
const adHocName = value('variant-name');
const variantName = adHocName ?? value('variant') ?? 'control';
const outDir = path.resolve(outArg);
const texDir = value('textures') ?? path.resolve(repo, '..', 'tree-tool-models', 'models', speciesId);
const projectDir = value('project') ?? 'C:/gspro_courses/TreeLabU6';
const projectName = path.basename(projectDir);
const bridge = value('bridge') ?? path.resolve(repo, '..', 'golf-map', 'unity', 'mcp', 'call.ts');
const sets: Sets = JSON.parse(readFileSync(path.join(import.meta.dir, 'lab-sets.json'), 'utf8'));
const json = <T>(flag: string): T | undefined => {
    if (!args.includes(`--${flag}`)) return undefined;
    try { const o = JSON.parse(value(flag) ?? ''); if (typeof o === 'object' && o && !Array.isArray(o)) return o; } catch { /* below */ }
    throw Error(`--${flag} must be a JSON object, not ${value(flag)}`);
};
const cliParams = json<Record<string, number | boolean>>('params'), cliVariant = json<Variant>('variant-json');
if ((cliParams || cliVariant) && !adHocName) throw Error('--params and --variant-json need --variant-name <name>');
if (adHocName && sets.variants[adHocName]) throw Error(`--variant-name ${adHocName} is a variant in lab-sets.json: pick another name`);
const baseName = adHocName ? value('variant') : variantName;
const base = baseName ? sets.variants[baseName] : {};
if (!base) throw Error(`No variant ${baseName} in lab-sets.json (${Object.keys(sets.variants).join(', ')})`);
const variant: Variant = adHocName ? { ...base, ...cliVariant } : base;
if (adHocName && (base.params || cliVariant?.params || cliParams)) variant.params = { ...base.params, ...cliVariant?.params, ...cliParams };
for (const [k, v] of Object.entries(variant.params ?? {}))
    if (typeof v !== 'number' && typeof v !== 'boolean') throw Error(`${variantName}: params.${k} must be a number or a boolean`);
for (const s of setNames) if (!sets.shotSets[s]) throw Error(`No shot set ${s} in lab-sets.json (${Object.keys(sets.shotSets).join(', ')})`);
const lockPath = value('lock') ? path.resolve(value('lock')!) : undefined;
const lock: Lock | undefined = lockPath && existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : undefined;
if (lock) {
    if (lock.target !== target || lock.seed !== seed) throw Error(`${lockPath} locks ${lock.target} seed ${lock.seed}, not ${target} seed ${seed}`);
    if (value('only') && value('only') !== lock.only) throw Error(`${lockPath} locks ${lock.only ?? 'the whole tree'}: leave --only out, or name another lock file`);
}
const only = lock ? lock.only ?? undefined : value('only') ?? variant.only;
for (const s of setNames) if (sets.shotSets[s]!.joints && !only) throw Error(`Shot set ${s} shoots a part's forks: it needs --only (branch:auto, shoot:auto, ...)`);

const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const sh = (cmd: string[], cwd = repo) => {
    const r = Bun.spawnSync(cmd, { cwd, stdout: 'pipe', stderr: 'pipe' });
    if (r.exitCode !== 0) throw Error(`${cmd.join(' ')} failed:\n${r.stdout.toString()}${r.stderr.toString()}`);
    return r.stdout.toString().trim();
};

// ---- export ----
const name = speciesId.replace(/-/g, '_');
function exportTree(dir: string) {
    rmSync(dir, { recursive: true, force: true });
    const cmd = ['bun', 'scripts/engine.ts', `${speciesId}/${preset}`, '--textures', texDir, '--out', dir, '--seed', String(seed)];
    if (variant!.lod0) cmd.push('--lod0', JSON.stringify(variant!.lod0));
    for (const [k, v] of Object.entries(variant!.params ?? {})) cmd.push('--set', `${k}=${v}`);
    if (variant!.engine) cmd.push(...variant!.engine);
    if (only) cmd.push('--only', only);
    if (lock?.move && lock.anchor) cmd.push('--part-move', lock.move.join(','), '--part-anchor', lock.anchor.join(','));
    cmd.push('--measures');
    if (args.includes('--parts')) cmd.push('--parts');
    const text = sh(cmd);
    const lods: Record<string, { total: number; wood: number; leaves: number }> = {};
    for (const m of text.matchAll(/(LOD\d+|Shadow) (\d+) \(bark (\d+), leaves (\d+)\)/g))
        lods[m[1]!] = { total: Number(m[2]), wood: Number(m[3]), leaves: Number(m[4]) };
    return { lods, fbx: path.join(dir, 'unity', 'TreeTool', 'Trees', name, `${name}.fbx`), height: Number(/: ([\d.]+) m/.exec(text)?.[1]) };
}
mkdirSync(outDir, { recursive: true });
const treeVariant = variant.sameTreeAs ?? variantName;
const folder = `lab_${`${treeVariant}${only ? `_${only}` : ''}`.replace(/[^A-Za-z0-9]+/g, '_')}_s${seed}`;
const assetDir = `Assets/TreeTool/Trees/${folder}`;
const projTree = path.join(projectDir, assetDir);
if (variant.sameTreeAs && !existsSync(path.join(projTree, `${name}.prefab`))) throw Error(`${variantName}: no ${assetDir}/${name}.prefab: run variant ${variant.sameTreeAs} first`);
const first = variant.sameTreeAs
    ? { lods: {} as Record<string, { total: number; wood: number; leaves: number }>, fbx: path.join(projTree, `${name}.fbx`), height: NaN }
    : exportTree(path.join(outDir, 'export'));
const fbxSha = sha(first.fbx);
let reproducible: { fbxSha256: string[]; identical: boolean } | undefined;
if (args.includes('--twice') && !variant.sameTreeAs) {
    const second = exportTree(path.join(outDir, 'export-again'));
    const again = sha(second.fbx);
    reproducible = { fbxSha256: [fbxSha, again], identical: fbxSha === again };
    rmSync(path.join(outDir, 'export-again'), { recursive: true, force: true });
    console.log(`export twice: FBX ${reproducible.identical ? 'identical' : 'DIFFERENT'}`);
}

// ---- into the lab project ----
const shared: string[] = [];
if (!variant.sameTreeAs) {
    rmSync(projTree, { recursive: true, force: true });
    rmSync(projTree + '.meta', { force: true });
    cpSync(path.join(outDir, 'export', 'unity', 'TreeTool', 'Trees', name), projTree, { recursive: true });
    // what the part is goes with it (a text asset to Unity), for a later run that shoots this tree as it stands
    if (only) cpSync(path.join(outDir, 'export', 'part.json'), path.join(projTree, 'part.json'));
    cpSync(path.join(outDir, 'export', 'measures.json'), path.join(projTree, 'measures.json'));
    for (const rel of ['Shaders/TreeToolLeaves.shadergraph', 'Shaders/TreeToolBark.shadergraph', 'Editor/TreeToolBuilder.cs', 'Runtime/TreeToolWind.cs']) {
        const from = path.join(outDir, 'export', 'unity', 'TreeTool', rel), to = path.join(projectDir, 'Assets', 'TreeTool', rel);
        if (existsSync(to) && sha(from) === sha(to)) continue;
        cpSync(from, to);
        shared.push(rel);
    }
}
{
    // the lab's own editor script, from this repo
    const from = path.join(import.meta.dir, 'unity-lab', 'Editor', 'TreeLab.cs'), to = path.join(projectDir, 'Assets', 'TreeToolLab', 'Editor', 'TreeLab.cs');
    if (!existsSync(to) || sha(from) !== sha(to)) { cpSync(from, to); shared.push('TreeToolLab/Editor/TreeLab.cs'); }
}
if (shared.length) console.log(`updated in the project (shared by every lab tree): ${shared.join(', ')}`);
const part: Part | undefined = only ? JSON.parse(readFileSync(path.join(projTree, 'part.json'), 'utf8')) : undefined;
if (part) console.log(`${only}: ${part.id}`);
const measuresPath = path.join(projTree, 'measures.json');
const measures: Measures | undefined = existsSync(measuresPath) ? JSON.parse(readFileSync(measuresPath, 'utf8')) : undefined;
if (lock && part?.lock) {
    const { offM, nearest } = part.lock;
    console.log(offM <= 0.05 ? `locked ${part.id}: ${offM.toFixed(3)} m from where it was locked`
        : `LOCK: ${part.id} is ${offM.toFixed(2)} m from where it was locked; nearest to that place now: ${nearest.id} (${nearest.offM.toFixed(3)} m). The generator may have numbered the parts anew: the cameras still look at the old place`);
}

// ---- Unity ----
function call(command: string, cmdArgs: object, timeout = 600): any {
    const text = sh(['bun', bridge, command, JSON.stringify(cmdArgs), String(timeout), projectName]);
    return JSON.parse(text);
}
let seq: number = call('console', { limit: 1 }).lastSeq ?? 0;
function menu(item: string) {
    const r = call('menu', { path: item });
    if (r?.error) throw Error(`${item}: ${JSON.stringify(r)}`);
    const c = call('console', { since: seq, types: ['error', 'exception'] });
    seq = c.lastSeq ?? seq;
    const errors = (c.entries ?? []).filter((e: any) => /TreeLab|TreeTool|Exception/.test(e.message ?? ''));
    if (errors.length) throw Error(`${item}:\n${errors.map((e: any) => e.message).join('\n')}`);
}
if (shared.some(f => f.endsWith('.cs'))) {
    call('refresh', {});
    // the recompile reloads the bridge: wait until it answers again
    for (let i = 0; ; i++) {
        Bun.sleepSync(3000);
        try { seq = call('console', { limit: 1 }).lastSeq ?? seq; break; } catch (e) { if (i >= 40) throw e; }
    }
}
const labJson = path.join(projectDir, 'Assets', 'TreeToolLab', 'lab.json');
const prefab = `${assetDir}/${name}.prefab`;
const writeLab = (set: ShotSet, shots: Shot[]) => writeFileSync(labJson, JSON.stringify({
    ...(scene && !set.empty ? { overlay: scene.overlay, showScale: !!set.scale } : {}),
    prefab, build: `${assetDir}/${name}.tree.json`, empty: set.empty ?? false, woodOnly: set.woodOnly ?? false, lod: set.lod ?? -1, outDir: outDir.replace(/\\/g, '/'),
    sunScale: set.sunScale ?? 1, skyScale: set.skyScale ?? 1, sunShadows: set.sunShadows ?? true, near: set.near ?? 0.1, hideGround: set.ground === false, still: set.still ?? false, shots,
    ...(variant.leafProps || set.leafProps ? { leafProps: Object.entries({ ...variant.leafProps, ...set.leafProps }).map(([n, v]) => Array.isArray(v) ? { name: n, vector: v } : { name: n, value: v }) } : {}),
    ...(variant.motionVectors ? { motionVectors: variant.motionVectors } : {}),
    ...(variant.frameOff ? { frameOff: variant.frameOff } : {}),
}, null, 1));
type V = [number, number, number];
const vsub = (a: number[], b: number[]): V => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const vadd = (a: number[], b: number[], k = 1): V => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
const vdot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const vcross = (a: number[], b: number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const vlen = (a: number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);
const vunit = (a: number[]): V => { const n = vlen(a); return [a[0]! / n, a[1]! / n, a[2]! / n]; };
const mm = (p: number[]) => p.map(x => Number(x.toFixed(3)));

// ---- what stands beside the tree for scale, and the numbers ----
type Bar = { from: number[]; to: number[]; width: number; color: string };
type Label = { at: number[]; text: string; size: number; anchor: string };
type Overlay = { forward: number[]; bars: Bar[]; labels: Label[]; props: { kind: string; at: number[]; size: number }[];
    panel: { at: number[]; size: number; title: string; keys: string[]; values: string[]; valueOffset: number } };
/** The front camera's azimuth: the side the staff and the numbers are read from. */
const SCALE_AZ = -18.5;
/** A letter's mean width, in text sizes. */
const CHAR = 0.5;
const count = (n: number) => Math.round(n).toLocaleString('en').replace(/,/g, ' ');
const mmText = (m: number | null | undefined) => m === null || m === undefined ? '-' : `${(m * 1000).toFixed(m < 0.0095 ? 1 : 0)} mm`;
const levelNames = (o: Record<string, unknown>) => Object.keys(o).filter(n => n.startsWith('LOD'));
/** The staff, the person, the lines and the panel for what stands in the lab, read from azimuth `azDeg`, and the
 *  room they take: s along the picture's width, y up, and how far towards the camera the tree or part reaches. */
function sceneScale(azDeg: number): { overlay: Overlay; s: [number, number]; y: [number, number]; depth: number; middle: number; at: (s: number, y: number, d?: number) => number[] } | undefined {
    if (!measures) return undefined;
    const az = azDeg * Math.PI / 180, dir: V = [Math.cos(az), 0, Math.sin(az)], forward: V = [-dir[0], 0, -dir[2]];
    const right = vcross([0, 1, 0], forward);
    const at = (s: number, y: number, d = 0) => [right[0] * s + dir[0] * d, y, right[2] * s + dir[2] * d].map(x => Number(x.toFixed(4)));
    const sOf = (p: number[]) => p[0]! * right[0] + p[2]! * right[2], dOf = (p: number[]) => p[0]! * dir[0] + p[2]! * dir[2];
    const span = (v: number[]): [number, number] => [Math.min(...v), Math.max(...v)];
    // what is measured: the part's own vertices, or the tree's crown outline (its stem where it has no leaves)
    const stem = measures.trunk[0], stemS = stem ? sOf([stem.centreUnity[0]!, 0, stem.centreUnity[1]!]) : 0;
    const flat = part ? part.unity.own.points : (measures.crown?.hullUnity ?? [[-1, -1], [1, 1]]).map(p => [p[0]!, 0, p[1]!]);
    const [sMin, sMax] = span(flat.map(sOf)), [dMin, dMax] = span(flat.map(dOf));
    const [yLo, yHi] = part ? span(flat.map(p => p[1]!)) : [0, measures.heightM];
    const middle = part ? (dMin + dMax) / 2 : 0;
    const size = Math.max(sMax - sMin, yHi - yLo), T = size / 34, line = size / 450, staff = size / 120, gap = Math.max(size * 0.04, 2 * T);
    const bars: Bar[] = [], labels: Label[] = [], props: Overlay['props'] = [];
    const bar = (a: number[], b: number[], color = 'dark', width = line) => bars.push({ from: a, to: b, width: Number(width.toFixed(4)), color });
    const text = (p: number[], t: string, anchor = 'left', k = 1) => labels.push({ at: p, text: t, size: Number((k * T).toFixed(4)), anchor });

    // the staff: bands of a metre for a tree, of 10 cm or 1 cm for a small part
    const unit = !part || size >= 3 ? 1 : size >= 0.3 ? 0.1 : 0.01, unitText = unit === 1 ? '1 m' : unit === 0.1 ? '10 cm' : '1 cm';
    const bands = Math.min(60, Math.max(1, Math.ceil((yHi - yLo) / unit - 1e-6))), s0 = sMax + gap;
    // red and dark: white is lost against the lab's sky
    for (let i = 0; i < bands; i++) bar(at(s0, yLo + i * unit, middle), at(s0, yLo + (i + 1) * unit, middle), i % 2 ? 'dark' : 'red', staff);
    text(at(s0, yLo - 1.2 * T, middle), `${unitText} bands`, 'center', 0.7);
    // a person beside a tree or a bough, a golf ball beside a shoot
    let columnS = s0 + staff + T;
    if (size >= 1.2) {
        props.push({ kind: 'figure', at: at(s0 + staff + 0.55, yLo, middle), size: 1.8 });
        text(at(s0 + staff + 0.55, yLo + 1.8 + 0.6 * T, middle), '1.80 m', 'center', 0.7);
        columnS = s0 + staff + 1.1 + T;
    } else {
        const ball = 0.04267;
        props.push({ kind: 'ball', at: at(s0 + staff + ball, yLo + ball / 2, middle), size: ball });
        text(at(s0 + staff + ball, yLo + ball + 0.6 * T, middle), 'golf ball', 'center', 0.7);
        columnS = s0 + staff + 2 * ball + T;
    }
    // the tree's levels, each a line to the staff and a label beside it
    const levels: { y: number; text: string; from: number }[] = [];
    if (!part) {
        levels.push({ y: measures.heightM, text: `Height ${measures.heightM.toFixed(1)} m`, from: sMin });
        if (measures.firstBranchM !== null) levels.push({ y: measures.firstBranchM, text: `First branch ${measures.firstBranchM.toFixed(1)} m`, from: stemS });
        if (measures.crown) levels.push({ y: measures.crown.baseM, text: `Lowest leaves ${measures.crown.baseM.toFixed(1)} m`, from: stemS });
        if (stem) {
            levels.push({ y: stem.atM, text: `Stem ${(stem.diameterM * 100).toFixed(0)} cm at ${stem.atM} m`, from: stemS + stem.diameterM / 2 });
            // a tape round the stem, in front of it
            bar(at(stemS - stem.diameterM / 2, stem.atM, stem.diameterM / 2 + 2 * line), at(stemS + stem.diameterM / 2, stem.atM, stem.diameterM / 2 + 2 * line), 'yellow', 2 * line);
        }
    }
    // the staff's numbers, but for one a level's line would strike through
    const every = bands <= 8 ? 1 : bands <= 16 ? 2 : 5;
    for (let i = every; i <= bands; i += every) {
        const y = yLo + i * unit;
        if (!levels.some(l => Math.abs(l.y - y) < 0.7 * T)) text(at(s0 - staff, y, middle), unit === 1 ? `${i} m` : `${Math.round(i * unit * 100)} cm`, 'right', 0.8);
    }
    // the ground, which a level camera sees edge on
    if (!part) bar(at(sMin - gap, 0, middle), at(columnS, 0, middle));
    levels.sort((a, b) => a.y - b.y);
    let last = -Infinity;
    for (const l of levels) {
        bar(at(l.from, l.y, middle), at(s0, l.y, middle));
        last = Math.max(l.y, last + 1.3 * T);
        text(at(columnS, last, middle), l.text);
    }
    // how wide it is, seen from here
    const barY = yHi + 1.6 * T;
    bar(at(sMin, barY, middle), at(sMax, barY, middle));
    for (const s of [sMin, sMax]) bar(at(s, barY - 0.6 * T, middle), at(s, barY + 0.6 * T, middle));
    const wide = sMax - sMin;
    text(at((sMin + sMax) / 2, barY + 0.9 * T, middle), `${part ? '' : 'Crown '}${wide >= 1 ? `${wide.toFixed(1)} m` : `${(wide * 100).toFixed(1)} cm`}${part ? ' wide' : ''}`, 'center');

    // the numbers
    const rows: [string, string][] = [];
    const feet = (c: Counted) => levelNames(c).map(n => `${n} ${count(c[n]!.open)} of ${count(c[n]!.joints)}${c[n]!.open ? `, worst ${mmText(c[n]!.worstM)}` : ''}`);
    if (part) {
        const foot = part.unity.joints.find(j => j.name === 'foot' || j.name === 'mount'), leaf = part.unity.joints.find(j => j.name === 'leaf');
        const perLevel = (g?: Record<string, number | null>) => g ? levelNames(g).map(n => `${n} ${mmText(g[n])}`).join(',  ') : '-';
        if (part.kind === 'branch') {
            rows.push(['Length', `${part.lengthM.toFixed(2)} m`], ['Foot', `${(200 * part.footRadiusM).toFixed(1)} cm thick, on ${(200 * part.parentRadiusM).toFixed(1)} cm wood`],
                ['Carries', `${count(part.branches - 1)} branches, ${count(part.leafTwigs)} leaf twigs, ${count(part.cards)} cards`]);
            for (const n of levelNames(part.triangles)) rows.push([`${n} triangles`, `${count(part.triangles[n]!.wood + part.triangles[n]!.leaves)}  (wood ${count(part.triangles[n]!.wood)}, leaves ${count(part.triangles[n]!.leaves)})`]);
            rows.push(['Foot gap in the mesh', perLevel(foot?.meshGapM)]);
            feet(part.joints).forEach((t, i) => rows.push([i ? '' : 'Open feet in it', t]));
        } else {
            rows.push(['Card length', `${(100 * part.lengthM).toFixed(1)} cm`], ['Twig', `${(2000 * part.footRadiusM).toFixed(1)} mm thick, on ${(2000 * part.parentRadiusM).toFixed(1)} mm wood`]);
            if (foot) rows.push(['Twig foot gap in the mesh', perLevel(foot.meshGapM)]);
        }
        rows.push(['Card off its twig', part.kind === 'shoot' ? perLevel(leaf?.meshGapM) : `${mmText(part.cardGaps.LOD0?.medianGapM)} (the middle one)`]);
    } else {
        rows.push(['Height', `${measures.heightM.toFixed(1)} m`]);
        if (measures.crown) rows.push(['Crown width', `${measures.crown.meanM.toFixed(1)} m  (widest ${measures.crown.widestM.toFixed(1)}, across it ${measures.crown.acrossM.toFixed(1)})`], ['Lowest leaves', `${measures.crown.baseM.toFixed(1)} m`]);
        if (measures.firstBranchM !== null) rows.push(['First branch', `${measures.firstBranchM.toFixed(1)} m  (${measures.firstBranch})`]);
        for (const t of measures.trunk) rows.push([`Stem at ${t.atM} m`, `${(t.diameterM * 100).toFixed(0)} cm`]);
        const b = measures.branches;
        rows.push(['Branches', `${count(b.limbs!)} boughs, ${count(b.sides!)} side branches, ${count(b.twigs!)} twigs`], ['Leaf twigs, cards', `${count(b.leafTwigs!)}, ${count(measures.cards)}`]);
        for (const n of levelNames(measures.triangles)) rows.push([`${n} triangles`, `${count(measures.triangles[n]!.wood + measures.triangles[n]!.leaves)}  (wood ${count(measures.triangles[n]!.wood)}, leaves ${count(measures.triangles[n]!.leaves)})`]);
        feet(measures.joints).forEach((t, i) => rows.push([i ? '' : 'Open feet', t]));
        rows.push(['Card off its twig', `${mmText(measures.cardGaps.LOD0?.medianGapM)} (the middle one)`]);
    }
    const title = part ? `${part.id} on ${part.kind === 'shoot' ? part.on : part.parent}  -  ${speciesId}/${preset} seed ${seed}, ${variantName}` : `${speciesId}/${preset} seed ${seed}, ${variantName}`;
    const valueOffset = (Math.max(...rows.map(r => r[0].length)) * CHAR + 1.5) * T;
    const panelWide = Math.max(valueOffset + Math.max(...rows.map(r => r[1].length)) * CHAR * T, title.length * CHAR * 1.15 * T);
    const panelS = sMin - gap - panelWide, panelTall = (1.8 + 1.2 * rows.length) * T;
    const columnWide = Math.max(4, ...levels.map(l => l.text.length)) * CHAR * T;
    return {
        overlay: { forward, bars, labels, props, panel: { at: at(panelS, yHi, middle), size: Number(T.toFixed(4)), title, keys: rows.map(r => r[0]), values: rows.map(r => r[1]), valueOffset: Number(valueOffset.toFixed(4)) } },
        s: [panelS - T, columnS + columnWide + T], y: [Math.min(yLo - 2.2 * T, yHi - panelTall - T), barY + 2.2 * T], depth: dMax, middle, at,
    };
}
const scene = sceneScale(setNames.map(s => sets.shotSets[s]!.scale?.az).find(a => a !== undefined) ?? SCALE_AZ);
/** One picture without perspective, square on to the staff and the numbers, with all of them and the tree in it. */
function scaleShot(o: NonNullable<ShotSet['scale']>): Shot {
    if (!scene) throw Error('A scale shot needs the tree\'s measures.json: run the variant it is the same tree as first');
    const width = o.width ?? 2200, height = o.height ?? 1300, fill = o.fill ?? 0.97;
    const s = (scene.s[0] + scene.s[1]) / 2, y = (scene.y[0] + scene.y[1]) / 2;
    const half = Math.max((scene.y[1] - scene.y[0]) / 2, (scene.s[1] - scene.s[0]) / 2 * height / width) / fill;
    return { name: 'front', from: scene.at(s, y, scene.depth + 60), at: scene.at(s, y, scene.middle), width, height, fov: 30, ortho: Number(half.toFixed(4)) };
}

writeLab({ shots: [] }, []);
if (!variant.sameTreeAs) menu('Tools/Tree Tool/Lab/Build tree');

// ---- cameras placed by what stands in the lab ----
/** Half the angle the narrower side of the picture sees. */
const halfAngle = (fov: number, width: number, height: number) => Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(1, width / height));
/** The placed tree's bounds at one level (Unity axes): the lab's Probe, the wood alone with woodOnly. */
function placedBounds(set: ShotSet): { min: V; max: V } {
    writeLab(set, []);
    menu('Tools/Tree Tool/Lab/Apply');
    menu('Tools/Tree Tool/Lab/Probe');
    const level = new RegExp(`_LOD${Math.max(0, set.lod ?? 0)}$`);
    const all: { mesh: string; sub: number; min: number[]; max: number[] }[] = JSON.parse(readFileSync(path.join(outDir, 'probe.json'), 'utf8'));
    const boxOf = (woodOnly: boolean) => {
        const rows = all.filter(r => level.test(r.mesh) && (!woodOnly || r.sub === 0));
        if (!rows.length) throw Error(`probe.json has no mesh ${level}: is a tree placed?`);
        return { min: [0, 1, 2].map(i => Math.min(...rows.map(r => r.min[i]!))) as V, max: [0, 1, 2].map(i => Math.max(...rows.map(r => r.max[i]!))) as V };
    };
    if (part && Math.max(0, set.lod ?? 0) === 0) {
        // the forks' places in part.json are in Unity's axes as engine.ts takes them to be: the bounds must agree
        const b = boxOf(false), off = Math.max(...[0, 1, 2].flatMap(i => [Math.abs(b.min[i]! - part.unity.min[i]!), Math.abs(b.max[i]! - part.unity.max[i]!)]));
        if (off > 0.02) throw Error(`The part stands ${off.toFixed(3)} m from where part.json says (Unity ${JSON.stringify(b)}, part.json ${JSON.stringify({ min: part.unity.min, max: part.unity.max })}): engine.ts toUnity is out of step with the FBX import`);
    }
    // a part is framed by itself, without the piece of wood it sits on
    return part ? { min: part.unity.own.min as V, max: part.unity.own.max as V } : boxOf(set.woodOnly ?? false);
}
function orbitShots(set: ShotSet, o: Orbit): Shot[] {
    const b = placedBounds(set), at = vadd(b.min, vsub(b.max, b.min), 0.5);
    // a part is fitted by its own vertices (a branch lies across its box), a tree by the corners of its bounds
    const corners = (part ? part.unity.own.points : [0, 1, 2, 3, 4, 5, 6, 7].map(c => [0, 1, 2].map(i => (c >> i & 1 ? b.max : b.min)[i]!))).map(p => vsub(p, at));
    const fov = o.fov ?? 30, width = o.width ?? 1400, height = o.height ?? 1400, fill = o.fill ?? 0.8;
    const tanV = Math.tan(fov * Math.PI / 360), tanH = tanV * width / height;
    return o.views.map(v => {
        const az = (v.az ?? 0) * Math.PI / 180, el = (v.el ?? 0) * Math.PI / 180;
        let dir: V = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
        if (v.along) {
            const axis = part?.unity.frame?.[v.along.replace('-', '')];
            if (!axis) throw Error(`orbit view ${v.name}: along ${v.along} needs a leaf shoot (--only shoot:...) and one of n, w, a (-n for the other side)`);
            dir = vunit(v.along.startsWith('-') ? axis.map(x => -x) : axis);
        }
        // as near as keeps every one of those points inside `fill` of the picture, from this side
        const right = vunit(vcross(Math.abs(dir[1]) < 0.999 ? [0, 1, 0] : [1, 0, 0], dir)), up = vcross(dir, right);
        const dist = Math.max(...corners.map(c => vdot(c, dir) + Math.max(Math.abs(vdot(c, right)) / tanH, Math.abs(vdot(c, up)) / tanV) / fill));
        const from = vadd(at, dir, dist);
        if (set.ground !== false && from[1] < 0.2) throw Error(`orbit view ${v.name} puts the camera ${from[1].toFixed(2)} m over the ground: set ground false on the shot set, or raise el`);
        return { name: v.name, from: mm(from), at: mm(at), width, height, fov };
    });
}
function jointShots(j: Joints): Shot[] {
    const fov = j.fov ?? 20, width = j.width ?? 1000, height = j.height ?? 1000, half = halfAngle(fov, width, height);
    return part!.unity.joints.slice(0, j.count ?? Infinity).flatMap(joint => {
        const wide = Math.max(0.12, Math.min(1.5, 14 * Math.max(joint.parentRadiusM, joint.radiusM))), dist = wide / 2 / Math.tan(half);
        let across = vcross(joint.along, joint.out);
        if (vlen(across) < 0.05) across = vcross(joint.along, Math.abs(joint.along[1]!) < 0.9 ? [0, 1, 0] : [1, 0, 0]);   // straight on: any side
        let n = vunit(across);
        if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
        const outward = vadd(joint.out, joint.along, -vdot(joint.out, joint.along));
        const dirs: Record<string, V> = { a: n, b: [-n[0], -n[1], -n[2]], c: vunit(vadd(joint.along, vlen(outward) > 1e-6 ? vunit(outward) : n)) };
        if (joint.face) {   // a leaf card on its wood: its upper side, its under side, and along its plane from the side
            const f = vunit(joint.face);
            Object.assign(dirs, { a: f, b: [-f[0], -f[1], -f[2]], c: vunit(vcross(f, joint.out)) });
        }
        return (j.views ?? ['a', 'b', 'c']).map(view => {
            if (!dirs[view]) throw Error(`joints.views: ${view} is not one of a, b, c`);
            return { name: `${joint.name}-${view}`, from: mm(vadd(joint.at, dirs[view]!, dist)), at: mm(joint.at), width, height, fov };
        });
    });
}

const shotLog: object[] = [];
if (probe) {
    writeLab({ lod: 0 }  as ShotSet, []);
    menu('Tools/Tree Tool/Lab/Apply');
    menu('Tools/Tree Tool/Lab/Probe');
}
const lockShots: Record<string, Shot[]> = { ...lock?.shots }, lockAdded: string[] = [];
for (const setName of setNames) {
    const set = sets.shotSets[setName]!;
    // cameras placed by what stands there: from the lock when it has them, else placed now (and kept in the lock)
    let fitted: Shot[] = [];
    if (set.orbit || set.joints) {
        if (lock?.shots[setName]) fitted = lock.shots[setName]!;
        else {
            fitted = [...(set.orbit ? orbitShots(set, set.orbit) : []), ...(set.joints ? jointShots(set.joints) : [])];
            if (lockPath) { lockShots[setName] = fitted; lockAdded.push(setName); }
        }
    }
    const shots = [...(set.shots ?? []), ...fitted, ...(set.scale ? [scaleShot(set.scale)] : [])]
        .map(s => ({ width: 1050, height: 1330, fov: 40, ...s, name: `${setName}-${s.name}` }));
    writeLab(set, shots);
    menu('Tools/Tree Tool/Lab/Apply');
    menu('Tools/Tree Tool/Lab/Shoot');
    const log = JSON.parse(readFileSync(path.join(outDir, 'shots.json'), 'utf8'));
    renameSync(path.join(outDir, 'shots.json'), path.join(outDir, `shots-${setName}.json`));
    for (const s of shots) {
        const drawn = log.shots.find((x: any) => x.name === s.name);
        shotLog.push({ set: setName, ...s, file: `${s.name}.png`, woodOnly: set.woodOnly ?? false, forcedLod: set.lod ?? -1,
            drawnLod: (set.lod ?? -1) >= 0 ? set.lod : drawn?.lod, screenHeight: drawn?.screenHeight,
            sunScale: set.sunScale ?? 1, skyScale: set.skyScale ?? 1, sunShadows: set.sunShadows ?? true, ...(set.leafProps ? { leafProps: set.leafProps } : {}), ...(set.ground === false ? { ground: false } : {}), ...(set.still ? { still: true } : {}) });
    }
}

// ---- the record ----
const git = (...a: string[]) => { try { return sh(['git', ...a]); } catch { return null; } };
const runPath = path.join(outDir, 'run.json');
const before = existsSync(runPath) ? JSON.parse(readFileSync(runPath, 'utf8')) : {};
const keep = (before.variant === variantName && before.seed === seed && (before.only ?? null) === (only ?? null)) ? (before.shots ?? []).filter((s: any) => !setNames.includes(s.set)) : [];
const run = {
    commit: git('rev-parse', 'HEAD'), tag: git('describe', '--tags', '--exact-match', 'HEAD'),
    generatorChanged: (git('status', '--porcelain', '--', 'packages/trees') ?? '') !== '',
    sha256: { 'packages/trees/generator.ts': sha(path.join(repo, 'packages/trees/generator.ts')), 'packages/trees/species.json': sha(path.join(repo, 'packages/trees/species.json')), fbx: fbxSha },
    ...(reproducible ? { reproducible } : before.reproducible ? { reproducible: before.reproducible } : {}),
    species: speciesId, preset, seed, variant: variantName, ...(adHocName ? { adHoc: true, baseVariant: baseName ?? null } : {}), overrides: variant, params: variant.params ?? {}, heightM: first.height,
    only: only ?? null, ...(part ? { part } : {}), ...(measures ? { measures } : {}),
    ...(lockPath ? { lock: { file: lockPath, used: !!lock, ...(lock && part?.lock ? part.lock : {}), ...(lockAdded.length ? { added: lockAdded } : {}) } } : {}),
    triangles: first.lods, project: projectDir, prefab, lodBias: undefined as number | undefined,
    shots: [...keep, ...shotLog],
};
for (const s of setNames) {
    const f = path.join(outDir, `shots-${s}.json`);
    if (existsSync(f)) { const l = JSON.parse(readFileSync(f, 'utf8')); run.lodBias = l.lodBias; (run as any).lodTransitions = l.lodTransitions; }
}
writeFileSync(runPath, JSON.stringify(run, null, 1) + '\n');
if (lockPath && (!lock || lockAdded.length)) {
    mkdirSync(path.dirname(lockPath), { recursive: true });
    const made: Lock = lock ? { ...lock, shots: lockShots } : {
        comment: 'scripts/lab.ts --lock: the part and the cameras of one comparison, the same from run to run. Delete the file to lock anew.',
        target, seed, only: part ? part.spec : null, ...(part ? { anchor: part.anchor, move: part.move } : {}),
        made: new Date().toISOString().slice(0, 10), commit: run.commit, shots: lockShots,
    };
    writeFileSync(lockPath, JSON.stringify(made, null, 1) + '\n');
    console.log(`${lockPath}: ${lock ? `added ${lockAdded.join(', ')}` : `locked ${made.only ?? 'the whole tree'}${lockAdded.length ? ` with the cameras of ${lockAdded.join(', ')}` : ''}`}`);
}
console.log(`${runPath}: ${shotLog.length} shots, LOD0 ${first.lods.LOD0?.total} triangles`);
