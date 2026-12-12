# tree-tool

Procedural trees as Unity packages, built in the browser: <https://marcusta.github.io/tree-tool/>.

Pick a species, a preset and a seed, and shape the tree with the sliders while it is drawn beside them. You get a
`.unitypackage` with the tree's FBX (LODs), its two materials, and a prefab with an LOD group and GSPro colliders.
Nothing is uploaded: the tree, the FBX and the package are made in your browser.

The tool ships only files whose licence allows passing them on (our own work, CC0, CC BY, CC BY-SA). Files from
paid packs never ship: a species' materials link to the shader and textures of the pack the tree is made for
(NatureManufacture today) by GUID, so they resolve in a Unity project that has the pack. You can put your
own picture in any texture slot, and it goes into the package. You can also load a profile JSON for your own shader.

## The page

- **Tree**: species, preset, seed, level of detail, and the grouped sliders. The page's address always holds
  the tree (`#species=pine&preset=windswept&seed=7&limbs.windBias=0.6`), so **Copy link** shares it: the same
  settings build the same tree everywhere.
- **Bark** adjusts the typical pattern size (`bark.size`, a multiplier of `materials.barkTileM`) and local
  variation (`bark.variation`). The generator fits whole repeats around each stem and keeps the wrap closed.
  These two controls require a tiling bark texture. For engine exports, **Relief** (`bark.normalScale`) changes
  normal strength and **Parallax** (`bark.parallax`) shifts the pattern with the view using a height map.
  Both accept zero. The web preview and legacy package shaders do not simulate these two engine effects.
  Copy the options under the sliders into the engine command, for example
  `--bark-size 0.85 --bark-variation 0.18 --bark-relief 2 --bark-parallax 0.012`.
- **Stem fluting** under **Stem and crown** controls the ridges and hollows along the lower trunk, including
  when the roots are buried. The preset parameter `flare.fluting` is a fraction of the local stem radius.
- **Root exposure** under **Stem and crown** sets how much of the surface roots shows above flat ground. At 0
  they are buried, at 1 they are fully exposed. Only LOD0 draws the individual roots and their forks. To use
  the same setting in an engine export, pass `--root-exposure 0.8` to `bun run engine`. The preset supplies
  the default. For a ridged stem, `flare.rootReach` also controls how far the buttresses extend at every LOD.
  With positive flare amount, roughness, reach and sink depth, the exposed forks grow out of the stem
  surface and share its bark UVs. Other profiles use separate roots. In Unity HDRP, `barkLook.stemOcclusion`
  controls how much ambient light the fluted hollows lose (0 to 1, default 0).
- **Shared models**: the trees in [tree-tool-models](https://github.com/marcusta/tree-tool-models). A model brings
  its settings, and its own pictures and shader profile when it has them; its credits go into the package as
  `CREDITS.txt`.
- **Shader and textures**: each slot of the two materials, linked into the pack, left empty, or holding a picture.
  Slots a species fills with an atlas drawn in this repo get it on their own.
- **Unity package**: builds and downloads `Assets/TreeTool/<tree id>/`.
- **Share this tree with everyone**: name, author, licence and source; **Check and prepare** runs the same check as
  the models repo's pull requests, renders `preview.png`, and leads to GitHub's upload page for the new folder.

The preview is three.js: shape and branching read true, colour does not. A leaf picture that lives in a pack is
drawn with stand-in leaves or needles.

## Layout

| Path | What |
|---|---|
| `packages/trees` | `@tree-tool/trees`: the generator, the species and presets, the sliders, the FBX / prefab / `.unitypackage` writers, the shader catalogue, and the shared-model format and check (`models.ts`). TypeScript source, no dependencies; `bun run build:package` builds `dist/` (ES modules + declarations) for users outside the repo. The app reads the source (export condition `source`). |
| `app` | The web page (three.js for the preview). A static site: `bun run build` writes `app/dist`. |
| `scripts/package.ts` | The same build from the command line, and the catalogue builder. |
| `scripts/models.ts` | `check` and `index` for a models folder: what the models repo's workflow runs. |
| `scripts/engine.ts` | A tree for an engine with a wind shader of its own: a `.glb` (LOD0-2 and a shadow mesh, wind data in the vertex colours) with the species' pictures, and Godot 4 shaders and a scene (`engine-godot.ts`), and `unity/TreeTool` for a Unity 6 HDRP project: an FBX, two Shader Graphs (`engine-unity.ts`, written by `shadergraph.ts`) and the editor builder (`scripts/unity/`). |
| `scripts/unity/` | Copied into `unity/TreeTool`: `Editor/TreeToolBuilder.cs` (Tools > Tree Tool: build the mask maps, materials and an LOD-group prefab from `<name>.tree.json`; register the leaves' diffusion profile; export a `.unitypackage`) and `Runtime/TreeToolWind.cs` (one wind for every tree material). |
| `scripts/blender-preview.py` | Renders such a `.glb` in Blender from the reference views (front, 45°, side, from below) to judge shape and density. |

## Commands

```sh
bun install
bun run dev          # the app at http://localhost:5190
bun run build        # app/dist, ready to deploy
bun run test         # the generator's and the model check's tests
bun run typecheck
bun run package -- pine/full --out out --seed 1
bun run package -- catalogue --assets <Unity project with the packs>/Assets
bun scripts/models.ts check ../tree-tool-models/models
bun run engine -- park-broadleaf/park --textures ../tree-tool-models/models/park-broadleaf --out out/park-broadleaf
blender -b --factory-startup --python scripts/blender-preview.py -- out/park-broadleaf/park_broadleaf.glb out/preview
```

`VITE_MODELS_URL` (default `https://marcusta.github.io/tree-tool-models/`) and `VITE_MODELS_REPO` (default
`marcusta/tree-tool-models`) point the app at another models site and repo.

## Deploy

`app/dist` is plain files with relative paths (`base: './'`). Serve it from any static host or any path on the VPS.
Every push to `main` checks, builds and publishes it on GitHub Pages (`.github/workflows/pages.yml`). Its only
requests go to the models site.

## Shared models

[tree-tool-models](https://github.com/marcusta/tree-tool-models) holds one folder per model (`model.json`,
`preview.png`, the model's own pictures and shader profile) and states the licence rule for contributors. Its
workflow checks every pull request with `scripts/models.ts check` from this repo, and on `main` publishes
`index.json` and the folders on its own GitHub Pages site, which the app reads.

## Shader catalogue

`packages/trees/export/catalogue/nm/<species>.json` holds the species' two materials: shader and texture GUIDs and
names, floats and colours, never a picture. Slots the pack cannot fill (pictures we made ourselves) are listed under
`needs`, and the app marks them as needed. `bun run package -- catalogue` writes the folder again from a Unity
project that has the packs, together with its `index.ts`.

## Origin

Split out of golf-map on 2026-11-25 (its `shared/trees` and the browser-export spike). golf-map's tree editor and its
Unity tree builds take `@tree-tool/trees` as a dependency (a vendored tarball, `bun run trees:update` there).
