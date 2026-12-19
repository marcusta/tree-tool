// The laid-out trees (layout.ts): one file per tree, <name>.json, named by a preset's `layoutFile` in species.json.
// A file holds the stem and the limbs as a person or an agent wrote them from a photograph; an editor reads and writes
// the same file.
import { stemRadiusAt, type TreeParams } from '../generator';
import { LAYOUT_FORMAT, layoutReach, type LayoutFile } from '../layout';
import pineBalsta from './pine-balsta.json';
import pineCourtyard from './pine-courtyard.json';
import pinePark from './pine-park.json';
import pineWindswept from './pine-windswept.json';

export const LAYOUTS: Record<string, LayoutFile> = {
    'pine-balsta': pineBalsta as LayoutFile,
    'pine-courtyard': pineCourtyard as LayoutFile,
    'pine-park': pinePark as LayoutFile,
    'pine-windswept': pineWindswept as LayoutFile,
};

export function layoutFile(name: string): LayoutFile {
    const found = LAYOUTS[name];
    if (!found) throw Error(`No tree layout '${name}' (${Object.keys(LAYOUTS).join(', ') || 'none'})`);
    if (found.format !== LAYOUT_FORMAT) throw Error(`Tree layout '${name}' has format ${found.format}; this generator reads ${LAYOUT_FORMAT}`);
    return found;
}

/** A layout file over the parameters of the preset it names: its stem, its limbs, and the crown's radius they reach. */
export function layoutParams(file: LayoutFile, base: TreeParams): TreeParams {
    const s = file.stem, P: TreeParams = { ...base, heightM: s.heightM, leanDeg: s.leanDeg ?? 0 };
    // the stem's radius at its foot that gives the diameter asked for at breast height
    const atBreast = stemRadiusAt({ ...P, trunkRadiusM: 1, stemTipRadiusM: 0 }, 1.3);
    P.trunkRadiusM = s.dbhCm / 200 / atBreast;
    P.layout = { leanAzimuthDeg: s.leanAzimuthDeg ?? 0, limbs: file.limbs };
    P.crownRadiusM = Math.max(0.5, layoutReach(P.layout));
    return P;
}
