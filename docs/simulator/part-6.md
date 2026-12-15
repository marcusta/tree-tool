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
