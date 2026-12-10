"""Contact sheet for a lab step: the reference, then one labelled row per version (its shots side by side).

usage: sheet.py <out.jpg> <reference.png> <label>=<dir> [<label>=<dir> ...]
Each dir holds the shots a0.png, a45.png, a90.png (the lab's Shoot output).
"""
import sys
from PIL import Image, ImageDraw, ImageFont

H = 560
SHOTS = ["a0", "a45", "a90"]


def fit(img: Image.Image) -> Image.Image:
    return img.resize((round(img.width * H / img.height), H), Image.LANCZOS)


def main() -> None:
    out, ref_path, *rows = sys.argv[1:]
    font = ImageFont.truetype("arial.ttf", 26)
    ref = fit(Image.open(ref_path).convert("RGB"))
    lines = []
    for row in rows:
        label, d = row.split("=", 1)
        lines.append((label, [fit(Image.open(f"{d}/{s}.png").convert("RGB")) for s in SHOTS]))
    width = max(ref.width, *(sum(i.width for i in imgs) + 8 * (len(imgs) - 1) for _, imgs in lines))
    pad = 40
    sheet = Image.new("RGB", (width, (H + pad) * (len(lines) + 1)), "white")
    draw = ImageDraw.Draw(sheet)
    draw.text((8, 6), "Referens", fill="black", font=font)
    sheet.paste(ref, (0, pad))
    for k, (label, imgs) in enumerate(lines, start=1):
        y = (H + pad) * k
        draw.text((8, y + 6), f"{label}   (framifrån · 45° · från sidan)", fill="black", font=font)
        x = 0
        for img in imgs:
            sheet.paste(img, (x, y + pad))
            x += img.width + 8
    sheet.save(out, quality=88)
    print(out)


if __name__ == "__main__":
    main()
