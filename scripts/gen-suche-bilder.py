#!/usr/bin/env python3
"""Logo für Suche und Social: das blaue S auf hellem, weißem Grund (Stefan, 02.01.2027).
python3 scripts/gen-suche-bilder.py [Pfad zur Manrope-woff2]
Schreibt: Favicons (public/icons/fav-hell-*.png, public/favicon.ico), das Logo für die strukturierten Daten (public/icons/logo-hell-512.png)
und das Teilen-Bild (public/og-stundello.png, public/og-image.png) aus scripts/logo/vorschaubild-hell.html (braucht Playwright: NODE_PATH=$(npm root -g)).
Das App-Icon (weißes S auf Blau: icon-*.png, apple-touch-icon.png) bleibt, wie es ist."""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw

R = Path(__file__).resolve().parent.parent
# Das S der Favicons (gleichmäßiges Blau wie fav-site-lm-*.png), scharf aus der Form gerechnet: scripts/logo/stundello-s-form.svg mit einem Verlauf.
FORM = (R / "scripts/logo/stundello-s-form.svg").read_text().replace("<path ", '<defs><linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5cb2fd"/><stop offset=".5" stop-color="#3e99f8"/><stop offset="1" stop-color="#338df4"/></linearGradient></defs><path fill="url(#v)" ', 1)
JS = """const { chromium } = require('playwright'); (async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.argv[3], height: +process.argv[4] } });
await p.goto(process.argv[1]); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400); await p.screenshot({ path: process.argv[2], omitBackground: true }); await b.close(); })();"""


def foto(adresse, ziel, b, h):
    subprocess.run(["node", "-e", JS, adresse, str(ziel), str(b), str(h)], check=True)


with tempfile.TemporaryDirectory() as t:
    (Path(t) / "s.html").write_text(f'<body style="margin:0;background:transparent">{FORM.replace("<svg ", chr(60) + "svg style=" + chr(34) + "display:block;height:1600px" + chr(34) + " ", 1)}</body>')
    foto(f"file://{t}/s.html", Path(t) / "s.png", 1213, 1600)
    MARK = Image.open(Path(t) / "s.png").convert("RGBA"); MARK = MARK.crop(MARK.getbbox())


def kachel(px, anteil, rund):
    """Blaues S mittig auf Weiß; groß gerechnet, dann verkleinert. rund = Eckenradius als Anteil der Kante (0 = volles Quadrat)."""
    G = 1536
    bild = Image.new("RGBA", (G, G), (255, 255, 255, 255))
    h = round(G * anteil); s = MARK.resize((round(h * MARK.width / MARK.height), h), Image.LANCZOS)
    bild.alpha_composite(s, ((G - s.width) // 2, (G - s.height) // 2))
    if rund:
        maske = Image.new("L", (G, G), 0); ImageDraw.Draw(maske).rounded_rectangle((0, 0, G - 1, G - 1), round(G * rund), fill=255); bild.putalpha(maske)
    return bild.resize((px, px), Image.LANCZOS)


for px in (16, 32, 48, 96, 192):
    kachel(px, .74 if px < 48 else .7, .22).save(R / f"public/icons/fav-hell-{px}.png", optimize=True)
kachel(48, .7, .22).save(R / "public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
kachel(512, .62, 0).convert("RGB").save(R / "public/icons/logo-hell-512.png", optimize=True)

schrift = sys.argv[1] if len(sys.argv) > 1 else ""
ziel = R / "public/og-stundello.png"
foto(f"file://{R}/scripts/logo/vorschaubild-hell.html?schrift=file://{schrift}", ziel, 1200, 630)
Image.open(ziel).convert("RGB").save(ziel, optimize=True); Image.open(ziel).save(R / "public/og-image.png", optimize=True)
print("fertig")
