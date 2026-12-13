# Requests to an image generator

The texture library is made species by species: a person asks an image generator for the pictures, the intake converts them. This is the template for the asking. It is the same for every species; what differs is on the species' sheet in [`sheets.ts`](sheets.ts).

```
bun scripts/textures/intake.ts request list            # every species: its bark pictures and its foliage unit
bun scripts/textures/intake.ts request oak             # the whole request: pictures, prompts, features, commands
bun scripts/textures/intake.ts request all --out <dir> # one file per species
```

A request is, per species: the list of pictures with the name to save each under, the prompt for each, three to five features to check bark and foliage against, and the intake command for each picture with its scale. A new species is one entry in `sheets.ts`; the test in `check.test.ts` holds every sheet to the template.

## The fixed conditions

Every picture is asked for under the same conditions, because they are what lets the intake treat a picture as a measurement.

| | Bark | Foliage |
|---|---|---|
| View | unrolled flat, straight on, up the picture is up the tree | lying flat, straight from above, no perspective |
| Fills | the whole picture, seamless and tileable | most of the picture, whole, nothing cut by the edge |
| Alone | nothing but bark: no moss, lichen, leaves, background, text | one single piece, nothing overlapping it, nothing else |
| Light | even, soft, shadowless, from the front; no highlights, no gloss, no curve of the trunk, no darkening toward the edges | even, soft, shadowless; no cast shadow, no highlights, no gloss, no drops |
| Background | none | plain pure white (#FFFFFF); for a piece that is itself white, silver or pale grey: plain medium blue (#3060C0) |
| Scale | the width in cm the picture shows, said in the prompt, given to the intake as `--picture-width` | the length in life, given as `--length` |
| Size | square, at least 2048 px | square, at least 2048 px, the piece at least 1000 px long |
| Companion | the normal map of exactly that picture, asked for next in the same conversation | none: the normal is modelled |
| How many | one per kind of bark on the tree (below) | 4 to 6 of the upper side, each a different one (ordinary, small, large, worn, shade-grown); 1 or 2 of the under side |

The under side is asked for where the sheet says it differs (felted, silver, tufted). Today the intake derives the back from the front; an under-side picture is then the reference for its colour, not yet an input.

## The unit of foliage

A picture shows one unit. Which unit depends on how the species carries its green.

| Unit | Species | The picture shows | The intake today |
|---|---|---|---|
| `leaf` | oak, birch, aspen, lime, maple, willow; the small leathery evergreen leaves (coast live oak, cork oak, holm oak, olive, blue gum) | one leaf with its whole stalk | built end to end: `leaf`, then `spray` |
| `leaflet` | ash | one leaflet; plus one reference picture of the whole compound leaf, not converted | built: `leaf --unit leaflet`, then `spray --rules ash` builds each compound leaf from leaflets along its middle stalk |
| `needle-shoot` | spruce, common juniper | one shoot with its needles, cut end down | intake built (`--unit needle-shoot`: gaps stay open, each needle rounded). Not built: the rules that set shoots on a twig |
| `needle-bundle` | Scots pine, Monterey pine, stone pine | one bundle: the two or three needles from one sheath; plus a reference picture of a shoot end | Scots pine built: `leaf --unit needle-bundle`, then `spray --rules pine` builds branchlets of bundles all round the shoots. Not built: the tufts of the other pines |
| `scale-spray` | Monterey cypress (and any cypress or scale-leaved juniper) | one spray tip of scale-leaved cords | intake built (`--unit scale-spray`). Not built: the rules that set tips on a twig |
| `frond-leaflet` | palms | one leaflet of the frond | later: the leaflet is taken as a leaf; the frond is the tree generator's geometry, not a card |

The common juniper (en) has needles in threes and no scale leaves: its unit is a needle shoot. Scale leaves belong to cypresses and to other junipers.

The evergreen leaves are single leaves like any other. What sets them apart is on their sheets: a back that differs, a gloss, a cupped blade (a spray rule to add).

## Bark that changes along the tree

One picture is one kind of bark. A sheet lists one picture for each kind the tree has, and where it sits:

- **Every species**: the trunk, and the twig (a smooth skin; a shrunk trunk bark does not pass for it). Most also a young stem.
- **Silver birch**: the white papery bark, the black rugged base of an old tree, the red-brown twig.
- **Scots pine**: the thick plates of the lower trunk, the thin orange flaking skin of the upper trunk and boughs, the small grey scales of a young stem, the twig.
- **Cork oak**: the cork, the stripped red-brown trunk below the harvest line, the thin cork of boughs.
- **Aspen, blue gum**: the smooth upper trunk and the rough base.

Where one bark gives way to the next (by height, by thickness, at a harvest line) is the tree generator's to place and blend. The intake delivers each as its own set, with the stem radius it is meant for in `set.json`. Until the generator has a place for each, `install --trunk` draws two barks into the one picture a stem takes (README, "`install`").

## Checking a picture before it is converted

Each sheet has three to five features for bark and for foliage, with the look-alike named where there is one ("rounded lobes with no points: points are a red oak or a maple"). Hold every picture against them first. A picture that misses one is the wrong species: it goes back to be made again, with that feature added to the prompt as one sentence. Nothing in the intake measures a species; the check is a person's or an agent's look.

Then the intake's own checks say whether the picture kept the fixed conditions: [AGENTS.md](AGENTS.md).

## What the set records

`--request <species>/<piece>` writes into the set's json: the species (Latin and common name), the source (generated by Marcus Andersson with Google Gemini, the model, the date, the request, the prompt, the picture files), the licence (CC0 1.0) and the scale in metres. Give `--model` and `--date` with it, and `--prompt-file` when the words were changed from the sheet's.

## The pilot

One species taken from the request to a tree in the lab, before the batch: it tells whether the template is right.

**Pedunculate oak.** The intake already does everything an oak needs (a single leaf, bark of plates, the `oak` spray rules), so whatever goes wrong points at the template or at the generator's pictures, not at unbuilt code. The tree generator has an oak to put the set on. Its features are easy to check by eye. And the three bark pictures (trunk, young, twig) try the rule of one picture per kind of bark in its mildest form.

Order:

1. `bark-trunk.png` with its normal map, and `leaf-1.png`. Take both in. This shows whether the generator keeps the fixed conditions: flat, shadowless, single, whole, the scale.
2. When both pass: the rest of the oak sheet (`leaf-2` to `leaf-5`, two backs, `bark-young`, `bark-twig`, each bark with its normal).
3. The sprays, the set onto the oak in the lab.

Then, each trying one part the oak does not: **silver birch** (a smooth bark by `--picture-width`, a white bark, whose sheet carries its own `--albedo-range`, three barks on one stem), **ash** (the compound leaf), **Scots pine** (the first needle unit: its tuft rules are written with its pictures).
