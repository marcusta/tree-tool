# Part 2: the stem

Branch `simulator/part-2`. Claude's baseline is ready for Astra's comparison with photographs. Marcus has not judged it.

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

Seeds 1 to 4 at 20, 70 and 140 years, light from all sides:

![Bare stems at 20, 70 and 140 years](part-2/ages.png)

The same seeds with all light from the right:

![Bare stems with light from the right](part-2/edge.png)

The lowest 3 m of the first picture:

![The lowest 3 m of the stems](part-2/butts.png)

## Measured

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

## For Astra

1. Lean and bow: compare the first two pictures with photographs of pines where the stem shows. The numbers are
   `wanderDeg`, `turnPart`, `leanPart` and `leanMaxDeg`.
2. Taper: compare diameters at several heights in photographs, relative to the one at 1.3 m. The numbers are `taperButt`,
   `taperMid`, `taperTop` and `taperBend`. After a change to them, run
   `bun test packages/trees/simulator/stem.test.ts`. It compares the volumes with Laasasenaho's.
3. The joint between the foot and the stem, third picture.

Keep every number inside its range, or change the range with a source or the mark E.

## Open

1. The girth is provisional. It follows height, so it barely grows once the height levels off. Part 3 computes it from the
   shoots above.
2. The height curves are for trees in stands. Whether open-grown pines follow them is not known.
3. The stem has no sudden crooks. A leader that dies and is replaced by a side branch needs a growth rule, which part 4
   adds with damage.
4. The sheet draws the stem smooth, without bark. Bark and joints on simulated trees come in part 6.

## Checks

Typecheck and build passed on macOS. 155 package tests and 71 script tests passed.

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

No golf-map build was run, and no Unity project with the NatureManufacture packs has imported a package from this branch.
