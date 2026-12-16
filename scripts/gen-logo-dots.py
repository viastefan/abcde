"""Alles aus EINER Quelle, den Punkten von public/icons/icon-maskable.svg (Logo = Aven = Startbild):
- public/icons/logo-mark.svg (klein, kraeftig, hell/dunkel)
- ios BrandMark.imageset (dasselbe als PNG) und LaunchSphere.imageset (Startbild, wie das App-Icon)
Die Zahlen in src/lib/logo-dots.ts und ios LogoDots.swift stammen aus derselben Datei.
Aufruf: python3 scripts/gen-logo-dots.py  (braucht cairocffi)"""
import json, os, re, cairocffi as C
A = "ios/Schifta/Assets.xcassets"
raw = [int(v) for v in re.search(r"const RAW = \[(.*?)\];", open("src/lib/logo-dots.ts").read(), re.S).group(1).replace("\n", "").split(",") if v.strip()]
dots = [(raw[i] / 1000, raw[i + 1] / 1000, raw[i + 2] / 1000, raw[i + 3]) for i in range(0, len(raw), 4)]
TONES = {"light": [(27, 27, 28), (112, 111, 109), (190, 188, 184), (66, 65, 64)], "dark": [(244, 242, 238), (150, 148, 144), (98, 96, 93), (206, 204, 199)]}

def marks(size, share, small):
    R = size * share / 2
    for x, y, z, t in sorted(dots, key=lambda d: d[2]):
        f = (z + 1) / 2
        if small and z < 0: continue
        yield size / 2 + x * R, size / 2 + y * R, R * (0.0187 + 0.0202 * f) * (1.5 if small else 1), t, min(1, 0.22 + 0.78 * f + (0.2 if small else 0))

def png(path, px, share, small, mode):
    sf = C.ImageSurface(C.FORMAT_ARGB32, px, px); c = C.Context(sf)
    for x, y, r, t, o in marks(px, share, small):
        c.set_source_rgba(*(v / 255 for v in TONES[mode][t]), o); c.arc(x, y, r, 0, 6.28319); c.fill()
    sf.write_to_png(path)

def imageset(name, pt, share, small):
    d = f"{A}/{name}.imageset"; os.makedirs(d, exist_ok=True)
    for f in os.listdir(d): os.remove(f"{d}/{f}")
    images = []
    for k in (1, 2, 3):
        for mode in ("light", "dark"):
            f = f"{name}-{mode}@{k}x.png"; png(f"{d}/{f}", pt * k, share, small, mode)
            e = {"filename": f, "idiom": "universal", "scale": f"{k}x"}
            if mode == "dark": e["appearances"] = [{"appearance": "luminosity", "value": "dark"}]
            images.append(e)
    json.dump({"images": images, "info": {"author": "xcode", "version": 1}}, open(f"{d}/Contents.json", "w"), indent=1)

css = "".join(f".t{i}{{fill:rgb{TONES['light'][i]}}}" for i in range(4)) + "@media(prefers-color-scheme:dark){" + "".join(f".t{i}{{fill:rgb{TONES['dark'][i]}}}" for i in range(4)) + "}"
body = "".join(f'<circle class="t{t}" cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" opacity="{o:.2f}"/>' for x, y, r, t, o in marks(256, 0.94, True))
open("public/icons/logo-mark.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><style>{css}</style>{body}</svg>\n')
imageset("BrandMark", 160, 0.94, True)
imageset("LaunchSphere", 148, 0.94, False)
for px in (16, 32, 48, 192):
    png(f"public/icons/fav-app-{px}.png", px, 0.98, True, "light")
    png(f"public/icons/fav-site-light-{px}.png", px, 0.98, True, "light")
    png(f"public/icons/fav-site-dark-{px}.png", px, 0.98, True, "dark")
png("public/icons/mail-logo.png", 144, 0.98, True, "light")
