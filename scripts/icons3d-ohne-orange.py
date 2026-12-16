"""3D-Zeichen ohne Orange (Stefan, 16.12.2026): Orange wird Graphit, Goldgelb ein klares Gelb, der Standort rot.
Blau, Gruen, Violett und Weiss bleiben. Einmalig gelaufen; Originale stehen in der Git-Geschichte.
Aufruf: python3 scripts/icons3d-ohne-orange.py"""
import glob, os
import numpy as np
from PIL import Image
GOLD = {"dokumente", "glocke", "geld", "pokal", "krank", "wunsch", "schluessel"}
ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)

def clean(im, name, dark):
    a = np.asarray(im.convert("RGBA")).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    mx, mn = rgb.max(-1), rgb.min(-1); d = np.maximum(mx - mn, 1e-5); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = d / np.maximum(mx, 1e-5)
    hh = np.where(h > 180, h - 360, h)
    if name == "rundgang":  # Standort-Nadel: rot
        k = (ramp(hh, -12, -4) * (1 - ramp(hh, 40, 48)) * ramp(s, .15, .35))[..., None]
        to = np.stack([mx, mn + d * .04, mn + d * .12], -1)
    elif name in GOLD:  # Gold ohne Orange-Stich
        k = (ramp(hh, 12, 22) * (1 - ramp(hh, 47, 52)) * ramp(s, .2, .4))[..., None]
        to = np.stack([mx, mn + d * .79, mn], -1)
        if name == "schluessel" or name == "geld" or name == "wunsch": to = np.clip(to * 1.22, 0, 1)
    else:
        k = (ramp(hh, -14, -2) * (1 - ramp(hh, 44, 52)) * ramp(s, .12, .34))[..., None]
        v = mx * (.60 if dark else .44) + .03
        to = np.stack([v * .97, v * .99, v * 1.05], -1)
    out = np.concatenate([np.clip(rgb * (1 - k) + to * k, 0, 1), al], -1)
    return Image.fromarray((out * 255 + .5).astype(np.uint8), "RGBA")

for f in glob.glob("ios/Schifta/Assets.xcassets/i3d-*.imageset/*.png"):
    base = os.path.basename(f); name = base.split("-")[0]
    clean(Image.open(f), name, "-dark" in base).save(f)
# Das Web zeigt dieselben Bilder: public/icons3d (144 px) und bunt/ (192 px) sind Kopien von light@3x.
