# Part 4: light and shedding

Marcus has not approved this part yet. Astra's comparison is below. Claude reviews the profile next.

Branch `simulator/part-4`.

## Claude's baseline

The mechanism is in commit `cbd87f5`, the tools in `f39da3a`. Simulator version 5, profile hash `c22a6e16ff374fea`. Every bud reads its light, the
tree divides the year's growth by it, and branches without enough light die, fall and leave stubs. No preset uses this
code, so the lab app cannot show it.

Commit `114c2da` removes the generator's two old sources of dead stubs. `pine/young`, `pine/full`, `pine/veteran-slope`,
`pine/full-high`, `pine/windswept` and `spruce/forest` lose 1 to 8 stubs each at seeds 1 and 7. Their other wood and
their needles are the same, and so are the other 19 presets. golf-map's pines and spruce change with it.

| File | What it holds |
|---|---|
| `packages/trees/profiles/pinus-sylvestris.json` | the pine's numbers for the part, `light.*`, `vigour.*`, `shedding.*`, `leaves.areaPerM`, `shoots.followPart`, `buds.leastShootM`, and the targets |
| `packages/trees/simulator/light.ts` | the shadow grid, and neighbours as an even canopy |
| `packages/trees/simulator/vigour.ts` | the split of the year's growth at every fork |
| `packages/trees/simulator/branches.ts` | which buds grow, and how long their shoots get |
| `packages/trees/simulator/shedding.ts` | death, dead wood, stubs, broken limbs and tops, the crown base |
| `packages/trees/simulator/sound.ts` | faults that no tree may have, such as a gap in the wood |
| `scripts/grow/contexts.ts` | the four contexts: open, stand, edge and released |
| `scripts/grow/check.ts`, `scripts/grow/recipe.ts` | the new commands `check` and `recipe` |

How it works:

- **Light.** Needles fill a grid of `light.cellM` cells. A point looks up through four pyramids, one for each quarter of
  the compass. Light falls as `exp(-extinction * needle area over each square metre)`.
- **Neighbours.** They are an even canopy of the site's height, not grown trees. Their crowns fill the top 45 % of that
  height. They can stand all round or on one side, between two years.
- **Vigour.** Light is summed from the tips to the base. At a fork the continuing axis gets its light times
  `vigour.lambda`, each side branch its light times one minus that. A shoot far out on a limb keeps
  `1 / (1 + distance from stem / reachM)` of its share.
- **Shoot length.** The leader's shoot that year, times the branch's share from part 3, times vigour raised to
  `vigour.power`. The leader follows the site's height curve and never waits for light.
- **Flat top.** When the leader slows with age, the side shoots slow only `shoots.followPart` as much.
- **Too dark.** A shoot does not grow with less light than `light.min`, or with less than `light.minOfBest` of what the
  best-lit tenth of the shoots has.
- **Death.** A branch end dies after `yearsToDeath` years in a row without a shoot. A whole branch dies when nothing on
  it lives.
- **Dead wood.** A dead branch of 2 cm stays about `deadYears` years. Thicker ones stay longer and thinner ones shorter.
  It then falls and leaves a stub of `stubM`, until the stem has grown over it. The stem keeps the girth that the lost
  branch gave it.
- **Damage.** `--limb-break` takes the thickest limbs, `--top-break` the top. One or more branches then take over as the
  leader.

Four of these rules are ours (E) and not in the research report: `vigour.reachM`, `shoots.followPart`,
`light.minOfBest` as a limit on light alone, and the rule that stragglers do not set the crown base. The design document
describes [each of them](../tree-simulator.md#one-year-of-growth). Without `reachM` the open crowns grew 17 m wide.

## Take the pictures

All pictures use site index 24 and natural regeneration, the tool's defaults. The same seed is the same tree at every age.

Twelve pines of 70 years in each context. On the edge the neighbours stand to the north, which is right in the picture.

```bash
bun run grow -- sheet pine --context open --age 70 --count 12 --wide 10 --px 700 --right 90 --name part-4-open
```

```bash
bun run grow -- sheet pine --context stand --age 70 --count 12 --wide 10 --px 700 --right 90 --name part-4-stand
```

```bash
bun run grow -- sheet pine --context edge --age 70 --count 12 --wide 10 --px 700 --right 90 --name part-4-edge
```

```bash
bun run grow -- sheet pine --context released --age 70 --count 12 --wide 10 --px 700 --right 90 --name part-4-released
```

The same three trees at 50, 70 and 120 years, in a stand all their life and released from it after year 50:

```bash
bun run grow -- sheet pine --context stand --ages 50,70,120 --count 3 --wide 12 --px 800 --name part-4-release-stand
```

```bash
bun run grow -- sheet pine --context released --ages 50,70,120 --count 3 --wide 12 --px 800 --name part-4-release-released
```

Dead branches and stubs close up, then a broken top in year 25 and four broken limbs on the right side in year 30:

```bash
bun run grow -- sheet pine --context stand --age 70 --count 4 --from 5 --to 11 --wide 4 --px 900 --name part-4-dead
```

```bash
bun run grow -- sheet pine --context stand --ages 24,26,40,70 --count 2 --wide 9 --px 800 --top-break 25:2:2 --name part-4-top-break
```

```bash
bun run grow -- sheet pine --context open --ages 29,31,50,90 --count 2 --wide 14 --px 800 --right 90 --limb-break 30:4:90 --name part-4-limb-break
```

Open trees at 70 and 120 years, with the profile's numbers and with `vigour.reachM` 5:

```bash
bun run grow -- sheet pine --context open --ages 70,120 --count 3 --wide 14 --px 800 --name part-4-old
```

```bash
bun run grow -- sheet pine --context open --ages 70,120 --count 3 --wide 14 --px 800 --set vigour.reachM=5 --name part-4-old-reach
```

| View | Picture |
|---|---|
| Open, 70 years, seeds 1 to 12 | ![Open](part-4/open.jpg) |
| Stand | ![Stand](part-4/stand.jpg) |
| Edge, shade from the right | ![Edge](part-4/edge.jpg) |
| Released after year 50 | ![Released](part-4/released.jpg) |
| Stand at 50, 70 and 120 years, seeds 1 to 3 | ![Stand by age](part-4/release-stand.jpg) |
| The same trees released after year 50 | ![Released by age](part-4/release-released.jpg) |
| Dead wood at 5 to 11 m, stand, 70 years | ![Dead branches and stubs](part-4/dead.jpg) |
| Top broken in year 25 | ![Broken top](part-4/top-break.jpg) |
| Four limbs broken in year 30 | ![Broken limbs](part-4/limb-break.jpg) |
| Open at 70 and 120 years | ![Open, old](part-4/old.jpg) |
| The same trees, `reachM` 5 | ![Open, old, longer reach](part-4/old-reach.jpg) |

What I see in them:

- A stand pine at 70 years has a bare stem to about 10 m, a few grey dead branches below the crown and short stubs.
- A released pine keeps its bare stem. Its crown base is at about 8 m at both 70 and 120 years.
- An open pine has living branches to the ground and the outline of a spruce. From about 70 years the needles sit at the
  ends of long bare branches, and at 120 years most of them are in the top 2 m.
- On the edge the lower branches are thinner on both sides. The difference between the sides is weak at 70 years.
- The broken limbs leave no visible gap on the right side in later years.

## Baseline measurements

`bun run grow -- check pine`, seeds 2001 to 2020, site index 24. Medians at 40, 70 and 120 years. Only the foot's
range is approved. The others are proposals.

| Measure | Proposed range | Open | Stand | Edge | Released |
|---|---|---|---|---|---|
| Crown radius over the stand formula | open at least 0.9, stand 0.5 to 1.0 | 1.08, 1.18, 1.31 | 0.65, 0.76, 0.91 | 0.88, 0.91, 0.95 | 0.65, 0.94, 1.24 |
| Live crown ratio | open 0.80 to 0.92, stand 0.30 to 0.45 | 0.99, 0.99, 1.00 | 0.54, 0.47, 0.37 | 0.99, 0.99, 0.55 | 0.54, 0.62, 0.70 |
| Thickest limb over the stem below it | 0.10 to 0.15 | 0.20, 0.18, 0.21 | 0.22, 0.21, 0.25 | 0.19, 0.19, 0.24 | 0.22, 0.22, 0.21 |
| Sapwood needed over stem section at crown base | at most 1 | 0.44, 0.21, 0.10 | 0.42, 0.25, 0.19 | 0.33, 0.17, 0.15 | 0.42, 0.29, 0.15 |

The foot is 1.29 wide everywhere, inside its range. The tool does not measure the angle of old limbs until part 5. No
tree had a fault. In 7 of the 240 cases the thickest limb is over a third of the stem, at most 0.45.

What the numbers do. Each row changes one number from the profile's. Medians of seeds 1 to 12. Diameter at 1.3 m in cm,
crown width in m, needle area in m²:

| Number | Open 70 y: diameter, width, needles | Open 120 y | Stand 70 y | Stand 120 y |
|---|---|---|---|---|
| the profile | 30, 7.4, 61 | 38, 9.2, 35 | 22, 3.7, 24 | 29, 5.2, 23 |
| `light.min` 0.1 or 0.2 | 30, 7.4, 61 | 38, 9.2, 35 | 22, 3.7, 24 | 29, 5.2, 23 |
| `light.minOfBest` 0 | 30, 7.4, 61 | 38, 9.2, 38 | 22, 3.7, 24 | 29, 5.2, 24 |
| `light.minOfBest` 0.6 | 29, 7.5, 58 | 37, 9.3, 29 | 21, 3.7, 23 | 28, 5.3, 20 |
| `light.extinction` 0.3 | 35, 7.7, 80 | 42, 9.1, 33 | 25, 3.8, 32 | 32, 5.1, 22 |
| `light.extinction` 0.6 | 28, 7.4, 55 | 36, 9.1, 37 | 21, 3.7, 22 | 28, 5.3, 23 |
| `vigour.power` 0.8 | stops at 97 years | stops | 32, 5.1, 66 | 44, 7.3, 59 |
| `vigour.power` 2 | 18, 5.1, 17 | 23, 6.2, 13 | 15, 2.5, 9 | 20, 3.9, 10 |
| `vigour.reachM` 1.5 | 25, 5.7, 38 | 30, 6.4, 18 | 19, 3.1, 18 | 25, 4.2, 14 |
| `vigour.reachM` 5 | 38, 9.9, 115 | 52, 13.2, 105 | 25, 4.6, 34 | 34, 6.8, 39 |
| `shoots.followPart` 0 | stops at 85 years | stops | stops at 118 years | stops |
| `shoots.followPart` 1 | 25, 6.4, 23 | 26, 2.8, 1 | 18, 2.9, 10 | 20, 1.8, 1 |
| `buds.leastShootM` 0.03 | 39, 7.4, 85 | 54, 10.3, 104 | 25, 3.7, 27 | 35, 5.2, 33 |
| `buds.leastShootM` 0.1 | 21, 7.0, 38 | 25, 7.7, 11 | 17, 3.7, 19 | 20, 5.0, 8 |
| `leaves.areaPerM` 0.1 | 37, 7.8, 45 | 44, 8.8, 16 | 26, 3.8, 18 | 34, 5.0, 11 |
| `leaves.areaPerM` 0.3 | 26, 7.3, 74 | 35, 9.2, 58 | 19, 3.7, 29 | 27, 5.5, 35 |
| `shedding.yearsToDeath` 4 | 29, 7.5, 54 | 37, 9.0, 29 | 21, 3.7, 22 | 28, 5.2, 19 |
| `shedding.yearsToDeath` 10 | 30, 7.4, 65 | 38, 9.2, 39 | 22, 3.7, 25 | 29, 5.3, 25 |

"Stops" means that the simulator gave up at its limit of 400,000 shoots on one tree. A fuller crown always came with a
thicker stem in these trials. `light.min` does nothing to these medians.

`vigour.lambda` by steps of 0.01, stand, 70 years, seeds 1 to 30:

| λ | Diameter, cm | Crown width, m | Needles, m² | Live crown ratio | Dead branches | Stubs |
|---|---:|---:|---:|---:|---:|---:|
| 0.50 | 26.6 | 4.22 | 44.4 | 0.50 | 16 | 80 |
| 0.51 | 25.5 | 4.08 | 37.8 | 0.51 | 19 | 86 |
| 0.52 | 24.3 | 3.96 | 31.2 | 0.50 | 18 | 95 |
| 0.53 | 23.3 | 3.84 | 25.7 | 0.50 | 20 | 104 |
| 0.54 | 22.4 | 3.72 | 21.1 | 0.47 | 22 | 117 |
| 0.55 | 21.5 | 3.64 | 17.8 | 0.47 | 21 | 129 |
| 0.56 | 20.7 | 3.55 | 15.3 | 0.44 | 23 | 138 |

In the open, λ 0.50 reaches the limit of shoots at 117 years. At 0.56 the thickest limb is 0.37 of the stem at 70 years
and 0.52 at 120.

In the same stand trees `shedding.deadYears` 5 gives 12 dead branches and 15 gives 42. `shedding.stubM` 0.02 gives 51
stubs and 0.15 gives 220, since longer stubs take longer to grow over.

```bash
bun run grow -- try pine --context stand --age 70 --seeds 30 --vary vigour.lambda=0.50,0.51,0.52,0.53,0.54,0.55,0.56 --name part-4-lambda
```

```bash
bun run grow -- try pine --context open --age 70 --seeds 12 --vary vigour.reachM=1.5,5 --vary vigour.power=2 --name part-4-vary
```

Time for one tree of 70 years on an Apple M5 Pro, seeds 1 to 20. Median and slowest, in ms:

| Context | Bun 1.4.5 | Node 24.14.0 | Worker in the desktop app's browser (Chrome 156) |
|---|---|---|---|
| Open | 528, 632 | 524, 646 | 555, 680 |
| Stand | 162, 209 | 156, 188 | 156, 187 |
| Edge | 306, 359 | 319, 362 | not timed |
| Released | 181, 215 | 171, 197 | not timed |

All are under the proposed limit of 1 s. At 140 years an open tree takes about 1.4 s.

## Against measured trees

Mäkelä et al. 1997 (`Mä97`) model the part of the first-order branches that live as `exp(-0.015 * age of the whorl)`.
Percent alive in the simulator, then the model, pooled over seeds 2001 to 2020:

| Age of whorl | Open 70 y | Stand 70 y | Released 70 y | Stand 120 y | Model |
|---|---:|---:|---:|---:|---:|
| 0 to 9 | 100 | 100 | 100 | 98 | 92 to 93 |
| 10 to 19 | 88 | 92 | 91 | 64 | 80 to 81 |
| 20 to 29 | 88 | 88 | 89 | 60 | 69 |
| 30 to 39 | 91 | 48 | 90 | 64 | 60 |
| 40 to 49 | 89 | 1 | 43 | 68 | 51 |
| 50 to 59 | 89 | 0 | 0 | 67 | 44 |

The simulated stand crown ends abruptly, where the model thins out evenly. At 120 years the whorls of 10 to 29 years have
lost more branches than the model, in the open too.

The trees of `Ku88` still lie within one standard deviation at 8 years. Seeds 1 to 40 give a height of 2.79 m, a crown
1.72 m wide and 80 m of shoots, against 110.6 ± 36.2 m measured. The total length was 109 m after part 3.

Laasasenaho's volume function (`La82`) gives the stem's wood from its diameter and height, with a standard error of
7.1 %. Here is how far the simulated stem is from it, as the median of seeds 1 to 30 on site index 28, natural
regeneration. The diameter at 1.3 m is in brackets:

| Age | Open | Stand |
|---|---:|---:|
| 16 | -7 % (8.6 cm) | -5 % (7.2 cm) |
| 25 | -12 % (16.9 cm) | +6 % (12.1 cm) |
| 40 | -6 % (26.4 cm) | +18 % (18.0 cm) |
| 70 | +4 % (38.0 cm) | +32 % (26.8 cm) |
| 120 | +23 % (48.9 cm) | +55 % (37.2 cm) |

The stand stems taper too little between breast height and the crown.

## Where the numbers come from

- `yearsToDeath` comes from an excerpt of Mäkinen 1999 (`Mä99`). I have not read the paper.
- All other numbers of this part are estimates (E). I set them by trial against the proposed targets.
- I found no source for `leaves.areaPerM`.
- The contexts are estimates too. Neighbours take 0.85 of the light. On an edge they fill the northern half. A released
  tree loses them after year 50.

## Review questions

Compare with photographs of pines of 50 to 120 years, in the open, in a stand and on an edge.

1. The outline of the open crown, first and last pictures. Old pines in the open are broad and rounded at the top. The
   baseline is a narrow column. The numbers are `reachM`, `power`, `followPart` and `leastShootM`.
2. How far down and how far in the needles reach. The numbers are `leastShootM`, `areaPerM`, `extinction` and
   `yearsKept`.
3. The stand crown's length and how it ends at the bottom, second picture. The numbers are `minOfBest`,
   `yearsToDeath` and `extinction`.
4. How many dead branches sit below the crown, and how long the stubs are, seventh picture. The numbers are `deadYears`,
   `deadSpread` and `stubM`.
5. The thickest limbs against the stem. `lambda`, `reachM` and part 3's `fork`.
6. The kink after a broken top, eighth picture. It is still plain after 45 years on seed 2.

Two trials to start from in the open at 70 years, seeds 1 to 3. `power` 0.9 alone gives a 48 cm stem and even needles
down the crown. Check it at 120 years too, since `power` 0.8 reaches the limit of shoots at 97. `reachM` 5 gives 39 cm and wider
crowns. With `reachM` 5 some limbs at 120 years curl and end in dense tufts, as on seeds 1 and 2 in the last picture.

Keep every number inside its range, or change the range with a source or the mark E. `try` and `recipe` refuse seeds
2001 to 2020, which belong to `check`. After a change run `bun test packages/trees/simulator` and
`bun run grow -- check pine`.

## Open at the baseline

1. The open pine keeps its lowest branches. Its live crown ratio is 0.99 against the proposed 0.80 to 0.92. The low
   branch ends at the crown's edge get about 0.86 of full light. A search over 267 combinations of the numbers found none
   that bares the lower stem at 70 years. Ground vegetation as a low neighbour, or sag in part 5, may change it.
2. The thickest limb is above the proposed range in every context and age.
3. An open tree's needle area falls from 61 m² at 70 years to 35 m² at 120, while the crown widens.
4. `lambda` is the same at every age. A pine loses its leader's control with age, which the simulator does not have.
5. Neighbours are an even canopy. They do not sway, thin out or answer to the tree.
6. `recipe pine/edge-south` gives no hits on trial seeds 1 to 100, against the 30 % it asks for. Of the trees, 51 have
   three quarters of the limb wood to the south, and 67 have a thick enough limb. No limb tip hangs 0.5 m below its
   foot, because limbs do not sag until part 5.
7. Branches do not sag. Part 5 also has to fit part 3's `setDeg` and `turnPart` again.
8. New wood does not even out the bends from the seedling years. The question from parts 2 and 3 is still open.
9. Stand stems hold 18 to 55 % too much wood from 40 years on, by the table above. `trunkRadii` in `girth.ts` draws the
   stem below the crown between two sums of branches, one at 1.3 m and one at the crown base. At 120 years
   the stem is 0.83 as thick at the crown base as at 1.3 m, where the profile's taper alone gives 0.59. I tried carrying
   the taper down from the crown base instead. The wood at 120 years then came within 11 % in a stand, seeds 1 to 8. But the stand pines became
   thicker than the open ones, 51 against 49 cm, and one tree on an edge grew 6 cm in one year. I took the trial out.
   The rule is Claude's to fix, before any preset uses this stem.
10. Which whorls count as mature for the limit of a third is not settled.

## Checks

```bash
bun run typecheck && bun run test && bun run build && bun test scripts --timeout 60000
```

Claude ran them on macOS with this result. Typecheck and build passed. Bun passed 193 package tests and 81 script tests.
`bun scripts/models.ts check ../tree-tool-models/models` passed all 4 model folders, run before commit `114c2da`.

No golf-map build was run, and no Unity project with the NatureManufacture packs has imported a package from this branch.

## Astra's comparison

Simulator 5, pine profile `7bf09509b4962df0`. The open crown widened at both ages. It still has a pointed top at 70
and a skirt of live limbs at 120. No growth rule, range or preset changed.

### Photographs

- In the open, [the hillside pine](https://commons.wikimedia.org/wiki/File:A_fine_old_pine_-_geograph.org.uk_-_837362.jpg)
  has a clear lower stem, a few dead ends and a rounded crown. Large limbs divide under the green outline.
- In a stand, [Silva Fennica, figure 2](https://www.silvafennica.fi/img/article1119/2.jpg)
  shows the lower stems in [three age classes](https://www.silvafennica.fi/article/1119).
  The 61 to 80 year panel has long bare sections. The tops are outside the frame.
  [Tuntorp in winter](https://commons.wikimedia.org/wiki/File:Tall_pines_in_winter_in_Tuntorp.jpg)
  shows scattered long dead branches among shorter stubs.
- At the edge of a group, the [Korseberg pines](https://commons.wikimedia.org/wiki/File:Tallar_p%C3%A5_Korseberg.jpg)
  extend over the lawn. The [Skogsbo pine](https://commons.wikimedia.org/wiki/File:Pine_in_Skogsbo_2020-05-05.jpg)
  has gaps between its arms and a rounded, uneven top. It had protected status from 1920 and the photograph dates
  to 2020. Its age could exceed 120.

Only the stand series identifies an age class wholly within 50 to 120 years. The other photos show form.
The planting dates and past competition are unknown. The photos stay at their sources.

### Profile trials

Each trial used natural regeneration, site index 24 and all four contexts at 70 and 120 years.
The first two trials changed one value each, seeds 1 to 3. Neither hit 400,000 shoots.
Cells give median crown width in metres at 70 / 120.

| Trial | Open | Stand | Edge | Released |
|---|---|---|---|---|
| `vigour.power` 0.9 | 9.58 / 12.21 | 4.74 / 6.95 | 7.31 / 8.59 | 6.06 / 9.53 |
| `vigour.reachM` 5 | 9.82 / 12.84 | 4.64 / 6.69 | 6.16 / 8.21 | 6.26 / 9.76 |

At 120 the first trial gave a 60 cm open stem with the lowest needles at 0.85 m.
The second gave an 11.35 cm limb and the [curled ends on seeds 1 and 2](part-4/old-reach.jpg).
A trial with power 1, five idle years and a light threshold of 0.6 exceeded the Ku88 width at eight years.
At 0.55 even the test's deliberately overproductive tree finished year 12 below the shoot limit.

I kept three changes. The following comparisons use seeds 1 to 12, adding one change per step.
All 48 trees reached 120 at each step.

1. Lower `vigour.power` from 1.3 to 1.1. Side shoots keep more length at low vigour.
   Open width at 120 rose from 9.19 to 10.70 m.
2. Lower `shedding.yearsToDeath` from 7 to 5. A tip stops after five consecutive idle years.
   The lowest needle-bearing branch shoot end rose from 0.74 to 1.04 m at 120 in the open.
3. Raise `light.minOfBest` from 0.45 to 0.50. Buds need half the mean light of the brightest tenth.
   The stand crown ratio at 70 fell from 0.48 to 0.45. Open width at 120 held at 10.75 m.

### Before and after

Medians of seeds 1 to 12, baseline / new. DBH is in cm, width and lowest green shoot end in m,
one-sided needle area in m². The last column divides the thickest living limb diameter by the stem diameter at its base.
The crown ratio uses the attachment point on the stem. An isolated green end can sit below the main crown.

| Context | Years | DBH | Width | Lowest green end | Needle area | Crown ratio | Limb / stem |
|---|---|---|---|---|---|---|---|
| Open | 70 | 29.7 / 35.3 | 7.43 / 8.52 | 0.45 / 0.59 | 61.3 / 89.5 | 0.99 / 0.99 | 0.19 / 0.19 |
| Open | 120 | 37.9 / 45.0 | 9.19 / 10.75 | 0.83 / 1.03 | 35.2 / 46.4 | 1.00 / 1.00 | 0.17 / 0.19 |
| Stand | 70 | 21.8 / 24.7 | 3.70 / 4.15 | 11.37 / 11.51 | 24.0 / 32.4 | 0.46 / 0.45 | 0.22 / 0.23 |
| Stand | 120 | 28.8 / 32.7 | 5.25 / 5.76 | 16.36 / 16.20 | 23.2 / 28.1 | 0.36 / 0.38 | 0.25 / 0.27 |
| Edge | 70 | 24.3 / 28.4 | 4.65 / 5.76 | 0.66 / 0.77 | 32.6 / 46.0 | 0.99 / 0.99 | 0.17 / 0.19 |
| Edge | 120 | 31.6 / 36.9 | 5.91 / 6.83 | 9.76 / 3.83 | 27.0 / 33.6 | 0.55 / 0.55 | 0.26 / 0.27 |
| Released | 70 | 23.4 / 26.6 | 4.73 / 5.28 | 8.28 / 9.14 | 41.1 / 55.9 | 0.62 / 0.58 | 0.23 / 0.23 |
| Released | 120 | 32.5 / 37.6 | 7.53 / 8.76 | 8.69 / 9.62 | 33.2 / 43.8 | 0.69 / 0.66 | 0.21 / 0.22 |

The sheets use the commands above with `part-4-after-` in place of `part-4-` in each output name.
The open age pair uses the default profile in each column. The camera, events and seeds match.

| View | Before | After |
|---|---|---|
| Open at 70 and 120 | ![Open at 70 and 120 before](part-4/old.jpg) | ![Open at 70 and 120 after](part-4/after-old.jpg) |
| Open at 70 | ![Open at 70 before](part-4/open.jpg) | ![Open at 70 after](part-4/after-open.jpg) |
| Stand at 70 | ![Stand at 70 before](part-4/stand.jpg) | ![Stand at 70 after](part-4/after-stand.jpg) |
| Edge at 70, north right | ![Edge at 70, north right before](part-4/edge.jpg) | ![Edge at 70, north right after](part-4/after-edge.jpg) |
| Released at 70 | ![Released at 70 before](part-4/released.jpg) | ![Released at 70 after](part-4/after-released.jpg) |
| Stand at 50, 70, 120 | ![Stand at 50, 70, 120 before](part-4/release-stand.jpg) | ![Stand at 50, 70, 120 after](part-4/after-release-stand.jpg) |
| Released after 50 | ![Released after 50 before](part-4/release-released.jpg) | ![Released after 50 after](part-4/after-release-released.jpg) |
| Stand, 5 to 11 m | ![Stand, 5 to 11 m before](part-4/dead.jpg) | ![Stand, 5 to 11 m after](part-4/after-dead.jpg) |
| Broken top | ![Broken top before](part-4/top-break.jpg) | ![Broken top after](part-4/after-top-break.jpg) |
| Broken limbs | ![Broken limbs before](part-4/limb-break.jpg) | ![Broken limbs after](part-4/after-limb-break.jpg) |
| Edge, seeds 6, 10, 11 | ![Old edge before](part-4/before-edge-old.jpg) | ![Old edge after](part-4/after-edge-old.jpg) |

The extra edge pair uses `sheet pine --context edge --ages 70,120 --seeds 6,10,11 --right 90 --wide 14 --px 800`.
For the left column add `--set vigour.power=1.3 --set light.minOfBest=0.45 --set shedding.yearsToDeath=7`.

### Answers and open questions for Claude

1. **Open outline.** The top is still too narrow. In the top 3 m at 120, green branch ends span 5.76 m
   against 5.07 m before, averaging the two horizontal spans per tree. The full crown widened more.
   [Seed 1 at 120, fourth tree](part-4/after-old.jpg) has a central spike and long, nearly bare lower arms.
   Test whether upper laterals can share the lead as the tree ages. Lowering power at every age also widens seedlings.
2. **Needles.** The outer shoots carry more of the green. Within 1 m of the vertical line through the foot,
   the median share of green branch length fell from 36% to 23% at 70 and 28% to 18% at 120 in the open.
   I weighted shoot length by needle retention and used the shoot end for position. Bare inner arms fit the photos.
   The lowest live ends are too low. Even five idle years cannot kill an end that keeps extending in the light.
   [Edge seed 6, fourth tree](part-4/after-edge-old.jpg) now keeps green at 1.22 m instead of 12.89 m at 120.
   The median south share of living limb wood is 83% at 70 and 81% at 120. The edge still looks nearly symmetric
   at 70. Check whether isolated low arms can persist after sag in part 5.
3. **Stand crown.** The length at 120 fits the proposed range. At 70 it sits near the upper limit.
   The transition looks abrupt on [stand seed 2](part-4/after-release-stand.jpg).
   Isolated bare limbs soften it in Tuntorp. [Release after 50](part-4/after-release-released.jpg)
   widens the crown above a clear stem. Leave the excess stand wood in baseline item 9 to the girth rule.
4. **Dead branches.** Below the stand crown, median attached dead first-order counts were 7.5 and 1 at 70 and 120.
   They are now 7.5 and 2. Stubs below the crown fell from 109 to 76 and from 113 to 93.5.
   Across those stubs the median reach beyond the current stem radius changed from 1.8 to 2.0 cm and 2.0 to 2.6 cm.
   [Seeds 1 to 4](part-4/after-dead.jpg) have few conspicuous ends between 5 and 11 m.
   The lengths look plausible. The photos give no scale for changing the 7 cm starting value or the time to fall.
5. **Limb thickness.** The largest limbs still look heavy in the stand, especially near the top.
   The open trees in the photos have substantial arms, but perspective hides the diameter at the joint.
   Keep the proposed ratio open until Claude separates young forks from mature limbs.
6. **Broken leader.** [Seed 2, last tree](part-4/after-top-break.jpg) still has a sharp step 45 years after the break.
   The [right pine in Govik](https://commons.wikimedia.org/wiki/File:Pines_in_Govik.jpg) shows that a bend can remain.
   Its cause and date are unknown. Check whether new wood should soften the two corners while preserving the offset.

### Verification

`bun run typecheck` and `bun run build` passed. `bun run test` passed 193 tests,
`bun test scripts --timeout 60000` passed 81 and `bun test packages/trees/simulator` passed 86.

Only the final `bun run grow -- check pine` used seeds 2001 to 2020. All 240 observations passed the structural
checks and the approved foot range. No tree reached the shoot limit. At 70 and 120 the open crown ratios were
0.99 and 1.00, the stand ratios 0.47 and 0.39. The thickest limb exceeded one third of the stem in 12 cases
against 7 before. The maximum rose from 0.45 to 0.48. The simulator still lacks sag for `pine/edge-south`.
