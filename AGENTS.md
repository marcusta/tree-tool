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
- The generator is rebuilt part by part from the root foot upwards, each part to the rules and numbers of the
  research report [docs/tree-architecture.md](docs/tree-architecture.md) (its notes and the check of its formulas:
  `docs/tree-architecture-notes/`), shown close up beside photographs of that part, and approved by Marcus before
  the next part begins.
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
     `models/pine` and `models/park-broadleaf` are the species' pictures the lab draws with.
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
