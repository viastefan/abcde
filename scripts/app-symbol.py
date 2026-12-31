#!/usr/bin/env python3
"""App-Symbol „Leuchtender Verlauf" (Stefan, 28.12.2026, 13:25: „noch geiler machen und weniger so stark 3d"). Ersetzt „Himmel".
Das S ist flach und weiß, ohne Wölbung und ohne harte Kante, unten rechts mit einem zarten hellblauen Schimmer. Dahinter läuft ein
leuchtendes Blau: oben links hell, unten links Cyan, rechts Azur. Dunkler Modus: dasselbe S auf Abendblau. Auf hellen und dunklen
Flächen (Website, Tabs, Mails, Dynamic Island): dasselbe S, gefüllt mit dem Verlauf. Das S füllt 70 % der Höhe.
Schreibt alle Symbole: iPhone, Dynamic Island, Android, Mac, Web-App, Play Store, Browser, Mails, Profilbild für Instagram und das S neben
dem Schriftzug. Lade- und Anmeldezeichen gehören nicht dazu: die bleiben weiß eingelassen. Danach ?v= in layout.tsx und manifest.ts erhöhen.
Aufruf: python3 scripts/app-symbol.py   (braucht cairosvg, numpy, opencv-python-headless und Pillow)"""
import base64, io, re
from pathlib import Path
import cairosvg
import cv2
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parent.parent
FORM = (R / "scripts/logo/stundello-s-form.svg").read_text()
D = re.search(r' d="([^"]+)"', FORM)[1]
BW, BH = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', FORM).groups())
N, HOCH = 2048, .70

# Je Grund: Verlauf von oben nach unten, dann Lichtflecken (Farbe, Mitte x, Mitte y, Weite, Stärke).
GRUND = {
    "himmel": (((0, "#74C6FF"), (.5, "#3C99FA"), (1, "#1C66E6")),
               (("#A6DEFF", .12, .02, .45, .75), ("#43CDFF", .02, .98, .45, .80), ("#2563E8", 1., .50, .42, .55))),
    "dunkel": (((0, "#3A8AE8"), (.5, "#1F5CC2"), (1, "#0F2F78")),
               (("#4FB4FF", .12, .02, .45, .45), ("#2FA0F0", .02, .98, .45, .50), ("#0C2C78", 1., .50, .42, .55))),
    # Füllung des S auf hellen und dunklen Flächen: oben etwas kräftiger, damit es auf Weiß steht.
    "zeichen": (((0, "#5DB6FD"), (.5, "#3C99FA"), (1, "#1C66E6")),
                (("#7CCBFF", .30, .12, .30, .60), ("#43CDFF", .22, .86, .30, .80), ("#2563E8", .85, .55, .30, .55))),
}

farbe = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
ueber = lambda c, f, a: c * (1 - a[..., None]) + f * a[..., None]


def verlauf(t, stufen):
    t = np.clip(t, 0, 1); c = np.broadcast_to(farbe(stufen[0][1]), t.shape + (3,)).copy()
    for (a, _), (b, f) in zip(stufen, stufen[1:]):
        u = np.clip((t - a) / (b - a), 0, 1); c = ueber(c, farbe(f), u * u * (3 - 2 * u))
    return c


def malen(text):
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=text.encode()))).convert("RGBA")


def maske(n):
    k = n * HOCH / BH
    return np.asarray(malen(f'<svg xmlns="http://www.w3.org/2000/svg" width="{n}" height="{n}"><path transform="translate({(n - BW * k) / 2},{(n - BH * k) / 2}) scale({k})" d="{D}"/></svg>'))[..., 3].astype(np.float32) / 255


weich = lambda a, r: cv2.GaussianBlur(a, (0, 0), r * N)
fleck = lambda x, y, cx, cy, r: np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / r ** 2)
rgba = lambda c, a: Image.fromarray((np.dstack([np.clip(c, 0, 1), a]) * 255).round().astype(np.uint8), "RGBA")
M = maske(N)


def flaeche(px, art="himmel", weite=1.):
    """Der leuchtende Verlauf. `weite` größer als 1: der Verlauf sitzt in der Mitte, der Rand läuft weiter (Android)."""
    y, x = (np.mgrid[0:px, 0:px].astype(np.float32) / max(1, px - 1) - .5) * weite + .5
    stufen, flecken = GRUND[art]; c = verlauf(y * .8 + (1 - x) * .2, stufen)
    for f, cx, cy, r, stark in flecken: c = ueber(c, farbe(f), fleck(x, y, cx, cy, r) * stark)
    return c


def zeichen():
    """Weißes S mit Schimmer und S im Verlauf, N × N, durchsichtiger Grund."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / (N - 1)
    return rgba(ueber(np.ones((N, N, 3), np.float32), farbe("#8CC6FF"), fleck(x, y, .70, .66, .30) * .62), M), rgba(flaeche(N, "zeichen"), M)


W, S = zeichen()
# Kein Schlagschatten, nur ein Hauch Tiefe, damit das S auf dem hellen Teil des Verlaufs steht.
WEISS_GANZ = Image.alpha_composite(rgba(np.broadcast_to(farbe("#0B3FA8"), (N, N, 3)), weich(M, .03) * .14), W)


def boden(px, art="himmel", weite=1.):
    return rgba(flaeche(px, art, weite), np.ones((px, px), np.float32))


def bild(px, hoch=HOCH, grund="himmel", q=None):
    """Quadrat px × px, das S füllt `hoch` der Höhe. Ohne Grund: nur das S im Verlauf."""
    s = round(px * hoch / HOCH); q = (q or (WEISS_GANZ if grund else S)).resize((s, s), Image.LANCZOS)
    b = boden(px, grund) if grund else Image.new("RGBA", (px, px), (255, 255, 255, 0)); e = (px - s) // 2
    if s <= px: b.alpha_composite(q, (e, e))
    else: b.alpha_composite(q.crop((-e, -e, -e + px, -e + px)))
    return b


def voll(pfad, px, hoch=HOCH, grund="himmel"):
    bild(px, hoch, grund).convert("RGB").save(R / pfad)


voll("ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png", 1024)
voll("ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024-dunkel.png", 1024, grund="dunkel")
# Getönt (iPhone „Einfärben"): nur Helligkeit auf Schwarz, die Farbe legt das System darüber.
Image.alpha_composite(Image.new("RGBA", (1024, 1024), "black"), bild(1024, grund=None, q=W)).convert("L").convert("RGB").save(R / "ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024-getoent.png")
voll("android/store/icon-512.png", 512)
voll("public/icons/icon-512.png", 512)
voll("public/icons/icon-192.png", 192)
voll("public/icons/icon-maskable-512.png", 512, .56)
voll("public/icons/apple-touch-icon.png", 180)
voll("public/icons/apple-touch-icon-dark.png", 180, grund="dunkel")
voll("scripts/logo/profilbild-instagram.png", 1080)
# Android legt Grund und Zeichen selbst übereinander; sichtbar sind nur die mittleren zwei Drittel.
boden(432, weite=1.5).convert("RGB").save(R / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_background.png")
bild(432, .47, grund=None, q=WEISS_GANZ).save(R / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png")
# Android „Designsymbole": nur die Form, ohne Schatten.
bild(432, .47, grund=None, q=W).save(R / "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_einfarbig.png")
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
    if p.exists(): bild(Image.open(p).width, .96, grund=None).save(p)


def huelle(pfad, i):
    b = io.BytesIO(); i.save(b, "PNG")
    (R / pfad).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><image width="256" height="256" href="data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}"/></svg>')


for p in ("public/favicon-app.svg", "public/favicon-site.svg", "public/favicon.svg", "public/icons/logo-mark.svg"): huelle(p, bild(192, .96, grund=None))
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

# Das Vorschaubild für geteilte Links (public/og-*.png) kommt aus scripts/logo/vorschaubild.html, 1200 × 630.
