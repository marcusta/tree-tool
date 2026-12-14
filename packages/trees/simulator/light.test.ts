// The light grid against cases with a known answer.
import { expect, test } from 'bun:test';
import { canopies, Light, openSide, throughNeighbours, type Leaves, type LightNumbers } from './light';

const n: LightNumbers = { min: 0.15, minOfBest: 0.3, extinction: 0.5, cellM: 0.25 };

/** An even layer of needles round the z axis: `lai` square metres over each square metre, `half` cells each way. */
function layer(lai: number, z: number, half = 30): Leaves[] {
    const out: Leaves[] = [], c = n.cellM;
    for (let i = -half; i < half; i++) for (let j = -half; j < half; j++) out.push({ p: [(i + 0.5) * c, (j + 0.5) * c, z], areaM2: lai * c * c });
    return out;
}

test('a tree without needles or neighbours stands under the open sky', () => {
    expect(new Light([], [], n).at([0, 0, 3])).toBe(1);
});

test('an even canopy takes light as Beer\'s law says, at any depth under it', () => {
    const light = new Light([...layer(2, 5.1), { p: [0, 0, 0.1], areaM2: 0 }], [], n);
    for (const z of [4.9, 4, 2.5, 0.6]) expect(light.at([0.1, -0.07, z])).toBeCloseTo(light.at([0, 0, 4]), 3);
    expect(light.at([0, 0, 4])).toBeCloseTo(Math.exp(-0.5 * 2), 3);
    expect(light.at([0, 0, 5.6])).toBe(1);
});

test('a shoot does not shade itself, and shades less the further down one looks', () => {
    const own: Leaves[] = [{ p: [0.1, 0.1, 5.1], areaM2: 0.05 }], light = new Light([...own, { p: [0, 0, 0], areaM2: 0 }], [], n);
    expect(light.at([0.1, 0.1, 5.1])).toBeLessThan(1);
    expect(light.at([0.1, 0.1, 5.1], own)).toBeCloseTo(1, 6);
    const down = [4.5, 3.5, 2, 0.5].map(z => light.at([0.1, 0.1, z]));
    for (let i = 1; i < down.length; i++) expect(down[i]!).toBeGreaterThan(down[i - 1]!);
});

test('needles to one side take the light of that quarter', () => {
    const sides = [0, 0, 0, 0];
    new Light([{ p: [0.6, 0.6, 4.1], areaM2: 0.5 }, { p: [0, 0, 3], areaM2: 0 }], [], n).at([0, 0, 3], undefined, sides);
    expect(sides[0]!).toBeLessThan(0.95);
    for (const q of [1, 2, 3]) expect(sides[q]!).toBeCloseTo(1, 6);
});

test('neighbours: the whole canopy takes its shade, its top none, and only in their years', () => {
    const all = [{ fromYear: 10, toYear: 40, shade: 0.8 }], stand = canopies(all, 30, 20);
    for (const q of [0, 1, 2, 3]) {
        expect(throughNeighbours(stand, 0, 0, 1, q)).toBeCloseTo(0.2, 6);
        expect(throughNeighbours(stand, 0, 0, 20, q)).toBe(1);
    }
    for (const [z, next] of [[5, 12], [12, 15], [15, 18]] as const) expect(throughNeighbours(stand, 0, 0, z, 0)).toBeLessThanOrEqual(throughNeighbours(stand, 0, 0, next, 0));
    expect(canopies(all, 9, 20)).toEqual([]);
    expect(canopies(all, 41, 20)).toEqual([]);
});

test('neighbours on one side leave the other side open', () => {
    const north = canopies([{ fromYear: 1, towardsDeg: 90, shade: 0.8 }], 50, 20), open = openSide(north, 20);
    expect(Math.abs(open.towardsDeg + 90)).toBeLessThan(1e-6);
    expect(open.asymmetry).toBeGreaterThan(0.2);
    expect(openSide(canopies([{ fromYear: 1, shade: 0.8 }], 50, 20), 20).asymmetry).toBe(0);
    expect(openSide([], 20)).toEqual({ towardsDeg: 0, asymmetry: 0 });
});

test('a point outside the grid still meets the neighbours at its own height', () => {
    const stand = canopies([{ fromYear: 1, shade: 0.8 }], 50, 20), light = new Light([{ p: [0, 0, 19], areaM2: 0.01 }], stand, n);
    expect(light.at([0, 0, 2])).toBeLessThan(0.3);
});
