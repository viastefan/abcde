"""Skizze geht in das fertige Haus über: oben nur Linien, unten gebaut (Motiv „entsteht"). python haus-mischen.py <ordner> <ziel>"""
import sys
import numpy as np
from PIL import Image, ImageFont, ImageDraw
o, ziel = sys.argv[1:3]
L = lambda n: np.asarray(Image.open(f"{o}/{n}.png").convert("RGBA"), float) / 255
def rand(a):  # der Schatten läuft zum Bildrand hin aus, nie eine Kante
    H, B = a.shape[:2]; x = np.minimum(np.arange(B), np.arange(B)[::-1]) / (B * .09); y = np.minimum(np.arange(H), np.arange(H)[::-1]) / (H * .05)
    k = np.clip(x, 0, 1)[None] * np.clip(y, 0, 1)[:, None]; weich = a[..., 3] < .55; a = a.copy(); a[..., 3] = np.where(weich, a[..., 3] * k, a[..., 3]); return a
def mix(a, b):
    H = a.shape[0]; y = np.linspace(0, 1, H)[:, None] + np.linspace(-.12, .12, H)[None]; m = np.clip((y - .42) / .26, 0, 1); m = (m * m * (3 - 2 * m))[..., None]
    al = a[..., 3:] * (1 - m) + b[..., 3:] * m; c = (a[..., :3] * a[..., 3:] * (1 - m) + b[..., :3] * b[..., 3:] * m) / np.maximum(al, 1e-4); return np.concatenate([c, al], 2)
bild = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8"))
hell, nacht = bild(rand(mix(L("skizze-tusche-buero"), L("studio-buero")))), bild(rand(mix(L("skizze-nacht-buero"), L("nacht-buero"))))
hell.save(f"{ziel}/haus-hell.png"); nacht.save(f"{ziel}/haus-nacht.png")
t, e, n = bild(L("skizze-tusche-buero")), bild(rand(L("skizze-entwurf-buero"))), bild(L("skizze-nacht-buero"))
S = Image.new("RGB", (1500, 1560), (247, 247, 248)); d = ImageDraw.Draw(S); d.rectangle((750, 780, 1500, 1560), fill=(5, 6, 8)); f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 34)
for (x, y), m, w, c in (((0, 0), t, "A  Nur Linien", 20), ((750, 0), e, "B  Linien mit Licht", 20), ((0, 780), hell, "C  Skizze wird gebaut", 20), ((750, 780), nacht, "C  im Dunkeln", 240)):
    k = m.resize((660, 660), Image.LANCZOS); S.paste(k, (x + 45, y + 90), k); d.text((x + 45, y + 36), w, font=f, fill=(c, c, c))
S.save(f"{ziel}/tafel.png")
