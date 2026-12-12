"""Contact sheets of lab shots for a reviewer that sees at most 2048 px on the long side.

usage: lab_sheet.py <spec.json>
       lab_sheet.py --compare <out folder> <run folder> <run folder> ... [--shots <set>] [--name <file prefix>]

--compare: named (not blind) versions side by side. Each run folder is one lab.ts run (run.json + PNGs); its label is
the variant's name plus its overridden parameters (run.json params, e.g. "leaf-small  needles.sizeM=0.3"). Writes
<name>.jpg (one row per camera of the first run, one tile per version, each row scaled to the sheet width) and
<name>-detail.jpg (the same rows cut from the middle of each shot at render size, x1.00), both at most 2048 px.

spec = { "dir": <folder of the shots and run.json>, "out": <folder>, "quality": 90, "maxSide": 2048,
         "sheets": [ { "file": "01-form.jpg", "cols": 2, "tiles": [ <tile>, ... ] } ] }
sheet "fit": <px>: the tiles, one row, scaled together to this width (the factor printed, not labelled).
tile = { "file": <png, relative to dir, or absolute>, "label": "front, 23 m, LOD0 forced",
         "detail": [left, top, right, bottom] (a second cut, after crop),
         "height": <px the tile is drawn at; default its own height after cropping>,
         "crop": [left, top, right, bottom] | "tree" }
crop "tree" cuts round the tree: the spec's `treeShape`, a list of rings [radius, height] round the stem (world metres,
the foot at the origin), projected through the shot's camera as recorded in run.json, plus `cropMargin` (share of
the projected size, default 0.05).
A tile drawn at another size than it was rendered (after cropping) gets the factor in its label, e.g. "(x0.52)".
Every label is black on a white strip above its tile ("\n" starts a new line). A sheet over maxSide on its long side is refused.
"""
import json
import math
import os
import sys
from PIL import Image, ImageDraw, ImageFont

GAP = 8


def sub(a, b): return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def unit(a):
    n = math.sqrt(dot(a, a))
    return [a[0] / n, a[1] / n, a[2] / n]


def project_rings(shot, rings, margin):
    """Pixel rectangle round rings about the y axis seen by a lab camera (Unity: left-handed, y up, LookAt from -> at)."""
    f = unit(sub(shot["at"], shot["from"]))
    r = unit([f[2], 0.0, -f[0]])                                     # cross(up, f)
    u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]   # cross(f, r)
    t = math.tan(math.radians(shot["fov"]) / 2)
    w, h = shot["width"], shot["height"]
    xs, ys = [], []
    pts = [[rad * math.cos(a * math.pi / 24), y, rad * math.sin(a * math.pi / 24)] for rad, y in rings for a in range(48)]
    for p in pts:
        d = sub(p, shot["from"])
        z = dot(d, f)
        xs.append((dot(d, r) / (z * t * w / h) + 1) / 2 * w)
        ys.append((1 - dot(d, u) / (z * t)) / 2 * h)
    mx, my = (max(xs) - min(xs)) * margin, (max(ys) - min(ys)) * margin
    return [max(0, int(min(xs) - mx)), max(0, int(min(ys) - my)), min(w, int(max(xs) + mx)), min(h, int(max(ys) + my))]


def compare_spec(argv):
    """The spec for --compare: <out> <run>... [--shots <set>] [--name <prefix>]."""
    opts, dirs, i = {}, [], 0
    while i < len(argv):
        if argv[i] in ("--shots", "--name"):
            opts[argv[i][2:]] = argv[i + 1]
            i += 2
        else:
            dirs.append(argv[i])
            i += 1
    out, runs = dirs[0], dirs[1:]
    if len(runs) < 2:
        raise SystemExit("--compare needs an out folder and at least two run folders")
    max_side, label_h = 2048, 10 + 28 * 2
    info = []
    for d in runs:
        run = json.load(open(os.path.join(d, "run.json")))
        params = run.get("params") or (run.get("overrides") or {}).get("params") or {}
        label = run["variant"] + ("  " + "  ".join(f"{k}={v}" for k, v in params.items()) if params else "")
        shots = {s["name"]: s for s in run["shots"] if not opts.get("shots") or s["set"] == opts["shots"]}
        info.append((d, label, shots))
    cams = list(info[0][2])
    if not cams:
        raise SystemExit(f"{runs[0]}: no shots{' in set ' + opts['shots'] if opts.get('shots') else ''}")
    n = len(info)
    tile_w = (max_side - GAP * (n - 1)) // n
    # whole shots: each row scaled so n tiles fill the width, then all rows together so the height fits too
    heights = {c: info[0][2][c]["height"] * min(1.0, tile_w / info[0][2][c]["width"]) for c in cams}
    room = max_side - len(cams) * label_h - GAP * (len(cams) - 1)
    k_all = min(1.0, room / sum(heights.values()))
    sheet_tiles, detail_tiles = [], []
    detail_h = min(900, room // len(cams))
    for c in cams:
        for d, label, shots in info:
            if c not in shots:
                raise SystemExit(f"{d}: no shot {c}")
            s = shots[c]
            text = f"{c}\n{label}"
            sheet_tiles.append({"file": os.path.abspath(os.path.join(d, s["file"])), "label": text, "height": max(1, int(heights[c] * k_all))})
            w, h = s["width"], s["height"]
            cw, chh = min(w, tile_w), min(h, detail_h)
            box = [(w - cw) // 2, (h - chh) // 2, (w - cw) // 2 + cw, (h - chh) // 2 + chh]
            detail_tiles.append({"file": os.path.abspath(os.path.join(d, s["file"])), "label": text + "  (detail, render size)", "crop": box})
    name = opts.get("name", "compare")
    return {"dir": out, "out": out, "maxSide": max_side,
            "sheets": [{"file": f"{name}.jpg", "cols": n, "tiles": sheet_tiles},
                       {"file": f"{name}-detail.jpg", "cols": n, "tiles": detail_tiles}]}


def main() -> None:
    spec = compare_spec(sys.argv[2:]) if sys.argv[1] == "--compare" else json.load(open(sys.argv[1]))
    base = spec["dir"]
    runs = {}

    def shot_of(folder, file):
        if folder not in runs:
            p = os.path.join(folder, "run.json")
            runs[folder] = {s["file"]: s for s in json.load(open(p))["shots"]} if os.path.exists(p) else {}
        return runs[folder][file]
    max_side = spec.get("maxSide", 2048)
    font = ImageFont.truetype("arial.ttf", 24)
    os.makedirs(spec["out"], exist_ok=True)
    for sh in spec["sheets"]:
        tiles = []
        for t in sh["tiles"]:
            path = t["file"] if os.path.isabs(t["file"]) else os.path.join(t.get("dir", base), t["file"])
            img = Image.open(path).convert("RGB")
            crop = t.get("crop")
            if crop == "tree":
                shot = t.get("shot") or shot_of(os.path.dirname(path), os.path.basename(path))
                crop = project_rings(shot, spec["treeShape"], spec.get("cropMargin", 0.05))
            if crop:
                img = img.crop(tuple(crop))
            if t.get("detail"):
                img = img.crop(tuple(t["detail"]))
            label = t["label"]
            hgt = t.get("height")
            if hgt and hgt != img.height:
                k = hgt / img.height
                img = img.resize((round(img.width * k), hgt), Image.LANCZOS)
                label += f"  (x{k:.2f})"
            tiles.append((img, label))
        if sh.get("fit"):   # one row scaled as a whole to this width; the factor is printed, not put in the labels
            k = min(1.0, (sh["fit"] - GAP * (len(tiles) - 1)) / sum(i.width for i, _ in tiles))
            if k < 1:
                tiles = [(i.resize((int(i.width * k), int(i.height * k)), Image.LANCZOS), l) for i, l in tiles]
            print(f"{sh['file']}: scaled x{k:.3f}")
        cols = sh.get("cols", len(tiles))
        rows = [tiles[i:i + cols] for i in range(0, len(tiles), cols)]
        lab_h = [10 + 28 * max(l.count("\n") + 1 for _, l in row) for row in rows]   # a label may have several lines
        width = max(sum(i.width for i, _ in row) + GAP * (len(row) - 1) for row in rows)
        height = sum(lab_h[k] + max(i.height for i, _ in row) for k, row in enumerate(rows)) + GAP * (len(rows) - 1)
        if max(width, height) > max_side:
            raise SystemExit(f"{sh['file']}: {width} x {height} is over {max_side}")
        sheet = Image.new("RGB", (width, height), "white")
        draw = ImageDraw.Draw(sheet)
        y = 0
        for k, row in enumerate(rows):
            x = 0
            for img, label in row:
                draw.multiline_text((x + 6, y + 5), label, fill="black", font=font, spacing=4)
                sheet.paste(img, (x, y + lab_h[k]))
                x += img.width + GAP
            y += lab_h[k] + max(i.height for i, _ in row) + GAP
        out = os.path.join(spec["out"], sh["file"])
        sheet.save(out, quality=spec.get("quality", 90))
        print(f"{out}: {width} x {height}")


if __name__ == "__main__":
    main()
