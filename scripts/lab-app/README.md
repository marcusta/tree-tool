# Tree lab app: the lab as a program of its own

The tree lab scene (Unity 6 HDRP: the lab's light, ground and views) built as a program for Windows or macOS, with
the tree generator beside it as a second program. Nothing else is needed to run it: no Unity editor, no browser, no Bun.

```
TreeLab/
  TreeLab.exe          the lab scene and the panel (a Unity player); TreeLab.app on a Mac
  treegen.exe          the generator, the control list, the lab's views, the export writers; also the command line
                       (treegen on a Mac)
  models/<species>/    the species' pictures (leaf atlas, bark, normal, roughness ...)
```

Below, `TreeLab.exe` and `treegen.exe` stand for the Mac's `TreeLab.app` and `treegen` too. Setting a new computer up
(Mac or Windows) from a clone: the root [AGENTS.md](../../AGENTS.md), "Tree lab app".

- **A person** starts `TreeLab.exe`: the tree stands in the lab's light (The window, below). A change is sent when
  the pointer is let go. **Save tree** writes the tree as `scripts/engine.ts` exports it for Unity 6 (FBX, tree.json,
  pictures, shader graphs, the builder script) with `recipe.json` beside it.
- **An agent** uses `treegen.exe`: `treegen show park-broadleaf/park --seed 3 --set crownRadiusM=6 --views form-front`
  prints one JSON object with the pictures' files, the triangles per level and the times. When no app is running it
  starts one (`--headless`: without a window; `--exit`: and closes it afterwards).
- Both go through the app's **HTTP API** on 127.0.0.1 (port 5194): the panel calls the same commands.
- **Only species that can be drawn are offered.** A species can be drawn when its six bark and leaf pictures
  (`<id>.png`, `<id>-normal.png`, `<id>-rough.png`, `<id>-bark.jpg`, `<id>-bark-normal.jpg`, `<id>-bark-rough.png`)
  lie in `<pictures>/<id>/`, where `<pictures>` is `--textures`, `models` beside the program (what the build copies
  from `../tree-tool-models/models`), or that folder itself when run from the repo. A species with `leafPictures` in
  `packages/trees/species.json` (the Scots pine: `pine-grown/pine`, park-oak) takes its three leaf pictures from
  `atlas/` beside the program (`packages/trees/atlas` from the repo) and never from `<pictures>`. It is read from the files, so a
  species shows by itself once its pictures are there. `controls` gives every species with `available` and `missing`
  (the pictures not found, by full path) and `pictures` (the folder looked in); the panel lists the available ones and
  names the others in the species field's hint. `show`, `save` and `seeds` of a species that cannot be drawn answer
  with the missing pictures and where they were looked for; `values` and `fit` need no pictures and still answer.

## The window

```
 top bar     Tree lab | species | preset | Seed [ ] New seed | Seed gallery          * Built in 0.8 s, 14.0 m high | Save tree ...
 view        chips: Scale Leaves Wind | Detail | Keep (+ the kept tree's card)                            Keys | Frame
             the view compass (bottom left): eight sides, four heights, the distance, where the camera stands, Lab shot
             (the seed gallery as a strip under the view while it is open)
 side panel  Find a slider; cards: Size, then the generator's groups, each opened and closed by its head
 status bar  every level's triangles (wood, leaves), the level drawn in bold | Budget | Details (the build's times)
```

- **A preset can draw with its own bark set**: `bark.set` in its `species.json` entry (`"bark": {"tileM": 0.7,
  "set": "young"}`) takes `<id>-bark-<set>.jpg`, `<id>-bark-<set>-normal.jpg`, `<id>-bark-<set>-rough.png` and the
  optional `-ao.jpg`, `-height.png` from the same folder in place of `<id>-bark*`, in the lab and in the Unity and Godot
  export (`scripts/engine.ts`; `tree.json` names the files). A preset without one keeps the species' own; a set whose
  three required files are missing stops the request with their names.
- **The stem's lower part and the wood above it can have tiling barks of their own**: `lowerBark` and `upperBark` in a
  species' `species.json` entry (pine: `{"set": "lower", "tileM": 0.7, "from": 0.3, "to": 0.45}` and `{"set": "upper",
  "tileM": 0.7, "shade": 0.5, "shadeM": 3.5}`) draw the bark sets `<id>-bark-<set>*` at their true size in place of the
  trunk picture, which has too few pixels up the stem for a close look. `from` and `to` are heights in the trunk
  picture: between them the lower bark gives way along an uneven border (noise in the shader). Branches below
  the border have the lower bark too. `shade` is the share of the upper bark's light left at the border, `shadeM` the
  metres above it where it has its own colour. The lab and the Unity export have them; the Godot, glb, Arborist and
  GSPro exports keep the trunk picture. A preset with `bark.tileM` does not use them, and without a set's pictures the
  trunk picture stands in its place.
  With them in place the bark's v follows the girth (`bark.byGirth`, set by the programs): a tile is as tall as it is
  wide on the stem and on every branch. `treegen about` and the lab's version line name a tiling bark whose pictures
  are missing; the stem is then drawn with the trunk picture, stretched over its height.
- The camera draws only in the view (`TreeLabApp.ViewRect`), so the bars and the side panel hide nothing of the tree.
  The look is `Runtime/TreeLab.uss` (dark, one blue for what is on or moved, green for what the size fit set).
- A slider row: name, slider, the value (typed, Enter), the unit, a reset. A slider moved by hand is blue and its
  group's head says how many are changed, with a reset for the group; one set by the size fit is green. **Reset every
  slider** at the bottom puts the preset back and keeps the sizes asked. The cards stay open or closed between runs.
- **Find a slider** shows only the sliders (and groups) whose name has the letters typed, their groups opened.
- A hint shows when the pointer rests on a control (Unity's own tooltips do not show in a player).
- **Keys** lists how to move in the view and sets the interface size (80 to 175 %, on top of the screen's scaling,
  kept between runs).
- **Save tree** (Ctrl+S) opens a dialog: a name made from the species, preset, seed and height; a folder (kept
  between runs, at first `saved` beside the app) with **Browse** for Windows' own folder dialog; what is written; a
  warning and **Replace** when a tree is already saved under the name; **Open the folder afterwards**. After saving
  it says where the tree is and how to use it, with **Open folder**. Esc closes it, Enter saves.
- The build's state in the top bar: blue while the tree is made, green when it is shown, red with the error's first
  line (the whole error as its hint) when it was not.

## Size first

The panel and the agent's command start from the tree wanted, not from the generator's parameters: **how tall, how
wide a crown, how high the branches start**. Any of the three may be left out.

- The generator program builds the tree, measures it as it stands (height, the leaves' mean width seen from above,
  the lowest branch's foot on the stem: `packages/trees/parts.ts`) and turns `heightM`, `crownRadiusM` and
  `crownBase` until the measures are within 2 %, in at most 12 rounds or 2 s (`scripts/lab-app/size.ts`).
- A measure not given follows the height: the tree's own proportions are kept, so a taller tree gets a wider crown
  and a higher first branch. A crown width given alone leaves the height. The stem's radius follows the size.
- In the panel each question shows the tree's own measure until it is moved. A moved one is asked for (blue; its
  cross lets go of it). The lines under the questions tell asked against built.
- A slider further down moved by hand (blue) wins over the fit: the tree is built with it, and the lines
  show where that leaves the measures.
- Every answer carries `built` (the tree's measures) and, with a size asked, `fit`: a row per measure with `asked`,
  `built`, the parameter turned and its value, and `pinned` (hand-set), `atLimit` (slider at its end) or `fixed`.
- `fixed`: turning the parameter moved nothing, so the measure is left out of the aim and told as built. No species
  is like that now: a crown drawn from guides (park-broadleaf, the estate oaks, the mesquites, the veteran pine)
  takes a crown base too, since the guides slide with it (`packages/trees/generator.ts` guideShift).
- Measured in the player (2026-12-12, park-broadleaf, about 100 000 triangles): a size asked costs 0.36 to 0.8 s of
  fitting (1 to 2 rounds, each a build of the first level only) before the tree itself is made, so a question let
  go to the drawn tree takes 0.75 to 1.2 s, against 0.52 s for a slider (of which 0.11 s is measuring the tree).
  With all three measures asked the width and the first branch pull at each other: 2 to 3 rounds, 1.5 to 2.5 s,
  and the crown width within 3 % (18 m tall, 20 m wide, branches from 6 m: built 18.0, 19.4 and 6.1).
  Birch and the willows fit in 15 to 250 ms. A weeping willow asked both tall and narrow (25 m by 10 m) is not
  reached: its height and width hang together, and the rows say what was built.
- `size.ts` reads the tree's measures with `packages/trees/parts.ts` (`treeMeasures`).

```
treegen fit park-broadleaf/park --height 18 --width 20            the recipe and asked against built; no app needed
treegen show birch/slender --height 15 --width 8 --branches-from 5 --views form-front
```

## Lab tools

Over the view's top left the lab's own tools are chips, each a switch. The agent sets the same with
`treegen look` (POST `/look`); only what is given changes, and the look stays until it is changed again.

| Switch | What it does |
|---|---|
| **Scale** | What `scripts/lab.ts` puts beside a tree for scale, from the same layout (`scripts/lab-scale.ts`): a staff in 1 m bands, a person 1.80 m tall, lines with labels at the top, the first branch and the lowest leaves, a tape round the stem at 1.3 m, a bar as wide as the crown, and a panel of numbers (measures, branches, triangles per level). Laid out again for every tree shown. Switching it on turns the window square on to the scale with all of it in view beside the panel; switching it off gives the view back. |
| **Leaves** | Off: the wood alone. |
| **Wind** | Off: the tree stands still. |
| **Detail** | One detail level drawn whatever the distance, or the one the distance gives. |

- The status bar shows every level's triangles as a bar, wood dark and leaves light, with the level the window draws
  now in bold. A budget for the nearest level can be typed in (kept between runs); over it the bar is red and the
  text beside it says by how much.
- The views `scale` and `scale-bare` are the lab's scale pictures: no perspective, square on to the staff, the tree
  and the numbers all in the frame (`treegen show park-broadleaf/park --views scale`). The lab's other views leave
  the scale out of their pictures, as in the lab.
- Not in the scale's numbers here: open feet and card gaps, which `scripts/lab.ts` looks for in every level's mesh
  (too slow for a slider).

### Seed gallery

**Seed gallery** shows the tree on the sliders at twelve seeds, from the seed in the seed field, as small pictures
along the bottom of the view. Each picture comes in as its tree is made (the trees pass through the view while they
are made, then the tree on the sliders comes back). A click on a picture takes its seed; the picture of the seed in
use is framed. **Next 12** and **Earlier 12** move on through the seeds. A size asked for is asked of every seed, so
a gallery with sizes takes the fit's time twelve times over. Moving a slider stops a gallery under way.

For agents: `treegen seeds park-broadleaf/park --from 1 --count 12 --out <dir>` (POST `/gallery`) writes
`seed-<n>.png` for each seed and one sheet of them all, `seeds.png`, each picture with its seed in its top left
corner, and prints every seed's height, crown width and LOD0 triangles. The last seed stays shown.

### Keep and compare

**Keep** leaves a copy of the shown tree standing to the left of the trees that come after it, under a label with
its preset and seed, and turns the view to hold both. The kept tree wears the same look (leaves, wind, level) and
stands clear of the scale while that is on. **Swap** puts the kept tree back on the sliders (species, preset, seed,
moved sliders, sizes asked) and keeps the one that was shown in its place, so two versions can be worked on in
turns. **Drop** takes the kept tree away. One tree is kept at a time; pictures of the lab's views leave it out.

For agents: `treegen keep` (POST `/keep`), `treegen keep --drop`, and `treegen compare --out both.png` (POST
`/compare`): the kept tree and the shown one side by side in one picture without perspective, kept on the left.
`/status` carries `kept` (its recipe; an empty one: none kept). Swap is the panel's own; an agent has the recipes.

`treegen press <button>` (POST `/panel`) presses one of the panel's buttons in the window: `another`, `gallery`,
`gallery-next`, `gallery-earlier`, `gallery-close`, `keep`, `swap`, `drop`, `frame`, `keys`, `details`, `save` (opens
the dialog), `save-now` (presses its Save), `save-close`. It sets the window up for the person
at it, and tests the panel without a mouse.

```
treegen look --scale on --leaves off        the wood alone beside the staff
treegen look --lod 2                         the third level forced
treegen look --scale off --leaves on --lod auto
```

## Moving in the view

| | |
|---|---|
| Drag | turns the view round the tree |
| Wheel | nearer and farther |
| Middle drag | slides the view (shift-drag: lifts it) |
| Right button held | flies, as an editor's scene view does: the mouse turns the camera where it stands, `W` `A` `S` `D` move it, `Q` and `E` sink and lift it, `Shift` is four times as fast, the wheel sets the speed (6 m/s at first, kept between runs). The pointer is hidden and comes back where it was pressed. The camera stays over the ground. Let go, and a drag turns round the point looked at, at the tree's depth |
| `F` | all that stands in the lab back in view |
| Left and right arrow | 45 degrees round the tree, to the next of the eight sides |
| Up and down arrow | one height up or down |

The view compass in the view's bottom left:

- **The ring**: the tree seen from above, front at the bottom (where the scale's reader stands). Its eight dots are
  the sides to stand on, turned to the tree's middle; the line is the camera's way to the tree (grey when the camera
  looks past it). The height and the distance stay.
- **Heights** `Top` (straight over the middle), `High` (35 degrees above it), `Level` (the middle's height),
  `Eye height` (a person's eye, 1.7 m over the ground, looking up at the middle). The side and the distance stay.
- **Where the camera stands, in words**: `Front-right, low, 30.0 m`; off a step `Front +12°, 8° above, 24.3 m`;
  `Free, ...` when it does not look at the tree's middle (after flying). The side and the height stood at are lit.
- **Distance**: steps of 10, 30, 60, 120 and 150 m, and the metres from the camera to the tree's middle as it is
  flown and turned; a number typed in (Enter) stands the camera that far off on the same line. Under it the
  camera's height over the ground (and the fly speed while flying).
- **Lab shot**: the camera where one of the lab's fixed shots stands; the name goes back to `none` once it moves.

For an agent `treegen view --from front-right --height low --distance 40` or `treegen view --turn 45` (POST `/view`)
does the same, and without flags tells where the camera stands, also in words (`name`); `/status` carries it as
`view`. `/view` also takes `{ eye: [x, y, z], at: [x, y, z], fov? }`: the camera at `eye` looking at `at` (metres,
the tree's foot at 0), for a close look at one part. `/screenshot` with `bare: true` takes the window's camera alone
over the whole window, without the panel: a clean picture from wherever `/view` put the camera. It needs a window;
without one (`-batchmode`) POST `/shoot { eye, at, fov?, widthPx?, heightPx?, name?, outDir? }` renders the same
camera the way the lab's shots are rendered, the tree in the app's own look, to `outDir/camera-<name>.png` (1050 x 1330
unless told). POST `/input` hands the app a mouse and a keyboard
state (`{ x, y, right: true, dx, dy, keys: ["W", "LeftShift"], text: "birch" }`, window pixels from the bottom left) as if a person
held them, until the next one: the view's handling checked from a script, the machine's own pointer left alone. A
window in front also hears the real mouse, which takes the state back: hand states to a window that is not in front.

## Build it

```
bun run lab:check      # what this computer lacks, each with the command that fixes it
bun run lab:build      # = bun scripts/lab-app/build.ts --player
bun run lab:open       # starts the built app
```

needs Bun, the project's Unity 6 editor (through Unity Hub, or `UNITY_EXE`) and the tree lab project: this repo's
`treelab/` (or `--project` / `TREE_LAB_LINK_PROJECT`, such as a private copy), which must not be open in Unity. It

1. builds `treegen.exe` from `scripts/lab-app/treegen.ts` (`bun build --compile`, for the computer it runs on),
2. copies the Unity scripts into the project (the app's from `scripts/unity-lab-app` into `Assets/TreeToolLabApp`, the
   tree builder and wind from `scripts/unity` into `Assets/TreeTool`, the editor lab from `scripts/unity-lab`), and the
   Tree Tool shader graphs as `scripts/engine-unity.ts` writes them into `Assets/TreeTool/Shaders`, so the app draws
   with the shaders an export carries. These copies are not in git (`treelab/.gitignore`): edit `scripts/`,
3. has Unity make the app's scene and the player: `<project>/Builds/TreeLab/TreeLab.exe`, or `TreeLab.app` on a Mac
   (`--target windows|mac` builds the other one, when Unity has that platform's module),
4. puts `treegen.exe` and the pictures (`--models`, default `../tree-tool-models/models`) beside it.

`--out <folder>` builds the player there instead: a running app holds its own files, so the next one is built beside
it. Without `--player` it does 1, 2 and 4 only; with the project open, build the player there
(**Tools > Tree Tool > Lab app > Build player**) and run `build.ts` once more to put the generator beside it.
In the editor the app also runs in play mode in `Assets/TreeToolLabApp/TreeLabApp.unity`.

The folder `Builds/TreeLab` is the whole program: copy or zip it.

### Keep a build up to date (for every session that judges trees in it)

A build carries its own generator (`treegen.exe`) and its own copy of the pictures (`models/`). Both go out of date
when someone changes the generator or installs pictures into the library, and the build shows nothing of it unless
it is refreshed. So:

- **After a change in `packages/trees` (or anything else `treegen.ts` is built from), or an install into the picture
  library (`../tree-tool-models/models`), refresh the build you judge in before you take a picture:**

  ```
  bun scripts/lab-app/build.ts --refresh [--out <the player's folder>]
  ```

  No Unity: the generator is built again and put beside the player, the build's pictures are made the library's
  (changed files copied, files the library no longer has taken away), and an app running from that folder loads
  both at once (POST `/reload`: the generator started again, the shown tree built again). About 2 s on this machine.
  New sliders show in a running app's panel only after a restart; a change in `scripts/unity-lab-app` or in the
  shaders (`scripts/engine-unity.ts`) still needs a player build (`--player`).
- **Do not keep a private copy of the player with pictures of its own.** Judge in a refreshed build; if you need
  another copy, refresh it the same way (`--out`), or start it with `-treelab-textures <the library's folder>` so it
  reads the library's pictures itself.
- **A build says when it is behind.** `build.ts` writes `treegen.json` beside `treegen.exe` (the commit, the
  generator's input files and their hashes, the repo, the library). The generator compares against them when asked:
  `GET /build` (and `/status`'s `build`, asked again every 20 s) tells the commit, which of the generator's files have
  changed in the repo since, and the species whose pictures differ from the library's, with the refresh command. The
  panel's status bar shows the commit, or in amber what is out of date. `treegen <command>` prints a
  `[treegen] This lab build ... is out of date` line to stderr and puts it in the reply as `outOfDate`.

## The agent's command

```
treegen show <species>/<preset> [--seed n] [--set path=value]... [--views a,b] [--out folder] [--max-px n] [--still]
treegen save <species>/<preset> [--seed n] [--set path=value]... --out <folder> [--name <file name>]
treegen values <species>/<preset> [--seed n] [--set path=value]...
treegen fit <species>/<preset> --height m [--width m] [--branches-from m] [--seed n] [--set path=value]...
treegen look [--scale on|off] [--leaves on|off] [--wind on|off] [--lod n|auto]
treegen view [--from front|front-right|right|...] [--turn 45|-45] [--height low|level|high|top] [--distance m]
treegen seeds <species>/<preset> [--from n] [--count 12] [--seeds a,b,c] [--max-px 260] [--out dir]
treegen keep [--name label] | keep --drop
treegen compare [--out file] [--max-px 1600]
        show and save take --height, --width and --branches-from too
treegen status | controls | views | quit
        [--port n] [--app <TreeLab.exe>] [--headless] [--exit]
```

`--set` takes what `scripts/engine.ts --set` takes. Views are `<set>-<shot>` of `scripts/lab-sets.json` (every set with
fixed shots), as built into the program: `treegen views` lists them.

## The API

`GET /status`, `GET /build`, `GET /controls`, `GET /print`; `POST /values`, `/show`, `/shoot`, `/look`, `/gallery`, `/keep`, `/compare`, `/panel`, `/view`, `/input`, `/screenshot`, `/save`, `/prefab`,
`/reload`, `/quit` with a JSON object as body and the header `X-Tree-Lab` (any value). The list with every field is at the top of
`scripts/unity-lab-app/Runtime/TreeLabApp.cs`.

```
curl -X POST -H "X-Tree-Lab: 1" http://127.0.0.1:5194/show -d '{"recipe":{"species":"park-broadleaf","preset":"park","seed":1,"set":{}},"views":["form-front"],"outDir":"C:/tmp/pictures"}'
```

An MCP server would be a thin adapter on this API (not built): tools `show_tree` (recipe and views in; the pictures
as images and the numbers out), `list_controls`, `list_views`, `save_tree`, `status`, each one call; it starts the app
without a window when none answers, as `treegen show --headless` does.

## How it is put together

- **The generator runs as its own program**, started by the app and spoken to over stdin and stdout (a JSON line in;
  a length and the bytes out). It is the repo's TypeScript as it is (`packages/trees`, the export writers, the lab's
  views, `scripts/lab-link/tree.ts` for the mesh buffers and tangents) compiled by Bun into one file. The app needs
  Unity's Mono scripting backend for it (IL2CPP cannot start a program).
- **The app has no editor code** (`scripts/unity-lab-app/Runtime`): `TreeLabCore.cs` builds the meshes from the
  buffers, places them as `TreeToolBuilder.SavePrefab` sets up a prefab and shoots as `TreeLab.Shoot` does;
  `TreeLabMaterials.cs` is the run-time twin of `TreeToolBuilder.Build`'s textures and materials (pictures read from
  disk, mask maps packed, mip levels made as the importer makes them); `TreeLabApp.cs` holds the generator, the API and
  the view; `TreeLabPanel.cs` is the panel (run-time UI Toolkit), built from the generator's control list, and `TreeLab.uss` its look.
- **The editor is needed once**, to build (`scripts/unity-lab-app/Editor/TreeLabAppBuild.cs`): the app's scene is the
  lab scene with the app's object in it, two material templates made from the Tree Tool shader graphs, so that
  the player holds the shaders with the right keywords, and an event system with the Input System package's module
  (without it the panel gets no pointer in a player).
- **`TreeLabMaterials.cs` follows `TreeToolBuilder.Build` by hand**: when the builder sets a new value, the twin must
  too. `GET /print` for the shown tree and for the built prefab (`POST /prefab`) shows a value that differs.
- **Save** is the generator's own writers: the same files `scripts/engine.ts` writes under `unity/TreeTool`, byte for
  byte (checked for one recipe), plus `recipe.json`. Making the prefab from them still takes a Unity 6 HDRP project:
  copy `TreeTool` into its `Assets`, then Tools > Tree Tool > Build trees.

## Measured (2026-12-12, one machine: Windows 11, RTX 5070 Ti, Unity 6000.3.10f1, HDRP 17.3)

| | |
|---|---|
| The program's folder | 303 MB (Unity player 185, `treegen.exe` 94, park-broadleaf's pictures 23); 138 MB zipped |
| Player build | 175 s the first time, 5 to 13 s after a script change |
| Start | the API answers 2.4 to 3.6 s after the program is started; the first tree is drawn about 1.5 s later (the pictures are read once, 0.7 s) |
| A slider let go, until the new tree is drawn | 445 to 511 ms: generator 360 to 425, tangents 40 to 55, packing 15, pipe 5, meshes 4, the frame 10 to 15 |
| Without a window (`--headless --exit`) | HDRP renders in `-batchmode`; start, one tree, four pictures and exit took 13 s |
| Run-time tree against the built prefab, four views | mean difference 0.2 to 1.2 of 255 a pixel; the same sky and leaf share to 0.4 % |
| The player against the editor, the same run-time tree | mean difference 0.04 to 0.08 of 255 |
| Save from the player | every file the same as the generator program's export; that export the same as `scripts/engine.ts`'s for one recipe |

The run-time tree and the prefab differ where a leaf's edge crosses a pixel: the app's atlas is not compressed and the
prefab's is BC7. Material values, LOD group, mesh bounds and counts print the same (`GET /print`).

Checked with a pointer driven from a script, not by a person: the seed button and a slider drag send a tree when let
go, the view turns and the wheel moves it. One of two slider drags did not take and the panel scrolled once: try it by
hand.

## What is not the same as a built prefab

- Textures are not compressed in the app (the importer makes BC7 and BC5): about four times the texture memory.
- A prefab in a player has its normals, tangents and UVs packed to 16 bits (the player's vertex compression); the
  run-time tree keeps 32.
- Pictures over 2048 px are not scaled down.
- `scripts/engine.ts` flags that are not part of a recipe (`--leaf-back-face-view` and the like) are not passed on.
