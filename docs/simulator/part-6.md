# Part 6: the reduction

Commit `cecd5c8` on branch `simulator/part-6`, from part 5 as Marcus approved it (`6826b15`). Simulator version 7, profile hash
`218ff03479af881b`: part 6 changes no growth rule.

The new preset `pine/grown` draws the pine the simulator grows: `pinus-sylvestris`, 70 years, Hägglund 1974 pine curve,
site index 24, natural regeneration, in the open. Every other preset builds the same geometry as before; the one
difference is the new field `TreeMesh.missedCollars` on `pine/young` and `pine/full` (below). golf-map's trees therefore
do not change until it uses `pine/grown`.

## What the reduction does

`packages/trees/reduce.ts` is new. It takes a `GrownTree` and decides, for each level of detail, which branches are
drawn and where the cards go. `generator.ts` meshes what it chooses (`simulatedCrown`, `meshSimulated`). The design is
"The last step" in [../tree-simulator.md](../tree-simulator.md).

1. **Reach.** For each grown branch, the reach is how far from its foot the needles on it and on its descendants
   stand. A branch with no needles counts with half its wood's length (`DEAD_SHARE`).
2. **Which wood is drawn.** A level draws every branch whose reach is longer than the level's reach, where the branch it
   grows on is drawn and the level has tube sides for its class (limb on the stem, side branch, twig under 1.1 cm). The
   level's reach is the shortest whose wood fits the triangle budget left after the cards. A longer reach draws a
   subset, so each finer level holds every branch of the coarser ones.
3. **Line.** A grown branch has a node every 3.5 to 10.5 cm (p10 to p90). A drawn line keeps the nodes it needs to stay
   within 2 cm of the grown line (`LINE_TOLERANCE_M`), with no span over 0.8 m (`LINE_SPAN_M`).
4. **Cards.** Each needled shoot goes to the nearest drawn wood that carries it. Shoots on the same wood in the same
   cell of the level's card size (`cardM`: 0.7, 1.6 and 2.6 m) form a group. A group's area is cut into cards of about
   the mean card area, by angle round the support. Each card's foot is on its support, and the card aims at its shoots'
   centre. Its length is `sizeM · √(area / leafAreaM2)` of the sprite it draws.
5. **Sprites.** A pine sprite states `sizeM` (0.55 m) and the one-sided needle area it shows at that size
   (`leafAreaM2`, 0.107 to 0.273 m²). I set these numbers in `species.json`; they are Astra's to check against the pictures.
6. **Budget.** A level that does not fit is reported in `TreeBuild.notes`, never cut.
7. **Collars.** LOD0 gives a collar to every drawn branch with a foot radius of 1.3 cm or more. Where `branchCollar`
   finds no room on the parent, the branch starts on the parent's surface, the mesh counts it in `missedCollars` and the
   build reports it.

`bun run package -- pine/grown` prints each level's reach, branches, metres of wood drawn and left out, cards and needle
area.

## Commands

```
bun test packages/trees/reduce.test.ts
bun run package -- pine/grown --seed 1 --out out
bun run lab:refresh -- --out treelab/Builds/TreeLab      then quit and start the app: a running app keeps the old generator
treegen show pine/grown --seed 1 --views form-front,form-a45,far-lod0-d120,far-lod2-d120,close-fork
```

## Numbers

Triangles per level against the budgets 33,000, 6,500 and 3,200. Needle area in m², equal to the grown tree's at every
level to 10⁻¹¹.

| Seed | Height | Generate | LOD0 | LOD1 | LOD2 | Needle area | LOD0 reach | LOD0 branches | LOD0 cards | Missed collars |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 19.74 m | 3.5 s | 32,772 | 6,456 | 3,168 | 300.6 | 0.79 m | 555 | 2,160 | 81 |
| 3 | 20.14 m | 2.5 s | 32,732 | 6,398 | 3,192 | 217.1 | 0.42 m | 816 | 1,732 | 44 |
| 7 | 18.64 m | 3.2 s | 32,564 | 6,478 | 2,752 | 375.8 | 1.17 m | 391 | 2,565 | 81 |
| 11 | 21.33 m | 1.7 s | 32,712 | 6,472 | 3,166 | 237.0 | 0.39 m | 869 | 1,790 | 43 |

Seed 1 by level:

| Level | Wood triangles | Card triangles | Reach | Branches | Wood drawn | Wood left out | Cards |
|---|---|---|---|---|---|---|---|
| LOD0 | 24,132 | 8,640 | 0.79 m | 555 | 816 m | 3,000 m | 2,160 |
| LOD1 | 5,470 | 986 | 1.84 m | 120 | 300 m | 3,516 m | 493 |
| LOD2 | 2,828 | 340 | 1.84 m | 39 | 145 m | 3,672 m | 170 |

LOD2 has no tube sides for side branches, so it draws fewer branches than LOD1 at the same reach.

## Pictures

Seed 1, LOD0: [front](part-6/seed1-front.jpg), [45 degrees](part-6/seed1-a45.jpg), [stem and forks](part-6/seed1-close-fork.jpg).
Seed 1 at 120 m: [LOD0](part-6/seed1-far-lod0.jpg), [LOD2](part-6/seed1-far-lod2.jpg).
Seeds 3 and 7, LOD0: [seed 3](part-6/seed3-front.jpg), [seed 7](part-6/seed7-front.jpg).
The same seed-1 tree as the simulator grows it: [part 5, open](part-5/open.jpg).

The drawn tree has the grown tree's shape: green crown from 14 to 19 m, the dead middle, the living low limbs that rest
on the ground, crown width 12.1 m. The green reads sparser than on the part-5 sheet, although the needle area is the same.

The `form` and `close` views force LOD0. `far-lod2-d120` shows LOD2; no view shows LOD1 up close.

## Tests

`reduce.test.ts`, on `pine/grown` seed 1:

- a drawn branch's parent is drawn, and a longer reach draws a subset
- no needled shoot is further than the reach from drawn wood
- each level is within its budget, and no level is reported over it
- every level's cards hold the grown needle area, and each card holds what its sprite shows at its length
- every card's foot lies on its support's centre line, and that support is drawn
- each finer level's reach is no longer than the coarser one's
- a simplified line keeps its ends and stays within 2 cm of every grown node
- normals have unit length, and stem bark normals between 2 and 6 m point out of the stem

## Open

For Astra:

1. **Sparse look.** The cards hold the right area but the crown looks thinner than the sheet. Check the sprites'
   `leafAreaM2` against the pictures, the card size per level and the aim of the cards. A seed and a picture of a
   place where it is worst would help me see whether the grouping is at fault.
2. **Bark at true scale.** `pine/grown` uses the NatureManufacture trunk picture, which does not tile. The mesher
   already lays a tiling bark at true scale (`bark.tileM`, a whole number of repeats round, square tiles on thin
   wood). The pine needs a tiling bark picture of our own. The design's bark tests (stretch at most 1.5 at a branch's
   foot, repeat length within 10 %) wait for it.
3. **Missed collars.** 43 to 81 branches per tree at LOD0 have the girth for a collar and get none: near-equal forks
   and branches whose first span is short. They start on the parent's surface.
4. **LOD1 view.** A view at a distance where LOD1 shows.

For me, after Astra:

5. **Stubs.** The grown tree's stubs of shed branches are not drawn.
6. **Time.** Generation takes 1.7 to 3.5 s per tree, against well under a second for `pine/full`. 50 grown pines built
   one after another take about 2.5 minutes.

## Astra's review of the reduction

I used `pine/grown` at 70 years on open ground, starting at `e99240e`. I kept the growth profile,
shoot groups, wood selection, simplification and triangle limits. The mesher now draws fuller sprays and
closes short forks. **Seed 17 still loses much of its silhouette at LOD2.**

### Photographs and matched views

I compared mature open-grown Scots pines. The photographs give no reliable age, so I cannot confirm
that either tree is 70. Both links lead to the original photographs. The pictures here are TreeLab renders.
The cameras match within each row. The original form camera crops the leader on these tall trees.
Use the 45 m view to judge the whole tree.

| Reference and feature | Before | After |
| --- | --- | --- |
| [Ardre, Gotland](https://commons.wikimedia.org/wiki/File:Kiefer-Ardre-Gotland-2010_01.jpg), seed 1, whole crown | ![Before at 45 m](part-6/before-1-mid-lod0-d45.jpg) | ![After at 45 m](part-6/after-1-mid-lod0-d45.jpg) |
| [Ardre](https://commons.wikimedia.org/wiki/File:Kiefer-Ardre-Gotland-2010_01.jpg), seed 1, upper fans | ![Upper crown before](part-6/before-1-detail-crown.jpg) | ![Upper crown after](part-6/after-1-detail-crown.jpg) |
| [Glen Quoich](https://commons.wikimedia.org/wiki/File:Pinus_sylvestris_GlenQuoich.jpg), seed 1, low limb | ![Lower limb before](part-6/before-1-detail-limb.jpg) | ![Lower limb after](part-6/after-1-detail-limb.jpg) |
| Seed 1, fork at 2.54 m | ![Fork before](part-6/before-1-detail-joint.jpg) | ![Fork after](part-6/after-1-detail-joint.jpg) |
| Seed 1, bark | ![Bark before](part-6/before-1-close-fork.jpg) | ![Bark after](part-6/after-1-close-fork.jpg) |

The Ardre pine has air between broad fans, with adjacent shoots overlapping within each fan.
On seed 1 the isolated dark brushes now form connected groups across more of the upper limbs.
The lower limb at Glen Quoich carries a deeper band of green. The large bare middle on seed 1
already exists on the [part 5 sheet](part-5/open.jpg), particularly around 12 m. Filling it with
cards from another limb would misrepresent the tree. Some individual sprays still appear detached
against the sky on the left in the upper view. A card's base can lie on the grown centre line while
the drawn wood takes a shorter path. Check those two paths before moving any shoots between groups.

### Sprites, aim and roll

I adapted the courtyard pine's four needle pairs and tuft builder from `layout/proof`.
The hand-laid limbs belong to that photograph and would replace the simulator's tree.
The [new atlas](../../packages/trees/atlas/pine-grown/pine.png) uses five cohorts, 540 pairs per metre
of current shoot before thinning, and the existing `TUFTS.pine` retention curve. This is a rendering
estimate between the courtyard trial (250) and the library atlas (2,100). The six live sprites cover
15% to 28% of their rectangles by alpha. I measured the alpha-weighted centre relative to each base.
The mesher turns the in-plane axes so this centre points at the shoots. For `spray` the correction is
about 28°. I increased the random roll limit from 0.5 to 1.25 radians so fewer horizontal cards show
only an edge from the ground.

I used two needles per pair, 50 mm long as in the source images and 1.5 mm wide
([Kwantlen Polytechnic University](https://plantdatabase.kpu.ca/PlantPrint/pisy)).
The projected rectangle estimate is 0.00015 m² per pair before overlap. It ignores taper, twisting
and the small share of dry needles in living sprites. The old areas implied 711 to 1,822 pairs,
where the library manifest lists 740 to 1,253. The new counts come from
`bun scripts/textures/grown-pine.ts`, texture seed 1. The source pairs are local to the model library.
The finished maps ship with this branch.

| Sprite | Old area at 0.55 m | New pairs at 0.47 m | New area, m² | Centroid angle, radians |
| --- | ---: | ---: | ---: | ---: |
| tuft-wide | 0.2733 | 624 | 0.09360 | -0.204 |
| fan | 0.1128 | 395 | 0.05925 | -0.132 |
| spire | 0.1784 | 293 | 0.04395 | 0.018 |
| twig-a | 0.2029 | 380 | 0.05700 | 0.385 |
| twig-b | 0.1066 | 409 | 0.06135 | 0.102 |
| spray | 0.2230 | 484 | 0.07260 | -0.485 |

I changed `cardM` from 0.7 / 1.6 / 2.6 to 0.85 / 1.85 / 2.7 m. The smaller area per sprite would
otherwise spend more triangles on cards. Seed 1 keeps 2,162 cards at LOD0 against 2,160 originally.
A trial at 2.25 m for LOD2 gained only 1,281 silhouette pixels on seed 17 while losing 17,472 on seed 1
and 13,150 on seed 29. I kept 2.7 m.

### Bark and joints

`pine/grown` uses the CC0 lower Scots pine bark by Marcus Andersson. The source prompt in
[the model manifest](https://github.com/marcusta/tree-tool-models/blob/d657def/models/pine/pine.json)
describes 70 cm across. I used `bark.set = lower` and `bark.tileM = 0.7`. The lab copies the
[preset maps](../../packages/trees/atlas/pine-grown/) beside its generator. The separate lower maps
were untracked in the local library. A thin branch now shortens the repeat along its length with its
girth once a single tile exceeds the circumference. Claude can add the stretch (≤ 1.5) and repeat
length (within 10%) checks. The upper branches still use the same grey-brown tile as the stem.
The lab has its own preset maps. The export writers still use their existing material sources,
including the NatureManufacture references in the Unity package.

A wide projected collar remains the first choice. At a near-equal fork, projection onto a rapidly
tapering parent left a hole on seed 1 at 2.54 m. The fallback now closes the heel inside the parent,
widens the base by at most 12% and tapers back over at most 2.4 radii or 78% of the first span.
These are mesh estimates. A child attached to the parent's final ring also gets this collar.
On seed 1 at 14.55 m such a child had no mount, so the old counter could miss it.
The new test checks the ring spans of drawn branches as well as `missedCollars`.

### Budgets and remaining LOD differences

Seeds 17 and 29 add a sparse tree and an asymmetric tree. All six fit 33,000 / 6,500 / 3,200 triangles.
Each area is the same at all three levels to the precision shown. Counts exclude the shadow mesh.

| Seed | LOD0 | LOD1 | LOD2 | Cards by level | Needle m² | LOD0 branches ≥ 13 mm radius | Missed |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| 1 | 32,798 | 6,500 | 3,172 | 2162 / 518 / 212 | 300.6 | 223 | 0 |
| 3 | 32,454 | 6,446 | 3,200 | 1668 / 357 / 150 | 217.1 | 141 | 0 |
| 7 | 31,647 | 6,462 | 2,756 | 2416 / 651 / 270 | 375.8 | 235 | 0 |
| 11 | 32,915 | 6,486 | 3,144 | 1742 / 364 / 164 | 237.0 | 138 | 0 |
| 17 | 31,989 | 6,484 | 2,816 | 1033 / 263 / 110 | 111.4 | 289 | 0 |
| 29 | 32,407 | 6,450 | 3,144 | 1599 / 365 / 148 | 200.6 | 155 | 0 |

I counted pixels with green channel below 160 of 255 in the top 80% of each 1200 × 1450 PNG.
This measures wood and foliage against sky, excluding the ground. It is sensitive to lighting.
Click a view to inspect its full resolution.

| Seed and stage | LOD0 at 45 m | LOD1 at 45 m | LOD2 at 45 m |
| --- | --- | --- | --- |
| 1 before | ![1 before LOD0](part-6/before-1-mid-lod0-d45.jpg) 101144 | ![1 before LOD1](part-6/before-1-mid-lod1-d45.jpg) 87232 | ![1 before LOD2](part-6/before-1-mid-lod2-d45.jpg) 78032 |
| 1 after | ![1 after LOD0](part-6/after-1-mid-lod0-d45.jpg) 147740 | ![1 after LOD1](part-6/after-1-mid-lod1-d45.jpg) 152874 | ![1 after LOD2](part-6/after-1-mid-lod2-d45.jpg) 151016 |
| 17 before | ![17 before LOD0](part-6/before-17-mid-lod0-d45.jpg) 79178 | ![17 before LOD1](part-6/before-17-mid-lod1-d45.jpg) 67689 | ![17 before LOD2](part-6/before-17-mid-lod2-d45.jpg) 47588 |
| 17 after | ![17 after LOD0](part-6/after-17-mid-lod0-d45.jpg) 99468 | ![17 after LOD1](part-6/after-17-mid-lod1-d45.jpg) 98955 | ![17 after LOD2](part-6/after-17-mid-lod2-d45.jpg) 70072 |
| 29 before | ![29 before LOD0](part-6/before-29-mid-lod0-d45.jpg) 76441 | ![29 before LOD1](part-6/before-29-mid-lod1-d45.jpg) 64938 | ![29 before LOD2](part-6/before-29-mid-lod2-d45.jpg) 56780 |
| 29 after | ![29 after LOD0](part-6/after-29-mid-lod0-d45.jpg) 111142 | ![29 after LOD1](part-6/after-29-mid-lod1-d45.jpg) 112661 | ![29 after LOD2](part-6/after-29-mid-lod2-d45.jpg) 116328 |

**For Claude.** On seed 17 the low left sweep and the middle fan contract between LOD1 and LOD2.
Silhouette coverage falls 29% despite unchanged area. Below 5 m, 70 cards on 63 distinct base positions
become 20 on 16. Between 5 and 10 m the counts fall from 43 on 37 positions to 11 on 9. LOD2 carries
only 43 branches against 161 at LOD1. Please inspect where the omitted side branches' shoots land on
their ancestors. The missing bare branches also contribute to the difference. I left the grouping
and wood selection rules unchanged.

| Seed 1 | Before | After |
| --- | --- | --- |
| form-front | ![Before form-front](part-6/before-1-form-front.jpg) | ![After form-front](part-6/after-1-form-front.jpg) |
| form-a45 | ![Before form-a45](part-6/before-1-form-a45.jpg) | ![After form-a45](part-6/after-1-form-a45.jpg) |
| far-lod0-d120 | ![Before far-lod0-d120](part-6/before-1-far-lod0-d120.jpg) | ![After far-lod0-d120](part-6/after-1-far-lod0-d120.jpg) |
| far-lod2-d120 | ![Before far-lod2-d120](part-6/before-1-far-lod2-d120.jpg) | ![After far-lod2-d120](part-6/after-1-far-lod2-d120.jpg) |

### Reproduction

I built TreeLab once and used port 5286. I added the same camera definitions to a temporary copy
of `e99240e` to capture the baseline. I refreshed the generator, quit the player and restarted it for
each comparison. The reply for `mid-lod1-d45` reports `lod: 1`.

```bash
export TREE_LAB_PORT=5286
app=treelab/Builds/TreeLab
bun run lab:refresh -- --out "$app"
"$app/treegen" quit
"$app/treegen" status --headless
for n in 1 17 29; do
  "$app/treegen" show pine/grown --seed "$n" --still --out "out/review-$n" \
    --views form-front,form-a45,mid-lod0-d45,mid-lod1-d45,mid-lod2-d45,far-lod0-d120,far-lod2-d120,close-fork,detail-joint,detail-crown,detail-limb
done
for n in 1 3 7 11 17 29; do
  bun run package -- pine/grown --seed "$n" --out out
done
```

### Review checks

`bun run typecheck`, `bun run test` (227 passed), `bun run build` and
`bun test ./scripts --timeout 60000` (81 passed) succeeded. The seed 1 package reports
748 / 325 / 150 m of drawn branch wood at reaches of 0.86 / 1.74 / 1.74 m.
The final TreeLab run reproduced the triangle counts and all nine 45 m silhouette counts.
I did not import the package into Unity or change the export writers.
