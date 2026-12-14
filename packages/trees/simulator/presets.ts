// What a preset of the present generator takes from a profile: the parts of TreeParams that a finished mechanism sets.
// The bridge between the two until the simulator grows whole trees.
import type { DeepPartial, TreeParams } from '../generator';
import type { GrowthSettings } from './profile';

/** The mechanisms the present generator has too. The others exist in the simulator only. */
export type PresetMechanism = 'foot';

/** Input -> the number in TreeParams it sets. */
export const PRESET_PATHS: Record<PresetMechanism, Record<string, readonly ['foot' | 'flare', string]>> = {
    foot: {
        'foot.lobes': ['foot', 'lobes'],
        'foot.heightDbh': ['foot', 'heightDbh'],
        'foot.amount': ['foot', 'amount'],
        'foot.swell': ['foot', 'swell'],
        'foot.toe': ['foot', 'toe'],
        'foot.toeHeightDbh': ['foot', 'toeHeight'],
        'foot.roots': ['foot', 'roots'],
        'foot.exposure': ['flare', 'rootExposure'],
        'foot.uneven': ['foot', 'uneven'],
        'foot.variation': ['foot', 'variation'],
        'foot.ribs': ['foot', 'ribs'],
        'foot.fluting': ['flare', 'fluting'],
        'foot.sinkM': ['foot', 'sinkM'],
    },
};

export function presetPart(growth: GrowthSettings, mechanism: PresetMechanism): DeepPartial<TreeParams> {
    if (!growth.mechanisms.includes(mechanism)) throw Error(`The profile does not have the mechanism '${mechanism}' on.`);
    const out: { foot: Record<string, number>; flare: Record<string, number> } = { foot: {}, flare: {} };
    for (const [name, [group, key]] of Object.entries(PRESET_PATHS[mechanism])) {
        const { value, range } = growth.inputs[name]!;
        if (value !== undefined) out[group][key] = value;
        // the one number the generator can draw per tree: the roots
        else if (name === 'foot.lobes' && range) { out.foot.lobes = range[0]; out.foot.lobesMax = range[1]; }
        else throw Error(`${name} has only a range; a preset needs a value.`);
    }
    return out;
}
