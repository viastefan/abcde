"""Aven = Logo: die weich verformte Iris aus Festag, schwarz und grau (Stefan, 16.12.2026, 13:57 Uhr).
Dieselbe Formel wie AvenIris (ios DotArt.swift) und Iris.tsx, angehalten bei T. Das Startbild am iPhone
zeigt genau dieses Bild, `AvenIris(launch:)` laeuft von T aus weiter. Aendert sich hier etwas, dann auch dort.
Schreibt App-Icons (iOS, Android, Web, Desktop), Favicons, logo-mark.svg, BrandMark und LaunchAven.
Aufruf: python3 scripts/gen-aven.py  (braucht cairocffi)"""
import json, math, os, shutil
import cairocffi as C
A = "ios/Schifta/Assets.xcassets"; I = "public/icons"; T = 13.2
GOLDEN = math.pi * (3 - 5 ** .5)
TONE = {"light": ((.50, .52, .57), (.07, .075, .09)), "dark": ((.55, .60, .72), (.97, .98, 1.))}

# Startbild: ein Ton, der auf Weiss UND auf Schwarzblau gut zu sehen ist. Steht das Geraet auf dunkel und die
# App auf hell, mischt iOS beide Varianten: helle Punkte auf Weiss waren dann fast unsichtbar (16.12.2026).
TONE["start"] = ((.58, .62, .71), (.36, .40, .50))

def grain(size):
    """Punktzahl und Punktstaerke je Groesse: klein weniger und kraeftigere Punkte, nur die Vorderseite."""
    return (70, 4.4, .5) if size < 17 else (110, 3.3, .46) if size < 24 else (170, 2.7, .44) if size < 34 else (230, 2.15, .4) if size < 60 else (340, 1.7, 0) if size < 120 else (460, 1.4, 0)

LAUNCH, AMP, FLOW = 84, 1.6, 2.6  # Startbild: Groesse, Verformung, Tempo der Verformung (wie AvenIris `launch`)

def dots(size, mode, n=None, amp=1., since=0.):
    """x, y, Durchmesser, Farbe, Deckkraft um (0, 0); Radius wie in der App: 0,43 der Groesse."""
    cnt, k, cut = grain(n or size); R = size * .43; run = since * since / 1.0 if since < .5 else since - .25; t = T + FLOW * run
    spin, pitch = T * .22 + .5 * run, .34 + .12 * math.sin((T + since) * .21)
    cw, sw, cp, sp = math.cos(spin), math.sin(spin), math.cos(pitch), math.sin(pitch)
    out = []
    for i in range(cnt):
        y = 1 - i / (cnt - 1) * 2; r = math.sqrt(max(0, 1 - y * y)); a = GOLDEN * i; x, z = math.cos(a) * r, math.sin(a) * r
        lobe = .22 * math.sin(x * 1.7 + t * .42) * math.cos(y * 1.4 - t * .33) + .15 * math.sin(z * 2.3 + y * .8 + t * .5 + 1.1)
        s = 1 + (lobe + .09 * math.sin(x * 2.3 + t * .55) * math.sin(y * 2.9 - t * .45)) * amp + .025 * math.sin(t)
        x, y, z = x * s * R, y * s * R, z * s * R
        X, Z = x * cw - z * sw, x * sw + z * cw; Y, Z = y * cp - Z * sp, y * sp + Z * cp
        f = min(1, max(0, (Z / R + 1) / 2)); q = R * 5.2 / (R * 5.2 - Z)
        if f < cut: continue
        b, v = TONE[mode]; col = [p + (w - p) * f for p, w in zip(b, v)]
        out.append((Z, X * q, Y * q, R / 46 * (.8 + .75 * f) * q * k, col, min(1, .42 + .58 * f * f + (.2 if cut else 0))))
    return sorted(out)

def paint(c, d, cx, cy, k=1.):
    for _, x, y, w, col, o in d:
        c.set_source_rgba(*col, o); c.arc(cx + x * k, cy + y * k, w * k / 2, 0, 6.28319); c.fill()

def fitted(d):
    x0 = min(p[1] - p[3] / 2 for p in d); x1 = max(p[1] + p[3] / 2 for p in d); y0 = min(p[2] - p[3] / 2 for p in d); y1 = max(p[2] + p[3] / 2 for p in d)
    return (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0)

def icon(path, px, share, like, mode="light", ground=None):
    """Mittig, `share` = Anteil an der Kante, `like` = Koernung wie bei dieser Groesse in Punkt."""
    sf = C.ImageSurface(C.FORMAT_RGB24 if ground else C.FORMAT_ARGB32, px, px); c = C.Context(sf)
    if ground: c.set_source_rgb(*ground); c.paint()
    d = dots(100, mode, like); mx, my, span = fitted(d); k = px * share / span
    paint(c, d, px / 2 - mx * k, px / 2 - my * k, k); sf.write_to_png(path)

def imageset(name, pt, draw):
    d = f"{A}/{name}.imageset"; shutil.rmtree(d, ignore_errors=True); os.makedirs(d); images = []
    for k in (1, 2, 3):
        for mode in ("light", "dark"):
            f = f"{name}-{mode}@{k}x.png"; draw(f"{d}/{f}", pt * k, mode, k)
            e = {"filename": f, "idiom": "universal", "scale": f"{k}x"}
            if mode == "dark": e["appearances"] = [{"appearance": "luminosity", "value": "dark"}]
            images.append(e)
    json.dump({"images": images, "info": {"author": "xcode", "version": 1}}, open(f"{d}/Contents.json", "w"), indent=1)

def launch(path, px, mode, k):
    # Nicht eingepasst: gleiche Mitte und Groesse wie die Zeichnung in der App.
    sf = C.ImageSurface(C.FORMAT_ARGB32, px, px); paint(C.Context(sf), dots(LAUNCH, "start", 148, AMP), px / 2, px / 2, k); sf.write_to_png(path)

if __name__ == "__main__":
    W = (1, 1, 1)
    icon(f"{A}/AppIcon.appiconset/icon-1024.png", 1024, .78, 80, ground=W)
    icon("desktop/build/icon.png", 1024, .64, 80, ground=W)
    icon(f"{I}/apple-touch-icon.png", 180, .78, 80, ground=W)
    for px in (192, 512): icon(f"{I}/icon-{px}.png", px, .78, 80, ground=W)
    # Android schneidet rund zu: im sicheren Bereich bleiben.
    icon(f"{I}/icon-maskable-512.png", 512, .61, 80, ground=W)
    icon("android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png", 432, .61, 80)
    for px in (16, 32, 48, 192):
        like = {16: 16, 32: 20, 48: 30, 192: 50}[px]
        for n, m in (("app", "light"), ("site-light", "light"), ("site-dark", "dark")): icon(f"{I}/fav-{n}-{px}.png", px, .98, like, m)
    icon(f"{I}/mail-logo.png", 144, .98, 50)
    imageset("BrandMark", 160, lambda p, px, mode, k: icon(p, px, .96, 50, mode))
    imageset("LaunchMorph", 180, launch)
    # Zeichen in nativen Menues: so gross wie ein Symbol, kraeftige Punkte.
    imageset("AvenMenu", 26, lambda p, px, mode, k: icon(p, px, .98, 20, mode))
    d = dots(100, "light", 50); dk = dots(100, "dark", 50); mx, my, span = fitted(d); k = 246 / span
    hexa = lambda c: "#" + "".join(f"{round(v * 255):02x}" for v in c)
    body = "".join(f'<circle class="d" style="--l:{hexa(a[4])};--n:{hexa(b[4])}" cx="{128 + (a[1] - mx) * k:.1f}" cy="{128 + (a[2] - my) * k:.1f}" r="{a[3] * k / 2:.1f}" opacity="{a[5]:.2f}"/>' for a, b in zip(d, dk))
    open(f"{I}/logo-mark.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><style>.d{{fill:var(--l)}}@media(prefers-color-scheme:dark){{.d{{fill:var(--n)}}}}</style>{body}</svg>\n')
    for f, share in (("icon-any.svg", .78), ("icon-maskable.svg", .61)):
        d = dots(100, "light", 80); mx, my, span = fitted(d); k = 512 * share / span
        body = "".join(f'<circle cx="{256 + (a[1] - mx) * k:.1f}" cy="{256 + (a[2] - my) * k:.1f}" r="{a[3] * k / 2:.2f}" fill="{hexa(a[4])}" fill-opacity="{a[5]:.2f}"/>' for a in d)
        open(f"{I}/{f}", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#FFFFFF"/>{body}</svg>\n')
