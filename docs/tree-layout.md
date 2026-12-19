# Laid-out trees

The layouts are `pine/balsta`, `pine/park`, `pine/courtyard` and `pine/windswept`.

A laid-out tree has its big wood written down as data: the stem, the main limbs and their forks. A person or an agent
writes it from a photograph. The generator grows the rest by rule: side shoots, needles, girth, shedding in shade,
collars and bark. The simulator ([tree-simulator.md](tree-simulator.md)) grows a whole tree from buds and light, and in
part 4 its old pines do not yet get the few heavy limbs of a real one. A layout fixes those limbs by hand and keeps the
rules for everything finer than them.

In the simulator's terms a layout is the configuration of one single tree. It adds no species and no mechanism. It
deliberately takes the main architecture out of the simulator's hands for that tree. The simulator's growth rules,
profiles and pass limits are unchanged, and no simulated preset reads a layout.

## The file

One file per tree, `packages/trees/layouts/<name>.json`, listed in `packages/trees/layouts/index.ts`. A preset names it
with `layoutFile`: `"balsta": {"layoutFile": "pine-balsta"}` in `species.json`. Every number is one a person can read
off a photograph and change by hand.

| Field | What |
|---|---|
| `format` | The format's version, now 1 (`LAYOUT_FORMAT`). |
| `name`, `species`, `preset` | The file's own name, and the species and preset whose bark, needles, foot and levels of detail the tree takes. |
| `about`, `source` | What the tree is, and a link to the photograph. A photograph whose licence does not allow passing it on stays outside the repo: `source` links to it. |
| `stem` | `heightM`, `dbhCm` (diameter at 1.3 m), `leanDeg`, `leanAzimuthDeg`. The stem keeps the preset's taper. |
| `limbs[]` | Each limb: `id`, `atM` (height of its foot), `azimuthDeg` (0 = +x, 90 = +y), `leaveDeg`, `midDeg`, `tipDeg` (degrees from straight up: 90 is level, over 90 points down), `lengthM` (from the bark to the tip), `baseCm` (diameter outside the collar), and optional `dead`, `leafFrom` (where needled shoots begin, as a part of its length; 0.4 by default), `spreadM` (how far its longest side shoots reach) and `forks`. |
| `forks[]` | As a limb, with `at` (where it leaves its parent, as a part of the parent's length) and `azimuthDeg` relative to the parent's own direction there. A fork can have forks. |

The angle along a limb is a curve through `leaveDeg`, `midDeg` and `tipDeg`. A slow bend of a few metres, scaled by the
preset's `whorled.crooked`, keeps a limb from being straight.

## How it grows

`growLayout` in `packages/trees/layout.ts`, in this order:

1. Each limb and fork gets its centre line from its numbers. A limb starts on the stem's axis and runs out through the
   bark.
2. Side shoots grow along its needled part, on alternating sides, and a second one at a third of the points. Their own
   side shoots grow at three in four points past the first quarter. Each shoot turns towards the preset's set angle (`whorled.setDeg`). The
   bare part gets a few short dead stubs, and a dead limb gets more.
3. Shedding: a grown shoot whose end sees less sky than `whorled.lightNeed` dies, in three rounds. One in four stays as
   a short dead stub, the rest fall. The sky comes from the shadow grid of `whorled.ts`.
4. Girth: the pipe model from the tips inward (`whorled.pipe`). Each given limb and fork is then scaled to the diameter
   it was given, and its shoots with it.
5. The result has the shape of a grown whorled crown. The generator makes the stem rings, collars, bark and needle
   cards from it as it does for `pine/full`.

Every limb and fork has its own random stream, from its id and the tree's seed. So an edit to one limb moves no other
limb's centre line, foot, tip or foot diameter. It can change the shoots of limbs below it, because their light changes,
and with them their girth further out. Shade falls downwards only, so limbs above it stay exactly the same.
`packages/trees/layout.test.ts` checks both.

Each branch of the result carries the id of its axis (`LayoutCrown.ids`). A grown shoot's id begins with the id of the
limb it grows on, so an editor that picks a branch finds the limb to change.

## The checks

The generator does not correct a layout. It lists what it finds in `Skeleton.notes`. A fault is something a tree
cannot be; a note is worth a look.

| Finding | Kind |
|---|---|
| An id used twice | fault |
| A limb's foot off the stem | fault |
| A limb thicker than the stem where it leaves it | fault |
| A limb thicker than a third of the stem | note |
| A fork thicker than its parent where it leaves it | fault |
| A fork that leaves inside its parent's collar | note |
| The living limbs above a height need more wood than the stem has there, by the pipe model with `whorled.pipe` | fault |
| Two limbs or forks within 2 cm of each other, away from where they meet | fault |
| A living limb whose needles see under 15% of the sky on average (E) | note |

The lab does not show the findings yet.

## The first tree: the Bålsta pine

`pine/balsta` (`layouts/pine-balsta.json`) is an old shore pine laid out by eye from
[this photograph](https://commons.wikimedia.org/wiki/File:Beach_pine.jpg). Three heavy limbs leave the stem between
2.4 and 3.6 m and reach about 9 m out over the water (azimuth 0). The photograph shows the stem up to about 7 m, so the
upper crown and the height of 17 m are guesses. It has 19 limbs and 2 forks.

Seed 1, against `pine/full` seed 1:

| | `pine/balsta` | `pine/full` |
|---|---|---|
| Limbs | 19 | 35 |
| Side branches | 85 | 67 |
| Twigs | 626 | 746 |
| Needle cards | 3041 | 3496 |
| Triangles, LOD0 / LOD1 / LOD2 | 39,116 / 5,502 / 2,568 | 39,164 / 5,456 / 2,680 |

Its checks give no faults. They note that the three low limbs are 38 to 47% of the stem's diameter, which the
photograph shows.

```sh
bun test packages/trees/layout.test.ts
bun run lab:refresh
treelab/Builds/TreeLab/treegen show pine/balsta --seed 1 --views form-front,form-side
```

## The second tree: the park pine

`pine/park` (`layouts/pine-park.json`) is an old open-grown pine in a park, laid out by eye from a winter photograph
Marcus sent. The photograph has no licence that lets it into the repo. Its crown is dense and rounded from about 5.7 m
to 15 m, over a bare stem with a diameter of about 70 cm. It reaches about 5.7 m out on the photograph's right side
(azimuth 180) and 3.8 m on its left.

The crown's edge was read from the photograph at seven heights on each side, at 50 pixels per metre. Each limb's
length puts its tip 0.5 m inside that edge, where its side shoots take over. The limbs follow each other at 0.27 to
0.33 m, turning by 137.5 degrees. Low limbs leave at 76 degrees from straight up and droop at the tip; the top ones rise
at 46 degrees. Limbs longer than 5.2 m get one fork. It has 33 living limbs, 2 dead stubs and 1 fork.

Seed 1, against `pine/full` seed 1:

| | `pine/park` | `pine/full` |
|---|---|---|
| Limbs | 35 | 35 |
| Side branches | 47 | 67 |
| Twigs | 571 | 746 |
| Needle cards | 3902 | 3496 |
| Triangles, LOD0 / LOD1 / LOD2 | 43,668 / 6,124 / 3,400 | 39,164 / 5,456 / 2,680 |

Its checks give no faults and no notes for seeds 1 to 3.

In the lab, `form-side` shows azimuth 0 on the left and 180 on the right.

```sh
treelab/Builds/TreeLab/treegen show pine/park --seed 1 --views form-side,form-front
```

## The courtyard pine

The [courtyard layout](../packages/trees/layouts/pine-courtyard.json) follows the outline of a single winter photograph.
It assigns the low fans on both sides to the pine. The lowest limb starts at 1.17 m. The 13.8 m stem, 64 cm DBH
and depth of the crown are estimates (E). The layout specifies 41 limbs, 81 forks on those limbs and 7 further forks.

```sh
treelab/Builds/TreeLab/treegen show pine/courtyard --seed 1 --views bare-side,scale-bare,form-side,form-front,form-a45,close-under-up --still
```

[Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/scots-pine)
describes paired needles on short shoots. [Pensa and Jalkanen](https://www.silvafennica.fi/article/654) found
mean needle ages of 3.0 years in Finland and 2.1 years in Estonia. The layout has no annual shoot boundaries.
It uses distance as a proxy (E). On a short shoot the full length can carry cards. On a longer shoot the outer
0.83 m can carry them, with nominal spacing of 0.06 m before tree scaling. Each card depicts a spray.

### Crown spacing

The previous layout put 43 limbs on the stem above 7 m. The revised layout keeps 18 there.
For example, the limb `crook` now carries `high-window` and `high-cross` at 35 and 57 percent of its length.
The fork `high-window` carries a further fork, `high-window-1`. The generator grows up to two orders of
side shoots on each specified axis. On most long limbs live side shoots now start halfway out.
The layout sets the diameter at each branch base. The generator tapers the wood according to the shoots it carries.

Both runs used seed 1 and the local needle preview below. The inner count uses card origins within 1.5 m
of the vertical axis through the foot and below 11 m, in skeleton coordinates.

| Measure | Previous layout | Revised layout |
|---|---:|---:|
| Limbs attached to stem | 75 | 41 |
| Median base diameter of limbs above 7 m | 4.78 cm | 9.60 cm |
| Specified secondary / tertiary branches | 67 / 0 | 81 / 7 |
| Height including needles | 14.66 m | 14.56 m |
| Twigs | 2,387 | 2,230 |
| Needle cards | 15,127 | 14,373 |
| Inner cards | 117 | 13 |
| LOD0 triangles | 162,406 | 141,518 |

Seeds 1 to 3 give no layout faults or notes. The side view shows the longer stretches of bare wood.
The left fan still projects in a fairly straight line. The front view has less separation between layers.
Wood alone costs 84,026 triangles at LOD0, above the 33,000 target.

### Local needle preview

The lab loads one atlas per species. To compare the courtyard pine with different needles, run a second player
with its own pine folder. The commands below assume macOS, a current TreeLab build and a sibling
`tree-tool-models` checkout with the four pine bundle pictures. Start the player once, then run the last command
when its window opens.

```sh
bun scripts/textures/courtyard.ts
open -n treelab/Builds/TreeLab/TreeLab.app --args -treelab-port 5297 -treelab-textures "$PWD/out/courtyard/models" -logFile "$PWD/out/courtyard/preview.log" -screen-fullscreen 0
treelab/Builds/TreeLab/treegen show pine/courtyard --port 5297 --seed 1 --views bare-side,scale-bare,form-side,form-front,form-a45,close-under-up --out out/courtyard/forks3 --still
```

The preview draws the current `TUFTS.pine` rules on the same geometry. They specify 250 bundles per metre
before ageing, compared with 2,100 in the library atlas used for this comparison. The preview has five annual
segments with declining retention. The age pattern repeats on each card. Close up, more twig wood shows through
the needles. From the side, the central gaps remain and the lower left fan looks thinner than in the photograph.

The atlas check reported six warnings (four coverage checks, colour and incomplete provenance), zero failures.
The lab reports different pictures because the preview folder contains only this pine. Keep the preview local.
The ordinary lab still uses the shared pine atlas.

## Open

- The heavy limbs in the photograph sink and rise again along their length. A limb here gets one smooth curve through
  three angles, so it cannot do that yet.
- The side-shoot density, the dead stubs and the share of stubs in shedding are estimates (E), not taken from a source.
- There is no editor. The format and the ids are made for one: a drag changes `atM` and `azimuthDeg`, a turn changes
  the three angles.
- LOD0 is over the pine's budget of 33,000 triangles, as `pine/full` is. `pine/park` is 32% over it.
- The photograph of the park pine shows green below 5.7 m on both sides. It is read as trees behind it; if it is the
  pine's own lowest limbs, the layout lacks them.
