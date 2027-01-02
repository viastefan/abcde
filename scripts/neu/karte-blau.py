#!/usr/bin/env python3
"""Die Karte der Website in Blau, für den Spot „Standort" (02.01.2027): läuft randlos durch den ganzen Streifen, Straßen hell, Häuser und Fluss dunkler, Schrift hell.
python3 scripts/neu/karte-blau.py  ->  public/media/neu/karte-blau.webp (aus karte.webp)"""
from pathlib import Path
from PIL import Image
R = Path(__file__).resolve().parents[2]
P = [(0, "eef5ff"), (120, "c6dcff"), (172, "2c64dc"), (205, "173da8"), (226, "1f56d6"), (238, "2665ea"), (246, "3478f3"), (255, "66a8ff")]
rgb = [(x, tuple(int(f[i:i + 2], 16) for i in (0, 2, 4))) for x, f in P]
def farbe(v):
    for (a, c), (b, d) in zip(rgb, rgb[1:]):
        if v <= b: k = (v - a) / (b - a); return tuple(round(c[i] + (d[i] - c[i]) * k) for i in range(3))
tafel = [farbe(v) for v in range(256)]
g = Image.open(R / "public/media/neu/karte.webp").convert("L")
Image.merge("RGB", [g.point([f[i] for f in tafel]) for i in range(3)]).save(R / "public/media/neu/karte-blau.webp", quality=82, method=6)
