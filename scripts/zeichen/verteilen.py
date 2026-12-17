"""Legt die gerenderten Zeichen ab: Web (hell, dunkel, CSS-Tausch), iPhone (2x/3x), Android (hell/Nacht)."""
import glob, json, os
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
names = sorted({os.path.basename(f).rsplit("-", 1)[0] for f in glob.glob("/tmp/zeichen/*.png")})
css = ["/* Erzeugt von scripts/zeichen/verteilen.py: im Dunkeln die hellere Fassung desselben Zeichens. */"]
def put(im, size, path, **k):
    os.makedirs(os.path.dirname(path), exist_ok=True); im.resize((size, size), Image.LANCZOS).save(path, **k)
for n in names:
    for mode in ("light", "dark"):
        im = Image.open(f"/tmp/zeichen/{n}-{mode}.png").convert("RGBA")
        if mode == "light":
            for d in ("", "bunt/", "site/"):
                if d != "site/" or os.path.exists(f"{R}/public/icons3d/site/{n}.png"): put(im, 288, f"{R}/public/icons3d/{d}{n}.png", optimize=True)
        else: put(im, 288, f"{R}/public/icons3d/dunkel/{n}.png", optimize=True)
        st = f"{R}/ios/Stundello/Assets.xcassets/i3d-{n}.imageset"
        put(im, 192, f"{st}/{n}-{mode}@2x.png", optimize=True); put(im, 288, f"{st}/{n}-{mode}@3x.png", optimize=True)
        put(im, 384, f"{R}/android/app/src/main/res/drawable-{'night-' if mode == 'dark' else ''}nodpi/i3d_{n}.webp", quality=92, method=6)
    dark = {"appearances": [{"appearance": "luminosity", "value": "dark"}]}
    images = []
    for s in (1, 2, 3):
        for m, extra in (("light", {}), ("dark", dark)):
            images.append({**extra, **({"filename": f"{n}-{m}@{s}x.png"} if s > 1 else {}), "idiom": "universal", "scale": f"{s}x"})
    json.dump({"images": images, "info": {"author": "xcode", "version": 1}}, open(f"{st}/Contents.json", "w"), indent=2, sort_keys=True)
    css.append(f'html.dark img[src*="/{n}.png"][src*="icons3d"] {{ content: url("/icons3d/dunkel/{n}.png"); }}')
open(f"{R}/src/app/styles/zeichen.css", "w").write("\n".join(css) + "\n")
