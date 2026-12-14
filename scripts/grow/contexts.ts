// Where a tree stands, as tree settings. `check` compares the same seeds in all of them; `--context` picks one.
import type { TreeSettings } from '../../packages/trees/simulator/settings';

/** Compass names as the settings count them: 0 along x, 90 along y. */
export const SIDES: Record<string, number> = { east: 0, north: 90, west: 180, south: 270 };

/** What a pine stand's whole canopy takes of the light (E). Chosen before the growth numbers were, and kept. */
const SHADE = 0.85;
/** The last year the neighbours of a released tree stand (E). */
const RELEASED = 50;

export const STANDS = {
    /** No neighbours. */
    open: {},
    /** Neighbours all round, all its life. */
    stand: { neighbours: [{ fromYear: 1, shade: SHADE }] },
    /** Neighbours on the north half. */
    edge: { neighbours: [{ fromYear: 1, shade: SHADE, towardsDeg: SIDES.north!, widthDeg: 180 }] },
    /** A stand that is cleared round the tree. */
    released: { neighbours: [{ fromYear: 1, toYear: RELEASED, shade: SHADE }] },
} satisfies Record<string, Partial<TreeSettings>>;
export type StandName = keyof typeof STANDS;
