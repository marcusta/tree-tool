import { describe, expect, test } from 'bun:test';
import { generateTreeParts, TreeRng, type V3 } from './generator';
import { mountNeedles, type Shoot, WEAK_SKY } from './needles';
import { subtree, treeParts } from './parts';
import { presetLods, presetParams, species } from './species';

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v: V3): number => Math.hypot(v[0], v[1], v[2]);
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Metres from a point to a line of points. */
const off = (p: V3, pts: V3[]): number => Math.min(...pts.slice(1).map((b, i) => {
    const a = pts[i]!, d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / Math.max(1e-12, dot(d, d))));
    return len(sub(p, [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]));
}));

const rules = { cardM: 0.8, needledM: 1.3, stepM: 0.2, part: 0.6, upward: 0.25, scatter: 0.5, dry: 1 };
const branch = (metres: number, sky: number, more: Partial<Shoot> = {}): Shoot =>
    ({ pts: [0, 1, 2, 3, 4].map((i): V3 => [metres * i / 4, 0, 5 + 0.1 * i]), sky, ...more });
const many = (shoot: Shoot, more: Partial<typeof rules> = {}) =>
    Array.from({ length: 40 }, (_, i) => mountNeedles(shoot, { ...rules, ...more }, new TreeRng(i + 1)));

describe('where needle cards sit on a branch', () => {
    test('every card has its foot on the wood, its width square to its length', () => {
        const shoot = branch(2, 1);
        for (const cards of many(shoot)) for (const c of cards) {
            expect(off(c.p, shoot.pts)).toBeLessThan(1e-6);
            expect(Math.abs(dot(c.axis, c.across))).toBeLessThan(1e-6);
            expect(len(c.across)).toBeCloseTo(1, 6);
        }
    });

    test('the outer end is needled and the inner wood is bare', () => {
        for (const metres of [0.5, 1.5, 4]) {
            const shoot = branch(metres, 1), total = len(sub(shoot.pts[4]!, shoot.pts[0]!));
            for (const cards of many(shoot)) for (const c of cards.slice(1)) expect(c.back).toBeLessThanOrEqual(Math.min(rules.part * total, rules.needledM) + 1e-6);
        }
    });

    test('`part` and `needledM` say how far in the needles go, `stepM` how close they sit', () => {
        const shoot = branch(2, 1), inmost = (more: Partial<typeof rules>): number => Math.max(...many(shoot, more).flat().map(c => c.back));
        expect(inmost({ part: 0.3 })).toBeLessThan(0.65);
        expect(inmost({ part: 1, needledM: 3 })).toBeGreaterThan(1.7);
        const count = (stepM: number): number => many(shoot, { stepM }).flat().length;
        expect(count(0.1)).toBeGreaterThan(1.6 * count(0.2));
    });

    test('a young tree\'s short branch is needled along its length, with every card\'s foot on it', () => {
        for (const metres of [1, 1.5, 2]) {
            const shoot = branch(metres, 1), total = len(sub(shoot.pts[4]!, shoot.pts[0]!));
            for (const cards of many(shoot, { cardM: 0.5, part: 1, needledM: 3, stepM: 0.15 })) {
                const backs = cards.map(c => c.back).sort((a, b) => a - b);
                expect(backs[backs.length - 1]!).toBeGreaterThan(total - 0.3);
                for (let i = 1; i < backs.length; i++) expect(backs[i]! - backs[i - 1]!).toBeLessThan(0.3);
                for (const c of cards) expect(off(c.p, shoot.pts)).toBeLessThan(1e-6);
            }
        }
    });

    test('the first card runs on from the twig: its foot is back on the wood and its end past the tip', () => {
        const shoot = branch(2, 1), tip = shoot.pts[4]!;
        for (const [c] of many(shoot)) {
            expect(c!.back).toBeGreaterThan(0.1);
            expect(c!.axis[0]).toBeGreaterThan(0.6);
            expect(c!.p[0] + c!.axis[0] * c!.len).toBeGreaterThan(tip[0]);
        }
    });

    test('side cards stand clear of a fork', () => {
        const shoot = branch(1.2, 1, { forks: [3] }), fork = shoot.pts[3]!;
        for (const cards of many(shoot)) for (const c of cards) {
            if (c.back > 0.25) expect(len(sub(c.p, fork))).toBeGreaterThan(0.15);
        }
    });

    test('only the innermost card is dry, far more often on a shaded branch', () => {
        const dry = (sky: number): number => many(branch(2, sky)).filter(cards => {
            const brown = cards.filter(c => c.dry);
            expect(brown.length).toBeLessThanOrEqual(1);
            if (brown.length) expect(brown[0]!.back).toBe(Math.max(...cards.map(c => c.back)));
            return brown.length > 0;
        }).length;
        expect(dry(0)).toBeGreaterThan(30);
        expect(dry(2 * WEAK_SKY)).toBeLessThan(12);
        for (const cards of many(branch(2, 0), { dry: 0 })) expect(cards.some(c => c.dry)).toBe(false);
    });

    test('a branch in the light carries more needle than a shaded one', () => {
        const metres = (sky: number): number => many(branch(1, sky)).flat().reduce((s, c) => s + c.len, 0);
        expect(metres(1)).toBeGreaterThan(1.2 * metres(0));
    });
});

describe('the pine\'s needles', () => {
    const dried = species('pine').materials.sprites!.flatMap((s, i) => s.dry ? [i] : []);
    const trees = [1, 2, 3, 4].map(seed => generateTreeParts(presetParams('pine', 'full'), species('pine').materials, seed, presetLods(species('pine'), 'full')).skeleton);

    test('every card stands on a branch or on the stem\'s leader', () => {
        for (const k of trees) {
            const wood = [k.trunk, ...k.limbs, ...k.sides, ...k.twigs].map(b => b.pts);
            for (const c of k.cards) expect(wood.some(pts => off(c.p, pts) < 0.01)).toBe(true);
        }
    });

    test('a few are dry, none of them at the top of the crown', () => {
        for (const k of trees) {
            const dry = k.cards.filter(c => dried.includes(c.sprite));
            expect(dry.length).toBeGreaterThan(5);
            expect(dry.length).toBeLessThan(0.08 * k.cards.length);
            expect(Math.max(...dry.map(c => c.p[2]))).toBeLessThan(Math.max(...k.cards.map(c => c.p[2])));
        }
    });

    test('dead branches carry none', () => {
        for (const k of trees) {
            const parts = treeParts(k), bare = parts.filter((p, i) => p.kind === 'limb' && !subtree(parts, i).cards.length);
            expect(bare.length).toBeLessThan(0.5 * k.limbs.length);
        }
    });

    test('the presets that do not ask for it never get a dry sprite', () => {
        const { skeleton: veteran } = generateTreeParts(presetParams('pine', 'veteran-slope'), species('pine').materials, 1);
        expect(veteran.cards.some(c => dried.includes(c.sprite))).toBe(false);
        const windswept = presetParams('pine', 'windswept');
        const { skeleton: noDry } = generateTreeParts({ ...windswept, needles: { ...windswept.needles, dry: 0 } }, species('pine').materials, 1);
        expect(noDry.cards.some(c => dried.includes(c.sprite))).toBe(false);
    });
});
