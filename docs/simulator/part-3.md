# Part 3: whorls and buds

Branch `simulator/part-3`. Claude's baseline is done. Astra has the turn.

## Claude's baseline

Commit `6a4189e`. The simulator grows every axis above the stem, a shoot a year, and computes the girth of stem and
branches from the shoots they carry. No preset uses it, so the lab app cannot show it. The meshes of all 25 presets at
seeds 1 and 7 are the same as before the part.

| File | What it holds |
|---|---|
| `packages/trees/profiles/pinus-sylvestris.json` | the pine's numbers for the part, `shoots.*`, `buds.*`, `leaves.*` and `girth.*`, with range and source mark |
| `packages/trees/simulator/branches.ts` | the year's side shoots, the buds of each whorl, the needle years |
| `packages/trees/simulator/girth.ts` | the radius at each node from the shoots above it |
| `packages/trees/simulator/grow.ts` | the yearly loop, and `withoutBranches` for part 2's bare stem |
| `scripts/grow/measure.ts`, `scripts/grow/sheet.ts` | the measures of the branches, and the drawing of wood and needles |

How the branches grow:

- **Shoots.** A side bud breaks the year after it formed. Its first shoot is `sidePart` of its parent's shoot that year.
  Each year after that the branch loses `slowing` of its share. A branch whose shoot would be shorter than `leastM`
  stops for good.
- **Whorls.** Every shoot ends in a whorl of side buds. On the leader the count is `countBase + countPerM * shoot length`
  plus a random draw, kept within `perWhorl`. A branch gets `branchPart` of that count. Each whorl is turned `turnDeg`
  from the one below.
- **Angle at birth.** A side shoot leaves its parent at `leaveDeg`. Longer shoots sit steeper, by `leavePerM` degrees a
  metre, at most `leaveMostDeg` either way.
- **Direction.** Each new shoot turns `turnPart` of the way towards `setDeg` from straight up, with a random turn
  (`wanderDeg`) on top. Wood that has grown does not move until part 5.
- **Shoot ends.** The end bud of a branch dies with the chance `endLossPart` a year. The first side bud takes its place.
- **Needles.** A shoot keeps its needles for `yearsKept` years.
- **Girth.** At every fork the radii raised to `fork` add up. A shoot's tip starts at `tipM`, and each metre of shoot adds
  `metreM`. With branches, `stem.girthPart` and the taper from part 2 are unused.

| Shoot length, m | Buds on the leader, mean | Buds on a branch, mean | Angle at birth of a first shoot this long, degrees |
|---|---:|---:|---:|
| 0.1 | 6.2 | 1.6 | 58 |
| 0.2 | 7.4 | 1.9 | 54 |
| 0.3 | 8.6 | 2.1 | 44 |
| 0.4 | 9.6 | 2.4 | 36 |

## Take the pictures

The same seed is the same tree at every age. These use site index 28, where the trees reach 3.4 m in 12 years.

```bash
bun run grow -- sheet pine --site 28 --ages 6,9,12,16 --count 3 --px 800 --name part-3-ages
```

```bash
bun run grow -- sheet pine --site 28 --age 14 --count 3 --from 1.4 --to 2.6 --wide 1.2 --no-needles --px 600 --name part-3-whorls
```

```bash
bun run grow -- sheet pine --site 28 --age 14 --count 3 --from 1.4 --to 2.6 --wide 1.2 --px 600 --name part-3-needles
```

```bash
bun run grow -- sheet pine --site 28 --age 12 --count 4 --above --wide 2.4 --no-needles --px 500 --name part-3-above
```

The pictures land in `out/grow/<name>/sheet.png`. The copies below are JPEG, to keep the repo small.
`--from` and `--to` choose the heights, `--wide` the width shown of each
tree, `--above` looks straight down, `--no-needles` draws wood only and `--bare` grows the stem alone. The other options
are part 2's. Needle length, thickness and spacing are constants in `sheet.ts`, not numbers of the profile.

Ages 6, 9, 12 and 16 years, seeds 1 to 3:

![Young pines at four ages](part-3/ages.jpg)

Whorls between 1.4 and 2.6 m at 14 years, the same trees without and with needles:

![Whorls, wood only](part-3/whorls.jpg)

![Whorls with needles](part-3/needles.jpg)

From above at 12 years, seeds 1 to 4, wood only:

![From above](part-3/above.jpg)

## Baseline measurements

Site index 28, natural regeneration, seeds 1 to 100. Median, with the 10 % and 90 % quantiles:

| Measure | 9 years | 12 years | 16 years |
|---|---|---|---|
| Height, m | 1.7 (1.5 to 2.0) | 3.4 (2.9 to 3.8) | 5.6 (5.1 to 6.4) |
| Diameter at 1.3 m, cm | 1.2 (1.0 to 1.5) | 4.8 (3.9 to 5.8) | 11.8 (10.0 to 13.9) |
| Branches per whorl on the stem | 7.8 (7.0 to 8.8) | 8.9 (8.3 to 9.5) | 9.5 (9.1 to 10.0) |
| Angle at birth, degrees | 52 (47 to 55) | 47 (43 to 50) | 44 (42 to 47) |
| Length of all shoots, m | 44 (31 to 60) | 234 (175 to 311) | 739 (564 to 995) |
| Of it with needles, m | 41 (29 to 58) | 192 (136 to 282) | 461 (282 to 703) |
| Crown width, m | 1.1 (0.9 to 1.3) | 1.8 (1.6 to 2.0) | 2.4 (2.1 to 2.8) |
| Thickest branch, cm | 1.3 (1.2 to 1.5) | 2.3 (2.0 to 2.7) | 3.0 (2.6 to 3.8) |

What the numbers do at 12 years. Each row changes one number from the profile's. Medians of the same seeds:

| Number | Branches per whorl | All shoots, m | Crown width, m | Diameter at 1.3 m, cm | Thickest branch, cm |
|---|---:|---:|---:|---:|---:|
| the profile | 8.9 | 234 | 1.8 | 4.8 | 2.3 |
| `shoots.sidePart` 0.5 | 8.9 | 111 | 1.5 | 4.0 | 1.6 |
| `shoots.sidePart` 0.75 | 8.9 | 486 | 2.1 | 5.4 | 3.5 |
| `shoots.slowing` 0.1 | 8.9 | 524 | 2.6 | 5.1 | 3.9 |
| `shoots.slowing` 0.3 | 8.9 | 150 | 1.5 | 4.6 | 1.7 |
| `buds.countBase` 2 | 6.6 | 96 | 1.7 | 3.4 | 1.4 |
| `buds.countBase` 7 | 10.1 | 371 | 1.8 | 5.6 | 2.9 |
| `buds.countPerM` 5 | 6.9 | 144 | 1.7 | 3.7 | 1.9 |
| `buds.countPerM` 20 | 9.9 | 335 | 1.8 | 5.6 | 2.7 |
| `buds.branchPart` 0.1 | 8.9 | 121 | 1.8 | 3.5 | 1.3 |
| `buds.branchPart` 0.4 | 8.9 | 436 | 1.8 | 6.5 | 3.6 |
| `girth.fork` 1.8 | 8.9 | 234 | 1.8 | 8.8 | 3.5 |
| `girth.fork` 2.3 | 8.9 | 234 | 1.8 | 4.3 | 2.1 |
| `girth.metreM` 0 | 8.9 | 234 | 1.8 | 4.1 | 2.0 |
| `girth.metreM` 0.008 | 8.9 | 234 | 1.8 | 6.6 | 3.1 |

`buds.leaveDeg` at 40 and 55 moves the median angle to 40 and 55 degrees and the crown width to 1.7 and 1.9 m.
`shoots.setDeg` and `shoots.turnPart` change the crown width by less than 0.1 m at 12 years. To repeat a row:

```bash
bun run grow -- try pine --site 28 --age 12 --seeds 100 --vary shoots.slowing=0.1,0.3 --vary buds.branchPart=0.1,0.4 --name part-3-vary
```

## Against measured trees

Kuuluvainen, Kanninen and Salmi 1988 (`Ku88`) measured 8-year Scots pines in Finland. The simulated trees follow a
height curve that reaches 2.73 m at 8 years. Its earlier years are my estimate. Seeds 1 to 100:

| Measure at 8 years | Simulated, median | Measured, mean and standard deviation |
|---|---:|---:|
| Height, m | 2.7 | 2.73 ± 0.33 |
| Length of all shoots, m | 138 | 110.6 ± 36.2 |
| Crown width, m | 1.6 | 1.70 ± 0.17 |
| Branches per whorl | 9.0 | 9.4 ± 1.3 |
| Stem volume, dm³ | 3.0 | about 2.5 (E) |
| Branch volume, dm³ | 4.1 | about 2.2 (E) |

The first four lie within one standard deviation, and `branches.test.ts` checks them. The total length is about 25 % above
the mean. The branch volume is nearly twice the estimate. I converted both volumes from the paper's dry masses, 952 g of
stem and 925 g of branches, at an assumed density of about 0.38 g/cm³, so they are rough. I set `slowing`, `countBase`,
`countPerM`, `branchPart` and the girth numbers to fit these trees, so the table does not test them on new data.

## Where the numbers come from

- `sidePart`, `leaveDeg`, `leaveAtM`, `leavePerM` and `leaveMostDeg` come from Duursma 1998 (`Du98`), a
  student thesis read in the source. It measured 38 pines of 4 to 12 years. The spread of `sidePart` is its too. The
  spread of `leaveDeg`, 8 degrees, is our estimate of the scatter round its regression (R² 0.30).
- `turnDeg` comes from Mäkelä et al. 1997 (`Mä97`). The form of the bud count follows the same paper. Its
  coefficients here are ours (E).
- All other numbers are estimates (E). `yearsKept` gives 3 to 5 years.
- An excerpt of Mäkinen's thinning study (`MäT`) gives 6.1 to 7.2 branches per whorl at breast height in stands of 27 to 32
  years. The simulated count is higher. Those stands are denser and older, and I have not read the paper.

## Review questions

Compare with photographs of young pines, 1.5 to 6 m tall.

1. Whorl density, second and third picture. The numbers are `countBase`, `countPerM` and `branchPart`.
2. The angle of the branches, first and second picture. They leave steeply and turn out slowly. The numbers are `leaveDeg`,
   `leavePerM`, `setDeg` and `turnPart`. Branches also sink with age, which part 5 adds. Judge the top three or four
   whorls.
3. The outline, first and fourth picture. `sidePart` sets how long the young branches are, `slowing` how fast they fall
   behind the leader. A few branches bend below the horizontal at the bottom. `wanderDeg` causes that.
4. The side shoots of a branch. `flankPart` draws them into a flat spray, 0 even round the branch and 1 all in the flat.
5. Thickness of the branches against the stem, second picture. The numbers are `fork`, `tipM` and `metreM`.
6. How far back along a branch the needles reach, third picture, `yearsKept`.

Keep every number inside its range, or change the range with a source or the mark E. After a change run
`bun test packages/trees/simulator`. The test against `Ku88` fails when a median leaves one standard deviation.

## Open at the baseline

1. The part is for young trees. `slowing` is fitted at 8 years, and a branch on the stem stops growing after 4 to
   14 years, 11 in the median. At 70 years on the same site the crown is 2.9 m wide and almost without needles. Part 4
   replaces `slowing` with light and vigour. Nothing is shed until then either.
2. Branches meet the stem as straight round pieces, without a collar. The joints come with the geometry in part 6. The
   drawing in `sheet.ts` is for judging growth.
3. The stem's girth at a whorl includes the branches of that whorl, and the stem tapers straight to the next node. The
   step in thickness at a whorl is therefore spread along the shoot above it.
4. The leader never forks or loses its bud. Part 4 adds damage.
5. No second flush in a summer.
6. Part 2 asked whether new wood should even out the bends from the seedling years. This part does not do it. It moves to
   part 4, with the girth of old stems.
7. Branches do not answer to light from one side. `--light` leans the stem only.

## Checks

On `6a4189e`, macOS: typecheck and build pass, 171 package tests and 73 script tests pass.

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

No golf-map build was run, and no Unity project with the NatureManufacture packs has imported a package from this branch.
