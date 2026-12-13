# Lab link: the page's tree in Unity's light

The tree tool's page as the control panel of the Unity tree lab. Move a slider, and the tree is shown in the lab scene
(Unity 6 HDRP, the lab's light and cameras) with the materials a built tree gets; the lab's picture comes back into the
page, beside the three.js preview. Nothing is exported or imported on the way: the meshes go to Unity as buffers.
**Save** writes the tree through the usual path (`scripts/lab.ts`: export, import, prefab) with its recipe beside it.

## Start

```
bun scripts/lab-link/start.ts
```

Then open http://localhost:5193/ . The command

1. copies the receiver (`scripts/unity-lab-link/Editor/TreeLabLink.cs`) into the lab project when it has changed,
2. starts Unity on the lab project when no editor has it open (about a minute the first time),
3. starts the local process (http://127.0.0.1:5191) and the page (the app's Vite server on port 5193, with the lab
   panel added).

The lab project is this repo's `treelab/` (or `--project`, or `TREE_LAB_LINK_PROJECT`: a copy of its own, so that a tree
lab another session shoots in is never touched). A folder that does not exist yet is made from a tree lab once:

```
bun scripts/lab-link/start.ts --project <new folder> --from <tree lab project>
```

(`--from` copies that project's `Assets` without the built trees, `Packages` and `ProjectSettings`; Unity builds its
`Library` on the first start, which takes some minutes.)

Ctrl+C stops the local process and the page. The Unity editor stays open: close it yourself when you are done.

| Flag | |
|---|---|
| `--project <folder>` | the lab project (default above) |
| `--from <folder>` | make the lab project from this tree lab project, when it does not exist |
| `--no-unity` | do not start or refresh Unity (you opened the project yourself) |
| `--no-page` | only the local process (for the agent command) |
| `--port`, `--page-port`, `--unity-port` | 5191, 5193, 5192 |
| `--textures <folder>` | the species' pictures (default `../tree-tool-models/models/<species>`, as `scripts/lab.ts`) |
| `--bridge <call.ts>` | golf-map's Unity bridge client (default `../golf-map/unity/mcp/call.ts`), used to refresh the editor and by `scripts/lab.ts` |

Needs: a Unity 6 editor under `C:/Program Files/Unity/Hub/Editor` (or `UNITY_EXE`), the golf-map bridge in the lab
project (it is there when the project is a copy of the tree lab), and the species' pictures.

## The page

http://localhost:5193/ is the tree tool's page with one more pane, **Unity lab**, between the preview and the sliders.

- A change is sent when a slider is **released** (and on any other change in the panel: species, preset, seed). While a
  slider is dragged only the three.js preview follows. The latest change wins.
- The set list and the buttons under it are the lab's fixed views (`scripts/lab-sets.json`, every set with fixed
  `shots`); a click shoots the shown tree from that camera.
- Under the picture: the time from release to picture with its parts, the triangles per LOD (wood and leaves), the
  height, and the size of what was sent.
- **Save tree** (with a name) builds the tree for real and says where the prefab and the recipe are, and whether the
  built tree differs from the shown one.
- With no receiver the pane says so and the page works as it always does. It looks for the receiver every 1.5 s.

The published page does not contain the pane: it is added by this folder's Vite config (`vite.config.ts`) only.

## For an agent: one command

```
bun scripts/lab-link/show.ts park-broadleaf/park --seed 3 --set crownRadiusM=6 --views form-front,close-under-up
```

prints one JSON object: the recipe, `triangles` per level (`total`, `wood`, `leaves`), `heightM`, `counts`, `ms` (the
parts of the time), and `pictures` (file, set, name, size). The lab project must be open in Unity with the receiver
(`start.ts` does that; `--no-page` if the page is not wanted).

| | |
|---|---|
| `--set path=value` (repeatable) | an override, as `scripts/engine.ts --set` |
| `--views a,b` | views to shoot, `<set>-<shot>` (default `form-front`); `bun scripts/lab-link/show.ts --views` lists them |
| `--out <dir>` | where the pictures go (default `out/lab-link/shown`) |
| `--max-px <n>` | cap on a picture's longer side (the page uses 1400) |
| `--still` | no wind in the pictures (the page's pictures are still) |
| `--save <name>` | build the tree for real as well (below) |
| `--controls [species/preset]` | the control list from `packages/trees/controls.ts`, with the recipe's values when one is given |

## Save

`--save <name>` or the page's button runs `scripts/lab.ts <species>/<preset> --variant-name <name> --params <the
overrides> --seed <n>` against the lab project: the prefab is `Assets/TreeTool/Trees/lab_<name>_s<seed>/<species>.prefab`
there, and `recipe.json` lies beside it and in `out/lab-link/saved/<name>/` (with `run.json`, and the pictures of the
shown and the built tree from the same views). The answer's `rebuild` is the `lab.ts` command that makes the same tree.

`differences` in the answer lists what differs between the shown tree and the built prefab: triangles per sub-mesh,
vertex attributes, bounds, LOD group, every material value. An empty list is the normal case. If it is not empty, the
link has drifted from `engine.ts` or the builder: fix the link (`tree.ts` for meshes and LODs, `link.ts` for material
values).

## How it works

```
page (app/src/lab-link.ts)  --recipe-->  local process (start.ts: tree.ts, link.ts)  --buffers-->  Unity (TreeLabLink.cs)
                            <--picture + numbers--                                   <--picture file + print--
```

- **Recipe**: `{ species, preset, seed, set }`, `set` being the overrides as `engine.ts --set path=value`. The page
  takes it from its own state (`window.__tree.settings()`).
- **Local process** (`tree.ts`): the generator with the same LOD table as `engine.ts` (the preset's `lods` or the
  defaults, plus the shadow mesh), in Unity's axes as the FBX comes in, with the tangents the importer would make
  (`tangents.ts`, MikkTSpace). `link.ts` sends them and asks for pictures.
- **Receiver** (`TreeLabLink.cs`, an editor script with its own listener on 127.0.0.1:5192): builds the meshes from the
  buffers, puts them under the lab's "TreeLab tree" with an LOD group like a prefab's, gives them copies of the
  species' built materials, and shoots through the lab's own `TreeLab.Shoot`.
- **Materials**: the first time a species is shown (and when its pictures or `species.json` change) the link builds
  the species once through `scripts/lab.ts` (variant `link-base-<species>`, about 10 s) and from then on uses that
  build's bark and leaf materials. The few values that follow the recipe (tree height, bark normal strength) are set
  per tree.
- Both listeners bind to 127.0.0.1 and refuse requests from another origin.
- Tests: `bun test scripts/lab-link` (the tangents). The link as a whole is checked by a save: `differences` and the
  shown and built pictures side by side.

## Time, park-broadleaf/park at full detail (2026-12-12)

LOD0 88 708 triangles, four meshes, 10 MB sent. From slider release to the picture in the page, warm: **about 0.75 s**
(0.71 to 0.87 over eight changes; the first after start is about 1.1 s).

| Part | ms |
|---|---|
| generator (four levels) | 400-480 |
| tangents | 90-110 |
| packing and transfer both ways | 25-50 |
| Unity: wait for the editor's main thread | 0-100 |
| Unity: reading the buffers, meshes, objects | 6-10 |
| Unity: the picture (the lab's 12 frames, 1050x1330, read back, PNG) | 140-175 |

The generator is the larger half. A build through `scripts/lab.ts` for the same tree is 10 to 20 s.

## Limits

- One tree at a time, in one lab project; requests are taken in turn.
- The page's pictures are drawn without wind and at most 1400 px on the longer side. `show.ts` without `--still` and
  `--max-px` gives the lab's own.
- Sets without fixed `shots` in `scripts/lab-sets.json` (orbits and the like) are not offered as views.
- A species needs its pictures (`--textures`) for the base build; without them there are no materials to wear.
- A new control in `controls.ts` reaches the page and `--controls` by itself. A new material value that follows the
  recipe has to be added in `link.ts` (`differences` on a save shows when one is missing).
- The shown tree lives in the scene only (never saved with it) and is gone when the editor reloads its scripts; the
  next change sends it again.
