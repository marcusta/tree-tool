"""Blind comparison sheets: the same cameras for several lab runs, side by side, labelled only A, B, C...

usage: lab_blind.py <out folder for sheets> <key.json> [--set <shot set>] [--empty <run folder>] <name>=<run folder> ...

--set picks the shot set and its cameras (default compare; also pale: the cards washed out against the light; blind:
the views of a blind review with normal LOD switching, 120 m included; blind4: the same and 60 m).
--empty names a run with the set's "-empty" shots (no tree): each view's pale share (scripts/lab_pale.py) goes in
the key beside its letter.

The runs (scripts/lab.ts outputs with the same shot set) are given letters in a random order, the same on every
sheet. The assignment, each run's triangles and the sheet spec go to key.json (keep it out of the sheets' folder).
Per camera: <camera>.jpg (the whole views, scaled to fit 2048 px across, the factor in the key) and
<camera>-detail.jpg (a part of each view at the size it was rendered).
"""
import json
import os
import random
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TREE = [[1.4, -0.2], [6.6, 3.0], [6.8, 6.0], [6.6, 9.5], [4.5, 13.0], [2.0, 14.4]]
# per camera: how the whole views are cut, and the part shown at full size ([left, top, right, bottom] after the cut)
CAMERAS = {
    "under-up": {"crop": None, "detail": [170, 300, 830, 1250]},
    "edge8": {"crop": None, "detail": [300, 150, 960, 800]},
    "d20": {"crop": "tree", "detail": [1180, 700, 1840, 1800]},
    "d60": {"crop": "tree", "detail": None},
}
CAMERAS_BY_SET = {
    "compare": CAMERAS,
    # normal LOD switching: front whole tree, 20 m, under the crown, the 8 m shaded edge, 120 m (LOD2); a detail at
    # render size where the whole views are scaled down
    "blind": {
        "front": {"crop": None, "detail": [150, 250, 950, 1050]},
        "d20": {"crop": "tree", "detail": [1180, 700, 1840, 1800]},
        "under-up": {"crop": None, "detail": None},
        "edge8-shade": {"crop": None, "detail": None},
        "d120": {"crop": "tree", "detail": None},
    },
    # blind + 60 m (normal LOD switching: LOD1 there), round 4
    "blind4": {
        "front": {"crop": None, "detail": [150, 250, 950, 1050]},
        "d20": {"crop": "tree", "detail": [1180, 700, 1840, 1800]},
        "under-up": {"crop": None, "detail": None},
        "edge8-shade": {"crop": None, "detail": None},
        "d60": {"crop": "tree", "detail": None},
        "d120": {"crop": "tree", "detail": None},
    },
    # the detail: the part where the control's cards wash out worst (pale), at the size it was rendered
    "pale": {
        "under-up": {"crop": None, "detail": [200, 700, 1000, 1250]},
        "edge8-shade": {"crop": None, "detail": [100, 0, 1000, 450]},
        "d20": {"crop": "tree", "detail": [1180, 700, 1840, 1800]},
    },
}


def main() -> None:
    argv = sys.argv[1:]
    def opt(name):
        if name not in argv: return None
        i = argv.index(name); v = argv[i + 1]; del argv[i:i + 2]; return v
    shot_set = opt("--set") or "compare"
    empty = opt("--empty")
    out, key_path, *pairs = argv
    cameras = CAMERAS_BY_SET[shot_set]
    runs = [(n, os.path.abspath(d)) for n, d in (p.split("=", 1) for p in pairs)]
    order = runs[:]
    random.SystemRandom().shuffle(order)
    letters = {name: chr(65 + i) for i, (name, _) in enumerate(order)}
    sheets = []
    for cam, how in cameras.items():
        tiles = [{"file": os.path.join(d, f"{shot_set}-{cam}.png"), "label": letters[n], "crop": how["crop"]} for n, d in order]
        sheets.append({"file": f"{cam}.jpg", "cols": len(tiles), "fit": 2048, "tiles": tiles})
        if how["detail"]:
            sheets.append({"file": f"{cam}-detail.jpg", "cols": len(tiles), "tiles": [dict(t, detail=how["detail"]) for t in tiles]})
    spec = {"dir": order[0][1], "out": out, "quality": 90, "treeShape": TREE, "sheets": sheets}
    key = {"letters": letters,
           "runs": {n: {"folder": d, **{k: json.load(open(os.path.join(d, "run.json")))[k] for k in ("variant", "overrides", "triangles")}} for n, d in runs},
           "sheetSpec": spec}
    if empty:
        sys.path.insert(0, HERE)
        from lab_pale import measure
        from pathlib import Path
        key["paleShare"] = {letters[n]: {cam: measure(Path(d) / f"{shot_set}-{cam}.png", Path(empty) / f"{shot_set}-empty-{cam}.png")["pale"]
                                         for cam in cameras} for n, d in runs}
        key["paleRule"] = "scripts/lab_pale.py (share of leaf pixels washed out: saturation under half, value over 1.35 x the view's median leaf pixel, in blocks of 3 x 3 or more)"
    os.makedirs(os.path.dirname(os.path.abspath(key_path)), exist_ok=True)
    spec_path = os.path.splitext(key_path)[0] + "-sheets.json"
    json.dump(spec, open(spec_path, "w"), indent=1)
    subprocess.run([sys.executable, os.path.join(HERE, "lab_sheet.py"), spec_path], check=True)
    os.remove(spec_path)
    json.dump(key, open(key_path, "w"), indent=1)
    print(key_path)


if __name__ == "__main__":
    main()
