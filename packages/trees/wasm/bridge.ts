// Zero-dependency TypeScript bridge to the compiled Rust WASM kernel (sim_wasm.ts).
// Keeps simulator isolation intact: imports nothing from generator, presets or profiles.
import type { GrownBranch, GrownNode, GrownTree } from '../simulator/grow';
import type { Stub } from '../simulator/shedding';
import { WASM_BYTES } from './sim_wasm';

interface WasmExports {
    memory: WebAssembly.Memory;
    alloc(len: number): number;
    dealloc(ptr: number, len: number): void;
    last_error_ptr(): number;
    last_error_len(): number;

    sim_new(
        cfgPtr: number, cfgLen: number,
        ptsPtr: number, ptsLen: number,
        lightPtr: number, lightLen: number,
        neighPtr: number, neighLen: number,
        dmgPtr: number, dmgLen: number,
    ): number;
    sim_year(handle: number): number;
    sim_years(handle: number, count: number): number;
    sim_snapshot(handle: number): number;
    sim_free(handle: number): void;

    snap_meta_ptr(): number;
    snap_stem_f64_ptr(): number;
    snap_stem_year_ptr(): number;
    snap_br_i32_ptr(): number;
    snap_br_along_ptr(): number;
    snap_nodes_f64_ptr(): number;
    snap_nodes_year_ptr(): number;
    snap_ids_u8_ptr(): number;
    snap_whorls_f64_ptr(): number;
    snap_stubs_f64_ptr(): number;

    sky_new(cardsPtr: number, cardCount: number): number;
    sky_exposure_cards(handle: number, cardsPtr: number, cardCount: number, outPtr: number): void;
    sky_query_one(handle: number, x: number, y: number, z: number): number;
    sky_wood_shade(handle: number, posPtr: number, firstLeaf: number, low: number, k: number, lightPtr: number): void;
    sky_free(handle: number): void;

    thin_new(midsPtr: number, keepsPtr: number, skyPtr: number, count: number): number;
    thin_run(handle: number, share: number, k: number, outPtr: number, count: number): void;
    thin_free(handle: number): void;
}

let cached: WasmExports | null = null;
const utf8 = new TextDecoder();

function wasm(): WasmExports {
    if (!cached) {
        const mod = new WebAssembly.Module(WASM_BYTES);
        const inst = new WebAssembly.Instance(mod);
        cached = inst.exports as unknown as WasmExports;
    }
    return cached;
}

function readError(w: WasmExports): string {
    const len = w.last_error_len();
    if (len === 0) return 'WASM simulator error';
    const ptr = w.last_error_ptr();
    return utf8.decode(new Uint8Array(w.memory.buffer, ptr, len));
}

function allocF64(w: WasmExports, data: ArrayLike<number>): { ptr: number; bytes: number } {
    if (data.length === 0) return { ptr: 0, bytes: 0 };
    const bytes = data.length * 8;
    const ptr = w.alloc(bytes);
    new Float64Array(w.memory.buffer, ptr, data.length).set(data);
    return { ptr, bytes };
}

function allocF32(w: WasmExports, data: ArrayLike<number>): { ptr: number; bytes: number } {
    if (data.length === 0) return { ptr: 0, bytes: 0 };
    const bytes = data.length * 4;
    const ptr = w.alloc(bytes);
    new Float32Array(w.memory.buffer, ptr, data.length).set(data);
    return { ptr, bytes };
}

const simRegistry = typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<number>(h => wasm().sim_free(h))
    : null;
const skyRegistry = typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<number>(h => wasm().sky_free(h))
    : null;
const thinRegistry = typeof FinalizationRegistry !== 'undefined'
    ? new FinalizationRegistry<number>(h => wasm().thin_free(h))
    : null;

export function createSim(
    cfg: Float64Array,
    pts: number[],
    lights: number[],
    neighbours: number[],
    damages: number[],
    owner?: object,
): number {
    const w = wasm();
    const bCfg = allocF64(w, cfg);
    const bPts = allocF64(w, pts);
    const bLight = allocF64(w, lights);
    const bNeigh = allocF64(w, neighbours);
    const bDmg = allocF64(w, damages);
    try {
        const handle = w.sim_new(
            bCfg.ptr, cfg.length,
            bPts.ptr, pts.length,
            bLight.ptr, lights.length,
            bNeigh.ptr, neighbours.length,
            bDmg.ptr, damages.length,
        );
        if (handle === 0) throw Error(readError(w));
        if (owner && simRegistry) simRegistry.register(owner, handle, owner);
        return handle;
    } finally {
        if (bDmg.bytes) w.dealloc(bDmg.ptr, bDmg.bytes);
        if (bNeigh.bytes) w.dealloc(bNeigh.ptr, bNeigh.bytes);
        if (bLight.bytes) w.dealloc(bLight.ptr, bLight.bytes);
        if (bPts.bytes) w.dealloc(bPts.ptr, bPts.bytes);
        if (bCfg.bytes) w.dealloc(bCfg.ptr, bCfg.bytes);
    }
}

export function stepSimYear(handle: number): void {
    const w = wasm();
    if (w.sim_year(handle) !== 0) throw Error(readError(w));
}

export function stepSimYears(handle: number, count: number): void {
    if (count <= 0) return;
    const w = wasm();
    if (w.sim_years(handle, count) !== 0) throw Error(readError(w));
}

export function freeSim(handle: number, owner?: object): void {
    if (owner && simRegistry) simRegistry.unregister(owner);
    wasm().sim_free(handle);
}

export function snapshotSim(handle: number, inputs: Record<string, number>): GrownTree {
    const w = wasm();
    if (w.sim_snapshot(handle) !== 0) throw Error(readError(w));
    const buf = w.memory.buffer;
    const meta = new Float64Array(buf, w.snap_meta_ptr(), 12);
    const age = meta[0]!;
    const heightM = meta[1]!;
    const lengthM = meta[2]!;
    const dbhM = meta[3]!;
    const hasCrownFrom = meta[4]! !== 0;
    const crownFromM = meta[5]!;
    const stemCount = meta[6]!;
    const brCount = meta[7]!;
    const totalBrNodes = meta[8]!;
    const whorlCount = meta[9]!;
    const stubCount = meta[10]!;
    const idsByteLen = meta[11]!;

    const stemF64 = new Float64Array(buf, w.snap_stem_f64_ptr(), stemCount * 6);
    const stemYear = new Int32Array(buf, w.snap_stem_year_ptr(), stemCount);
    const stem: GrownNode[] = new Array(stemCount);
    const needles: number[] = new Array(stemCount);
    for (let i = 0; i < stemCount; i++) {
        const o = i * 6;
        stem[i] = {
            year: stemYear[i]!,
            p: [stemF64[o]!, stemF64[o + 1]!, stemF64[o + 2]!],
            along: stemF64[o + 3]!,
            radiusM: stemF64[o + 4]!,
        };
        needles[i] = stemF64[o + 5]!;
    }

    const whorlsF64 = whorlCount > 0 ? new Float64Array(buf, w.snap_whorls_f64_ptr(), whorlCount * 4) : null;
    const whorls: GrownTree['whorls'] = new Array(whorlCount);
    for (let i = 0; i < whorlCount; i++) {
        const o = i * 4;
        whorls[i] = { year: whorlsF64![o]!, along: whorlsF64![o + 1]!, born: whorlsF64![o + 2]!, living: whorlsF64![o + 3]! };
    }

    const stubsF64 = stubCount > 0 ? new Float64Array(buf, w.snap_stubs_f64_ptr(), stubCount * 7) : null;
    const stubs: Stub[] = new Array(stubCount);
    for (let i = 0; i < stubCount; i++) {
        const o = i * 7;
        stubs[i] = {
            along: stubsF64![o]!,
            dir: [stubsF64![o + 1]!, stubsF64![o + 2]!, stubsF64![o + 3]!],
            radiusM: stubsF64![o + 4]!,
            reachM: stubsF64![o + 5]!,
            year: stubsF64![o + 6]!,
        };
    }

    const branches: GrownBranch[] = new Array(brCount);
    if (brCount > 0) {
        const brI32 = new Int32Array(buf, w.snap_br_i32_ptr(), brCount * 8);
        const brAlong = new Float64Array(buf, w.snap_br_along_ptr(), brCount);
        const nodesF64 = new Float64Array(buf, w.snap_nodes_f64_ptr(), totalBrNodes * 6);
        const nodesYear = new Int32Array(buf, w.snap_nodes_year_ptr(), totalBrNodes);
        const idsStr = idsByteLen > 0 ? utf8.decode(new Uint8Array(buf, w.snap_ids_u8_ptr(), idsByteLen)) : '';

        for (let i = 0; i < brCount; i++) {
            const bi = i * 8;
            const parent = brI32[bi]!;
            const order = brI32[bi + 1]!;
            const growing = brI32[bi + 2]! !== 0;
            const died = brI32[bi + 3]!;
            const nodeStart = brI32[bi + 4]!;
            const nodeLen = brI32[bi + 5]!;
            const idStart = brI32[bi + 6]!;
            const idLen = brI32[bi + 7]!;

            const nodes: GrownNode[] = new Array(nodeLen);
            const bNeedles: number[] = new Array(nodeLen);
            for (let k = 0; k < nodeLen; k++) {
                const ni = nodeStart + k;
                const o = ni * 6;
                nodes[k] = {
                    year: nodesYear[ni]!,
                    p: [nodesF64[o]!, nodesF64[o + 1]!, nodesF64[o + 2]!],
                    along: nodesF64[o + 3]!,
                    radiusM: nodesF64[o + 4]!,
                };
                bNeedles[k] = nodesF64[o + 5]!;
            }
            const id = idsStr.slice(idStart, idStart + idLen);
            branches[i] = died >= 0
                ? { id, parent, along: brAlong[i]!, order, growing, died, nodes, needles: bNeedles }
                : { id, parent, along: brAlong[i]!, order, growing, nodes, needles: bNeedles };
        }
    }

    return {
        age,
        heightM,
        lengthM,
        dbhM,
        stem,
        needles,
        inputs,
        whorls,
        stubs,
        ...(hasCrownFrom ? { crownFromM } : {}),
        branches,
    };
}

// ---- SkyField WASM bridge ----

export interface WasmSky {
    handle: number;
    cardCount: number;
    packedCards: Float64Array;
}

export function createSkyField(packedCards: Float64Array, cardCount: number, owner: object): WasmSky {
    const w = wasm();
    const bCards = allocF64(w, packedCards);
    try {
        const handle = w.sky_new(bCards.ptr, cardCount);
        if (skyRegistry) skyRegistry.register(owner, handle, owner);
        return { handle, cardCount, packedCards };
    } finally {
        if (bCards.bytes) w.dealloc(bCards.ptr, bCards.bytes);
    }
}

export function evalSkyExposure(sky: WasmSky): Float32Array {
    const { cardCount, packedCards, handle } = sky;
    if (cardCount === 0) return new Float32Array(0);
    const w = wasm();
    const bCards = allocF64(w, packedCards);
    const outBytes = cardCount * 2 * 4;
    const outPtr = w.alloc(outBytes);
    try {
        w.sky_exposure_cards(handle, bCards.ptr, cardCount, outPtr);
        return new Float32Array(w.memory.buffer, outPtr, cardCount * 2).slice();
    } finally {
        w.dealloc(outPtr, outBytes);
        if (bCards.bytes) w.dealloc(bCards.ptr, bCards.bytes);
    }
}

export function querySkyOne(sky: WasmSky, x: number, y: number, z: number): number {
    return wasm().sky_query_one(sky.handle, x, y, z);
}

export function evalWoodSkyShade(
    sky: WasmSky,
    positions: number[],
    firstLeaf: number,
    low: number,
    k: number,
    light: number[],
): void {
    if (firstLeaf === 0) return;
    const w = wasm();
    const posLen = firstLeaf * 3;
    const posBytes = posLen * 8;
    const posPtr = w.alloc(posBytes);
    const lightBytes = firstLeaf * 8;
    const lightPtr = w.alloc(lightBytes);
    try {
        const posView = new Float64Array(w.memory.buffer, posPtr, posLen);
        for (let i = 0; i < posLen; i++) posView[i] = positions[i]!;
        const lightView = new Float64Array(w.memory.buffer, lightPtr, firstLeaf);
        for (let i = 0; i < firstLeaf; i++) lightView[i] = light[i]!;
        w.sky_wood_shade(sky.handle, posPtr, firstLeaf, low, k, lightPtr);
        const outView = new Float64Array(w.memory.buffer, lightPtr, firstLeaf);
        for (let i = 0; i < firstLeaf; i++) light[i] = outView[i]!;
    } finally {
        w.dealloc(lightPtr, lightBytes);
        w.dealloc(posPtr, posBytes);
    }
}

// ---- ThinEvenly WASM bridge ----

export interface WasmThin {
    handle: number;
    count: number;
}

export function createThinGraph(mids: Float64Array, keeps: Float64Array, sky: Float32Array, count: number, owner: object): WasmThin {
    const w = wasm();
    const bMids = allocF64(w, mids);
    const bKeeps = allocF64(w, keeps);
    const bSky = allocF32(w, sky);
    try {
        const handle = w.thin_new(bMids.ptr, bKeeps.ptr, bSky.ptr, count);
        if (thinRegistry) thinRegistry.register(owner, handle, owner);
        return { handle, count };
    } finally {
        if (bSky.bytes) w.dealloc(bSky.ptr, bSky.bytes);
        if (bKeeps.bytes) w.dealloc(bKeeps.ptr, bKeeps.bytes);
        if (bMids.bytes) w.dealloc(bMids.ptr, bMids.bytes);
    }
}

export function runThin(thin: WasmThin, share: number, k: number): Uint8Array {
    const { handle, count } = thin;
    if (count === 0) return new Uint8Array(0);
    const w = wasm();
    const outPtr = w.alloc(count);
    try {
        w.thin_run(handle, share, k, outPtr, count);
        return new Uint8Array(w.memory.buffer, outPtr, count).slice();
    } finally {
        w.dealloc(outPtr, count);
    }
}
