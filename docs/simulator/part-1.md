# Part 1: the foot

Marcus approved this part on 14 December 2026.

Branch `simulator/part-1`. Astra finished the photo comparison below. Marcus decides when Claude takes the review.

## Claude's baseline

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
At the baseline the list had `young` and `full`. A number in the preset itself goes before the profile's.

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

## Open at the baseline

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

## Astra's comparison

### Scots pine photographs

I would drop 1.5 to 1.9 as a requirement for Scots pine. A tree with exposed roots can look that wide.
On grass the stem can stay nearly straight down to the last visible bark. I used **1.15 to 1.45** as a
provisional visual target for open ground. The endpoints are estimates (E).

| Photograph | What to compare |
|---|---|
| [Grimberg, Eksjö](https://commons.wikimedia.org/wiki/File:Trunk_of_Grimberg_natural_monument_Scots_pine_(Pinus_sylvestris).jpg) | Compare with `full` 7b. The plates run down the stem into low shoulders. In the 800 px preview the foreground stem spans about 230 px above the shoulders and 260 px just above the grass. Grass hides the contact line. |
| [Korseberg](https://commons.wikimedia.org/wiki/File:Tallar_p%C3%A5_Korseberg.jpg) | The pine beside the path widens close to the grass. The tree is too small in the frame to measure. |
| [Myrstigen](https://commons.wikimedia.org/wiki/File:Pine_root_in_the_forest_by_Myrstigen.jpg) | Compare with `young` 1b. A thick root curves over rock and stays rounded where it leaves the stem. Its exposed length would exaggerate the width on level soil. |
| [Brastad](https://commons.wikimedia.org/wiki/File:Knobby_pine_tree_base_in_Brastad.jpg) | The fork and cut stems share a swollen base. There is no single stem diameter to use here. |

The photos stay on Commons. Each shows one projection. `footWidth` averages 180 projections of the model's
ground ring and excludes separate surface roots. The photos cannot establish a population range.

### Same cameras before and after

Each row shows **a before, a after, b before, b after**. The first pair uses the same seed as the second.
The original sheets above supply the before frames.

The rows show `full` 1, `full` 7, `young` 1 and `young` 7. Only `young` uses the near views.

![Full and young pine feet before and after](part-1/compare-grown.jpg)

The rows show `veteran-slope`, `windswept`, `full-high`, all seed 1.

![Three formerly conical feet before and after](part-1/compare-cone.jpg)

I ran `lab:build`, `lab:open` and `lab:refresh` on this Mac. The first shots after refresh still showed the
old shapes. I restarted the player with `treelab/Builds/TreeLab/treegen quit` and `bun run lab:open`, then
ran the commands above for each row. All seven LOD0 triangle counts matched local `generateTree` results.

### Changes and measurements

- The profile now draws 4 to 7 lobes. Amount rose from 0.33 to 0.39 and swell from 0.02 to 0.055.
  Exposure fell from 0.15 to 0.06 to shorten the strongest tip. All inputs still carry E.
- `young` keeps five lobes with `lobesMax: 0`. Height fell from 0.6 to 0.47 DBH. Amount is 0.31,
  swell 0.035 and irregularity 0.045. The preset now inherits zero surface roots, ribs and fluting.
  The separate spikes and black gaps are gone in both b views. The profile test now expects no range faults.
- `veteran-slope`, `windswept` and `full-high` use the profile. The veteran has more spread
  (amount 0.47, swell 0.08). The new rings start 12 cm below ground before scaling, which also changes
  where the generator samples the trunk collider.
- On a plain stem the bark's U coordinate follows each foot vertex's angle instead of its column number.
  The diagonal fold on `full` 7b is gone. Seeds 1 and 7 now draw six lobes, so the 24-sided ring uses
  even angles. The UV test uses seed 11 to exercise the four-lobe case where the corners actually move.

For seeds 1 through 20, call `buildSkeleton(presetParams('pine', preset), species('pine').materials.sprites, seed)`
and pass its `foot` to `footWidth`. The median averages the two middle widths.

| Preset | Least | Median | Most |
|---|---:|---:|---:|
| `full`, `windswept`, `full-high` | 1.241 | 1.285 | 1.339 |
| `young` | 1.181 | 1.208 | 1.246 |
| `veteran-slope` | 1.317 | 1.371 | 1.439 |

### Still open

- Marcus needs to judge the shapes and the proposed width. Clear side views of the same open-grown pine
  from several directions with the soil line visible would help check the estimate.
- The lab ground still cuts a sharp line, especially under `veteran-slope` 1b. Low-detail rings soften the
  lobes. The width table describes the continuous surface before mesh reduction.
- These level-ground views need no new growth rule. The presets do not model a root following a rock.
  The tests still exercise optional surface roots with `roots: 0.8`.
- No golf-map builds were run.

## Claude's review

I read the code changes in `4e4ff6e` and ran the four commands under Checks: typecheck and build pass, 137 package
tests and 66 script tests pass. A hash of every preset's mesh at seeds 1 and 7 differs from the baseline for the five pine
presets and for no other species. The foot widths of `full` and `young` match the table above.

- The bark on a plain stem now lies at its true angle. Over seeds 1 to 20 the largest error in the foot of `full` fell
  from 45 to 9 degrees. The measure takes the angle from each ring's centre of mass, which an uneven foot moves,
  so part of the 9 degrees is the measure.
- The correction does not reach `young`. Its stem has relief, so it takes the other path through `tube`, and its
  largest error is 18 degrees (16 before). The pictures show no fold there. Part 6 rebuilds the bark for simulated trees.
- The detail map's U still follows the column number on every stem.
- The width target 1.15-1.45 is an estimate (E). Marcus approved it as the pass limit on 14 December 2026.

### Stubs on the lower stem

Marcus saw thin straight stubs low on a pine in the lab. They come from code older than this part, which does not
touch them. There are two sources:

| Source | Presets | What it draws at seeds 1, 2, 7 and 11 |
|---|---|---|
| `deadStubs` in `whorled.ts` | `full`, `young` | three per tree. `full`: 0.36-0.58 m long, 3.1-4.6 m up, 46-70 mm thick. `young`: 0.16-0.25 m long, 1.0-1.5 m up |
| `stubs` in `generator.ts` | `full-high` (4), `windswept` (2), `veteran-slope` (1) | 0.26-1.12 m long, always 70 mm thick at the foot, at random heights |

The report gives stubs of 0.02-0.15 m (E) and more than 40 years before the stem has grown over one. Part 4 replaces
both sources with branches that die, break and are grown over. Part 6 makes the joint with the stem.

## Checks

Astra and Claude each ran all four commands on macOS. Typecheck and build passed. Bun passed 137 package tests and 66 script tests.

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

No Unity project with the NatureManufacture packs has imported a package built from this branch.
