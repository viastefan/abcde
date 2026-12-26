#!/usr/bin/env python3
"""App-Symbol (Stefan, 26.12.2026, 14:00: „das Blau, unsere Akzentfarbe, als Hintergrund, das Zeichen darin weiß").
Grund ist die Akzentfarbe #5D7A98 mit einem Hauch Licht von oben, darauf das weiße S. Schreibt alle App-Symbole:
iPhone, Android, Mac, Web-App und Play Store. Danach die Nummer ?v= in layout.tsx und manifest.ts erhöhen.
Aufruf: python3 scripts/app-symbol.py   (braucht cairosvg und Pillow)"""
import io, re
from pathlib import Path
import cairosvg
from PIL import Image

R = Path(__file__).resolve().parent.parent
FORM = (R / "scripts/logo/stundello-s-form.svg").read_text()
D = re.search(r' d="([^"]+)"', FORM)[1]
BW, BH = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', FORM).groups())
OBEN, UNTEN = "#6C8AA9", "#516E8C"


def bild(px, hoch, grund=True, schatten=True):
    k = px * hoch / BH
    t = f'translate({(px - BW * k) / 2},{(px - BH * k) / 2}) scale({k})'
    # Weicher Schatten aus drei leicht versetzten Flächen: cairosvg kennt keine Weichzeichner.
    sh = "".join(f'<path transform="translate(0,{px * y}) {t}" fill="#22384F" fill-opacity="{a}" d="{D}"/>' for y, a in ((.005, .07), (.011, .05), (.018, .035))) if schatten else ""
    g = f'<rect width="{px}" height="{px}" fill="url(#g)"/>' if grund else ""
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" viewBox="0 0 {px} {px}"><defs>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{OBEN}"/><stop offset=".5" stop-color="#5D7A98"/><stop offset="1" stop-color="{UNTEN}"/></linearGradient></defs>
{g}{sh}<path transform="{t}" fill="#fff" d="{D}"/></svg>'''
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg.encode(), output_width=px, output_height=px))).convert("RGBA")


def voll(pfad, px, hoch=.58):
    bild(2048 if px > 200 else 1024, hoch).resize((px, px), Image.LANCZOS).convert("RGB").save(R / pfad, optimize=True)


voll("ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png", 1024)
voll("android/store/icon-512.png", 512)
voll("public/icons/icon-512.png", 512)
voll("public/icons/icon-192.png", 192)
voll("public/icons/icon-maskable-512.png", 512, .48)
voll("public/icons/apple-touch-icon.png", 180)
# Android legt Grund und Zeichen selbst übereinander; sichtbar sind nur die mittleren zwei Drittel.
bild(1728, .385, grund=False).resize((432, 432), Image.LANCZOS).save(R / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png", optimize=True)
# Mac: dieselbe Form wie bisher, sie steckt in der Durchsichtigkeit der Datei.
mac = R / "desktop/build/icon.png"
form = Image.open(mac).convert("RGBA").getchannel("A")
kasten = form.getbbox()
seite = kasten[2] - kasten[0]
neu = Image.new("RGBA", form.size)
neu.paste(bild(2048, .58).resize((seite, seite), Image.LANCZOS), kasten[:2])
neu.putalpha(form)
neu.save(mac, optimize=True)
