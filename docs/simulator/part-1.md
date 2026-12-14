# Part 1: the foot

Branch `simulator/part-1`. Turn: Astra, when Marcus says so.

## What is built

Commit `bd48288`: the profile format, its loader and the pine's foot read from a profile. All 25 presets, seeds 1 and 7,
give the same tree to the bit as before. The foot's shape code (`packages/trees/foot.ts`) is the same as before.

| File | What it holds |
|---|---|
| `packages/trees/profiles/pinus-sylvestris.json` | the pine's numbers for the foot, with range and source mark |
| `packages/trees/profiles/categories/rauh-1.json` | the mechanisms the category has on: `foot` |
| `packages/trees/profiles/sources.json` | the source keys an `S:` or `s:` mark may name, from the report |
| `packages/trees/simulator/inputs.ts` | every input a mechanism takes, with its unit |
| `packages/trees/simulator/profile.ts` | the loader: lists every fault of a profile in one error |
| `packages/trees/simulator/presets.ts` | which generator number each input sets |

A preset takes its foot from the profile when `packages/trees/species.json` lists it under the species' `grown.foot`.
The list has `young` and `full`. A number in the preset itself goes before the profile's.

`footWidth` in `foot.ts` gives the foot's width at the ground seen from one side, averaged over all sides, relative to
the stem just above the foot.

## Take the pictures

Build the lab app once on this branch. An older player draws the pine in grey and orange bands, because it lacks the
shader code for the pine's lower and upper bark.

```bash
bun run lab:build
```

The pine's lower and upper bark pictures (`models/pine/pine-bark-lower*`, `pine-bark-upper*`) are not committed in
`tree-tool-models` yet. They exist only in the checkout on Marcus's Mac, and a fresh clone lacks them.

After a change in `packages/trees` or the pictures, refresh it. The app may run.

```bash
bun run lab:refresh
```

After a change in `scripts/unity-lab-app`, `scripts/unity`, `scripts/engine-unity.ts` or a shader, run `lab:build`
again. `treegen status` compares the generator and the pictures with the repo, not the player. It says "up to date"
for a player with old shaders.

```bash
treelab/Builds/TreeLab/treegen show pine/full --seed 1 --views pine-foot-a,pine-foot-b --out out/foot/full-1
```

```bash
treelab/Builds/TreeLab/treegen show pine/young --seed 1 --views pine-foot-near-a,pine-foot-near-b --out out/foot/young-1
```

Seeds 1 and 7. `pine-foot-a` and `-b` stand 2.6 m from the stem on two sides, `pine-foot-near-a` and `-b` 1.4 m.
`--set foot.amount=0.8` tries a number without changing a file.

## Before

`pine/full` (top) and `pine/young` (bottom), seed 1 from a and b, then seed 7 from a and b:

![The feet of pine/full and pine/young](part-1/before-grown.jpg)

`pine/veteran-slope`, `pine/windswept` and `pine/full-high`, seed 1, from a (top) and b (bottom):

![The feet of the presets without roots](part-1/before-cone.jpg)

## Measured

Width of the foot at the ground relative to the stem, seeds 1 to 20:

| Preset | Least | Median | Most |
|---|---|---|---|
| `pine/full` | 1.18 | 1.22 | 1.24 |
| `pine/young` | 1.41 | 1.48 | 1.58 |
| `park-broadleaf/park-rooted` | 1.52 | 1.65 | 1.85 |

`pine/full` with other numbers, same seeds:

| Numbers changed | Least | Median | Most |
|---|---|---|---|
| `foot.amount` 0.5 | 1.27 | 1.33 | 1.36 |
| `foot.amount` 0.8 | 1.46 | 1.55 | 1.59 |
| `foot.lobes` 7 | 1.21 | 1.23 | 1.28 |
| `foot.amount` 0.5, `foot.swell` 0.15 | 1.43 | 1.51 | 1.54 |
| `foot.amount` 0.8, `foot.swell` 0.15 | 1.64 | 1.76 | 1.80 |

## Open

1. `pine/full`'s foot is narrower than the target `footWidth`, 1.5 to 1.9. `foot.amount` reaches it within its range
   of 0.3 to 0.8.
2. The target comes from photographs of park trees. Whether it holds for pine needs photographs of pine. The target is
   not approved.
3. The bark shears on `pine/full` where the roots spread: strongest on seed 7 from b.
4. `pine/young`'s roots leave the stem as separate spikes with dark holes beside them. Its `foot.heightDbh` is 0.6, outside
   0.3 to 0.5. The test lists that as an open fault: take it out of `OPEN_FAULTS` in
   `packages/trees/simulator/profile.test.ts` when it is mended.
5. `veteran-slope`, `windswept` and `full-high` have no roots: the stem widens as a cone with a visibly polygonal edge
   at the ground. To give them the profile's foot, add them to `grown.foot`.
6. `foot.lobes` is fixed at 4. Without its `value` each tree draws 4 to 7. `pine/young` sets `lobes` 5 of its own, so it
   then needs `"lobesMax": 0` beside it, or it draws 5 to 7.
7. Every number of the foot has the mark `E`, our own estimate.
8. The wood meets the lab's ground in a hard line. The lab has no litter or grass.

golf-map builds trees with this package. The commit that changes a foot names the presets, so golf-map can see which of
its trees change. Which pine presets golf-map uses is not checked.

## Checks

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

No Unity project with the NatureManufacture packs has imported a package built from this branch.
