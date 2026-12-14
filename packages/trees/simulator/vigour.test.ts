// The division of vigour against cases that can be worked out by hand.
import { expect, test } from 'bun:test';
import { divide, type Fork } from './vigour';

const axis = (parent: number, node: number, nodes: number): Fork => ({ parent, from: { node }, nodes: { length: nodes } });
/** A stem of four shoots with two side axes at each of the two lower whorls. */
const TREE = [axis(-1, 0, 5), axis(0, 1, 4), axis(0, 1, 4), axis(0, 2, 3), axis(0, 2, 3)], NONE = TREE.map(() => []);

test('a new whorl in the leader\'s light has the leader\'s vigour, whatever lambda is', () => {
    for (const lambda of [0.46, 0.5, 0.54]) {
        const v = divide([axis(-1, 0, 3)], [1], [[1, 1, 1, 0.5, 0]], lambda);
        expect(v.tips).toEqual([1]);
        [1, 1, 1, 0.5, 0].forEach((light, k) => expect(v.buds[0]![k]!).toBeCloseTo(light, 12));
    }
});

test('without a favoured axis every end gets vigour by its own light', () => {
    const light = [0.9, 0.2, 0.6, 0.3, 0.9];
    divide(TREE, light, NONE, 0.5).tips.forEach((v, i) => expect(v).toBeCloseTo(light[i]! / 0.9, 12));
});

test('with the axis that goes on favoured, a lower branch has less than a higher one in the same light', () => {
    const { tips } = divide(TREE, [1, 1, 1, 1, 1], NONE, 0.54);
    // upper whorl: 1. Lower: the stem above it holds 0.54 + 2 * 0.46 = 1.46 over three ends, so 1.46 / 3 / 0.54
    expect(tips[3]!).toBeCloseTo(1, 12);
    expect(tips[1]!).toBeCloseTo(1.46 / 3 / 0.54, 12);
    expect(tips[1]!).toBe(tips[2]!);
});

test('the order of the side axes does not matter, and an end without light gets nothing', () => {
    const a = divide(TREE, [1, 0.2, 0.7, 0.4, 0], NONE, 0.54).tips, b = divide(TREE, [1, 0.7, 0.2, 0, 0.4], NONE, 0.54).tips;
    [0, 2, 1, 4, 3].forEach((from, i) => expect(b[i]!).toBeCloseTo(a[from]!, 12));
    expect(a[4]).toBe(0);
    expect(divide(TREE, [0, 0, 0, 0, 0], NONE, 0.54).tips).toEqual([0, 0, 0, 0, 0]);
});
