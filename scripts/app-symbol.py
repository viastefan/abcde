#!/usr/bin/env python3
"""App-Symbol „Aurora Eis" (Stefan, 27.12.2026, 00:28: „Nimm Aurora Eis, aber noch besser", 00:30: „minimal größer, wie die
anderen Firmen"). Weißer Grund, darauf das S wie flüssiges Eis: Lichtbahnen von Weiß über Hellblau #4B9BF0 bis in ein tiefes
Azur, unten Türkis, weiche Lichtkante, das untere Band taucht unter dem oberen hervor. Das S füllt 70 % der Höhe.
Schreibt alle Symbole: iPhone, Android, Mac, Web-App, Play Store, Browser, Mails, Vorschaubild und das S neben dem Schriftzug.
Lade- und Anmeldezeichen gehören nicht dazu: die bleiben weiß eingelassen. Danach ?v= in layout.tsx und manifest.ts erhöhen.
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
N, HOCH = 2048, .70

GRUND = ((0, "#A9DBFF"), (.35, "#6DB8FC"), (.6, "#2F7FEB"), (1, "#3A93F5"))
TIEFE, KANTE = "#1450B8", "#3E92F2"
# Lichtbahnen: Mitte x, y, Länge, Dicke, Winkel, Farbe, Kraft
LICHT = ((.42, .27, .20, .040, -24, "#FFFFFF", .78), (.40, .42, .16, .045, -24, "#4AA3FA", .80), (.64, .54, .12, .070, 20, "#1A5FD6", .88),
         (.34, .69, .10, .070, -24, "#66E3FF", .95), (.60, .71, .14, .030, -24, "#C4EEFF", .95), (.47, .80, .14, .030, -24, "#2B7DEB", .60))

farbe = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
ueber = lambda c, f, a: c * (1 - a[..., None]) + f * a[..., None]


def malen(text):
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=text.encode()))).convert("RGBA")


def meister():
    """Das S in voller Größe mit durchsichtigem Grund, N × N."""
    k = N * HOCH / BH
    m = np.asarray(malen(f'<svg xmlns="http://www.w3.org/2000/svg" width="{N}" height="{N}"><path transform="translate({(N - BW * k) / 2},{(N - BH * k) / 2}) scale({k})" d="{D}"/></svg>'))[..., 3].astype(np.float32) / 255
    y, x = (np.mgrid[0:N, 0:N].astype(np.float32) / N - .5) * (.64 / HOCH) + .5
    # Der Raum ist sanft verbogen: so fließt das Licht, statt Flecken zu bilden.
    xw = x + .05 * np.sin(y * 9 + 1.1) + .03 * np.sin((x + y) * 13)
    yw = y + .05 * np.sin(x * 8 - .6) + .02 * np.sin((x - y) * 15)
    t = np.clip((yw - .18) / .64, 0, 1); c = np.broadcast_to(farbe(GRUND[0][1]), (N, N, 3)).copy()
    for (a, _), (b, f) in zip(GRUND, GRUND[1:]):
        u = np.clip((t - a) / (b - a), 0, 1); c = ueber(c, farbe(f), u * u * (3 - 2 * u))
    for a, b, lang, dick, w, f, kraft in LICHT:
        w = np.deg2rad(w); u = (xw - a) * np.cos(w) + (yw - b) * np.sin(w); v = -(xw - a) * np.sin(w) + (yw - b) * np.cos(w)
        c = ueber(c, farbe(f), np.exp(-(u * u / (2 * lang ** 2) + v * v / (2 * dick ** 2))) * kraft)
    # Kehle: das untere Band liegt unter dem oberen.
    ke = (y - .497) + (x - .5) * .34
    c = ueber(c, farbe(TIEFE), np.where(ke < 0, 0, np.exp(-np.clip(ke, 0, None) / .045)) * np.clip((x - .36) / .2, 0, 1) * np.clip((.74 - x) / .12, 0, 1) * .35)
    # Weiche Wölbung: Licht an der unteren Kante, Blau an der oberen. Nie Grau.
    r = N * .04; h = np.clip(nd.distance_transform_edt(m > .5) / r, 0, 1); h = nd.gaussian_filter(np.sqrt(np.clip(1 - (1 - h) ** 2, 0, 1)).astype(np.float32), N * .005)
    gy, gx = np.gradient(h); l = -(gy + gx * .55) * r
    c = ueber(c, 1., np.clip(l, 0, 1) ** 1.2 * .55); c = ueber(c, farbe(KANTE), np.clip(-l, 0, 1) ** 1.2 * .42)
    return Image.fromarray((np.dstack([np.clip(c, 0, 1), m]) * 255).round().astype(np.uint8), "RGBA")


S = meister()
SCHATTEN = Image.new("RGBA", (N, N), "#2F7FE2")
SCHATTEN.putalpha(Image.fromarray((nd.gaussian_filter(np.roll(np.asarray(S.getchannel("A").resize((N // 4, N // 4))).astype(np.float32), round(N * .008), 0), N * .0075) * .30).astype(np.uint8)).resize((N, N), Image.BICUBIC))
GANZ = Image.alpha_composite(SCHATTEN, S)


def bild(px, hoch=HOCH, grund=True, schatten=True):
    """Quadrat px × px, das S füllt `hoch` der Höhe."""
    s = round(px * hoch / HOCH); q = (GANZ if schatten else S).resize((s, s), Image.LANCZOS)
    b = Image.new("RGBA", (px, px), (255, 255, 255, 255 if grund else 0)); e = (px - s) // 2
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
# Android legt Grund (weiß, ic_launcher_background.xml) und Zeichen selbst übereinander; sichtbar sind nur die mittleren zwei Drittel.
bild(432, .45, grund=False).save(R / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png")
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
