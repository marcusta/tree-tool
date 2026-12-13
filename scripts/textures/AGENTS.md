# Texture intake — AGENTS

You take a source picture into a finished set and judge the result. The program measures; you look. Flags and what each step computes: [README.md](README.md). What a species must show: `bun scripts/textures/intake.ts request <species>` (the sheet's pictures, prompts and features; [REQUESTS.md](REQUESTS.md) explains the template).

## Rules

- A set is done when its `check.json` has no `fail`, every `warn` is either mended or explained in your report, and you have looked at `sheet.png` and answered every line of `judge`.
- The species is your judgement against the sheet's features, picture by picture. No number stands in for it. A set of the wrong species goes back however well it measures.
- Repair what the program can repair; send back what only a new picture can. The list under "Send back" decides.
- Write sets to a folder of their own. `tree-tool-models/models/` is what the generator reads: a set goes there, with `install`, when the person says so.
- Carry the provenance: `--request <species>/<piece>` (or `--species`), `--model`, `--date`, and `--prompt-file` when the words given were not the sheet's. Ask the person for the model and the date; the file's time is a stand-in the check warns about.
- The licence is the person's to state. Take in their own pictures, CC0, CC BY or CC BY-SA; a file from an asset pack or a texture site stays out.

## Steps

1. **Look at the source before running anything.** Hold it against the sheet's features (three to five each for bark and foliage). Done when each feature is ticked or the picture is sent back.
2. **Run the command** with `--request`, the scale the sheet gives, and for bark `--synth 2048 --proof`. Done when the set, `check.json` and `sheet.png` are written.
3. **Read `check.json`.** For each `warn` and `fail`, read its `note`, find it in the faults table, and apply the fix or decide to send back. Run again after a fix. Done when no `fail` is left and each `warn` has a reason.
4. **Look at `sheet.png`** (its cells are listed in `check.json`), then the proof pictures. What to look for is in the next section. Done when every `judge` line has an answer in your notes.
5. **Foliage that is installed: run `crown`** (README, "`crown`: the colour as the lab draws it") in an up-to-date copy of the player, with the species' target picture as `--reference`. Done when no check fails, each warn has a reason, and you would call the crown and the reference the same tree by colour.
6. **Report** (last section).

## What to look at

Bark, `laid/sheet.png` (the set for a tree) and `tile/sheet.png`:

| Cell | Look for |
|---|---|
| source colour against albedo | the same bark, nothing smeared; the cracks lighter in the albedo, or, for a piece held to a bark colour, darker and the whole at the target's colour; moss or lichen patches that will repeat |
| source normal against normal | the same ridges; the written one cleaner, lit from no side |
| height | plates light, cracks dark; a height that is the albedo in grey means the normal gave nothing |
| albedo repeated | a seam as a straight line; one feature the eye finds again |
| three tiles under a low sun | relief that reads as plates, at the plates' real size |
| on a stem | does it read as bark of this species at this thickness; cracks that go black |

Then `proof-cylinder.png` (both suns: the set must hold from the left and from the right) and `proof-repeat.png` (the grid of the unique tile against the laid tile).

Foliage, `sheet.png`:

| Cell | Look for |
|---|---|
| source against albedo | one whole piece, its stalk there, nothing of a neighbour, nothing cut off |
| colour without alpha | the leaf's own colour running out past the edge, no pale or dark rim |
| normal | veins where the colour has veins; a needle shoot: each needle rounded, gaps open |
| the piece stands on its foot | a bundle on its sheath, a shoot on its cut end: `foot` in the report says which end was taken |
| thickness | midrib and stalk white, blade dark |
| lit from behind | veins and stalk dark against a bright blade |

Atlas, `sheet.png`: each spray against the sheet's "leaves on the twig" line; overlaps darker when lit from behind. A tuft atlas (`--rules pine`) also writes `proof-shoot.png`: one shoot end beside the reference picture. Look for needles all round the shoot, bare wood below, a bud at the end.

## Faults

| Fault | Seen as | Fix |
|---|---|---|
| The pattern is repeated inside the picture | `repeat-in-source` names a period | None needed: one period is cut out. Check `source-detail`: under 1 the unique tile was enlarged; ask for a larger picture or lower `--size`. |
| The source normal is not unit length | `normal-unit-source` | None needed: the written normal is rebuilt from the height. |
| The normal is not a surface | `normal-is-a-surface` warn or fail | Warn: go on, the height leans on the colour's cracks. Under 0.35: run without `--normal` and compare the two sheets; keep the better. |
| The normal disagrees with the colour | `normal-fits-colour` fail ("do not show the same bark") | The two pictures were not made together: send back, asking for the normal of that exact picture. A turned channel is not this fault: `normal-reading` handles it. |
| The normal's directions are stored another way | `normal-reading` says which way was found and how (pass, with a note) | None needed: the channels are turned on the way in. |
| The picture does not say which side is up | `normal-reading` warn: the cracks say neither (a flaking bark) | Look at the height cell and the stem: cracks and the gaps under flakes must be dark in the height. Inside out: `--flip-red` or `--flip-green` (the note names the way taken). |
| The normal picture is grey or a colour picture | `normal-is-a-normal-map` fail | Run without `--normal`. |
| The normal picture is the colour's brightness in blue-violet | `normal-two-slopes` warn (red and green alike) | Run with and without `--normal`, `install` each to a try folder, and keep the one whose stem reads as this bark lit from 1 m in the lab. The checks do not decide this: the set from the colour alone can pass them all and look worse. |
| A grey map is the colour picture in grey | `grey-map-*` warn (a height, AO or roughness map that came with the source) | Leave it out: the set's own maps come from the height. |
| Shadow baked into the colour | `shadow-in-colour`, `light-in-colour` warn; cracks black on the stem | The intake takes out what the height explains; what is left is kept as the cracks' own colour. Cracks still black on the stem, or cast shadows from one side (`light-in-colour` over 1.2): send back, asking for even light. |
| Bark pale and flat on the stem, or the wrong colour | `bark-colour`, `bark-contrast` fail; `install` writes nothing | Run the set with its piece named (`--request <species>/bark-<piece>`): the albedo is graded to the sheet's `barkColour` and keeps its cracks' darkness (`shadow-in-colour` then passes with a note). The sheet has no such piece or no `barkColour`: state it first (README, "The bark's colour"). Then look at the stem lit across from 1 m in the lab, beside the course's bark in the same light. |
| Seam shows | `seam-*` warn; a line in the repeated cell | Another `--seed` for the laid tile. A source that does not tile at all: send back. |
| A feature comes back | `repeat` warn; the eye finds a knot or a moss patch again | Another `--seed`; a source with one loud feature: send back asking for even bark with no single mark. |
| Plate count wrong | the count in `judge` against your own on the albedo | `--plates-across <n>`. |
| Scale wrong | plates too large or small on the stem for the species | `--picture-width` to what the picture really shows. |
| Pale colour under the transparent edge | `rim-source` warn, `colour-under-edge` outside 0.9 to 1.1; a rim in the cell without alpha | `--rim 4`, then 6. |
| Loose specks | `specks` warn | Removed already. Over 60: the background is not plain: send back. |
| Uneven light on a leaf | `light-even`, `tilt` warn | Divided out. `tilt` over 0.9: send back. |
| A cluster where one leaf was asked for | `one-shape` fail, or `whole`, `tilt`, `stalk`, `midrib` together | Send back. A cut with `--crop` and `--seed` is for a look only: touching leaves do not separate. |
| Stalk not found | `stalk` warn | `--petiole bottom` (or where it is). Stalk hidden or cut: send back. |
| A bundle or shoot stood on its points | the cell shows the sheath or cut end at the top | `--petiole top` (or where the foot is in the source). |
| Foliage the wrong colour | `foliage-colour`, `foliage-bluer` fail; `install` writes nothing | A tuft atlas: build it with `--request` or `--species`, which grades it to the sheet's `colour`. A leaf atlas: the leaf pictures are the wrong colour, send back. No `colour` in the sheet: state one first (README, "The foliage's colour"). |
| The crown grey or light in the shade though the atlas passes | `crown-shaded` and `lab-adds` warn, the black render in `crown.png` is grey | The lab's leaf material, not the set: report it with `crown.png`; do not lighten or darken the atlas to hide it. |
| The player tints the leaves on its own | `lab-tint` fail | Not the set: the player is older than the repo's leaf material. Build it again (`scripts/lab-app/build.ts --player`), then run `crown` again; change no picture on this run's numbers. |
| Wrong species | your look against the sheet's features | Send back, naming the feature that failed. |

## Send back

Ask for a new picture, with the one thing to change, when: the species features fail; the piece is not single, whole and flat; the light casts shadows; the normal is of another picture; the unique tile holds under three plates; the background is not plain. Quote the sheet's prompt and add the correction as one sentence at its end.

## Report to the person

- The set's folder, the verdict, and `sheet.png`.
- Each `warn` kept, with why it is acceptable.
- Each fix applied, as the flag and its value.
- Your answer to each `judge` line, the species first, feature by feature.
- What was sent back and the sentence to add to the prompt.
- What a look in the tree lab must still confirm: [README.md](README.md) "What these pictures cannot show".
