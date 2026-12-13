#!/usr/bin/env python3
"""
App-Icon NEU (Stefan, 13.12.2026, 04:54 Uhr): Das alte Icon (fast
schwarze Flaeche #101216 mit Ton-in-Ton-Punkten) wirkte zu dunkel/hart
("nicht so boese"). NEU: freundliches HELLBLAU — Kornblumenblau
#8AAFF6, zur Mitte hin eine Spur aufgehellt — und darauf die
IRIS-Punktekugel in WEISS mit leichter 3D-Wirkung (hintere Punkte
zarter/kleiner + leicht blau getoent, vordere voll weiss; dazu ein
weicher, dezenter Schattenwurf der vorderen Punkte).

Geometrie EXAKT wie src/components/Logo.tsx (irisCircles):
140 Punkte, Fibonacci-Kugel, yaw 0.55, pitch 0.42, Radius
1.15 + f*1.25 auf der 100er-ViewBox, f = (z2+1)/2 (Tiefe).

Erzeugt:
  public/favicon.svg, public/icons/icon-any.svg,
  public/icons/icon-maskable.svg (Kugel auf 86 % = Safe-Zone),
  public/icons/icon-192.png, icon-512.png, icon-maskable-512.png,
  apple-touch-icon.png (180), public/favicon-16/32/48.png,
  public/favicon.ico (16/32/48).
Aufruf: python3 scripts/gen_app_icon.py
"""
import math
import struct
import zlib
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"

N = 140
GA = math.pi * (3 - math.sqrt(5))
YAW, PITCH = 0.55, 0.42

# Hintergrund: #8AAFF6 am Rand, zur Mitte eine Spur heller.
BG_EDGE = (138, 175, 246)    # #8AAFF6
BG_CENTER = (172, 199, 251)  # sanft aufgehellt
SHADOW = (70, 108, 196)      # dezentes Tiefen-Blau fuer den Schattenwurf


def iris_points(scale=1.0):
    """(cx, cy, r, f) auf der 100er-ViewBox, Kugel um die Mitte skaliert."""
    pts = []
    for i in range(N):
        y = 1 - (i / (N - 1)) * 2
        r = math.sqrt(max(0.0, 1 - y * y))
        th = GA * i
        x, z = math.cos(th) * r, math.sin(th) * r
        x1 = x * math.cos(YAW) + z * math.sin(YAW)
        z1 = -x * math.sin(YAW) + z * math.cos(YAW)
        y2 = y * math.cos(PITCH) - z1 * math.sin(PITCH)
        z2 = y * math.sin(PITCH) + z1 * math.cos(PITCH)
        f = (z2 + 1) / 2
        cx = 50 + (x1 * 40) * scale
        cy = 50 - (y2 * 40) * scale
        pts.append((cx, cy, (1.15 + f * 1.25) * (0.6 + 0.4 * scale), f))
    return pts


def dot_rgba(f):
    """Weiss mit Tiefenstaffelung: hinten zart + leicht blau getoent."""
    a = 0.52 + f * 0.48
    tint = 1.0 - (1.0 - f) * 0.18  # hintere Punkte minimal ins Blau gezogen
    return (int(255 * tint), int(255 * tint), 255, int(255 * a))


def render(size, scale=1.0):
    """Full-Bleed-Icon (OS maskiert selbst) in `size` px, Supersampling x3."""
    ss = 3
    S = size * ss
    # Radialer Hintergrund (klein gerechnet, glatt hochskaliert)
    G = 128
    bg_small = Image.new("RGB", (G, G))
    px = bg_small.load()
    cx = cy = G / 2
    maxd = math.hypot(cx, cy)
    for yy in range(G):
        for xx in range(G):
            d = math.hypot(xx - cx, yy - cy) / maxd
            t = min(1.0, d ** 1.4)
            px[xx, yy] = tuple(
                round(BG_CENTER[c] + (BG_EDGE[c] - BG_CENTER[c]) * t) for c in range(3)
            )
    bg = bg_small.resize((S, S), Image.BICUBIC)
    img = bg.convert("RGBA")
    u = S / 100.0  # ViewBox-Einheit in px
    pts = iris_points(scale)
    # Weicher Schatten der vorderen Haelfte (3D-Anmutung)
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    for cxp, cyp, rp, f in pts:
        if f > 0.45:
            a = int(70 * (f - 0.45) / 0.55)
            sd.ellipse(
                [(cxp + 0.55) * u - rp * u, (cyp + 0.95) * u - rp * u,
                 (cxp + 0.55) * u + rp * u, (cyp + 0.95) * u + rp * u],
                fill=SHADOW + (a,),
            )
    sh = sh.filter(ImageFilter.GaussianBlur(0.55 * u))
    img = Image.alpha_composite(img, sh)
    d = ImageDraw.Draw(img)
    for cxp, cyp, rp, f in sorted(pts, key=lambda p: p[3]):
        d.ellipse(
            [cxp * u - rp * u, cyp * u - rp * u, cxp * u + rp * u, cyp * u + rp * u],
            fill=dot_rgba(f),
        )
    return img.resize((size, size), Image.LANCZOS).convert("RGB")


def svg(scale=1.0, rounded=True):
    circles = []
    for cxp, cyp, rp, f in iris_points(scale):
        r_, g_, b_, a_ = dot_rgba(f)
        circles.append(
            f'<circle cx="{cxp:.2f}" cy="{cyp:.2f}" r="{rp:.2f}" '
            f'fill="rgb({r_},{g_},{b_})" fill-opacity="{a_ / 255:.2f}"/>'
        )
    rx = ' rx="22"' if rounded else ""
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n'
        "<defs>\n"
        '<radialGradient id="bg" cx="50%" cy="42%" r="75%">\n'
        f'<stop offset="0%" stop-color="#{BG_CENTER.hex() if hasattr(BG_CENTER, "hex") else "%02x%02x%02x" % BG_CENTER}"/>\n'
        f'<stop offset="100%" stop-color="#{"%02x%02x%02x" % BG_EDGE}"/>\n'
        "</radialGradient>\n</defs>\n"
        f'<rect width="100" height="100"{rx} fill="url(#bg)"/>\n'
        + "\n".join(circles)
        + "\n</svg>\n"
    )


def write_ico(path, images):
    """Minimaler ICO-Writer (PNG-codierte Eintraege)."""
    entries, data = [], b""
    offset = 6 + 16 * len(images)
    for size, blob in images:
        entries.append(
            struct.pack("<BBBBHHII", size if size < 256 else 0, size if size < 256 else 0,
                        0, 0, 1, 32, len(blob), offset)
        )
        data += blob
        offset += len(blob)
    head = struct.pack("<HHH", 0, 1, len(images))
    path.write_bytes(head + b"".join(entries) + data)


def main():
    import io

    (PUB / "icons").mkdir(exist_ok=True)
    render(192).save(PUB / "icons" / "icon-192.png")
    render(512).save(PUB / "icons" / "icon-512.png")
    render(512, scale=0.86).save(PUB / "icons" / "icon-maskable-512.png")
    render(180).save(PUB / "icons" / "apple-touch-icon.png")
    ico_imgs = []
    for s in (16, 32, 48):
        p = PUB / f"favicon-{s}.png"
        render(s).save(p)
        buf = io.BytesIO()
        render(s).save(buf, format="PNG")
        ico_imgs.append((s, buf.getvalue()))
    write_ico(PUB / "favicon.ico", ico_imgs)
    (PUB / "favicon.svg").write_text(svg())
    (PUB / "icons" / "icon-any.svg").write_text(svg())
    (PUB / "icons" / "icon-maskable.svg").write_text(svg(scale=0.86))
    print("OK: Icons erzeugt (Hellblau #8AAFF6, Iris weiss).")


if __name__ == "__main__":
    main()
