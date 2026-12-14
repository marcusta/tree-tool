// Light in the crown: how much of the open sky each point sees past the tree's own needles and its neighbours.
// docs/tree-architecture.md, "The self-organising loop" (the shadow under each shoot) and "Competition history".
//
// A grid holds the needle area of every cell. A point looks up through four pyramids, one to each quarter of the
// compass, with sides 45 degrees from straight up. A layer of needles `q` cells up is spread over the pyramid's
// section there, so the same needles take less the further up they are: a shadow that widens downwards, as in the report. The
// light left is exp(-extinction x needle area per section area), summed over the layers. Under an even canopy that is
// Beer's law, so a value of 0.15 is 15 % of what a point under the open sky gets, and needs no further scale.
//
// Neighbours are not grown. They stand round the tree as an even canopy of the site's height, from a distance outwards.
// The distance grows with their height, since a stand thins itself.

type V3 = readonly [number, number, number];

/** The profile's `light.*` inputs. */
export interface LightNumbers {
    /** A shoot with less of the open sky's light than this does not grow. */
    min: number;
    /** Nor does one with less than this part of what the best lit tenth of the tree's ends get: branches of one tree compete,
     *  so a tree with its top in the sun drops its low branches in more light than one that stands in shade. */
    minOfBest: number;
    /** What a square metre of needles (one side) over a square metre of ground takes: light = exp(-this x area). */
    extinction: number;
    /** The side of a grid cell. */
    cellM: number;
}

/** Trees round this one, from one year to another. */
export interface Neighbours {
    fromYear: number;
    /** The last year they stand. Default: they stay. */
    toYear?: number;
    /** The middle of the side they stand on, degrees: 0 along x, 90 along y. Default: all round. */
    towardsDeg?: number;
    /** How much of the compass they take up, degrees. Default 180 with a side, else 360. */
    widthDeg?: number;
    /** The part of the light that their whole canopy takes. */
    shade: number;
    /** Mean distance between trees as a part of their height. Their crowns begin half of it away. Default 0.2. */
    apart?: number;
    /** Their height over the site's. Default 1. */
    height?: number;
}

/** Mean distance over height in a stand that is thinned as it should (E; 0.15 is dense, 0.3 open). */
export const STAND_APART = 0.2;
/** Crowns of neighbours never begin closer than this: a young stand has its trees about two metres apart (E). */
const NEAREST_M = 1;
/** How much of their height the neighbours' crowns take (E; the report has 0.30 to 0.45 for a pine in a stand). */
const NEIGHBOUR_CROWN = 0.45;
/** Crowns are narrow at the top: the canopy above a point grows with this power of the depth (E). */
const NEIGHBOUR_FILL = 1.5;

/** What the canopy round the tree looks like one year. */
export interface Canopy { topM: number; baseM: number; fromM: number; shade: number; towards: number; half: number }

/** The neighbours that stand in a year, with the site's height then. */
export function canopies(all: readonly Neighbours[], year: number, siteM: number): Canopy[] {
    return all.filter(n => n.fromYear <= year && year <= (n.toYear ?? Infinity) && n.shade > 0).map(n => {
        const topM = siteM * (n.height ?? 1);
        return {
            topM, baseM: topM * (1 - NEIGHBOUR_CROWN), fromM: Math.max(NEAREST_M, topM * (n.apart ?? STAND_APART) / 2), shade: n.shade,
            towards: (n.towardsDeg ?? 0) * Math.PI / 180, half: (n.widthDeg ?? (n.towardsDeg === undefined ? 360 : 180)) / 2 * Math.PI / 180,
        };
    });
}

/** The directions a quarter looks in: two compass angles and two slopes, each an equal part of the pyramid's section. */
const AZIMUTHS = [Math.PI / 8, 3 * Math.PI / 8], SLOPES = [0.5, 0.87];

/** The part of a quarter's light that the neighbours let through, at a point. Quarter 0 is between x and y, the next ones follow
 *  counter-clockwise. The canopy is a ring round the tree's foot. */
export function throughNeighbours(list: readonly Canopy[], x: number, y: number, z: number, quarter: number): number {
    if (!list.length) return 1;
    let sum = 0;
    const rr = x * x + y * y;
    for (const az of AZIMUTHS) {
        const a = quarter * Math.PI / 2 + az, ux = Math.cos(a), uy = Math.sin(a), along = x * ux + y * uy;
        for (const slope of SLOPES) {
            let light = 1;
            for (const c of list) {
                if (z >= c.topM) continue;
                if (c.half < Math.PI) {
                    const off = Math.abs(((a - c.towards + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
                    if (off > c.half) continue;
                }
                // how far the ray goes before it meets the ring, and how high it is there
                const out = rr >= c.fromM ** 2 ? 0 : -along + Math.sqrt(along * along + c.fromM ** 2 - rr);
                const at = Math.max(c.baseM, z + out / slope);
                if (at < c.topM) light *= (1 - c.shade) ** (((c.topM - at) / (c.topM - c.baseM)) ** NEIGHBOUR_FILL);
            }
            sum += light;
        }
    }
    return sum / (AZIMUTHS.length * SLOPES.length);
}

/** The needles of a shoot: where, and their one-sided area. */
export interface Leaves { p: V3; areaM2: number }

/** The light of one year. Build it once from last year's tree and read it at every bud. */
export class Light {
    /** The grid's corner in cells, and its size. It sits at whole cells from the tree's foot, so a crown that grows does not
     *  move the cells. */
    private readonly low: V3;
    private readonly size: V3;
    /** Summed needle area per layer: at each grid point the area at lower x and y. */
    private readonly sums: Float64Array;
    /** For each grid point and quarter: the exponent from the tree's own needles, and the neighbours' part. */
    private readonly depths: Float32Array;
    private readonly past: Float32Array;

    constructor(leaves: readonly Leaves[], private readonly around: readonly Canopy[], private readonly n: LightNumbers) {
        const c = n.cellM, low = [0, 0, 0], high = [0, 0, 0];
        for (const { p } of leaves) for (let k = 0; k < 3; k++) { const at = Math.floor(p[k]! / c); low[k] = Math.min(low[k]!, at); high[k] = Math.max(high[k]!, at); }
        this.low = low as [number, number, number];
        this.size = [0, 1, 2].map(k => high[k]! - low[k]! + 1) as [number, number, number];
        const [nx, ny, nz] = this.size, row = nx + 1, layer = row * (ny + 1);
        this.sums = new Float64Array(layer * nz);
        for (const { p, areaM2 } of leaves) {
            const [i, j, k] = [0, 1, 2].map(a => Math.floor(p[a]! / c) - low[a]!) as [number, number, number];
            this.sums[k * layer + (j + 1) * row + i + 1]! += areaM2;
        }
        for (let k = 0; k < nz; k++) for (let j = 1; j <= ny; j++) for (let i = 1, line = 0; i <= nx; i++) {
            const at = k * layer + j * row + i;
            line += this.sums[at]!;
            this.sums[at] = line + this.sums[at - row]!;
        }
        this.depths = new Float32Array(layer * (nz + 1) * 4).fill(-1);
        this.past = new Float32Array(this.depths.length);
    }

    /** Works out one grid point when it is first asked for. */
    private corner(i: number, j: number, k: number): number {
        const [nx, ny, nz] = this.size, row = nx + 1, layer = row * (ny + 1), at = (k * layer + j * row + i) * 4, c = this.n.cellM;
        if (this.depths[at]! >= 0) return at;
        const sum = [0, 0, 0, 0], s = this.sums;
        for (let l = k; l < nz; l++) {
            // the pyramid's section in this layer: so many cells each way
            const wide = l - k + 1, base = l * layer, west = Math.max(0, i - wide), east = Math.min(nx, i + wide), south = base + Math.max(0, j - wide) * row, mid = base + j * row, north = base + Math.min(ny, j + wide) * row;
            if (s[base + layer - 1] === 0) continue;
            const per = this.n.extinction / (wide * wide * c * c);
            const ne = s[north + east]!, nm = s[north + i]!, nw = s[north + west]!, me = s[mid + east]!, mm = s[mid + i]!, mw = s[mid + west]!, se = s[south + east]!, sm = s[south + i]!, sw = s[south + west]!;
            sum[0]! += per * (ne - nm - me + mm);
            sum[1]! += per * (nm - nw - mm + mw);
            sum[2]! += per * (mm - mw - sm + sw);
            sum[3]! += per * (me - mm - se + sm);
        }
        const x = (i + this.low[0]) * c, y = (j + this.low[1]) * c, z = (k + this.low[2]) * c;
        for (let q = 0; q < 4; q++) { this.depths[at + q] = Math.max(0, sum[q]!); this.past[at + q] = throughNeighbours(this.around, x, y, z, q); }
        return at;
    }

    /** The light at a point as a part of the open sky's, 0 to 1. `own` are the needles of the shoot the point sits on:
     *  they do not shade it. `sides` gets the light of each quarter. */
    at(p: V3, own?: readonly Leaves[], sides: number[] = [0, 0, 0, 0]): number {
        const c = this.n.cellM, cell = [0, 0, 0], part = [0, 0, 0];
        for (let a = 0; a < 3; a++) {
            const x = Math.max(0, Math.min(this.size[a]!, p[a]! / c - this.low[a]!));
            cell[a] = Math.min(this.size[a]! - 1, Math.floor(x)); part[a] = x - cell[a]!;
        }
        const depth = [0, 0, 0, 0], past = [0, 0, 0, 0];
        for (let n = 0; n < 8; n++) {
            const i = cell[0]! + (n & 1), j = cell[1]! + (n >> 1 & 1), k = cell[2]! + (n >> 2);
            const w = (n & 1 ? part[0]! : 1 - part[0]!) * (n >> 1 & 1 ? part[1]! : 1 - part[1]!) * (n >> 2 ? part[2]! : 1 - part[2]!);
            if (w === 0) continue;
            const at = this.corner(i, j, k);
            for (let q = 0; q < 4; q++) { depth[q]! += w * this.depths[at + q]!; past[q]! += w * this.past[at + q]!; }
            if (own) for (const o of own) {
                const oi = Math.floor(o.p[0] / c) - this.low[0] - i, oj = Math.floor(o.p[1] / c) - this.low[1] - j, ok = Math.floor(o.p[2] / c) - this.low[2] - k;
                if (ok < 0 || oi > ok || oj > ok || oi < -ok - 1 || oj < -ok - 1) continue;
                depth[oi >= 0 ? (oj >= 0 ? 0 : 3) : (oj >= 0 ? 1 : 2)]! -= w * this.n.extinction * o.areaM2 / ((ok + 1) * c) ** 2;
            }
        }
        let sum = 0;
        for (let q = 0; q < 4; q++) sum += sides[q] = Math.exp(-Math.max(0, depth[q]!)) * past[q]!;
        return sum / 4;
    }
}

/** How one-sided the neighbours leave the sky half-way up a tree of this height: 0 even, 1 all of it on one side, and
 *  the compass angle of the open side. The tree's own crown is not in it. */
export function openSide(around: readonly Canopy[], heightM: number): { towardsDeg: number; asymmetry: number } {
    const light = [0, 1, 2, 3].map(q => throughNeighbours(around, 0, 0, heightM / 2, q)), sum = light.reduce((a, b) => a + b, 0);
    const x = light[0]! - light[1]! - light[2]! + light[3]!, y = light[0]! + light[1]! - light[2]! - light[3]!, off = Math.hypot(x, y) / sum;
    return { towardsDeg: off < 1e-9 ? 0 : Math.atan2(y, x) * 180 / Math.PI, asymmetry: off < 1e-9 ? 0 : Math.min(1, off) };
}
