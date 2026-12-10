// The .glb writer: a valid container whose accessors fit the tree, axes turned to Y up, wind data in COLOR_0.
import { expect, test } from 'bun:test';
import { generateTree } from '../generator';
import { presetParams, species } from '../species';
import { treeGlb } from './gltf';

test('a park broadleaf .glb: header, one node per level, two primitives, Y up', () => {
    const sp = species('park-broadleaf');
    const tree = generateTree(presetParams('park-broadleaf', 'park'), sp.materials, 1, sp.lods);
    const glb = treeGlb(tree.lods.map((mesh, i) => ({ name: `LOD${i}`, mesh })), {
        bark: { name: 'Bark', baseColor: { uri: 'textures/bark.jpg' } },
        leaves: { name: 'Leaves', baseColor: { uri: 'textures/leaf atlas.png', clamp: true }, alphaCutoff: 0.4, doubleSided: true },
    });
    const dv = new DataView(glb.buffer);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
    expect(dv.getUint32(8, true)).toBe(glb.length);
    const jsonLength = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength)));
    const binLength = dv.getUint32(20 + jsonLength, true);
    expect(json.buffers[0].byteLength).toBeLessThanOrEqual(binLength);
    expect(json.nodes.map((n: { name: string }) => n.name)).toEqual(['LOD0', 'LOD1', 'LOD2']);
    expect(json.images[1].uri).toBe('textures/leaf%20atlas.png');
    const mesh = json.meshes[0], lod = tree.lods[0]!;
    expect(mesh.primitives.length).toBe(2);
    const pos = json.accessors[mesh.primitives[0].attributes.POSITION];
    expect(pos.count).toBe(lod.positions.length / 3);
    expect(json.accessors[mesh.primitives[1].indices].count).toBe(lod.leaves.length);
    // z up -> y up: the tree's height is the accessor's y range
    expect(pos.max[1]).toBeCloseTo(tree.heightM, 1);
    expect(json.accessors[mesh.primitives[0].attributes.COLOR_0].type).toBe('VEC4');
    expect(json.materials[1].alphaMode).toBe('MASK');
    for (const v of json.bufferViews) expect(v.byteOffset % 4).toBe(0);
});
