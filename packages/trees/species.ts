// The tree species the generator knows (species.json): for each its materials, the Unity materials it is drawn
// with, the pictures the web editor shows, and its presets. A preset lies over the species' defaults, which lie
// over the generator's.
import { resolveParams, type DeepPartial, type TreeLodSpec, type TreeMaterials, type TreeParams } from './generator';
import { layoutFile, layoutParams } from './layouts';
import { presetPart, type PresetMechanism } from './simulator/presets';
import { profile } from './simulator/profiles';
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
    /** The leaf pictures the web editor, the tree lab app and scripts/engine.ts draw this species with:
     *  atlas/<leafPictures>.png and its -normal, -rough, -ao and -trans maps (leafPictureFiles). Unset: the species
     *  folder in tree-tool-models (models/<id>/<id>.png), whose check then refuses leaf pictures for this species.
     *  The .unitypackage's leaves (unity, atlas) are separate. */
    leafPictures?: string;
    /** The leaves' colour in the engine export (Godot, Unity 6): multiplies the leaf pictures. Default 1, 1, 1: the pictures as they are. */
    leafTint?: [number, number, number];
    /** How much of the engine shaders' own sheen the leaves keep (1 = all, 0 = matte). The cards are lit with the crown's
     *  round normals: with a sheen, the ones facing a pale sky take on a grey film. */
    leafSheen?: number;
    /** The share of the sky's glancing reflection the leaves keep, 0..1 (the leaf shader's Sky Reflection; default 1,
     *  HDRP's own). Lower, and a dark crown's shaded side loses the sky's grey film and follows its picture. */
    leafSkyReflection?: number;
    /** A leaf card's back is lit with its front's normal, not the turned one (Unity 6, HDRP: Double Sided Normal Mode
     *  None). The normals are the crown's, not the card's: turned, half the cards face into the crown and go black. */
    leafOneNormal?: boolean;
    /** The bark in the engine export (Godot, Unity 6): tint multiplies the bark colour, ao shades the
     *  fissures and stemOcclusion shades the hollows. The preset's bark controls set the relief. */
    barkLook?: { tint?: [number, number, number]; ao?: number; stemOcclusion?: number };
    /** For a bark that is one picture of the whole stem: the stem's lower part is drawn with a tiling bark set of its
     *  own (`<id>-bark-<set>*`, a tile tileM metres wide) at its true size, giving way between the heights `from` and
     *  `to` of the picture along an uneven border. Unity 6 only, in the bark shader: the mesh and its texture
     *  coordinates are the same. A preset with tiling bark (bark.tileM) does not use it. */
    lowerBark?: { set: string; tileM: number; from: number; to: number };
    /** Likewise the wood above the lower bark, the branches with it, in place of the trunk picture: darkest where it
     *  takes over (`shade`: the share of its colour left there) and its own colour shadeM metres further up. */
    upperBark?: { set: string; tileM: number; shade: number; shadeM: number };
    /** The profile with the species' sourced numbers (profiles/<profile>.json, checked by simulator/profile.ts). */
    profile?: string;
    /** Mechanism -> the presets that take its numbers from the profile. Their own numbers lie over it. */
    grown?: Partial<Record<PresetMechanism, string[]>>;
    defaults: DeepPartial<TreeParams>;
    /** The species' own detail levels, nearest first, in place of the generator's: a bush whose branches hide in
     *  its needles needs thinner tubes than a tree. */
    lods?: TreeLodSpec[];
    /** Presets with a different mesh budget from the rest of this species. */
    presetLods?: { presets: string[]; levels: TreeLodSpec[] }[];
    presets: Record<string, DeepPartial<TreeParams> & {
        /** Shared Forst materials relative to the active Unity course. One leaf material per LOD. */
        ctiMaterials?: { bark: string; leaves: string[] };
        /** A laid-out tree (layouts/<layoutFile>.json): its stem and limbs over the preset the file names, and this
         *  preset's own numbers over both. */
        layoutFile?: string;
    }>;
}

export const SPECIES = file.species as unknown as Record<string, TreeSpecies>;

export function species(id: string): TreeSpecies {
    const found = SPECIES[id];
    if (!found) throw Error(`No tree species '${id}' (${Object.keys(SPECIES).join(', ')})`);
    return found;
}

/** The leaf pictures by role, as paths under packages/trees/atlas/ (species.leafPictures), or null when the species
 *  takes them from its folder in tree-tool-models. ao and trans are optional: whoever reads them checks they exist. */
export function leafPictureFiles(id: string): { leaf: string; leafNormal: string; leafRough: string; leafAo: string; leafTrans: string } | null {
    const base = SPECIES[id]?.leafPictures;
    if (!base) return null;
    return { leaf: `${base}.png`, leafNormal: `${base}-normal.png`, leafRough: `${base}-rough.png`, leafAo: `${base}-ao.png`, leafTrans: `${base}-trans.png` };
}

/** A crown drawn from guides was drawn at the crown base it is read with: a crownBase set later is measured from
 *  that, and moves the crown (generator.ts guideShift). */
const withGuideBase = (p: TreeParams): TreeParams => p.boughGuides.length && p.guideBase === undefined ? { ...p, guideBase: p.crownBase } : p;

/** The species' own tree before any preset. */
export const speciesParams = (id: string): TreeParams => withGuideBase(resolveParams(species(id).defaults));

export function presetLods(sp: TreeSpecies, preset: string): TreeLodSpec[] | undefined {
    return sp.presetLods?.find(group => group.presets.includes(preset))?.levels ?? sp.lods;
}

/** What the species' profile gives a preset: the mechanisms that `grown` lists it under. */
function profilePart(sp: TreeSpecies, preset: string): DeepPartial<TreeParams>[] {
    const on = (Object.entries(sp.grown ?? {}) as [PresetMechanism, string[]][]).filter(([, presets]) => presets.includes(preset));
    if (on.length && !sp.profile) throw Error(`${sp.name} grows '${preset}' from a profile and names none.`);
    return on.map(([mechanism]) => presetPart(profile(sp.profile!).growth, mechanism));
}

/** A preset's numbers over its profile's, those over the species' defaults, and those over the generator's. */
export function presetParams(speciesId: string, preset: string): TreeParams {
    const sp = species(speciesId);
    const over = sp.presets[preset];
    if (!over) throw Error(`${sp.name} has no preset '${preset}' (${Object.keys(sp.presets).join(', ')})`);
    if (over.layoutFile) {
        const file = layoutFile(over.layoutFile);
        if (file.species !== speciesId) throw Error(`${speciesId}/${preset}: its layout '${file.name}' is a ${file.species}`);
        if (file.preset === preset) throw Error(`${speciesId}/${preset}: its layout '${file.name}' names the preset itself`);
        const base = presetParams(speciesId, file.preset);
        // The layout solves for the radius at breast height using the final taper.
        const stem = over.stemTaper ? resolveParams({ stemTaper: over.stemTaper }, base) : base;
        return withGuideBase(resolveParams(over, layoutParams(file, stem)));
    }
    const base = profilePart(sp, preset).reduce<TreeParams>((params, part) => resolveParams(part, params), resolveParams(sp.defaults));
    return withGuideBase(resolveParams(over, base));
}
