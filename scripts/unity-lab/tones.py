"""Median colour of sky, ground, trunk and crown in a reference photo and in lab shots, to set the lab light.

usage: tones.py ref=<img> lab=<img> [lab=<img> ...]
Boxes are fractions of the image (x0, y0, x1, y1): the reference is framed tighter than the lab shots.
The crown's median is over its non-sky pixels only.
"""
import sys
import numpy as np
from PIL import Image

BOXES = {
    'ref': {'sky': (0.02, 0.02, 0.15, 0.12), 'ground': (0.05, 0.90, 0.30, 0.97),
            'trunk': (0.48, 0.70, 0.52, 0.80), 'crown': (0.20, 0.15, 0.80, 0.50)},
    'lab': {'sky': (0.02, 0.02, 0.15, 0.10), 'ground': (0.05, 0.88, 0.30, 0.95),
            'trunk': (0.475, 0.70, 0.515, 0.78), 'crown': (0.15, 0.15, 0.85, 0.55)},
}


def sky_mask(a: np.ndarray) -> np.ndarray:
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    return ((b > g + 10) & (b > r + 10)) | ((lum > 150) & (abs(r - b) < 40) & (g - b < 25))


def main() -> None:
    for arg in sys.argv[1:]:
        kind, path = arg.split('=', 1)
        a = np.asarray(Image.open(path).convert('RGB')).astype(float)
        h, w = a.shape[:2]
        out = []
        for name, (x0, y0, x1, y1) in BOXES[kind].items():
            px = a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)].reshape(-1, 3)
            if name == 'crown':
                px = px[~sky_mask(px[None])[0]]
            m = np.median(px, 0)
            out.append(f"{name} ({m[0]:.0f},{m[1]:.0f},{m[2]:.0f}) L{0.3 * m[0] + 0.59 * m[1] + 0.11 * m[2]:.0f}")
        print(f"{kind:4} {path.split('/')[-2] + '/' + path.split('/')[-1]:28} " + '  '.join(out))


if __name__ == '__main__':
    main()
