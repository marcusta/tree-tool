# Part 5: sag

Marcus approved this part on 15 December 2026, with Astra's numbers (profile hash `218ff03479af881b`). Open item 1, the
width of young pines, goes back to part 3: it comes from the shoots, not from sag. Items 6 (the edge) and 9 (the stem)
stay open. Part 6 begins next.

Branch `simulator/part-5`, from part 4 as Marcus approved it. Simulator version 7, profile hash `d755be0b020fb843`.

No preset uses the simulator's stem or branches yet, only its root foot. Part 5 therefore changes no preset and none of
golf-map's trees, and the lab app cannot show it. Laid-out trees on `layout/proof` grow their small branches with the
simulator, so they will sag once that branch takes part 5.

## What changed in the growth rules

`simulator/sag.ts` is new. It runs at the end of each year, after girth and shedding, as the `sag` mechanism of the
category `rauh-1`. The report's section "Set-point angles plus sag make the droop-then-upturn branch" is the basis.

1. **Load.** Each shoot carries its own wood, the wood of all shoots beyond it and their needles. Wood weighs
   `sag.woodKgM3` per cubic metre on the shoot's radius. Needles weigh `sag.needleKgM2` per square metre of the needle
   area that part 3 gives each shoot. Dead wood weighs as wood and has no needles.
2. **Bending.** Each living side shoot bends by the moment it gained this year:
   θ = creep · ΔM · ℓ / (E · π r⁴ / 4). The radius is this year's radius, never under `sag.leastRadiusM`. The shoot turns
   about the level axis of its moment. Everything beyond it turns with it.
3. **Held moment.** After the year the wood holds the moment of the shape it has bent to. The same load a second year
   bends nothing. A load that falls lets the shoot spring back by as much. A limb that has bent until it hangs holds the
   smaller moment of its hanging shape, so it does not spring back the next year.
4. **Limit.** No shoot turns past straight down or straight up.
5. **Righting.** On an axis that still grows, shoots younger than `sag.rightYears` turn `sag.rightPart` of the way back to
   the axis' set angle, `shoots.setDeg`. Older wood keeps the shape it has.
6. **Dead wood** keeps its own shape and moves with the shoot it hangs on.
7. **The stem does not bend.**
8. **Ground.** The ground is level at the stem's foot. No shoot's end goes below its own radius: a shoot that would pass
   below it turns up in the plane it hangs in until its end rests there, whether its own bend, the wood it grows on or
   growth took it down. A shoot that hangs straight down turns up the way it pointed before the year's moves. The ground
   carries what lies on it: a node that rests on the ground holds no moment, and the wood nearer the stem carries nothing
   beyond it. Dead wood lies on the ground like living wood.

Next year's light grid, vigour and shedding read the bent positions.

`withoutSag(growth)` grows the same species with wood that does not bend. The part-3 rule tests in
`branches.test.ts` use it, since they test the angles at birth. `withoutBranches` now also removes sag, and a profile
with sag on and no branches is refused.

The fields `bentDeg` and `sagDeg` are gone: the nodes' positions hold the bend.

`check` reports a new fault, "branches reach below the ground", for any branch node after the foot that lies lower than
its radius. A branch's foot is left out: it sits in the wood it grows on, and a limb 7 cm up the stem can be thicker than
that.

`check` has a new measure, `oldLimbDeg`. It is the median angle from straight up of living first-order limbs 20 years
old or older, read from the limb's foot to the point 1 m out. Its range is 70 to 90 degrees in the open, the stand and
on the edge, from Mäkelä 1997, where the angle of a limb passes 75 degrees at about 20 years.

### The numbers

| Input | Value | Range | Source |
|---|---|---|---|
| `sag.stiffnessGPa` | 8 | 6 to 10 | E, green wood, report "Branch mechanics" |
| `sag.woodKgM3` | 900 | 800 to 1000 | E, same |
| `sag.needleKgM2` | 0.36 | 0.25 to 0.5 | E |
| `sag.creep` | 2 | 1 to 3 | E |
| `sag.rightPart` | 0.3 | 0 to 0.5 | E |
| `sag.rightYears` | 2 | 1 to 3 | E |
| `sag.leastRadiusM` | 0.003 | 0.002 to 0.005 | E, the report's `rMin` |

All seven are Astra's to move within their ranges.

### Trials that did not work

The first build had no ground. Seven of ten open pines at 70 years had branch points 0.22 to 2.68 m below it.

The first build held the moment of the start of the year. A limb that bent until it hung carried a smaller moment the
next year and sprang back by the difference. A soft beam turned straight up in year 2, and some of its shoots passed
straight down. The held moment now comes from a second pass over the bent tree, at about 15 % of the time.

## Measurements

Medians of seeds 1 to 10, without sag / with sag. Width is the mean of the crown's two extents in metres. Limb angle is
from straight up, foot to 1 m out, for all living first-order limbs and for those 20 years old or older. Chord is the
old limbs' angle from foot to tip. Drop is the tree's largest fall of a first-order branch, living or dead, from its
foot to its lowest point.

| Context | Years | Width, m | All limbs, ° | Old limbs, ° | Chord, ° | Drop, m | Living branches |
|---|---|---|---|---|---|---|---|
| Open | 20 | 5.0 / 5.6 | 53 / 70 | | | 0 / 0.39 | 2,099 / 2,542 |
| Open | 70 | 12.0 / 12.9 | 55 / 68 | 54 / 87 | 60 / 88 | 0 / 3.03 | 6,089 / 11,343 |
| Open | 140 | 13.3 / 16.6 | 57 / 65 | 55 / 74 | 58 / 74 | 0 / 2.12 | 5,755 / 8,350 |
| Stand | 20 | 2.2 / 2.1 | 50 / 68 | | | 0 / 0 | 632 / 659 |
| Stand | 70 | 6.7 / 8.2 | 56 / 67 | 54 / 79 | 59 / 77 | 0 / 0.25 | 2,354 / 3,361 |
| Stand | 140 | 9.4 / 10.3 | 58 / 64 | 56 / 70 | 58 / 69 | 0 / 0 | 4,423 / 5,417 |

Old limbs now lie at 70 to 88 degrees, inside Mäkelä's range. Without sag they stay at their angle at birth. The drop
is measured to the lowest point, which now rests on the ground in the open.

The ground changed only the open trees: at 140 years the crown grew from 15.2 to 16.6 m wide, and the living branches
fell from 10,258 to 8,350. The stand is the same, since none of its limbs reach the ground.

`bun run grow -- check pine`, seeds 2001 to 2020. Medians at 40 / 70 / 120 years, part 4 / part 5:

| Measure | Open | Stand | Edge | Released |
|---|---|---|---|---|
| `liveCrownRatio` | 0.91 / 0.86 / 0.84 → 0.80 / 0.77 / 0.80 | 0.37 / 0.24 / 0.15 → 0.33 / 0.25 / 0.14 | 0.80 / 0.50 / 0.27 → 0.80 / 0.65 / 0.30 | 0.37 / 0.56 / 0.57 → 0.33 / 0.48 / 0.56 |
| `crownToStand` | 1.27 / 1.03 / 0.99 → 1.19 / 1.05 / 1.05 | 0.97 / 0.92 / 0.85 → 0.95 / 1.00 / 0.92 | 1.19 / 0.93 / 0.88 → 1.29 / 1.02 / 0.96 | 0.97 / 1.10 / 1.08 → 0.95 / 1.24 / 1.09 |
| `limbPart` | 0.40 / 0.32 / 0.36 → 0.45 / 0.34 / 0.37 | 0.54 / 0.71 / 0.94 → 0.49 / 0.79 / 1.00 | 0.47 / 0.42 / 0.79 → 0.43 / 0.50 / 0.50 | 0.54 / 0.57 / 0.48 → 0.49 / 0.67 / 0.47 |
| `sapwoodPart` | 0.45 / 0.19 / 0.10 → 0.60 / 0.22 / 0.11 | 1.25 / 1.23 / 1.41 → 1.39 / 1.40 / 1.75 | 0.56 / 0.36 / 0.47 → 0.58 / 0.34 / 0.42 | 1.25 / 0.61 / 0.23 → 1.39 / 0.81 / 0.25 |
| `oldLimbDeg` | 90.3 / 85.9 / 76.5 | 73.4 / 78.9 / 73.0 | 84.3 / 82.6 / 74.9 | 73.4 / 83.1 / 75.8 |

Outside their ranges: open `oldLimbDeg` at 40 (90.3, above 90), stand `crownToStand` at 70 (1.00, above), stand
`liveCrownRatio` at 120 (0.14, below, as in part 4), `limbPart` everywhere (as in part 4) and stand `sapwoodPart` (as in
part 4, now higher). `footWidth`, the only approved range, holds at 1.29. No faults. Nothing blocks a commit.

Branches of whorls 10 to 19 years old that are alive, against the curve of Mäkelä et al. 1997 (0.80 to 0.81):

| Context | 40 | 70 | 120 |
|---|---|---|---|
| Open | 0.26 → 0.36 | 0.21 → 0.30 | 0.09 → 0.16 |
| Stand | 0.17 → 0.21 | 0.21 → 0.30 | 0.10 → 0.18 |

`bun run grow -- recipe pine/edge-south`, trial seeds 1 to 100: 41 trees have 0.75 of their limb wood to the south, 58
have the thickest limb pointing south, 100 have a thick enough limb, and 3 have the thickest limb's tip at least 0.5 m
below its foot. One
tree, seed 84, keeps all four promises, where the recipe asks for 30. Part 4 had no tree with a tip below its foot.

Young pines at 8 years, Ku88: height, shoot length and whorls hold. The median width is 2.33 m against 1.7 ± 0.17 m
(1.86 m without sag). The test is marked `test.failing`, see open item 1.

### Time

One open tree to 70 years, alone on an Apple M5 Pro with Bun 1.4.5, seeds 1 to 20, after one warm-up tree:

| Build | Median | Slowest | Living branches, median and most |
|---|---|---|---|
| Part 4 | 565 ms | 1,019 ms | |
| Part 5 | 1,354 ms | 2,151 ms | 10,759 and 20,420 |

The proposed limit is 1 s. Living branches at 70 years rose from 6,089 to 11,067 (seeds 1 to 10, above). The second
pass over the bent tree costs about 15 % of the time.

The ground costs no time that can be measured. Its build and the build without it, run in turn on a busier machine,
gave medians of 1,471 and 1,473 ms against 1,421 and 1,489 ms.

`check` before the ground, 14 trees at a time, to 120 years: open 8,253 ms (slowest 15,164), stand 2,045, edge 3,374, released 3,963.

## Pictures

Same seeds and cameras before and after. "Before" is part 4 as approved, `ae66bf4`. North is on the right.

| View | Part 4 | Part 5 |
|---|---|---|
| Open, 70 years, seeds 1 to 4 | ![Open before](part-5/before-open.jpg) | ![Open after](part-5/open.jpg) |
| Open, 20, 70 and 140 years | ![Ages before](part-5/before-ages.jpg) | ![Ages after](part-5/ages.jpg) |
| Stand, 70 years | ![Stand before](part-5/before-stand.jpg) | ![Stand after](part-5/stand.jpg) |
| Edge, 70 years | ![Edge before](part-5/before-edge.jpg) | ![Edge after](part-5/edge.jpg) |

### Take the pictures

```bash
bun run grow -- sheet pine --context open --age 70 --count 4 --wide 18 --px 700 --right 90 --name p5-open
```

```bash
bun run grow -- sheet pine --context open --ages 20,70,140 --count 3 --wide 26 --px 800 --right 90 --name p5-ages
```

```bash
bun run grow -- sheet pine --context stand --age 70 --count 4 --wide 10 --px 700 --right 90 --name p5-stand
```

```bash
bun run grow -- sheet pine --context edge --age 70 --count 4 --wide 16 --px 700 --right 90 --name p5-edge
```

The pictures for part 4 came from the same commands in a worktree at `ae66bf4`.

### What Claude sees

- **Open.** Flat layers of limbs in place of part 4's steep rising limbs. Some low limbs dip and then turn up at the tip.
  The crowns are wider and fuller.
- **Low limbs lie on the ground.** On open seed 1 at 70 years, living limbs from the lowest 2 m run along the ground and
  their tips turn up as small green tufts. Seed 4's low limbs end on the ground beside the stem. On seed 2 a dead limb
  hangs straight down beside the stem to the ground. Many dead limbs hang in the middle of the open crown.
- **Edge seed 4** has one living limb at about 0.5 m lying on the ground on its open side.
- **Stand.** Part 4's limbs rose at 30 to 45 degrees, living and dead. Now the living limbs form level plates of
  needles in the top 4 to 6 m, and the dead limbs below them lie level or droop at the tip.
- **Edge.** Still close to even on its two sides.

## Open

1. **Young pines are too wide.** At 8 years the median width is 2.33 m against Ku88's 1.7 ± 0.17 m. The whorl angles of
   2 to 6 years lie at 50, 63, 67, 69 and 69 degrees, steeper than Ku88's 57 to 94. The limbs therefore bend no further
   than Ku88's, and their length is what is off. The test is `test.failing` until the width holds.

   Claude's review: Ku88's pines grew 1.5 × 0.75 m apart, and the test grows them open. With the neighbours of `check`'s
   stand (shade 0.65), seeds 1 to 40 have a median width of 1.84 m, inside 1.53 to 1.87, but 70.6 m of shoots against
   Ku88's 110.6 ± 36.2. Ku88's trees carry more shoot in a narrower crown. This goes back to part 3, whorls and buds:
   the test grows the trees as a planting, and the side shoots are made to fit there.
2. **Part 3's fit of `shoots.setDeg` and `shoots.turnPart`** was made without sag. It should be fitted again with it.
3. **Open crowns are wider and hold more living shoots.** 12.8 m at 70 years and 15.2 m at 140. Part 4's item 2 asked
   for wider open crowns, so this goes in the right direction. Branches of 10 to 19-year whorls live at 0.30 to 0.35
   against the curve's 0.80.
4. **Time.** 1.35 s for the median open tree, against 1 s.
5. **Limbs on the ground.** The ground now holds them and `check` finds none below it. A limb that lies on the ground
   keeps growing and lighting along it. Whether low limbs of open pines lie on the ground and turn up at the tip, and
   whether they stay alive there, is for the photographs.
6. **The edge is still close to even.** The edge-south recipe keeps its promises on 1 tree in 100.
7. **Open `oldLimbDeg` at 40 years is 90.1,** just above the range.
8. **Stand `crownToStand` at 70 is 1.00,** above its range, and stand `sapwoodPart` rose from 1.23 to 1.40 at 70 years.
9. **The stem does not bend.** A leaning or one-sided pine cannot bend its stem under its crown yet.
10. Part 4's items 3 to 10 still stand.

### Questions for Astra

1. Do the open pines of 70 and 140 years hang their limbs as the photographs show, at the foot and at the tip?
2. Do low limbs of open pines lie on the ground in photographs, as on open seed 1, and are they living or dead?
3. Which of the seven `sag.*` numbers would bring the young pines' width to Ku88's without flattening the old limbs?
4. Does the edge pine need sag on its open side, or a growth rule that gives that side more?

Profile values may move within their ranges. Items 6 and 9 most likely need a growth rule, so describe them with a
seed and a picture.

## Checks

`bun run typecheck`, `bun run test` (217 tests) and `bun run build` passed, as did `bun test scripts --timeout 60000` and
`bun test packages/trees/simulator`. `scripts/grow.test.ts` draws dead wood between 5 and 11 m in place of 2 and 6 m:
with sag the stand pine of 40 years, seed 1, has shed all its dead wood below 6 m.

Not done: timing in a browser worker or in Node, and a check of memory at 140 years.

## Astra's review of sag

I compared `cd3341a` with profile `218ff03479af881b`, simulator version 7. The old-limb medians now fit
Mäkelä's 70° to 90° interval. The eight-year crown still exceeds Ku88's upper limit by 46 cm.

### Profile and measurements

I changed `sag.creep` from 2 to 1.9 and `sag.rightYears` from 2 to 1. At a given load increment and radius
the shoot bends 5% less. Only the current year's wood turns 30% back toward its set angle. This keeps
some droop at the tips while limiting the accumulated bend on older limbs. I kept the other five values,
all ranges and the growth rules. A trial with a 5 mm radius floor, 20% return for one year and creep 2.3
narrowed the young crown to 2.22 m but gave 66.84° in the stand at 40 (16 measurable trees among seeds
41 to 120). With the selected profile, stand seeds 121 to 220 gave 70.88° (23 measurable) and open seeds
121 to 138 gave 89.56° at 40. Stand seeds 1 to 5 at 140 gave 70.7° to 71.6°.

`grow -- check pine` medians of `oldLimbDeg` in degrees, before → after. Seeds 2001 to 2020 were for validation only.

| Context | 40 years | 70 years | 120 years |
| --- | --- | --- | --- |
| Open | 90.3 → 88.8 | 85.9 → 85.3 | 76.5 → 80.0 |
| Stand | 73.4 → 72.4 | 78.9 → 80.0 | 73.0 → 74.8 |
| Edge | 84.3 → 84.5 | 82.6 → 82.7 | 74.9 → 76.0 |

Individual trees still fall outside the interval. Stand `crownToStand` at 70 now passes.
`limbPart` remains high. Stand `liveCrownRatio` is only 0.15 at 120 and `sapwoodPart` rose from
1.75 to 1.90 there. I left the excess wood for the growth review.

### Matched views and photographs

I used the commands under "Take the pictures" and repeated the open age command for stand and edge.
Each age sheet reads left to right in groups of three, seeds 1, 2 and 3 at 20, 70 and 140 years.
The last group extrapolates height beyond 120. The 70-year details show seeds 1 to 4.
The first column of pictures includes sag as Claude delivered it. Open an image for the full sheet.

| View | Before, cd3341a | After |
| --- | --- | --- |
| Open, three ages | ![Open baseline](part-5/ages.jpg) | ![Open trial](part-5/review-open-ages.jpg) |
| Stand, three ages | ![Stand baseline](part-5/original-stand-ages.jpg) | ![Stand trial](part-5/review-stand-ages.jpg) |
| Edge, three ages | ![Edge baseline](part-5/original-edge-ages.jpg) | ![Edge trial](part-5/review-edge-ages.jpg) |
| Open, 70 | ![Open baseline detail](part-5/open.jpg) | ![Open trial detail](part-5/review-open.jpg) |
| Stand, 70 | ![Stand baseline detail](part-5/stand.jpg) | ![Stand trial detail](part-5/review-stand.jpg) |
| Edge, 70 | ![Edge baseline detail](part-5/edge.jpg) | ![Edge trial detail](part-5/review-edge.jpg) |

The photographs give visual comparisons. I could not verify the trees' ages or growth histories.

- Open. The 20-year leaders and rising tips resemble the [Estonian pine](https://commons.wikimedia.org/wiki/File:Harilik_m%C3%A4nd_(pinus_sylvestris).JPG).
  The photograph has a fuller lower crown. At 70 and 140 the model separates the foliage into increasingly
  isolated tiers. The [Ardre pine](https://commons.wikimedia.org/wiki/File:Kiefer-Ardre-Gotland-2010_01.jpg)
  has gaps between fans but more connected foliage across the upper crown.
- Stand. At 20, seed 2 already has a short green crown above fine dead branches. At 70 the long clean bole
  and remaining dead stubs resemble [Lysing](https://commons.wikimedia.org/wiki/File:Lysings_h%C3%A4radsallm%C3%A4nning,_tallskog.jpg),
  where the frame cuts off the tops. At 140, seed 2 carries a shallow cap. The
  [Swedish seed trees](https://commons.wikimedia.org/wiki/File:Fr%C3%B6tr%C3%A4dsst%C3%A4llning_i_tallskog.JPG)
  have deeper, uneven crowns. They have been released, so this comparison cannot set a closed-stand target.
- Edge. Seed 2 already extends left at 20. At 70 a single low limb accounts for much of the visible bias.
  At 140 the upper tiers spread both ways. Several large arms extend together into the opening on the
  [Bålsta shore pine](https://commons.wikimedia.org/wiki/File:Beach_pine.jpg). The shore provides a comparison
  for one-sided light, with unknown wind exposure.

### Answers and remaining growth questions

1. **Open limb shape.** Partly. On [seed 1 at 70](part-5/review-open.jpg) the arm near 4 m leaves the
   stem nearly level and drops toward live tufts. The [Glen Quoich pine](https://commons.wikimedia.org/wiki/File:Pinus_sylvestris_GlenQuoich.jpg)
   shows a low sweep with an upturn near the end. The simulated tips often continue down.
   On [seed 1 at 140](part-5/review-open-ages.jpg), the lower tiers have lost much of their green and the
   upper arms rise. The large gap between them persists. Increasing sag would lower those arms further.
2. **Ground contact.** The Glen Quoich limb is green and appears clear of the slope. I found no clear
   evidence in these views for routine contact or death on contact. On open seed 1 at 70, five living axes
   touched before and three after, all side branches of limbs. Axis `6.2` starts at 0.531 m, reaches
   0.036 m at its lowest centre and ends at 0.571 m. No axis touches at 140. Open seed 2 at 70 has three
   dead axes touching and no live ones. I counted an axis once if any non-foot node had height at most
   its radius plus 0.000001 m. For the close view use `--count 1 --wide 14 --from 0 --to 5 --px 460 --right 90`.

| Open seed 1 at 70 | Before | After |
| --- | --- | --- |
| Lowest 5 m | ![Five live axes touching](part-5/original-ground.jpg) | ![Three live axes touching](part-5/review-ground.jpg) |

3. **Ku88 width.** I found no joint fit among 444 trial rows. I used the site in `branches.test.ts`,
   seeds 1 to 40 at age 8 and the upper median of the mean of each tree's x and y spans over branch nodes.
   Width changed from 2.32949 to 2.32914 m. Ku88's interval is 1.53 to 1.87 m. Without sag the width is
   1.85883 m. The existing `test.failing` retains its assertion and tolerance.

| Ku88 site | Before | After |
| --- | --- | --- |
| Seeds 1 to 3 | ![Young baseline](part-5/ku-before.jpg) | ![Young trial](part-5/ku-after.jpg) |

The first grid crossed radius floors of 2, 3, 4 and 5 mm with no return for one year or 30% or 50% for
one to three years. I used three tuples of creep, stiffness in GPa, wood kg/m³ and needles kg/m²:
`(2,8,900,0.36)`, `(1,10,800,0.25)` and `(3,6,1000,0.5)`. The second grid crossed 2 and 5 mm,
return fractions 0, 0.08 and 0.2 for three years, wood 800 and 1000, and needles 0.25, 0.36 and 0.5.
Creep divided by stiffness took values 0.13, 0.16, 0.19, 0.22, 0.25, 0.29, 0.34, 0.40, 0.46 and 0.50.
Stiffness was 8 up to and including 0.34 and 6 above it. Some rows repeat the same effective settings.

Only 11 rows met the width, all at 2 mm. Their median old-limb angles on open seeds 1 to 5 at 70
were 116.65° to 129.75°. For example, 2 mm, 30% for one year and the third tuple gave 1.804 m
but 126.4° on seed 1 alone. The comparison below shows how the crown narrowed.

| Rejected setting, eight years | Same setting, open at 70 |
| --- | --- |
| ![Folded young limbs](part-5/extreme.jpg) | ![Old limbs hanging down](part-5/rejected-old.jpg) |

**For Claude.** Measuring first-order nodes alone gives 2.315 m across the sample.
On [seed 23 at eight years](part-5/ku-seed23.jpg) they account for the entire 2.329 m span.
The longest first-order path measures 1.368 m. Check primary extension relative to the leader by whorl
and age before changing twig retention or adding an age response to sag.

4. **Edge exposure and stem.** The open side already sags. On [edge seeds 1 to 4 at 70](part-5/review-edge.jpg),
   south is left. Southward wood shares (`woodTowards(tree, 270)`) changed from 74.0, 69.6, 64.9 and 81.3%
   to 67.4, 73.0, 64.2 and 79.5%. Seed 3 still has nearly even upper tiers. Seed 2 has a drooping southern
   arm below an empty middle. For item 6, check whether several successive limbs can extend and survive
   toward the opening. More sag cannot supply those missing limbs.

   For item 9, [edge seed 2 at 70](part-5/review-edge.jpg) keeps the same stem tip offset of 0.89 m at
   219.1° despite the change in load distribution. Light can steer the stem but limb loads cannot bend it.
   The [Glen Affric roadside pine](https://commons.wikimedia.org/wiki/File:Scots_pine_by_a_forest_road_in_Glen_Affric_-_geograph.org.uk_-_6527286.jpg)
   shows a leaning stem and offset fork. Its photograph cannot establish the cause. Claude should test
   stem response separately from directional growth.

### Review checks

`bun run typecheck`, `bun run test` (217 passed including the expected failure), `bun run build` and
`bun test scripts --timeout 60000` (81 passed) succeeded. `bun run grow -- check pine` found no structural
fault or failure of an approved range. The Ku88 assertion runs separately from that range check.
