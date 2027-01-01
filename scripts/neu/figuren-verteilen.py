"""Legt die grauen 3D-Bilder aus figuren-grau.py in iPhone und Android und die Geräte dazu ins Web. Aufruf: python figuren-verteilen.py <figuren> <geräte>"""
import glob, json, os, sys
from PIL import Image, ImageChops
F, GE = sys.argv[1:3]; R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."); A = f"{R}/ios/Stundello/Assets.xcassets"; D = f"{R}/android/app/src/main/res"
def weich(im):
    """Der Schatten läuft vor dem Bildrand aus und bleibt leise; das Modell selbst bleibt unberührt."""
    im = im.convert("RGBA"); k = im.width; a = im.getchannel("A"); px = a.load(); rand = k * .16
    for y in range(k):
        for x in range(k):
            v = px[x, y]
            if 0 < v < 236: q = min(1, min(x, y, k - 1 - x, k - 1 - y) / rand); px[x, y] = max(0, round((v - 7) * .72 * q * q * (3 - 2 * q)))
    g = im.convert("L"); return Image.merge("LA", (g, a))
def setz(ziel, hell, nacht, k):
    os.makedirs(ziel, exist_ok=True); [os.remove(p) for p in glob.glob(ziel + "/*")]; n = os.path.basename(ziel)[6:-9]
    hell.resize((k, k), Image.LANCZOS).save(f"{ziel}/{n}.png", optimize=True); nacht.resize((k, k), Image.LANCZOS).save(f"{ziel}/{n}-nacht.png", optimize=True)
    b = [{"idiom": "universal", "filename": f"{n}.png", "scale": "3x"}, {"idiom": "universal", "appearances": [{"appearance": "luminosity", "value": "dark"}], "filename": f"{n}-nacht.png", "scale": "3x"}]
    json.dump({"images": b, "info": {"author": "xcode", "version": 1}}, open(f"{ziel}/Contents.json", "w"), indent=2)
for p in sorted(glob.glob(f"{F}/studio-*.png")):
    n = os.path.basename(p)[7:-4]; h, d = weich(Image.open(p)), weich(Image.open(f"{F}/nacht-{n}.png"))
    for ziel in ([n, "haus"] if n == "buero" else [n]):
        setz(f"{A}/figur-{ziel}.imageset", h, d, 640 if ziel == "markt" else 540)
        if os.path.exists(f"{D}/drawable-nodpi/figur_{ziel}.webp"):
            h.convert("RGBA").resize((540, 540), Image.LANCZOS).save(f"{D}/drawable-nodpi/figur_{ziel}.webp", quality=88, method=6)
            d.convert("RGBA").resize((540, 540), Image.LANCZOS).save(f"{D}/drawable-night-nodpi/figur_{ziel}.webp", quality=88, method=6)
def quadrat(im, k):
    im = im.convert("LA"); im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 6 else 0).getbbox()); f = (k * .94) / max(im.size); im = im.resize((round(im.width * f), round(im.height * f)), Image.LANCZOS); q = Image.new("LA", (k, k), (0, 0)); q.paste(im, ((k - im.width) // 2, (k - im.height) // 2)); return q
for p in sorted(glob.glob(f"{GE}/studio-*.png")):
    n = os.path.basename(p)[7:-4]; im = Image.open(p); quadrat(im, 840).convert("RGBA").save(f"{R}/public/geraete/3d/{n}.webp", quality=88, method=6); quadrat(im, 720).save(f"{A}/geraet3d-{n}.imageset/{n}.png", optimize=True)
# Die wahlweisen 3D-Zeichen verlieren ihr Blau.
for p in glob.glob(f"{A}/g3d-*.imageset/*.png") + glob.glob(f"{D}/drawable*/g3d_*.webp"):
    im = Image.open(p).convert("RGBA"); g = im.convert("L"); Image.merge("RGBA", (g, g, g, im.getchannel("A"))).save(p, **({"quality": 90} if p.endswith("webp") else {"optimize": True}))
