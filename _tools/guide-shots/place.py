#!/usr/bin/env python3
"""Insert the guide figures from figures.json into the guide pages of one language.

    /usr/local/bin/python3.13 -I _tools/guide-shots/place.py             # English (guide/...)
    /usr/local/bin/python3.13 -I _tools/guide-shots/place.py --lang de   # de/guide/...
    ... --check   only report, write nothing

For each page it first removes every line that starts with <figure class="guide-shot"
and every old <figure class="mini-phone qa-shot"> line, then inserts each figure after
the line found by anchor + after (see figures.json). It stops with an error if an
anchor is missing or if the line found has a different tag from after_tag.
For a translation, pass --alt FILE: a JSON object {"<page path>": ["alt 1", "alt 2", ...]}
with one HTML-escaped alt per figure, in the order of figures.json. Without it the
English alt is used (only correct for --lang en).
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(os.path.dirname(HERE))


def figure_html(fig, alt):
    return (f'<figure class="{fig["class"]}"><img src="{fig["src"]}" width="{fig["width"]}" '
            f'height="{fig["height"]}" loading="lazy" decoding="async" alt="{alt}"></figure>')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="en")
    ap.add_argument("--alt")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    with open(os.path.join(HERE, "figures.json"), encoding="utf-8") as fh:
        cfg = json.load(fh)
    alts = {}
    if args.alt:
        with open(args.alt, encoding="utf-8") as fh:
            alts = json.load(fh)
    elif args.lang != "en":
        sys.exit("--alt is required for a language other than en")

    for page, spec in cfg["pages"].items():
        path = page if args.lang == "en" else f"{args.lang}/{page}"
        full = os.path.join(SITE, path)
        with open(full, encoding="utf-8") as fh:
            lines = fh.read().split("\n")
        lines = [l for l in lines if not l.startswith('<figure class="guide-shot')
                 and not l.startswith('<figure class="mini-phone qa-shot">')]
        inserts = []
        for i, fig in enumerate(spec["figures"]):
            hits = [n for n, l in enumerate(lines) if l.startswith(f'<h2 id="{fig["anchor"]}"')]
            if len(hits) != 1:
                sys.exit(f"{path}: anchor #{fig['anchor']} found {len(hits)} times")
            at = hits[0] + fig["after"]
            tag = re.match(r"<(\w+)", lines[at]).group(1)
            if tag != fig["after_tag"]:
                sys.exit(f"{path}: #{fig['anchor']}+{fig['after']} is <{tag}>, expected <{fig['after_tag']}>")
            if args.lang == "en" and not lines[at].startswith(fig["after_marker_en"]):
                sys.exit(f"{path}: #{fig['anchor']}+{fig['after']} does not start with the English marker")
            alt = alts[page][i] if alts else fig["alt_en"]
            inserts.append((at, figure_html(fig, alt)))
        for at, html in sorted(inserts, key=lambda x: x[0], reverse=True):
            lines.insert(at + 1, html)
        print(f"{path}: {len(inserts)} figure(s)")
        if not args.check:
            with open(full, "w", encoding="utf-8") as fh:
                fh.write("\n".join(lines))


if __name__ == "__main__":
    main()
