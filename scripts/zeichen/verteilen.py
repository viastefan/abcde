"""Legt die gerenderten Zeichen ab: Web (hell, dunkel, CSS-Tausch), iPhone (2x/3x), Android (hell/Nacht)."""
import glob, json, os
from PIL import Image
import numpy as np
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # Wurzel des Repos
# Farbsystem (Stefan, 19.12.2026, 20:13 Uhr): Zeichen stehen in EINER Blau-Familie (Navy bis Himmelblau, Details weiß).
# Reine Tinte wirkte zu schwarz, bunt (grün, violett, rot) zu unruhig. Der Farbton jedes Bildpunkts wird auf Blau
# gedreht, Helligkeit und Glas bleiben. Farbig bleiben nur die drei Rollen: Betrieb blau, angestellt violett, eigene Rechnung grün.
ROLLEN = {"objekte": "rolle-betrieb", "team": "rolle-team", "geld": "rolle-frei"}
def tinte(im, mode):
    a = np.array(im.convert("RGBA")).astype(float) / 255
    mx = a[..., :3].max(-1); mn = a[..., :3].min(-1); v = mx
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0) * 0.92
    h = 0.605 + 0.03 * (0.5 - v)
    i = np.floor(h * 6).astype(int) % 6; f = h * 6 - np.floor(h * 6)
    p = v * (1 - s); q = v * (1 - f * s); t = v * (1 - (1 - f) * s)
    rgb = [np.choose(i, c) for c in ([v, q, p, p, t, v], [t, v, v, q, p, p], [p, p, t, v, v, q])]
    return Image.fromarray((np.dstack([*rgb, a[..., 3]]) * 255).round().astype("uint8"), "RGBA")
names = sorted({os.path.basename(f).rsplit("-", 1)[0] for f in glob.glob("/tmp/zeichen/*.png")})
# Seit 22.12.2026 (Linien-Zeichen): Farbe kommt fertig aus gen.mjs, hier wird nichts mehr umgefärbt; die Rollen sind eigene Bilder.
jobs = [(n, n, False) for n in names]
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
