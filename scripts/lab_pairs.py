"""Named comparison sheets for a round of lab variants: per variant, base against the variant from chosen cameras.

usage: lab_pairs.py <round folder> [--only <sheet file prefix>] [--plan <plan.json>]

<round folder>/runs/<variant>/ are scripts/lab.ts runs (run.json + PNGs); the sheets go to <round folder>/sheets/.
The plan (which variants, cameras, crops) is SHEETS below; each column is labelled with the variant's name and the
change it makes (CHANGES), each row with its camera. Rows are scaled together so a sheet fits 2048 px on its long
side; a row marked "native" is drawn at render size (a detail crop), and lab_sheet.py prints the factor of any tile
drawn at another size in its label. JPEG quality 90. The drawing is scripts/lab_sheet.py's.
--plan: another round's plan in place of SHEETS + ROUND: {"changes": {<variant>: <change>}, "sheets": [[<sheet name>,
[<variant>...], [<row>...]]]} (rows as below); its changes are laid over CHANGES.
"""
import json
import os
import subprocess
import sys
import textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lab_sheet import project_rings  # noqa: E402

MAX, GAP = 2048, 8
TREE = [[1.4, -0.2], [6.6, 3.0], [6.8, 6.0], [6.6, 9.5], [4.5, 13.0], [2.0, 14.4]]
FOOT = [[1.7, -0.1], [0.9, 0.4], [0.55, 1.2]]
CHANGES = {
    "base": "control + leaf back-face view 1",
    "shade-25": "needles.innerShade 0 -> 0.25",
    "shade-45": "needles.innerShade 0 -> 0.45",
    "clumps-110": "grown.clumps 70 -> 110",
    "flare-18": "flare.irregular 0.07 -> 0.18",
    "bark-occ-40": "barkLook.stemOcclusion 0.65 -> 0.4",
    "lod2-20-18": "lods[2].cards 0.12 -> 0.20, cardScale 2.3 -> 1.8",
    "budget": "lods[0].twig 3 -> 0, lods[0].cards 1 -> 0.70",
    "round-1": "base + lods[2].cards 0.20, cardScale 1.8 (the one change that passed)",
    "round-1-budget": "round-1 + lods[0].twig 0, lods[0].cards 0.70",
}
# row = [shot file stem, crop ("tree" | "foot" | [l, t, r, b] | None), native?(, [[variant, stem], ...] for other tiles
# than the sheet's variants from the same stem)]; every row of a sheet has as many tiles
FORM = [["form-front", None, False], ["form-a45", None, False], ["form-side", None, False]]
D20 = [["distance-d20", "tree", False]]
SHEETS = [
    ("shade-25-form", ["base", "shade-25"], FORM), ("shade-25-d20", ["base", "shade-25"], D20),
    ("shade-45-form", ["base", "shade-45"], FORM), ("shade-45-d20", ["base", "shade-45"], D20),
    ("clumps-110-front-d20", ["base", "clumps-110"], [["form-front", None, False], ["distance-d20", "tree", False]]),
    ("flare-18-form", ["base", "flare-18"], [["form-front", None, False], ["form-side", None, False]]),
    ("flare-18-foot", ["base", "flare-18"], [["form-front", "foot", True], ["form-side", "foot", True], ["foot-sun-2m", None, False], ["foot-side-2m", None, False]]),
    ("bark-occ-40-close", ["base", "bark-occ-40"], [["close-bark-1m6", None, False], ["close-fork", None, False]]),
    ("lod2-20-18-120m", ["base", "lod2-20-18"], [
        ["far-lod0-d120", "tree", True, [["base", "far-lod0-d120"], ["base", "far-lod2-d120"], ["lod2-20-18", "far-lod2-d120"]]],
        ["distance-d120", "tree", True, [["base", "distance-d120"], ["lod2-20-18", "distance-d120"], ["lod2-20-18", "far-lod0-d120"]]]]),
    ("budget-near", ["base", "budget"], [["compare-under-up", None, False], ["compare-edge8", None, False]]),
    ("budget-far", ["base", "budget"], [["form-front", None, False], ["compare-d20", "tree", False], ["compare-d60", "tree", True]]),
]
R1 = ["base", "round-1", "round-1-budget"]
ROUND = [
    ("round-1-form", R1, FORM),
    ("round-1-close-a", R1, [["close-bark-1m6", None, False], ["close-fork", None, False]]),
    ("round-1-close-b", R1, [["close-under-up", None, False], ["close-shoot", None, False]]),
    ("round-1-close-c", R1, [["close-edge8-sun", None, False], ["close-edge8-shade", None, False]]),
    ("round-1-distance", R1, [["distance-d20", "tree", False], ["distance-d60", "tree", False]]),
    ("round-1-compare", R1, [["compare-under-up", None, False], ["compare-edge8", None, False]]),
    ("round-1-compare-far", R1, [["compare-d20", "tree", False], ["compare-d60", "tree", False]]),
    ("round-1-foot", R1, [["foot-sun-2m", None, False], ["foot-side-2m", None, False]]),
    ("round-1-120m", R1, [["far-lod0-d120", "tree", True], ["far-lod2-d120", "tree", True], ["distance-d120", "tree", True]]),
]


def shots_of(run_dir):
    return {s["file"]: s for s in json.load(open(os.path.join(run_dir, "run.json")))["shots"]}


def box(shot, crop):
    if crop == "tree":
        return project_rings(shot, TREE, 0.04)
    if crop == "foot":
        return project_rings(shot, FOOT, 0.15)
    return crop or [0, 0, shot["width"], shot["height"]]


def sheet_spec(name, variants, rows, round_dir):
    runs = {v: os.path.join(round_dir, "runs", v) for v in variants}
    info = {v: shots_of(d) for v, d in runs.items()}
    sized = []
    for row in rows:
        stem, crop, native = row[:3]
        cells = row[3] if len(row) > 3 else [[v, stem] for v in variants]
        n = len(cells)
        shot = info[cells[0][0]][cells[0][1] + ".png"]
        b = box(shot, crop)
        w, h = b[2] - b[0], b[3] - b[1]
        k = 1.0 if native else min(1.0, (MAX - GAP * (n - 1)) / (n * w))
        sized.append([cells, b, w, h, k, native])
    def labels(cells, native, tile_w):
        chars = max(16, int(tile_w / 12.5))
        out = []
        for v, stem in cells:
            text = [stem + ("  (render size)" if native else ""), v] + textwrap.wrap(CHANGES[v], chars)
            out.append("\n".join(text))
        return out
    lab_h = lambda cells, native, w: 10 + 28 * max(l.count("\n") + 1 for l in labels(cells, native, w))
    fixed = sum(lab_h(c, nat, w * k) + h * k for c, _, w, h, k, nat in sized if nat) + GAP * (len(sized) - 1)
    scalable = sum(h * k for _, _, _, h, k, nat in sized if not nat)
    q = 1.0
    for _ in range(4):   # the labels wrap to the tiles' final width: settle the scale and the label heights together
        free_lab = sum(lab_h(c, nat, w * k * q) for c, _, w, h, k, nat in sized if not nat)
        q = 1.0 if not scalable or fixed + free_lab + scalable <= MAX else min(q, (MAX - fixed - free_lab) / scalable)
    if q <= 0 or any(nat and len(c) * w + GAP * (len(c) - 1) > MAX for c, _, w, _, _, nat in sized):
        raise SystemExit(f"{name}: the render-size rows do not fit {MAX} px")
    cols = max(len(r[0]) for r in sized)
    if any(len(r[0]) != cols for r in sized):
        raise SystemExit(f"{name}: every row needs {cols} tiles")
    tiles = []
    for cells, b, w, h, k, native in sized:
        kk = k if native else k * min(1.0, q)
        for (v, stem), label in zip(cells, labels(cells, native, w * kk)):
            tile = {"file": os.path.abspath(os.path.join(runs[v], stem + ".png")), "label": label, "crop": b}
            if abs(kk - 1) > 1e-6:
                tile["height"] = max(1, int(h * kk))
            tiles.append(tile)
    return {"file": f"{name}.jpg", "cols": cols, "tiles": tiles}


def main():
    argv = sys.argv[1:]
    only = None
    if "--only" in argv:
        i = argv.index("--only"); only = argv[i + 1]; del argv[i:i + 2]
    plan_file = None
    if "--plan" in argv:
        i = argv.index("--plan"); plan_file = argv[i + 1]; del argv[i:i + 2]
    round_dir = os.path.abspath(argv[0])
    out = os.path.join(round_dir, "sheets")
    sheets = SHEETS + ROUND
    if plan_file:
        p = json.load(open(plan_file, encoding="utf8"))
        CHANGES.update(p.get("changes", {}))
        sheets = [tuple(x) for x in p["sheets"]]
    plan = [s for s in sheets if not only or s[0].startswith(only)]
    plan = [s for s in plan if all(os.path.exists(os.path.join(round_dir, "runs", v, "run.json")) for v in s[1])]
    spec = {"dir": out, "out": out, "quality": 90, "maxSide": MAX, "sheets": [sheet_spec(*s, round_dir) for s in plan]}
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, "_spec.json")
    json.dump(spec, open(path, "w"), indent=1)
    subprocess.run([sys.executable, os.path.join(HERE, "lab_sheet.py"), path], check=True)
    os.remove(path)


if __name__ == "__main__":
    main()
