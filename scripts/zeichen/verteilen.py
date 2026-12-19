"""Legt die gerenderten Zeichen ab: Web (hell, dunkel, CSS-Tausch), iPhone (2x/3x), Android (hell/Nacht)."""
import glob, json, os
from PIL import Image
import numpy as np
# Farbsystem (Stefan, 19.12.2026): Zeichen stehen in Tinte (Schriftfarbe), nicht mehr blau/bunt.
# Farbig bleiben nur die drei Rollen: Betrieb blau, angestellt violett, eigene Rechnung grün.
TINTE = {"light": ((13, 23, 66), (214, 220, 238)), "dark": ((34, 42, 72), (206, 213, 233))}
ROLLEN = {"objekte": "rolle-betrieb", "team": "rolle-team", "geld": "rolle-frei"}
def tinte(im, mode):
    a = np.array(im).astype(float); lum = (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]) / 255
    lo, hi = np.percentile(lum[a[..., 3] > 40], [2, 98]); lum = np.clip((lum - lo) / (hi - lo + 1e-6), 0, 1)
    d, l = (np.array(c, float) for c in TINTE[mode])
    return Image.fromarray(np.dstack([d + (l - d) * lum[..., None], a[..., 3]]).astype("uint8"), "RGBA")
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
names = sorted({os.path.basename(f).rsplit("-", 1)[0] for f in glob.glob("/tmp/zeichen/*.png")})
jobs = [(n, n, True) for n in names] + [(n, r, False) for n, r in ROLLEN.items() if n in names]
css = ["/* Erzeugt von scripts/zeichen/verteilen.py: im Dunkeln die hellere Fassung desselben Zeichens. */"]
def put(im, size, path, **k):
    os.makedirs(os.path.dirname(path), exist_ok=True); im.resize((size, size), Image.LANCZOS).save(path, **k)
for quelle, n, grau in jobs:
    for mode in ("light", "dark"):
        im = Image.open(f"/tmp/zeichen/{quelle}-{mode}.png").convert("RGBA")
        if grau: im = tinte(im, mode)
        if mode == "light":
            put(im, 288, f"{R}/public/icons3d/{n}.png", optimize=True)  # bunt/ und site/ gehören der Website und bleiben, wie sie sind
        else: put(im, 288, f"{R}/public/icons3d/dunkel/{n}.png", optimize=True)
        st = f"{R}/ios/Stundello/Assets.xcassets/i3d-{n}.imageset"
        put(im, 192, f"{st}/{n}-{mode}@2x.png", optimize=True); put(im, 288, f"{st}/{n}-{mode}@3x.png", optimize=True)
        put(im, 384, f"{R}/android/app/src/main/res/drawable-{'night-' if mode == 'dark' else ''}nodpi/i3d_{n.replace('-', '_')}.webp", quality=92, method=6)
    dark = {"appearances": [{"appearance": "luminosity", "value": "dark"}]}
    images = []
    for s in (1, 2, 3):
        for m, extra in (("light", {}), ("dark", dark)):
            images.append({**extra, **({"filename": f"{n}-{m}@{s}x.png"} if s > 1 else {}), "idiom": "universal", "scale": f"{s}x"})
    json.dump({"images": images, "info": {"author": "xcode", "version": 1}}, open(f"{st}/Contents.json", "w"), indent=2, sort_keys=True)
    css.append(f'html.dark img[src^="/icons3d/{n}.png"]:not(.site-scope *) {{ content: url("/icons3d/dunkel/{n}.png"); }}')
open(f"{R}/src/app/styles/zeichen.css", "w").write("\n".join(css) + "\n")
