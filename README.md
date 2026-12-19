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
- **Compare → A/B** freezes the tree as A, and the sliders keep editing B. **Two views** draws A and B side
  by side with one camera, so orbit, zoom, pan and fly move both. **One view** puts them on one ground. The
  chips above the view (leaves, wind, ground, scale, LOD) act on both trees. The camera buttons give the whole
  tree, the bark at 1.2 m, a view up from inside the crown, and 5, 15 and 30 m. The tray lists each tree's
  measures, counts and triangles per LOD, and every setting that differs. **Swap A and B** trades them,
  **Make B the reference** freezes B as the new A. The comparison survives a reload, and **Copy link**
  shares it: A sits in the address as `a.species`, `a.preset`, `a.seed` and `a.<slider>`, the view as `ab=split`
  or `ab=scene`, `ab.shot` and the names as `ab.la` and `ab.lb`. A from a link or a reload uses the species'
  own pictures; pictures picked in the Look tab follow A only within the session.
  `bun scripts/ab.ts pine/young --seed 7 --b heightM=9 --label-b Taller --shot bark` prints such a link (`--a`,
  `--a-tree`, `--a-seed` and the `--b` forms set one tree). In the page, `await window.__tree.compare({ a, b,
  labelA, labelB, shot, layout })` starts a comparison and resolves with its link once both trees are built;
  `window.__tree.ab` returns both settings, the measures and the differences.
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
- **Root flare** appears on presets with `foot.lobes` above zero. Try `park-broadleaf/park-rooted` next
  to `park-broadleaf/park` with the same seed. The former uses the lobed base in `packages/trees/foot.ts`.
  The adult Scots pine (`pine/full`) has four unevenly spaced lobes in the stem mesh. The tallest starts
  at about 0.45 times the stem diameter at 1.3 m, within the [report's estimates for pine](docs/tree-architecture.md).
  At LOD0 the stem has 40 sides at the soil and 10 above the foot. The mesh extends 12 cm below ground.
  The base leaves room for parallax in the bark picture so the orange upper bark does not wrap onto the soil line.
  **Root ridges** sets the relief above the ground (`foot.ribs`), **Base width** sets the common swell
  (`foot.swell`) and **Tree variation** varies the height and spread between seeds (`foot.variation`).
  Under **Stem and crown**, **Stem fluting** deepens the hollows between neighbours and **Root exposure**
  extends the strongest ridges above the soil. Setting exposure to zero keeps the buttresses.
  Each main root (`foot.lobes` of them) is modelled as a round tube
  that is the stem itself where it leaves it, `foot.heightDbh` stem diameters up (0.5 to 1.0 for beech, oak and
  spruce, 0.3 to 0.5 for pine and birch), and moves out and thins to the root's own thickness on the way down:
  broad and faint high on the stem, a distinct root at the ground, with a hollow between two roots that is
  widest at the ground. The strongest root adds `foot.amount` (0.3 to 0.8) to the radius at the ground line;
  `foot.swell` widens the whole foot, hollows included. `foot.toe` is the part of a root's gain that comes in
  the last hand's breadth, where its upper side runs out into the soil. One or two roots are big and the rest
  smaller (`foot.uneven`), each leaves a faint rib up the stem (`foot.ribs`), and the foot goes on
  `foot.sinkM` below the ground, so it stays closed on a slope. The hollows lose
  ambient light with `barkLook.stemOcclusion`. The nearest model concentrates vertices near the ground,
  where the roots turn into the soil. A coarse model keeps a round foot of similar girth. The foot moves
  nothing above it: with it on or off the tree has the same boughs, twigs and leaves.
  `packages/trees/foot.test.ts` holds the shape's rules.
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
| `packages/trees/layouts` | Laid-out trees: a tree's stem and main limbs as JSON, written from a photograph, with the rest grown by rule (`layout.ts`, [docs/tree-layout.md](docs/tree-layout.md)). A preset names one with `layoutFile`. |
| `app` | The web page (three.js for the preview). A static site: `bun run build` writes `app/dist`. |
| `scripts/package.ts` | The same build from the command line, and the catalogue builder. |
| `scripts/models.ts` | `check` and `index` for a models folder: what the models repo's workflow runs. |
| `scripts/engine.ts` | A tree for an engine with a wind shader of its own: a `.glb` (LOD0-2 and a shadow mesh, wind data in the vertex colours) with the species' pictures, and Godot 4 shaders and a scene (`engine-godot.ts`), and `unity/TreeTool` for a Unity 6 HDRP project: an FBX, two Shader Graphs (`engine-unity.ts`, written by `shadergraph.ts`) and the editor builder (`scripts/unity/`). |
| `scripts/unity/` | Copied into `unity/TreeTool`: `Editor/TreeToolBuilder.cs` (Tools > Tree Tool: build the mask maps, materials and an LOD-group prefab from `<name>.tree.json`; register the leaves' diffusion profile; export a `.unitypackage`) and `Runtime/TreeToolWind.cs` (one wind for every tree material). |
| `scripts/lab.ts` | One run in the Unity 6 tree lab (`scripts/unity-lab/`): export, build in the lab project, shoot named camera sets, and `run.json` (commit, hashes, triangles, cameras). Shot sets and variants (`--lod0` overrides, `params` for `engine.ts --set path=value`) in `scripts/lab-sets.json`, or one on the command line (`--variant-name <name> --params '<json>'`); sheets with `scripts/lab_sheet.py` (`--compare` for named versions side by side), blind A/B/C sheets with `scripts/lab_blind.py`. Three ways to look at one tree: the whole tree without leaves (shot sets `bare`, `bare-round`), one branch with its forks and twigs (`--only branch:auto` or `branch:<id>`; sets `branch`, `branch-leaves`, `branch-joints`) and one leaf shoot (`--only shoot:auto` or `shoot:<card>`; sets `shoot`, `shoot-shape`, `shoot-joints`). A part is cut out of the built tree's own mesh (`packages/trees/parts.ts`), so its joints are the tree's; `--parts` lists every branch with its parent, radius and the gap at its foot in `export/parts.json`: the skeleton's gap and the finished mesh's at each level. Every run measures the meshes (`run.json` `measures`): the tree's height, crown width, lowest leaves, first branch and stem width, how many branch feet stand open at each level (a vertex of the foot ring outside the wood it should sit in) and how far the leaf cards are from their twigs. The lab scene shows them beside the tree: a staff in 1 m bands, a person 1.80 m tall, lines at those heights, a tape round the stem and a panel of the numbers (shot sets `scale`, `scale-bare`: one picture without perspective; a part gets 10 cm or 1 cm bands and a golf ball). `--lock <file>` keeps one comparison the same from run to run: the first run writes the part (by id and by place) and its cameras, later runs take both from the file and say how far the part has moved. |
| `scripts/blender-preview.py` | Renders such a `.glb` in Blender from the reference views (front, 45°, side, from below) to judge shape and density. |

## Commands

```sh
bun install
bun run dev          # the app at http://localhost:5190
bun run build        # app/dist, ready to deploy
bun run test         # the generator's and the model check's tests
bun run typecheck
bun scripts/ab.ts pine/young --seed 7 --b heightM=9   # an A/B comparison link
bun run package -- pine/full --out out --seed 1
bun run package -- catalogue --assets <Unity project with the packs>/Assets
bun scripts/models.ts check ../tree-tool-models/models
bun run engine -- park-broadleaf/park --textures ../tree-tool-models/models/park-broadleaf --out out/park-broadleaf
bun scripts/lab.ts park-broadleaf/park --out out/lab/control --shots form,distance [--variant twig-none] [--twice]
bun scripts/lab.ts park-broadleaf/park --out out/lab/bare --shots bare,bare-round
bun scripts/lab.ts park-broadleaf/park --out out/lab/branch --only branch:auto --shots branch,branch-leaves,branch-joints --parts
bun scripts/lab.ts park-broadleaf/park --out out/lab/shoot --only shoot:auto --shots shoot,shoot-shape,shoot-joints
bun scripts/lab.ts park-broadleaf/park --out out/lab/scale --shots scale,scale-bare
bun scripts/lab.ts park-broadleaf/park --out out/lab/limb9 --shots branch,branch-joints --lock scripts/lab-locks/park-limb9.json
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
