// bun test scripts/lab-link
// The whole method is checked against Unity itself by a save (README "Save": the shown and the built tree's pictures
// agree to under 0.1 of 255 per pixel with these tangents, against 1.3 with Mesh.RecalculateTangents). These tests
// hold the properties that comparison rests on.
import { expect, test } from 'bun:test';
import { mikkTangents } from './tangents';

/** A unit quad in the xz plane seen from above (normal +y), u along `uAxis` (+1: along +x, -1: mirrored). */
const quad = (x0: number, uAxis: 1 | -1) => ({
    pos: [x0, 0, 0, x0 + 1, 0, 0, x0 + 1, 0, 1, x0, 0, 1],
    uv: uAxis === 1 ? [0, 0, 1, 0, 1, 1, 0, 1] : [1, 0, 0, 0, 0, 1, 1, 1],
});

test('a flat quad: the tangent is the direction u grows in, at right angles to the normal, unit length', () => {
    const q = quad(0, 1);
    const pos = Float32Array.from(q.pos), nrm = Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), uv = Float32Array.from(q.uv);
    const idx = Uint32Array.from([0, 2, 1, 0, 3, 2]);
    const { tangents, added } = mikkTangents(pos, nrm, uv, idx);
    expect(added).toEqual([]);
    for (let v = 0; v < 4; v++) {
        expect(tangents[4 * v]).toBeCloseTo(1, 6);
        expect(tangents[4 * v + 1]).toBeCloseTo(0, 6);
        expect(tangents[4 * v + 2]).toBeCloseTo(0, 6);
        expect(Math.abs(tangents[4 * v + 3]!)).toBe(1);
    }
    expect(new Set([tangents[3], tangents[7], tangents[11], tangents[15]]).size).toBe(1);
});

test('a soft normal leaning into the card: the tangent is projected off it, still unit length', () => {
    const q = quad(0, 1), s = Math.SQRT1_2;
    const pos = Float32Array.from(q.pos), nrm = Float32Array.from([s, s, 0, s, s, 0, s, s, 0, s, s, 0]), uv = Float32Array.from(q.uv);
    const { tangents } = mikkTangents(pos, nrm, uv, Uint32Array.from([0, 2, 1, 0, 3, 2]));
    for (let v = 0; v < 4; v++) {
        const [x, y, z] = [tangents[4 * v]!, tangents[4 * v + 1]!, tangents[4 * v + 2]!];
        expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6);
        expect(x * s + y * s).toBeCloseTo(0, 6);
        expect(x).toBeGreaterThan(0);
    }
});

test('two quads sharing an edge, the second with mirrored uv: the shared vertices are split, one tangent each way', () => {
    // vertices 1 and 2 are shared; the first quad's u runs +x, the second's -x
    const pos = Float32Array.from([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 2, 0, 0, 2, 0, 1]);
    const nrm = Float32Array.from(Array.from({ length: 6 }, () => [0, 1, 0]).flat());
    const uv = Float32Array.from([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1]);
    const idx = Uint32Array.from([0, 2, 1, 0, 3, 2, 1, 5, 4, 1, 2, 5]);
    const { tangents, added } = mikkTangents(pos, nrm, uv, idx);
    expect(added.slice().sort()).toEqual([1, 2]);
    expect(tangents.length).toBe(8 * 4);
    // the first quad keeps the vertices it had, the second uses the copies
    expect(Array.from(idx.slice(0, 6))).toEqual([0, 2, 1, 0, 3, 2]);
    for (const c of idx.slice(6)) if (c !== 4 && c !== 5) expect(c).toBeGreaterThanOrEqual(6);
    const firstW = tangents[3]!;
    for (const v of [0, 1, 2, 3]) { expect(tangents[4 * v]).toBeCloseTo(1, 6); expect(tangents[4 * v + 3]).toBe(firstW); }
    for (const v of [4, 5, 6, 7]) { expect(tangents[4 * v]).toBeCloseTo(-1, 6); expect(tangents[4 * v + 3]).toBe(-firstW); }
});

test('a vertex no triangle uses keeps the default tangent', () => {
    const q = quad(0, 1);
    const pos = Float32Array.from([...q.pos, 9, 9, 9]), nrm = Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), uv = Float32Array.from([...q.uv, 0, 0]);
    const { tangents } = mikkTangents(pos, nrm, uv, Uint32Array.from([0, 2, 1, 0, 3, 2]));
    expect(Array.from(tangents.slice(16))).toEqual([1, 0, 0, -1]);
});
