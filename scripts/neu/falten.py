"""Hintergründe der Felder: geschwungene Falten wie im großen Feld hinter dem iPhone (orbit.webp), aber in Hellblau, Sand und Rosa,
mit feinen Linien und matt wie auf Pappe gedruckt (Stefan, 31.12.2026: "noch feiner, editorial, wie auf Pappe", danach "mehr an den Orbit anpassen" und "das Dunkelblau auch nutzen").
Aufruf: python3 scripts/neu/falten.py  ->  public/media/gemalt/falte-1..4.webp"""
import numpy as np
from PIL import Image
B, H = 1200, 1000
ton = dict(d1="#2447b4", d0="#3f74e2", b0="#74abf3", b1="#9cc8fa", b2="#bfdcfb", b3="#deebfc", l="#cfd8f7", w="#fdfdfe", u0="#150d4f", u1="#3316a8", u2="#6a21e0", u3="#b02be0", u4="#ee3d9c", u5="#ff7a4a", u6="#ffb45e", s1="#f6e7d2", s2="#fbf4e9", r1="#f3d9e0", r2="#f8e9ec")  # Farben des Orbits
BILDER = {  # Farben von links nach rechts mit Lage, Schwung und Phase der Falten
    1: ("w .0 b3 .09 b1 .2 b0 .3 d0 .37 d1 .42 d0 .455 l .54 b3 .64 r2 .76 r1 .84 s1 .94 s2 1.04 w 1.2", 0.13, 0.4),
    2: ("s2 .0 s1 .1 r1 .22 r2 .32 l .43 b1 .52 d0 .6 d1 .65 d0 .69 b1 .77 b3 .88 w .97 b3 1.2", -0.12, 1.2),
    3: ("b0 .0 d0 .07 d1 .12 d0 .16 b1 .25 l .35 b3 .46 w .56 r2 .68 r1 .78 s1 .9 s2 1.02 w 1.2", 0.15, 2.5),
    "plus": ("d1 .0 d0 .1 b0 .2 d0 .3 d1 .42 d0 .54 b0 .64 b1 .72 d0 .82 d1 .95 d0 1.2", 0.16, 0.9),  # Tarif Plus: Blau
    "ultra": ("u0 .0 u1 .13 u2 .26 u1 .36 u0 .46 u2 .56 u3 .66 u4 .76 u5 .86 u4 .95 u2 1.06 u0 1.2", 0.17, 2.2),  # Tarif Ultra: tiefes Violett bis Glut
    4: ("s1 .0 s2 .12 r2 .24 r1 .36 r2 .46 l .57 b2 .67 b0 .78 d0 .86 d1 .92 d0 .97 b1 1.06 l 1.2", 0.12, 4.0),
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
y, x = np.mgrid[0:H, 0:B]; x = x / B; y = y / H

def weich(a, r):  # weichzeichnen in beide Richtungen, Rand läuft herum
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.fftfreq(a.shape[1])[None]
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2))))
def relief(a):  # Licht von oben links
    g = np.roll(a, -1, 0) - np.roll(a, 1, 0) + np.roll(a, -1, 1) - np.roll(a, 1, 1); return g / g.std()

rng = np.random.default_rng(7)
korn = relief(weich(rng.normal(size=(H, B)), 1.1)); grob = relief(weich(rng.normal(size=(H, B)), 4))
wolke = weich(rng.normal(size=(H, B)), 60); wolke /= wolke.std()
faser = np.zeros((H, B))  # kurze, kaum sichtbare Papierfasern
for _ in range(900):
    a, l, px, py, k = rng.uniform(0, 6.3), rng.integers(10, 34), rng.uniform(0, B), rng.uniform(0, H), rng.uniform(-.05, .05)
    t = np.arange(l * 2) / 2; w = a + k * t
    faser[(py + np.cumsum(np.sin(w)) / 2).astype(int) % H, (px + np.cumsum(np.cos(w)) / 2).astype(int) % B] += rng.choice([-1, 1])
faser = weich(faser, .7)

for nr, (stufen, schwung, phase) in BILDER.items():
    z = stufen.split(); farbe = np.array([rgb(ton[c]) for c in z[::2]]); ort = np.array([float(v) for v in z[1::2]])
    zug = 1 + .3 * np.sin(2.2 * y + phase)
    u = .56 + (x - .5 + schwung * np.sin(3.1 * y + phase) + .03 * np.sin(6 * y + 5 * x)) * .95 * zug
    v = np.abs(u); v = np.where(v > 1.2, 2.4 - v, v)
    r = np.random.default_rng(nr if isinstance(nr, int) else len(nr) + 40); n = 9000; tafel = np.linspace(0, 1.25, n)
    def band(k):
        a = r.normal(size=k); t = np.linspace(0, k - 1, n); i = np.minimum(t.astype(int), k - 2); f = t - i; f = f * f * (3 - 2 * f); return a[i] * (1 - f) + a[i + 1] * f
    w = np.clip(tafel + .014 * band(22) + .006 * band(90), 0, 1.2)
    lut = np.stack([np.interp(w, ort, farbe[:, c]) for c in range(3)], 1)
    # feine Linien: viele schmale Falten, jede läuft an einer Seite weich aus und hat an der anderen eine zarte Kante
    kanten = np.sort(r.uniform(0, 1.25, 64)); tiefe = r.uniform(.05, .3, 64); schatten = np.zeros(n)
    for a, d in zip(kanten, tiefe):
        e = tafel - a; breite = r.uniform(.012, .05); schatten += np.where(e >= 0, d * np.exp(-e / breite), d * np.exp(-(e / .0011) ** 2))
    lut = 255 * (lut / 255) ** (1 + .62 * np.clip(schatten, 0, 1.1)[:, None])  # im eigenen Farbton, nie grau
    q = v / 1.25 * (n - 1); i = np.clip(q.astype(int), 0, n - 2); f = (q - i)[..., None]
    bild = lut[i] * (1 - f) + lut[i + 1] * f
    papier = 1.5 * korn + .8 * grob + .8 * wolke + 5 * faser
    bild = bild + papier[..., None] * np.array([1.0, 1.0, .96])
    im = Image.fromarray(np.clip(bild, 0, 255).astype("uint8"))
    if isinstance(nr, int): im.save(f"public/media/gemalt/falte-{nr}.webp", quality=80, method=6)
    else: im.resize((900, 750), Image.LANCZOS).save(f"public/media/gemalt/tarif-{nr}.webp", quality=82, method=6)
