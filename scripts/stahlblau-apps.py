#!/usr/bin/env python3
"""Graublau #5D7A98 und seine Abstufungen → Stahlblau #3F6FAE in iPhone, Android und Desktop (Stefan, 26.12.2026, 15:21).
Mehrfach ausführbar, nach jedem Zusammenführen laufen lassen. Avatar-Listen bleiben: gespeicherte Avatare verweisen auf ihre Werte."""
import re, pathlib, importlib.util, sys
R = pathlib.Path(__file__).resolve().parent.parent
sys.argv = ["", str(R / "scripts/keine")]
sp = importlib.util.spec_from_file_location("w", R / "scripts/web-stahlblau.py"); w = importlib.util.module_from_spec(sp); sp.loader.exec_module(w)
def um(m):
    x = m[2]; c = w.f(*(int(x[i:i + 2], 16) for i in (0, 2, 4)))
    if not c: return m[0]
    s = "%02x%02x%02x" % c
    return m[1] + (s.upper() if x == x.upper() else s)
n = 0
for d in ("ios", "android", "desktop"):
    for q in (R / d).rglob("*"):
        if q.suffix not in (".swift", ".kt", ".xml", ".js", ".html", ".css", ".ts") or "Avatar" in q.name or "node_modules" in q.parts or "build" in q.parts: continue
        t = o = q.read_text()
        t = re.sub(r"(0x(?:[fF]{2})?|#(?:[fF]{2})?)([0-9a-fA-F]{6})(?![0-9a-zA-Z])", um, t)
        if t != o: q.write_text(t); n += 1
print("geändert", n)
