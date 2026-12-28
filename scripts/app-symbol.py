#!/usr/bin/env python3
"""App-Symbol „Himmel" (Stefan, 28.12.2026, 11:19: „lass dir was Geileres einfallen, das Blau mittig mit der Kante sieht kacke aus").
Ersetzt „Zwei Bänder". Das S ist eine einzige Form ohne Naht: gewölbt, von oben beleuchtet, das Licht läuft weich aus.
App-Symbol: weißes S auf Himmelblau. Auf hellen und dunklen Flächen (Website, Tabs, Mails, Dynamic Island): dasselbe S in Blau, die
Farbe läuft das S entlang. Dunkler Modus (Stefan, 28.12.2026, 12:26): dasselbe weiße S auf Abendblau. Wölbung und Schatten sind
seit 12:26 Uhr zurückgenommen („minimal weniger 3d“). Das S füllt 72 % der Höhe.
Schreibt alle Symbole: iPhone, Dynamic Island, Android, Mac, Web-App, Play Store, Browser, Mails und das S neben
dem Schriftzug. Lade- und Anmeldezeichen gehören nicht dazu: die bleiben weiß eingelassen. Danach ?v= in layout.tsx und manifest.ts erhöhen.
Aufruf: python3 scripts/app-symbol.py   (braucht cairosvg, numpy, scipy, opencv-python-headless und Pillow)"""
import base64, io, re
from pathlib import Path
import cairosvg
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd, sparse
from scipy.sparse.linalg import spsolve

R = Path(__file__).resolve().parent.parent
FORM = (R / "scripts/logo/stundello-s-form.svg").read_text()
D = re.search(r' d="([^"]+)"', FORM)[1]
BW, BH = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', FORM).groups())
N, HOCH = 2048, .72

# Farben: das blaue S von seinem oberen zum unteren Ende, das weiße S vom Schatten ins Licht, der Himmel von oben nach unten.
BLAU = ((0, "#93D0FF"), (.42, "#58ABF8"), (.66, "#4297F2"), (1, "#74C5FF"))
WEISS = ((0, "#A9D2FB"), (.3, "#CFE6FD"), (.62, "#F1F8FF"), (.85, "#FFFFFF"))
HIMMEL = ((0, "#A5D8FF"), (.5, "#66B3FA"), (1, "#3587EA"))
ABEND = ((0, "#4A95E6"), (.5, "#2A6CC6"), (1, "#143F8E"))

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


def felder(n=512):
    """Wölbung (am Rand 0, innen 1) und Weg entlang des S (oberes Ende 0, unteres Ende 1), beide ohne jede Naht gelöst."""
    m = maske(n) > .5; ys, xs = np.nonzero(m); K = len(ys); r = np.arange(K); idx = -np.ones((n, n), int); idx[ys, xs] = r
    nachbar = [idx[ys + a, xs + b] for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0))]
    N4 = sum(sparse.csr_matrix((np.ones((q >= 0).sum()), (r[q >= 0], q[q >= 0])), (K, K)) for q in nachbar)
    h = np.zeros((n, n), np.float32); h[ys, xs] = spsolve((sparse.diags(np.full(K, 4.)) - N4).tocsc(), np.ones(K))
    anfang, ende = ((xs - n * x) ** 2 + (ys - n * y) ** 2 < (n * .055) ** 2 for x, y in ((.67, .24), (.33, .765)))
    fest = anfang | ende; frei_ = sparse.diags((~fest).astype(float))
    w = np.zeros((n, n), np.float32); w[ys, xs] = spsolve((frei_ @ (sparse.diags(np.asarray(N4.sum(1)).ravel()) - N4) + sparse.diags(fest.astype(float))).tocsc(), ende.astype(float))
    w = w[tuple(nd.distance_transform_edt(~m, return_distances=False, return_indices=True))]
    gross = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_CUBIC)
    return np.clip(gross(h / h.max()), 0, 1), gross(w)


weich = lambda a, r: cv2.GaussianBlur(a, (0, 0), r * N)
M = maske(N)
innen = lambda a, r: weich(a * M, r) / np.maximum(weich(M, r), 1e-3)
stufe = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))


def zeichen():
    """Weißes und blaues S, N × N, durchsichtiger Grund."""
    h, w = felder(); w = innen(w, .016)
    z = weich(np.sqrt(weich(h, .0025) + .004), .0215) * .05 * N; gy, gx = np.gradient(z)
    licht = (gx * .28 + gy * .8 + .75) / np.sqrt(gx ** 2 + gy ** 2 + 1); licht = innen(licht, .009)
    a, b = np.percentile(licht[M > .9][::7], [1, 97]); licht = np.clip((licht - a) / (b - a), 0, 1)
    blau = ueber(verlauf(w, BLAU), farbe("#1C6FDA"), (1 - stufe(0, .75, licht)) * .24)
    blau = ueber(blau, farbe("#FFFFFF"), stufe(.55, 1, licht) * .13)
    return [Image.fromarray((np.dstack([np.clip(c, 0, 1), M]) * 255).round().astype(np.uint8), "RGBA") for c in (verlauf(1 - (1 - licht) * .6, WEISS), blau)]


W, S = zeichen()


def schatten(farbton, stark, tief, breit, nah=0.):
    a = weich(np.roll(M, round(tief * N), 0), breit) * stark
    if nah: a = 1 - (1 - a) * (1 - weich(np.roll(M, round(.006 * N), 0), .007) * nah)
    i = Image.new("RGBA", (N, N), farbton); i.putalpha(Image.fromarray((a * 255).round().astype(np.uint8))); return i


WEISS_GANZ = Image.alpha_composite(schatten("#1660C4", .27, .022, .030, .13), W)
DUNKEL_GANZ = Image.alpha_composite(schatten("#07245A", .34, .022, .030, .15), W)


def boden(px, art="himmel"):
    y, x = np.mgrid[0:px, 0:px].astype(np.float32) / max(1, px - 1)
    farben, glanz, stark = (ABEND, "#8CC8FF", .22) if art == "dunkel" else (HIMMEL, "#FFFFFF", .26)
    c = ueber(verlauf(y * .86 + x * .14, farben), farbe(glanz), np.exp(-(((x - .34) / .5) ** 2 + ((y - .1) / .42) ** 2)) * stark)
    return Image.fromarray((c * 255).round().astype(np.uint8)).convert("RGBA")


def bild(px, hoch=HOCH, grund="himmel", q=None):
    """Quadrat px × px, das S füllt `hoch` der Höhe. Ohne Grund: nur das blaue S."""
    s = round(px * hoch / HOCH); q = (q or {"himmel": WEISS_GANZ, "dunkel": DUNKEL_GANZ}.get(grund, S)).resize((s, s), Image.LANCZOS)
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
# Android legt Grund (derselbe Verlauf, ic_launcher_background.xml) und Zeichen selbst übereinander; sichtbar sind nur die mittleren zwei Drittel.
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
