# Cream leaf cards in a lab render, by a fixed rule that does not depend on the picture's other leaves.
#
#   python scripts/lab_cream.py <shot.png> <empty.png> [--json] [--mask <out.png>]
#
# <empty.png> is the same camera with no tree (lab-sets.json shot set "pale-empty"): the sky and ground alone.
#
# The thresholds come from three cream cards marked in pale-5 (park-broadleaf/park seed 1, variant base, camera
# pale under-up, sRGB 0..255): (164, 159, 141), (145, 149, 118), (143, 153, 108): value 145..164, saturation 0.14..0.29,
# blue below green. Their green neighbours read (43, 53, 34), (55, 71, 23), (69, 84, 34): value under 90, saturation
# 0.38..0.68. The sky reads (195, 203, 212): blue above green.
#
#   tree pixel   = differs from the empty picture by more than 24 in some channel, and so do its 8 neighbours (the
#                  half-sky blends at every leaf's outline are left out);
#   cream pixel  = a tree pixel with value (max channel) >= 120, saturation (max - min) / max <= 0.35, and blue <= green
#                  (cream and grey-green, not the blue-grey sky through a gap), kept only where a 3 x 3 block of them
#                  fits (an opening: grey twigs and fringes are thinner);
#   cream share  = cream pixels / tree pixels;
#   cream cards  = connected cream regions of at least CARD_PX pixels at 1000 px picture width (scaled with the
#                  picture's width squared): one card's patch seen from 1.6 m under the crown is 30..400 px.
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

DIFF = 24
VALUE_MIN = 120
SAT_MAX = 0.35
CARD_PX = 30


def measure(shot: Path, empty: Path, mask_out: Path | None = None) -> dict:
    im = np.asarray(Image.open(shot).convert('RGB')).astype(float)
    em = np.asarray(Image.open(empty).convert('RGB')).astype(float)
    tree = nd.binary_erosion(np.abs(im - em).max(-1) > DIFF, np.ones((3, 3)))
    mx, mn = im.max(-1), im.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1)
    cream = tree & (mx >= VALUE_MIN) & (sat <= SAT_MAX) & (im[..., 2] <= im[..., 1])
    cream = nd.binary_opening(cream, np.ones((3, 3)))
    lab, n = nd.label(cream)
    sizes = nd.sum(cream, lab, range(1, n + 1)) if n else np.zeros(0)
    min_px = CARD_PX * (im.shape[1] / 1000) ** 2
    cards = []
    for i, sl in enumerate(nd.find_objects(lab)):
        if sizes[i] >= min_px:
            ys, xs = sl
            cards.append({'px': int(sizes[i]), 'x': int((xs.start + xs.stop) // 2), 'y': int((ys.start + ys.stop) // 2),
                          'rgb': [round(float(c)) for c in im[lab == i + 1].mean(0)]})
    cards.sort(key=lambda c: -c['px'])
    if mask_out:
        out = (im * 0.35).astype(np.uint8)
        out[cream] = [255, 0, 255]
        Image.fromarray(out).save(mask_out)
    return {'shot': str(shot), 'treePx': int(tree.sum()), 'creamPx': int(cream.sum()),
            'creamShare': round(float(cream.sum() / max(tree.sum(), 1)), 5), 'cards': len(cards), 'cardList': cards[:12]}


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('shot', type=Path)
    ap.add_argument('empty', type=Path)
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--mask', type=Path)
    a = ap.parse_args()
    r = measure(a.shot, a.empty, a.mask)
    if a.json:
        print(json.dumps(r, indent=1))
    else:
        print(f"{r['shot']}: cream {r['creamShare'] * 100:.3f}% of {r['treePx']} tree px, {r['cards']} cream cards")
        for c in r['cardList']:
            print(f"  {c['px']} px at ({c['x']}, {c['y']}) rgb {c['rgb']}")
