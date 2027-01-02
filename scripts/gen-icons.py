#!/usr/bin/env python3
"""Alle Marken-Bilder aus scripts/logo (Stefan, 17.12.2026): python3 scripts/gen-icons.py
App-Icon (iPhone, Android, Mac, Web-App): das blaue S auf reinem Weiß. Favicon und Logo: dasselbe S ohne Grund, auf dunkel flach weiß.
Teilen-Bild und Google-Play-Banner: das Logo auf Blau. Die Iris gehört weiter nur Aven."""
import base64, io
from pathlib import Path
from PIL import Image, ImageDraw

R = Path(__file__).resolve().parent.parent
MARK = Image.open(R / "scripts/logo/stundello-s.png").convert("RGBA")
FLAT = Image.open(R / "scripts/logo/stundello-s-weiss.png").convert("RGBA")


def fit(mark, h):
    return mark.convert("RGBa").resize((round(h * mark.width / mark.height), round(h)), Image.LANCZOS).convert("RGBA")


def glass(px, share):
    im = Image.new("RGBA", (px, px), (255, 255, 255, 0))
    s = fit(MARK, px * share)
    im.alpha_composite(s, ((px - s.width) // 2, (px - s.height) // 2))
    return im


def app(px, share=.7, radius=0, ground=True):
    """Blaues S auf Weiß, groß gerechnet und dann verkleinert."""
    S = 2048
    im = Image.new("RGBA", (S, S), (255, 255, 255, 255 if ground else 0))
    s = fit(MARK, S * share)
    im.alpha_composite(s, ((S - s.width) // 2, (S - s.height) // 2))
    if radius:
        m = Image.new("L", (S, S), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, S - 1, S - 1), radius * S, fill=255)
        im.putalpha(m)
    return im.resize((px, px), Image.LANCZOS)


def save(im, path, opaque=False):
    (im.convert("RGB") if opaque else im).save(R / path, optimize=True)


I = "public/icons/"
for px in (16, 32, 48, 64, 192):
    for name in ("site-lm", "site-dm", "app-blue"):
        if (R / f"{I}fav-{name}-{px}.png").exists():
            save(glass(px, 1), f"{I}fav-{name}-{px}.png")
for px in (16, 32, 48):
    save(glass(px, 1), f"public/favicon-{px}.png")
# Achtung (02.01.2027): favicon.ico und og-image.png der Website sind seitdem das blaue S auf Weiß. Nach diesem Skript scripts/gen-suche-bilder.py laufen lassen, sonst sind beide wieder alt.
glass(48, 1).save(R / "public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
buf = io.BytesIO()
glass(128, 1).save(buf, "PNG", optimize=True)
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><image width="100" height="100" href="data:image/png;base64,{base64.b64encode(buf.getvalue()).decode()}"/></svg>\n'
for n in ("favicon", "favicon-site", "favicon-app"):
    (R / f"public/{n}.svg").write_text(svg)
save(glass(144, .94), I + "mail-logo.png")
save(fit(MARK, 288), "public/brand/stundello-s.png")
for px in (192, 512):
    save(app(px, radius=.225), f"{I}icon-{px}.png")
save(app(512, .58), I + "icon-maskable-512.png", True)
for n in ("apple-touch-icon", "apple-touch-icon-dark"):
    save(app(180), f"{I}{n}.png", True)
save(app(1024), "ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png", True)
save(app(512), "android/store/icon-512.png", True)
RES = "android/app/src/main/res/"
save(app(432, .46, ground=False), RES + "mipmap-xxxhdpi/ic_launcher_foreground.png")
# Mac: Kachel mit Rand, wie Apple es vorgibt.
mac = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
mac.alpha_composite(app(824, radius=.225), (100, 100))
save(mac, "desktop/build/icon.png")
# Das S in den Apps: blau auf hell, weiß auf dunkel (LogoLoader auf iPhone und Android).
L = "ios/Stundello/Assets.xcassets/StundelloS.imageset/"
(R / L).mkdir(parents=True, exist_ok=True)
save(fit(MARK, 600), L + "hell.png")
save(fit(FLAT, 600), L + "dunkel.png")
dark = '"appearances":[{"appearance":"luminosity","value":"dark"}],'
(R / L / "Contents.json").write_text('{"images":[{"filename":"hell.png","idiom":"universal"},{' + dark + '"filename":"dunkel.png","idiom":"universal"}],"info":{"author":"xcode","version":1}}')
(R / RES / "drawable-nodpi").mkdir(exist_ok=True)
save(fit(MARK, 600), RES + "drawable-nodpi/stundello_s.png")
save(fit(FLAT, 600), RES + "drawable-nodpi/stundello_s_weiss.png")
# Logo auf Blau: Teilen-Bild und Banner.
blue = Image.open(R / "scripts/logo/marke-blau.jpg").convert("RGB")
for w, h, out in ((1200, 630, "public/og-image.png"), (1024, 500, "android/store/feature-1024x500.png")):
    z = 1.0 if w == 1200 else .97
    cw = blue.width * z
    ch = cw * h / w
    x, y = blue.width * .5022 - cw / 2, blue.height * .477 - ch / 2
    x = min(max(x, 0), blue.width - cw)
    save(blue.crop((round(x), round(y), round(x + cw), round(y + ch))).resize((w, h), Image.LANCZOS), out, True)
