"""Telefon in der Hand am Türschild (SiteSchild.tsx): Rand silberweiß statt schwarz, ohne Uhr, Akku und Kamerabalken (Stefan, 31.12.2026: „bei Mockups schwarzen Rand weg").
Die Lage des Telefons kommt aus der Ebene hand-s1.webp, sie deckt genau den Bildschirm. Nur Dunkles, Farbloses im runden Umriss wird hell, Finger und Ärmel bleiben. Ändert die Bilder an Ort und Stelle; vorher die alten aus dem Verlauf holen (Commit 7041c9d9). Aufruf: python3 scripts/neu/hand-weiss.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
O = "public/media/neu/geraete/hand"
im = Image.open(O + ".webp").convert("RGBA"); decke = np.asarray(Image.open(O + "-s1.webp").convert("RGBA"))[..., 3] > 128
# Vier Kanten des Bildschirms: von innen nach außen gehen, Gerade durch die Mitte jeder Kante, dann schneiden.
grob = np.array([(68, 220), (500, 60), (822, 960), (408, 1102)], float); mitte = grob.mean(0); kanten = []
for i in range(4):
    p, q = grob[i], grob[(i + 1) % 4]; aus = (p + q) / 2 - mitte; r = (q - p) / np.linalg.norm(q - p); n = np.array([r[1], -r[0]]); n *= np.sign(n @ aus); P = []
    for s in (np.r_[np.linspace(.1, .24, 29), np.linspace(.76, .9, 29)] if i == 0 else np.linspace(.3, .7, 41)):  # oben links und rechts vom Kamerabalken
        o = p + (q - p) * s - n * 60; d = [k for k in range(130) if decke[tuple(np.clip((o + n * k).round().astype(int)[::-1], 0, (decke.shape[0] - 1, decke.shape[1] - 1)))]]
        if d: P.append(o + n * d[-1])
    P = np.array(P)
    if i == 0:  # auf jeder Seite nur die äußersten Punkte: dort liegt die gerade Oberkante, nicht die Rundung
        l = (P - p) @ r < np.linalg.norm(q - p) / 2; P = np.concatenate([T[np.argsort((T - p) @ n)[-6:]] for T in (P[l], P[~l])])
    c = P.mean(0); kanten.append((c, np.linalg.svd(P - c)[2][0]))
def schnitt(a, b): t = np.linalg.solve(np.array([a[1], -b[1]]).T, b[0] - a[0]); return a[0] + a[1] * t[0]
ecken = [schnitt(kanten[3], kanten[0]), schnitt(kanten[0], kanten[1]), schnitt(kanten[1], kanten[2]), schnitt(kanten[2], kanten[3])]; print([tuple(e.round(1)) for e in ecken])
B, H, F = 780, 1696, 2
M, r = [], []
for (u, v), (px, py) in zip([(0, 0), (B, 0), (B, H), (0, H)], [e * F for e in ecken]):
    M += [[px, py, 1, 0, 0, 0, -u * px, -u * py], [0, 0, 0, px, py, 1, -v * px, -v * py]]; r += [u, v]
k = np.linalg.solve(np.array(M), np.array(r, float))
def umriss(rand, ecke):
    m = Image.new("L", (round(B + 2 * rand), round(H + 2 * rand))); ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), ecke, fill=255)
    km = k.copy(); km[:3] += rand * np.r_[k[6:], 1]; km[3:6] += rand * np.r_[k[6:], 1]
    return np.asarray(m.transform((im.width * F, im.height * F), Image.PERSPECTIVE, km, Image.BICUBIC).resize(im.size, Image.LANCZOS)).astype(float) / 255
aussen, kern = umriss(54, 160), umriss(43, 150)
a = np.asarray(im).astype(float); hoch, tief = a[..., :3].max(2), a[..., :3].min(2)
dunkel = ((hoch < 120) & (hoch - tief < 30)).astype(np.uint8) * 255; dunkel = np.asarray(Image.fromarray(dunkel).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.1))).astype(float) / 255 * np.clip((60 - (hoch - tief)) / 20, 0, 1)
schirm = umriss(0, 104); w = (dunkel * aussen * (1 - schirm))
balken = np.zeros_like(w); s = np.asarray(Image.open(O + "-s1.webp").convert("RGBA"))[..., 3] / 255; balken = np.clip(schirm - s, 0, 1) * (hoch < 150)  # Kamerabalken: wird wie der Schirm daneben
ton = 205 + 46 * kern + np.clip(hoch - 40, 0, 60) * .15; a[..., :3] = a[..., :3] * (1 - w[..., None]) + ton[..., None] * np.array([.985, .99, 1.]) * w[..., None]
g = np.asarray(Image.fromarray((balken * 255).astype("uint8")).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1))).astype(float)[..., None] / 255 * schirm[..., None]; a[..., :3] = a[..., :3] * (1 - g) + np.array([232., 235., 241.]) * g
im = Image.fromarray(a.clip(0, 255).astype("uint8"), "RGBA")
UHR, NETZ = [(92, 206), (138, 184), (150, 212), (104, 234)], [(404, 92), (486, 60), (498, 86), (414, 120)]
def leeren(im):  # Uhrzeit, Netz und Akku in den zwei Ecken
    a = np.asarray(im).astype(float).copy()
    for e in (UHR, NETZ):
        m = Image.new("L", im.size); ImageDraw.Draw(m).polygon(e, fill=255); m = (np.asarray(m) > 0) & (a[..., 3] > 250); hell = a[..., :3].min(2)
        grund = np.median(a[m & (hell > np.percentile(hell[m], 60))][:, :3], 0); w = np.asarray(Image.fromarray(((m & (hell < grund.min() - 5)) * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))) / 255 * m
        a[..., :3] = a[..., :3] * (1 - w[..., None]) + grund * w[..., None]
    return Image.fromarray(a.clip(0, 255).astype("uint8"), "RGBA")
leeren(im).save(O + ".webp", quality=88, method=6, exact=True)
def enger(im):  # dunkler Saum am Rand der Ebene weg: die Deckung 3 Pixel nach innen
    im.putalpha(im.getchannel("A").filter(ImageFilter.MinFilter(7)).filter(ImageFilter.GaussianBlur(.9))); return im
def blau(im):  # die gewählte Marke „Alles glänzt" ist blau, nie schwarz
    a = np.asarray(im).astype(float).copy(); hell = a[..., :3].max(2); r, n, c = np.array([.935, -.355]), np.array([.355, .935]), np.array([456., 526.])
    feld = Image.new("L", im.size); ImageDraw.Draw(feld).polygon([tuple(c + r * l + n * h) for l, h in ((-76, -29), (76, -29), (76, 29), (-76, 29))], fill=255); feld = np.asarray(feld) > 0  # nur die Marke, nicht die Sterne darüber
    m = Image.fromarray(((hell < 90) & feld).astype("uint8") * 255).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.MinFilter(25)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.8))
    w = (np.asarray(m).astype(float) / 255 * feld)[..., None]; l = np.clip((hell - 20) / 225, 0, 1)[..., None]; a[..., :3] = a[..., :3] * (1 - w) + (np.array([10., 116., 232.]) * (1 - l) + 255 * l) * w
    return Image.fromarray(a.clip(0, 255).astype("uint8"), "RGBA")
for n in (1, 2, 3): (blau if n == 1 else lambda b: b)(enger(leeren(Image.open(f"{O}-s{n}.webp").convert("RGBA")))).save(f"{O}-s{n}.webp", quality=88, method=6, exact=True)
