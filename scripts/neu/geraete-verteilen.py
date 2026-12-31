"""Legt die Bilder aus geraete.py (und den Akku-Sauger) als 840er-WebP ins Web und nach Android, als PNG in die iPhone-App.
Aufruf: python scripts/neu/geraete-verteilen.py <ordner mit den PNG>"""
import json, os, sys
from PIL import Image
ordner = sys.argv[1]; R = os.path.join(os.path.dirname(__file__), "..", "..")
NAMEN = "akkusauger staubsauger nasssauger scheuersaugmaschine einscheibenmaschine hochdruckreiniger dampfreiniger leiter fahrzeug reinigungswagen kehrmaschine saugroboter sonstiges".split()
def quadrat(im, k):
    im = im.convert("RGBA"); im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 6 else 0).getbbox()); f = (k * .94) / max(im.size)
    im = im.resize((round(im.width * f), round(im.height * f)), Image.LANCZOS); q = Image.new("RGBA", (k, k), (0, 0, 0, 0)); q.paste(im, ((k - im.width) // 2, (k - im.height) // 2)); return q
os.makedirs(f"{R}/public/geraete/3d", exist_ok=True); os.makedirs(f"{R}/android/app/src/main/res/drawable-nodpi", exist_ok=True)
for n in NAMEN:
    im = Image.open(f"{R}/public/media/neu/geraete/sauger.webp" if n == "akkusauger" else f"{ordner}/{n}.png")
    quadrat(im, 840).save(f"{R}/public/geraete/3d/{n}.webp", quality=88, method=6)
    z = f"{R}/ios/Stundello/Assets.xcassets/geraet3d-{n}.imageset"; os.makedirs(z, exist_ok=True); quadrat(im, 720).save(f"{z}/{n}.png", optimize=True)
    json.dump({"images": [{"idiom": "universal", "filename": f"{n}.png", "scale": "3x"}, {"idiom": "universal", "scale": "1x"}, {"idiom": "universal", "scale": "2x"}], "info": {"author": "xcode", "version": 1}}, open(f"{z}/Contents.json", "w"), indent=2)
