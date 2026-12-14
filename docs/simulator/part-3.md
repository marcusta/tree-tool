# Part 3: whorls and buds

Marcus approved this part on 14 December 2026.

Branch `simulator/part-3`. Claude's baseline, Astra's comparison and Claude's review are done.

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

[Before and after sheets](#before-and-after) use the same seeds and views.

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
`shoots.setDeg` and `shoots.turnPart` change the crown width by less than 0.1 m at 12 years. To repeat a row on
the baseline's numbers, add the `--set` options under [Before and after](#before-and-after):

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
| Branch volume, dm³ | 4.1 | about 2.4 (E) |

The first four lie within one standard deviation, and `branches.test.ts` checks them. The total length is about 25 % above
the mean. The branch volume is about 70 % above the estimate. I converted both volumes from the paper's dry masses, 952 g of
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

## Astra's comparison

### Photographs and decisions

The photographs stay outside the repo. They show branch positions and gaps. They lack a height scale,
and a single view hides branches behind the stem. I used Ku88 for the count and dimensions.

1. **Whorl density.** In the [Finnish species photo](https://image.laji.fi/MM.50545/MX.37819_Pinusylv_B1_JR_25_7_2008B_090.jpg)
   the stem shows through between tiers. On baseline seed 2 at 14 years, overlapping side shoots fill those gaps.
   I kept the leader bud count and reduced `buds.branchPart` from 0.25 to 0.20. The eight-year trees still
   average nine branches per occupied whorl at the median.
2. **Angles.** The top shoots in [Plantarium](https://www.plantarium.ru/page/image/id/856955.html) rise steeply.
   In the Finnish photo the next tiers reach farther out. I kept Du98's angle at birth, raised `shoots.setDeg`
   from 58 to 68 and increased `shoots.turnPart` from 0.13 to 0.23. This turns subsequent shoots outward sooner.
3. **Crown.** The [meadow pine](https://herbana.world/media/zoo/images/sosna_e2539cba2dc05b4be3ff8a173f66b7be.jpg)
   has a distinct leader, gaps at the sides and a broad lower half. Seed 3 at 12 years now shows the tiers more
   clearly. The angle change brings Ku88 width close to the measured mean, so I kept `sidePart` and `slowing`.
4. **Side shoots.** The lower right sprays in the Finnish photo spread sideways with some upright tips.
   I raised `buds.flankPart` from 0.50 to 0.72. The overhead view shows more space between sprays.
   The precise amount of flattening remains an estimate because the photo is a side view.
5. **Thickness.** The lower exposed branches in the Finnish photo look thin against the stem. The baseline
   also had too much branch wood relative to the stem on the Ku88 curve. I reduced `girth.tipM` from 3 to
   2.5 mm and `girth.fork` from 2.2 to 2.1. The lower exponent gives the stem more thickness at a fork
   for the same set of smaller branches. The 12-year median maximum branch-to-local-stem diameter ratio
   drops from 0.33 to 0.30.
6. **Needle reach.** The meadow tree has bare wood near the stem. The [nursery pine](https://kedr812.ru/img/photos/photo611.jpg)
   has denser inner foliage. I kept the 3 to 5 years in [the architecture report](../tree-architecture.md#leaf-angles-sun-and-shade-shoot-types-needle-cohorts).
   Fewer side shoots already expose more wood. A photo cannot separate several years of needles on one branch
   from the tips of other branches behind it.

All six edits are estimates (E) within the existing ranges. No simulator code, preset or drawing constants changed.
Simulator version 3 records profile hash `5293e062f265f60c` after the change, previously `68c8d745c3fcad7d`.

### Before and after

Run the four sheet commands above with `part-3-after-` in place of `part-3-` in each output name.
For the baseline, use commit `6a4189e` or append the following options to the new profile's commands.

```text
--set shoots.setDeg=58 --set shoots.turnPart=0.13 --set buds.branchPart=0.25 --set buds.flankPart=0.5 --set girth.fork=2.2 --set girth.tipM=0.003
```

| View | Before | After |
|---|---|---|
| Ages 6, 9, 12 and 16, seeds 1 to 3 | ![Crowns before](part-3/ages.jpg) | ![Crowns after](part-3/after-ages.jpg) |
| Age 14, wood at 1.4 to 2.6 m | ![Whorls before](part-3/whorls.jpg) | ![Whorls after](part-3/after-whorls.jpg) |
| Same view with needles | ![Needles before](part-3/needles.jpg) | ![Needles after](part-3/after-needles.jpg) |
| Age 12 from above, seeds 1 to 4 | ![Overhead before](part-3/above.jpg) | ![Overhead after](part-3/after-above.jpg) |

**Upper whorls.** Seed 1 before and after, then seed 3 before and after. T28, age 12, 1.5 to 3.6 m,
2.1 m across each cell, wood only. Across seeds 1 to 100, the median angle from vertical of the line
from each branch base to its tip was 41°, 42°, 43° and 46° in the four youngest whorls, starting at the top.
It is now 41°, 44°, 46° and 49°. The youngest whorl has only its first shoot.

![Upper four whorls in pairs](part-3/upper.jpg)

**Needle years.** T28, age 14, seed 2. Same crop as the whorl pictures. Left to right,
`--set leaves.yearsKept=3`, `4` and `5`. The whole tree carries 297, 375 and 438 m of shoots weighted
by needle cover. The oldest cohort counts half. The middle image uses this seed's default.

![Three, four and five years of needles on the same wood](part-3/cohorts.jpg)

### Measurements after tuning

T28, natural regeneration, seeds 1 to 100. Each cell gives the median before and after.
Use `bun run grow -- try pine --site 28 --age 12 --seeds 100 --name part-3-after-12` and change age and name together.

| Measure | 9 years | 12 years | 16 years |
|---|---:|---:|---:|
| Branches per occupied stem whorl, unchanged | 7.8 | 8.9 | 9.5 |
| Angle at birth, degrees, unchanged | 52 | 47 | 44 |
| All shoots, m | 43.8 to 37.3 | 234.1 to 176.2 | 738.8 to 527.1 |
| With needles, weighted m | 41.4 to 33.7 | 192.2 to 142.6 | 460.7 to 320.3 |
| Crown width, m | 1.09 to 1.12 | 1.81 to 1.86 | 2.36 to 2.48 |
| Diameter at 1.3 m, cm | 1.23 to 1.22 | 4.83 to 4.26 | 11.77 to 10.12 |
| Thickest branch, cm | 1.31 to 1.01 | 2.29 to 1.73 | 3.00 to 2.35 |

On the separate Ku88 height curve in `branches.test.ts`, seeds 1 to 100 at age 8 gave the following medians.
The test uses the first 40 seeds. These trees helped set the parameters, so the comparison measures fit.

| Measure | Before | After | Ku88 mean ± SD or volume estimate |
|---|---:|---:|---:|
| Height, m | 2.74 | 2.74 | 2.73 ± 0.33 |
| All shoots, m | 138.16 | 109.13 | 110.6 ± 36.2 |
| Crown width, m | 1.63 | 1.69 | 1.70 ± 0.17 |
| Branches per whorl | 9.0 | 9.0 | 9.4 ± 1.3 |
| Stem volume, dm³ | 3.03 | 2.40 | about 2.5 (E) |
| Branch volume, dm³ | 4.12 | 2.38 | about 2.4 (E) |

The original table gave 2.2 dm³ for branch wood. I corrected the conversion above.
Dividing 925 g by 0.38 g/cm³ gives 2.43 dm³. The density is an estimate, so the difference from 2.38 dm³ carries little weight.

### For Claude

The [Beaulieu Heath pine](https://commons.wikimedia.org/wiki/File:Young_Scots_pine_by_a_track,_Beaulieu_Heath,_New_Forest_-_geograph.org.uk_-_457082.jpg)
has a long clear stem and nearly horizontal lower limbs. Compare [seed 1 at 16 years](part-3/after-ages.jpg),
tenth tree from the left. It still carries bare low branches pointing up. The photo does not establish why the
lower branches disappeared. Revisit shedding in part 4 and sag in part 5. Turning every new shoot farther
out would also flatten the young whorls. The other baseline limitations remain open.

## Claude's review

Commit `3f5cfb6` changes six numbers in the pine's profile and no code. All six stay inside their ranges.

- With the overrides above, the four baseline sheets come out identical to the byte. The four sheets after tuning match
  the committed pictures when drawn again, apart from JPEG compression.
- A recomputation over seeds 1 to 100 gives the same medians as both tables, the same angles in the four youngest whorls
  and the same needle lengths for 3, 4 and 5 years.
- The meshes of all 25 presets at seeds 1 and 7 are unchanged.
- Astra's correction of the branch volume is right. 925 g at 0.38 g/cm³ is 2.43 dm³.
- With `branchPart` at 0.20 a branch shoot of 0.1, 0.2, 0.3 and 0.4 m has 1.2, 1.5, 1.8 and 2.0 buds on average. The bud
  table above holds the baseline's numbers.
- I did not open the photographs. The readings from them are Astra's.

Three things to carry on:

1. `setDeg` is now 68 of at most 70. It also stands in for the sinking of older branches, which the simulator does not
   have yet. When part 5 adds sag, both would lower the same branches. Part 5 has to fit `setDeg` and `turnPart` again.
2. With branches, part 2's taper is unused, and the stem holds less wood than Laasasenaho's volume function (`La82`) gives
   for its diameter and height. The median over 30 seeds on T28 is 12 % low at 16 years, 8 % at 25 and 4 % at 40. Before
   the tuning it was 12, 6 and 3 %. The function's standard error is 7.1 %. Trees of 16 years are lower than the 8 m where
   part 2's test starts. Part 4 removes branches and changes what the stem carries, so it has to fit the girth again.
3. The trees of `Ku88` now lie close to the simulated medians in every row. They set the numbers, so another set of
   measured young pines is needed to test them.

## Checks

Claude ran all four commands on `3f5cfb6` with the same result. The review changed only documents.

Astra reran the checks on macOS after tuning. Typecheck and build passed. Bun passed 171 package tests
and 73 script tests. The separate `bun test packages/trees/simulator` run passed all 64 tests.

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

No golf-map build was run, and no Unity project with the NatureManufacture packs has imported a package from this branch.
