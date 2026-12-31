"""Aufnahmen der iPhone-App für die Website: auf 780×1696 verkleinern und Uhr, Akku und Kamera oben herausnehmen (Stefan, 31.12.2026: „bei Mockups schwarzen Rand weg", nie Statusleiste).
Aufruf: python3 scripts/neu/app-schirme.py <Ordner mit den PNG aus dem Zweig website-bilder-ablage>"""
import sys
import numpy as np
from PIL import Image, ImageFilter
M = {"heute": "heute", "objekte": "objekte", "plan": "plan", "team": "team", "tag": "plan-tag", "woche": "plan-woche", "stunden": "stunden", "freigaben": "freigaben", "aufgaben": "aufgaben", "schicht": "s06", "nello": "s77", "schild": "s76", "live": "live", "zettel": "s36", "antwort": "s78"}
for name, datei in M.items():
    im = Image.open(f"{sys.argv[1]}/{datei}.png").convert("RGB").resize((780, 1696), Image.LANCZOS); a = np.asarray(im).astype(float).copy()
    seite = np.median(np.r_[a[60:110, :24].reshape(-1, 3), a[60:110, -24:].reshape(-1, 3)], 0)  # Ton der Seite neben Uhr und Kamera
    zeile = a[106:109].mean(0); zeile = np.where(np.abs(zeile - seite).max(1, keepdims=True) > 40, seite, zeile)
    zeile = np.asarray(Image.fromarray(np.tile(zeile[None], (9, 1, 1)).clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(14)))[4].astype(float)
    t = np.linspace(0, 1, 106)[:, None, None]; oben = seite * (1 - t) + zeile[None] * t; a[:106] = oben
    Image.fromarray(a.clip(0, 255).astype("uint8")).save(f"public/media/neu/app/handy-{name}.webp", quality=88, method=6)
