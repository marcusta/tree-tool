/**
 * Tree lab (browser edition): full Unity TreeLab feature set plus browser-side export (.unitypackage, .glb, .fbx,
 * recipe.json). All simulation, fitting, meshing, and export run locally in a Web Worker powered by Rust + WASM.
 */
import { triangles, type TreeBuild } from '@tree-tool/trees/generator';
import { leafPictureFiles, presetParams, SPECIES, species } from '@tree-tool/trees/species';
import { readParam, TREE_CONTROL_GROUPS, type TreeControl } from '@tree-tool/trees/controls';
import { applyControls, exportSettings, type TreeExportSettings } from '@tree-tool/trees/export-settings';
import type { ShaderProfile } from '@tree-tool/trees/export/profiles';
import { textureKind, type TextureKind, type TreePackageInput } from '@tree-tool/trees/export/unity-package';
import { NM_CATALOGUE } from '@tree-tool/trees/export/catalogue/nm';
import {
    checkModel, checkProfile, creditsText, MODEL_LICENSES, modelSlug, textureFile, type ModelIndex,
    type ModelIndexEntry, type ModelLicense, type SharedModel,
} from '@tree-tool/trees/models';
import {
    AB_SHOTS, COMPASS_SIDES, createPreview, LAB_SHOTS, type AbShot, type CameraInfo, type HeightMode, type TextureHsl, type TreePictures, type View,
} from './preview';
import type { GrassViewMode } from './grass';
import { fromHash, toHash, type AbLayout, type AbLink } from './link';
import { treeId } from './tree-id';
import type { BuiltMeasures, FitResult, SizeKey, SizeRequest, WorkerReply, WorkerRequest } from './worker';

const MODELS_URL: string = import.meta.env.VITE_MODELS_URL ?? 'https://marcusta.github.io/tree-tool-models/';
const MODELS_REPO: string = import.meta.env.VITE_MODELS_REPO ?? 'marcusta/tree-tool-models';
const STORAGE_KEY = 'tree-tool';
const BUDGET_KEY = 'treelab.budget';
const SCALE_UI_KEY = 'treelab.uiScale';

const ATLAS_FILES: Record<string, string> = Object.fromEntries(
    Object.entries(import.meta.glob('../../packages/trees/atlas/**/*.{png,jpg}', { query: '?url', import: 'default', eager: true }) as Record<string, string>)
        .map(([file, url]) => [file.replace(/^.*\/atlas\//, ''), url]));
const ATLASES: Record<string, string> = Object.fromEntries(
    Object.entries(ATLAS_FILES)
        .filter(([rel]) => !rel.includes('/') && rel.endsWith('.png'))
        .map(([rel, url]) => [rel.replace(/\.png$/, ''), url]));
const ATLAS_PREFIX = 'GolfMap Tree Atlas ';
const CONIFERS = new Set(['pine', 'spruce', 'juniper']);

type Part = 'bark' | 'leaves';
const PARTS = ['bark', 'leaves'] as const;
interface Pick { fileName: string; kind: TextureKind; from: 'user' | 'model' | 'atlas'; url: string; bytes?: Uint8Array }
type Picks = Record<Part, Record<string, Pick | 'none'>>;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function el(tag: string, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElement {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
}

/** A toggle button's state: aria-pressed for assistive tech, .active for the style. */
function setPressed(btn: HTMLElement, on: boolean): void {
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('active', on);
}

/** The filled part of a range track (style.css draws it from --p). */
function fillRange(r: HTMLInputElement): void {
    const min = Number(r.min), max = Number(r.max);
    const p = max > min ? Math.max(0, Math.min(1, (Number(r.value) - min) / (max - min))) * 100 : 0;
    r.style.setProperty('--p', `${p.toFixed(1)}%`);
}
function setRange(r: HTMLInputElement, v: number): void {
    r.value = String(v);
    fillRange(r);
}
document.addEventListener('input', e => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.type === 'range') fillRange(t);
});

interface RowEls {
    row: HTMLElement;
    label: HTMLElement;
    range: HTMLInputElement;
    num: HTMLInputElement;
    resetBtn: HTMLButtonElement;
}

/** One slider row: name (a button that shows the hint when there is one), track, number with unit, reset. */
function sliderRow(o: { label: string; hint?: string; min: number; max: number; step: number; unit: string; className?: string; resetText?: string; resetTitle: string }): RowEls {
    const range = el('input', { type: 'range', min: String(o.min), max: String(o.max), step: String(o.step) }) as HTMLInputElement;
    const num = el('input', { type: 'number', min: String(o.min), max: String(o.max), step: String(o.step) }) as HTMLInputElement;
    num.setAttribute('aria-label', o.label);
    range.setAttribute('aria-label', o.label);
    const resetBtn = el('button', { type: 'button', className: 'icon-btn row-reset', title: o.resetTitle, hidden: true }, o.resetText ?? '↺') as HTMLButtonElement;
    resetBtn.setAttribute('aria-label', o.resetTitle);
    const parts = [el('span', { className: 'state-dot' }), el('span', { className: 'label-text' }, o.label)];
    const label = o.hint
        ? el('button', { type: 'button', className: 'label', title: o.hint }, ...parts)
        : el('span', { className: o.className === 'size-row' ? 's-label' : 'label' }, ...parts);
    const row = el('div', { className: o.className ?? 'slider-row' },
        label, range, el('label', { className: 'num-field' }, num, el('span', { className: 'unit' }, o.unit)), resetBtn);
    if (o.hint) {
        const hint = o.hint;
        label.setAttribute('aria-expanded', 'false');
        label.onclick = () => {
            const open = row.querySelector('.hint');
            if (open) { open.remove(); label.setAttribute('aria-expanded', 'false'); return; }
            row.appendChild(el('div', { className: 'hint' }, hint));
            label.setAttribute('aria-expanded', 'true');
        };
    }
    return { row, label, range, num, resetBtn };
}

function unitFor(path: string): string {
    if (path.endsWith('PerM') || path.endsWith('perM')) return '/m';
    if (path.endsWith('Deg')) return '°';
    if (path.endsWith('M')) return 'm';
    return '';
}

function formatNum(v: number): string {
    return String(Number(v.toFixed(3)));
}

function formatTris(n: number): string {
    return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
}

// ---- State ------------------------------------------------------------------------------------------------------
const firstSpecies = Object.keys(SPECIES)[0]!;
const firstPreset = Object.keys(SPECIES[firstSpecies]!.presets)[0]!;
const state = {
    species: firstSpecies,
    preset: firstPreset,
    seed: 1,
    /** -1 = Auto distance LOD, 0..N = forced LOD */
    lod: -1,
    params: presetParams(firstSpecies, firstPreset),
};
const view: View = { yawDeg: 20, pitchDeg: 8, distanceM: 38, targetZ: 9 };

let handChanges: Record<string, number> = {};
let askedSize: SizeRequest = {};
let fittedMap = new Map<string, number>();
let lastFit: FitResult | null = null;
let lastBuilt: BuiltMeasures | null = null;
let lastMs: { total: number; fit: number; generate: number; measure: number } | null = null;
let build: TreeBuild | null = null;

let scaleOn = false;
let leavesOn = true;
let windOn = true;
let budgetTris = 15000;
let drawnLod = 0;

let picks: Picks = { bark: {}, leaves: {} };
type Custom = { profile: ShaderProfile; from: 'user' | 'model'; bytes: Uint8Array } | null;
let custom: Custom = null;
let model: ModelIndexEntry | null = null;
let index: ModelIndexEntry[] = [];

const profile = (): ShaderProfile | undefined => custom?.profile ?? NM_CATALOGUE[state.species];

function hasAskedSize(): boolean {
    return askedSize.heightM !== undefined || askedSize.crownWidthM !== undefined || askedSize.branchesFromM !== undefined;
}

function effectiveChanges(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of fittedMap) out[k] = v;
    for (const [k, v] of Object.entries(handChanges)) out[k] = v;
    // Strip anything equal to preset default
    const base = presetParams(state.species, state.preset);
    for (const [k, v] of Object.entries(out)) {
        if (Math.abs(v - readParam(base, k)) < 1e-9) delete out[k];
    }
    return out;
}

const settings = (): TreeExportSettings => ({
    species: state.species,
    preset: state.preset,
    seed: state.seed,
    changes: effectiveChanges(),
});

function recomputeParams(): void {
    const p = presetParams(state.species, state.preset);
    applyControls(p, effectiveChanges());
    state.params = p;
}

function applySettings(s: TreeExportSettings): void {
    state.species = s.species;
    state.preset = s.preset;
    state.seed = s.seed;
    handChanges = { ...s.changes };
    askedSize = {};
    fittedMap.clear();
    lastFit = null;
    recomputeParams();
}

const modelInUse = (): boolean => !!model && (custom?.from === 'model' ||
    PARTS.some(part => Object.values(picks[part]).some(p => p !== 'none' && p.from === 'model')));
const sameTree = (a: TreeExportSettings, b: TreeExportSettings): boolean => toHash(a) === toHash(b);
const modelShown = (): boolean => modelInUse() || (!!model && sameTree(settings(), model.tree));

function speciesPicks(sp = state.species): Picks {
    const out: Picks = { bark: {}, leaves: {} };
    const p = NM_CATALOGUE[sp];
    if (!p) return out;
    for (const part of PARTS) for (const [prop, name] of Object.entries(species(sp).unity[part].ownTextures ?? {})) {
        if (!(prop in p.materials[part].textures)) continue;
        if (name === '') { out[part][prop] = 'none'; continue; }
        const atlas = name.startsWith(ATLAS_PREFIX) ? name.slice(ATLAS_PREFIX.length) : '';
        if (ATLASES[atlas]) out[part][prop] = { fileName: `${atlas}.png`, kind: textureKind(prop, part), from: 'atlas', url: ATLASES[atlas]! };
    }
    return out;
}

async function bytesOf(pick: Pick): Promise<Uint8Array> {
    if (!pick.bytes) {
        const r = await fetch(pick.url);
        if (!r.ok) throw Error(`could not load ${pick.fileName}`);
        pick.bytes = new Uint8Array(await r.arrayBuffer());
    }
    return pick.bytes;
}

function save(): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            ...settings(),
            lod: state.lod,
            view,
            model: modelInUse() ? model!.id : undefined,
        }));
    } catch { /* no storage */ }
}

function treeTitle(): string {
    return `${species(state.species).name} · ${state.preset} #${state.seed}`;
}

// ---- Local texture resolution (including params.bark.set like "young") ------------------------------------------
let localManifest: Record<string, string[]> = {};
function localTex(speciesId: string, candidates: string[]): string | null {
    const files = localManifest[speciesId];
    if (!files) return null;
    const hit = candidates.find(f => files.includes(f));
    return hit ? `./local-models/${encodeURIComponent(speciesId)}/${encodeURIComponent(hit)}` : null;
}

/** What the choice of pictures depends on: the active tree's, or in A/B the frozen tree A's. */
interface PicTree {
    species: string;
    preset: string;
    params: typeof state.params;
    picks: Picks;
    profile: ShaderProfile | undefined;
    heightM?: number;
}
const activePicTree = (): PicTree => ({ species: state.species, preset: state.preset, params: state.params, picks, profile: profile(), heightM: build?.heightM });

function barkCandidates(sp: string, suffix: '' | '-normal' | '-rough' | '-ao' | '-height', forcedSet?: string, barkSet = state.params.bark.set): string[] {
    const set = forcedSet !== undefined ? forcedSet : barkSet;
    const list: string[] = [];
    const pngFirst = suffix === '-rough' || suffix === '-height';
    if (set) {
        if (pngFirst) list.push(`${sp}-bark-${set}${suffix}.png`, `${sp}-bark-${set}${suffix}.jpg`);
        else list.push(`${sp}-bark-${set}${suffix}.jpg`, `${sp}-bark-${set}${suffix}.png`);
    }
    if (forcedSet === undefined) {
        if (pngFirst) list.push(`${sp}-bark${suffix}.png`, `${sp}-bark${suffix}.jpg`);
        else list.push(`${sp}-bark${suffix}.jpg`, `${sp}-bark${suffix}.png`);
    }
    return list;
}

function mainSlot(part: Part, prof = profile()): string | undefined {
    const textures = prof?.materials[part].textures ?? {};
    return '_MainTex' in textures ? '_MainTex' : Object.keys(textures).find(p => ['color', 'cutout'].includes(textureKind(p, part)));
}
function normalSlot(part: Part, prof = profile()): string | undefined {
    const textures = prof?.materials[part].textures ?? {};
    return Object.keys(textures).find(p => textureKind(p, part) === 'normal');
}

// ---- Preview & View Compass -------------------------------------------------------------------------------------
const compassDotsGroup = document.getElementById('compass-dots')!;
const compassRay = document.getElementById('compass-ray')!;
const compassCam = document.getElementById('compass-cam')!;
const sideDotEls = new Map<string, SVGCircleElement>();

for (const side of COMPASS_SIDES) {
    const rad = side.deg * Math.PI / 180;
    const cx = 41 + Math.sin(rad) * 30;
    const cy = 41 + Math.cos(rad) * 30;
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', cx.toFixed(1));
    dot.setAttribute('cy', cy.toFixed(1));
    dot.setAttribute('r', '4.2');
    dot.setAttribute('class', 'compass-dot');
    dot.dataset.side = side.id;
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = side.label;
    dot.appendChild(title);
    dot.addEventListener('click', () => preview.standAround(side.deg));
    compassDotsGroup.appendChild(dot);
    sideDotEls.set(side.label, dot);
}

const heightBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#height-pills button'));
for (const btn of heightBtns) {
    btn.onclick = () => preview.standAround(undefined, btn.dataset.height as HeightMode);
}
const distBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#dist-pills button[data-dist]'));
for (const btn of distBtns) {
    btn.onclick = () => preview.standAround(undefined, undefined, Number(btn.dataset.dist));
}
const distInput = $<HTMLInputElement>('dist-input');
distInput.onchange = () => {
    const d = Number(distInput.value);
    if (Number.isFinite(d) && d >= 2) preview.standAround(undefined, undefined, d);
};
distInput.onkeydown = e => { if (e.key === 'Enter') distInput.blur(); };

const labShotSel = $<HTMLSelectElement>('lab-shot');
for (const shot of LAB_SHOTS) labShotSel.add(new Option(shot.label, shot.id));
labShotSel.onchange = () => {
    if (!labShotSel.value) return;
    preview.applyLabShot(labShotSel.value);
    labShotSel.value = '';
    setCameraMenu(false);
};

// Camera views menu: opens over the compass, closes on Escape or a click elsewhere.
const cameraMenu = $('camera-menu');
const cameraMenuBtn = $<HTMLButtonElement>('btn-camera-menu');
function setCameraMenu(open: boolean): void {
    cameraMenu.hidden = !open;
    cameraMenuBtn.setAttribute('aria-expanded', String(open));
}
cameraMenuBtn.onclick = () => setCameraMenu(!!cameraMenu.hidden);
document.addEventListener('pointerdown', e => {
    if (cameraMenu.hidden) return;
    const t = e.target as Node;
    if (!cameraMenu.contains(t) && !cameraMenuBtn.contains(t)) setCameraMenu(false);
});

let lastWhereName = '';
let lastWhereCam = '';
let lastDrawnLod = -1;
const lodBarEls: HTMLElement[] = [];

function updateCameraHud(info: CameraInfo): void {
    if (info.label !== lastWhereName) {
        lastWhereName = info.label;
        $('where-name').textContent = info.label;
    }
    const speedStr = info.flySpeed < 10 ? info.flySpeed.toFixed(1) : info.flySpeed.toFixed(0);
    const camStr = `Eye ${info.camZ.toFixed(1)} m · fly ${speedStr} m/s${info.flying ? ' · flying' : ''}`;
    if (camStr !== lastWhereCam) {
        lastWhereCam = camStr;
        $('where-camera').textContent = camStr;
    }

    const rad = info.sideDeg * Math.PI / 180;
    const x2 = (41 + Math.sin(rad) * 30).toFixed(1);
    const y2 = (41 + Math.cos(rad) * 30).toFixed(1);
    compassRay.setAttribute('x2', x2);
    compassRay.setAttribute('y2', y2);
    compassCam.setAttribute('cx', x2);
    compassCam.setAttribute('cy', y2);

    for (const [label, dot] of sideDotEls) {
        dot.classList.toggle('active', info.aimed && label === info.sideName);
    }
    for (const btn of heightBtns) {
        btn.classList.toggle('active', info.aimed && btn.dataset.height === info.heightMode);
    }
    for (const btn of distBtns) {
        const d = Number(btn.dataset.dist);
        btn.classList.toggle('active', info.aimed && Math.abs(info.distanceM - d) <= Math.max(1.5, d * 0.08));
    }
    if (document.activeElement !== distInput) {
        distInput.value = info.distanceM < 10 ? info.distanceM.toFixed(1) : String(Math.round(info.distanceM));
    }
    if (info.drawnLod !== lastDrawnLod) {
        lastDrawnLod = info.drawnLod;
        drawnLod = info.drawnLod;
        highlightDrawnLod();
    }
}

let viewSaved = 0;
const preview = createPreview(
    $<HTMLCanvasElement>('scene'),
    view,
    () => { clearTimeout(viewSaved); viewSaved = window.setTimeout(save, 300); },
    updateCameraHud,
    handleTextureLoading,
);

type TexRole = 'bark' | 'barkNormal' | 'barkRough' | 'barkAo' | 'barkHeight' | 'leaves' | 'leavesNormal' | 'leavesRough' | 'leavesAo' | 'leavesTrans';

function builtinAtlasTex(sp: string, preset: string, role: TexRole, set: string | undefined): string | null {
    // Leaves: species.json's leafPictures, as scripts/lab-app/treegen.ts and scripts/engine.ts read it. pine/grown
    // takes its bark from atlas/pine-grown too.
    const leaf = leafPictureFiles(sp);
    if (leaf) {
        const file = { leaves: leaf.leaf, leavesNormal: leaf.leafNormal, leavesRough: leaf.leafRough, leavesAo: leaf.leafAo, leavesTrans: leaf.leafTrans }[role as string];
        if (file) return ATLAS_FILES[file] ?? null;
    }
    const barkPrefix = set ? `${sp}-bark-${set}` : `${sp}-bark`;
    if (sp === 'pine') {
        if (preset === 'grown') {
            if (role === 'bark') return ATLAS_FILES[`pine-grown/${barkPrefix}.jpg`] ?? ATLAS_FILES[`pine-grown/${barkPrefix}.png`] ?? null;
            if (role === 'barkNormal') return ATLAS_FILES[`pine-grown/${barkPrefix}-normal.jpg`] ?? ATLAS_FILES[`pine-grown/${barkPrefix}-normal.png`] ?? null;
            if (role === 'barkRough') return ATLAS_FILES[`pine-grown/${barkPrefix}-rough.png`] ?? ATLAS_FILES[`pine-grown/${barkPrefix}-rough.jpg`] ?? null;
            if (role === 'barkAo') return ATLAS_FILES[`pine-grown/${barkPrefix}-ao.jpg`] ?? ATLAS_FILES[`pine-grown/${barkPrefix}-ao.png`] ?? null;
            if (role === 'barkHeight') return ATLAS_FILES[`pine-grown/${barkPrefix}-height.png`] ?? ATLAS_FILES[`pine-grown/${barkPrefix}-height.jpg`] ?? null;
        }
    }
    return null;
}

function resolveSpeciesTex(role: TexRole, t: PicTree = activePicTree()): string | null {
    const sp = t.species;
    const set = t.params.bark.set;
    const builtin = builtinAtlasTex(sp, t.preset, role, set);
    if (builtin) return builtin;
    // a species with leafPictures never takes its leaves from tree-tool-models
    if (role.startsWith('leaves') && leafPictureFiles(sp)) return null;
    if (role === 'bark') return localTex(sp, barkCandidates(sp, '', undefined, set));
    if (role === 'barkNormal') return localTex(sp, barkCandidates(sp, '-normal', undefined, set));
    if (role === 'barkRough') return localTex(sp, barkCandidates(sp, '-rough', undefined, set));
    if (role === 'barkAo') return localTex(sp, barkCandidates(sp, '-ao', undefined, set));
    if (role === 'barkHeight') return localTex(sp, barkCandidates(sp, '-height', undefined, set));
    if (role === 'leaves') return localTex(sp, [`${sp}.png`, `${sp}.jpg`]);
    if (role === 'leavesNormal') return localTex(sp, [`${sp}-normal.png`, `${sp}-normal.jpg`]);
    if (role === 'leavesRough') return localTex(sp, [`${sp}-rough.png`, `${sp}-rough.jpg`]);
    if (role === 'leavesAo') return localTex(sp, [`${sp}-ao.png`, `${sp}-ao.jpg`]);
    return localTex(sp, [`${sp}-trans.png`, `${sp}-trans.jpg`]);
}

interface PineCompareEntry {
    id: string;
    label: string;
    sub?: string;
    builtin?: boolean;
}
let pineCompareManifest: PineCompareEntry[] = [];
let compare5On = false;
let lastPreviewPics: TreePictures | null = null;

function refreshCompare5(): void {
    const canCompare = state.species === 'pine' && pineCompareManifest.length > 0;
    $('tab-needles').hidden = !canCompare;
    if (!canCompare) {
        compare5On = false;
        setPressed(chipCompare5, false);
        preview.setComparisonRow(null);
        if (trayMode === 'needles') setTray(trayOpen, 'seeds');
        return;
    }
    setPressed(chipCompare5, compare5On);
    if (!compare5On || !lastPreviewPics) {
        preview.setComparisonRow(null);
        return;
    }
    const base = lastPreviewPics;
    preview.setComparisonRow(pineCompareManifest.map(v => {
        if (v.builtin) return { label: v.label, sub: v.sub, pics: { ...base } };
        const dir = `./pine-compare/${encodeURIComponent(v.id)}`;
        return {
            label: v.label,
            sub: v.sub,
            pics: {
                ...base,
                leaves: `${dir}/pine.png`,
                leavesNormal: `${dir}/pine-normal.png`,
                leavesRough: `${dir}/pine-rough.png`,
                leavesAo: `${dir}/pine-ao.png`,
                leavesTrans: `${dir}/pine-trans.png`,
            },
        };
    }));
}

/** The pictures and bark settings of one tree. The active tree and A/B's tree A both take theirs from here, so the two
 *  views never choose differently. */
function picturesFor(t: PicTree): TreePictures {
    const pickUrl = (part: Part, slot?: string) => { const p = slot ? t.picks[part][slot] : undefined; return p && p !== 'none' ? p.url : null; };
    const mainSlot_ = (part: Part) => mainSlot(part, t.profile);
    const normalSlot_ = (part: Part) => normalSlot(part, t.profile);
    const tex = (role: TexRole) => resolveSpeciesTex(role, t);
    const params = t.params;
    const spId = t.species;
    const sp = species(spId) as {
        leafOneNormal?: boolean;
        leafSheen?: number;
        leafSkyReflection?: number;
        leafTint?: [number, number, number];
        barkLook?: { tint?: [number, number, number] };
        materials: { barkTileM?: number };
        lowerBark?: { set: string; tileM: number; from: number; to: number };
        upperBark?: { set: string; tileM: number; shade?: number; shadeM?: number };
    };
    const presetTileM = params.bark.tileM ?? sp.materials.barkTileM ?? 0;
    const isYoungPine = spId === 'pine' && t.preset === 'young' && !!localTex(spId, barkCandidates(spId, '', 'young'));
    const useTilingSplit = !!sp.lowerBark && !!sp.upperBark && params.bark.set !== 'young';
    const upSet = useTilingSplit ? sp.upperBark!.set : undefined;
    const loSet = isYoungPine ? 'young' : (useTilingSplit ? sp.lowerBark!.set : undefined);
    const barkUpper = upSet ? localTex(spId, barkCandidates(spId, '', upSet)) : null;

    // When a species defines lowerBark + upperBark and the preset uses full-trunk UVs (tileM === 0, like pine/full & pine/young),
    // mirror Unity TreeLab's barkTilings(): draw high-res tiling lower + upper barks with scaled UVs instead of stretching
    // the full-trunk picture! For pine/young, use the fine juvenile pine-bark-young set at proper sapling tile scale.
    const swapToTilingLower = !!(useTilingSplit && barkUpper && !(presetTileM > 0) && !pickUrl('bark', mainSlot_('bark')));
    const lowerUrl = (suffix: '' | '-normal' | '-rough' | '-ao' | '-height'): string | null => {
        if (!loSet) return null;
        if (spId === 'pine' && !isYoungPine) {
            const key = `pine-grown/pine-bark-${loSet}${suffix}${suffix === '-rough' || suffix === '-height' ? '.png' : '.jpg'}`;
            if (ATLAS_FILES[key]) return ATLAS_FILES[key]!;
        }
        return localTex(spId, barkCandidates(spId, suffix, loSet));
    };

    const isTilingBark = presetTileM > 0 || swapToTilingLower;
    let barkLowerTile: [number, number] = [1, 1];
    let barkUpperTile: [number, number] = [1, 1];
    if (swapToTilingLower && sp.lowerBark && sp.upperBark) {
        const stemH = Math.max(2, t.heightM ?? params.heightM);
        const barkTopV = Math.max(0.1, params.barkTopV || 1);
        const pictureM = stemH / barkTopV;
        const r = Math.max(0.05, params.trunkRadiusM);
        const loTileM = isYoungPine ? 0.45 : sp.lowerBark.tileM;
        const upTileM = isYoungPine ? 0.48 : sp.upperBark.tileM;
        // At least 1 full tile around thin saplings (never 0.5 half-tile stretched horizontally)
        const loRound = Math.max(2, Math.round(2 * Math.PI * r / loTileM)) / 2;
        const upRound = Math.max(1, Math.round(2 * Math.PI * r * 0.67 / upTileM / 2));
        barkLowerTile = [loRound, pictureM / loTileM];
        barkUpperTile = [upRound, pictureM / upTileM];
    }

    const lowerFrom = isYoungPine ? 0.42 : (sp.lowerBark?.from ?? 0);
    const lowerTo = isYoungPine ? 0.64 : (sp.lowerBark?.to ?? 0);

    const pics: TreePictures = {
        bark: pickUrl('bark', mainSlot_('bark')) ?? (swapToTilingLower ? lowerUrl('') : null) ?? tex('bark'),
        barkNormal: pickUrl('bark', normalSlot_('bark')) ?? (swapToTilingLower ? lowerUrl('-normal') : null) ?? tex('barkNormal'),
        barkRough: (swapToTilingLower ? lowerUrl('-rough') : null) ?? tex('barkRough'),
        barkAo: (swapToTilingLower ? lowerUrl('-ao') : null) ?? tex('barkAo'),
        barkHeight: (swapToTilingLower ? lowerUrl('-height') : null) ?? tex('barkHeight'),
        barkUpper,
        barkUpperNormal: barkUpper && upSet ? localTex(spId, barkCandidates(spId, '-normal', upSet)) : null,
        barkUpperRough: barkUpper && upSet ? localTex(spId, barkCandidates(spId, '-rough', upSet)) : null,
        barkUpperHeight: barkUpper && upSet ? localTex(spId, barkCandidates(spId, '-height', upSet)) : null,
        barkLowerFrom: barkUpper && sp.lowerBark ? lowerFrom / Math.max(0.1, params.barkTopV || 1) : 0,
        barkLowerTo: barkUpper && sp.lowerBark ? lowerTo / Math.max(0.1, params.barkTopV || 1) : 0,
        barkLowerTile,
        barkUpperTile,
        barkTiling: isTilingBark,
        barkUpperShade: isYoungPine ? 0.50 : (sp.upperBark?.shade ?? 0.5),
        barkUpperShadeM: isYoungPine ? 2.4 : (sp.upperBark?.shadeM ?? 3.5),
        barkLowerGain: isYoungPine && swapToTilingLower ? 2.45 : 1,
        barkTint: isYoungPine ? [1.48, 1.34, 1.18] : undefined,
        barkRelief: Math.max(0, params.bark.normalScale) * 1.75,
        barkParallax: Math.max(0.046, params.bark.parallax * 1.8),
        leaves: pickUrl('leaves', mainSlot_('leaves')) ?? tex('leaves'),
        leavesNormal: pickUrl('leaves', normalSlot_('leaves')) ?? tex('leavesNormal'),
        leavesRough: tex('leavesRough'),
        leavesAo: tex('leavesAo'),
        leavesTrans: tex('leavesTrans'),
        leafTint: sp.leafTint,
        needles: CONIFERS.has(spId),
        oneNormal: sp.leafOneNormal ?? CONIFERS.has(spId),
        skyReflection: sp.leafSkyReflection ?? (sp.leafSheen === 0 ? 0 : CONIFERS.has(spId) ? 0 : 1),
    };
    return pics;
}

function previewPictures(): void {
    const pics = picturesFor(activePicTree());
    lastPreviewPics = pics;
    preview.setPictures(pics);
    if (ab) preview.setKeptPictures(picturesFor(abPicTree(ab.a)));
    refreshCompare5();
}

// ---- Lab tools chips (Scale, Leaves, Wind, Detail, Keep/Swap/Drop, Frame, Keys) ---------------------------------
const chipScale = $<HTMLButtonElement>('chip-scale');
const chipLeaves = $<HTMLButtonElement>('chip-leaves');
const chipWind = $<HTMLButtonElement>('chip-wind');
const grassModeSel = $<HTMLSelectElement>('grass-mode');
const lodSel = $<HTMLSelectElement>('lod');
const chipKeep = $<HTMLButtonElement>('chip-keep');
const chipCompare5 = $<HTMLButtonElement>('chip-compare5');

chipCompare5.onclick = () => {
    compare5On = !compare5On;
    refreshCompare5();
    renderAb();
    preview.frame();
};

chipScale.onclick = () => {
    scaleOn = !scaleOn;
    setPressed(chipScale, scaleOn);
    preview.setScale(scaleOn);
};
chipLeaves.onclick = () => {
    leavesOn = !leavesOn;
    setPressed(chipLeaves, leavesOn);
    preview.setLeaves(leavesOn);
};
chipWind.onclick = () => {
    windOn = !windOn;
    setPressed(chipWind, windOn);
    preview.setWind(windOn);
};
grassModeSel.onchange = () => {
    preview.setGrassMode(grassModeSel.value as GrassViewMode);
};
lodSel.onchange = () => {
    state.lod = Number(lodSel.value);
    if (state.lod >= 0 && build && state.lod >= build.lods.length) {
        setBusyTask('lods', `Building LOD ${state.lod}…`, true);
        if (lodsPendingSeq !== previewSeq && !workerPreviewBusy) rebuild(true);
    } else {
        clearBusyTask('lods');
    }
    preview.setDetail(state.lod);
    save();
    renderStatusBar();
};
$('btn-frame').onclick = () => preview.frame();

// ---- A/B comparison ---------------------------------------------------------------------------------------------
// Tree A is frozen: its settings, pictures and build. Tree B is the tree in the panel. In the 'split' layout the view
// shows A in its left half and B in its right, both at the origin and seen by the one camera; 'scene' places A beside
// B in one view. A goes through picturesFor() and the same materials as B, so both choose their pictures alike.
const AB_KEY = 'treelab.ab';

interface AbTree {
    settings: TreeExportSettings;
    params: typeof state.params;
    picks: Picks;
    custom: Custom;
    label: string;
    build: TreeBuild | null;
    built: BuiltMeasures | null;
    error?: string;
}
interface AbState {
    a: AbTree;
    /** B's name; empty means its title. */
    labelB: string;
    layout: AbLayout;
    shot: AbShot;
    /** The shot still to take once both trees are built (after a reload, a link or compare()). */
    shotPending: boolean;
}
let ab: AbState | null = null;

const abPicTree = (a: AbTree): PicTree => ({
    species: a.settings.species, preset: a.settings.preset, params: a.params, picks: a.picks,
    profile: a.custom?.profile ?? NM_CATALOGUE[a.settings.species], heightM: a.build?.heightM,
});
function paramsOf(s: TreeExportSettings): typeof state.params {
    const p = presetParams(s.species, s.preset);
    applyControls(p, s.changes);
    return p;
}
const titleOf = (s: TreeExportSettings): string => `${species(s.species).name} · ${s.preset} #${s.seed}`;
const labelB = (): string => ab?.labelB || treeTitle();
const isAbShot = (v: unknown): v is AbShot => AB_SHOTS.some(x => x.id === v);
const abSplitShown = (): boolean => !!ab && ab.layout === 'split' && !compare5On;

/** The active tree as it stands, frozen. */
function snapshotB(): AbTree {
    return {
        settings: settings(),
        params: paramsOf(settings()),
        picks: { bark: { ...picks.bark }, leaves: { ...picks.leaves } },
        custom,
        label: labelB(),
        build,
        built: lastBuilt,
    };
}

function abLink(): AbLink | undefined {
    if (!ab) return undefined;
    return { a: ab.a.settings, layout: ab.layout, shot: ab.shot, labelA: ab.a.label, labelB: ab.labelB || undefined };
}

function writeHash(): void {
    history.replaceState(null, '', toHash(settings(), modelInUse() ? model!.id : undefined, abLink()));
}

function saveAb(): void {
    try {
        if (ab) localStorage.setItem(AB_KEY, JSON.stringify(abLink()));
        else localStorage.removeItem(AB_KEY);
    } catch { /* no storage */ }
}

function storedAb(): AbLink | undefined {
    try {
        const v = JSON.parse(localStorage.getItem(AB_KEY) ?? 'null') as AbLink | null;
        if (!v) return undefined;
        return { ...v, a: exportSettings(v.a), layout: v.layout === 'scene' ? 'scene' : 'split' };
    } catch { return undefined; }
}

let abWorker: Worker | null = null;
/** Builds A on a worker of its own, all levels of detail, then closes the worker: A is built seldom (a reload, a link,
 *  a freeze before B's lower levels came), and its WASM memory is not kept. */
function buildA(a: AbTree): void {
    abWorker?.terminate();
    const w = abWorker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const done = (): void => {
        w.terminate();
        if (abWorker === w) abWorker = null;
    };
    w.onerror = err => {
        done();
        if (ab?.a !== a) return;
        a.error = err.message || 'worker error';
        renderAb();
    };
    w.onmessage = (e: MessageEvent<WorkerReply>) => {
        const msg = e.data;
        if (msg.kind !== 'preview') return;
        done();
        if (ab?.a !== a) return;
        if (!msg.ok) {
            a.error = msg.error;
            renderAb();
            return;
        }
        a.build = msg.build;
        a.built = msg.built;
        delete a.error;
        showA();
    };
    const req: WorkerRequest = {
        kind: 'preview', seq: 1, wantedLod: 99,
        species: a.settings.species, preset: a.settings.preset, seed: a.settings.seed, changes: { ...a.settings.changes },
    };
    w.postMessage(req);
}

function showA(): void {
    if (!ab?.a.build) { renderAb(); return; }
    preview.setKept(ab.a.build, ab.a.built, picturesFor(abPicTree(ab.a)), ab.a.label);
    preview.setAbMode(ab.layout === 'split');
    takePendingShot();
    renderAb();
}

/** After a reload, a link or compare(): the camera shot, once both trees stand. */
function takePendingShot(): void {
    if (!ab?.shotPending || !ab.a.build || !build || workerPreviewBusy || queuedPreview || pending) return;
    ab.shotPending = false;
    preview.abShot(ab.shot);
}

/** Starts a comparison from settings (a reload, a link, compare()); A is built on its own worker. */
function beginAb(link: AbLink): void {
    abWorker?.terminate();
    abWorker = null;
    const a: AbTree = {
        settings: link.a, params: paramsOf(link.a), picks: speciesPicks(link.a.species), custom: null,
        label: link.labelA || titleOf(link.a), build: null, built: null,
    };
    ab = { a, labelB: link.labelB ?? '', layout: link.layout, shot: isAbShot(link.shot) ? link.shot : 'full', shotPending: true };
    compare5On = false;
    preview.setComparisonRow(null);
    buildA(a);
    renderAb();
    saveAb();
}

/** Freezes the active tree as A ("Freeze as A", and "Make B the reference" once A exists). */
function freezeA(): void {
    if (!build) return;
    const a = snapshotB();
    const partial = lodsPendingSeq !== null;
    if (ab) {
        ab.a = a;
        ab.labelB = '';
        ab.shotPending = false;
    } else {
        ab = { a, labelB: '', layout: 'split', shot: 'full', shotPending: false };
        if (compare5On) {
            compare5On = false;
            refreshCompare5();
        }
    }
    abWorker?.terminate();
    abWorker = null;
    showA();
    preview.frame();
    // B's lower levels of detail were still on their way: A gets a full build of its own.
    if (partial) buildA(a);
    writeHash();
    saveAb();
}

function swapAb(): void {
    if (!ab?.a.build || !ab.a.built || !build) return;
    const old = ab.a;
    ab.a = snapshotB();
    ab.labelB = old.label === titleOf(old.settings) ? '' : old.label;
    ab.shotPending = false;
    showA();
    applySettings(old.settings);
    custom = old.custom;
    picks = { bark: { ...old.picks.bark }, leaves: { ...old.picks.leaves } };
    recomputeParams();
    // Show A's build as B at once; the rebuild that follows makes the same tree.
    build = old.build;
    lastBuilt = old.built;
    previewPictures();
    preview.setTree(old.build!, old.built!, treeTitle());
    refreshAll();
    saveAb();
}

function dropAb(): void {
    abWorker?.terminate();
    abWorker = null;
    ab = null;
    preview.dropKept();
    preview.setAbMode(false);
    renderAb();
    writeHash();
    saveAb();
}

function setAbLayout(layout: AbLayout): void {
    if (!ab) return;
    ab.layout = layout;
    preview.setAbMode(layout === 'split');
    preview.frame();
    renderAb();
    writeHash();
    saveAb();
}

function setAbShot(shot: AbShot): void {
    if (!ab) return;
    ab.shot = shot;
    ab.shotPending = false;
    if (ab.layout !== 'split') setAbLayout('split');
    preview.abShot(shot);
    renderAb();
    writeHash();
    saveAb();
}

interface AbStat { label: string; a: number | null; b: number | null; digits: number; unit: string }
interface AbDiff { path: string; label: string; a: string; b: string }

/** A's and B's measures and counts. Triangles per level of detail come from the builds as drawn. */
function abStats(): AbStat[] {
    if (!ab) return [];
    const A = ab.a;
    const cards = CONIFERS.has(state.species) || CONIFERS.has(A.settings.species) ? 'Needle cards' : 'Leaf cards';
    const row = (label: string, a: number | undefined | null, b: number | undefined | null, digits = 0, unit = ''): AbStat =>
        ({ label, a: a ?? null, b: b ?? null, digits, unit });
    const out = [
        row('Height', A.built?.heightM, lastBuilt?.heightM, 2, 'm'),
        row('Crown width', A.built?.crownWidthM, lastBuilt?.crownWidthM, 2, 'm'),
        row('Branches from', A.built?.branchesFromM, lastBuilt?.branchesFromM, 2, 'm'),
        row('Lowest leaves', A.built?.lowestLeavesM, lastBuilt?.lowestLeavesM, 2, 'm'),
        row('Stem diameter', A.built ? A.built.stemDiameterM * 100 : null, lastBuilt ? lastBuilt.stemDiameterM * 100 : null, 1, 'cm'),
        row('Limbs', A.build?.counts.limbs, build?.counts.limbs),
        row('Side branches', A.build?.counts.sides, build?.counts.sides),
        row('Twigs', A.build?.counts.twigs, build?.counts.twigs),
        row(cards, A.build?.counts.cards, build?.counts.cards),
    ];
    const lods = Math.max(A.build?.lods.length ?? 0, build?.lods.length ?? 0);
    for (let i = 0; i < lods; i++) {
        const t = (b: TreeBuild | null | undefined): number | null => (b?.lods[i] ? triangles(b.lods[i]!) : null);
        out.push(row(`Triangles LOD${i}`, t(A.build), t(build)));
    }
    return out;
}

/** The settings in which A and B differ: species, preset, seed and every slider. */
function abDiff(): AbDiff[] {
    if (!ab) return [];
    const a = ab.a.settings, b = settings();
    const out: AbDiff[] = [];
    if (a.species !== b.species) out.push({ path: 'species', label: 'Species', a: species(a.species).name, b: species(b.species).name });
    if (a.preset !== b.preset) out.push({ path: 'preset', label: 'Preset', a: a.preset, b: b.preset });
    if (a.seed !== b.seed) out.push({ path: 'seed', label: 'Seed', a: String(a.seed), b: String(b.seed) });
    for (const g of TREE_CONTROL_GROUPS) for (const c of g.controls) {
        const va = readParam(ab.a.params, c.path), vb = readParam(state.params, c.path);
        if (Math.abs(va - vb) > 1e-9) {
            const u = unitFor(c.path);
            out.push({ path: c.path, label: `${g.title}: ${c.label}`, a: formatNum(va) + (u ? ` ${u}` : ''), b: formatNum(vb) + (u ? ` ${u}` : '') });
        }
    }
    return out;
}

const abShotBtns = AB_SHOTS.map(shot => {
    const b = el('button', { type: 'button', textContent: shot.label }) as HTMLButtonElement;
    b.dataset.shot = shot.id;
    b.onclick = () => setAbShot(shot.id);
    return b;
});
$('ab-shots').append(...abShotBtns);
const abLayoutBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#ab-layout button[data-layout]'));
for (const b of abLayoutBtns) b.onclick = () => setAbLayout(b.dataset.layout as AbLayout);

function fmtStat(v: number | null, digits: number, unit: string): string {
    if (v === null) return '…';
    const n = digits ? v.toFixed(digits) : Math.round(v).toLocaleString('en');
    return unit ? `${n} ${unit}` : n;
}

function renderAb(): void {
    const on = !!ab;
    chipKeep.textContent = on ? 'Make B the reference' : 'Freeze as A';
    chipKeep.title = on ? 'Freeze B as the new reference A' : 'Freeze this tree as the reference A';
    $('kept-card').hidden = !on;
    $('ab-layout').hidden = !on;
    $('ab-shots').hidden = !on;
    $('ab-copy').hidden = !on;
    $('ab-body').hidden = !on;
    $('ab-intro').hidden = on;
    $('ab-overlay').hidden = !(abSplitShown() && ab!.a.build);
    if (!ab) return;
    const a = ab.a;
    $('kept-label').textContent = a.error ? `A: ${a.label} (failed: ${a.error})` : a.build ? `A: ${a.label}` : `A: ${a.label} (building…)`;
    $('ab-tag-a').textContent = `A · ${a.label}`;
    $('ab-tag-b').textContent = `B · ${labelB()}`;
    for (const b of abLayoutBtns) setPressed(b, b.dataset.layout === ab.layout);
    for (const b of abShotBtns) setPressed(b, ab.layout === 'split' && b.dataset.shot === ab.shot);

    const head = el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'A'), el('th', {}, 'B'), el('th', {}, 'B − A')));
    const body = el('tbody', {}, ...abStats().map(r => {
        const delta = r.a !== null && r.b !== null ? r.b - r.a : null;
        const differs = delta !== null && Math.abs(delta) >= 0.5 * 10 ** -r.digits;
        const d = delta === null ? '' : !differs ? '=' : `${delta > 0 ? '+' : '−'}${fmtStat(Math.abs(delta), r.digits, r.unit)}`;
        return el('tr', { className: differs ? 'ab-changed' : '' },
            el('td', {}, r.label), el('td', {}, fmtStat(r.a, r.digits, r.unit)), el('td', {}, fmtStat(r.b, r.digits, r.unit)),
            el('td', { className: 'ab-delta' }, d));
    }));
    $('ab-stats').replaceChildren(el('caption', {}, 'Measures'), head, body);

    const diff = abDiff();
    $('ab-diff').replaceChildren(
        el('caption', {}, diff.length ? `${diff.length} setting${diff.length === 1 ? ' differs' : 's differ'}` : 'Same settings'),
        ...(diff.length ? [
            el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'A'), el('th', {}, 'B'))),
            el('tbody', {}, ...diff.map(d => el('tr', { className: 'ab-changed' }, el('td', { title: d.path }, d.label), el('td', {}, d.a), el('td', {}, d.b)))),
        ] : []));
}

chipKeep.onclick = () => freezeA();
$('btn-swap').onclick = () => swapAb();
$('btn-drop').onclick = () => dropAb();
const abCopy = $<HTMLButtonElement>('ab-copy');
abCopy.onclick = async () => {
    writeHash();
    try {
        await navigator.clipboard.writeText(location.href);
        abCopy.textContent = 'Copied';
    } catch {
        abCopy.textContent = 'Copy failed';
    }
    setTimeout(() => { abCopy.textContent = 'Copy link'; }, 1500);
};

// Keys sheet & UI scale
const keysSheet = $('keys-sheet');
const btnKeys = $<HTMLButtonElement>('btn-keys');
function setKeysSheet(open: boolean): void {
    keysSheet.hidden = !open;
    setPressed(btnKeys, open);
}
btnKeys.onclick = () => setKeysSheet(!!keysSheet.hidden);
$('keys-close').onclick = () => setKeysSheet(false);

const uiScaleBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#ui-scale-row button[data-scale]'));
function applyUiScale(scale: number): void {
    const s = Math.max(0.75, Math.min(1.75, scale));
    document.documentElement.style.setProperty('--ui-scale', String(s));
    for (const b of uiScaleBtns) b.classList.toggle('active', Math.abs(Number(b.dataset.scale) - s) < 0.03);
    try { localStorage.setItem(SCALE_UI_KEY, String(s)); } catch { /* ignore */ }
}
for (const b of uiScaleBtns) b.onclick = () => applyUiScale(Number(b.dataset.scale));
try {
    const savedScale = Number(localStorage.getItem(SCALE_UI_KEY));
    applyUiScale(Number.isFinite(savedScale) && savedScale > 0 ? savedScale : 1);
} catch { applyUiScale(1); }

// ---- Worker communication & unified loading state ---------------------------------------------------------------
const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
let previewSeq = 0;
let workerPreviewBusy = false;
let queuedPreview: WorkerRequest | null = null;
let queuedPreviewLabel = 'Building tree…';
let queuedPreviewImmediate = true;
let lodsPendingSeq: number | null = null;
let needsFrame = false;
let onExportReply: ((r: Extract<WorkerReply, { kind: 'export' }>) => void) | null = null;

type BusyKey = 'init' | 'export' | 'model' | 'share' | 'build' | 'lods' | 'textures';
const BUSY_PRIORITY: BusyKey[] = ['export', 'model', 'share', 'build', 'lods', 'textures', 'init'];
const busyTasks = new Map<BusyKey, { label: string; immediate: boolean }>();
let lastOkText = 'Ready';
let lastErrText: string | null = null;
let loaderTimer: ReturnType<typeof setTimeout> | null = null;

function spinnerEl(small = true): HTMLElement {
    const s = el('span', { className: small ? 'loader-spinner sm' : 'loader-spinner' });
    s.setAttribute('aria-hidden', 'true');
    return s;
}

function inlineLoader(text: string): HTMLElement {
    return el('span', { className: 'inline-loader' }, spinnerEl(true), el('span', {}, text));
}

function renderBusyIndicator(): void {
    let active: { label: string; immediate: boolean } | null = null;
    for (const k of BUSY_PRIORITY) {
        const entry = busyTasks.get(k);
        if (entry) { active = entry; break; }
    }

    const badge = $('build-state');
    const viewEl = $('view');
    const loaderEl = $('view-loader');
    const loaderTextEl = $('view-loader-text');

    if (active) {
        badge.classList.add('busy');
        badge.classList.remove('err');
        $('build-text').textContent = active.label;

        viewEl.classList.add('busy');
        viewEl.classList.toggle('initial', !build);
        loaderTextEl.textContent = active.label;
        loaderEl.setAttribute('aria-hidden', 'false');

        if (!build || active.immediate || loaderEl.classList.contains('visible')) {
            if (loaderTimer !== null) {
                clearTimeout(loaderTimer);
                loaderTimer = null;
            }
            loaderEl.classList.add('visible');
        } else if (loaderTimer === null) {
            loaderTimer = setTimeout(() => {
                loaderTimer = null;
                if (busyTasks.size > 0) loaderEl.classList.add('visible');
            }, 45);
        }
    } else {
        if (loaderTimer !== null) {
            clearTimeout(loaderTimer);
            loaderTimer = null;
        }
        viewEl.classList.remove('busy', 'initial');
        loaderEl.classList.remove('visible');
        loaderEl.setAttribute('aria-hidden', 'true');

        badge.classList.remove('busy');
        badge.classList.toggle('err', lastErrText !== null);
        $('build-text').textContent = lastErrText ?? lastOkText;
    }
}

function setBusyTask(key: BusyKey, label: string, immediate = true): void {
    busyTasks.set(key, { label, immediate });
    renderBusyIndicator();
}

function clearBusyTask(key: BusyKey): void {
    if (!busyTasks.delete(key)) return;
    renderBusyIndicator();
}

function setBuildOk(text: string): void {
    lastOkText = text;
    lastErrText = null;
    renderBusyIndicator();
}

function setBuildErr(text: string): void {
    lastErrText = text;
    renderBusyIndicator();
}

function handleTextureLoading(pendingCount: number): void {
    if (pendingCount > 0) {
        setBusyTask('textures', pendingCount > 1 ? `Loading textures (${pendingCount})…` : 'Loading texture…', true);
    } else {
        clearBusyTask('textures');
    }
}

function currentBuildLabel(): string {
    return hasAskedSize()
        ? 'Fitting to size…'
        : state.params.simulated?.profile
            ? 'Simulating tree…'
            : 'Building tree…';
}

// Seed gallery state
let galleryOpen = false;
let galleryStart = 1;
let galleryRunId = 0;
let galleryDoneCount = 0;
const galleryCells = new Map<number, HTMLElement>();
let galleryPool: Worker[] = [];
let galleryQueue: Extract<WorkerRequest, { kind: 'gallery-one' }>[] = [];

function setGalleryStatus(text: string, busy = false): void {
    const node = $('gallery-status');
    if (busy) node.replaceChildren(inlineLoader(text));
    else node.textContent = text;
}

function ensureGalleryPool(): Worker[] {
    if (galleryPool.length) return galleryPool;
    const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
    const count = Math.min(6, Math.max(2, cores - 1));
    galleryPool = Array.from({ length: count }, () => {
        const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<WorkerReply>) => {
            handleGalleryReply(e.data);
            const next = galleryQueue.shift();
            if (next && next.runId === galleryRunId && galleryOpen) w.postMessage(next);
        };
        w.onerror = () => {
            const next = galleryQueue.shift();
            if (next && next.runId === galleryRunId && galleryOpen) w.postMessage(next);
            else if (galleryOpen && galleryDoneCount < 12) setGalleryStatus(`Rendered ${galleryDoneCount} / 12`, false);
        };
        return w;
    });
    return galleryPool;
}

function handleGalleryReply(msg: WorkerReply): void {
    if (msg.kind !== 'gallery-item') return;
    if (msg.runId !== galleryRunId || !galleryOpen) return;
    galleryDoneCount++;
    const cell = galleryCells.get(msg.seed);
    if (cell) {
        const url = preview.renderThumb(msg.mesh, msg.heightM, 192);
        const thumb = cell.querySelector('.gallery-thumb')!;
        thumb.replaceChildren(el('img', { src: url, alt: `Seed ${msg.seed}` }));
        const dim = cell.querySelector('.gallery-dim')!;
        dim.textContent = `${msg.heightM.toFixed(1)}×${msg.crownWidthM.toFixed(1)}m`;
    }
    if (galleryDoneCount < 12) setGalleryStatus(`Rendering ${galleryDoneCount} / 12…`, true);
    else setGalleryStatus('Ready', false);
}

worker.onerror = (err) => {
    workerPreviewBusy = false;
    queuedPreview = null;
    lodsPendingSeq = null;
    clearBusyTask('build');
    clearBusyTask('lods');
    clearBusyTask('export');
    setExportBusy(false);
    setBuildErr('Worker error');
    $('stats').textContent = `worker error: ${err.message || 'unknown error'}`;
};

worker.onmessage = (e: MessageEvent<WorkerReply>) => {
    const msg = e.data;
    if (msg.kind === 'preview') {
        workerPreviewBusy = false;
        if (queuedPreview) {
            const next = queuedPreview;
            const nextLabel = queuedPreviewLabel;
            const nextImm = queuedPreviewImmediate;
            queuedPreview = null;
            workerPreviewBusy = true;
            setBusyTask('build', nextLabel, nextImm);
            worker.postMessage(next);
        }
        if (!msg.ok) {
            if (!workerPreviewBusy && !queuedPreview) clearBusyTask('build');
            lodsPendingSeq = null;
            clearBusyTask('lods');
            setBuildErr('Build failed');
            $('stats').textContent = `failed: ${msg.error}`;
            return;
        }
        if (msg.seq !== previewSeq && (workerPreviewBusy || queuedPreview)) return;

        build = msg.build;
        lastBuilt = msg.built;
        lastFit = msg.fit;
        lastMs = msg.ms;

        // Sync fitted values into fittedMap and state.params without overwriting handChanges
        fittedMap.clear();
        if (msg.fit) {
            for (const d of msg.fit.derived) {
                if (!(d.path in handChanges)) fittedMap.set(d.path, d.value);
            }
        }
        recomputeParams();
        refreshSliderValuesAndHighlights();
        refreshSizeSection();

        // Populate LOD dropdown options if count changed
        syncLodOptions(msg.lodCount ?? build.lods.length);
        previewPictures();
        preview.setTree(build, lastBuilt, treeTitle());
        preview.setDetail(state.lod);

        if (needsFrame) {
            needsFrame = false;
            preview.frame();
        }
        if (!workerPreviewBusy && !queuedPreview) {
            clearBusyTask('build');
            setBuildOk(`Built in ${msg.ms.total} ms`);
            if (msg.partial) {
                lodsPendingSeq = msg.seq;
                if (state.lod > 0 && state.lod >= build.lods.length) {
                    setBusyTask('lods', `Building LOD ${state.lod}…`, true);
                } else {
                    clearBusyTask('lods');
                }
            } else {
                lodsPendingSeq = null;
                clearBusyTask('lods');
            }
        }
        $('size-text').textContent = `${lastBuilt.heightM.toFixed(1)} m tall · crown ${lastBuilt.crownWidthM.toFixed(1)} m`;
        renderStatusBar();
        renderDetails();
        updateExportSummary();
        writeHash();
        save();
        renderAb();
        takePendingShot();
        return;
    }

    if (msg.kind === 'preview-lods') {
        if (msg.seq !== previewSeq || !lastBuilt) return;
        lodsPendingSeq = null;
        clearBusyTask('lods');
        build = msg.build;
        syncLodOptions(build.lods.length);
        preview.setTree(build, lastBuilt, treeTitle());
        preview.setDetail(state.lod);
        renderStatusBar();
        renderDetails();
        updateExportSummary();
        renderAb();
        return;
    }

    if (msg.kind === 'gallery-item') {
        handleGalleryReply(msg);
        return;
    }

    if (msg.kind === 'gallery-done') {
        if (msg.runId !== galleryRunId) return;
        setGalleryStatus('Ready', false);
        return;
    }

    onExportReply?.(msg);
};

function syncLodOptions(count: number): void {
    const wanted = count + 1; // Auto + count LODs
    if (lodSel.options.length === wanted) return;
    lodSel.replaceChildren(new Option('Auto LOD', '-1'));
    for (let i = 0; i < count; i++) lodSel.add(new Option(`LOD ${i}`, String(i)));
    if (state.lod >= count) state.lod = -1;
    lodSel.value = String(state.lod);
}

function rebuild(immediate = true): void {
    const sp = species(state.species);
    const { size, variation, normalScale, parallax } = state.params.bark;
    const barkFlags = document.getElementById('bark-flags');
    if (barkFlags) {
        barkFlags.textContent = (sp.materials.barkTileM ? `--bark-size ${size} --bark-variation ${variation} ` : '')
            + `--bark-relief ${normalScale} --bark-parallax ${parallax}`;
    }
    previewPictures();
    lodsPendingSeq = null;
    clearBusyTask('lods');
    const req: WorkerRequest = {
        kind: 'preview',
        seq: ++previewSeq,
        wantedLod: state.lod,
        species: state.species,
        preset: state.preset,
        seed: state.seed,
        changes: { ...handChanges },
        size: hasAskedSize() ? { ...askedSize } : undefined,
    };
    const busyLabel = currentBuildLabel();
    setBusyTask('build', busyLabel, immediate);
    if (workerPreviewBusy) {
        queuedPreview = req;
        queuedPreviewLabel = busyLabel;
        queuedPreviewImmediate = immediate;
    } else {
        workerPreviewBusy = true;
        worker.postMessage(req);
    }
}

let pending = false;
let pendingImmediate = false;
function changed(cancelGallery = true, immediate = true): void {
    if (cancelGallery && galleryOpen) cancelActiveGallery('The tree changed. Earlier or Next draws them again.');
    writeHash();
    save();
    renderModels();
    pendingImmediate = pendingImmediate || immediate;
    setBusyTask('build', currentBuildLabel(), pendingImmediate);
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
        const imm = pendingImmediate;
        pending = false;
        pendingImmediate = false;
        rebuild(imm);
    });
}

// ---- Compare tray: seeds side by side, a kept tree, needle densities --------------------------------------------
type TrayMode = 'seeds' | 'kept' | 'needles';
const TRAY_KEY = 'treelab.compare';
const tray = $('compare-tray');
const btnCompare = $<HTMLButtonElement>('btn-compare');
const trayTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tray-modes button[data-mode]'));
let trayOpen = false;
let trayMode: TrayMode = (() => {
    try { const m = localStorage.getItem(TRAY_KEY); return m === 'kept' || m === 'needles' ? m : 'seeds'; } catch { return 'seeds'; }
})();

function setTray(open: boolean, mode: TrayMode = trayMode): void {
    if (mode === 'needles' && $('tab-needles').hidden) mode = 'seeds';
    trayOpen = open;
    trayMode = mode;
    tray.hidden = !open;
    setPressed(btnCompare, open);
    for (const b of trayTabs) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    for (const p of tray.querySelectorAll<HTMLElement>('.tray-pane')) p.hidden = p.dataset.pane !== mode;
    for (const t of tray.querySelectorAll<HTMLElement>('.tray-tools')) t.hidden = t.dataset.for !== mode;
    const wantGallery = open && mode === 'seeds';
    if (wantGallery && !galleryOpen) { galleryOpen = true; runGallery(state.seed); }
    else if (!wantGallery && galleryOpen) { galleryOpen = false; cancelActiveGallery(); }
    try { localStorage.setItem(TRAY_KEY, mode); } catch { /* ignore */ }
}
btnCompare.onclick = () => setTray(!trayOpen);
for (const b of trayTabs) b.onclick = () => setTray(true, b.dataset.mode as TrayMode);

function cancelActiveGallery(note?: string): void {
    galleryQueue = [];
    galleryRunId++;
    if (note) setGalleryStatus(note, false);
}

function highlightGalleryActive(): void {
    for (const [s, cell] of galleryCells) cell.classList.toggle('active', s === state.seed);
}

function runGallery(fromSeed: number): void {
    galleryStart = Math.max(1, Math.floor(fromSeed));
    galleryRunId++;
    galleryDoneCount = 0;
    galleryCells.clear();
    $('gallery-title').textContent = `Seeds ${galleryStart}–${galleryStart + 11}`;
    setGalleryStatus('Rendering 0 / 12…', true);
    const grid = $('gallery-cells');
    grid.replaceChildren();
    for (let i = 0; i < 12; i++) {
        const s = galleryStart + i;
        const cell = el('button', {
            type: 'button',
            className: `gallery-cell${s === state.seed ? ' active' : ''}`,
            title: `Use seed ${s}`,
        },
            el('div', { className: 'gallery-thumb' }, spinnerEl(true)),
            el('div', { className: 'gallery-meta' },
                el('span', { className: 'gallery-seed' }, `#${s}`),
                el('span', { className: 'gallery-dim' }, ''),
            ),
        );
        cell.onclick = () => {
            state.seed = s;
            seedIn.value = String(s);
            highlightGalleryActive();
            changed(false);
        };
        grid.appendChild(cell);
        galleryCells.set(s, cell);
    }
    const runId = galleryRunId;
    const size = hasAskedSize() ? { ...askedSize } : undefined;
    const changes = { ...handChanges };
    galleryQueue = Array.from({ length: 12 }, (_, i): Extract<WorkerRequest, { kind: 'gallery-one' }> => ({
        kind: 'gallery-one',
        runId,
        index: i,
        species: state.species,
        preset: state.preset,
        seed: galleryStart + i,
        changes,
        size,
    }));
    for (const w of ensureGalleryPool()) {
        const next = galleryQueue.shift();
        if (next) w.postMessage(next);
    }
}

$('gallery-close').onclick = () => setTray(false);
$('gallery-earlier').onclick = () => runGallery(Math.max(1, galleryStart - 12));
$('gallery-next').onclick = () => runGallery(galleryStart + 12);

// ---- Size first section -----------------------------------------------------------------------------------------
const SIZE_META: { key: SizeKey; label: string; min: number; max: number; step: number }[] = [
    { key: 'heightM', label: 'Height', min: 1, max: 35, step: 0.5 },
    { key: 'crownWidthM', label: 'Crown width', min: 1, max: 30, step: 0.5 },
    { key: 'branchesFromM', label: 'Branches from', min: 0, max: 20, step: 0.2 },
];

interface SizeRowEls {
    key: SizeKey;
    row: HTMLElement;
    range: HTMLInputElement;
    num: HTMLInputElement;
    clear: HTMLButtonElement;
}
const sizeRowEls: SizeRowEls[] = [];

for (const meta of SIZE_META) {
    const { row, range, num, resetBtn: clear } = sliderRow({
        label: meta.label, min: meta.min, max: meta.max, step: meta.step, unit: 'm', className: 'size-row',
        resetText: '×', resetTitle: `Clear the asked ${meta.label.toLowerCase()}`,
    });
    num.dataset.size = meta.key;

    const commit = (v: number, immediate: boolean) => {
        if (!Number.isFinite(v)) return;
        const clamped = Math.max(meta.min, Math.min(meta.max, v));
        askedSize[meta.key] = clamped;
        setRange(range, clamped);
        num.value = formatNum(clamped);
        refreshSizeSection();
        changed(true, immediate);
    };
    range.oninput = () => commit(Number(range.value), false);
    num.onchange = () => commit(Number(num.value), true);
    clear.onclick = () => {
        delete askedSize[meta.key];
        if (!hasAskedSize()) { fittedMap.clear(); lastFit = null; recomputeParams(); }
        refreshSizeSection();
        refreshSliderValuesAndHighlights();
        changed();
    };

    $('size-rows').appendChild(row);
    sizeRowEls.push({ key: meta.key, row, range, num, clear });
}

$('size-clear-all').onclick = () => {
    askedSize = {};
    fittedMap.clear();
    lastFit = null;
    recomputeParams();
    refreshSizeSection();
    refreshSliderValuesAndHighlights();
    changed();
};

function refreshSizeSection(): void {
    const anyAsked = hasAskedSize();
    $('size-clear-all').hidden = !anyAsked;
    for (const s of sizeRowEls) {
        const asked = askedSize[s.key];
        const isAsked = asked !== undefined;
        s.row.classList.toggle('asked', isAsked);
        s.clear.hidden = !isAsked;
        const display = isAsked ? asked : (lastBuilt ? lastBuilt[s.key] : 0);
        if (document.activeElement !== s.range) setRange(s.range, Number(display.toFixed(2)));
        if (document.activeElement !== s.num) s.num.value = Number(display.toFixed(1)).toString();
    }

    const summary = $('fit-summary');
    if (!anyAsked || !lastFit) {
        summary.hidden = true;
        summary.replaceChildren();
        return;
    }
    summary.hidden = false;
    summary.replaceChildren(...lastFit.rows.filter(r => r.given).map(r => {
        const tag = r.pinned ? el('span', { className: 'fit-tag pinned', title: 'A slider you set holds this size' }, 'pinned')
            : r.atLimit ? el('span', { className: 'fit-tag limit', title: 'A slider reached its end before the size' }, 'at limit')
            : el('span', { className: 'fit-tag fitted' }, 'fitted');
        return el('div', { className: 'fit-line' },
            el('span', {}, r.label),
            el('span', { className: 'fit-vals' }, `${r.asked.toFixed(1)} → ${r.built.toFixed(1)} ${r.unit}`),
            tag,
        );
    }));
}

// ---- Slider groups (accordion), bark card, colour card, search and "Changed only" --------------------------------
const speciesSel = $<HTMLSelectElement>('species');
const presetSel = $<HTMLSelectElement>('preset');
const seedIn = $<HTMLInputElement>('seed');
for (const [id, sp] of Object.entries(SPECIES)) speciesSel.add(new Option(sp.name, id));

const leafWord = (): 'Needle' | 'Leaf' => CONIFERS.has(state.species) ? 'Needle' : 'Leaf';
const pathsOf = (title: string): string[] => TREE_CONTROL_GROUPS.find(g => g.title === title)?.controls.map(c => c.path) ?? [];
const CONTROL_BY_PATH = new Map(TREE_CONTROL_GROUPS.flatMap(g => g.controls.map(c => [c.path, c] as const)));
const BARK_PATHS = pathsOf('Bark');

/** The app's own grouping of the controls; the package's groups stay as they are for the worker and the scripts. */
interface AppGroup {
    id: string;
    title: () => string;
    paths: string[];
    /** The group does nothing for this tree: its header says Off. */
    off?: () => boolean;
    /** The group does not apply to this tree at all. */
    gone?: () => boolean;
}
const APP_GROUPS: AppGroup[] = [
    { id: 'stem', title: () => 'Stem and crown', paths: pathsOf('Stem and crown') },
    { id: 'root-flare', title: () => 'Root flare', paths: pathsOf('Root flare'), gone: () => state.params.foot.lobes <= 0 },
    { id: 'limbs', title: () => 'Main limbs', paths: pathsOf('Main limbs') },
    { id: 'sides', title: () => 'Side branches', paths: pathsOf('Side branches') },
    { id: 'twigs', title: () => 'Twigs', paths: ['twigs.perM', 'twigs.lengthMinM', 'twigs.lengthMaxM'] },
    {
        id: 'tufts', title: () => `${leafWord()} tufts`,
        paths: ['needles.sizeM', 'needles.upward', 'needles.scatter', 'needles.crossed', 'needles.tuftRound', 'needles.shrinkTop',
            'needles.outward', 'needles.innerShade', 'needles.twigTip', 'needles.twigMid', 'needles.sideTip', 'needles.limbTip'],
    },
    {
        id: 'ball', title: () => 'Ball crown',
        paths: ['needles.ball', 'needles.ballHeight', 'needles.ballBumps', 'needles.shell', 'needles.shingle', 'needles.lobe'],
        off: () => readParam(state.params, 'needles.ball') <= 0,
    },
    {
        id: 'hang', title: () => 'Hanging strands',
        paths: ['needles.alongPerM', 'needles.hangTaper', 'needles.hangReach', 'needles.hangDrop'],
        off: () => readParam(state.params, 'needles.alongPerM') <= 0,
    },
];
{
    // A control the package adds later and this list does not name still gets a row.
    const placed = new Set([...APP_GROUPS.flatMap(g => g.paths), ...BARK_PATHS]);
    const rest = [...CONTROL_BY_PATH.keys()].filter(p => !placed.has(p));
    if (rest.length) APP_GROUPS.push({ id: 'other', title: () => 'Other', paths: rest });
}

interface SliderEntry extends RowEls {
    control: TreeControl;
}
interface GroupEntry {
    def: AppGroup;
    box: HTMLDetailsElement;
    titleEl: HTMLElement;
    offEl: HTMLElement;
    badge: HTMLElement;
    resetBtn: HTMLButtonElement;
    items: SliderEntry[];
}

const sliders: SliderEntry[] = [];
const groups: GroupEntry[] = [];
const barkItems: SliderEntry[] = [];

function isMaterialOnlyControl(path: string): boolean {
    if (path === 'bark.normalScale') return true;
    if (path === 'bark.parallax') {
        const sp = species(state.species);
        return !!(state.params.bark.tileM || sp.materials.barkTileM);
    }
    return false;
}

function updateMaterialOnly(): void {
    const sp = species(state.species);
    const { size, variation, normalScale, parallax } = state.params.bark;
    const barkFlags = document.getElementById('bark-flags');
    if (barkFlags) {
        barkFlags.textContent = (sp.materials.barkTileM ? `--bark-size ${size} --bark-variation ${variation} ` : '')
            + `--bark-relief ${normalScale} --bark-parallax ${parallax}`;
    }
    previewPictures();
    writeHash();
    save();
    renderModels();
}

function controlRow(c: TreeControl): SliderEntry {
    const r = sliderRow({ label: c.label, hint: c.hint, min: c.min, max: c.max, step: c.step, unit: unitFor(c.path), resetTitle: `Reset ${c.label}` });
    r.range.dataset.param = c.path;
    r.row.dataset.path = c.path;
    const onUserChange = (raw: number, immediate: boolean) => {
        if (!Number.isFinite(raw)) return;
        const v = Math.max(c.min, Math.min(c.max, raw));
        const base = readParam(presetParams(state.species, state.preset), c.path);
        if (Math.abs(v - base) < 1e-9) delete handChanges[c.path];
        else handChanges[c.path] = v;
        fittedMap.delete(c.path);
        recomputeParams();
        setRange(r.range, v);
        if (document.activeElement !== r.num) r.num.value = formatNum(v);
        refreshSliderValuesAndHighlights();
        if (isMaterialOnlyControl(c.path)) updateMaterialOnly();
        else changed(true, immediate);
    };
    r.range.oninput = () => onUserChange(Number(r.range.value), false);
    r.num.onchange = () => onUserChange(Number(r.num.value), true);
    r.resetBtn.onclick = () => {
        delete handChanges[c.path];
        recomputeParams();
        refreshSliderValuesAndHighlights();
        if (isMaterialOnlyControl(c.path)) updateMaterialOnly();
        else changed();
    };
    const entry: SliderEntry = { control: c, ...r };
    sliders.push(entry);
    return entry;
}

function resetEntries(items: SliderEntry[]): void {
    for (const item of items) delete handChanges[item.control.path];
    recomputeParams();
    refreshSliderValuesAndHighlights();
    changed();
}

let lastOpenGroup = 'stem';
for (const def of APP_GROUPS) {
    const titleEl = el('span', { className: 'group-title' }, def.title());
    const offEl = el('span', { className: 'group-off', hidden: true, title: 'Does nothing for this tree until its first slider is above 0' }, 'Off');
    const badge = el('span', { className: 'badge', hidden: true });
    const resetBtn = el('button', { type: 'button', className: 'link-btn', hidden: true }, 'Reset') as HTMLButtonElement;
    const summary = el('summary', {},
        titleEl, el('span', { className: 'group-count' }, String(def.paths.length)), offEl, el('span', { className: 'group-spacer' }), badge, resetBtn);
    const body = el('div', { className: 'group-body' });
    const box = el('details', { className: 'group' }, summary, body) as HTMLDetailsElement;
    box.dataset.group = def.id;
    if (def.id === 'root-flare') box.id = 'root-flare';
    if (def.id === lastOpenGroup) box.open = true;

    const items = def.paths.map(p => CONTROL_BY_PATH.get(p)).filter((c): c is TreeControl => !!c).map(controlRow);
    for (const item of items) body.appendChild(item.row);
    resetBtn.onclick = e => { e.preventDefault(); e.stopPropagation(); resetEntries(items); };
    // One group open at a time, except while a search or "Changed only" shows the hits of several.
    box.addEventListener('toggle', () => {
        if (!box.open || filtering()) return;
        lastOpenGroup = def.id;
        for (const g of groups) if (g.box !== box) g.box.open = false;
    });
    $('sliders').appendChild(box);
    groups.push({ def, box, titleEl, offEl, badge, resetBtn, items });
}
const slidersEmpty = el('div', { className: 'empty-note', hidden: true });
$('sliders').appendChild(slidersEmpty);

// Bark lives in the Look tab beside the pictures it scales.
for (const p of BARK_PATHS) {
    const c = CONTROL_BY_PATH.get(p);
    if (!c) continue;
    const item = controlRow(c);
    barkItems.push(item);
    $('bark-rows').appendChild(item.row);
}
$('bark-rows').append(
    el('small', { className: 'bark-note' }, 'Size and variation need tiling bark. Judge relief and parallax in Unity HDRP or Godot.'),
    el('code', { id: 'bark-flags', title: 'The same bark as lab-app flags' }),
);
$<HTMLButtonElement>('bark-reset').onclick = () => resetEntries(barkItems);

/** Touched (by hand) and fitted (to an asked size) state of one row; also writes its values. */
function syncEntry(s: SliderEntry, base: ReturnType<typeof presetParams>, hasTile: boolean): { touched: boolean; fitted: boolean } {
    const p = s.control.path;
    const v = readParam(state.params, p);
    const touched = p in handChanges && Math.abs(handChanges[p]! - readParam(base, p)) > 1e-9;
    const fitted = !touched && fittedMap.has(p) && Math.abs(fittedMap.get(p)! - readParam(base, p)) > 1e-9;
    if (document.activeElement !== s.range) setRange(s.range, v);
    if (document.activeElement !== s.num) s.num.value = formatNum(v);
    s.row.classList.toggle('touched', touched);
    s.row.classList.toggle('fitted', fitted);
    s.resetBtn.hidden = !touched;
    const disabled = (p === 'bark.size' || p === 'bark.variation') && !hasTile;
    s.range.disabled = disabled;
    s.num.disabled = disabled;
    s.row.classList.toggle('disabled', disabled);
    return { touched, fitted };
}

function setBadge(badge: HTMLElement, touched: number, fitted: number): void {
    const total = touched + fitted;
    badge.hidden = total === 0;
    badge.textContent = String(total);
    badge.classList.toggle('fitted-only', touched === 0 && fitted > 0);
    badge.title = [touched ? `${touched} changed by you` : '', fitted ? `${fitted} fitted to size` : ''].filter(Boolean).join(', ');
}

function refreshSliderValuesAndHighlights(): void {
    const base = presetParams(state.species, state.preset);
    const hasTile = !!species(state.species).materials.barkTileM;
    let changedRows = 0;

    for (const g of groups) {
        let touched = 0, fitted = 0;
        for (const s of g.items) {
            const st = syncEntry(s, base, hasTile);
            if (st.touched) touched++;
            if (st.fitted) fitted++;
        }
        g.titleEl.textContent = g.def.title();
        g.offEl.hidden = !g.def.off?.();
        g.box.classList.toggle('off', !g.offEl.hidden);
        setBadge(g.badge, touched, fitted);
        g.resetBtn.hidden = touched === 0;
        g.resetBtn.title = `Reset ${g.def.title()}`;
        changedRows += touched + fitted;
    }
    let barkTouched = 0, barkFitted = 0;
    for (const s of barkItems) {
        const st = syncEntry(s, base, hasTile);
        if (st.touched) barkTouched++;
        if (st.fitted) barkFitted++;
    }
    setBadge($('bark-badge'), barkTouched, barkFitted);
    $('bark-reset').hidden = barkTouched === 0;
    $('changed-count').textContent = String(changedRows);
    applySliderSearch();
}

// ---- Live texture colour (HSL) for leaves and bark, as GPU uniforms ---------------------------------------------
type HslPart = 'leaves' | 'bark';
type HslChannel = 'hueDeg' | 'satPct' | 'lightPct';
const texHsl: Record<HslPart, TextureHsl> = {
    leaves: { hueDeg: 0, satPct: 0, lightPct: 0 },
    bark: { hueDeg: 0, satPct: 0, lightPct: 0 },
};

interface HslSliderEntry extends RowEls {
    part: HslPart;
    channel: HslChannel;
    name: string;
}
const hslEntries: HslSliderEntry[] = [];
const hslBadge = $('hsl-badge');
const hslResetAll = $<HTMLButtonElement>('hsl-reset-all');
const hslSubheads: Partial<Record<HslPart, HTMLElement>> = {};

function syncHslUi(): void {
    let touched = 0;
    for (const e of hslEntries) {
        const v = texHsl[e.part][e.channel];
        const isTouched = Math.abs(v) > 1e-6;
        if (isTouched) touched++;
        if (document.activeElement !== e.range) setRange(e.range, v);
        if (document.activeElement !== e.num) e.num.value = String(v);
        e.row.classList.toggle('touched', isTouched);
        e.resetBtn.hidden = !isTouched;
    }
    hslBadge.hidden = touched === 0;
    hslBadge.textContent = String(touched);
    hslResetAll.hidden = touched === 0;
    const leaves = hslSubheads.leaves;
    if (leaves) leaves.textContent = CONIFERS.has(state.species) ? 'Needles' : 'Leaves';
}

const HSL_CHANNELS: { key: HslChannel; label: string; min: number; max: number; unit: string }[] = [
    { key: 'hueDeg', label: 'Hue', min: -180, max: 180, unit: '°' },
    { key: 'satPct', label: 'Saturation', min: -100, max: 100, unit: '%' },
    { key: 'lightPct', label: 'Lightness', min: -75, max: 75, unit: '%' },
];

for (const part of ['leaves', 'bark'] as const) {
    const head = el('div', { className: 'hsl-subhead' }, part === 'bark' ? 'Bark' : 'Leaves');
    hslSubheads[part] = head;
    $('hsl-rows').appendChild(head);
    for (const ch of HSL_CHANNELS) {
        const partName = part === 'bark' ? 'bark' : 'leaves';
        const r = sliderRow({ label: ch.label, min: ch.min, max: ch.max, step: 1, unit: ch.unit, resetTitle: `Reset ${partName} ${ch.label.toLowerCase()}` });
        r.range.dataset.hsl = `${part}.${ch.key}`;
        const commit = (raw: number) => {
            if (!Number.isFinite(raw)) return;
            const v = Math.round(Math.max(ch.min, Math.min(ch.max, raw)));
            texHsl[part][ch.key] = v;
            preview.setTextureHsl(part, texHsl[part]);
            syncHslUi();
        };
        r.range.oninput = () => commit(Number(r.range.value));
        r.num.onchange = () => commit(Number(r.num.value));
        r.resetBtn.onclick = () => commit(0);
        $('hsl-rows').appendChild(r.row);
        hslEntries.push({ part, channel: ch.key, name: `${part === 'bark' ? 'Bark' : 'Leaves'} ${ch.label.toLowerCase()}`, ...r });
    }
}
syncHslUi();

hslResetAll.onclick = () => {
    texHsl.leaves = { hueDeg: 0, satPct: 0, lightPct: 0 };
    texHsl.bark = { hueDeg: 0, satPct: 0, lightPct: 0 };
    preview.setTextureHsl('leaves', texHsl.leaves);
    preview.setTextureHsl('bark', texHsl.bark);
    syncHslUi();
};

// ---- Search and "Changed only" over the Shape tab ---------------------------------------------------------------
const searchIn = $<HTMLInputElement>('slider-search');
const searchClear = $<HTMLButtonElement>('slider-search-clear');
const changedOnlyBtn = $<HTMLButtonElement>('changed-only');
let changedOnly = false;
let wasFiltering = false;

const searchQuery = (): string => searchIn.value.trim().toLowerCase();
const filtering = (): boolean => !!searchQuery() || changedOnly;
const controlMatches = (c: TreeControl, q: string): boolean =>
    c.label.toLowerCase().includes(q) || c.path.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q);

function applySliderSearch(): void {
    const q = searchQuery();
    searchClear.hidden = !q;
    const nowFiltering = filtering();
    let shown = 0;
    for (const g of groups) {
        if (g.def.gone?.()) { g.box.hidden = true; continue; }
        const groupMatches = !!q && g.def.title().toLowerCase().includes(q);
        let hits = 0;
        for (const s of g.items) {
            const textHit = !q || groupMatches || controlMatches(s.control, q);
            const changeHit = !changedOnly || s.row.classList.contains('touched') || s.row.classList.contains('fitted');
            s.row.hidden = !(textHit && changeHit);
            if (!s.row.hidden) hits++;
        }
        g.box.hidden = nowFiltering && hits === 0;
        if (nowFiltering && hits > 0) g.box.open = true;
        shown += hits;
    }
    if (!nowFiltering && wasFiltering) {
        for (const g of groups) g.box.open = g.def.id === lastOpenGroup;
    }
    wasFiltering = nowFiltering;

    slidersEmpty.hidden = !nowFiltering || shown > 0;
    slidersEmpty.textContent = changedOnly && !q ? 'No slider differs from the preset.' : 'No slider matches.';
    const sizeHit = !q || SIZE_META.some(m => m.label.toLowerCase().includes(q)) || 'size'.includes(q);
    $('size-card').hidden = (changedOnly && !hasAskedSize()) || !sizeHit;

    // Hits in the Look tab are named here, with a way there.
    const elsewhere = $('search-elsewhere');
    const lookHits = q ? [
        ...barkItems.filter(s => controlMatches(s.control, q) || 'bark'.includes(q)).map(s => `Bark ${s.control.label.toLowerCase()}`),
        ...hslEntries.filter(e => e.name.toLowerCase().includes(q) || 'colour color'.includes(q)).map(e => e.name),
    ] : [];
    elsewhere.hidden = lookHits.length === 0;
    if (lookHits.length) {
        const go = el('button', { type: 'button', className: 'link-btn' }, 'Show') as HTMLButtonElement;
        go.onclick = () => showTab('look');
        elsewhere.replaceChildren(`In the Look tab: ${lookHits.slice(0, 4).join(', ')}${lookHits.length > 4 ? ` and ${lookHits.length - 4} more` : ''}. `, go);
    }
}
searchIn.oninput = applySliderSearch;
searchIn.onkeydown = e => { if (e.key === 'Escape' && searchIn.value) { e.stopPropagation(); searchIn.value = ''; applySliderSearch(); } };
searchClear.onclick = () => { searchIn.value = ''; applySliderSearch(); searchIn.focus(); };
changedOnlyBtn.onclick = () => {
    changedOnly = !changedOnly;
    setPressed(changedOnlyBtn, changedOnly);
    applySliderSearch();
};

// ---- Panel tabs -------------------------------------------------------------------------------------------------
type PanelTab = 'shape' | 'look' | 'library';
const TAB_KEY = 'treelab.tab';
const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#panel .tabs button[data-tab]'));
function showTab(name: PanelTab): void {
    for (const b of tabBtns) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    for (const pane of document.querySelectorAll<HTMLElement>('#panel > .tab-pane')) pane.hidden = pane.dataset.pane !== name;
    try { localStorage.setItem(TAB_KEY, name); } catch { /* ignore */ }
}
for (const b of tabBtns) b.onclick = () => showTab(b.dataset.tab as PanelTab);
try {
    const savedTab = localStorage.getItem(TAB_KEY);
    showTab(savedTab === 'look' || savedTab === 'library' ? savedTab : 'shape');
} catch { showTab('shape'); }

function refreshTreePanel(): void {
    speciesSel.value = state.species;
    // Preset ids are lower-case with hyphens ("full-high"); the menu shows them as "Full high".
    const presetName = (id: string) => (id.charAt(0).toUpperCase() + id.slice(1)).replace(/-/g, ' ');
    presetSel.replaceChildren(...Object.keys(species(state.species).presets).map(p => new Option(presetName(p), p)));
    presetSel.value = state.preset;
    seedIn.value = String(state.seed);
    lodSel.value = String(state.lod);
    refreshSliderValuesAndHighlights();
    syncHslUi();
    refreshSizeSection();
    applySliderSearch();
    highlightGalleryActive();
}

speciesSel.onchange = () => {
    state.species = speciesSel.value;
    state.preset = Object.keys(species(state.species).presets)[0]!;
    handChanges = {};
    askedSize = {};
    fittedMap.clear();
    lastFit = null;
    recomputeParams();
    custom = null;
    $<HTMLInputElement>('profile-file').value = '';
    picks = speciesPicks();
    refreshAll();
    frameTree();
};
presetSel.onchange = () => {
    state.preset = presetSel.value;
    handChanges = {};
    askedSize = {};
    fittedMap.clear();
    lastFit = null;
    recomputeParams();
    previewPictures();
    refreshTreePanel();
    changed();
    frameTree();
};
seedIn.oninput = () => {
    state.seed = Math.max(1, Math.floor(Number(seedIn.value) || 1));
    highlightGalleryActive();
    changed(false);
};
function stepSeed(by: number): void {
    state.seed = Math.max(1, state.seed + by);
    seedIn.value = String(state.seed);
    highlightGalleryActive();
    changed(false);
}
$('another').onclick = () => stepSeed(1);
$('seed-prev').onclick = () => stepSeed(-1);
$('reset').onclick = () => {
    handChanges = {};
    askedSize = {};
    fittedMap.clear();
    lastFit = null;
    recomputeParams();
    refreshTreePanel();
    changed();
};
$('copy-link').onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); $('link-status').textContent = 'Link copied'; }
    catch { $('link-status').textContent = 'Copy the address bar'; }
    setTimeout(() => { $('link-status').textContent = ''; }, 1800);
};

function frameTree(): void { needsFrame = true; }

// ---- Status bar (LOD triangle bars, Budget, Details popover) ----------------------------------------------------
const budgetInput = $<HTMLInputElement>('budget-input');
try {
    const savedBudget = Number(localStorage.getItem(BUDGET_KEY));
    if (Number.isFinite(savedBudget) && savedBudget >= 500) budgetTris = Math.round(savedBudget);
} catch { /* default */ }
budgetInput.value = String(budgetTris);
budgetInput.onchange = () => {
    const v = Math.max(500, Math.round(Number(budgetInput.value) || 15000));
    budgetTris = v;
    budgetInput.value = String(v);
    try { localStorage.setItem(BUDGET_KEY, String(v)); } catch { /* ignore */ }
    renderStatusBar();
};

function highlightDrawnLod(): void {
    for (let i = 0; i < lodBarEls.length; i++) {
        lodBarEls[i]!.classList.toggle('drawn', i === drawnLod);
    }
}

function renderStatusBar(): void {
    const wrap = $('lod-bars');
    lodBarEls.length = 0;
    if (!build) { wrap.replaceChildren(); return; }
    const lod0Tris = triangles(build.lods[0]!);
    const scaleMax = Math.max(budgetTris, lod0Tris, 1);

    const nodes = build.lods.map((mesh, idx) => {
        const wood = mesh.bark.length / 3;
        const leaves = mesh.leaves.length / 3;
        const total = wood + leaves;
        const woodPct = Math.min(100, (wood / scaleMax) * 100);
        const leafPct = Math.min(100 - woodPct, (leaves / scaleMax) * 100);
        const isOver = idx === 0 && total > budgetTris;
        const locked = state.lod === idx;
        const item = el('button', {
            type: 'button',
            className: `lod-item${idx === drawnLod ? ' drawn' : ''}${isOver ? ' over' : ''}${locked ? ' locked' : ''}`,
            title: `LOD${idx}: ${Math.round(total).toLocaleString()} triangles, wood ${Math.round(wood).toLocaleString()}, leaves ${Math.round(leaves).toLocaleString()}. `
                + (locked ? 'Click to go back to automatic LOD.' : 'Click to lock this LOD in the view.'),
        },
            el('span', { className: 'lod-name' }, `LOD${idx}`),
            el('span', { className: 'lod-bar' },
                el('span', { className: 'lod-bar-wood', style: `width:${woodPct.toFixed(1)}%` }),
                el('span', { className: 'lod-bar-leaves', style: `width:${leafPct.toFixed(1)}%` }),
            ),
            el('span', { className: 'lod-count' }, idx === 0 ? `${formatTris(total)} of ${formatTris(budgetTris)}` : formatTris(total)),
        );
        item.setAttribute('aria-pressed', String(locked));
        item.onclick = () => {
            state.lod = state.lod === idx ? -1 : idx;
            lodSel.value = String(state.lod);
            preview.setDetail(state.lod);
            save();
            renderStatusBar();
        };
        lodBarEls.push(item);
        return item;
    });
    const extra: HTMLElement[] = lodsPendingSeq === previewSeq
        ? [el('span', { className: 'lod-pending' }, spinnerEl(true), 'Building LODs…')]
        : [];
    wrap.replaceChildren(...nodes, ...extra);

    const over = Math.round(lod0Tris - budgetTris);
    const overEl = $('budget-over');
    overEl.hidden = over <= 0;
    if (over > 0) overEl.textContent = `${over.toLocaleString()} over budget`;
}

const detailsSheet = $('details-sheet');
const btnDetails = $<HTMLButtonElement>('btn-details');
function setDetailsSheet(open: boolean): void {
    detailsSheet.hidden = !open;
    setPressed(btnDetails, open);
}
btnDetails.onclick = () => setDetailsSheet(!!detailsSheet.hidden);
$('details-close').onclick = () => setDetailsSheet(false);

function renderDetails(): void {
    if (!build || !lastBuilt) return;
    const tris = build.lods.map(triangles);
    const leafPicture = (() => {
        const s = mainSlot('leaves'), p = s ? picks.leaves[s] : undefined;
        return (p && p !== 'none') || !!resolveSpeciesTex('leaves');
    })();
    const lines = [
        `height         ${lastBuilt.heightM.toFixed(2)} m`,
        `crown width    ${lastBuilt.crownWidthM.toFixed(2)} m`,
        `branches from  ${lastBuilt.branchesFromM.toFixed(2)} m`,
        `lowest leaves  ${lastBuilt.lowestLeavesM.toFixed(2)} m`,
        `stem DBH       ${(lastBuilt.stemDiameterM * 100).toFixed(1)} cm`,
        `limbs          ${build.counts.limbs}   sides ${build.counts.sides}   twigs ${build.counts.twigs}`,
        `cards          ${build.counts.cards}`,
        `triangles      ${tris.map((t, i) => `LOD${i} ${t.toLocaleString()}`).join('  ·  ')}`,
        ...(lastMs ? [`timings        total ${lastMs.total} ms (fit ${lastMs.fit} · gen ${lastMs.generate} · measure ${lastMs.measure})`] : []),
        ...(leafPicture ? [] : [`${CONIFERS.has(state.species) ? 'needles' : 'leaves'}: stand-in texture here; pack textures resolve in Unity`]),
    ];
    $('stats').textContent = lines.join('\n');
    $('panel').dataset.stats = JSON.stringify({ ...build.counts, heightM: build.heightM, triangles: tris });
}

// ---- Shader and textures ----------------------------------------------------------------------------------------
const KIND_NAMES: Record<TextureKind, string> = {
    color: 'colour', cutout: 'colour and cutout', normal: 'normal map', linear: 'linear data',
};
/** "_DetailMaskMap" → "detail mask". */
function humanise(prop: string): string {
    return prop.replace(/^_+/, '').replace(/(Map|Tex)$/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase() || prop;
}
function slotRole(part: Part, prop: string): string {
    const partName = part === 'bark' ? 'Bark' : CONIFERS.has(state.species) ? 'Needles' : 'Leaves';
    const kind = textureKind(prop, part);
    return `${partName}, ${kind === 'linear' ? humanise(prop) : KIND_NAMES[kind]}`;
}
let profileError = '';

function renderSlots(): void {
    const p = profile();
    const label = $('profile-label');
    const err = profileError ? [el('div', { className: 'error' }, profileError)] : [];
    if (!p) {
        label.textContent = 'No profile in the catalogue for this species. Load your own.';
        $('slots').replaceChildren(...err);
        return;
    }
    label.textContent = custom ? `${p.label} (${custom.from === 'model' ? `from ${model?.name}` : 'your file'})` : p.label;
    const nodes: HTMLElement[] = [...err];
    for (const part of PARTS) {
        const recipe = p.materials[part];
        nodes.push(el('div', { className: 'slot-part' },
            el('span', {}, part === 'bark' ? 'Bark' : CONIFERS.has(state.species) ? 'Needles' : 'Leaves'),
            el('span', { className: 'slot-shader' }, recipe.shader.name ?? recipe.shader.guid)));
        for (const [prop, ref] of Object.entries(recipe.textures)) {
            if (/^_texcoord/.test(prop)) continue;
            const need = p.needs?.find(n => n.part === part && n.property === prop);
            const pick = picks[part][prop];
            const st = pick === 'none' ? el('span', { className: 'muted' }, 'Left empty')
                : pick ? el('span', { className: 'own' }, `${pick.from === 'user' ? 'Yours' : pick.from === 'model' ? 'Shared model' : 'Drawn atlas'}: ${pick.fileName}`)
                : ref ? el('span', { className: 'muted' }, `From the pack: ${ref.name ?? ref.guid}`)
                : need ? el('span', { className: 'need' }, `Needed: ${need.what}`)
                : el('span', { className: 'muted' }, 'Empty');

            const file = el('input', { type: 'file', hidden: true, accept: 'image/png,image/jpeg,.tga,.tif,.tiff,.psd,.exr' }) as HTMLInputElement;
            file.dataset.slot = `${part}.${prop}`;
            const kind = el('select') as HTMLSelectElement;
            kind.setAttribute('aria-label', 'Read as');
            for (const k of ['color', 'cutout', 'normal', 'linear'] as TextureKind[]) kind.add(new Option(KIND_NAMES[k], k));
            kind.value = pick && pick !== 'none' ? pick.kind : textureKind(prop, part);
            file.onchange = async () => {
                const f = file.files?.[0];
                if (!f) return;
                const bytes = new Uint8Array(await f.arrayBuffer());
                picks[part][prop] = { fileName: f.name, bytes, kind: kind.value as TextureKind, from: 'user', url: URL.createObjectURL(f) };
                refreshAll();
            };
            kind.onchange = () => { const cur = picks[part][prop]; if (cur && cur !== 'none') { cur.kind = kind.value as TextureKind; renderSlots(); } };

            const replace = el('button', { type: 'button', className: 'btn small' }, 'Replace…') as HTMLButtonElement;
            replace.onclick = () => file.click();
            const reset = el('button', { type: 'button', className: 'link-btn', hidden: !pick }, 'Back to profile') as HTMLButtonElement;
            reset.onclick = () => { delete picks[part][prop]; refreshAll(); };
            const empty = el('button', { type: 'button', className: 'link-btn', hidden: pick === 'none' }, 'Leave empty') as HTMLButtonElement;
            empty.onclick = () => { picks[part][prop] = 'none'; refreshAll(); };
            const more = el('div', { className: 'slot-more', hidden: true },
                el('label', { className: 'field-row' }, el('span', { className: 'muted' }, 'Read as'), kind), reset, empty);
            const moreBtn = el('button', { type: 'button', className: 'icon-btn', title: 'More for this slot' }, '…') as HTMLButtonElement;
            moreBtn.setAttribute('aria-expanded', 'false');
            moreBtn.onclick = () => {
                more.hidden = !more.hidden;
                moreBtn.setAttribute('aria-expanded', String(!more.hidden));
            };

            nodes.push(el('div', { className: 'slot' },
                el('div', {}, el('div', { className: 'slot-role' }, slotRole(part, prop), el('span', { className: 'slot-prop' }, prop)),
                    el('div', { className: 'slot-state' }, st)),
                el('div', { className: 'slot-actions' }, replace, moreBtn, file),
                more));
        }
    }
    $('slots').replaceChildren(...nodes);
}

const profileFile = $<HTMLInputElement>('profile-file');
$('profile-load').onclick = () => profileFile.click();
profileFile.onchange = async () => {
    const f = profileFile.files?.[0];
    if (!f) return;
    try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const p: unknown = JSON.parse(new TextDecoder().decode(bytes));
        const problems = checkProfile(p);
        if (problems.length) throw Error(problems.join('; '));
        custom = { profile: p as ShaderProfile, from: 'user', bytes };
        picks = { bark: {}, leaves: {} };
        profileError = '';
        refreshAll();
    } catch (e) {
        profileError = `Not a profile: ${e instanceof Error ? e.message : e}`;
        renderSlots();
    }
};

// ---- Shared models ----------------------------------------------------------------------------------------------
const fileUrl = (entry: ModelIndexEntry, file: string) => new URL(`models/${entry.id}/${file}`, MODELS_URL).href;

function renderModels(): void {
    const list = $('models');
    const current = modelShown() ? model : null;
    $('model-current').replaceChildren(...(current ? [
        el('span', { className: 'own' }, `${current.name} by ${current.author}, ${MODEL_LICENSES[current.license].name}`),
        ...(modelInUse() ? [Object.assign(el('button', { type: 'button', className: 'btn small', title: 'Drop the model\'s pictures and profile' }, 'Drop its pictures'),
            { onclick: () => { clearModel(); } })] : []),
    ] : []));
    if (!index.length) return;
    list.replaceChildren(...index.map(entry => {
        const thumb = entry.preview ? el('img', { src: fileUrl(entry, entry.preview), alt: '', loading: 'lazy' }) : el('span', { className: 'thumb' });
        const isCurrent = current?.id === entry.id;
        const b = el('button', { type: 'button', className: `model${isCurrent ? ' current' : ''}`, title: entry.description ?? '' },
            thumb,
            el('span', {}, el('span', { className: 'model-name' }, entry.name),
                el('small', {}, `${entry.author} · ${MODEL_LICENSES[entry.license].name} · ${species(entry.tree.species).name}`)),
            el('span', { className: 'model-open' }, isCurrent ? 'In use' : 'Open'));
        b.dataset.model = entry.id;
        b.onclick = () => { void loadModel(entry); };
        return b;
    }));
}

async function loadIndex(): Promise<void> {
    $('models').replaceChildren(inlineLoader('Loading shared models…'));
    try {
        const r = await fetch(new URL('index.json', MODELS_URL), { cache: 'no-cache' });
        if (!r.ok) throw Error(`${r.status}`);
        index = ((await r.json()) as ModelIndex).models.filter(m => SPECIES[m.tree.species]?.presets[m.tree.preset]);
        if (!index.length) $('models').replaceChildren(el('span', { className: 'muted' }, 'No shared models yet. Share yours with the button below.'));
        renderModels();
    } catch (e) {
        $('models').replaceChildren(el('span', { className: 'error' }, `Could not load the shared models (${(e as Error).message}).`));
    }
}

async function loadModel(entry: ModelIndexEntry, keep?: TreeExportSettings): Promise<void> {
    setBusyTask('model', `Loading ${entry.name}…`, true);
    $('model-current').replaceChildren(inlineLoader(`Loading ${entry.name}…`));
    try {
        applySettings(keep ?? entry.tree);
        custom = null;
        if (entry.profile) {
            const bytes = new Uint8Array(await (await fetch(fileUrl(entry, entry.profile))).arrayBuffer());
            custom = { profile: JSON.parse(new TextDecoder().decode(bytes)) as ShaderProfile, from: 'model', bytes };
        }
        picks = custom ? { bark: {}, leaves: {} } : speciesPicks();
        for (const [slot, value] of Object.entries(entry.textures ?? {})) {
            const [part, prop] = slot.split('.') as [Part, string];
            const t = textureFile(value);
            picks[part][prop] = { fileName: t.file, kind: t.kind ?? textureKind(prop, part), from: 'model', url: fileUrl(entry, t.file) };
        }
        model = entry;
        refreshAll();
        frameTree();
    } catch (e) {
        $('model-current').replaceChildren(el('span', { className: 'error' }, `Could not load ${entry.name}: ${(e as Error).message}`));
    } finally {
        clearBusyTask('model');
    }
}

function clearModel(): void {
    if (custom?.from === 'model') custom = null;
    for (const part of PARTS) for (const [prop, p] of Object.entries(picks[part])) if (p !== 'none' && p.from === 'model') delete picks[part][prop];
    if (!custom) { const base = speciesPicks(); for (const part of PARTS) picks[part] = { ...base[part], ...picks[part] }; }
    model = null;
    refreshAll();
}

// ---- Export / Save modal (.unitypackage, .glb, .fbx, recipe.json) -----------------------------------------------
const exportModal = $('export-modal');
function updateExportSummary(): void {
    const s = $('export-tree-summary');
    const tris = build ? `${triangles(build.lods[0]!).toLocaleString()} tris (LOD0)` : '';
    const h = lastBuilt ? `${lastBuilt.heightM.toFixed(1)} m × ${lastBuilt.crownWidthM.toFixed(1)} m` : '';
    s.textContent = [treeTitle(), h, tris].filter(Boolean).join('  ·  ');
}
function openExportModal(): void {
    updateExportSummary();
    exportModal.hidden = false;
}
function closeExportModal(): void {
    exportModal.hidden = true;
}

$('open-export').onclick = openExportModal;
$('export-close').onclick = closeExportModal;
exportModal.addEventListener('click', e => { if (e.target === exportModal) closeExportModal(); });

window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        openExportModal();
    } else if (e.key === 'Escape') {
        closeExportModal();
        $('share-modal').hidden = true;
        setCameraMenu(false);
        setKeysSheet(false);
        setDetailsSheet(false);
    }
});

let downloadUrl: string | null = null;
const buildBtn = $<HTMLButtonElement>('build');
const glbBtn = $<HTMLButtonElement>('build-glb');
const fbxBtn = $<HTMLButtonElement>('build-fbx');
const recipeBtn = $<HTMLButtonElement>('build-recipe');
const exportBtns = [buildBtn, glbBtn, fbxBtn, recipeBtn];

const exportBtnLabels = new Map<HTMLButtonElement, string>(exportBtns.map(b => [b, b.textContent ?? '']));
function setExportBusy(busy: boolean, activeBtn?: HTMLButtonElement): void {
    for (const b of exportBtns) {
        b.disabled = busy;
        b.classList.toggle('busy', busy && b === activeBtn);
        if (busy && b === activeBtn) b.replaceChildren(spinnerEl(true), ' Building…');
        else b.textContent = exportBtnLabels.get(b) ?? b.textContent;
    }
}

async function runExport(format: 'package' | 'glb' | 'fbx'): Promise<void> {
    const p = profile();
    if (format === 'package' && !p) {
        $('status').textContent = 'No shader profile for this species. Export glTF or FBX, or load a profile under Look.';
        return;
    }
    const activeBtn = format === 'package' ? buildBtn : format === 'glb' ? glbBtn : fbxBtn;
    const label = format === 'package' ? 'Unity package' : format === 'glb' ? 'glTF (.glb)' : 'FBX';
    const initialMsg = format === 'package' ? 'Fetching textures…' : `Building ${label}…`;
    setExportBusy(true, activeBtn);
    setBusyTask('export', initialMsg, true);
    $('status').replaceChildren(inlineLoader(initialMsg));
    $('result').textContent = '';
    const t0 = performance.now();
    try {
        let missing: NonNullable<ShaderProfile['needs']> = [];
        let req: WorkerRequest;
        const spec = settings();
        if (format === 'package') {
            const textures: TreePackageInput['textures'] = { bark: {}, leaves: {} };
            for (const part of PARTS) for (const [prop, pick] of Object.entries(picks[part]))
                textures[part]![prop] = pick === 'none' ? null : { fileName: pick.fileName, bytes: (await bytesOf(pick)).slice(), kind: pick.kind };
            const fillBuiltinOrLocal = async (part: Part, slot: string | undefined, role: 'bark' | 'barkNormal' | 'leaves' | 'leavesNormal', kind: TextureKind) => {
                if (!slot || slot in textures[part]!) return;
                const url = resolveSpeciesTex(role);
                if (!url) return;
                const resp = await fetch(url);
                if (!resp.ok) return;
                const fileName = decodeURIComponent(url.split('/').pop()!.split('?')[0]!);
                textures[part]![slot] = { fileName, bytes: new Uint8Array(await resp.arrayBuffer()), kind };
            };
            await fillBuiltinOrLocal('bark', mainSlot('bark'), 'bark', 'color');
            await fillBuiltinOrLocal('bark', normalSlot('bark'), 'barkNormal', 'normal');
            await fillBuiltinOrLocal('leaves', mainSlot('leaves'), 'leaves', 'cutout');
            await fillBuiltinOrLocal('leaves', normalSlot('leaves'), 'leavesNormal', 'normal');
            missing = (p!.needs ?? []).filter(n => !picks[n.part][n.property] && !textures[n.part]?.[n.property]);
            const credits = modelInUse() ? creditsText(model!, `${location.origin}${location.pathname}#model=${model!.id}`) : undefined;
            req = { kind: 'package', ...spec, prefab: $<HTMLInputElement>('prefab').checked, profile: p!, textures, credits };
            const buildMsg = `Building ${label}…`;
            setBusyTask('export', buildMsg, true);
            $('status').replaceChildren(inlineLoader(buildMsg));
        } else if (format === 'glb') {
            req = { kind: 'glb', ...spec };
        } else {
            req = { kind: 'fbx', ...spec, profile: p };
        }

        onExportReply = r => {
            onExportReply = null;
            setExportBusy(false);
            clearBusyTask('export');
            if (!r.ok) { $('status').textContent = `failed: ${r.error}`; return; }
            if (downloadUrl) URL.revokeObjectURL(downloadUrl);
            downloadUrl = URL.createObjectURL(new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
            const a = el('a', { href: downloadUrl, download: r.filename }, `Download ${r.filename}`);
            a.dataset.testid = 'download';
            $('status').replaceChildren(a, ` · ${Math.round(r.bytes.length / 1024)} kB in ${Math.round(performance.now() - t0)} ms`);
            const timingLine = Object.entries(r.ms).map(([k, v]) => `${k} ${v} ms`).join(', ');
            $('result').textContent = [
                timingLine,
                '', 'Contents:', ...r.paths.map(x => `  ${x}`),
                ...(missing.length ? ['', 'Still empty (bring a picture for these):', ...missing.map(n => `  ${n.part}.${n.property}: ${n.what}`)] : []),
            ].join('\n');
        };
        worker.postMessage(req);
    } catch (e) {
        setExportBusy(false);
        clearBusyTask('export');
        $('status').textContent = `failed: ${(e as Error).message}`;
    }
}

buildBtn.onclick = () => { void runExport('package'); };
glbBtn.onclick = () => { void runExport('glb'); };
fbxBtn.onclick = () => { void runExport('fbx'); };
recipeBtn.onclick = () => {
    const spec = settings();
    const id = treeId(spec);
    const recipe = {
        id,
        ...spec,
        ...(hasAskedSize() ? { size: askedSize } : {}),
        ...(lastBuilt ? { built: { heightM: lastBuilt.heightM, crownWidthM: lastBuilt.crownWidthM, branchesFromM: lastBuilt.branchesFromM, lowestLeavesM: lastBuilt.lowestLeavesM, stemDiameterM: lastBuilt.stemDiameterM } } : {}),
    };
    const json = JSON.stringify(recipe, null, 2) + '\n';
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const filename = `${id}.recipe.json`;
    const a = el('a', { href: downloadUrl, download: filename }, `Download ${filename}`);
    a.dataset.testid = 'download';
    $('status').replaceChildren(a, ` · ${json.length} bytes`);
    $('result').textContent = json;
};

// ---- Share as a pull request ------------------------------------------------------------------------------------
const licenseSel = $<HTMLSelectElement>('share-license');
for (const [id, l] of Object.entries(MODEL_LICENSES)) licenseSel.add(new Option(l.name, id));
const repoLink = $<HTMLAnchorElement>('models-repo');
repoLink.href = `https://github.com/${MODELS_REPO}`;
repoLink.textContent = MODELS_REPO;
const SHARE_KEY = 'tree-tool-share';
try {
    const saved = JSON.parse(localStorage.getItem(SHARE_KEY) ?? '{}') as { author?: string; license?: string };
    if (saved.author) $<HTMLInputElement>('share-author').value = saved.author;
    if (saved.license && saved.license in MODEL_LICENSES) licenseSel.value = saved.license;
} catch { /* defaults */ }

const shareModal = $('share-modal');
$('share-open').onclick = () => { shareModal.hidden = false; $<HTMLInputElement>('share-name').focus(); };
$('share-close').onclick = () => { shareModal.hidden = true; };
shareModal.addEventListener('click', e => { if (e.target === shareModal) shareModal.hidden = true; });

function downloadButton(name: string, bytes: Uint8Array | Blob, type: string): HTMLElement {
    const blob = bytes instanceof Blob ? bytes : new Blob([bytes as Uint8Array<ArrayBuffer>], { type });
    const a = el('a', { href: URL.createObjectURL(blob), download: name }, name);
    a.dataset.testid = `share-file-${name}`;
    return a;
}

const shareCheckBtn = $<HTMLButtonElement>('share-check');
shareCheckBtn.onclick = async () => {
    const out = $('share-result');
    shareCheckBtn.disabled = true;
    setBusyTask('share', 'Preparing share files…', true);
    out.replaceChildren(inlineLoader('Checking files and capturing preview…'));
    try {
        const name = $<HTMLInputElement>('share-name').value.trim(), author = $<HTMLInputElement>('share-author').value.trim();
        const license = licenseSel.value as ModelLicense, source = $<HTMLInputElement>('share-source').value.trim();
        const description = $<HTMLTextAreaElement>('share-description').value.trim();
        try { localStorage.setItem(SHARE_KEY, JSON.stringify({ author, license })); } catch { /* ignore */ }
        const id = modelSlug(name);
        const problems: string[] = [];
        if (!name) problems.push('Give the tree a name.');
        if (index.some(m => m.id === id)) problems.push(`A shared model is already called "${id}": choose another name.`);

        const files: Record<string, Uint8Array> = {};
        const textures: Record<string, { file: string; kind: TextureKind }> = {};
        const left: string[] = [];
        for (const part of PARTS) for (const [prop, pick] of Object.entries(picks[part])) {
            if (pick === 'none' || pick.from === 'atlas') continue;
            if (pick.from === 'model') { left.push(`${part}.${prop} (${pick.fileName} belongs to ${model?.name})`); continue; }
            const file = pick.fileName.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '');
            if (!/\.(png|jpe?g)$/i.test(file)) { problems.push(`${pick.fileName}: shared models take PNG or JPEG pictures.`); continue; }
            if (files[file]) { problems.push(`Two slots use ${file}: shared models need one name per picture.`); continue; }
            files[file] = await bytesOf(pick);
            textures[`${part}.${prop}`] = { file, kind: pick.kind };
        }
        const m: SharedModel = { name, ...(description ? { description } : {}), author, license, ...(source ? { source } : {}), tree: settings() };
        if (Object.keys(textures).length) m.textures = textures;
        if (custom?.from === 'user') { m.profile = 'profile.json'; files['profile.json'] = custom.bytes; }
        else if (custom?.from === 'model') left.push(`the shader profile (it belongs to ${model?.name})`);
        const json = JSON.stringify(m, null, 2) + '\n';
        files['model.json'] = new TextEncoder().encode(json);
        const previewBlob = await previewPicture();
        files['preview.png'] = new Uint8Array(await previewBlob.arrayBuffer());
        const check = checkModel(id || 'unnamed', files);
        problems.push(...check.errors.map(e => e.charAt(0).toUpperCase() + e.slice(1) + '.'));
        if (problems.length) {
            out.replaceChildren(el('p', { className: 'error' }, 'Not ready yet:'), el('ul', {}, ...problems.map(p => el('li', { className: 'error' }, p))));
            return;
        }
        const folder = `models/${id}`;
        const others = Object.keys(files).filter(f => f !== 'model.json' && f !== 'preview.png');
        const upload = `https://github.com/${MODELS_REPO}/upload/main/${folder}`;
        const quick = `https://github.com/${MODELS_REPO}/new/main?filename=${encodeURIComponent(`${folder}/model.json`)}&value=${encodeURIComponent(json)}`;
        out.replaceChildren(
            el('p', { className: 'own' }, `Ready: ${folder} passes the check its pull request will run.`),
            ...(left.length ? [el('p', { className: 'muted' }, `Left out (they stay in their own shared model): ${left.join(', ')}.`)] : []),
            el('ol', { className: 'steps' },
                el('li', {}, 'Download the files: ', ...Object.entries(files).flatMap(([f, b], i) => [i ? ', ' : '', downloadButton(f, f === 'preview.png' ? previewBlob : b, f.endsWith('.json') ? 'application/json' : 'image/png')])),
                el('li', {}, el('a', { href: upload, target: '_blank', rel: 'noopener' }, `Open the upload page for ${folder}`),
                    ' on GitHub (sign in there), drop all the files on it, and choose "Propose changes". GitHub makes your copy of the repo and opens the pull request.'),
                el('li', {}, 'A maintainer checks it and merges it. Then it is in the Library tab for everyone.')),
            ...(others.length ? [] : [el('p', { className: 'muted' }, 'No pictures of your own: you can also ',
                el('a', { href: quick, target: '_blank', rel: 'noopener' }, 'open model.json on GitHub'), ' already filled in, and add preview.png afterwards.')]),
        );
    } finally {
        shareCheckBtn.disabled = false;
        clearBusyTask('share');
    }
};

async function previewPicture(): Promise<Blob> {
    const saved = { ...view };
    preview.frame();
    view.yawDeg = 20;
    try { return await preview.snapshot(768); } finally { Object.assign(view, saved); }
}

// ---- Start ------------------------------------------------------------------------------------------------------
function refreshAll(): void {
    refreshTreePanel();
    renderSlots();
    previewPictures();
    renderModels();
    changed();
}

async function loadLocalManifest(): Promise<void> {
    try {
        const r = await fetch('./local-models/manifest.json', { cache: 'no-cache' });
        if (!r.ok) return;
        localManifest = await r.json() as Record<string, string[]>;
        previewPictures();
    } catch { /* running without local models server */ }
}

async function loadPineCompareManifest(): Promise<void> {
    try {
        const r = await fetch('./pine-compare/manifest.json', { cache: 'no-cache' });
        if (!r.ok) return;
        const list = await r.json() as PineCompareEntry[];
        if (Array.isArray(list) && list.length > 0) {
            pineCompareManifest = list;
            if (state.species === 'pine' && !ab) {
                compare5On = true;
                refreshCompare5();
            }
        }
    } catch { /* no comparison set present */ }
}

async function start(): Promise<void> {
    setBusyTask('init', 'Starting Tree lab…', true);
    let stored: (Partial<TreeExportSettings> & { lod?: number; view?: View; model?: string }) | null = null;
    try { stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'); } catch { /* none */ }
    const link = fromHash(location.hash);
    if (link.error) $('link-status').textContent = `The link's tree: ${link.error}`;
    setTray(false);
    const fromLink = link.settings || link.model;
    if (stored?.view && !fromLink) Object.assign(view, stored.view);
    if (stored?.lod !== undefined) state.lod = stored.lod;
    const wanted = fromLink ? link.settings : (() => {
        try { return stored?.species ? fromHash(toHash(stored as TreeExportSettings)).settings : undefined; } catch { return undefined; }
    })();
    if (wanted) applySettings(wanted);
    picks = speciesPicks();
    const abWanted = fromLink ? link.ab : storedAb();
    if (abWanted) beginAb(abWanted);
    try {
        await loadLocalManifest();
        await loadPineCompareManifest();
        refreshAll();
        if (fromLink || !stored?.view || compare5On) frameTree();
    } finally {
        clearBusyTask('init');
    }
    await loadIndex();
    const modelId = fromLink ? link.model : stored?.model;
    const entry = modelId ? index.find(m => m.id === modelId) : undefined;
    if (entry) await loadModel(entry, wanted);
    else {
        if (modelId && fromLink) $('link-status').textContent = `The shared model "${modelId}" is not in the list`;
        model = index.find(m => sameTree(m.tree, settings())) ?? null;
        renderModels();
    }
}
void start();

(window as unknown as { __tree: unknown }).__tree = {
    state,
    settings,
    get build() { return build; },
    get built() { return lastBuilt; },
    get model() { return model; },
    get camera() { return preview.getCameraInfo(); },
    treeId: () => treeId(settings()),
    /** Starts an A/B comparison and resolves with its link once both trees are built: `a` is the reference, `b` the
     *  tree to edit (the active one when left out). Settings as in a link or recipe: species, preset, seed, changes. */
    compare: (o: { a: unknown; b?: unknown; labelA?: string; labelB?: string; shot?: AbShot; layout?: AbLayout }): Promise<string> => {
        const a = exportSettings(o.a);
        const b = o.b === undefined ? settings() : exportSettings(o.b);
        if (o.shot !== undefined && !isAbShot(o.shot)) throw Error(`Unknown shot ${String(o.shot)}: ${AB_SHOTS.map(x => x.id).join(', ')}`);
        applySettings(b);
        custom = null;
        picks = speciesPicks();
        beginAb({ a, layout: o.layout === 'scene' ? 'scene' : 'split', shot: o.shot, labelA: o.labelA, labelB: o.labelB });
        refreshAll();
        frameTree();
        return abReady().then(() => location.href);
    },
    /** The comparison as it stands: both settings, the measures and the settings that differ. */
    get ab() {
        if (!ab) return null;
        return { a: ab.a.settings, b: settings(), labelA: ab.a.label, labelB: labelB(), layout: ab.layout, shot: ab.shot, ready: abIsReady(), error: ab.a.error, stats: abStats(), diff: abDiff() };
    },
    abShot: (shot: AbShot) => setAbShot(shot),
    abSwap: () => swapAb(),
    abFreeze: () => freezeA(),
    abDrop: () => dropAb(),
};

function abIsReady(): boolean {
    return !!ab && !!ab.a.build && !!build && !workerPreviewBusy && !queuedPreview && !pending && lodsPendingSeq === null && !ab.shotPending;
}
function abReady(timeoutMs = 120000): Promise<void> {
    const t0 = performance.now();
    return new Promise((resolve, reject) => {
        const tick = (): void => {
            if (ab?.a.error) { reject(Error(`Tree A: ${ab.a.error}`)); return; }
            if (abIsReady()) { resolve(); return; }
            if (performance.now() - t0 > timeoutMs) { reject(Error('The comparison did not finish building')); return; }
            setTimeout(tick, 100);
        };
        tick();
    });
}
