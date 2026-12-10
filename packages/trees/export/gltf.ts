// A binary glTF 2.0 (.glb) writer for generated trees, with no dependencies: for engines that read glTF (Godot, Unity 6
// through glTFast, Blender). One node per mesh, each mesh with two primitives in the order bark, leaves and two
// materials. Axes: generator (x, y, z) with z up -> glTF (x, z, -y), Y up, metres.
//
// Per vertex: POSITION, NORMAL (the generator's own: leaves are lit like one rounded crown), TEXCOORD_0, and COLOR_0 =
// the generator's wind data (r flutter, g sway, b phase; bark of the stem and the main boughs is black: it does not
// move) and in a its shade, the light reaching the vertex inside the crown (1 without one). Textures are referred to by relative URI, so the engine imports them as files of their own.
import type { TreeMesh } from '../generator';

export interface GltfTexture {
    /** Relative to the .glb. */
    uri: string;
    /** Repeat (bark) or clamp to edge (an atlas whose cards end at its edge). Repeat when unset. */
    clamp?: boolean;
}

export interface GltfMaterial {
    name: string;
    baseColor?: GltfTexture;
    normal?: GltfTexture;
    /** Roughness in the picture's green channel (a grey picture is fine: metallic is 0 whatever its blue). */
    roughness?: GltfTexture;
    /** Ambient occlusion in the picture's red channel (a grey picture is fine). */
    occlusion?: GltfTexture;
    /** Cut-out at this alpha; unset = opaque. */
    alphaCutoff?: number;
    doubleSided?: boolean;
    /** Multiplies the base colour. */
    tint?: [number, number, number];
}

export interface GltfNode {
    name: string;
    mesh: TreeMesh;
}

export function treeGlb(nodes: GltfNode[], materials: { bark: GltfMaterial; leaves: GltfMaterial }, generator = 'tree-tool'): Uint8Array {
    const chunks: Uint8Array[] = [];
    let byteLength = 0;
    const bufferViews: object[] = [];
    const accessors: object[] = [];
    const view = (bytes: Uint8Array, target?: number): number => {
        const pad = (4 - (byteLength % 4)) % 4;
        if (pad) { chunks.push(new Uint8Array(pad)); byteLength += pad; }
        bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, ...(target ? { target } : {}) });
        chunks.push(bytes);
        byteLength += bytes.length;
        return bufferViews.length - 1;
    };
    const floats = (data: Float32Array, type: 'VEC2' | 'VEC3' | 'VEC4', bounds = false): number => {
        const size = { VEC2: 2, VEC3: 3, VEC4: 4 }[type];
        const acc: Record<string, unknown> = {
            bufferView: view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), 34962),
            componentType: 5126, count: data.length / size, type,
        };
        if (bounds) {
            const min = Array(size).fill(Infinity), max = Array(size).fill(-Infinity);
            for (let i = 0; i < data.length; i++) { const k = i % size; min[k] = Math.min(min[k], data[i]!); max[k] = Math.max(max[k], data[i]!); }
            acc.min = min; acc.max = max;
        }
        accessors.push(acc);
        return accessors.length - 1;
    };
    const indices = (list: number[]): number => {
        const data = Uint32Array.from(list);
        accessors.push({ bufferView: view(new Uint8Array(data.buffer), 34963), componentType: 5125, count: data.length, type: 'SCALAR' });
        return accessors.length - 1;
    };

    const images: object[] = [], textures: object[] = [], samplers: object[] = [
        { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
        { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 },
    ];
    const texture = (t: GltfTexture): number => {
        images.push({ uri: encodeURI(t.uri) });
        textures.push({ source: images.length - 1, sampler: t.clamp ? 1 : 0 });
        return textures.length - 1;
    };
    const material = (m: GltfMaterial): object => ({
        name: m.name,
        pbrMetallicRoughness: {
            baseColorFactor: [...(m.tint ?? [1, 1, 1]), 1],
            ...(m.baseColor ? { baseColorTexture: { index: texture(m.baseColor) } } : {}),
            metallicFactor: 0,
            roughnessFactor: 1,
            ...(m.roughness ? { metallicRoughnessTexture: { index: texture(m.roughness) } } : {}),
        },
        ...(m.normal ? { normalTexture: { index: texture(m.normal) } } : {}),
        ...(m.occlusion ? { occlusionTexture: { index: texture(m.occlusion) } } : {}),
        ...(m.alphaCutoff !== undefined ? { alphaMode: 'MASK', alphaCutoff: m.alphaCutoff } : {}),
        doubleSided: !!m.doubleSided,
    });
    const mats = [material(materials.bark), material(materials.leaves)];

    const meshes = nodes.map(({ name, mesh }) => {
        const n = mesh.positions.length / 3;
        const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
            const [x, y, z] = [mesh.positions[3 * i]!, mesh.positions[3 * i + 1]!, mesh.positions[3 * i + 2]!];
            pos.set([x, z, -y], 3 * i);
            const [a, b, c] = [mesh.normals[3 * i]!, mesh.normals[3 * i + 1]!, mesh.normals[3 * i + 2]!];
            const l = Math.hypot(a, b, c) || 1;
            nrm.set([a / l, c / l, -b / l], 3 * i);
            uv.set([mesh.uv[2 * i]!, 1 - mesh.uv[2 * i + 1]!], 2 * i);   // glTF's v runs down the picture
            const w = mesh.wind;
            const sway = w[3 * i + 1]!, flutter = w[3 * i]!;
            col.set([flutter, sway, flutter || sway ? w[3 * i + 2]! : 0, mesh.shade?.[i] ?? 1], 4 * i);
        }
        const attributes = { POSITION: floats(pos, 'VEC3', true), NORMAL: floats(nrm, 'VEC3'), TEXCOORD_0: floats(uv, 'VEC2'), COLOR_0: floats(col, 'VEC4') };
        const primitives = [];
        if (mesh.bark.length) primitives.push({ attributes, indices: indices(mesh.bark), material: 0 });
        if (mesh.leaves.length) primitives.push({ attributes, indices: indices(mesh.leaves), material: 1 });
        return { name, primitives };
    });

    const json = {
        asset: { version: '2.0', generator },
        scene: 0,
        scenes: [{ nodes: nodes.map((_, i) => i) }],
        nodes: nodes.map((node, i) => ({ name: node.name, mesh: i })),
        meshes, materials: mats, textures, images, samplers, accessors, bufferViews,
        buffers: [{ byteLength }],
    };
    const bin = new Uint8Array(byteLength + ((4 - (byteLength % 4)) % 4));
    let at = 0;
    for (const c of chunks) { bin.set(c, at); at += c.length; }
    const text = new TextEncoder().encode(JSON.stringify(json));
    const jsonPad = (4 - (text.length % 4)) % 4;
    const jsonBytes = new Uint8Array(text.length + jsonPad).fill(0x20);
    jsonBytes.set(text);
    const total = 12 + 8 + jsonBytes.length + 8 + bin.length;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, jsonBytes.length, true); dv.setUint32(16, 0x4e4f534a, true);
    out.set(jsonBytes, 20);
    dv.setUint32(20 + jsonBytes.length, bin.length, true); dv.setUint32(24 + jsonBytes.length, 0x004e4942, true);
    out.set(bin, 28 + jsonBytes.length);
    return out;
}
