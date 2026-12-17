# tree-tool — AGENTS

Procedural trees as `.unitypackage` files, built in the browser. Start with [README.md](README.md).

## Rules

- `packages/trees` has no dependencies and no Node or DOM APIs outside its tests: the same code runs in Bun, in a
  web worker and in golf-map. Byte writers use `Uint8Array` and `CompressionStream`.
- A file goes into the repo, the app or a shared model only when its licence allows passing it on as a file:
  our own work, CC0, CC BY 4.0 or CC BY-SA 4.0 (the last two with author and source carried along). Never a file
  from an Asset Store pack (NatureManufacture, Forst), Fab / Quixel / Megascans, or anything CC BY-ND or CC BY-NC:
  those are referred to by GUID and name only, as the catalogue does. Pictures we drew (`packages/trees/atlas/`)
  are our own. Shared models live in the `tree-tool-models` repo, which states the same rule for contributors.
- The package is used by golf-map (`D:\golf-map`): its tree editor, `scripts/trees.ts` and the Unity tree builds.
  A change to the generator's output changes golf-map's trees: say so in the commit.
- `packages/trees/models.ts` and `scripts/models.ts` are the check every pull request to `tree-tool-models` runs (its
  workflow checks out this repo's `main`). A stricter check can fail models already merged: run
  `bun scripts/models.ts check ../tree-tool-models/models` before pushing a change to them.
- The generator becomes a tree simulator ([docs/tree-simulator.md](docs/tree-simulator.md)). The simulator's code is
  built part by part from the root foot upwards: foot, stem, whorls and buds, light and shedding, sag, then the
  reduction to 3D geometry. Each part follows the rules and numbers of the research report
  [docs/tree-architecture.md](docs/tree-architecture.md) (its notes and the check of its formulas:
  `docs/tree-architecture-notes/`), is shown close up beside photographs of that part, and is approved by Marcus
  before the next part begins. Species are configuration on top of that code: a new kind of growth adds a mechanism to
  the simulator, a new species adds a profile.
- A laid-out tree ([docs/tree-layout.md](docs/tree-layout.md)) has its stem and main limbs written down by hand from a
  photograph, and grows the rest by rule. It is the configuration of that one tree. A shape that every tree of a species
  needs is a growth rule in the simulator, not a layout. A layout's checks report and never correct.
- Two agents build the simulator in turns on one branch per part, `simulator/part-<n>`. Whoever has the turn owns the
  code, and Marcus says when the turn passes. The order for each part:
  1. Claude builds the mechanism and its tests, runs fixed seeds, commits, and writes the handover
     `docs/simulator/part-<n>.md`: the commit, the commands, the seeds, the camera views and what is open.
  2. Astra compares the result with photographs, adjusts numbers and shape (shape code too), adds to the handover and
     commits.
  3. Claude reads Astra's changes and runs the checks.
  4. Marcus gets pictures before and after beside the photographs, and approves the part or sends it back.

  Claude owns the growth rules, the profile format and its loader, `try`, `check`, `recipe` and `sheet`, the triangle
  budget, areas and export. Astra owns a species' numbers within their sources' ranges, reference photographs, seeds,
  camera views, branch joints, bark, normals and the placing of cards. When a shape needs a growth rule that does not
  exist, Astra describes the fault with a seed and a picture, and Claude builds the rule. A photograph without a licence
  that allows passing it on stays outside the repo: the handover links to it.
- The catalogue's `index.ts` is written by `bun run package -- catalogue`; when adding a profile by hand, add it there.
- Everything in the repo is English. Chat with Marcus is in Swedish.
- No `Co-Authored-By` lines in commits.

## Checks before a commit

`bun run typecheck`, `bun run test`, `bun run build`. For a change to the writers, build a package
(`bun run package -- pine/full --out out`) and import it into a Unity project that has the NatureManufacture packs.

## Tree lab app (Windows and macOS)

The lab app (a Unity 6 HDRP player with the generator beside it) is built from this repo alone: its Unity project is
`treelab/`, its scripts are `scripts/unity-lab-app` (copied into the project by the build; the project's copies are
not in git, so edit `scripts/`). What it does and how to drive it: [scripts/lab-app/README.md](scripts/lab-app/README.md).

On a fresh clone, Mac or Windows, when Marcus asks for the lab app ("bygg treelab", "kör labbet"):

1. `bun run lab:check`. It lists what this computer lacks, each with the command that fixes it. Work through them:
   - **Bun** missing: `curl -fsSL https://bun.sh/install | bash` (macOS), `powershell -c "irm bun.sh/install.ps1 | iex"`
     (Windows); then a new shell.
   - **packages**: `bun install` in the repo.
   - **pictures**: clone `https://github.com/marcusta/tree-tool-models` beside this repo (`../tree-tool-models`); its
     `models/<species>/` folders hold the bark, and the leaves of species without `leafPictures`. The Scots pine's
     needles are `packages/trees/atlas/pine-grown/pine*` (species.json `leafPictures`), for every pine preset and in
     every way out: the web editor, the lab app and `scripts/engine.ts`. `models/pine` holds no needles.
   - **Unity**: Unity Hub first (macOS: `brew install --cask unity-hub`, or https://unity.com/download). Marcus signs in
     and activates a licence in the Hub himself: ask him, never enter his account. Then the Unity CLI (macOS:
     `brew install --cask unity-cli`; Unity Hub 4 no longer installs editors from the command line) and the install
     command the check prints (the project's exact version, from `treelab/ProjectSettings/ProjectVersion.txt`). The
     editor builds a player for its own platform as it comes; no Xcode is needed (the app is Mono, not IL2CPP).
   - **Rosetta 2** (Apple silicon): the Unity editor closes without it. Marcus runs `softwareupdate --install-rosetta`
     and accepts Apple's licence himself, as he does the editor's own terms (`unity terms accept <version>`).
   - **project open in Unity**: the build runs Unity on its own; ask Marcus to close the project.
2. `bun run lab:build`: the generator, the scripts, the player. The first run imports the project (several minutes);
   later ones take under a minute. It ends with the player's folder: `treelab/Builds/TreeLab/` with `TreeLab.app` (macOS)
   or `TreeLab.exe` (Windows), `treegen` and `models/` beside it.
3. `bun run lab:open` starts it with its window. Check it before saying it works: `treelab/Builds/TreeLab/treegen
   status` (`treegen.exe` on Windows) answers with `"ok": true`, and `treegen show pine/full --views form-front` writes
   a picture to look at.
4. After a change in `packages/trees` or the pictures: `bun run lab:refresh` (seconds, no Unity, the app may run).
   After a change in `scripts/unity-lab-app`, `scripts/unity` or the shaders: `bun run lab:build` again.

macOS: if Gatekeeper stops `TreeLab.app` or `treegen` ("cannot be opened"), they were copied from another computer:
build them on this Mac, or clear the mark with `xattr -dr com.apple.quarantine treelab/Builds/TreeLab`. A Windows
player cannot be built on a Mac or the other way round unless Unity has that platform's module
(`bun scripts/lab-app/build.ts --check --target windows|mac` prints the command); nothing needs it.
