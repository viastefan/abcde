"""App-Icon mit der Iris-Kugel, gezeichnet aus den Punkten von public/icons/icon-maskable.svg.
Anteil = Durchmesser der Kugel im Verhaeltnis zur Kante (16.12.2026: etwas groesser).
Aufruf: python3 scripts/gen-iris-icon.py  (braucht cairocffi)"""
import re, cairocffi as C
R = "public/icons/icon-maskable.svg"
s = open(R).read()
num = lambda t, k, d=1.0: float(m.group(1)) if (m := re.search(rf'\b{k}="([\d.]+)"', t)) else d
dots = [(num(t, "cx"), num(t, "cy"), num(t, "r"), re.search(r'fill="#(\w{6})"', t).group(1), num(t, "fill-opacity")) for t in re.findall(r"<circle[^>]*>", s)]
x0 = min(d[0] - d[2] for d in dots); x1 = max(d[0] + d[2] for d in dots)
y0 = min(d[1] - d[2] for d in dots); y1 = max(d[1] + d[2] for d in dots)
mx, my, span = (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0)

def draw(path, px, share, clear=False):
    sf = C.ImageSurface(C.FORMAT_ARGB32 if clear else C.FORMAT_RGB24, px, px); c = C.Context(sf)
    if not clear: c.set_source_rgb(1, 1, 1); c.paint()
    k = px * share / span
    for x, y, r, h, o in dots:
        c.set_source_rgba(*(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)), o)
        c.arc(px / 2 + (x - mx) * k, px / 2 + (y - my) * k, r * k, 0, 6.28319); c.fill()
    sf.write_to_png(path)

draw("ios/Schifta/Assets.xcassets/AppIcon.appiconset/icon-1024.png", 1024, 0.77)
draw("desktop/build/icon.png", 1024, 0.64)
draw("public/icons/apple-touch-icon.png", 180, 0.77)
draw("public/icons/icon-192.png", 192, 0.77)
draw("public/icons/icon-512.png", 512, 0.77)
# Android schneidet rund zu: Kugel bleibt im sicheren Bereich.
draw("public/icons/icon-maskable-512.png", 512, 0.61)
draw("android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png", 432, 0.61, True)
