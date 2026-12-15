#!/usr/bin/env python3
"""Erzeugt den Vordergrund des adaptiven Android-Icons aus dem iOS-Icon.

Aufruf (im Ordner android/):  python3 tools/make-icon.py
Braucht Pillow. Liest ios/Schifta/Assets.xcassets/AppIcon.appiconset/icon-1024.png,
loest das weisse Zeichen vom orangen Verlauf und legt es mittig in die sichere
Zone (60 von 108 dp). Die Verlaufsfarben oben/unten werden ausgegeben — sie
gehoeren nach res/values/colors.xml (icon_top, icon_bottom).
"""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
import sys
src = Image.open(sys.argv[1] if len(sys.argv) > 1 else root / "ios/Schifta/Assets.xcassets/AppIcon.appiconset/icon-1024.png").convert("RGB")
w, h = src.size
px = src.load()
out = Image.new("RGBA", (w, h), (255, 255, 255, 0))
op = out.load()
for y in range(h):
    bg = px[2, y]
    for x in range(w):
        r, g, b = px[x, y]
        a = min((r - bg[0]) / max(1, 255 - bg[0]), (g - bg[1]) / max(1, 255 - bg[1]))
        op[x, y] = (255, 255, 255, int(round(max(0.0, min(1.0, a)) * 255)))
box = out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
glyph = out.crop(box)
size = 432
target = int(size * 60 / 108)
scale = target / max(glyph.size)
glyph = glyph.resize((round(glyph.size[0] * scale), round(glyph.size[1] * scale)), Image.LANCZOS)
canvas = Image.new("RGBA", (size, size), (255, 255, 255, 0))
canvas.paste(glyph, ((size - glyph.size[0]) // 2, (size - glyph.size[1]) // 2), glyph)
dest = root / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png"
canvas.save(dest, optimize=True)
print("Zeichen:", box, "->", dest)
print("icon_top    #%02X%02X%02X" % px[2, 2])
print("icon_bottom #%02X%02X%02X" % px[2, h - 3])
