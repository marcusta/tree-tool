// The foot of a stem: where it widens into the buttresses of its main roots and goes into the ground.
//
// The rule (docs/tree-architecture.md, "Trunk taper and flare"): below a height of
// 0.5-1.0 stem diameters (0.3-0.5 for pine and birch) the stem's radius gains one lobe per main root,
//     r(az, h) = r_stem(h) * (1 + A(h) * sum_j bump(az - az_j)),
// with A rising from 0 at that height to 0.3-0.8 at the ground line, 5-8 lobes on beech, oak and spruce, 4-7 on pine,
// 4-6 on birch. Those numbers are the report's own estimates, so the shape is set against photographs of park trees
// on grass: a foot about 1.5-1.9 times the stem's width at the ground line; one or two big roots and some smaller
// ones; each root a round ridge that is broad and faint where it leaves the stem a stem's width up, and narrower and
// distinct at the ground, where it goes into the turf; between two roots a hollow that is widest at the ground and
// closes upwards like an arch. Exposure adds short, tapering extensions where the strongest roots meet the soil.
//
// The rule's bump is therefore a root's own cross-section: each root is a round tube. At its top it is the stem
// itself (the stem's radius, on the stem's axis); downwards its axis moves out and the tube thins to the root's
// thickness. The foot at an azimuth is the stem or the root that stands out farthest there, with a fillet where a
// root meets the stem. Everything is relative to the stem's radius just above the foot, so the stem keeps its taper.

export interface FootParams {
    /** Roots with a buttress, one lobe each. 0 = no foot of this kind (TreeParams.flare shapes the foot, as before). */
    lobes: number;
    /** Above `lobes`: each tree draws its own number of roots, from `lobes` to this. 0 or unset = always `lobes`. */
    lobesMax?: number;
    /** The height where the tallest buttress leaves the stem, in stem diameters at breast height. */
    heightDbh: number;
    /** What the strongest root adds to the radius at the ground line, as a part of the radius there. */
    amount: number;
    /** The swell of the whole foot at the ground line, the roots aside: the hollows stand this much outside the stem. */
    swell: number;
    /** The part of a root's gain that comes in the last hand's breadth above the ground line, where the top of the
     *  root runs out into the soil. 0 = the buttress meets the ground at its own slope. */
    toe: number;
    /** How high the toe reaches, in stem diameters at breast height (it fades by 1/e there): higher, and a root's
     *  top runs out over the ground in a longer, flatter slope. Default TOE_HEIGHT. */
    toeHeight?: number;
    /** 0..1: each root runs on out along the ground as a tapering root of its own and sinks into it (the generator's
     *  surface roots, from the lobes' places and strengths), this much of it above the soil. 0 = none. */
    roots?: number;
    /** 0..1: how unlike the roots are in strength, thickness, height and spacing. */
    uneven: number;
    /** Variation between trees in overall spread, height and dominance of the taller shoulders. */
    variation?: number;
    /** What a root's crest keeps as a rib up the stem, as a part of the radius at the ground line. */
    ribs: number;
    /** How far the foot goes on below the ground line, metres: it stays closed on sloping ground. */
    sinkM: number;
}

export interface FootLobe {
    /** Azimuth of the crest at the ground line, radians, rising from root to root (the last under the first + 2 pi). */
    az: number;
    /** Strength, 1 for the strongest root. */
    k: number;
    /** The height where the root leaves the stem, metres. */
    topM: number;
    /** How far the crest turns round the stem from the ground line to the root's top, radians. */
    lean: number;
    /** The root's own radius at the ground line, as a part of the stem's radius. */
    root: number;
}

export interface Foot { lobes: FootLobe[]; topM: number; amount: number; swell: number; ribs: number; sinkM: number;
    /** The toe's part of a root's gain, and the height it fades by 1/e in, metres. */
    toe: number; toeM: number; fluting: number; exposure: number;
    /** FootParams.roots. */
    roots: number }

/** A buttress in profile: its crest's gain is t^PROFILE, t running from 0 where it leaves the stem to 1 at the ground
 *  line (and on past 1 below it). Above 1 the crest is tangent to the stem at its top and steepens all the way down,
 *  the hollow curve of a root's upper side; at 1.7 a third of the gain is there half way down, as on the park trees
 *  photographed (at 2.4 the stem stood straight to a hand above the ground and then flared like a skirt). */
export const FOOT_PROFILE = 1.7;
/** The toe fades by 1/e in this part of the stem's diameter. Below the ground line it runs on out and turns down:
 *  it gains TOE_DIVE times as much again at the most (a foot that spread without end would stand out of a slope). */
const TOE_HEIGHT = 0.12, TOE_DIVE = 1.5;
const SWELL_PROFILE = 2;
/** The swell starts this much above the tallest root's top. */
const SWELL_TOP = 1.15;
/** A rib fades by 1/e every RIB_FADE root heights, and is this many root radii wide (radians per radius). */
const RIB_FADE = 1.5, RIB_WIDTH = 0.8;
/** The strongest root's radius at the ground line, as a part of the stem's; and the weakest's part of that. */
const ROOT = 0.42, ROOT_WEAK = 0.65;
/** How soon a root thins from the stem's radius to its own on the way down (the power of t): lower, and the roots
 *  are narrow ridges high on the stem; higher, and they are broad until just above the ground. */
const EMERGE = 1.5;
/** A buttress is widest where it joins the stem: its tube is this much thicker than the thinnest that would still
 *  meet the stem without an overhang (which one radius per azimuth could not draw). */
const NECK = 1.15;
/** The fillet where a root's flank meets the stem, as a part of the stem's radius. */
const FILLET = 0.05;

const PI = Math.PI, TAU = 2 * Math.PI;
const wrap = (a: number): number => {
    let d = (a + PI) % TAU;
    if (d < 0) d += TAU;
    return d - PI;
};
/** The way from azimuth a to b going up, 0..TAU. */
const ahead = (a: number, b: number): number => ((b - a) % TAU + TAU) % TAU;
/** A faint swelling on a crest: 1 on it, 0 from the half width out, no crease. */
const bump = (d: number, w: number): number => { const x = Math.abs(d) / w; return x >= 1 ? 0 : Math.cos(0.5 * Math.PI * x) ** 2; };

/** The foot of one tree. `rand` gives numbers in 0..1 (the tree's own stream for its foot). */
export function growFoot(p: FootParams, dbhM: number, rand: () => number, fluting = 0, exposure = 0): Foot {
    const least = Math.round(p.lobes), most = Math.round(p.lobesMax ?? 0);
    // no draw without a range, so that a fixed number of roots leaves the stream as it was
    const n = Math.max(2, most > least ? least + Math.floor(rand() * (most - least + 1)) : least), u = Math.max(0, Math.min(1, p.uneven));
    const first = rand() * TAU, spacing = TAU / n;
    const az = Array.from({ length: n }, (_, j) => first + (j + (rand() - 0.5) * 0.44 * u) * spacing);
    // one or two big roots and smaller ones: one is the strongest, one strong, the rest weaker, dealt out round the
    // stem in a random order
    const sizes = Array.from({ length: n }, (_, j) => j === 0 ? 1 : j === 1 ? 0.6 + 0.35 * rand() : 0.3 + 0.4 * rand());
    for (let j = n - 1; j > 0; j--) { const i = Math.floor(rand() * (j + 1)); [sizes[j], sizes[i]] = [sizes[i]!, sizes[j]!]; }
    let topM = Math.max(0.05, p.heightDbh * dbhM);
    const lobes = az.map((a, j): FootLobe => {
        const k = 1 - u * (1 - sizes[j]!);
        return {
            az: a, k,
            topM: topM * (0.5 + 0.5 * k) * (1 - 0.1 * u * rand()),
            lean: (rand() - 0.5) * 0.25 * u,
            root: ROOT * (ROOT_WEAK + (1 - ROOT_WEAK) * k),
        };
    });
    lobes.reduce((a, b) => (b.k > a.k ? b : a)).topM = topM;   // `heightDbh` is where the foot begins
    // Draw these after the individual lobes so tuning the whole foot never rotates its roots.
    const variation = Math.max(0, Math.min(1, p.variation ?? 0));
    const spread = variation * (2 * rand() - 1);
    const lift = 1 + variation * (0.32 * rand() - 0.16);
    topM *= lift;
    for (const lobe of lobes) {
        lobe.topM *= lift * (1 - 0.35 * variation * (1 - lobe.k));
        lobe.lean *= 1 + variation;
    }
    return { lobes, topM, fluting, exposure: Math.max(0, Math.min(1, exposure)), amount: p.amount * (1 + 0.18 * spread), swell: p.swell * (1 + 0.28 * spread), ribs: p.ribs, sinkM: Math.max(0, p.sinkM), toe: Math.max(0, Math.min(0.8, p.toe)), toeM: (p.toeHeight ?? TOE_HEIGHT) * dbhM, roots: Math.max(0, Math.min(1, p.roots ?? 0)) };
}

/** One root at a height: a round tube of radius `rho` with its axis `c` from the stem's (both as parts of the stem's
 *  radius), its crest at `az`; what the crest stands outside the stem by (`gain`); and its rib. */
interface Tube { az: number; gain: number; c: number; rho: number; rib: number; ribW: number }

function tubeAt(foot: Foot, L: FootLobe, hM: number): Tube {
    const t = Math.max(0, (L.topM - hM) / L.topM);
    // the buttress from its top down, and the toe in the last hand's breadth (below the ground line it runs on, then dives)
    const gain = foot.amount * L.k * ((1 - foot.toe) * t ** FOOT_PROFILE
        + foot.toe * (hM >= 0 ? Math.exp(-hM / foot.toeM) * Math.min(1, t) : 1 + TOE_DIVE * (1 - Math.exp(hM / (TOE_DIVE * foot.toeM)))));
    // the tube's crest before the fillet takes its part: with it the crest stands out by `gain`
    const out = 0.5 * (gain + Math.sqrt(gain * gain + 4 * gain * FILLET));
    const rho = Math.max(1 - (1 - L.root) * Math.min(1, t) ** EMERGE, NECK * out * (2 + out) / (2 * (1 + out)));
    return {
        az: L.az + L.lean * Math.max(0, Math.min(2.5, hM / L.topM)),
        gain, c: 1 + out - rho, rho,
        rib: foot.ribs * L.k * Math.exp(-Math.max(0, hM) / (RIB_FADE * L.topM)), ribW: RIB_WIDTH * L.root,
    };
}

/** What a root stands outside the stem by at an angle from its crest. */
function outside(T: Tube, d: number): number {
    const s = T.c * Math.sin(d);
    if (Math.abs(s) >= T.rho) return 0;
    return Math.max(0, T.c * Math.cos(d) + Math.sqrt(T.rho * T.rho - s * s) - 1);
}

/** Half the angle a root takes of the stem's girth: from its crest to where its flank meets the stem. */
function reach(T: Tube): number {
    if (T.c < 1e-9) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (1 + T.c * T.c - T.rho * T.rho) / (2 * T.c))));
}

/** The swell of the whole foot at a height: 1 from the foot's top up. */
function swellAt(foot: Foot, hM: number): number {
    const top = foot.topM * SWELL_TOP;
    return 1 + foot.swell * (Math.max(0, top - hM) / top) ** SWELL_PROFILE;
}

/** Cut an asymmetric hollow between adjacent crests. Follow the lean of both roots.
 *  Favour the stronger shoulder and let the hollow close higher between tall neighbours. */
function hollowAt(foot: Foot, az: number, hM: number): number {
    if (!foot.fluting || hM >= 1.36 * foot.topM) return 0;
    const h = Math.max(0, hM);
    for (let i = 0; i < foot.lobes.length; i++) {
        const a = foot.lobes[i]!, b = foot.lobes[(i + 1) % foot.lobes.length]!;
        const start = a.az + a.lean * h / a.topM;
        const span = ahead(start, b.az + b.lean * h / b.topM), x = ahead(start, az);
        if (x > span) continue;
        const along = h / (0.68 * (a.topM + b.topM));
        const fade = bump(along, 1);
        const strength = 0.45 + 0.55 * Math.max(a.k, b.k);
        const offset = span * (0.5 + 0.16 * (b.k - a.k));
        const width = Math.min(0.52, span * (0.28 + 0.12 * Math.min(a.k, b.k)));
        return 0.62 * foot.fluting * strength * fade * bump(x - offset, width);
    }
    return 0;
}

/** What the roots add at an azimuth and a height (a part of the radius), and how tall a root stands beside the place. */
function rootsAtWithTubes(foot: Foot, tubes: readonly Tube[], run: number, az: number, hM: number): { here: number; shelter: number } {
    let far = 0, ribs = 0, shelter = 0, tip = 0;
    const lobes = foot.lobes;
    for (let i = 0; i < lobes.length; i++) {
        const L = lobes[i]!, T = tubes[i]!, d = wrap(az - T.az);
        const o = outside(T, d);
        if (o > 0) { const o2 = o * o; far += o2 * o2; }
        if (run > 0) {
            // A second large buttress can still dive early. Let the emerging root turn a little
            // as it leaves the stem, continuing its own lean without rotating its neighbours.
            const length = L.k * L.k * L.k * (L.k === 1 ? 1 : 0.52);
            tip = Math.max(tip, run * length * bump(d + 0.6 * L.lean * run, 0.66 * L.root));
        }
        if (T.rib > 0) ribs += T.rib * bump(d, T.ribW);
        if (T.gain > 0) {
            const shade = T.c > T.rho ? Math.asin(T.rho / T.c) : 0.5 * PI;
            shelter = Math.max(shelter, T.gain * bump(d, Math.min(3, 1.8 * shade)));
        }
    }
    const joined = far > 0 ? Math.sqrt(Math.sqrt(far)) : 0;
    return { here: joined > 0 ? joined * joined / (joined + FILLET) + ribs + tip - hollowAt(foot, az, hM) : ribs + tip - hollowAt(foot, az, hM), shelter };
}

interface FootRingCache {
    tubes: Tube[];
    run: number;
    mean?: number;
}
const ringCaches = new WeakMap<Foot, Map<number, FootRingCache>>();

function ringCacheFor(foot: Foot, hM: number): FootRingCache {
    let byH = ringCaches.get(foot);
    if (!byH) ringCaches.set(foot, byH = new Map());
    let entry = byH.get(hM);
    if (!entry) {
        const run = foot.exposure > 0 ? foot.exposure * bump(Math.max(0, hM), foot.toeM * (1 + foot.exposure)) : 0;
        const tubes = foot.lobes.map(L => tubeAt(foot, L, hM));
        entry = { tubes, run };
        byH.set(hM, entry);
    }
    return entry;
}

function isPlainHeight(foot: Foot, hM: number): boolean {
    return hM >= foot.topM && foot.ribs === 0 && (!foot.fluting || hM >= 1.36 * foot.topM)
        && (foot.exposure <= 0 || hM >= foot.toeM * (1 + foot.exposure));
}

function rootsAt(foot: Foot, az: number, hM: number): { here: number; shelter: number } {
    if (isPlainHeight(foot, hM)) return { here: 0, shelter: 0 };
    const rc = ringCacheFor(foot, hM);
    return rootsAtWithTubes(foot, rc.tubes, rc.run, az, hM);
}

function meanHereAt(foot: Foot, hM: number): number {
    if (isPlainHeight(foot, hM)) return 0;
    const rc = ringCacheFor(foot, hM);
    if (rc.mean !== undefined) return rc.mean;
    const steps = 96;
    let mean = 0;
    for (let i = 0; i < steps; i++) mean += rootsAtWithTubes(foot, rc.tubes, rc.run, i * TAU / steps, hM).here;
    return rc.mean = mean / steps;
}

/** The foot's radius at an azimuth and a height above the ground line (below it: negative), as a multiple of the
 *  stem's own radius just above the foot. `lobes` 1 = the roots as they are; 0 = their mean round the stem, for a
 *  ring with too few sides to draw them (the foot keeps its girth). */
export function footRadius(foot: Foot, az: number, hM: number, lobes = 1): number {
    const sw = swellAt(foot, hM);
    if (isPlainHeight(foot, hM)) return sw;
    const mean = lobes < 1 ? meanHereAt(foot, hM) : 0;
    return sw * (1 + (lobes > 0 ? lobes * rootsAt(foot, az, hM).here : 0) + (1 - lobes) * mean);
}

/** Both `footRadius` and `footLight` at one point without evaluating `rootsAt` twice. */
export function footSample(foot: Foot, az: number, hM: number, lobes = 1): [radius: number, light: number] {
    const sw = swellAt(foot, hM);
    if (isPlainHeight(foot, hM)) return [sw, 1];
    const mean = lobes < 1 ? meanHereAt(foot, hM) : 0;
    if (lobes <= 0) return [sw * (1 + mean), 1];
    const { here, shelter } = rootsAt(foot, az, hM);
    return [sw * (1 + lobes * here + (1 - lobes) * mean), 1 - Math.min(0.7, 2.6 * Math.max(0, shelter - here))];
}

/** The foot's width at the ground line as a multiple of the stem's just above the foot: the width seen from one side,
 *  as in a photograph, averaged over every side. */
export function footWidth(foot: Foot): number {
    const steps = 180, ring = Array.from({ length: steps }, (_, i) => footRadius(foot, i * TAU / steps, 0));
    let sum = 0;
    for (let view = 0; view < steps; view++) {
        const across = ring.map((r, i) => r * Math.cos((i - view) * TAU / steps));
        sum += (Math.max(...across) - Math.min(...across)) / 2;
    }
    return sum / steps;
}

/** The sky light a point of the foot keeps, 0..1: the hollows beside tall roots lose most of it. */
export function footLight(foot: Foot, az: number, hM: number): number {
    const { here, shelter } = rootsAt(foot, az, hM);
    return 1 - Math.min(0.7, 2.6 * Math.max(0, shelter - here));
}

/** The heights of the foot's rings, metres from the ground line up: close together where the roots curve most, one
 *  at the ground line, one at the foot's top, and the part below the ground. */
export function footRingsM(foot: Foot): number[] {
    const below = foot.sinkM > 0 ? [-foot.sinkM] : [];
    return [...below, 0, ...[0.045, 0.12, 0.22, 0.36, 0.53, 0.74, 1].map(f => f * foot.topM)];
}

/** Where a ring of `sides` sides puts its corner `k` (0..sides) on the foot at a height, radians: every root gets a
 *  corner on its crest and one at each of its two feet at the ground line, and two roots that have grown together
 *  one in the crease between them; the same corners on every ring, so a root keeps its width and a crease is a clean
 *  line, not a row of notches. Between a crest and a foot the corners are spread evenly round the root's own girth
 *  (closer together towards its foot, where its flank turns in to the stem), in a hollow evenly round the stem.
 *  From half way up the foot the ring turns back to its equal sides, which it has at the foot's top. With too few
 *  sides for that: the equal sides. */
interface CornerLayout {
    tubes: Tube[];
    reaches: number[];
    toBefore: number[];
    toAfter: number[];
    ground: number[];
    share: number[];
    cols: number[];
}
const cornerLayouts = new WeakMap<Foot, Map<number, CornerLayout>>();

function cornerLayoutFor(foot: Foot, sides: number): CornerLayout {
    let bySides = cornerLayouts.get(foot);
    if (!bySides) cornerLayouts.set(foot, bySides = new Map());
    let layout = bySides.get(sides);
    if (layout) return layout;
    const n = foot.lobes.length, side = TAU / sides;
    const tubes = foot.lobes.map(L => tubeAt(foot, L, 0)), reaches = tubes.map(reach);
    const toBefore = reaches.slice(), toAfter = reaches.slice();
    for (let j = 0; j < n; j++) {
        const a = (j + 1) % n, gap = ahead(foot.lobes[j]!.az, foot.lobes[a]!.az);
        if (reaches[j]! + reaches[a]! <= gap - 1.2 * side) continue;
        let lo = 0, hi = gap;
        for (let i = 0; i < 24; i++) {
            const mid = 0.5 * (lo + hi);
            if (outside(tubes[j]!, mid) > outside(tubes[a]!, mid - gap)) lo = mid; else hi = mid;
        }
        toAfter[j] = Math.max(0.4 * side, lo - 0.6 * side);
        toBefore[a] = Math.max(0.4 * side, gap - lo - 0.6 * side);
    }
    const ground: number[] = [];
    foot.lobes.forEach((L, j) => {
        for (const off of [-toBefore[j]!, 0, toAfter[j]!]) ground.push(L.az + off);
    });
    const marks = ground.length, width = ground.map((g, m) => (m + 1 < marks ? ground[m + 1]! : ground[0]! + TAU) - g);
    const share = width.map(() => 2);
    for (let left = sides - 2 * marks; left > 0; left--) {
        let widest = 0;
        for (let m = 1; m < marks; m++) if (width[m]! / share[m]! > width[widest]! / share[widest]!) widest = m;
        share[widest]!++;
    }
    const cols = [0];
    for (let m = 1; m < marks; m++) cols.push(cols[m - 1]! + share[m - 1]!);
    layout = { tubes, reaches, toBefore, toAfter, ground, share, cols };
    bySides.set(sides, layout);
    return layout;
}

export function footCorner(foot: Foot, k: number, sides: number, hM: number): number {
    const n = foot.lobes.length, side = TAU / sides, even = k * side;
    if (sides < 6 * n) return even;
    const { tubes, reaches, toBefore, toAfter, ground, share, cols } = cornerLayoutFor(foot, sides);
    const here: number[] = [];
    foot.lobes.forEach((L, j) => {
        const lean = L.lean * Math.max(0, Math.min(2.5, hM / L.topM));
        for (const off of [-toBefore[j]!, 0, toAfter[j]!]) here.push(L.az + off + lean);
    });
    const marks = ground.length;
    // two roots leaning towards each other never squeeze the corners between them shut
    const least = 0.3 * side;
    for (let m = 1; m < marks; m++) here[m] = Math.max(here[m]!, here[m - 1]! + least * share[m - 1]!);
    here[marks - 1] = Math.min(here[marks - 1]!, here[0]! + TAU - least * share[marks - 1]!);
    for (let m = marks - 2; m > 0; m--) here[m] = Math.min(here[m]!, here[m + 1]! - least * share[m]!);
    const kk = (((k - Math.round(ground[0]! / side)) % sides) + sides) % sides;
    let m = marks - 1;
    while (cols[m]! > kk) m--;
    const nextAz = m + 1 < marks ? here[m + 1]! : here[0]! + TAU, part = (kk - cols[m]!) / share[m]!;
    // a part of the way from a root's crest to its foot, as a part of the angle between them: even steps round the tube
    const T = tubes[Math.floor(m / 3)]!, d = reaches[Math.floor(m / 3)]!;
    const girth = Math.atan2(Math.sin(d), Math.cos(d) - T.c);
    // Spend more of each flank's intervals near the end of an exposed root.
    const tip = Math.min(1, 2.5 * foot.exposure) * bump(Math.max(0, hM), 2 * foot.toeM);
    const round = (f: number): number => {
        const base = d > 1e-6 ? Math.atan2(T.rho * Math.sin(girth * f), T.c + T.rho * Math.cos(girth * f)) / d : f;
        return base + tip * (f ** 1.3 - base);
    };
    const az = m % 3 === 1 ? here[m]! + (nextAz - here[m]!) * round(part)
        : m % 3 === 0 ? nextAz - (nextAz - here[m]!) * round(1 - part)
        : here[m]! + (nextAz - here[m]!) * part;
    const pinned = Math.max(0, Math.min(1, 2 * (1 - hM / foot.topM)));
    return even + wrap(az - even) * pinned;
}
