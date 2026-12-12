# Picture measures of a tree's crown: large-scale light and shade, sky gaps inside the outline, and the far crown.
#
#   python scripts/lab_crown.py light <shot.png> (<empty.png> | --reference) [--json]
#   python scripts/lab_crown.py gaps  <shot.png> (<empty.png> | --reference) [--json]
#   python scripts/lab_crown.py far   <shot.png> <empty.png> [--json]
#   python scripts/lab_crown.py round <round folder>     every measure of a round of lab variants -> <round>/measures.json
#
# <empty.png> is the same lab camera with no tree (lab-sets.json shot sets "form-empty", "distance-empty").
# --reference: a photograph or painting with no empty picture (out/park-broadleaf-handover/reference.png).
#
# The rules:
#   tree pixel (lab)  = differs from the empty picture by more than 24 (of 255) in some channel; for `light` and `gaps`
#                       its 8 neighbours must too (one pixel eroded: the half-sky blends at every leaf's outline are
#                       left out, as in lab_pale.py); `far` does not erode (a leaf island at 120 m is a few pixels).
#   tree pixel (reference) = not sky, where sky = value (max channel) over 0.55, saturation under 0.30 and blue no less
#                       than green - 8 (the pale blue-white sky; the lightest leaves are greener than that).
#   horizon           = scanning up from the bottom, the first row more than half of which is sky by the reference's
#                       sky rule above, read in the empty picture for a lab shot (the grass below it is left out; every lab camera here is
#                       below the crown's lowest leaves, so the crown lies wholly above it).
#   crown rows        = from the first row (top) with 3 or more tree pixels down to the crown base: below the widest
#                       row, the first row whose tree pixels are fewer than 0.15 x the crown width (the clear stem).
#   crown width       = the widest extent (first to last tree pixel) of any crown row.
#   crown mask        = the tree pixels in the crown rows above the horizon.
#   light (item 2)    = CIE L* of each pixel (sRGB), blurred over the crown mask only (Gaussian of L* x mask divided
#                       by the Gaussian of the mask, sigma = 3% of the crown width: about one spray of 0.4 m on a 13 m
#                       crown, so single leaves and sprays are gone and branch-scale light and shade stays); read at
#                       the crown mask's pixels where the blurred mask is over 0.5. Reported: p10, p50, p90 of that,
#                       p90 / p10, and std / mean.
#   dark tail         = from the same blurred lightness: p2 / p50 and p10 / p50 (how dark the darkest crown parts are
#                       against the crown's middle tone; reported by `light` as p2OverP50, p10OverP50).
#   gaps (item 3)     = the picture scaled first so the crown rows are 800 px tall (equal size for every picture);
#                       outline = the crown mask closed with a disc of 5% of the crown width (notches narrower than
#                       that count as inside), its holes filled, cut to the crown rows. Sky inside = outline pixels that
#                       are not tree. Reported: sky share of the outline, the largest connected sky gap (8-connected)
#                       as a share of the outline, and the number of small gaps: 4 px up to 0.05% of the outline's area.
#   far (item 5)      = the crown mask (not eroded); its bounding box; coverage = crown pixels / box area; islands =
#                       8-connected parts of the crown mask other than the largest (all, and those of 4 px or more).
#   bark (answer 4)   = CIE L* in a fixed box on the stem of the close shots (bark-1m6: x 300-700, all rows; fork:
#                       x 450-850, y 300-1250): mean, p10, p50, p90. Only used for `round`.
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

DIFF = 24


def load(p):
    return np.asarray(Image.open(p).convert("RGB")).astype(np.float32)


def sky_colour(img):
    mx, mn = img.max(-1), img.min(-1)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return (mx > 0.55 * 255) & (s < 0.30) & (img[..., 2] >= img[..., 1] - 8)


def tree_mask(img, empty, erode):
    if empty is None:
        m = ~sky_colour(img)
    else:
        m = (np.abs(img - empty).max(-1) > DIFF)
    if erode:
        m = ndi.binary_erosion(m, np.ones((3, 3), bool))
    return m


def crown(m, sky):
    h, w = m.shape
    horizon = h
    share = sky.mean(1)
    for y in range(h - 1, -1, -1):
        if share[y] > 0.5:
            horizon = y + 1
            break
    mm = m.copy()
    mm[horizon:] = False
    counts = mm.sum(1)
    rows = np.nonzero(counts >= 3)[0]
    top = int(rows[0])
    ext = np.zeros(h, int)
    for y in rows:
        xs = np.nonzero(mm[y])[0]
        ext[y] = xs[-1] - xs[0] + 1
    widest = int(np.argmax(ext))
    width = int(ext[widest])
    base = horizon
    for y in range(widest, horizon):
        if counts[y] < 0.15 * width:
            base = y
            break
    cm = np.zeros_like(mm)
    cm[top:base] = mm[top:base]
    return cm, top, base, width


def lstar(img):
    c = img / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    y = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    return np.where(y > 0.008856, 116 * np.cbrt(y) - 16, 903.3 * y)


def masks(shot, empty_path, erode):
    img = load(shot)
    empty = None if empty_path is None else load(empty_path)
    m = tree_mask(img, empty, erode)
    cm, top, base, width = crown(m, sky_colour(img if empty is None else empty))
    return img, cm, top, base, width


def light(shot, empty_path):
    img, cm, top, base, width = masks(shot, empty_path, True)
    sigma = 0.03 * width
    L = lstar(img)
    mf = cm.astype(np.float32)
    num = ndi.gaussian_filter(L * mf, sigma)
    den = ndi.gaussian_filter(mf, sigma)
    v = (num / np.maximum(den, 1e-6))[cm & (den > 0.5)]
    p2, p10, p50, p90 = np.percentile(v, [2, 10, 50, 90])
    return {"crownWidthPx": width, "sigmaPx": round(sigma, 1), "p10": round(float(p10), 2), "p50": round(float(p50), 2), "p90": round(float(p90), 2),
            "p90OverP10": round(float(p90 / p10), 3), "stdOverMean": round(float(v.std() / v.mean()), 4),
            "p2": round(float(p2), 2), "p2OverP50": round(float(p2 / p50), 3), "p10OverP50": round(float(p10 / p50), 3)}


def gaps(shot, empty_path):
    img, cm, top, base, width = masks(shot, empty_path, True)
    k = 800 / (base - top)
    crop = cm[top:base]
    cols = np.nonzero(crop.any(0))[0]
    crop = crop[:, cols[0]:cols[-1] + 1]
    small = np.asarray(Image.fromarray(crop.astype(np.uint8) * 255).resize((max(1, round(crop.shape[1] * k)), 800), Image.BILINEAR)) > 127
    small = np.pad(small, 1)
    w = width * k
    r = max(1, round(0.05 * w))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    disc = xx * xx + yy * yy <= r * r
    closed = ndi.binary_closing(np.pad(small, r), disc)[r:-r, r:-r]
    outline = ndi.binary_fill_holes(closed | small)
    sky = outline & ~small
    lab, n = ndi.label(sky, np.ones((3, 3), bool))
    sizes = np.bincount(lab.ravel())[1:] if n else np.array([0])
    area = outline.sum()
    return {"crownWidthPx": round(w), "closingRadiusPx": r, "outlinePx": int(area), "skyShare": round(float(sky.sum() / area), 4),
            "largestGapShare": round(float(sizes.max() / area), 4),
            "smallGaps": int(((sizes >= 4) & (sizes <= 0.0005 * area)).sum())}


def far(shot, empty_path):
    img, cm, top, base, width = masks(shot, empty_path, False)
    ys, xs = np.nonzero(cm)
    box = (xs.max() - xs.min() + 1) * (ys.max() - ys.min() + 1)
    lab, n = ndi.label(cm, np.ones((3, 3), bool))
    sizes = np.sort(np.bincount(lab.ravel())[1:])[::-1]
    rest = sizes[1:]
    return {"crownPx": int(cm.sum()), "boxPx": [int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)], "coverage": round(float(cm.sum() / box), 4),
            "islands": int(len(rest)), "islands4px": int((rest >= 4).sum())}


BARK_BOX = {"close-bark-1m6.png": (300, 0, 700, 1250), "close-fork.png": (450, 300, 850, 1250)}


def bark(shot):
    l, t, r, b = BARK_BOX[Path(shot).name]
    L = lstar(load(shot))[t:b, l:r]
    p10, p50, p90 = np.percentile(L, [10, 50, 90])
    return {"mean": round(float(L.mean()), 2), "p10": round(float(p10), 2), "p50": round(float(p50), 2), "p90": round(float(p90), 2)}


def round_measures(folder):
    root = Path(folder)
    runs, empty = root / "runs", root / "runs" / "empty"
    ref = Path(__file__).resolve().parent.parent / "out" / "park-broadleaf-handover" / "reference.png"
    have = lambda v, f: (runs / v / f).exists()
    out = {"rules": "scripts/lab_crown.py header", "reference": str(ref).replace("\\", "/"), "light": {}, "gaps": {}, "far": {}, "bark": {}, "triangles": {}}
    out["light"]["reference"] = {"front": light(ref, None)}
    out["gaps"]["reference"] = {"front": gaps(ref, None)}
    for v in ["base", "shade-25", "shade-45", "clumps-110", "round-1", "round-1-budget", "budget"]:
        res = {}
        if have(v, "form-front.png"):
            res["front"] = light(runs / v / "form-front.png", empty / "form-empty-front.png")
        d20 = "distance-d20.png" if have(v, "distance-d20.png") else "compare-d20.png" if have(v, "compare-d20.png") else None
        if d20:
            res["d20"] = light(runs / v / d20, empty / "distance-empty-d20.png")
        if res:
            out["light"][v] = res
    for v in ["base", "clumps-110", "shade-25", "shade-45", "budget", "round-1", "round-1-budget"]:
        if have(v, "form-front.png"):
            out["gaps"][v] = {"front": gaps(runs / v / "form-front.png", empty / "form-empty-front.png")}
    for v, f in [("base", "far-lod0-d120.png"), ("base", "far-lod2-d120.png"), ("lod2-20-18", "far-lod2-d120.png"),
                 ("round-1", "far-lod0-d120.png"), ("round-1", "far-lod2-d120.png"), ("round-1-budget", "far-lod0-d120.png"), ("round-1-budget", "far-lod2-d120.png")]:
        if have(v, f):
            out["far"].setdefault(v, {})[f[:-4]] = far(runs / v / f, empty / "distance-empty-d120.png")
    for v in ["base", "bark-occ-40", "round-1", "round-1-budget"]:
        for f in BARK_BOX:
            if have(v, f):
                out["bark"].setdefault(v, {})[f[:-4]] = bark(runs / v / f)
    for d in sorted(runs.iterdir()):
        if (d / "run.json").exists() and d.name != "empty":
            r = json.loads((d / "run.json").read_text())
            out["triangles"][d.name] = {"fbxSha256": r["sha256"]["fbx"], **{k: {"wood": t["wood"], "leaves": t["leaves"], "total": t["total"]} for k, t in r["triangles"].items()}}
    (root / "measures.json").write_text(json.dumps(out, indent=1) + "\n")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("what", choices=["light", "gaps", "far", "round"])
    ap.add_argument("shot")
    ap.add_argument("empty", nargs="?")
    ap.add_argument("--reference", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    if a.what == "round":
        r = round_measures(a.shot)
    else:
        if not a.reference and not a.empty:
            sys.exit("an empty picture or --reference")
        r = {"light": light, "gaps": gaps, "far": far}[a.what](Path(a.shot), None if a.reference else Path(a.empty))
    print(json.dumps(r, indent=None if a.json else 1))


if __name__ == "__main__":
    main()
