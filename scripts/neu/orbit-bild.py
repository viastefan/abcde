# Malt public/media/gemalt/orbit.webp (und -m): Nellos Seide als Fläche, Weiß, Hellblau, ein Blauband, etwas Rosé und Beige (Stefan, 30.12.2026). Aufruf: python3 scripts/neu/orbit-bild.py
import numpy as np
from PIL import Image
B, H = 2200, 1375
y, x = np.mgrid[0:H, 0:B].astype(np.float32); x /= H; y /= H
def verzerrt(x, y, s):
    for k, (a, f) in enumerate([(.34, 1.5), (.17, 2.9), (.075, 5.3)]):
        p = s * 1.7 + k * 2.1
        x, y = x + a * np.sin(f * y + p + .8 * np.sin(f * .7 * x + p)), y + a * np.sin(f * .9 * x + 1.3 * p + .7 * np.cos(f * .6 * y - p))
    return x, y
u, v = verzerrt(x, y, 2.6)
w = u * .82 + v * .57
faden = sum(np.sin(w * f + 2.2 * np.sin(v * g + f) + f) * a for f, g, a in [(38, 1.3, .5), (83, 2.1, .3), (171, 1.7, .2)])
stufen = [(0, (252, 253, 255)), (.13, (226, 239, 255)), (.25, (168, 208, 252)), (.33, (92, 154, 240)), (.385, (52, 96, 208)), (.44, (128, 162, 236)), (.52, (212, 222, 249)), (.60, (246, 232, 234)), (.70, (249, 240, 229)), (.80, (253, 251, 248)), (.90, (222, 237, 255)), (1, (252, 253, 255))]
q = (w * .52 + .017 * faden + .05) % 1
# mehr Dunkelblau in den Feldern (Stefan, 31.12.2026)
tief = sorted([s for s in stufen if not .3 < s[0] < .5] + [(.315, (96, 156, 242)), (.355, (52, 104, 220)), (.395, (28, 62, 182)), (.43, (44, 86, 204)), (.475, (138, 168, 238))])
o, f = np.array([s[0] for s in tief]), np.array([s[1] for s in tief], np.float32)
bild = np.stack([np.interp(q, o, f[:, k]) for k in range(3)], -1)
licht = 1 + .028 * faden[..., None] * np.clip(1.4 - np.abs(q - .4) * 2, .25, 1)[..., None]
bild = np.clip(255 - (255 - bild) * licht * .9, 0, 255)
bild += np.random.default_rng(3).normal(0, 1.1, bild.shape)
im = Image.fromarray(np.clip(bild, 0, 255).astype(np.uint8))
im.save("public/media/gemalt/orbit.webp", quality=93); im.resize((1100, 688), Image.LANCZOS).save("public/media/gemalt/orbit-m.webp", quality=92)

# Dasselbe im Hochformat für die Leiste im App-Fenster
B, H = 700, 1500
y, x = np.mgrid[0:H, 0:B].astype(np.float32); x /= B; y /= B
u, v = verzerrt(x * .9, y * .9, 1.1)
w = v * .5 + u * .3
faden = sum(np.sin(w * f + 2.2 * np.sin(u * g + f) + f) * a for f, g, a in [(38, 1.3, .5), (83, 2.1, .3), (171, 1.7, .2)])
q = (w * .8 + .014 * faden + .02) % 1
o, farben = np.array([s[0] for s in stufen]), np.array([s[1] for s in stufen], np.float32)
bild = np.stack([np.interp(q, o, farben[:, k]) for k in range(3)], -1)
bild = 255 - (255 - bild) * .9 * (1 + .028 * faden[..., None])
# rechts gespiegelt angehängt: so lässt sich das Bild ohne Kante nebeneinander legen
bild = np.concatenate([bild, bild[:, ::-1]], 1)
Image.fromarray(np.clip(bild + np.random.default_rng(4).normal(0, 1.1, bild.shape), 0, 255).astype(np.uint8)).save("public/media/gemalt/orbit-hoch.webp", quality=92)
