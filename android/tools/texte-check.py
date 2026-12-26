#!/usr/bin/env python3
"""Längen der Store-Texte prüfen: Titel 30, kurz 80, lang 4000 Zeichen."""
import re
from pathlib import Path

text = (Path(__file__).resolve().parent.parent / "store" / "texte.md").read_text(encoding="utf-8")
bad = 0
for block in text.split("\n## ")[1:]:
    lang = block.split("\n", 1)[0]
    rows = re.findall(r"\*\*[^*]+:\*\* (.+)", block)
    long = block.split(":**\n", 1)[1].strip()
    for name, value, most in (("Titel", rows[0], 30), ("Kurz", rows[1], 80), ("Lang", long, 4000)):
        ok = len(value) <= most
        bad += not ok
        print(f"{'ok ' if ok else 'ZU LANG'} {lang}: {name} {len(value)}/{most}")
raise SystemExit(bad)
