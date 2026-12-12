# The share of a render's leaf pixels that are washed out to a pale cream or grey-white.
#
#   python scripts/lab_pale.py <shot.png> <empty.png> [--json] [--mask <out.png>]
#   python scripts/lab_pale.py --dir <run folder> --empty <run folder with the empty set> [--sets pale] [--json]
#
# <empty.png> is the same camera with no tree (lab-sets.json shot set "pale-empty"): the sky and ground alone.
#
# The rule:
#   tree pixel  = differs from the empty picture by more than 24 (of 255) in some channel, and so do its 8 neighbours
#                 (one pixel eroded: the half-sky blends at the outline of every leaf are left out);
#   leaf pixel  = a tree pixel whose hue lies between 40 and 160 degrees (yellow-green to green; brown bark and grey
#                 twigs mostly fall outside, and so does a pale pixel whose hue drifted, see below);
#   reference   = the median HSV saturation S0 and the median value (max channel) V0 of the leaf pixels;
#   pale pixel  = a tree pixel with saturation under 0.5 x S0 and value over 1.35 x V0, whatever its hue
#                 (cream and grey-white have almost no hue), kept only where a 3 x 3 block of them fits (an opening:
#                 grey twigs, bark edges and the outline's half-sky fringe are thinner than that; a washed-out card
#                 is not).
#   pale share  = pale pixels / (leaf pixels + pale pixels that are not leaf pixels).
# Everything is relative to the picture's own leaves, so a darker or lighter shot keeps the same scale.
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

DIFF = 24
SAT_K = 0.5
VAL_K = 1.35


def hsv(rgb: np.ndarray):
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    c = mx - mn
    s = np.where(mx > 0, c / np.maximum(mx, 1e-6), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx)
    cc = np.maximum(c, 1e-6)
    h = np.where(mx == r, ((g - b) / cc) % 6, h)
    h = np.where(mx == g, (b - r) / cc + 2, h)
    h = np.where(mx == b, (r - g) / cc + 4, h)
    h = np.where(c > 0, h * 60, -1)
    return h, s, mx


def erode(m: np.ndarray) -> np.ndarray:
    out = m.copy()
    out[0, :] = out[-1, :] = out[:, 0] = out[:, -1] = False
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            out[1:-1, 1:-1] &= m[1 + dy:m.shape[0] - 1 + dy, 1 + dx:m.shape[1] - 1 + dx]
    return out


def dilate(m: np.ndarray) -> np.ndarray:
    out = m.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            out[1:-1, 1:-1] |= m[1 + dy:m.shape[0] - 1 + dy, 1 + dx:m.shape[1] - 1 + dx]
    return out


def measure(shot: Path, empty: Path, mask_out: Path | None = None) -> dict:
    a = np.asarray(Image.open(shot).convert('RGB')).astype(np.float32)
    e = np.asarray(Image.open(empty).convert('RGB')).astype(np.float32)
    tree = erode(np.abs(a - e).max(-1) > DIFF)
    h, s, v = hsv(a / 255)
    leaf = tree & (h >= 40) & (h <= 160)
    if not leaf.any():
        return {'shot': shot.name, 'leafPixels': 0, 'pale': None}
    s0 = float(np.median(s[leaf]))
    v0 = float(np.median(v[leaf]))
    pale = tree & (s < SAT_K * s0) & (v > VAL_K * v0)
    pale = dilate(erode(pale)) & pale
    base = int((leaf | pale).sum())
    if mask_out:
        vis = (a * 0.35).astype(np.uint8)
        vis[leaf & ~pale] = (40, 140, 40)
        vis[pale] = (255, 0, 255)
        Image.fromarray(vis).save(mask_out)
    return {'shot': shot.name, 'leafPixels': base, 'palePixels': int(pale.sum()), 'pale': round(int(pale.sum()) / base, 5),
            'medianSat': round(s0, 3), 'medianVal': round(v0, 3)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('shot', nargs='?')
    ap.add_argument('empty', nargs='?')
    ap.add_argument('--dir')
    ap.add_argument('--empty', dest='empty_dir')
    ap.add_argument('--sets', default='pale')
    ap.add_argument('--mask')
    ap.add_argument('--json', action='store_true')
    o = ap.parse_args()
    rows = []
    if o.dir:
        d, ed = Path(o.dir), Path(o.empty_dir or o.dir)
        for sname in o.sets.split(','):
            for f in sorted(d.glob(f'{sname}-*.png')):
                ef = ed / f.name.replace(f'{sname}-', f'{sname}-empty-', 1)
                if ef.exists():
                    rows.append(measure(f, ef))
    elif o.shot and o.empty:
        rows.append(measure(Path(o.shot), Path(o.empty), Path(o.mask) if o.mask else None))
    else:
        ap.error('give <shot> <empty> or --dir')
    if o.json:
        print(json.dumps(rows, indent=1))
    else:
        for r in rows:
            print(f"{r['shot']:<28} pale {100 * (r['pale'] or 0):6.2f} %  of {r['leafPixels']} leaf px"
                  f"  (median S {r.get('medianSat')}, V {r.get('medianVal')})")


if __name__ == '__main__':
    sys.exit(main())
