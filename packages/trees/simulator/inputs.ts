// The inputs each mechanism reads, with their units. A mechanism enters this list when its code is built, and a
// profile can then enable it. The unit sets the widest limits a number can have; a species' own range lies inside them.

/** Units: the least and the greatest number that makes sense in each, and whether it is a whole number. */
const UNITS = {
    count: { min: 1, max: 100, whole: true },
    /** An expected number of something, so not a whole one. */
    number: { min: 0, max: 100, whole: false },
    /** A part of a whole, 0 to 1. */
    part: { min: 0, max: 1, whole: false },
    /** Stem diameters at breast height. */
    diameters: { min: 0, max: 5, whole: false },
    metres: { min: 0, max: 100, whole: false },
    degrees: { min: 0, max: 180, whole: false },
    /** How much something changes for each metre of shoot. */
    perMetre: { min: 0, max: 1000, whole: false },
    /** The power a curve is raised to. */
    power: { min: 0, max: 5, whole: false },
    /** Young's modulus. */
    gigapascals: { min: 0.1, max: 50, whole: false },
    /** Mass by volume: kilograms a cubic metre. */
    density: { min: 1, max: 2000, whole: false },
    /** Mass by area: kilograms a square metre. */
    areaMass: { min: 0, max: 10, whole: false },
} as const;

export type Unit = keyof typeof UNITS;
export interface Limits { min: number; max: number; whole: boolean }
export const unitLimits = (unit: Unit): Limits => UNITS[unit];

/** Mechanism -> input -> unit. An input's name is `<mechanism>.<name>`; a name that ends in M is in metres, in Dbh in
 *  stem diameters, in Deg in degrees. What each number does: FootParams in foot.ts, StemNumbers in stem.ts, the rest in
 *  branches.ts, girth.ts, light.ts, vigour.ts, shedding.ts and sag.ts. */
export const MECHANISMS = {
    foot: {
        'foot.lobes': 'count',
        'foot.heightDbh': 'diameters',
        'foot.amount': 'part',
        'foot.swell': 'part',
        'foot.toe': 'part',
        'foot.toeHeightDbh': 'diameters',
        'foot.roots': 'part',
        'foot.exposure': 'part',
        'foot.uneven': 'part',
        'foot.variation': 'part',
        'foot.ribs': 'part',
        'foot.fluting': 'part',
        'foot.sinkM': 'metres',
    },
    stem: {
        'stem.yearSpread': 'part',
        'stem.yearMemory': 'part',
        'stem.girthPart': 'part',
        'stem.taperBend': 'part',
        'stem.taperButt': 'power',
        'stem.taperMid': 'power',
        'stem.taperTop': 'power',
        'stem.tipM': 'metres',
        'stem.leanMaxDeg': 'degrees',
        'stem.leanPart': 'part',
        'stem.turnPart': 'part',
        'stem.wanderDeg': 'degrees',
    },
    shoots: {
        'shoots.sidePart': 'part',
        'shoots.yearSpread': 'part',
        'shoots.followPart': 'part',
        'shoots.leastM': 'metres',
        'shoots.setDeg': 'degrees',
        'shoots.turnPart': 'part',
        'shoots.liftDeg': 'degrees',
        'shoots.wanderDeg': 'degrees',
    },
    buds: {
        'buds.perWhorl': 'count',
        'buds.countBase': 'number',
        'buds.countPerM': 'perMetre',
        'buds.countSpread': 'number',
        'buds.branchPart': 'part',
        'buds.leastShootM': 'metres',
        'buds.zoneM': 'metres',
        'buds.leaveDeg': 'degrees',
        'buds.leaveAtM': 'metres',
        'buds.leavePerM': 'perMetre',
        'buds.leaveMostDeg': 'degrees',
        'buds.turnDeg': 'degrees',
        'buds.flankPart': 'part',
        'buds.endLossPart': 'part',
    },
    leaves: {
        'leaves.yearsKept': 'count',
        'leaves.areaPerM': 'perMetre',
        'leaves.areaPerShoot': 'number',
    },
    girth: {
        'girth.fork': 'power',
        'girth.tipM': 'metres',
        'girth.metreM': 'metres',
    },
    light: {
        'light.min': 'part',
        'light.minOfBest': 'part',
        'light.extinction': 'part',
        'light.cellM': 'metres',
    },
    vigour: {
        'vigour.lambda': 'part',
        'vigour.power': 'power',
        'vigour.woodPerM': 'perMetre',
        'vigour.gather': 'power',
        'vigour.rivalPart': 'part',
        'vigour.memoryYears': 'count',
    },
    shedding: {
        'shedding.yearsToDeath': 'count',
        'shedding.deadYears': 'number',
        'shedding.deadSpread': 'part',
        'shedding.stubM': 'metres',
    },
    sag: {
        'sag.stiffnessGPa': 'gigapascals',
        'sag.woodKgM3': 'density',
        'sag.needleKgM2': 'areaMass',
        'sag.creep': 'number',
        'sag.rightPart': 'part',
        'sag.rightYears': 'count',
        'sag.leastRadiusM': 'metres',
    },
} as const satisfies Record<string, Record<string, Unit>>;

export type Mechanism = keyof typeof MECHANISMS;
export const isMechanism = (name: string): name is Mechanism => Object.hasOwn(MECHANISMS, name);

/** An input's unit, or undefined when no mechanism has an input of that name. */
export function unitOf(input: string): Unit | undefined {
    for (const inputs of Object.values(MECHANISMS) as Record<string, Unit>[]) if (Object.hasOwn(inputs, input)) return inputs[input];
    return undefined;
}
