// How high the trees of a site are at each age. A tree setting, as its age is: the site gives the leader's longest
// shoot of each year, and the crown's size is never given.
//
// Scots pine: Hägglund's curves for the dominant height of Swedish stands (Hä74), in the form the R package
// `forester` gives them. A site index of 24 means 24 m at 100 years. The curve starts at breast height. The years
// below it follow a curve of our own (E) that meets it at 1.3 m and at its first year's pace.

export const BREAST_M = 1.3;

export interface Hagglund { curve: 'hagglund-1974-pine'; /** Dominant height at 100 years, metres. */ index: number; regeneration?: 'natural' | 'planted' }
/** A curve given as [age, height] pairs, straight between them and level after the last. It starts at [0, 0]. */
export interface Points { curve: 'points'; points: [number, number][] }
export type SiteCurve = Hagglund | Points;

/** The site indices and the age the curves' own material covers. Outside them a height is an estimate. */
export const HAGGLUND_INDEX = [14, 28] as const, HAGGLUND_AGE = 120;

/** The height in metres at an age in years. Never falls. */
export function siteHeight(site: SiteCurve): (age: number) => number {
    return site.curve === 'points' ? pointCurve(site.points) : hagglundPine(site.index, site.regeneration ?? 'natural');
}

/** What to know about a height read from the curve at this age, or undefined when its material covers it. */
export function siteNote(site: SiteCurve, age: number): string | undefined {
    if (site.curve !== 'hagglund-1974-pine') return undefined;
    const [low, high] = HAGGLUND_INDEX;
    if (site.index < low || site.index > high) return `site index ${site.index} is outside ${low} to ${high}, the curves' material`;
    return age > HAGGLUND_AGE ? `${age} years is beyond the curves' ${HAGGLUND_AGE}: the height is an estimate` : undefined;
}

function pointCurve(points: [number, number][]): (age: number) => number {
    const all: [number, number][] = [[0, 0], ...points];
    for (let i = 1; i < all.length; i++) {
        if (!(all[i]![0] > all[i - 1]![0]) || !(all[i]![1] >= all[i - 1]![1])) throw Error(`The site curve's point ${i} is not older than the one before it, or lower.`);
    }
    return age => {
        const next = all.findIndex(p => p[0] >= age);
        if (next < 0) return all[all.length - 1]![1];
        if (next === 0) return 0;
        const [a, ha] = all[next - 1]!, [b, hb] = all[next]!;
        return ha + (hb - ha) * (age - a) / (b - a);
    };
}

function hagglundPine(index: number, regeneration: 'natural' | 'planted'): (age: number) => number {
    if (!(index >= 8 && index <= 40)) throw Error(`The site index ${index} is not a height in metres at 100 years (8 to 40).`);
    // the years to breast height depend on the curve and the curve on them: a few rounds settle it
    let years = 10, c = curveThrough(index, 100 - years);
    for (let i = 0; i < 60; i++) { years = yearsToBreast(c, regeneration); c = curveThrough(index, 100 - years); }
    const above = (age: number): number => BREAST_M + c.top / 10 * (1 - Math.exp(-(age - years) * c.rate)) ** c.power;
    const start = Math.max(1, Math.min(4, years * (above(years + 1) - BREAST_M) / BREAST_M));
    return age => age <= 0 ? 0 : age < years ? BREAST_M * (age / years) ** start : above(age);
}

interface Curve { /** Decimetres above breast height that the curve nears. */ top: number; rate: number; power: number }

/** The curve that is `heightM` high at an age counted from breast height. */
function curveThrough(heightM: number, breastAge: number): Curve {
    const aim = heightM * 10 - 13;
    let low = 10, high = 600, c: Curve = { top: 0, rate: 0, power: 1 };
    for (let i = 0; i < 60; i++) {
        const a = (low + high) / 2;
        c = {
            top: 1.0075 * a,
            rate: Math.max(1e-4, 1.0002e-4 + 9.5953 * a ** 1.3755 / 1e6),
            power: 1 / (1 - Math.min(0.95, 0.066074 + 4.4189e5 / a ** 2.9134)),
        };
        if (c.top * (1 - Math.exp(-breastAge * c.rate)) ** c.power < aim) low = a; else high = a;
    }
    return c;
}

function yearsToBreast(c: Curve, regeneration: 'natural' | 'planted'): number {
    // the years from breast height to 2.6 m
    const t = -Math.log(1 - (13 / c.top) ** (1 / c.power)) / c.rate;
    return Math.min(50, 7.4624 + 0.11672 * t * t - (regeneration === 'planted' ? 0.39276 * t : 0));
}
