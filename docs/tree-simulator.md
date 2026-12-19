# The tree simulator: design

Status: Marcus approved the architecture and the build order on 14 December 2026. The numeric pass limits are proposals
until he approves each one. Parts 1 to 3 are approved. Part 4 is open. Marcus rejected its first build, and its second
waits for review ([handover](simulator/part-4.md)). Nothing else in the design is built except where the text says so.

The simulator grows a tree year by year from rules about buds, light, wood and weight. Only the last step uses a
triangle budget. It chooses which branches to draw and groups leafy shoots on cards.
The [research report](tree-architecture.md) marks numbers S (read in a source), s (weakly sourced) or E (estimate).
This design uses the same marks and source keys, such as Mä97 for Mäkelä et al. 1997. A source mark describes the
evidence for a number. It does not make that number a pass limit.

Words used below:

- **Card**: a flat piece of mesh with a picture of a leafy shoot on it.
- **Level of detail**: one of the three meshes of a tree, from near (LOD0) to far (LOD2).
- **Preset**: one ready-made tree setting in `packages/trees/species.json`, such as `pine/full`.
- **golf-map**: the repo that uses this package for the trees on its golf courses.
- **Lab app**: the Unity program in this repo where a tree is looked at close up.

## What is wrong today

The generator (`packages/trees/generator.ts`) places most crowns by fixed spacings inside a given outline.

- The oak, birch, spruce and older pine presets are older than the report, and the report's numbers are not in them.
  Nothing in the code compares a tree with the report.
- The crown radius is an input. Matching it tells us little about whether the growth rules produce the right width.
- Only 4 of the 25 presets enable branch collars. Even then, the mesher can skip a collar if it does not fit.
- The generator does not know how much leaf a card holds, so the leaf area of a tree cannot be compared with a
  measured one.

`pine/young` and `pine/full` already use a first growth model, `packages/trees/whorled.ts`. It grows whorls a year at a
time, with shadow, shedding and girth from what each branch carries. It is the starting point for the pine. It still
takes its crown outline from outside, and it adapts the length of the shoots to the size of the needle picture.

## The steps

```
growth inputs + tree settings + seed
  → grow      annual shoots, their connections, radii and foliage
  → reduce    one Skeleton with a drawing plan for each level of detail
  → buildLod  one mesh per plan, then the existing writers
```

Girth and sag belong to the yearly loop. Sag needs the girth, and a shoot that has sagged gets other light the next year.

The loader passes only growth inputs, tree settings and the seed to `grow`. Keep the mesher and sprites out of its
imports. Changing targets, pictures or triangle budgets must leave the entire grown tree unchanged for a fixed seed.
Test this before reduction, including the positions and radii of shoots. Stopping at age 70 must give the same tree
as year 70 of a 120-year run with the same history. The requested final age cannot set the pace of earlier growth.

`generateTreeParts` and `parts.ts` share one `Skeleton` across levels. Keep one index per branch and card, including
the parent and attachment point for each simulated branch. Each plan selects indices and sets card scales.
For these plans `buildLod` skips its own branch and card thinning and scaling. Otherwise a second pass could remove
the parent of a retained shoot or enlarge a card twice. Existing presets use the current path without a plan.
The writers, the Unity build and golf-map keep their interfaces.

One node represents one year's growth on an axis. Unlike the report's node per internode, it stores the positions
of lateral buds along the shoot and the boundaries of any second flush. It records short shoots by count and age
where they need no separate position. A bud that can grow into a branch needs a position and a persistent identity.

The proposed limit for `grow` alone is one second per 70-year pine in both Bun and a browser worker.
Time the same fixed seeds in each context after warm-up. Report the median, slowest run, peak shoot count, machine and runtime
versions. Check 140-year trees separately for memory use. The earlier 0.15 s measurement for `pine/full` in Bun
includes an outline that limits growth, so it does not establish the cost of the new model.

## Mechanisms are code

A mechanism is one rule that any species can use. It is a function with its own settings, its own tests and a reference
to the section of the report it follows.

| Mechanism | Rule | Report section | Today |
|---|---|---|---|
| Root foot | lobes that run from the stem into the roots | Trunk taper and flare | built, `foot.ts` |
| Stem | yearly leader shoot, the stem's form below the crown, lean | Trunk taper and flare; Life stages | built, `simulator/stem.ts`; the presets do not use it yet |
| Shoots | shoot length by branch order and age, second flush in a summer | Growth units, preformation and polycyclism | built for one flush a summer, `simulator/branches.ts`; no second flush |
| Buds | where side buds sit, how many break, what the shoot's end does (goes on, dies, flowers) | Where laterals form; Phyllotaxis and the shoot end | built for whorls and a lost end bud, `simulator/branches.ts`; no flowering |
| Light | a grid of shadow, light per bud, neighbours as shadow | The self-organising loop | built, `simulator/light.ts`; neighbours are an even canopy, not trees |
| Vigour | the year's growth divided between the branches | The self-organising loop; Apical dominance and apical control | built, `simulator/vigour.ts`: the split at each whorl, rivalry between neighbouring limbs, and side shoots that rise when the leader slows |
| Shedding | a shoot with too little light stops, and a limb sheds the parts that cost more than they bring in, the outermost first. Dead wood stays some years, leaves a stub and is grown over | Branch autonomy; Dead branches | built, `simulator/shedding.ts` |
| Foliage | live needle cohorts, one-sided area and mass per shoot | How much leaf, and where; Needle cohorts | needle years and area per shoot, `simulator/branches.ts`; fresh mass per area for the load, `sag.needleKgM2` |
| Girth | the radius that the shoots above need, lost branches included | Radii come from a tip-to-base pipe pass | built, `simulator/girth.ts`; a lost branch leaves its part as a scar, and the stem is at most its taper above breast height |
| Sag | bending under the carried load, young wood turns back towards its set angle | Set-point angles plus sag | built, `simulator/sag.ts`; the stem does not bend |
| Damage | a broken top or limb in a given year | Wind, snow and damage | built, `simulator/shedding.ts` |
| Crown lifting | people cut the lowest branches in a given year | none, the rule is ours (E) | not built, [described below](#crown-lifting) |
| New trunks in the crown | a dormant bud or a limb starts to grow as a tree of its own (reiteration) | Reiteration | missing |

### One year of growth

1. **Light.** Start with last year's bent tree and this year's neighbours. Build the shadow grid once, subtract each
   bud's own shadow and read all buds before growing any. A point looks up through four pyramids with sides 45 degrees
   from straight up, one for each quarter of the compass. Light falls as `exp(-extinction × needle area over each square
   metre)`. Under an even canopy that is Beer's law, so a value of 0.15 is 15 % of open-sky light. Neighbours are an even
   canopy of the site's height, or a part of it. It starts half the mean distance between trees away from the stem.
2. **Vigour.** Sum light from the tips to the base. Multiply the sum by the growth coefficient and divide the result
   from the base upwards. At a whorl, multiply the light gathered by the continuing axis by λ and each lateral's
   light by `1 − λ`. Each share is its weighted light divided by the total weighted light. This extends the report's
   two-way Borchert-Honda split to a whorl (E). Equal laterals get equal shares regardless of list order.
   With no light, allocate no growth. A λ above 0.5 favours the leader
   at equal light, but does not guarantee one trunk. What an end counts as light in the split is the light there less the
   least light a shoot lives on (step 4). The leader counts as having at least the light of the best-lit tenth.

   Side axes on one parent are rivals when they sit closer together than `vigour.rivalPart` of the longer one's reach
   (E). Each axis has a lead, 1 in its first year. Every year it moves `1 / vigour.memoryYears` of the way towards
   the light it gathers over its rivals' mean, raised to `vigour.gather` (E). The split multiplies an axis' light by its
   lead. Longer limbs have more rivals, so an even young crown sorts itself into a few heavy limbs and
   many that fall behind. No rule reads the tree's age.
3. **Shoots.** A bud with no net light does not grow. Use vigour to decide bud break and shoot length for the
   remaining buds. The annual increment of the site's height curve
   limits the leader's extension, including after a break. Never grow back a height deficit in one step. Record new
   buds for the next year, apart from shoots that the profile allows to grow in the same summer. A shoot's length is the
   leader's that year times the axis' share times its vigour raised to `vigour.power`. When the leader slows,
   the side shoots slow less (`shoots.followPart`, E) and their set angle gets steeper by up to `shoots.liftDeg`, in
   proportion to their vigour (E). Both follow the leader's yearly growth over its best year. A slow leader
   therefore loses control of the top on a poor site sooner than on a good one. An end whose shoot would be shorter than
   `shoots.leastM` in the leader's best years rests.
4. **Survival.** The least light is `light.min`, or `light.minOfBest` of the mean light of the best-lit tenth of the ends
   when that is more. An end in moderate light can therefore die when the top of the same tree has much more. An end's
   net is its light, less the least light, less `vigour.woodPerM` for each metre of wood between it and the stem (E).
   This cost decides only whether an axis lives, not how long its shoots are.
   Sum the net from the outermost axes inwards. An axis whose sum is zero or less for `yearsToDeath` years in a row dies
   with all that grows on it. Its deficit then no longer counts against its parent, so a limb sheds its poorest parts
   first and lives on if the rest pays (E). A single end that rests as many years dies alone.
   Recovery resets the count. Apply damage, age the retained foliage and
   add this year's needles. Dead wood bears no needles.
5. **Girth and taper.** Start with a tip radius from the profile. At a fork, sum the daughters' radii raised to Δ
   and take the Δ-th root. The report gives 1.8 to 2.3 for Δ (S). When a branch detaches, transfer its contribution
   once to the parent's scar term. Never count both the branch and its scar. Above breast height (1.3 m) the stem is at
   most the report's reduced Kozak taper (E) drawn through the sum at breast height, and never thinner than the thickest
   limb at or above the place. The pine's exponents are fitted to Laasasenaho's volume function (E), since no Nordic
   taper coefficients are available. Use the sums alone until the tree reaches breast height.
6. **Sag.** Sum the moments of the wood and needles that each shoot carries, about both ends of the shoot. Each living
   side shoot bends by the moment it gained this year, θ = creep · ΔM · ℓ / (E · π r⁴ / 4), on this year's radius. Then
   the wood holds the moment of the shape it has bent to. The same load twice bends once, a load that falls lets the
   shoot spring back, and a limb does not spring back because its own bend has brought its load closer. A shoot never
   bends past straight down or up. Shoots younger than `sag.rightYears` on a growing axis turn `sag.rightPart` of the way
   back to the axis' set angle. Dead wood keeps its shape and moves with the wood it hangs on. The ground is level at the
   stem's foot: a shoot whose end would pass below its own radius turns up until it rests there, and the ground carries
   all that lies beyond a node resting on it. Next year's light grid reads the bent positions.

One-sided needle area is `leaves.areaPerM` for each metre of shoot with needles, plus `leaves.areaPerShoot` for each
shoot (E), independently of sprites. Short shoots hold their needles closer. No
source for it has been found. Since the area does not come from sapwood, the sapwood check below is independent.
Sag reads the needles' fresh mass per square metre of that area, `sag.needleKgM2` (E).

### Crown lifting

On golf courses, in parks and in gardens people cut the lowest branches. Shade alone does not bare the lower stem of
the simulated open pine, whose live crown ratio is 0.99 at 70 years
([part 4](simulator/part-4.md#open-at-the-baseline)). Crown lifting is a tree setting, an entry in the list
of damage:

```jsonc
"damage": [{ "type": "crown_lift", "year": 15, "toM": 2 }]
```

All of these rules are ours (E):

- After that year's growth, every first-order branch attached to the stem below `toM` metres is cut, living or dead,
  with all that grows on it. Old stubs below `toM` go too.
- The cut is at the stem. It leaves no stub and no dead wood. The stem keeps the cut branch's part of its girth as a
  scar, as it does for a broken limb.
- Nothing grows back below the cut in Scots pine. A species that sprouts from old wood needs the reiteration mechanism.
- `toM` is the height of the attachment. A higher limb that hangs below it stays.
- A lift to more than half of the tree's height that year is an error.
- Several lifts are several entries, each with its own year and height.

The four contexts of `check` have no lifts. A lifted tree therefore cannot hide that shading fails to shed low
branches, and the open pine's live crown ratio stays an open question. Lifted trees are recipes, such as a park pine or
a young pine of 6 to 9 m with its lowest branches at 1.5 to 2 m. Their promises include the height of the lowest living
branch.

Tests:

- no branch or stub is attached below `toM` in the year of the lift, and none later on a pine
- the tree is the same as without the lift in every year before it
- the stem is never thinner in the year of the lift than the year before

`--crown-lift 15:2` gives the year and the height to `try` and `sheet`. It is built as a change of its own after the
present work on part 4, and Marcus reviews it on lifted and unlifted trees of the same seeds.

## Species are configuration

There are three levels of configuration. Each holds only what differs from the level above it.

1. **Category.** Which mechanisms are on and how they work together, for one way of growing.
   `packages/trees/profiles/categories/<category>.json`.
2. **Species.** Numbers on top of a category: shoots, angles, light need, years that needles stay, wood stiffness.
   `packages/trees/profiles/<species>.json`.
3. **Tree.** Age, height curve of the site, neighbours over the years, damage and seed. Given when a tree is grown, or
   saved as a recipe.

The categories bundle the report's Hallé-Oldeman growth patterns. A species can change category with age. For example,
horse chestnut starts in Rauh I and moves to Scarrone as an adult. A category is separate from the role of an axis
within a tree, such as leader or short shoot. Branch order alone does not determine that role.

| Category | First species | Mechanisms it needs that the pine does not |
|---|---|---|
| Rauh I | Scots pine, later birch (E), ash (E), young Norway maple | short shoots for birch, terminal flowering in adult Norway maple |
| Massart | Norway spruce | branches that stay flat, branches between the whorls |
| Rauh II | oak, later rowan, aspen (E) | laterals spread along the shoot, new trunks in the crown, second flush |
| Troll | beech, lime, hornbeam | flat axes that rise at their base, shoot tips that die and are replaced by a side bud |
| Scarrone | adult horse chestnut | a flower ends the shoot and two side shoots go on |
| Champagnat-like | goat willow (E), shrubs | a new shoot rises from the bend of a hanging one |
| Attims | juniper (s, family level) | continuous or diffuse growth and branching |

A new species needs only a profile if the simulator already supports its growth rules. A species in a known category
can still need a new mechanism, such as short shoots in birch. To add a mechanism:

1. List the traits from the report and the mechanism for each.
2. Add the missing mechanism as a general rule, off by default.
3. Test that existing profiles give the same trees as before.
4. Enable the rule in the category or species profile that needs it.

The simulator reads resolved settings, never a species ID. Renaming a profile without changing its settings must
leave the grown tree unchanged.

Norway spruce comes second to check whether the same growth loop can produce flat branches and shoots between whorls.

## The profile holds the numbers

This excerpt shows how a profile records sources and optional ranges:

```jsonc
{
  "id": "pinus-sylvestris",
  "category": "rauh-1",
  "inputs": {
    "buds.perWhorl":        { "range": [4, 11], "scope": "whorl", "src": "E" },
    "buds.leaveDeg":        { "value": 47, "range": [40, 55], "sd": 8, "src": "S:Du98" },
    "vigour.lambda":        { "value": 0.595, "range": [0.50, 0.60], "src": "E" },
    "light.min":            { "value": 0.15, "range": [0.10, 0.20], "src": "E" },
    "shedding.yearsToDeath":{ "value": 5, "range": [4, 10], "src": "s:Mä99" },
    "leaves.yearsKept":     { "range": [3, 5], "src": "E" }
  },
  "targets": {
    "liveCrownRatio": [
      { "context": "open", "dbhCm": [30, 60], "reference": { "value": 0.82, "src": "S:De" }, "range": [0.70, 0.95],
        "src": "E", "approved": "2027-01-15" },
      { "context": "stand", "range": [0.20, 0.50], "src": "E" }
    ]
  }
}
```

- **Inputs** are what the tree does each year: how many buds break, at which angle, how long the shoot is. The simulator
  reads them.
- **Targets** are what comes out: crown radius, crown depth, the thickest limb, leaf area. The simulator cannot read
  them. Only the checks and the experiment tool can.

`value` is the default. When present, `range` bounds overrides and experiment settings. With only a range, draw once
per tree from a uniform distribution, using whole numbers for years and counts. A `scope` of `whorl` instead sets
bounds for the bud rule at each whorl. The expected count increases with that year's leader length (Mä97).
`sd` gives the standard deviation of normal variation between branches. The pine's 45 degrees and 5-degree spread
describe the angle at birth, before sag.

`dbhCm` limits a target to trees of a size, by the median diameter at 1.3 m of the trees measured. The lower number is
included, the upper is not. The measured crown length of solitary pines follows the diameter (De), and a free tree
reaches a diameter at half the age of a tree in a stand.

`approved` is the date Marcus approved a target's range. Without it, the range is a proposal that `check` reports and
that blocks nothing. The date in the excerpt is an example.

Two outcomes that steer growth in `whorled.ts` become targets: the crown radius and the cap on a limb's girth.

After merging category and species settings, the loader rejects missing inputs for enabled mechanisms, invalid units,
reversed ranges, out-of-range values and missing source marks. Every S or s mark needs a key in
`packages/trees/profiles/sources.json`. A reference and its proposed tolerance carry separate marks. An input cannot be
marked `approved`, since only targets have pass limits.

## Targets are checked

`bun run grow -- check pine` uses 20 fixed seeds per context, 2001 to 2020. `try` and `recipe` refuse them. Record each tree at ages 40, 70 and 120 in the same
run. Use the same seeds and site curve across contexts. Save the curve, yearly neighbour settings and damage history
with each case. Open ground has no neighbours, a stand has neighbours on all sides, and an edge has them on one side.
Compare a pine released from a stand with one grown in the open throughout. Removing neighbours must not restore dead
whorls. Fix the shade levels and release year before tuning the growth rules. `scripts/grow/contexts.ts` holds them (E).
Neighbours take 0.65 of the light, on an edge from the north half, and a released tree loses them after year 50.

Measure the grown tree before reduction. Except for pooled whorl survival, compute ratios per tree, then take the median
for each age and context. Report the spread and the seeds at both extremes. Record missing measures with a reason.
An empty sample cannot pass. `bun run test` uses five fixed seeds per context at 70 years for a quick check of
invariants. It cannot replace the full run or update its baselines.

The following failures block a commit:

1. A tree violates an invariant, or a measure misses a range with an `approved` date for its age, context and statistic.
   Invariants include finite positions, positive wood radii, a connected tree and no foliage on dead wood.
2. An approved measure changes by more than 5 % relative to its saved median on the same cases. For a zero baseline,
   save an absolute tolerance in the measure's own units. Only Marcus can approve a new baseline.
3. An approved recipe misses its minimum hit count on its fixed evaluation seeds.

Until approval, `check` reports each miss with the reference, proposed range and result. The evidence column
distinguishes published values from the proposed acceptance ranges.

| Measure | Context | Proposed check (E) | Evidence |
|---|---|---|---|
| Crown radius relative to the plot curve | stand | 0.5 to 1.0 | S, P19 fits the 95th percentile, not the median |
| Same ratio | open ground | at least 0.9 | No measured open-grown curve |
| Live crown length divided by height | open ground, DBH 10 to 30 cm | 0.85 to 1 | S, De: mean 0.93, 20 trees |
| Same ratio | open ground, DBH 30 to 60 cm | 0.70 to 0.95 | S, De: mean 0.82, 25 trees |
| Same ratio | open ground, DBH 60 to 100 cm | 0.47 to 0.85 | S, De: mean 0.64, 8 trees of 60 to 80 cm |
| Same ratio | stand | 0.20 to 0.50 | S, 0.30 to 0.48 as means of stands of 42 to 129 years, single trees down to 0.26, sources in [part 4](simulator/part-4.md#live-crown-length). The lower limit is below both |
| Survival of first-order branches by whorl age | stand | compare pooled survival curves | S, Mä97 models survival as `exp(-0.015 × age)` |
| Diameter of the thickest living limb divided by stem diameter just below its whorl, excluding collar and flare | stand | 0.10 to 0.15, report individual values above 1/3 | E, sheet B |
| Same ratio | open ground, edge, after release | no limit, report individual values above 1/3 | E. The thickest low limbs of the [Bålsta](https://commons.wikimedia.org/wiki/File:Beach_pine.jpg) shore pine are about half the stem's diameter in the photograph. No measurement of limb diameters in old open pines was found |
| Angle of old limbs to the local stem at insertion | all | 70 to 90 degrees | E, sheet B |
| One-sided needle area divided by 0.34 m² per cm² | all | compare required sapwood area with total stem section at crown base | S, [Hölttä et al. 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3851740/table/T3) use the ratio as a model input |

Use the quadratic mean of eight horizontal crown radii (P15). Divide by `exp(-1.294 + 0.711 ln d)` metres (P19),
where `d` is diameter at breast height in centimetres. At 30 cm this gives 3.08 m. The equivalent radius from
P19's mean crown area in pure stands is 2.51 m. Neither is an upper bound for every tree. Record edge widths and
compare photographs. The open-ground check cannot detect a crown that is too wide.

For each whorl age, divide the total surviving branches by the total present at birth in the same whorls.
Include whorls that lost every branch. Losing one of six branches means losing 16.7 % in one year, so a 1 to 2 %
annual test on a single whorl cannot work. The reference curve still predicts 47 % survival at age 50. Check its
scope before applying it to shaded whorls below the live crown. Do not add a second random death rate on top of shading.

The one-third ratio also needs a defined scope. With Δ of 2, four equal laterals and an equally thick leader give
each daughter 45 % of the parent diameter. A hard limit at every whorl would contradict that fork geometry.
Before approving the checks, define which whorls count as mature. `check` takes the tree's thickest living limb, and
`lowLimbPart` the thickest in the lower half of the crown. Neither separates a young fork from a mature limb.

The crown base is the lowest whorl with a living limb, not counting stragglers (E). Stragglers are the lowest living
limbs that together hold at most 5 % of the tree's living ends.

The papers print no values for the strength of the shadow, its fall with depth or the shedding threshold. These growth
constants need calibration. Use separate trial seeds in the stand and reserve the evaluation seeds and open-ground
cases for checking. If no setting meets the approved stand targets, part 4 stays open. Show Marcus the closest results
and which measures they miss.

## The last step: from the whole tree to a drawable one

`packages/trees/reduce.ts` plans all three levels together. The proposed pine budgets are 33,000, 6,500 and 3,200
triangles per tree, including wood, collars and cards. For comparison, `pine/full` with seed 1 currently has
39,404, 5,548 and 2,728. Seed 7 has 34,090, 4,890 and 2,574.

What `reduce` decides:

1. **Girth.** A drawn limb keeps the girth it has in the whole tree when the twigs on it are not drawn.
2. **Which wood is drawn.** A branch's reach is how far from its foot the needles it and its descendants carry
   stand; a dead branch counts with half its wood's length. A level draws every branch whose reach is longer than the
   level's reach, and the level's reach is the shortest one whose wood fits the budget left after the cards. Every
   drawn branch's ancestors are drawn. A longer reach draws a subset, so finer levels keep all branches in coarser
   levels with the same attachment points. Choosing by girth instead drew thick bare limbs and left the needles on
   thin wood a metre or more from anything drawn.
3. **Line.** A grown branch has a node every 4 to 10 cm. Before meshing, each drawn line keeps only the nodes needed to
   stay within 2 cm of the grown one, with no span longer than 0.8 m.
4. **Where the cards sit.** Group nearby shoots on the same supporting branch. Place the base of each card on its
   support and aim it towards the group's centre. If a level omits the support, regroup on a retained ancestor or
   keep the support at that level and every finer level. Do not bridge a gap between unrelated branches.
5. **How many cards.** Each sprite states its real size and the one-sided leaf area it represents at that size.
   Scaling both dimensions by a factor of two represents four times the area. Sum the scaled areas across cards.
   At coarser levels keep fewer cards and scale them to represent the same total. A bare tree needs no cards.

Check the actual mesh against the budget after adding supports and joints. If no plan meets the constraints, report
the seed, level, triangle counts by part and unmet constraints. Do not silently drop supports or raise the budget.

What the mesher does for a simulated tree, at every level and without a setting in the preset:

1. **Joints.** At LOD0 a branch with radius at least 1.3 cm gets a collar, as specified for `pine/full`.
   The current `branchCollar` can return no rings, for example at a narrow fork or on a short first segment.
   Part 6 must detect and report such joints. Thinner branches and all branches at coarser levels start on the
   parent's surface and take half of its light there.
2. **Bark.** Along a branch, one repeat of the picture covers the length the picture has in reality. Round it, the number
   of repeats is the nearest whole number, at least one. Where less than one repeat fits round a twig, the picture is made
   smaller in both directions, so it is not stretched.
3. **Normals.** Bark normals follow the surface and run smoothly over the collar. Card normals are blended towards the
   crown's outward direction, with the same blend at every level.

A preset's `skipWhorls` cuts the grown tree before the reduction (`simulator/cut.ts`). The lowest stem nodes that still
carry a branch, living or dead, lose every branch and all that grows on them. The simulator does not run again: the
stem, its girth, its stubs and every other branch stand as they grew, and a cut branch leaves no stub. The crown base is
found again by its rule for what is left. Each level then spends its whole budget on the wood that remains, so a level
can draw branches of the upper crown that it left out of the uncut tree.

The tests of this step run on every simulated species at every level:

- represented leaf area within 5 % of the grown tree's, computed from sprite sizes and final card scales
- every branch attached to its drawn parent, every card base on its support, and every coarse branch present at finer levels
- in the nearest level, an actual collar at every joint at or above the radius limit
- bark stretched at most 1.5 times in one direction against the other, at the foot of every branch
- bark length per repeat within 10 % of the picture's own, where at least one repeat fits round
- all normals of unit length, and bark normals pointing out of the wood
- triangles within the budget

The build prints how much wood length each level omits. Equal leaf area does not guarantee equal visible cover.
Compare silhouettes and the fraction of sky visible through the crown with the same cameras, image size and alpha
cutoff at each level. Include views at 60 to 250 m. Set tolerances from the first approved comparisons.

## The experiment tool

A simulator gives less direct control over looks than a drawn outline. The way to a wanted look is to grow many trees,
measure them and keep the settings that give it. The tool is a script, `scripts/grow.ts`.

```bash
bun run grow -- try pine --age 70 --seeds 100 --vary light.min=0.10..0.20
bun run grow -- recipe pine/edge-south
bun run grow -- sheet pine/edge-south --count 12
```

`try` and `sheet` run since part 2, and measure and draw branches since part 3. `recipe` and `check` run since part 4,
which also added `--context`, `--neighbours`, `--limb-break` and `--top-break`. `scripts/grow.ts` lists all options.

- **`try`** uses the same trial seeds for each setting and writes one row per tree to `out/grow/<name>/trees.csv`.
  Record the resolved inputs, seed, profile and simulator versions. Compare paired changes as well as medians and spread.
- **`recipe`** grows a saved recipe and prints how many of the trees hit what it promises. It uses trial seeds, and the
  evaluation seeds only with `--judge`.
- **`sheet`** draws trees from a species or the hits of a recipe side by side in one picture, wood and leaf mass seen from
  the side, with the seed under each. It runs in Bun without Unity. Marcus picks seeds from it, and the lab app opens
  those.

The measures are height, stem girth, crown radius in eight directions, live crown ratio, number of living limbs, thickest
limb as a part of the stem, share of limb wood on the heavier half of the crown and which way that half faces, how far
limb tips hang below their foot, leaf area, dead branches and stubs. Before reduction, `sheet` shows estimated foliage from the grown shoots.
Only the rendered comparisons measure sky through the final cards.

Species numbers vary only within the ranges in the profile. Larger differences come from the tree settings: age,
neighbours, light direction and damage. A tree that needs a species number outside its range shows either that the range
is wrong, which needs a source, or that a mechanism is missing.

### What a first trial showed

A trial in December 2026 grew 1,700 crowns with the growth model in `whorled.ts`: `pine/full` with 17 settings and seeds 1
to 100. It took 4 minutes 40 seconds. The measure is the share of living limb wood on the heavier half of the crown, with
the crown cut in half through the stem in the direction that gives the largest share.

| Setting | Heavier half, median | Trees of 100 with at least 75 % |
|---|---|---|
| as it is | 68 % | 9 |
| chance of losing a limb each year 0, 0.03, 0.06 (normally 0.015) | 64, 73, 87 % | 1, 45, 88 |
| outline pulled to one side by 0.2, 0.4, 0.6 (normally 0) | 76, 88, 93 % | 57, 96, 100 |
| outline 0.6 with chance of loss 0.03, 0.06 | 95, 96 % | 98, 95 |
| light need 0.1, 0.4 (normally 0.25) | 67, 73 % | 11, 39 |
| most branches per whorl 4, 10 (normally 7) | 70, 66 % | 22, 11 |
| pace of the limbs' growth 0.5, 1.2 (normally 0.8) | 68, 69 % | 15, 19 |
| crookedness 0.05, 0.3 (normally 0.16) | 69, 67 % | 15, 16 |

The outline, the loss of limbs and the light need steer how one-sided the crown is. Crookedness and pace do not move the
median by more than one percentage point. The simulator has no outline, so there the loss of limbs and the light have to
do the work.

Losing 6 % of the limbs a year also left a thin crown, with 11 living limbs where the normal tree has 30. The limbs that
were left could not grow much thicker or longer. `whorled.ts` has no vigour mechanism, it caps a limb at a third of the
stem's girth, and the outline caps its length.

### Example: a pine with heavy limbs hanging on one side

This is a recipe, not a species. A recipe is a file in `scripts/grow/recipes/` with tree settings and what they promise to
give. This one needs light from one side, vigour, damage and sag by load.

```jsonc
{
  "id": "pine/edge-south",
  "species": "pinus-sylvestris",
  "tree": {
    "age": [90, 140],
    "neighbours": [{ "side": "north", "fromAge": 0, "shade": [0.6, 0.9] }],
    "damage": [{ "type": "limb_break", "side": "north", "age": [20, 40], "count": [2, 4] }]
  },
  "promises": {
    "limbVolumeShare": { "min": 0.75, "side": "south" },
    "thickestLimb": { "side": "south", "minOfStem": 0.20, "minTipBelowFootM": 0.5 }
  },
  "hitRate": { "min": 0.3, "evaluationSeeds": [1001, 1100] },
  "seeds": []
}
```

Count a hit only if the same tree meets all promises. Split live limb wood volume at a vertical east-west plane
through the stem base. Unlike the first trial, this recipe fixes the direction before measuring. At least 75 % of
the volume must lie south of the plane. The thickest living limb must point south, measure at least 20 % of the
stem diameter at its whorl and end at least 0.5 m below its attachment. Measure these on the grown tree.
Ordinary species medians do not apply to a selected form. Structural invariants still apply.

The example proposes at least 30 hits out of 100. Use `try` on other seeds, freeze the settings, then evaluate every
seed from 1001 through 1100 inclusive. Report misses, including trees with no qualifying limb. The `seeds` list
holds examples for the lab only. Once approved, the fixed set checks for regressions. It does not establish a 30 %
success rate for unseen seeds.

The report describes a method that finds settings by itself, simulated annealing against a measured tree (Stava et al.
2014). The paper used 7,500 rounds of eight trees. At one second a tree that is 17 hours on one core. It is worth building
when there are measured trees to aim at.

## Better evidence

The inputs and targets in the profiles show which numbers are missing or are only estimates. That list decides what to
look for. Estimates are enough to start building, since a better number only changes the profile.

| Missing | What it is for | Where to look |
|---|---|---|
| Branch numbers, girths and death in Scots pine, beyond the few values in the report | the whorls | Mäkinen & Colin 1998 and 1999, Can. J. For. Res. The report rates these and Hasenauer as the papers most worth fetching |
| Crown radius of trees grown in the open | targets for open ground | Hasenauer 1997, behind a paywall |
| Height over age on Swedish sites, species other than pine | the leader's shoot, an input for every species | site-index curves from Skogforsk and SLU. The pine has Hägglund's from 1974, for stands up to 120 years at breast height |
| Height, stem diameter and lean of open-grown Scots pines by age | a check of the girth, the lean, trees older than 120 years | measured park and pasture trees |
| Stem diameters along Nordic pines | the taper | the taper coefficients in Laasasenaho 1982 |
| Length and girth of branches by order | whether the crown is dense enough | scanned trees, below |
| Needles on a shoot | leaf area per card | [27 pine and spruce shoots in 3D](https://data.mendeley.com/datasets/h39f9t7fjg/2), CC BY 4.0 |

Three scan datasets for estimating branch density, listed as CC BY 4.0 in December 2026:

- [Laser-scanned crowns of single Scots pines](https://zenodo.org/record/5783404) in boreal stands with thinning
  treatments, 6.9 GB of points. The page lists no branch sizes. They have to be measured from the points.
- [Wytham Woods, 876 trees](https://zenodo.org/record/7307956) with cylinder models of stem and branches, 42.8 GB. The
  page does not name the species.
- [Plots from five campaigns in Europe](https://zenodo.org/records/18670608), one of them in Norway, with pine, spruce
  and oak among the species. It gives height and stem diameter per tree, not branches.

All three datasets cover forest trees. Check which branch diameters each scan resolves before comparing counts by
order. A missing twig may be hidden from the scanner. Keep scans outside the repo and record the source key and
minimum detectable diameter with the measurements.

The report has no Swedish measurements of open-grown trees. A scaled photograph gives projected width and apparent
angles only. For each pine, record height, diameter at 1.3 m, crown base and eight horizontal crown radii in the field.
Photograph it from known directions for comparison. Mark the first ten pines as our own sample, not a national range.

## Build order for the pine

Marcus reviews each part close up beside photographs and approves it before the next begins. From part 2 onwards,
run the experiment tool first. Until `reduce` exists, a temporary viewer draws a limited number of branches.
This limits drawing only. Judge part 3 on young trees and isolated whorls. Nothing is shed until part 4, so an older
tree keeps every branch it has grown. Start full-age crown trials in part 4.

| Part | What is built | What Marcus sees |
|---|---|---|
| 1. Foot | profile format and loader; the numbers for the foot, which exists in `foot.ts` | the foot before and after, beside photographs: first the numbers move and the foot stays the same, then its shape is adjusted |
| 2. Stem | tree settings, yearly height, stem form, lean; `try` and `sheet` | bare stems at 20, 70 and 140 years, with a girth that follows the height |
| 3. Whorls and buds | shoots, buds, shoot ends, needle cohorts, girth | young whorls, insertion angles and branch counts by leader length |
| 4. Light and shedding | shadow grid, neighbours, vigour, leaf area, death, dead wood, damage, scars; `check` and `recipe` | 12 pines per context and matched trees before and after release |
| 5. Sag | bending by load inside the yearly loop | limbs at 20, 70 and 140 years; the one-sided pine of the example |
| 6. Reduction | `reduce.ts`, sprites that state their leaf area, joints, bark and normals for simulated trees | finished pines in the lab app at every level of detail |

Part 4 also removed the generator's two sources of dead stubs, `deadStubs` in `whorled.ts` and `stubs` in
`generator.ts`. They drew straight stubs up to 1.1 m long on the lower stem, where the report gives 0.02-0.15 m
([part 1's review](simulator/part-1.md#stubs-on-the-lower-stem)).

Norway spruce follows, then oak. Each gets its own list of parts, with the mechanisms its category adds, for Marcus to
approve when the pine is finished.

Save baselines only for measures the part can produce. Revisit stem girth after part 3 and crown measures after
part 5, when sag changes light. With sag the example recipe hits 1 of trial seeds 1 to 100, so it cannot yet become a
regression check.

### What happens to the present code

- `whorled.ts` is the source for the shadow grid, the yearly loop and the shedding. Its outline, its cap on a limb's girth
  and its ties to the needle picture are not carried over.
- The simulator's modules go in `packages/trees/simulator/`. They follow the package's rule of no dependencies and no
  Node or DOM APIs.
- Present presets may be improved along the way, the ones golf-map uses included. Part 1 changes the foot of the pine
  presets. The commit names the presets it changes and says what changes for golf-map.
- A simulated tree gets a new preset name.
- A laid-out tree ([tree-layout.md](tree-layout.md)) has its main limbs written down by hand and grows the rest with
  `whorled.ts`'s shadow grid and shoot rules. It is outside the simulator and its build order.
- An old preset is removed only when Marcus has approved its replacement, and the commit says what changes for golf-map.

## Risks

- **The growth constants may take long to find.** Part 4 sets them by trial, and it is the part whose length is hardest to
  foresee.
- **λ is sensitive.** The examples in the paper that the vigour rule comes from
  ([Palubicki et al. 2009](https://algorithmicbotany.org/papers/selforg.sig2009.small.pdf)) run from 0.46, a
  bush, to 0.54, a tree with one trunk. The experiment tool has to show the result for each step of 0.01.
- **The pine may look too thin within budget.** Try denser sprites with updated leaf areas. Any change to the budget
  needs approval. Do not change growth to fit the mesh.
- **The Godot and glTF exports have not been checked for normals.** Part 6 includes that check.

## What approval covers

1. Mechanisms are code. Category, species and the single tree are configuration.
2. Inputs and targets are kept apart. The crown's size is never fed in. The height curve of the site is.
3. Invariants, approved ranges, baseline tolerances and approved recipe hit counts block commits. Source marks alone do not.
4. The pine is built in the six parts above. Spruce comes second and oak third, each with its own list to approve.
5. The pine's first budgets are 33,000, 6,500 and 3,200 triangles.
6. The present presets may be improved before their replacements are approved, and each such commit says what changes
   for golf-map.

Approval does not cover the numeric pass limits. Part 4 proposes a rule for the crown base and shade levels for a stand
and a forest edge, both E. Which whorls count as mature is still open.
