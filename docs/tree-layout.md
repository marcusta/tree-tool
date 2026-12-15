# Laid-out trees

Status: a first build, for Marcus to review. It adds one preset, `pine/balsta`; every other preset gives the same
tree as before.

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

## Open

- The heavy limbs in the photograph sink and rise again along their length. A limb here gets one smooth curve through
  three angles, so it cannot do that yet.
- The side-shoot density, the dead stubs and the share of stubs in shedding are estimates (E), not taken from a source.
- There is no editor. The format and the ids are made for one: a drag changes `atM` and `azimuthDeg`, a turn changes
  the three angles.
- LOD0 is over the pine's budget of 33,000 triangles, as `pine/full` is.
