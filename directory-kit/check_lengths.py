#!/usr/bin/env python3
"""Check every listing field in listing.md against the limit in its heading.

A field is a `### <name> (max N)` heading followed by a ```text block.
Prints each field with its length; exits 1 if a field is over its limit or contains a banned word.
"""
import pathlib
import re
import sys

BANNED = re.compile(r"\b(mcp|price|pricing|€|\$|subscription|subscribe|free plan|unlimited)\b", re.I)
NAME_FIELDS = ("name", "displayname")

text = (pathlib.Path(__file__).parent / "listing.md").read_text(encoding="utf-8")
fields = re.findall(r"^### ([^\n]+?) \(max (\d+)\)\n+```text\n(.*?)\n```", text, re.S | re.M)
if not fields:
    sys.exit("no fields found")
bad = 0
for name, limit, body in fields:
    n = len(body)
    status = "ok" if n <= int(limit) else "OVER"
    hit = None
    if name.lower().endswith(NAME_FIELDS) or "description" in name.lower() or "one-liner" in name.lower() or "prompt" in name.lower():
        m = BANNED.search(body)
        hit = m.group(0) if m else None
    if status != "ok" or hit:
        bad += 1
    print(f"{status:4} {n:5}/{limit:<5} {name}" + (f"  banned word: {hit}" if hit else ""))
sys.exit(1 if bad else 0)
