// The stem: a leader shoot a year, the way it leans, and its thickness from the height it has reached.
// docs/tree-architecture.md, "Trunk taper and flare" (the form) and "Asymmetry comes from light and wind" (the lean).
//
// The yearly part keeps its state in `StemGrowth` and reads only what has happened so far. The thickness is computed
// from the stem's length at any year, so it needs no state. Until part 3 the girth follows the height: the wood that
// the branches above need is not there to count.
import type { TreeRng } from '../rng';
import { BREAST_M } from './site';
import type { SideLight } from './settings';

type V3 = [number, number, number];

/** The profile's `stem.*` inputs. */
export interface StemNumbers {
    /** How much a year's shoot differs from the site's mean shoot: standard deviation over mean. */
    yearSpread: number;
    /** How much of a good or bad year stays the year after (first-order autocorrelation). */
    yearMemory: number;
    /** Stem diameter as a part of an open-grown tree's of the same height. Provisional: part 3 computes the girth. */
    girthPart: number;
    /** Relative height where the butt's curve meets the middle's. */
    taperBend: number;
    /** The taper's power at the ground, along the middle and at the tip. Higher = thins faster. */
    taperButt: number;
    taperMid: number;
    taperTop: number;
    /** Diameter of the leader's own tip. */
    tipM: number;
    /** The leader's angle from straight up with all light on one side, for a species that follows it fully. */
    leanMaxDeg: number;
    /** How far this species follows it. */
    leanPart: number;
    /** The part of the way back to its set direction that the leader turns in a year. */
    turnPart: number;
    /** What each year turns the leader by chance, standard deviation. */
    wanderDeg: number;
}

/** Where the leader's tip was at the end of a year. */
export interface StemNode { year: number; p: V3; /** Metres from the ground along the stem. */ along: number }

export interface StemGrowth { nodes: StemNode[]; /** The leader's slope from straight up, radians along x and y. */ tilt: [number, number]; weather: number }

export const startStem = (): StemGrowth => ({ nodes: [{ year: 0, p: [0, 0, 0], along: 0 }], tilt: [0, 0], weather: 0 });

const RAD = Math.PI / 180;

/** The site's year as a multiple of its mean shoot, 1 on average. */
function yearFactor(stem: StemGrowth, n: StemNumbers, weather: TreeRng): number {
    const sd = Math.sqrt(Math.log(1 + n.yearSpread ** 2));
    stem.weather = stem.nodes.length === 1 ? weather.normal(sd) : n.yearMemory * stem.weather + Math.sqrt(1 - n.yearMemory ** 2) * weather.normal(sd);
    return Math.exp(stem.weather - sd * sd / 2);
}

/** One year: `siteM` is what the site's mean height gained in it. The shoot is never longer to make up for a year
 *  lost, so a leader that fell behind stays behind. */
export function stemYear(stem: StemGrowth, n: StemNumbers, siteM: number, light: SideLight | undefined, weather: TreeRng, chance: TreeRng): void {
    const last = stem.nodes[stem.nodes.length - 1]!, shootM = siteM * yearFactor(stem, n, weather);
    const set = light ? n.leanPart * light.asymmetry * n.leanMaxDeg * RAD : 0, towards = (light?.towardsDeg ?? 0) * RAD;
    const aim = [set * Math.cos(towards), set * Math.sin(towards)] as const;
    stem.tilt = [0, 1].map(i => stem.tilt[i]! + n.turnPart * (aim[i]! - stem.tilt[i]!) + chance.normal(n.wanderDeg * RAD)) as [number, number];
    const angle = Math.hypot(...stem.tilt), out = angle > 0 ? Math.sin(angle) / angle : 0;
    const d: V3 = [stem.tilt[0] * out, stem.tilt[1] * out, Math.cos(angle)];
    stem.nodes.push({ year: last.year + 1, p: [0, 1, 2].map(i => last.p[i]! + d[i]! * shootM) as V3, along: last.along + shootM });
}

/** Below this length a young stem has the proportions it has here: the diameters of trees this small are not known. */
const YOUNG_M = 6;
/** How late the middle's power goes over to the tip's. */
const TOP_LATE = 4;

/** Breast-height diameter of an open-grown pine of a height, metres: the 5 % quantile of height over diameter (P15),
 *  read the other way. Provisional, as StemNumbers.girthPart. */
const openGirthM = (heightM: number): number => Math.exp((Math.log(heightM) + 0.3449) / 0.9326) / 100;

/** The stem's diameter in metres at a distance along it from the ground, for a stem of this length: the reduced Kozak
 *  curve d = d0 * X^b(Z), Z the relative height, X = (1 - sqrt Z) / (1 - sqrt bend). b goes from the butt's power to the
 *  middle's at the bend and to the tip's at the top. */
export function stemForm(n: StemNumbers, lengthM: number): (alongM: number) => number {
    if (lengthM <= 0) return () => n.tipM;
    const curve = (along: number, length: number): number => {
        const z = Math.max(0, Math.min(1, along / length)), x = (1 - Math.sqrt(z)) / (1 - Math.sqrt(n.taperBend));
        const power = z < n.taperBend ? n.taperMid + (n.taperButt - n.taperMid) * (1 - z / n.taperBend)
            : n.taperMid + (n.taperTop - n.taperMid) * ((z - n.taperBend) / (1 - n.taperBend)) ** TOP_LATE;
        return x ** power;
    };
    const known = Math.max(YOUNG_M, lengthM);
    const scale = n.girthPart * openGirthM(known) / curve(BREAST_M, known) * (lengthM / known);
    return along => Math.max(n.tipM, scale * curve(along, lengthM));
}
