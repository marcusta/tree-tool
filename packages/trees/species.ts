// The tree species the generator knows (species.json): for each its materials, the Unity materials it is drawn
// with, the pictures the web editor shows, and its presets. A preset lies over the species' defaults, which lie
// over the generator's.
import { resolveParams, type DeepPartial, type TreeLodSpec, type TreeMaterials, type TreeParams } from './generator';
import file from './species.json';

export interface UnityMaterialSpec {
    /** The NatureManufacture material copied as a template. */
    from: string;
    /** Shader property -> texture asset name, set on the copy. */
    textures?: Record<string, string>;
    /** Shader property -> number, set on the copy (a cut-out threshold that fits the atlas). */
    floats?: Record<string, number>;
    /** Shader property -> a normal map in Forst's CTI packing (x in alpha, y in green), converted for the NM shader. */
    ctiNormals?: Record<string, string>;
    /** Shader property -> [r, g, b], set on the copy. */
    colors?: Record<string, number[]>;
    /** Shader property -> a picture the build brings itself (`GolfMap Tree Atlas <atlas>`), or '' for no texture. */
    ownTextures?: Record<string, string>;
}

export interface TreeSpecies {
    name: string;
    materials: TreeMaterials;
    unity: { bark: UnityMaterialSpec; leaves: UnityMaterialSpec };
    /** Files under a Unity project's Assets folder. */
    web: { bark?: string; barkNormal?: string; leaves?: string };
    /** A leaf atlas drawn in the repo (atlas/<atlas>.png; golf-map's pipeline/tree_atlas.py draws it) in place of a pack's:
     *  it goes with the build as textures/GolfMap Tree Atlas <atlas>.png and is the web editor's leaf picture. */
    atlas?: string;
    /** A tileable bark image authored in atlas/, in place of a pack texture. */
    barkAtlas?: string;
    /** The leaves' colour in the engine export (Godot, Unity 6): multiplies the leaf pictures. Default 0.86, 0.86, 0.84. */
    leafTint?: [number, number, number];
    /** How much of the engine shaders' own sheen the leaves keep (1 = all, 0 = matte). The cards are lit with the crown's
     *  round normals: with a sheen, the ones facing a pale sky take on a grey film. */
    leafSheen?: number;
    /** The bark in the engine export (Godot, Unity 6): tint multiplies the bark colour, ao shades the
     *  fissures and stemOcclusion shades the hollows. The preset's bark controls set the relief. */
    barkLook?: { tint?: [number, number, number]; ao?: number; stemOcclusion?: number };
    defaults: DeepPartial<TreeParams>;
    /** The species' own detail levels, nearest first, in place of the generator's: a bush whose branches hide in
     *  its needles needs thinner tubes than a tree. */
    lods?: TreeLodSpec[];
    /** Presets with a different mesh budget from the rest of this species. */
    presetLods?: { presets: string[]; levels: TreeLodSpec[] }[];
    /** An id a preset had before -> the id it has now. The old id still reads the preset wherever it is looked up
     *  (presetParams, presetLods, `presets[old]`), and is not listed with the presets. */
    presetAliases?: Record<string, string>;
    /** What each preset is, for a picker and for a person: a name and one line saying which tree it makes. */
    presetAbout?: Record<string, { name: string; about: string }>;
    presets: Record<string, DeepPartial<TreeParams> & {
        /** Shared Forst materials relative to the active Unity course. One leaf material per LOD. */
        ctiMaterials?: { bark: string; leaves: string[] };
    }>;
}

export const SPECIES = file.species as unknown as Record<string, TreeSpecies>;
// a renamed preset's old id reads the same preset, but is not counted among the presets (Object.keys, a picker)
for (const sp of Object.values(SPECIES)) for (const [old, now] of Object.entries(sp.presetAliases ?? {})) {
    if (sp.presets[now] && !(old in sp.presets)) Object.defineProperty(sp.presets, old, { value: sp.presets[now], enumerable: false });
}

/** The id a preset has now, for an id it may have had before. */
export const presetId = (speciesId: string, preset: string): string => species(speciesId).presetAliases?.[preset] ?? preset;

/** A preset's name and what tree it makes, when the species says. */
export const presetAbout = (speciesId: string, preset: string): { name: string; about: string } | undefined =>
    species(speciesId).presetAbout?.[presetId(speciesId, preset)];

export function species(id: string): TreeSpecies {
    const found = SPECIES[id];
    if (!found) throw Error(`No tree species '${id}' (${Object.keys(SPECIES).join(', ')})`);
    return found;
}

/** A crown drawn from guides was drawn at the crown base it is read with: a crownBase set later is measured from
 *  that, and moves the crown (generator.ts guideShift). */
const withGuideBase = (p: TreeParams): TreeParams => p.boughGuides.length && p.guideBase === undefined ? { ...p, guideBase: p.crownBase } : p;

/** The species' own tree before any preset. */
export const speciesParams = (id: string): TreeParams => withGuideBase(resolveParams(species(id).defaults));

export function presetLods(sp: TreeSpecies, preset: string): TreeLodSpec[] | undefined {
    const id = sp.presetAliases?.[preset] ?? preset;
    return sp.presetLods?.find(group => group.presets.includes(id))?.levels ?? sp.lods;
}

export function presetParams(speciesId: string, preset: string): TreeParams {
    const sp = species(speciesId);
    const over = sp.presets[preset];
    if (!over) throw Error(`${sp.name} has no preset '${preset}' (${Object.keys(sp.presets).join(', ')})`);
    return withGuideBase(resolveParams(over, resolveParams(sp.defaults)));
}
