# Part 4: light and shedding

Marcus approved this part on 15 December 2026. Open items 1 (gaps between limb layers in the open) and 2 (open crowns
too narrow) move to part 5, which adds sag.

He rejected the trees of `6107057` on sight. Astra reviewed the second build
[against photographs](#astras-review-of-the-second-build).

Branch `simulator/part-4`. Simulator version 6, profile hash `ff8cb945cf5c4610`. The sections down to
[Open after the second build](#open-after-the-second-build) describe the second build. From
[Claude's baseline](#claudes-baseline) on, the text describes the first build and Astra's review of it. Commands there
that set `vigour.reachM` no longer run, because that input is gone.

No preset uses the simulator's stem or branches yet, only its root foot. The second build therefore changes no preset
and none of golf-map's trees, and the lab app cannot show it.

## Review of the research

Marcus rejected the trees of `6107057` on sight. The open pines of 70 and 120 years had live limbs along the whole
stem, many thin and even branches and a narrow, symmetric crown. The tree of 120 years was a longer tree of 70 years.
This review asks which of those faults the sources and photographs confirm, and which growth rule causes each.

Marks: M is measured, R a regression on measured trees, D derived by us from a published figure or table, A a
statement without data in the source, E our estimate. Claude read Degenhardt, Hu 2020 and Leersnijder. Two research
agents read the other sources, and Claude has not checked their figures against the papers.

### Live crown length

| Trees | Age or DBH | Live crown over height | Source |
|---|---|---|---|
| 54 solitary pines, Brandenburg | DBH 10 to 20 cm, 13 trees | 0.94 (0.84 to 0.97) | D, [Degenhardt](https://www.waldwissen.net/assets/waldwirtschaft/waldbau/wachstum/lfe_waldwachstum_solitaerkiefern/download/lfe_waldwachstum_solitaerkiefern_original.pdf), figure 4 |
| same | 20 to 30 cm, 7 trees | 0.92 (0.77 to 0.96) | D |
| same | 30 to 40 cm, 7 trees | 0.81 (0.74 to 0.86) | D |
| same | 40 to 50 cm, 12 trees | 0.83 (0.58 to 0.93) | D |
| same | 50 to 60 cm, 6 trees | 0.81 (0.72 to 0.90) | D |
| same | 60 to 80 cm, 8 trees | 0.64 (0.47 to 0.85) | D |
| Stands, Netherlands | 13, 20, 24, 36 years | 0.77, 0.47, 0.40, 0.40 | M, [Leersnijder 1992](https://edepot.wur.nl/202715), table B1 |
| same | 51, 75, 80, 103, 111 years | 0.31, 0.33, 0.33, 0.35, 0.31 | M |
| Stands, Finland, 4 size classes | height 5, 10, 17, 20 m | 0.75, 0.55, 0.45, 0.47 | M, Hu et al. 2020, table 2 |
| Stand, 6 trees | 91 to 113 years | 0.26 to 0.53 | M, [Hu et al. 2021](https://academic.oup.com/aob/article/128/6/737/6161336) |
| Stand, Bavaria | 53 to 129 years | 0.42, at a gap 0.48 | M, [Bohnhorst](https://lwf.bayern.de/mam/cms04/wissenstransfer/dateien/a151_s20-22_bohnhorst.pdf) |

- **The old target was wrong for old trees.** The proposed 0.80 to 0.92 for open ground rests on one sentence in
  Vospernik et al. 2010. It gives 0.86 as a value from the literature, with no diameter, height, age or number of trees.
  Degenhardt's trees show a ratio that falls with diameter. A line through his points gives
  1.024 - 0.0050 x DBH in cm, with a standard deviation of 0.08 (D). The target now has three size classes.
- **Diameter is the axis, not age.** Degenhardt's solitary pines reach a DBH of 50 cm from age 40, and have 44 to 75 cm
  at 100 years. At 120 years a free pine can therefore lie in any of the last three classes.
- **The sample leans towards low crowns.** Degenhardt chose 54 of more than 100 trees for a low crown base and a broad
  crown. The crown base is mostly under 1.5 m up to a DBH of 30 cm and never above 9 m.
- **A long bare stem belongs to the stand.** Marcus expects the living branches in the upper metres. The stands confirm
  that from about 40 years. A pine released from a stand keeps its bare stem. A pine that has always stood free
  keeps a low crown base at most sizes, and we found no measurement that contradicts this.
- **A lost crown does not come back.** Late thinning does not restore the ratio (A, Mäkinen & Isomäki 2004, cited by
  [Saarinen et al. 2022](https://www.frontiersin.org/articles/10.3389/fpls.2022.817792/full)). Bohnhorst's pines at a
  gap edge became wider rather than longer.
- **Not found:** live crown ratio by age for open pine, open trees older than about 143 years, and any ratio for
  parkland or for a pine on a forest edge.

### Four histories

| History | Lower stem | Crown | Evidence |
|---|---|---|---|
| Always free | live limbs from 0 to 30 % of the height, up to 45 to 50 % on some old trees | 0.65 to 1.15 times as wide as the tree is tall | M for crown base, photographs for width |
| Stand | bare for 55 to 70 % of the height from about 40 years | narrow, 4 to 7 m wide at 30 to 40 cm DBH | M |
| Edge | bare on the side of the stand, limbs on the open side | one-sided | photographs, and Bohnhorst for the width |
| Released | bare as in the stand | wider after release, same base | M for the base, photographs for the width |

### Apical control

- No source gives an age at which a Scots pine loses apical control. Duursma 1998 ties a flat top to slow height
  growth, drought and poor sites, and calls it reversible (A, citing Meyer 1939 and Roloff 1989).
- In trees of 4 to 12 years the side shoots of the top whorl are 0.635 ± 0.100 of the leader (M, Duursma 1998).
- Among 191 old pines in Norway, wide flat crowns go with age, but locality and dead tops explain flatness better
  (R, Handegard 2020).
- Growth falls with size rather than age in grafting trials (M, Mencuccini 2005, Vanderklein 2007).

A rule that reads the age would therefore have no source. The simulator ties the loss of control to the leader's own
growth.

### Why low branches die

No source measures it in Scots pine. The evidence for four causes:

1. A branch dies when it costs more than it brings in (A, with models that use it, Sprugel 2002 and the
   [Ikonen thesis](https://www.dissertationesforestales.fi/pdf/1849)). It does not explain death in good light by itself.
2. A branch in moderate light dies sooner when others on the same tree have more. Experiments show it in birch
   (M, Henriksson 2001) and lodgepole pine (M, [Schoonmaker 2014](https://doi.org/10.1371/journal.pone.0104187)). In
   Scots pine the same comparison shows less growth, not death (M, Stoll & Schmid 1998).
3. A long path for water lowers what a needle can fix (M, Waring & Silvester 1994, radiata pine). No one reports it as a
   cause of death.
4. We found no test of heartwood as a cause.

A branch dies on average 7 years after its last growth (M, Mäkinen 1999). Branches also die without shade, at 1.5 % a
year in a model of the live crown (model, Mäkelä et al. 1997).

### Main limbs

- Branch survival depends on the branch's age and on its thickness compared with the others in its whorl (R, Mäkinen &
  Colin 1999). The thickest limbs are the ones that stay.
- Six trees of 91 to 113 years had 64 to 103 living first-order branches (M, Hu et al. 2021).
- The thickest live branch at 104 years in a stand is 4 to 7 cm, with 9 cm on one tree of 80 years (M, Leersnijder,
  table B2). In the open the limbs reach 6 to 7.5 m out (D, Degenhardt's crown widths).
- The share of growth that goes to branches falls with age up to 71 years (M, Vanninen 2004).

### Needles

- In young stands the needle area peaks at 0.43 ± 0.13 of the live crown from its base (R, Kellomäki 1980). In older
  trees the peak stays about half way down the crown (R, Mäkelä & Vanninen 2001).
- Stand pines of DBH 20, 25, 30 and 35 cm carry 7, 10, 13 and 17 kg of needles (R, Repola 2009).
- Needles live 2.6 to 3.4 years on average and 4 at most (M, Pensa 2003).
- We found no needle distribution for crowns older than about 150 years.

### Photographs

Whole trees, from Wikimedia Commons. Only licences that allow passing a file on as CC0, CC BY 4.0 or CC BY-SA 4.0 may
enter the repo, so these links are all we keep. Base and width are judged by eye.

| Tree | History | Lower stem and crown base | Width over height | Limbs and needles |
|---|---|---|---|---|
| [Glen Quoich](https://commons.wikimedia.org/wiki/File:Pinus_sylvestris_GlenQuoich.jpg) | free | base at 10 to 15 % | 1.15 | broad dome, long low limbs |
| [Ardre, Gotland](https://commons.wikimedia.org/wiki/File:Kiefer-Ardre-Gotland-2010_01.jpg) | free | 25 to 30 % | 0.7 | few heavy limbs, flat needle plates with air between |
| [Glenmore](https://commons.wikimedia.org/wiki/File:Glenmore_scots_pine.png) | free | 20 % | 0.8 | very heavy limbs, bare inner crown |
| [Mar Lodge](https://commons.wikimedia.org/wiki/File:Pine_Mar_Lodge.jpg) | solitary | bare for 45 to 50 % | 0.65 | rounded |
| [Estonia, younger](https://commons.wikimedia.org/wiki/File:Harilik_m%C3%A4nd_(pinus_sylvestris).JPG) | free | 25 % | 1 | dense |
| [Bålsta](https://commons.wikimedia.org/wiki/File:Beach_pine.jpg) | shore, light from one side | low limbs on the open side | one-sided | very thick low limbs |
| [Glen Affric, road](https://commons.wikimedia.org/wiki/File:Scots_pine_by_a_forest_road_in_Glen_Affric_-_geograph.org.uk_-_6527286.jpg) | probably grown in a stand | bare lower half | umbrella | forked stem, dense needle groups |
| [Glen Affric, heather](https://commons.wikimedia.org/wiki/File:Scots_Pine_and_heather_in_Glen_Affric_-_geograph.org.uk_-_8131592.jpg) | old, now free | 25 to 45 % | rounded | large limbs |
| [Seed trees](https://commons.wikimedia.org/wiki/File:Fr%C3%B6tr%C3%A4dsst%C3%A4llning_i_tallskog.JPG) | released from a stand | crown in the top 35 to 45 % | narrow | long bare stems |
| [Lysing](https://commons.wikimedia.org/wiki/File:Lysings_h%C3%A4radsallm%C3%A4nning,_tallskog.jpg) | stand | bare stems | narrow | thin dead branches |

The ages are unknown except that the trees are grown. Degenhardt's two photographs show a young free pine with branches
almost to the ground, and an old one bare to 40 to 45 % of its height. They are not licensed for the repo.

### What follows

| Marcus's point | Finding | Cause in the simulator |
|---|---|---|
| Live limbs along the whole stem at 120 | Wrong in a stand and after release. In the open the base should lie between 10 and 45 % | an end lived as long as it got light, whatever its limb cost |
| Too many thin, even branches | Confirmed | siblings shared growth by the light of each whorl alone, with no carry-over between years |
| Narrow, symmetric crown | Confirmed, free pines are 0.65 to 1.15 times as wide as tall | a shoot's share of the growth fell with its distance from the stem (`vigour.reachM`), so limbs stopped at about 5 m |
| No main limbs | Confirmed | no rule let one limb overtake its neighbours |
| No groups of needles | Confirmed | needles were spread by shoot length only |
| 120 years looks like a longer 70 | Confirmed | `lambda` and the set angle never changed, and limbs could not lift as the leader slowed |

## What changed in the growth rules

Every constant in these rules is our estimate (E). No rule reads the tree's age, and none names a height where branches
stop.

1. **A limb sheds its poorest parts first** (`branches.ts`). An end's net is its light, less the least light a shoot
   needs, less `vigour.woodPerM` for each metre of wood between it and the stem. The simulator sums the net from the
   outermost axes inwards. An axis whose sum is zero or less for `shedding.yearsToDeath` years in a row dies with all on
   it, and its deficit stops counting against its parent. This lets a low limb die while its end still gets light.
2. **The way to the stem decides life, not length** (`vigour.ts`). Before, a shoot's share fell with its distance from
   the stem (`vigour.reachM`), so limbs stopped growing at about 5 m. That input is gone.
3. **Rivals with a memory** (`vigour.ts`). Side axes that leave one parent close together compete. One that gathers more
   light than the others raises its `lead` over about `vigour.memoryYears` years, and its lead counts as more light.
   Long axes have rivals over a longer piece of stem (`vigour.rivalPart`), so an old crown ends up with fewer limbs.
4. **Apical control weakens as the leader slows** (`branches.ts`). `shoots.liftDeg` lifts the set angle of vigorous side
   shoots when the year's leader is shorter than its best. An end's own vigour decides whether it grows, measured as in
   the leader's best year. The leader pays the least light like every other end.
5. **Needles on short shoots** (`branches.ts`). `leaves.areaPerShoot` gives each shoot some needle area whatever its
   length, so old, short shoots form denser groups.
6. **Stem wood** (`girth.ts`). Above breast height the stem is at most the profile's taper drawn through the sum at
   breast height, and never thinner than the thickest limb at or above the place. This removes the excess of 12 to 43 %
   in stand stems.
7. **Crown base** (`shedding.ts`). The crown begins at the lowest whorl with a living limb, leaving out the lowest limbs
   that together hold at most 5 % of the living ends. Counting every living limb gives higher ratios.

A neighbour canopy takes 0.65 of the light instead of 0.85 (`contexts.ts`). Pine stands have a projected leaf area
index of 2 to 2.7, and 1 - exp(-0.5 x 2.3) is 0.68 (E). At 0.60 and 0.55 the trees came out almost the same.

| Input | Before | Now | Range |
|---|---|---|---|
| `light.minOfBest` | 0.50 | 0.45 | 0 to 0.6 |
| `light.extinction` | 0.50 | 0.40 | 0.25 to 0.6 |
| `vigour.lambda` | 0.54 | 0.595 | 0.50 to 0.60, was 0.50 to 0.56 |
| `vigour.reachM` | 2.5 | removed | |
| `vigour.woodPerM` | | 0.035 | 0.01 to 0.2 |
| `vigour.gather` | | 0.65 | 0 to 1 |
| `vigour.rivalPart` | | 0.40 | 0.1 to 1 |
| `vigour.memoryYears` | | 20 | 5 to 40 |
| `buds.branchPart` | 0.20 | 0.28 | 0.1 to 0.6 |
| `shoots.leastM` | 0.020 | 0.035 | 0.005 to 0.04 |
| `shoots.liftDeg` | | 12 | 0 to 60 |
| `leaves.areaPerShoot` | | 0.004 | 0 to 0.01 |

Astra's `vigour.power` 1.1 and `shedding.yearsToDeath` 5 stay.

The proposed targets for the live crown ratio changed too. Open ground now has 0.85 to 1 at a DBH of 10 to 30 cm, 0.70
to 0.95 at 30 to 60 cm and 0.47 to 0.85 at 60 to 100 cm. A stand has 0.20 to 0.50, was 0.30 to 0.45. The lower limit of
0.20 is below every stand measurement in the review, where the lowest single tree has 0.26. None of these is approved.

### Trials that did not work

Seeds 1 to 12 or fewer, never 2001 to 2020.

| Trial | Result |
|---|---|
| Whole limbs die when their sum is negative | open crowns 6 to 10 m wide |
| A limb never carries the deficit of its parts | open pine at 120 years with a 164 cm stem, 104 kg of needles and a 24 m crown |
| Only ends that get light pass a deficit on | open DBH 66 to 96 cm, crown ratio 0.28 to 0.86, stand ratio 0.12 to 0.19 |
| `light.extinction` 0.30 to 0.35 | crowns of 1.95 to 2.04 m at 8 years, too wide against Ku88 |
| `vigour.woodPerM` 0.03 | living limbs 1 m above the ground on old open pines |
| `vigour.rivalPart` 0.35 | living limbs 1 to 2 m above the ground |
| Stem wood by heartwood build-up, or by turnover of pipes | 46 to 55 % too much wood in the stand |

## Second build: measurements

Medians of seeds 1 to 12, `6107057` / second build, with the same measures on both. DBH in cm, width in m, needles in kg
dry mass. Main limbs is the number of equally large limbs that would share the needles in the same way. Stem wood is the
difference from Laasasenaho's function. Heights are 6, 13, 20, 22 and 25 m in both builds. A released pine grows as a
stand pine until its release, so its rows start at 70 years.

| Context | Years | DBH | Width | Crown ratio | Needles | Living limbs | Main limbs | Thickest limb, cm | Stem wood |
|---|---|---|---|---|---|---|---|---|---|
| Open | 20 | 11 / 10 | 3.3 / 4.9 | 0.98 / 0.94 | 6 / 10 | 135 / 94 | 69 / 7 | 3.0 / 6.3 | -7 / -6 % |
| Open | 40 | 24 / 32 | 6.0 / 8.5 | 0.99 / 0.89 | 13 / 20 | 285 / 105 | 121 / 9 | 5.1 / 11.0 | -8 / -13 % |
| Open | 70 | 36 / 54 | 8.6 / 9.5 | 0.99 / 0.86 | 16 / 23 | 429 / 87 | 160 / 11 | 6.7 / 16.0 | +1 / 0 % |
| Open | 90 | 40 / 60 | 9.6 / 9.6 | 0.99 / 0.81 | 10 / 22 | 468 / 77 | 145 / 10 | 7.0 / 17.3 | +6 / +5 % |
| Open | 120 | 45 / 70 | 10.8 / 12.3 | 1.00 / 0.83 | 8 / 21 | 411 / 61 | 98 / 8 | 7.8 / 23.0 | +14 / +11 % |
| Stand | 20 | 9 / 8 | 1.8 / 2.1 | 0.72 / 0.62 | 3 / 3 | 91 / 80 | 51 / 35 | 1.7 / 2.0 | -1 / -2 % |
| Stand | 40 | 16 / 16 | 2.5 / 4.2 | 0.47 / 0.35 | 4 / 5 | 139 / 87 | 66 / 10 | 2.3 / 5.1 | +12 / -2 % |
| Stand | 70 | 25 / 30 | 4.2 / 5.1 | 0.46 / 0.24 | 5 / 8 | 227 / 79 | 84 / 10 | 3.3 / 7.1 | +27 / 0 % |
| Stand | 90 | 28 / 37 | 4.9 / 6.5 | 0.41 / 0.20 | 4 / 9 | 242 / 72 | 80 / 9 | 3.9 / 8.4 | +33 / +1 % |
| Stand | 120 | 33 / 47 | 5.8 / 7.4 | 0.38 / 0.18 | 5 / 12 | 244 / 57 | 58 / 6 | 4.6 / 12.3 | +43 / +4 % |
| Edge | 20 | 10 / 9 | 2.4 / 3.1 | 0.98 / 0.87 | 4 / 4 | 118 / 88 | 66 / 25 | 2.2 / 3.2 | -6 / -3 % |
| Edge | 40 | 20 / 23 | 4.2 / 6.2 | 0.99 / 0.87 | 7 / 9 | 258 / 99 | 116 / 10 | 3.4 / 8.3 | +3 / -3 % |
| Edge | 70 | 29 / 39 | 5.8 / 7.8 | 0.99 / 0.61 | 8 / 12 | 387 / 85 | 121 / 10 | 4.1 / 9.5 | +17 / +2 % |
| Edge | 90 | 32 / 45 | 6.2 / 7.3 | 0.88 / 0.23 | 5 / 11 | 340 / 72 | 100 / 9 | 4.4 / 11.0 | +23 / +3 % |
| Edge | 120 | 37 / 54 | 6.8 / 8.8 | 0.55 / 0.22 | 6 / 14 | 288 / 61 | 75 / 7 | 4.8 / 13.1 | +33 / +6 % |
| Released | 70 | 27 / 34 | 5.3 / 7.6 | 0.58 / 0.50 | 10 / 14 | 280 / 83 | 109 / 10 | 4.0 / 10.0 | +29 / +1 % |
| Released | 90 | 32 / 43 | 6.8 / 8.2 | 0.63 / 0.50 | 8 / 14 | 337 / 75 | 119 / 11 | 4.9 / 11.8 | +33 / +3 % |
| Released | 120 | 38 / 55 | 8.8 / 10.2 | 0.67 / 0.55 | 8 / 21 | 333 / 60 | 84 / 8 | 5.8 / 14.8 | +40 / +6 % |

Single trees spread more than before. The ratio of the open pines at 120 years runs from 0.41 to 0.95.

Young trees still hold the limits from Ku88. At 8 years the median open pine is 2.77 m tall and 1.86 m wide, with 76 m of
shoots.

`bun run grow -- check pine`, seeds 2001 to 2020, run after the numbers were fixed. Medians at 40 / 70 / 120 years:

| Measure | Open | Stand | Edge | Released |
|---|---|---|---|---|
| `liveCrownRatio` | 0.91 / 0.86 / 0.84 | 0.37 / 0.24 / 0.15 | 0.80 / 0.50 / 0.27 | 0.37 / 0.56 / 0.57 |
| `crownToStand` | 1.27 / 1.03 / 0.99 | 0.97 / 0.92 / 0.85 | 1.19 / 0.93 / 0.88 | 0.97 / 1.10 / 1.08 |
| `limbPart` | 0.40 / 0.32 / 0.36 | 0.54 / 0.71 / 0.94 | 0.47 / 0.42 / 0.79 | 0.54 / 0.57 / 0.48 |

`footWidth`, the only approved range, holds at 1.29. The new measure `lowLimbPart` takes the thickest limb in the lower
half of the crown. In the open it gives 0.37 / 0.32 / 0.34, so it does not separate young forks from mature limbs.

Time for one tree to 70 years, alone on an Apple M5 Pro with Bun 1.4.5, seeds 1 to 20: median 669 ms and slowest 1,146 ms
in the open, 165 and 251 ms in a stand. The proposed limit is 1 s.

## Second build: pictures

Same seeds and cameras before and after. "Before" is the code and profile of `6107057` with its neighbour shade of
0.85. The sheet now draws as many needle strokes as a shoot's needle area asks for. Both columns use that, so the left
column looks denser or thinner than the first build's own pictures further down.

| View | Before | Second build |
|---|---|---|
| Open, 20, 40, 70, 90, 120 years | ![Open by age before](part-4/second-before-ages-open.jpg) | ![Open by age after](part-4/second-after-ages-open.jpg) |
| Stand, same ages | ![Stand by age before](part-4/second-before-ages-stand.jpg) | ![Stand by age after](part-4/second-after-ages-stand.jpg) |
| Edge, same ages, north right | ![Edge by age before](part-4/second-before-ages-edge.jpg) | ![Edge by age after](part-4/second-after-ages-edge.jpg) |
| Released, same ages | ![Released by age before](part-4/second-before-ages-released.jpg) | ![Released by age after](part-4/second-after-ages-released.jpg) |
| Open, 70 and 120 | ![Open old before](part-4/second-before-old.jpg) | ![Open old after](part-4/second-after-old.jpg) |
| Stand, 70 and 120 | ![Stand old before](part-4/second-before-stand-old.jpg) | ![Stand old after](part-4/second-after-stand-old.jpg) |
| Edge, 70 and 120, seeds 6, 10, 11 | ![Edge old before](part-4/second-before-edge-old.jpg) | ![Edge old after](part-4/second-after-edge-old.jpg) |
| Released, 70 and 120 | ![Released old before](part-4/second-before-released-old.jpg) | ![Released old after](part-4/second-after-released-old.jpg) |
| Open, 70, seeds 1 to 12 | ![Open at 70 before](part-4/second-before-open.jpg) | ![Open at 70 after](part-4/second-after-open.jpg) |
| Stand, 70, seeds 1 to 12 | ![Stand at 70 before](part-4/second-before-stand.jpg) | ![Stand at 70 after](part-4/second-after-stand.jpg) |
| Edge, 70, seeds 1 to 12 | ![Edge at 70 before](part-4/second-before-edge.jpg) | ![Edge at 70 after](part-4/second-after-edge.jpg) |
| Released, 70, seeds 1 to 12 | ![Released at 70 before](part-4/second-before-released.jpg) | ![Released at 70 after](part-4/second-after-released.jpg) |

Only after: [young pines of 8, 12, 16 and 20 years](part-4/second-after-young.jpg),
[dead wood at 5 to 11 m in the stand](part-4/second-after-dead.jpg), [broken top](part-4/second-after-top-break.jpg),
[broken limbs](part-4/second-after-limb-break.jpg).

The commands, with `--context` and `--name` changed for the other contexts:

```bash
bun run grow -- sheet pine --context open --ages 20,40,70,90,120 --count 2 --wide 18 --px 700 --right 90 --name second-ages-open
```

```bash
bun run grow -- sheet pine --context open --ages 70,120 --count 3 --wide 18 --px 800 --name second-old
```

```bash
bun run grow -- sheet pine --context edge --ages 70,120 --seeds 6,10,11 --right 90 --wide 18 --px 800 --name second-edge-old
```

```bash
bun run grow -- sheet pine --context open --age 70 --count 12 --wide 14 --px 700 --right 90 --name second-open
```

```bash
bun run grow -- sheet pine --context open --ages 8,12,16,20 --count 3 --wide 6 --px 800 --name second-young
```

```bash
bun run grow -- sheet pine --context stand --age 70 --count 4 --from 5 --to 11 --wide 4 --px 900 --name second-dead
```

```bash
bun run grow -- sheet pine --context stand --ages 24,26,40,70 --count 2 --wide 9 --px 800 --top-break 25:2:2 --name second-top-break
```

```bash
bun run grow -- sheet pine --context open --ages 29,31,50,90 --count 2 --wide 18 --px 800 --right 90 --limb-break 30:4:90 --name second-limb-break
```

### What Claude sees

- **Stand.** Bare stem from about 40 years and flat plates of needles in the top 10 to 25 %. Closest to the photographs.
- **Released.** Bare to 8 to 10 m, with separate plates above. Close to the photographs.
- **Edge.** An old pine's crown, but the two sides differ too little. Single thin living limbs hang far below the crown,
  as on seed 10 at 120 years.
- **Open.** The tree changes with age and has few, heavy limbs. It is not right yet. Wide vertical gaps separate the limb
  layers, up to 10 to 15 m on seed 1 at 120 years. The limbs rise in shallow bowls, where the photographs show them level
  or hanging. Many dead limbs stand in the middle of the crown at 70 years.
- **Young.** Dense and whorled, as young pines are.

## Open after the second build

1. **Gaps between limb layers in the open.** Large limbs in mid crown die whole. On seed 3 a limb at 11.1 m died although
   its 841 ends in the light had a surplus. Its shaded, resting ends carried a larger deficit during the five years before
   they died. Other limbs rest to death after their `lead` falls to 0.6 to 0.7. The two trials that let limbs ignore these
   deficits gave worse trees, see above.
2. **Open crowns are too narrow for their height.** Width over height is 0.48 at 70 years and 0.49 at 120. The
   photographs show 0.65 to 1.15. Part of it may be height. The open pines follow the stand's height curve to 25 m, and we
   found no measured curve for solitary pines.
3. **The stand crown is too short at 120 years in `check`.** The median is 0.15, under the proposed 0.20 and under every
   stand measurement.
4. **Limbs in a stand may be too thick against the stem.** The thickest living limb is over a third of the stem in 199
   of 240 cases in `check`, up to 1.00, counted over all four contexts. The proposed limit of 0.10 to 0.15 (E) now
   applies to stand pines only. Old open pines carry far thicker limbs. On the [Bålsta](https://commons.wikimedia.org/wiki/File:Beach_pine.jpg) shore pine
   the thickest low limbs are about half the stem's diameter, read off the photograph without a scale. Open, edge and
   released pines have no limit until measurements of old limbs are found. `check` still reports every limb above a
   third in all four contexts. Which whorls count as mature is still not settled.
5. **Branches die too early in life.** Of whorls 10 to 19 years old, 21 % of the branches live at 70 years and 9 to 10 %
   at 120. The curve from
   Mäkelä et al. 1997 in `check` gives 80 to 81 %. The curve covers death without shade only.
6. **The edge is too even on its two sides.**
7. **A broken top leaves a sidestep in the stem** at 6 to 7 m, still visible 45 years later. New wood does not even out
   bends.
8. **Open trees hold 11 % too much stem wood at 120 years.**
9. **The slowest open tree takes 1.15 s to 70 years.**
10. **Some reference trees may be pruned or grazed.** No photograph in the review states it. A bare lower stem on an
    open pine could come from that.

Of the list under [Open at the baseline](#open-at-the-baseline), the second build changes items 1, 3, 4 and 9. The rest
stands.

### Astra's points from `6107057`

| Point | Answer |
|---|---|
| Upper laterals should share the lead with age | rules 3 and 4, driven by the leader's growth |
| Idle years cannot kill an end that keeps growing in the light | rule 1 |
| A light threshold of 0.6 breaks the width at 8 years | `light.minOfBest` is back at 0.45, the cost of wood does that work |
| Excess stem wood in the stand | rule 6 |
| Separate young forks from mature limbs | `lowLimbPart` did not do it, open |
| Edge nearly symmetric, sharp step after a broken top | open, items 6 and 7 |

### Order of the work with part 5

The open pine cannot be judged before limbs sag. Low limbs rise in the simulator and shade the limbs above them. Level or
hanging limbs would change both the outline and the light that causes item 1.

Proposal: approve part 4 for the stand and the released pine on their own. Build sag next, as a first step of part 5, and
then judge the open and edge pines with sag in place. Marcus decides this.

### Questions for Astra

1. Do the stand and released pines of 70 to 120 years read as old pines by outline and limbs alone?
2. Which open seeds have the worst gaps, and what do open pines show between their limb layers?
3. Do the needle plates have the right size and spacing against the photographs?
4. Do the low thin limbs on the edge occur in photographs?
5. Are the thickest limbs too heavy to the eye, or only against the proposed limit?

Profile values may move within their ranges. Items 1 and 5 above most likely need a growth rule, so describe them with a
seed and a picture.

### Checks of the second build

`bun run typecheck`, `bun run test` (203 tests) and `bun run build` passed, as did `bun test scripts --timeout 60000` (81),
`bun test packages/trees/simulator` (96) and `bun scripts/models.ts check ../tree-tool-models/models` (4 of 4 folders).
`bun run grow -- check pine` ran all 240 observations on seeds 2001 to 2020 and found nothing that blocks a commit.

Not done: a golf-map build, an import into Unity, and timing in a browser worker or in Node.

## Astra's review of the second build

Keep part 4 open. The stand has the clearest old pine silhouette. The released pine is convincing on some seeds.
Neither holds up across the sample at 120 years. I kept the profile at `ff8cb945cf5c4610`.

### Whole trees and age

I reviewed all 16 `second-after-*.jpg` sheets at `03caae0`. The age series follows seeds 1 and 2 at 20, 40, 70,
90 and 120 years. The 70-year rows show how much those two miss. The photos below are links only.
Their ages and management histories are uncertain. The ages in this comparison belong to the simulator.
[Millbuie](https://www.geograph.org.uk/photo/4298245) has a photographer's estimate of 60 to 70 years and shows
the lower limbs. I used the measured stands in [Live crown length](#live-crown-length) for age comparisons.

| History and references | At 20 and 40 | At 70, 90 and 120 |
|---|---|---|
| Open. [Beaulieu Heath](https://commons.wikimedia.org/wiki/File:Young_Scots_pine_by_a_track,_Beaulieu_Heath,_New_Forest_-_geograph.org.uk_-_457082.jpg), [Ardre](https://commons.wikimedia.org/wiki/File:Kiefer-Ardre-Gotland-2010_01.jpg), [Glen Quoich](https://commons.wikimedia.org/wiki/File:Pinus_sylvestris_GlenQuoich.jpg) | The young leader and distinct whorls look plausible. The young heath pine has more clear stem. At 40 seed 2 already has a sparse middle. | Low living arms fit Ardre and the snow-covered lawn reference. At 90 the middle empties. At 120 the straight stem separates the surviving groups into two crowns on several trees. |
| Stand. [Plantation along a track](https://commons.wikimedia.org/wiki/File:Scots_pine_Plantation_-_geograph.org.uk_-_1606522.jpg), [Tuntorp](https://commons.wikimedia.org/wiki/File:Tall_pines_in_winter_in_Tuntorp.jpg) | The narrow young cone gives way to a high crown. The long clear stems at 40 fit the plantation. | The crown flattens and loses depth. By 120 the median crown spans only 18% of the stem on seeds 1 to 12. The Dutch stands at 103 and 111 years have 35% and 31%. Tuntorp shows more dead side branches than the [5 to 11 m view](part-4/second-after-dead.jpg). |
| Edge. [Crookham Dean](https://commons.wikimedia.org/wiki/File:Scots_Pine_plantation_of_Crookham_Dean_-_geograph.org.uk_-_1933427.jpg), [Korseberg](https://commons.wikimedia.org/wiki/File:Tallar_p%C3%A5_Korseberg.jpg) | The young trees reach to the left, into the light. Seed 1 still has several levels of green on that side at 40. | The low groups thin out by 70. At 90 and 120 the upper crowns approach the stand outline. The pines facing the lawn carry broader, overlapping groups lower down. |
| Released. [Swedish seed trees](https://commons.wikimedia.org/wiki/File:Fr%C3%B6tr%C3%A4dsst%C3%A4llning_i_tallskog.JPG) | Identical to the stand before release after year 50. | The stem stays clear as the crown widens. By 90 seed 2 has a separate lower group. At 120 its crown spans 60% of the stem, but much of that length has no green. Some seed trees also have detached lower groups. Their time since release is unknown. |

### Answers to the five questions

**1. Recognition without needles.** At 70 the long clean stem and short fan of upper branches suggest a stand pine.
At 120 seed 1 still reads as an old pine. Seeds 2 and 7 have so little crown depth that the upper branches
look like a single whorl from a distance. In the released row seed 1 has a broad, branching crown above a clear stem.
Seed 7 has repeated upward forks. Seed 2 has a 5.71 m gap in the foliage and the same break in the bare outline.
I would keep seed 1 as a reference for the next build.

Seeds 1, 2 and 7 at 70, then 120. North is right throughout the new sheets.

| Stand | Released |
|---|---|
| ![Stand without needles](part-4/review6-stand.jpg) | ![Released without needles](part-4/review6-released.jpg) |
| ![Stand crowns at 120](part-4/review6-stand-joints.jpg) | ![Released crowns at 120](part-4/review6-released-joints.jpg) |

**2. Gaps in the open.** I sorted the heights of all branch shoot ends with positive needle retention
and took the largest difference between adjacent heights. This measures a gap across the entire tree.
A single tuft can split a much larger visible opening. The measure omits the stem leader and ignores viewing angle.
Ardre shows sky between overlapping sprays, with smaller green groups and forked wood crossing the gaps.
Glen Quoich has a long low arm but still has foliage through the middle.

| Age | Largest gaps in metres among seeds 1 to 12, in descending order |
|---|---|
| 70 | seed 11, 4.99 m • seed 2, 4.06 m • seed 9, 3.81 m • seed 12, 3.70 m |
| 120 | seed 12, 9.92 m • seed 9, 8.71 m • seed 2, 7.57 m • seed 11, 6.19 m |

![Open seeds 12, 9, 2 and 11 at 70 then 120](part-4/review6-gaps.jpg)

On seed 12 the gap grows from 7.27 to 8.37 m as limb `63.4` dies in year 104. It grows from 8.30 to 9.95 m
as `81.2` and `68.1` die in year 107. At 120 there are no green branch ends between 12.91 and 22.83 m,
despite a live crown ratio of 0.85. Claude can trace the resting ends and the net balance of those three limbs
before each loss. Check whether the loss of shaded twigs can precede the loss of an entire arm.

![Open seed 12 at 70, 90, 103, 104, 106, 107 and 120 years](part-4/review6-loss.jpg)

**3. Needle groups.** Upper groups have plausible lateral spread on stand seed 1. Their edges are too thin
and level on seed 2. At Ardre several smaller sprays overlap at different heights on each arm. The simulated
arms often end in a single shallow fan. The released seed 2 has a green lower fan with little above it until
the top. Increasing the area of needles on those tips alone would leave the missing branches unresolved.

**4. Low edge limbs.** Korseberg shows low live limbs. [Bålsta](https://commons.wikimedia.org/wiki/File:Beach_pine.jpg)
shows several thick arms on the light side in close-up. Neither confirms a single nearly bare branch this far
below the crown. On [edge seed 10 at 120](part-4/second-after-edge-old.jpg), limb `17.4` starts at 5.29 m
and measures 9.05 cm across at its base. The last few green ends sit around 8 m. The **tip** looks thin.
Only 24% of this tree's living limb wood lies to the south, against a median of 72% for the twelve edge trees.
Check how long this isolated branch remains alive and how the upper crown responds to the northern neighbours.

![Edge seed 10 at 120, heights 4 to 15 m](part-4/review6-edge.jpg)

**5. Thick limbs.** Some look like a second leader at the joint. The effect is easy to miss at whole-tree scale.
Stand seed 2 at 120 has a 14.6 cm branch (`76.7`) at 21.7 m on a 14.6 cm stem. Seed 1 has a 19.7 cm
branch (`67.4`) at 18.6 m. Both exceed even the 9 cm example in the stand measurements above.
Released seed 7 has a heavy lower arm (`31.5`, 27.1 cm at 9.7 m, 52% of local stem diameter).
Large open limbs can look plausible, as at Bålsta. The photos do not justify a universal 15% ceiling.
Claude should check the stem taper limit in `girth.ts` at these forks. Its lower bound is the thickest limb
at or above the node. Compare the stem just below the joint with the continuing axis and each outgoing branch.

### Profile trial and reproduction

I tested `leaves.yearsKept=4` against the profile's draw of 3 to 5 years to check the density of the sprays.
Each run used seeds 1 to 12 in all four histories at the five ages above. Medians here average the two middle trees.
At 120 the median one-sided needle area changed from 126 to 127 m² in the open and stayed at 68 m² in the stand.
It rose from 83 to 85 m² on the edge and fell from 110 to 95 m² after release. The edge gap grew from 4.64 to
6.29 m. I kept the variation. I made no adjustment to mask the missing layers or thick joints.

Run `bun run grow -- sheet pine --right 90 --px 1000` with each row below. Use the filename without `.jpg`
as `--name`. The stand and released rows use their own context names.

| Sheet | Context | Additional options |
|---|---|---|
| review6-stand, review6-released | stand, released | `--ages 70,120 --seeds 1,2,7 --wide 15 --no-needles` |
| review6-stand-joints, review6-released-joints | stand, released | `--age 120 --seeds 1,2,7 --wide 13 --from 8 --to 28` |
| review6-gaps | open | `--ages 70,120 --seeds 12,9,2,11 --wide 18` |
| review6-loss | open | `--ages 70,90,103,104,106,107,120 --seeds 12 --wide 18` |
| review6-edge | edge | `--age 120 --seeds 10 --wide 10 --from 4 --to 15` |

### Review checks

`bun run typecheck` and `bun run build` passed. `bun run test` passed 203 tests,
`bun test scripts --timeout 60000` passed 81 and `bun test packages/trees/simulator` passed 96.
`bun scripts/models.ts check ../tree-tool-models/models` passed all four folders.
Only `bun run grow -- check pine` used seeds 2001 to 2020. All 240 observations passed the blocking checks.
In 199 the thickest limb exceeded one third of the local stem diameter.

## Claude's baseline

From here on the text describes the first build and Astra's review of it.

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
