// Off-main-thread tree generation, Size-first fitting, tree measurements, seed gallery, and export
// (.unitypackage, .glb, .fbx, recipe.json). Runs the Rust WASM simulator + mesher off the UI thread.
import { DEFAULT_LODS, generateTreeParts, type TreeBuild, type TreeMesh, type TreeParams } from '@tree-tool/trees/generator';
import { TREE_CONTROL_GROUPS } from '@tree-tool/trees/controls';
import { treeMeasures, treeParts, type TreeMeasures } from '@tree-tool/trees/parts';
import { presetLods, presetParams, species } from '@tree-tool/trees/species';
import { applyControls } from '@tree-tool/trees/export-settings';
import { treeFbx } from '@tree-tool/trees/export/fbx';
import { treeGlb } from '@tree-tool/trees/export/gltf';
import { channelsFor, nmChannels, type ShaderProfile } from '@tree-tool/trees/export/profiles';
import { treePackage, type TreePackageInput } from '@tree-tool/trees/export/unity-package';
import { treeId } from './tree-id';

export type SizeKey = 'heightM' | 'crownWidthM' | 'branchesFromM';
export type SizeRequest = Partial<Record<SizeKey, number>>;

export interface BuiltMeasures {
    heightM: number;
    crownWidthM: number;
    branchesFromM: number;
    lowestLeavesM: number;
    stemDiameterM: number;
    measures: TreeMeasures;
}

export interface FitRow {
    key: SizeKey;
    label: string;
    unit: string;
    asked: number;
    given: boolean;
    built: number;
    param: string;
    value: number;
    pinned: boolean;
    atLimit: boolean;
    fixed: boolean;
}

export interface FitResult {
    changes: Record<string, number>;
    rows: FitRow[];
    derived: { path: string; value: number }[];
    normal: BuiltMeasures;
    rounds: number;
    ms: number;
}

export interface TreeSpec {
    species: string;
    preset: string;
    seed: number;
    changes: Record<string, number>;
    size?: SizeRequest;
}

export type WorkerRequest =
    | ({ kind: 'preview'; seq: number; wantedLod?: number } & TreeSpec)
    | ({ kind: 'gallery'; runId: number; fromSeed: number; count: number } & Omit<TreeSpec, 'seed'>)
    | ({ kind: 'gallery-one'; runId: number; index: number } & TreeSpec)
    | { kind: 'gallery-cancel'; runId: number }
    | ({
        kind: 'package';
        prefab: boolean;
        profile: ShaderProfile;
        textures: TreePackageInput['textures'];
        credits?: string;
    } & TreeSpec)
    | ({ kind: 'glb' } & TreeSpec)
    | ({ kind: 'fbx'; profile?: ShaderProfile } & TreeSpec);

export type WorkerReply =
    | { kind: 'preview'; seq: number; ok: true; partial?: boolean; lodCount: number; build: TreeBuild; built: BuiltMeasures; fit: FitResult | null; effectiveChanges: Record<string, number>; ms: { total: number; fit: number; generate: number; measure: number } }
    | { kind: 'preview-lods'; seq: number; build: TreeBuild; ms: { total: number; fit: number; generate: number; measure: number } }
    | { kind: 'preview'; seq: number; ok: false; error: string }
    | { kind: 'gallery-item'; runId: number; seed: number; index: number; mesh: TreeMesh; heightM: number; crownWidthM: number; lod0Tris: number; ms: number }
    | { kind: 'gallery-done'; runId: number }
    | { kind: 'export'; format: 'package' | 'glb' | 'fbx'; ok: true; filename: string; bytes: Uint8Array; paths: string[]; ms: Record<string, number> }
    | { kind: 'export'; format: 'package' | 'glb' | 'fbx'; ok: false; error: string };

// ---- Size-first fitting (mirrors scripts/lab-app/size.ts) -------------------------------------------------------
const FIT_PARAMS = ['heightM', 'crownRadiusM', 'crownBase', 'trunkRadiusM'] as const;
type FitParam = typeof FIT_PARAMS[number];
const QUESTIONS: { key: SizeKey; label: string; unit: string; param: FitParam }[] = [
    { key: 'heightM', label: 'Height', unit: 'm', param: 'heightM' },
    { key: 'crownWidthM', label: 'Crown width', unit: 'm', param: 'crownRadiusM' },
    { key: 'branchesFromM', label: 'Branches from', unit: 'm', param: 'crownBase' },
];
const controlLimits = new Map(TREE_CONTROL_GROUPS.flatMap(g => g.controls).map(c => [c.path, c] as const));
const clampParam = (path: string, v: number): number => { const c = controlLimits.get(path); return c ? Math.min(c.max, Math.max(c.min, v)) : v; };
const atLimitParam = (path: string, v: number): boolean => { const c = controlLimits.get(path); return !!c && (v <= c.min + 1e-9 || v >= c.max - 1e-9); };
const roundNum = (v: number, digits: number): number => Number(v.toFixed(digits));

function builtFromMeasures(m: TreeMeasures): BuiltMeasures {
    return {
        heightM: m.heightM,
        crownWidthM: m.crown?.meanM ?? 0,
        branchesFromM: m.firstBranchM ?? 0,
        lowestLeavesM: m.crown?.baseM ?? 0,
        stemDiameterM: m.trunk[0]?.diameterM ?? 0,
        measures: m,
    };
}

const lod0MeasureCache = new Map<string, BuiltMeasures>();
function measureLod0(spId: string, preset: string, seed: number, changes: Record<string, number>): BuiltMeasures {
    const key = JSON.stringify([spId, preset, seed, Object.entries(changes).sort(([a], [b]) => a.localeCompare(b))]);
    const had = lod0MeasureCache.get(key);
    if (had) return had;
    const sp = species(spId);
    const params = presetParams(spId, preset);
    applyControls(params, changes);
    const lod0 = (presetLods(sp, preset) ?? DEFAULT_LODS)[0]!;
    const made = generateTreeParts(params, { ...sp.materials, cti: false }, seed, [lod0]);
    const m = treeMeasures(made.tree.lods[0]!, made.spans[0]!, treeParts(made.skeleton), made.scale);
    const built = builtFromMeasures(m);
    if (lod0MeasureCache.size > 120) lod0MeasureCache.delete(lod0MeasureCache.keys().next().value!);
    lod0MeasureCache.set(key, built);
    return built;
}

/** The count of low whorls to cut (skipWhorls) whose tree has its first branch nearest `asked`: found by halving, since
 *  the first branch only rises with the count. A count that leaves no branch is never chosen. `atLimit`: no count
 *  reaches the asked height. (scripts/lab-app/size.ts whorlsFor) */
function whorlsFor(asked: number, at: (count: number) => BuiltMeasures): { count: number; built: BuiltMeasures; atLimit: boolean; trees: number } {
    const c = controlLimits.get('skipWhorls')!, seen = new Map<number, BuiltMeasures>();
    const tree = (n: number): BuiltMeasures => { let b = seen.get(n); if (!b) seen.set(n, b = at(n)); return b; };
    const first = (n: number): number => { const z = tree(n).branchesFromM; return n > c.min && !(z > 0) ? Infinity : z; };
    if (first(c.min) >= asked) return { count: c.min, built: tree(c.min), atLimit: first(c.min) - asked > 0.01, trees: seen.size };
    let lo = c.min, hi = c.max + 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (first(mid) >= asked) hi = mid; else lo = mid; }
    const above = hi <= c.max && Number.isFinite(first(hi));
    const count = above && first(hi) - asked < asked - first(lo) ? hi : lo;
    return { count, built: tree(count), atLimit: !above, trees: seen.size };
}

function fitSizeFor(spId: string, preset: string, seed: number, baseChanges: Record<string, number>, size?: SizeRequest): FitResult | null {
    const given = (k: SizeKey) => typeof size?.[k] === 'number' && Number.isFinite(size[k]!) && size[k]! >= 0;
    if (!QUESTIONS.some(q => given(q.key))) return null;
    if (given('heightM') && size!.heightM! <= 0) return null;
    const t0 = performance.now();
    const pinned = new Set<FitParam>(FIT_PARAMS.filter(p => p in baseChanges));
    const normal = measureLod0(spId, preset, seed, baseChanges);
    if (!(normal.heightM > 0)) return null;
    const p0: TreeParams = presetParams(spId, preset);
    applyControls(p0, baseChanges);

    const H = given('heightM') ? size!.heightM! : normal.heightM;
    const k = H / normal.heightM;
    const asked: Record<SizeKey, number> = {
        heightM: H,
        crownWidthM: given('crownWidthM') ? size!.crownWidthM! : normal.crownWidthM * k,
        branchesFromM: given('branchesFromM') ? size!.branchesFromM! : normal.branchesFromM * k,
    };
    const widthRatio = normal.crownWidthM > 0 ? asked.crownWidthM / normal.crownWidthM : 1;
    const p: Record<FitParam, number> = {
        heightM: p0.heightM * k,
        crownRadiusM: normal.crownWidthM > 0 ? p0.crownRadiusM * widthRatio : asked.crownWidthM / 2,
        crownBase: p0.crownBase + (asked.branchesFromM / H - normal.branchesFromM / normal.heightM),
        trunkRadiusM: p0.trunkRadiusM * Math.sqrt(Math.max(0.01, k * widthRatio)),
    };
    const settle = () => {
        for (const name of FIT_PARAMS) {
            p[name] = pinned.has(name)
                ? p0[name]
                : roundNum(clampParam(name, p[name]), name === 'crownBase' || name === 'trunkRadiusM' ? 3 : 2);
        }
    };
    const changesNow = (): Record<string, number> => {
        const out = { ...baseChanges };
        for (const name of FIT_PARAMS) if (!pinned.has(name)) out[name] = p[name];
        return out;
    };
    const paramOf: Record<SizeKey, FitParam> = { heightM: 'heightM', crownWidthM: 'crownRadiusM', branchesFromM: 'crownBase' };
    const keys: SizeKey[] = ['heightM', 'crownWidthM', 'branchesFromM'];
    const fixed = new Set<SizeKey>();
    // a simulated tree takes its stem height, crown width and crown base from the simulation: only skipWhorls cuts it
    const grown = !!p0.simulated?.profile;
    if (grown) {
        fixed.add('heightM');
        fixed.add('crownWidthM');
        fixed.add('branchesFromM');
        p.heightM = p0.heightM;
        p.crownRadiusM = p0.crownRadiusM;
        p.crownBase = p0.crownBase;
        p.trunkRadiusM = p0.trunkRadiusM;
    }
    else if (given('branchesFromM') && !pinned.has('crownBase')) {
        const probe = measureLod0(spId, preset, seed, { ...baseChanges, crownBase: p0.crownBase > 0.4 ? p0.crownBase - 0.2 : p0.crownBase + 0.2 });
        if (Math.abs(probe.branchesFromM - normal.branchesFromM) < 1e-4) {
            fixed.add('branchesFromM');
            p.crownBase = p0.crownBase;
        }
    }
    const skipSet = () => new Set(keys.filter(key => !given(key) || fixed.has(key) || pinned.has(paramOf[key])));
    const miss = (b: BuiltMeasures, skip: Set<SizeKey>) => Math.max(
        skip.has('heightM') ? 0 : Math.abs(b.heightM - asked.heightM) / asked.heightM,
        skip.has('crownWidthM') ? 0 : Math.abs(b.crownWidthM - asked.crownWidthM) / Math.max(asked.crownWidthM, 0.1),
        skip.has('branchesFromM') ? 0 : Math.abs(b.branchesFromM - asked.branchesFromM) / asked.heightM,
    );

    let best: { changes: Record<string, number>; built: BuiltMeasures; p: Record<FitParam, number>; miss: number } | null = null;
    let last: { built: BuiltMeasures; p: Record<FitParam, number> } | null = null;
    let rounds = 0;
    while (rounds < 10 && (rounds < 2 || performance.now() - t0 < 1800)) {
        settle();
        const ch = changesNow();
        const built = measureLod0(spId, preset, seed, ch);
        rounds++;
        if (last) {
            for (const key of keys) {
                const param = paramOf[key];
                if (!pinned.has(param) && Math.abs(p[param] - last.p[param]) > 1e-6 && Math.abs(built[key] - last.built[key]) < 1e-4) fixed.add(key);
            }
        }
        last = { built, p: { ...p } };
        const e = miss(built, skipSet());
        if (!best || e < best.miss) best = { changes: ch, built, p: { ...p }, miss: e };
        if (e <= 0.02) break;
        const before = JSON.stringify(p);
        const skip = skipSet();
        if (built.heightM > 0 && !skip.has('heightM')) p.heightM *= asked.heightM / built.heightM;
        if (built.crownWidthM > 0 && !skip.has('crownWidthM')) p.crownRadiusM *= asked.crownWidthM / built.crownWidthM;
        if (!skip.has('branchesFromM')) p.crownBase += (asked.branchesFromM - built.branchesFromM) / Math.max(built.heightM, 0.1);
        settle();
        if (JSON.stringify(p) === before) break;
    }

    const end = best!;
    const cutPinned = 'skipWhorls' in baseChanges;
    let cut: ReturnType<typeof whorlsFor> | undefined;
    if (grown && given('branchesFromM') && !cutPinned) {
        const uncut = end.built, without = end.changes;
        cut = whorlsFor(asked.branchesFromM, n => n === p0.skipWhorls ? uncut : measureLod0(spId, preset, seed, { ...without, skipWhorls: n }));
        end.changes = { ...without, skipWhorls: cut.count };
        end.built = cut.built;
        rounds += cut.trees;
    }
    const cutRow = grown && (cut || cutPinned) ? { param: 'skipWhorls', value: cut ? cut.count : p0.skipWhorls, pinned: cutPinned, atLimit: !!cut?.atLimit, fixed: false } : null;
    return {
        changes: end.changes,
        normal,
        rounds,
        ms: Math.round(performance.now() - t0),
        rows: QUESTIONS.map(q => ({
            key: q.key,
            label: q.label,
            unit: q.unit,
            asked: roundNum(asked[q.key], 2),
            given: given(q.key),
            built: roundNum(end.built[q.key], 2),
            param: q.param,
            value: end.p[q.param],
            pinned: pinned.has(q.param),
            atLimit: !pinned.has(q.param) && atLimitParam(q.param, end.p[q.param]),
            fixed: fixed.has(q.key),
            ...(q.key === 'branchesFromM' && cutRow ? cutRow : {}),
        })),
        derived: [...FIT_PARAMS.filter(n => !pinned.has(n)).map(n => ({ path: n as string, value: end.p[n] })), ...(cut ? [{ path: 'skipWhorls', value: cut.count }] : [])],
    };
}

// ---- Build cache ------------------------------------------------------------------------------------------------
interface CachedBuild {
    key: string;
    complete: boolean;
    lodCount: number;
    build: TreeBuild;
    built: BuiltMeasures;
    fit: FitResult | null;
    effectiveChanges: Record<string, number>;
    ms: { total: number; fit: number; generate: number; measure: number };
}

let last: CachedBuild | null = null;
let latestPreviewSeq = 0;
let activeGalleryRun = 0;

function specKey(r: TreeSpec): string {
    const ch = Object.entries(r.changes).sort(([a], [b]) => a.localeCompare(b));
    const sz = r.size ? Object.entries(r.size).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)) : [];
    return JSON.stringify([r.species, r.preset, r.seed, ch, sz]);
}

function getBuild(r: TreeSpec, lod0Only = false): CachedBuild & { cached: boolean } {
    const key = specKey(r);
    if (last && last.key === key && (last.complete || lod0Only)) return { ...last, cached: true };
    const t0 = performance.now();
    const fit = fitSizeFor(r.species, r.preset, r.seed, r.changes, r.size);
    const tFit = performance.now();
    const effectiveChanges = fit ? fit.changes : r.changes;

    const sp = species(r.species);
    const params = presetParams(r.species, r.preset);
    applyControls(params, effectiveChanges);
    const allLods = presetLods(sp, r.preset) ?? DEFAULT_LODS;
    const runLods = lod0Only && allLods.length > 1 ? [allLods[0]!] : allLods;
    const made = generateTreeParts(params, { ...sp.materials, cti: false }, r.seed, runLods);
    const tGen = performance.now();
    const m = treeMeasures(made.tree.lods[0]!, made.spans[0]!, treeParts(made.skeleton), made.scale);
    const built = builtFromMeasures(m);
    const tEnd = performance.now();

    const ms = {
        total: Math.round(tEnd - t0),
        fit: Math.round(tFit - t0),
        generate: Math.round(tGen - tFit),
        measure: Math.round(tEnd - tGen),
    };
    const complete = runLods.length === allLods.length;
    last = { key, complete, lodCount: allLods.length, build: made.tree, built, fit, effectiveChanges, ms };
    return { ...last, cached: false };
}

function buildGalleryOne(r: TreeSpec): { mesh: TreeMesh; heightM: number; crownWidthM: number; lod0Tris: number; ms: number } {
    const sp = species(r.species);
    const lods = presetLods(sp, r.preset) ?? DEFAULT_LODS;
    const previewLod = lods[Math.min(1, lods.length - 1)]!;
    const t0 = performance.now();
    const fit = fitSizeFor(r.species, r.preset, r.seed, r.changes, r.size);
    const eff = fit ? fit.changes : r.changes;
    const params = presetParams(r.species, r.preset);
    applyControls(params, eff);
    // Build LOD0 + thumbnail LOD1 (no need to build LOD2+ for gallery thumbnails)
    const buildLods = params.simulated?.profile
        ? lods.slice(0, Math.min(2, lods.length))
        : [lods[0]!, ...(previewLod !== lods[0] ? [previewLod] : [])];
    const made = generateTreeParts(params, { ...sp.materials, cti: false }, r.seed, buildLods);
    const m = treeMeasures(made.tree.lods[0]!, made.spans[0]!, treeParts(made.skeleton), made.scale);
    const lod0 = made.tree.lods[0]!;
    const thumbMesh = made.tree.lods[Math.min(1, made.tree.lods.length - 1)]!;
    return {
        mesh: thumbMesh,
        heightM: m.heightM,
        crownWidthM: m.crown?.meanM ?? 0,
        lod0Tris: Math.round((lod0.bark.length + lod0.leaves.length) / 3),
        ms: Math.round(performance.now() - t0),
    };
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
    const r = e.data;
    const post = (msg: WorkerReply, transfer?: Transferable[]) =>
        (self as unknown as Worker).postMessage(msg, transfer ?? []);

    if (r.kind === 'gallery-cancel') {
        if (activeGalleryRun === r.runId) activeGalleryRun = 0;
        return;
    }

    if (r.kind === 'gallery-one') {
        const item = buildGalleryOne(r);
        post({
            kind: 'gallery-item',
            runId: r.runId,
            seed: r.seed,
            index: r.index,
            ...item,
        });
        return;
    }

    if (r.kind === 'gallery') {
        activeGalleryRun = r.runId;
        for (let i = 0; i < r.count; i++) {
            if (activeGalleryRun !== r.runId) return;
            const seed = r.fromSeed + i;
            const item = buildGalleryOne({ species: r.species, preset: r.preset, seed, changes: r.changes, size: r.size });
            post({
                kind: 'gallery-item',
                runId: r.runId,
                seed,
                index: i,
                ...item,
            });
            // Yield a macrotask so gallery-cancel / preview messages can preempt between seeds
            await new Promise<void>(resolve => setTimeout(resolve, 0));
        }
        if (activeGalleryRun === r.runId) {
            activeGalleryRun = 0;
            post({ kind: 'gallery-done', runId: r.runId });
        }
        return;
    }

    if (r.kind === 'preview') {
        latestPreviewSeq = r.seq;
        try {
            const wantFast = (r.wantedLod ?? -1) <= 0;
            const res = getBuild(r, wantFast);
            post({
                kind: 'preview',
                seq: r.seq,
                ok: true,
                partial: !res.complete,
                lodCount: res.lodCount,
                build: res.build,
                built: res.built,
                fit: res.fit,
                effectiveChanges: res.effectiveChanges,
                ms: res.ms,
            });
            if (!res.complete) {
                // Yield so a newer slider drag preempts background LOD1..N generation
                await new Promise<void>(resolve => setTimeout(resolve, 0));
                if (latestPreviewSeq !== r.seq) return;
                const full = getBuild(r, false);
                if (latestPreviewSeq !== r.seq) return;
                post({
                    kind: 'preview-lods',
                    seq: r.seq,
                    build: full.build,
                    ms: full.ms,
                });
            }
        } catch (err) {
            post({ kind: 'preview', seq: r.seq, ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
    }

    const format = r.kind;
    try {
        const res = getBuild(r, false);
        const genMs = res.cached ? 0 : res.ms.total;
        const build = res.build;
        const id = treeId({ species: r.species, preset: r.preset, seed: r.seed, changes: res.effectiveChanges });
        const sp = species(r.species);

        if (r.kind === 'package') {
            const pkg = await treePackage({
                id, build, profile: r.profile, textures: r.textures, prefab: r.prefab, credits: r.credits,
            });
            const ms = { generate: genMs, fbx: Math.round(pkg.timings.fbxMs!), package: Math.round(pkg.timings.packageMs!) };
            post({ kind: 'export', format: 'package', ok: true, filename: pkg.filename, bytes: pkg.bytes, paths: pkg.paths, ms }, [pkg.bytes.buffer]);
            return;
        }

        if (r.kind === 'glb') {
            const t0 = performance.now();
            const nodes = build.lods.map((mesh, i) => ({ name: `${id}_LOD${i}`, mesh }));
            const bytes = treeGlb(nodes, {
                bark: { name: `${id}_bark`, tint: sp.barkLook?.tint },
                leaves: { name: `${id}_leaves`, alphaCutoff: 0.45, doubleSided: true, tint: sp.leafTint },
            });
            const glbMs = Math.round(performance.now() - t0);
            post({
                kind: 'export', format: 'glb', ok: true, filename: `${id}.glb`, bytes,
                paths: nodes.map(n => `${n.name} (${Math.round((n.mesh.bark.length + n.mesh.leaves.length) / 3)} tris)`),
                ms: { generate: genMs, glb: glbMs },
            }, [bytes.buffer]);
            return;
        }

        if (r.kind === 'fbx') {
            const t0 = performance.now();
            const channels = r.profile ? channelsFor(r.profile) : nmChannels;
            const bytes = treeFbx({
                id, build,
                materials: { bark: `${id} bark`, leaves: `${id} leaves` },
                channels,
            });
            const fbxMs = Math.round(performance.now() - t0);
            post({
                kind: 'export', format: 'fbx', ok: true, filename: `${id}.fbx`, bytes,
                paths: build.lods.map((m, i) => `${id}_LOD${i} (${Math.round((m.bark.length + m.leaves.length) / 3)} tris)`),
                ms: { generate: genMs, fbx: fbxMs },
            }, [bytes.buffer]);
            return;
        }
    } catch (err) {
        post({ kind: 'export', format, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
};
