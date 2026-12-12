#!/usr/bin/env python3
"""Build the usage-guide screenshots (img/guide/<id>.webp) from raw captures.

Run from anywhere:
    /usr/local/bin/python3.13 -I _tools/guide-shots/make.py            # all shots
    /usr/local/bin/python3.13 -I _tools/guide-shots/make.py tags-1 ... # some shots
Options: --raw-root DIR (folder with A01.png ...), --manifest FILE (default shots.json).

For each entry in shots.json: crop the raw capture, draw an optional brand-teal
ring around a control (nothing else is drawn), scale down (never up) to at most
max_width, and encode WebP with cwebp. If the file is over target_bytes, the
width steps down (never below 75% of the crop width). Over cap_bytes is an error.
It prints the exact pixel size (for width/height attributes), the byte size and
the CSS size class to use.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(os.path.dirname(HERE))
CWEBP = "/opt/homebrew/bin/cwebp"
SS = 4  # supersampling factor for anti-aliased rings
SOURCE_W = 1320  # full width of a 3x iPhone 17 Pro Max capture


def hex_rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def draw_rings(img, rings, crop, color, width):
    """Draw rounded rings (outside the box edge) on an RGB crop, anti-aliased."""
    if not rings:
        return img
    x_off, y_off = crop[0], crop[1]
    base = img.convert("RGBA")
    for ring in rings:
        x0, y0, x1, y1 = ring["box"]
        x0, x1 = x0 - x_off, x1 - x_off
        y0, y1 = y0 - y_off, y1 - y_off
        if x0 < 0 or y0 < 0 or x1 > img.width or y1 > img.height:
            raise SystemExit(f"ring {ring['box']} is outside the crop {crop}")
        pad = width + 2
        bx0, by0 = max(0, x0 - pad), max(0, y0 - pad)
        bx1, by1 = min(img.width, x1 + pad), min(img.height, y1 + pad)
        w, h = bx1 - bx0, by1 - by0
        layer = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        radius = ring.get("radius", min(x1 - x0, y1 - y0) / 2)
        d.rounded_rectangle(
            [(x0 - bx0) * SS, (y0 - by0) * SS, (x1 - bx0) * SS - 1, (y1 - by0) * SS - 1],
            radius=radius * SS,
            outline=hex_rgb(color) + (255,),
            width=width * SS,
        )
        layer = layer.resize((w, h), Image.LANCZOS)
        base.alpha_composite(layer, (bx0, by0))
    return base.convert("RGB")


def size_class(crop_w, crop_h, override=None):
    if override:
        return override
    if crop_h > 2000:
        return "guide-shot guide-shot--phone"
    frac = crop_w / SOURCE_W
    if frac >= 0.9:
        return "guide-shot"
    if frac >= 0.6:
        return "guide-shot guide-shot--s"
    return "guide-shot guide-shot--xs"


def encode(img, out_path, quality):
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, "in.png")
        img.save(png)
        subprocess.run(
            [CWEBP, "-quiet", "-q", str(quality), "-m", "6", "-sharp_yuv",
             "-metadata", "none", png, "-o", out_path],
            check=True,
        )
    return os.path.getsize(out_path)


def build(shot_id, entry, cfg, raw_root):
    src = os.path.join(raw_root, entry["src"])  # an absolute src ignores raw_root
    crop = entry["crop"]
    with Image.open(src) as im:
        im = im.convert("RGB")
        if crop[2] > im.width or crop[3] > im.height:
            raise SystemExit(f"{shot_id}: crop {crop} is outside {im.size}")
        img = im.crop(crop)
    img = draw_rings(img, entry.get("rings"), crop, cfg["ring_color"], cfg["ring_width"])

    out_dir = os.path.join(SITE, cfg["out_dir"])
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{shot_id}.webp")
    quality = entry.get("quality", cfg["quality"])
    width = min(entry.get("max_width", cfg["max_width"]), img.width)  # never upscale
    min_width = int(img.width * 0.75)
    while True:
        height = round(img.height * width / img.width)
        scaled = img if width == img.width else img.resize((width, height), Image.LANCZOS)
        size = encode(scaled, out, quality)
        if size <= cfg["target_bytes"] or width <= min_width:
            break
        width = max(min_width, int(width * 0.9))
    if size > cfg["cap_bytes"]:
        raise SystemExit(f"{shot_id}: {size} bytes is over the cap {cfg['cap_bytes']}")
    flag = "" if size <= cfg["target_bytes"] else "  (over target)"
    print(f"{shot_id:10} {width}x{height:<5} {size/1024:6.1f} KB  class=\"{size_class(img.width, img.height, entry.get('class'))}\"  "
          f"-> {os.path.relpath(out, SITE)}{flag}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--manifest", default=os.path.join(HERE, "shots.json"))
    ap.add_argument("--raw-root")
    args = ap.parse_args()
    with open(args.manifest, encoding="utf-8") as fh:
        cfg = json.load(fh)
    raw_root = args.raw_root or cfg["raw_root"]
    shots = cfg["shots"]
    ids = args.ids or list(shots)
    unknown = [i for i in ids if i not in shots]
    if unknown:
        sys.exit(f"unknown ids: {', '.join(unknown)}")
    for shot_id in ids:
        build(shot_id, shots[shot_id], cfg, raw_root)


if __name__ == "__main__":
    main()
