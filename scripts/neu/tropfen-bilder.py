"""Bilder für die Tropfen im Kopf der Startseite (src/lib/tropfen.ts): 4 x 3 Felder zu je 800, sichtbar ist rund die Mitte (85 %). Immer aus den großen Originalen in public/photos, nie aus den kleinen Fassungen (Stefan, 31.12.2026: „ultra HD").
Hand mit Handy, App im Telefon (Rand fein weiß, nie schwarz, ohne Uhr und Kamera), Dashboard, Team. Gummihandschuhe nur auf EINEM Bild (Feld 10; Stefan, 31.12.2026). Aufruf: python3 scripts/neu/tropfen-bilder.py -> public/media/neu/tropfen.webp
Das Handfoto (public/photos/HAND-CREDIT.md) bekommt hier den echten Bildschirm der iPhone-App perspektivisch in das Display gesetzt."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S, F, A, G = 800, "public/photos/", "public/media/neu/app/", "public/media/gemalt/"
DISPLAY = [(473, 303), (821, 172), (1081, 899), (747, 1014)]  # Ecken des Displays im Handfoto: oben links, oben rechts, unten rechts, unten links

def auf(n): return Image.open(n).convert("RGB")
def schirm(ansicht): return auf(A + f"handy-{ansicht}.webp")  # schon ohne Uhr und Kamera (app-schirme.py)
def feld(im, mx, my, seite): return im.crop([round(v) for v in (mx - seite / 2, my - seite / 2, mx + seite / 2, my + seite / 2)]).resize((S, S), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.3, 55, 1))
def rund(b, h, r):
    m = Image.new("L", (b * 2, h * 2)); ImageDraw.Draw(m).rounded_rectangle((0, 0, b * 2 - 1, h * 2 - 1), r * 2, fill=255); return m.resize((b, h), Image.LANCZOS)

def loch(quelle, ecken):  # Kehrwert der Perspektive: von den Ecken im Foto (doppelt so fein) zurück auf die Vorlage
    b, h = quelle; q = [(px * 2, py * 2) for px, py in ecken]; M, r = [], []
    for (u, v), (px, py) in zip([(0, 0), (b, 0), (b, h), (0, h)], q):
        M += [[px, py, 1, 0, 0, 0, -u * px, -u * py], [0, 0, 0, px, py, 1, -v * px, -v * py]]; r += [u, v]
    return np.linalg.solve(np.array(M, float), np.array(r, float))
def hinein(im, k, ziel): return im.transform((ziel[0] * 2, ziel[1] * 2), Image.PERSPECTIVE, k, Image.BICUBIC).resize(ziel, Image.LANCZOS)  # doppelt so fein rechnen: saubere Kanten

def hand(ansicht, gespiegelt=False):
    im = auf(F + "hand-phone.jpg"); ecken = DISPLAY; app = schirm(ansicht); b, h = app.size
    a = np.asarray(im).astype(int); y, x = np.mgrid[0:im.height, 0:im.width]
    rest = (a.min(2) > 205) & (x > 800) & (x < 925) & (y > 178) & (x > 836 + .3575 * (y - 215) - 3) & (x < 853 + .285 * (y - 200) + 8) & (y < 560)  # alter Einsatz ragt hier über den Rahmen
    im.paste((17, 17, 20), (0, 0), Image.fromarray((rest * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(.8)))
    # Der Rand des Telefons wird silberweiß statt schwarz: alles Dunkle, Farblose im runden Umriss; Finger und Hintergrund bleiben (Stefan, 31.12.2026: „bei Mockups schwarzen Rand weg").
    k, m, n = loch(app.size, DISPLAY), 56, 55; km = k.copy(); km[:3] += m * np.r_[k[6:], 1]; km[3:6] += n * np.r_[k[6:], 1]
    ring = np.asarray(hinein(rund(b + 2 * m, h + 2 * n, 168), km, im.size)).astype(float) / 255
    a = np.asarray(im).astype(float); hoch, tief = a.max(2), a.min(2); dunkel = np.clip((132 - hoch) / 46, 0, 1) * np.clip((34 - (hoch - tief)) / 14, 0, 1)
    dunkel = np.asarray(Image.fromarray((dunkel * 255).astype("uint8")).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.9))).astype(float) / 255
    w = (dunkel * ring)[..., None]; hell = np.clip(226 + (hoch[..., None] - 20) * .32, 214, 252) * np.array([.985, .99, 1.])
    im = Image.fromarray(np.clip(a * (1 - w) + hell * w, 0, 255).astype("uint8"))
    if gespiegelt:
        im = im.transpose(Image.FLIP_LEFT_RIGHT); e = [(im.width - px, py) for px, py in DISPLAY]; ecken = [e[1], e[0], e[3], e[2]]
    app.putalpha(rund(b, h, 112)); lage = hinein(app.filter(ImageFilter.GaussianBlur(.6)), loch(app.size, ecken), im.size); im.paste(lage, (0, 0), lage); return im

def telefon(ansicht, grund, dreh, breit=398):
    g = auf(G + grund); s = min(g.size); im = feld(g, g.width / 2, g.height / 2, s)
    app = schirm(ansicht); h = round(breit * app.height / app.width); app = app.resize((breit, h), Image.LANCZOS)
    r = 9; hand_ = Image.new("RGBA", (breit + 2 * r, h + 2 * r)); koerper = Image.new("RGB", hand_.size, (252, 252, 254)); hand_.paste(koerper, (0, 0), rund(*hand_.size, 62)); hand_.paste(app, (r, r), rund(breit, h, 52))
    d = hand_.rotate(dreh, Image.BICUBIC, expand=True); ort = (S // 2 - d.width // 2, S // 2 - d.height // 2 + 131)
    sch = Image.new("L", (S, S)); sch.paste(d.getchannel("A"), (ort[0] + 8, ort[1] + 26)); im.paste((26, 52, 130), (0, 0), sch.filter(ImageFilter.GaussianBlur(30)).point(lambda v: v * .42)); im.paste(d, ort, d); return im

def foto(n, mx, my, seite):  # Lage und Größe in Teilen der Höhe
    im = auf(F + n); h = im.height; s = seite * h; return feld(im, min(max(mx * im.width, s / 2), im.width - s / 2), min(max(my * h, s / 2), h - s / 2), s)

h1, h2 = hand("schicht"), hand("tag", True)
FELDER = [
    feld(h1, 790, 590, 1080), feld(auf(A + "heute.webp"), 760, 345, 690), foto("schicht-start-mann.jpg", .5, .42, .84), foto("team-eingang.jpg", .6, .45, .9),
    telefon("schicht", "falte-1.webp", -9), foto("glas-reinigung-1.jpg", .52, .55, .9), feld(h2, 1600 - 790, 590, 1080), feld(auf(A + "plan.webp"), 760, 330, 660),
    foto("team-handy.jpg", .46, .4, .78), telefon("objekte", "falte-3.webp", 9), foto("sanitaer-detail-1.jpg", .62, .42, .54), foto("neu/buero-plan.webp", .5, .5, .95),
]
W = Image.new("RGB", (S * 4, S * 3))
for i, f in enumerate(FELDER): W.paste(f, (i % 4 * S, i // 4 * S))
W.save("public/media/neu/tropfen.webp", quality=84, method=6)
W.resize((1600, 1200), Image.LANCZOS).save("public/media/neu/tropfen-m.webp", quality=76, method=6)  # steht sofort da, die große Fassung kommt gleich danach
