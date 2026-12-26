#!/usr/bin/env python3
"""App-Symbol „Zwei Bänder" (Stefan, 27.12.2026: „Aurora Eis, aber besser", dann 00:47: „ein wenig zu liquid", „Hintergrund minimal
zu weiß"). Das S aus zwei klaren Bändern: oben helles Hellblau, unten ein tiefes Azur, das mit harter Kante unter dem oberen
hervorkommt. Grund oben weiß, unten ein Hauch Grau, wie bei ChatGPT und Safari. Das S füllt 72 % der Höhe.
Schreibt alle Symbole: iPhone, Dynamic Island, Android, Mac, Web-App, Play Store, Browser, Mails, Vorschaubild und das S neben
dem Schriftzug. Lade- und Anmeldezeichen gehören nicht dazu: die bleiben weiß eingelassen. Danach ?v= in layout.tsx und manifest.ts erhöhen.
Aufruf: python3 scripts/app-symbol.py   (braucht cairosvg, numpy, scipy und Pillow)"""
import base64, io, re
from pathlib import Path
import cairosvg
import numpy as np
from PIL import Image
from scipy import ndimage as nd

R = Path(__file__).resolve().parent.parent
FORM = (R / "scripts/logo/stundello-s-form.svg").read_text()
D = re.search(r' d="([^"]+)"', FORM)[1]
BW, BH = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', FORM).groups())
N, HOCH = 2048, .72

OBEN = ((0, "#8ECBFF"), (1, "#3F93F0"))
UNTEN = ((0, "#1B62DA"), (.55, "#2F80EA"), (1, "#50BCFF"))
TIEFE = "#0E48AE"
GRUND = ("#FFFFFF", "#E9EBEE")   # ab gut einem Drittel der Höhe läuft das Weiß in das Grau

farbe = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
ueber = lambda c, f, a: c * (1 - a[..., None]) + f * a[..., None]


def verlauf(t, stufen):
    t = np.clip(t, 0, 1); c = np.broadcast_to(farbe(stufen[0][1]), t.shape + (3,)).copy()
    for (a, _), (b, f) in zip(stufen, stufen[1:]):
        u = np.clip((t - a) / (b - a), 0, 1); c = ueber(c, farbe(f), u * u * (3 - 2 * u))
    return c


def malen(text):
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=text.encode()))).convert("RGBA")


def meister():
    """Das S in voller Größe mit durchsichtigem Grund, N × N."""
    k = N * HOCH / BH
    m = np.asarray(malen(f'<svg xmlns="http://www.w3.org/2000/svg" width="{N}" height="{N}"><path transform="translate({(N - BW * k) / 2},{(N - BH * k) / 2}) scale({k})" d="{D}"/></svg>'))[..., 3].astype(np.float32) / 255
    y, x = (np.mgrid[0:N, 0:N].astype(np.float32) / N - .5) * (.64 / HOCH) + .5
    w = np.deg2rad(-24); u = (x - .5) * np.cos(w) + (y - .5) * np.sin(w); v = -(x - .5) * np.sin(w) + (y - .5) * np.cos(w)
    ke = (y - .497) + (x - .5) * .34   # die Kante zwischen den Bändern
    c = ueber(verlauf((.26 - u) / .5 * .75 + (v + .33) / .33 * .25, OBEN), verlauf((.27 - u) / .54 * .8 + v / .33 * .2, UNTEN), np.clip(ke * N * .9 + .5, 0, 1))
    # Schatten des oberen Bandes auf dem unteren.
    c = ueber(c, farbe(TIEFE), np.where(ke < 0, 0, np.exp(-np.clip(ke, 0, None) / .05)) * np.clip((.8 - x) / .2, 0, 1) * np.clip((x - .36) / .12, 0, 1) * .45)
    # Nur eine feine Lichtkante unten.
    r = N * .0137; h = np.clip(nd.distance_transform_edt(m > .5) / r, 0, 1); h = nd.gaussian_filter(np.sqrt(np.clip(1 - (1 - h) ** 2, 0, 1)).astype(np.float32), N * .005)
    gy, gx = np.gradient(h); c = ueber(c, 1., np.clip(-(gy + gx * .55) * r, 0, 1) * .15)
    return Image.fromarray((np.dstack([np.clip(c, 0, 1), m]) * 255).round().astype(np.uint8), "RGBA")


S = meister()
SCHATTEN = Image.new("RGBA", (N, N), "#2F7FE2")
SCHATTEN.putalpha(Image.fromarray((nd.gaussian_filter(np.roll(np.asarray(S.getchannel("A").resize((N // 4, N // 4))).astype(np.float32), round(N * .008), 0), N * .0075) * .16).astype(np.uint8)).resize((N, N), Image.BICUBIC))
GANZ = Image.alpha_composite(SCHATTEN, S)


def boden(px):
    t = np.clip((np.arange(px) / max(1, px - 1) - .35) / .65, 0, 1)[:, None, None]; t = t * t * (3 - 2 * t)
    c = np.broadcast_to(farbe(GRUND[0]) * (1 - t) + farbe(GRUND[1]) * t, (px, px, 3))
    return Image.fromarray((c * 255).round().astype(np.uint8)).convert("RGBA")


def bild(px, hoch=HOCH, grund=True, schatten=True):
    """Quadrat px × px, das S füllt `hoch` der Höhe."""
    s = round(px * hoch / HOCH); q = (GANZ if schatten else S).resize((s, s), Image.LANCZOS)
    b = boden(px) if grund else Image.new("RGBA", (px, px), (255, 255, 255, 0)); e = (px - s) // 2
    if s <= px: b.alpha_composite(q, (e, e))
    else: b.alpha_composite(q.crop((-e, -e, -e + px, -e + px)))
    return b


def voll(pfad, px, hoch=HOCH):
    bild(px, hoch).convert("RGB").save(R / pfad)


voll("ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png", 1024)
voll("android/store/icon-512.png", 512)
voll("public/icons/icon-512.png", 512)
voll("public/icons/icon-192.png", 192)
voll("public/icons/icon-maskable-512.png", 512, .56)
voll("public/icons/apple-touch-icon.png", 180)
voll("public/icons/apple-touch-icon-dark.png", 180)
# Android legt Grund (derselbe Verlauf, ic_launcher_background.xml) und Zeichen selbst übereinander; sichtbar sind nur die mittleren zwei Drittel.
bild(432, .47, grund=False).save(R / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png")
# Mac: dieselbe Form wie bisher, sie steckt in der Durchsichtigkeit der Datei.
mac = R / "desktop/build/icon.png"
form = Image.open(mac).convert("RGBA").getchannel("A")
kasten = form.getbbox()
neu = Image.new("RGBA", form.size)
neu.paste(bild(kasten[2] - kasten[0]), kasten[:2])
neu.putalpha(form)
neu.save(mac)

# Browser und Mails: nur das Zeichen, damit es auch in 16 Pixeln groß steht.
for p in [*(R / "public/icons").glob("fav-*.png"), *(R / f"public/favicon-{n}.png" for n in (16, 32, 48)), R / "public/icons/mail-logo.png"]:
    if p.exists(): bild(Image.open(p).width, .96, grund=False, schatten=False).save(p)


def huelle(pfad, i):
    b = io.BytesIO(); i.save(b, "PNG")
    (R / pfad).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><image width="256" height="256" href="data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}"/></svg>')


for p in ("public/favicon-app.svg", "public/favicon-site.svg", "public/favicon.svg", "public/icons/logo-mark.svg"): huelle(p, bild(192, .96, grund=False, schatten=False))
huelle("public/icons/icon-any.svg", bild(256)); huelle("public/icons/icon-maskable.svg", bild(256, .56))


def frei(h):
    """Nur das S, knapp beschnitten, Höhe h."""
    k = S.crop(S.getchannel("A").getbbox()); return k.resize((round(k.width * h / k.height), h), Image.LANCZOS)


# Dynamic Island und Sperrbildschirm.
for n in ("S@2x.png", "S@3x.png"):
    p = R / "ios/StundelloWidget/Assets.xcassets/S.imageset" / n; g = Image.open(p).size
    frei(g[1]).resize(g, Image.LANCZOS).save(p)

# Das S neben dem Schriftzug auf der Website.
p = R / "public/brand/stundello-s-stahl.png"
frei(288).resize(Image.open(p).size, Image.LANCZOS).save(p)

# Vorschaubild für geteilte Links: heller Grund, Zeichen, Schriftzug in Tinte.
wort = (R / "scripts/logo/stundello-wort.svg").read_text()
wd = re.findall(r' d="([^"]+)"', wort)
wb, wh = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', wort).groups())
z, w = frei(216), 96 / wh
x = round((1200 - (z.width + 44 + wb * w)) / 2)
og = malen(f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f7f7f7"/><g transform="translate({x + z.width + 44},{315 - wh * w / 2}) scale({w})" fill="#141414">' + "".join(f'<path d="{d}"/>' for d in wd) + "</g></svg>")
og.alpha_composite(z, (x, 207))
for p in ("public/og-stundello.png", "public/og-image.png"): og.convert("RGB").save(R / p)
