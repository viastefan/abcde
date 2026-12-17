#!/usr/bin/env python3
"""Alle Marken-Bilder aus scripts/logo (Stefan, 17.12.2026): python3 scripts/gen-icons.py
App-Icon (iPhone, Android, Mac, Web-App): weißes S auf dem blauen Verlauf. Favicon ebenso, Logo: Glas-S ohne Grund.
Teilen-Bild und Google-Play-Banner: das Logo auf Blau. Die Iris gehört weiter nur Aven."""
import base64, io
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

R = Path(__file__).resolve().parent.parent
MARK = Image.open(R / "scripts/logo/stundello-s.png").convert("RGBA")
FLAT = Image.open(R / "scripts/logo/stundello-s-weiss.png").convert("RGBA")
GROUND = Image.open(R / "scripts/logo/grund.png").convert("RGBA")


def fit(mark, h):
    return mark.convert("RGBa").resize((round(h * mark.width / mark.height), round(h)), Image.LANCZOS).convert("RGBA")


def glass(px, share):
    im = Image.new("RGBA", (px, px), (255, 255, 255, 0))
    s = fit(MARK, px * share)
    im.alpha_composite(s, ((px - s.width) // 2, (px - s.height) // 2))
    return im


def app(px, share=.63, radius=0, ground=True):
    """Weißes S mit weichem Schatten auf dem Verlauf, groß gerechnet und dann verkleinert."""
    S = 2048
    im = GROUND.resize((S, S), Image.BICUBIC) if ground else Image.new("RGBA", (S, S), (255, 255, 255, 0))
    s = fit(FLAT, S * share)
    at = ((S - s.width) // 2, (S - s.height) // 2)
    if ground:
        sh = Image.new("RGBA", (S, S), (0, 10, 40, 0))
        sh.paste((0, 10, 40, 95), (at[0] + 8, at[1] + 22), s.getchannel("A").point(lambda v: v))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(20)))
    im.alpha_composite(s, at)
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
            save(app(px, .74, .225), f"{I}fav-{name}-{px}.png")
for px in (16, 32, 48):
    save(app(px, .74, .225), f"public/favicon-{px}.png")
app(48, .74, .225).save(R / "public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
buf = io.BytesIO()
app(128, .74, .225).save(buf, "PNG", optimize=True)
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><image width="100" height="100" href="data:image/png;base64,{base64.b64encode(buf.getvalue()).decode()}"/></svg>\n'
for n in ("favicon", "favicon-site", "favicon-app"):
    (R / f"public/{n}.svg").write_text(svg)
save(glass(144, .94), I + "mail-logo.png")
save(fit(MARK, 288), "public/brand/stundello-s.png")
for px in (192, 512):
    save(app(px, radius=.225), f"{I}icon-{px}.png")
save(app(512, .52), I + "icon-maskable-512.png", True)
for n in ("apple-touch-icon", "apple-touch-icon-dark"):
    save(app(180), f"{I}{n}.png", True)
save(app(1024), "ios/Schifta/Assets.xcassets/AppIcon.appiconset/icon-1024.png", True)
save(app(512), "android/store/icon-512.png", True)
RES = "android/app/src/main/res/"
save(app(432, .42, ground=False), RES + "mipmap-xxxhdpi/ic_launcher_foreground.png")
save(GROUND.resize((432, 432), Image.LANCZOS), RES + "mipmap-xxxhdpi/ic_launcher_background.png", True)
# Mac: Kachel mit Rand, wie Apple es vorgibt.
mac = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
mac.alpha_composite(app(824, radius=.225), (100, 100))
save(mac, "desktop/build/icon.png")
# Start am iPhone: das weiße S auf dem Verlauf, genau so groß wie in LaunchView.
L = "ios/Schifta/Assets.xcassets/LaunchLogo.imageset/"
(R / L).mkdir(parents=True, exist_ok=True)
for k in (2, 3):
    save(fit(FLAT, 92 * k), f"{L}logo@{k}x.png")
(R / L / "Contents.json").write_text('{"images":[{"idiom":"universal","scale":"1x"},{"filename":"logo@2x.png","idiom":"universal","scale":"2x"},{"filename":"logo@3x.png","idiom":"universal","scale":"3x"}],"info":{"author":"xcode","version":1}}')
# Logo auf Blau: Teilen-Bild und Banner.
blue = Image.open(R / "scripts/logo/marke-blau.jpg").convert("RGB")
for w, h, out in ((1200, 630, "public/og-image.png"), (1024, 500, "android/store/feature-1024x500.png")):
    z = 1.0 if w == 1200 else .97
    cw = blue.width * z
    ch = cw * h / w
    x, y = blue.width * .5022 - cw / 2, blue.height * .477 - ch / 2
    x = min(max(x, 0), blue.width - cw)
    save(blue.crop((round(x), round(y), round(x + cw), round(y + ch))).resize((w, h), Image.LANCZOS), out, True)
