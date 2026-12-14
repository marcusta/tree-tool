# Part 2: the stem

Marcus approved this part on 14 December 2026.

Branch `simulator/part-2`. Claude's baseline, Astra's comparison and Claude's review are done.

## Claude's baseline

Commit `00fe681`. The simulator grows a bare Scots pine stem, one leader shoot a year. No preset uses it, so the lab app
cannot show it. The meshes of all 25 presets at seeds 1 and 7 are the same as before the part.

| File | What it holds |
|---|---|
| `packages/trees/profiles/pinus-sylvestris.json` | the pine's numbers for the stem, `stem.*`, with range and source mark |
| `packages/trees/simulator/site.ts` | height by age: Hägglund's 1974 curves for Scots pine, or a curve given as points |
| `packages/trees/simulator/settings.ts` | the tree's own settings: seed, site, light from one side, numbers that replace the profile's |
| `packages/trees/simulator/stem.ts` | the year's shoot, the lean and the taper |
| `packages/trees/simulator/grow.ts` | the yearly loop |
| `scripts/grow.ts`, `scripts/grow/` | the tools `try` and `sheet`, the measures and the drawing |

How the stem grows:

- **Height.** The site's curve gives the year's mean shoot. Good and bad years multiply it (`yearSpread`, `yearMemory`).
  The default site is T24, 24 m at 100 years, natural regeneration.
- **Lean.** The leader turns a part of the way towards its set direction each year (`turnPart`), with a random turn on
  top (`wanderDeg`). The set direction is straight up, or towards the open side when the tree has light from one side
  (`leanMaxDeg` times `leanPart` times the light's asymmetry). Wood that has grown does not move until part 5.
- **Thickness.** Diameter at breast height follows the height of the stem. Each tree draws `girthPart`, 0.6 to 1 of an
  open-grown tree's diameter. The taper is the reduced Kozak curve with three powers, `taperButt`, `taperMid` and
  `taperTop`.

## Take the pictures

The tools run in Bun, without Unity. The same seed is the same tree at every age. The foot in the pictures is part 1's.

```bash
bun run grow -- sheet pine --ages 20,70,140 --count 4 --name part-2-ages
```

```bash
bun run grow -- sheet pine --ages 20,70,140 --count 4 --light 0:1 --name part-2-edge
```

```bash
bun run grow -- sheet pine --ages 20,70,140 --count 4 --from 0 --to 3 --px 800 --name part-2-butts
```

The pictures land in `out/grow/<name>/sheet.png`. The view has no perspective. `--right 90` turns it a quarter,
`--from` and `--to` choose the heights shown, `--seeds 3,7` the trees. `--set stem.wanderDeg=0.8` tries a number without
changing the profile. Seeds 1001 to 1100 are kept for judging recipes, and both tools refuse them.

[Before and after sheets](#before-and-after) use the same seeds and views.

## Baseline measurements

Seeds 1 to 100, site T24, light from all sides. Median, with the 10 % and 90 % quantiles:

| Measure | 20 years | 70 years | 140 years |
|---|---|---|---|
| Height, m | 6.1 (5.5 to 6.7) | 20.0 (19.2 to 21.1) | 26.2 (25.3 to 27.3) |
| Diameter at 1.3 m, cm | 8.3 (6.5 to 9.9) | 30.2 (24.2 to 35.3) | 40.8 (32.4 to 47.0) |
| Height over diameter | 72 (63 to 90) | 65 (58 to 83) | 64 (57 to 82) |
| Diameter at half height, cm | 6.5 (5.1 to 7.6) | 20.4 (16.3 to 23.8) | 27.1 (21.4 to 31.1) |
| Tip beside the foot, m | 0.14 (0.05 to 0.26) | 0.36 (0.13 to 0.68) | 0.40 (0.16 to 0.76) |
| Largest bow from a straight line, m | 0.03 (0.02 to 0.06) | 0.15 (0.09 to 0.24) | 0.19 (0.11 to 0.32) |
| Steepest shoot, degrees from upright | 2.5 (1.8 to 3.6) | 3.5 (2.8 to 4.9) | 4.1 (3.3 to 5.2) |

What the lean's numbers do at 70 years with all light from one side (`--light 0:1`), median of the same seeds. Each row
changes one number from the profile's:

| Number | Tip beside the foot, m | Largest bow, m | Steepest shoot, degrees |
|---|---|---|---|
| the profile | 1.17 | 0.19 | 6.4 |
| `leanPart` 0.2 | 0.66 | 0.17 | 4.7 |
| `leanPart` 0.6 | 1.72 | 0.23 | 8.1 |
| `turnPart` 0.03 | 0.99 | 0.23 | 6.1 |
| `turnPart` 0.15 | 1.34 | 0.10 | 6.0 |
| `wanderDeg` 0.2 | 1.12 | 0.13 | 4.7 |
| `wanderDeg` 1 | 1.32 | 0.34 | 9.4 |

```bash
bun run grow -- try pine --age 70 --seeds 100 --light 0:1 --vary stem.leanPart=0.2..0.6 --vary stem.turnPart=0.03..0.15 --vary stem.wanderDeg=0.2..1 --name part-2-lean
```

## Where the numbers come from

- The height curves describe dominant trees in stands, for site index 14 to 28 and up to 120 years at breast height. They
  were read in the R package `forester`, not in Hägglund's report. The height at 140 years is an estimate, and the tools say
  so. Height below 1.3 m follows a curve of our own (E).
- The taper's powers are ours (E), fitted to Laasasenaho's 1982 volume function for Finnish pines. Between 8 and 28 m the
  volume differs by 2.0 % (root mean square), at most 3.5 %. At 3 to 6 m it is 2 to 8 % high.
- `yearMemory` comes from an excerpt of Matisons 2023. `yearSpread` is derived from the same paper's mean sensitivity (E).
- All the lean's numbers are estimates (E).

## Baseline review questions

1. Lean and bow: compare the first two pictures with photographs of pines where the stem shows. The numbers are
   `wanderDeg`, `turnPart`, `leanPart` and `leanMaxDeg`.
2. Taper: compare diameters at several heights in photographs, relative to the one at 1.3 m. The numbers are `taperButt`,
   `taperMid`, `taperTop` and `taperBend`. After a change to them, run
   `bun test packages/trees/simulator/stem.test.ts`. It compares the volumes with Laasasenaho's.
3. The joint between the foot and the stem, third picture.

Keep every number inside its range, or change the range with a source or the mark E.

## Open at the baseline

1. The girth is provisional. It follows height, so it barely grows once the height levels off. Part 3 computes it from the
   shoots above.
2. The height curves are for trees in stands. Whether open-grown pines follow them is not known.
3. The stem has no sudden crooks. A leader that dies and is replaced by a side branch needs a growth rule, which part 4
   adds with damage.
4. The sheet draws the stem smooth, without bark. Bark and joints on simulated trees come in part 6.

## Astra's comparison

### Photographs

The ages below identify the simulated trees. Only the Finnish photograph gives an approximate stand age.
The links open the photographs on Commons. No photo files are in the repo.

| Model | Reference | What the stem shows |
|---|---|---|
| 20 years | [Satakunta after first thinning, about 25 years](https://commons.wikimedia.org/wiki/File:A_young_stand_of_pine_after_the_first_thinning.jpg) | The two slim stems near the centre stay close to vertical. The larger one to their left curves slightly above the first dead branches. Keep both shapes in the young group. |
| 70 years | [Tuntorp in winter](https://commons.wikimedia.org/wiki/File:Tall_pines_in_winter_in_Tuntorp.jpg) | The left foreground stem stays straight. The next one leans right and changes slope along its length. The pair on the right separates gradually. The baseline edge group looked too uniform by comparison. |
| 140 years | [Skogsbo, protected since 1920](https://commons.wikimedia.org/wiki/File:Pine_in_Skogsbo_2020-05-05.jpg) and [a Scottish pine in the open](https://commons.wikimedia.org/wiki/File:A_fine_old_pine_-_geograph.org.uk_-_837362.jpg) | Both have long, nearly upright lower stems. The Scottish tree retains substantial width up to the lowest live branches. Keep a straight seed even among the oldest trees. |
| Foot to stem | [Grimberg](https://commons.wikimedia.org/wiki/File:Trunk_of_Grimberg_natural_monument_Scots_pine_(Pinus_sylvestris).jpg) | A short flare merges into almost parallel sides. The older model stems already meet the foot without a ledge. Reduce the extra widening of the stem inside the flare. |

For a rough taper check I read across the Scottish tree in the 450 by 600 px preview. The tree spans about
435 px vertically. Assuming 20 to 26 m, breast height falls about 22 to 28 px above the ground. I read
roughly 17 to 18 px across there, 15 to 16 px a quarter of the way up and 13 to 14 px halfway up.
That gives about 0.83 to 0.94 and 0.72 to 0.82 of the lower width. The projected widths in Skogsbo
also decline slowly below the crown, but crossing branches obscure the edges near half height.
Camera angle, uncertain scale and a pixel or two at either edge limit the comparison. Neither photograph
resolves the leader well enough to fit the tip.

### Profile changes

| Input | Before | After | Reason |
|---|---:|---:|---|
| `stem.wanderDeg` | 0.5 | 0.8 | Give the leader enough variation to produce the shallow bends seen in Tuntorp. |
| `stem.turnPart` | 0.06 | 0.09 | Correct more of the deviation each year so a bend need not continue up the whole stem. |
| `stem.taperButt` | 0.45 | 0.42 | Reduce the widening below breast height while keeping the approved foot. |
| `stem.taperMid` | 0.40 | 0.41 | Balance the change in lower diameter against the volume fit. |

All four values retain their E marks and ranges. The light response still aims at 4 degrees in full side light.
The photographs give no light history. I left the bend height, tip power, girth and growth code alone.
The 25 existing presets do not use the simulated stem. The profile hash changed from `f983bf035cfe1590`
to `444fb5b12aa1e874` under simulator version 2.

### Before and after

Read each group left to right at 20, 70 and 140 years, seeds 1 to 4 within each age. Open a sheet for full resolution.
Run the three commands above with `part-2-after-` in place of `part-2-` in each output name.
To reproduce the baseline with the new profile, append these overrides to each command and use a separate output name.

```text
--set stem.wanderDeg=0.5 --set stem.turnPart=0.06 --set stem.taperButt=0.45 --set stem.taperMid=0.4
```

| Before | After |
|---|---|
| ![Even light before](part-2/ages.png) | ![Even light after](part-2/after-ages.png) |
| ![Right light before](part-2/edge.png) | ![Right light after](part-2/after-edge.png) |
| ![Lower three metres before](part-2/butts.png) | ![Lower three metres after](part-2/after-butts.png) |

Each close-up pairs the baseline on the left with the new profile on the right. Both use even light.
At 20 years, seed 1 bows near the base and seed 4 stays nearly vertical. The scale runs to 7 m.

![Twenty-year stems in pairs, seeds 1 to 4](part-2/pairs-young.png)

At 140 years, seeds 1 and 2 show the lowest 1.3 m. The small change in lower taper leaves the rounded
transition intact. The gap between neighbouring trees on a sheet depends on the layout.

![Foot and stem in pairs, seeds 1 and 2](part-2/pairs-joint.png)

### Measurements after tuning

T24, natural regeneration, seeds 1 to 100. Medians before and after. The bow is the largest distance
from the line joining the base and tip. Both distances include depth, which the sheets hide.

| Age | Tip offset, m | Bow, m | Steepest shoot, degrees | Tip offset with right light, m |
|---|---:|---:|---:|---:|
| 20 | 0.14 to 0.18 | 0.03 to 0.05 | 2.5 to 3.7 | 0.25 to 0.32 |
| 70 | 0.36 to 0.41 | 0.15 to 0.20 | 3.5 to 5.1 | 1.17 to 1.31 |
| 140 | 0.40 to 0.47 | 0.19 to 0.24 | 4.1 to 5.5 | 1.62 to 1.78 |

Median diameter divided by DBH in even light. Sample the stem alone with `2 * radiusAt(tree, fraction * tree.lengthM) / tree.dbhM`.
The ground column excludes the lobes that the sheet adds.

| Age | Ground | Quarter | Half | Three quarters |
|---|---:|---:|---:|---:|
| 20 | 1.324 to 1.299 | 0.972 to 0.971 | 0.780 to 0.775 | 0.480 to 0.475 |
| 70 | 1.147 to 1.132 | 0.842 to 0.847 | 0.676 to 0.676 | 0.418 to 0.416 |
| 140 | 1.125 to 1.112 | 0.825 to 0.832 | 0.663 to 0.664 | 0.410 to 0.409 |

The older stems remain thinner at half height than the Scottish photo suggests. I kept the volume constraint
given the uncertainty of a single view. On the 18 cases in `stem.test.ts` (8 to 28 m, three girth fractions),
the RMS relative volume error went from 2.07% to 1.89%. The largest absolute error rose from 3.63% to 4.29%,
below the test limit of 7.1%. The 140-year height remains an extrapolation.

### For Claude

The right-hand pine in [Govik](https://commons.wikimedia.org/wiki/File:Pines_in_Govik.jpg) turns sharply
near the crown. Compare [seed 1 at 140 years with right light](part-2/after-edge.png), ninth stem from
the left. It bends back gradually. Increasing wander affects every year and cannot place a single abrupt
change at a damaged leader. Keep this case for the planned leader replacement rule in part 4.
The photo does not establish what caused the bend. No extra rule was needed for the intact stems.

## Claude's review

Commit `806f56e` changes four numbers in the pine's profile and no code. All four stay inside their ranges.

- The three sheets after tuning come out identical to the byte when drawn again, and the overrides above give the
  baseline's first sheet to the byte. A recomputation over seeds 1 to 100 gives the same tip offsets, bows, steepest
  shoots and diameter ratios as the tables.
- The meshes of all 25 presets at seeds 1 and 7 are unchanged.
- The volume errors match Astra's for 8 to 28 m. At 3 to 6 m, outside the fitted heights, the volume is 3.5 to 7.0 % high
  (4.5 to 7.2 % before).
- The report now gives the new taper powers and their volume error.
- I did not open the photographs. The readings from them are Astra's.

Two things to carry on:

1. The stem's surface follows every bend the leader made as a seedling, however thick the stem becomes. Over the lowest
   1.5 m at 140 years the bow is 0.8 cm (median) and 2.2 cm at most, against 0.5 and 1.5 cm before. Part 3 decides whether
   new wood should even out such bends when it computes the girth.
2. The Scottish pine is 0.72 to 0.82 of its lower width at half height, the simulated stem 0.66. The volume function
   constrains the total wood and not where it sits. Measured diameters along Nordic pines would settle it.

## Checks

Claude ran all four commands on `806f56e` with the same result. The review changed only documents.

Astra reran the checks after tuning on macOS. Typecheck and build passed. Bun passed 155 package tests and 71 script tests.
The separate run of `bun test packages/trees/simulator/stem.test.ts` passed all 18 tests.

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

No golf-map build was run, and no Unity project with the NatureManufacture packs has imported a package from this branch.
