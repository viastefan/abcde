#!/usr/bin/env python3
"""
App-Icon (Stefan, 12.12.2026, 20:08 + 20:24 Uhr): dunkler Grund (Darkmode-Paper
#101216), darauf die echte Iris (Festag-Aven-Netzkugel) als Standbild, kleiner.

Die Punkte folgen exakt der Rechnung aus src/components/Iris.tsx
(Ruhezustand, Grau-Ton im Darkmode), nur als Vektor-Standbild.

ABGELOEST (13.12.2026): Dieses Skript erzeugte das ALTE dunkle Icon.
Aktuelle Quelle fuer alle App-Icons ist scripts/gen_app_icon.py
(echte Iris, verformt, weiss auf Hellblau #7EA6F4) — bitte nicht mehr
mit diesem Skript generieren, es wuerde das dunkle Design restaurieren.

Aufruf:  python3 scripts/gen-app-icon.py   (braucht: pip install cairosvg)
Schreibt: public/favicon.svg, public/icons/*, ios/.../AppIcon/icon-1024.png
"""
import math, os
import cairosvg

BG = (0x10, 0x12, 0x16)
# GRAU-Regel der Iris im Darkmode (src/components/Iris.tsx): [vorne, hinten]
FRONT, BACK = (172, 176, 184), (104, 109, 118)
SZ = 36           # Iris-Groesse, aus der Punktzahl und Punktmass folgen (wie in der App)
T = 2.0           # Zeitpunkt des Standbilds
PHASE = 0.9       # Drehphase des Standbilds

def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

def dots(radius_out):
    """Standbild der echten Iris (Ruhezustand), 1:1 nach drawDots in Iris.tsx,
    skaliert auf radius_out (viewBox 0..100)."""
    spread, bright, scale_p, pulse = 0.12, 0.78, 0.94, 0.0   # TARGETS.idle
    count = int(min(900, max(150, SZ * SZ * 0.085 + 130)))
    radius = SZ * 0.46 * scale_p * 0.9
    k = radius_out / radius
    yaw, pitch = PHASE * 1.5, 0.32
    cyaw, syaw, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
    breath = (0.025 + pulse) * math.sin(T)
    swell = 0.7 + spread * 2.2
    focal, near, unit = radius * 5.6, radius * 0.75, max(0.62, radius / 44)
    golden = math.pi * (3 - math.sqrt(5))
    out = []
    for i in range(count):
        py = 1 - (i / max(1, count - 1)) * 2
        rr = math.sqrt(max(0, 1 - py * py))
        px, pz = math.cos(golden * i) * rr, math.sin(golden * i) * rr
        wave = 0.1 * math.sin(px * 2.3 + T * 0.55) * math.sin(py * 2.9 - T * 0.45 + 1.3) * math.sin(pz * 2.1 + T * 0.65 + 0.5)
        ripple = 0.018 * math.sin(px * 5.1 - T * 0.8 + py * 3.7)
        r = radius * (1 + (wave + ripple) * swell + breath)
        x = (px * cyaw - pz * syaw) * r
        zr = (px * syaw + pz * cyaw) * r
        yr = py * r
        y, z = yr * cp - zr * sp, yr * sp + zr * cp
        sc = focal / (focal - z)
        front = min(1, max(0, (z / radius + 1) / 2))
        blur = min(1, max(0, abs(z - near) / (radius * 1.5)))
        d = unit * (0.55 + 0.38 * front) * sc + blur * blur * unit * 0.5
        al = ((0.14 + 0.86 * front * front) * (1 - blur * 0.3)) / (1 + blur * blur * 0.9) * bright
        al = min(1, al * 1.15 + 0.05)          # Grau-Anhebung wie in der App
        d = d * 1.3 + 0.3
        col = mix(BG, mix(BACK, FRONT, front), al)   # Alpha fest auf den Grund gemischt
        out.append((z, 50 + x * sc * k, 50 + y * sc * k, d / 2 * k, col))
    out.sort(key=lambda q: q[0])
    return out

def svg(radius, rx):
    bg = "#%02x%02x%02x" % BG
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
             '<rect width="100" height="100" rx="%d" fill="%s"/>' % (rx, bg)]
    for _, cx, cy, r, c in dots(radius):
        parts.append('<circle cx="%.2f" cy="%.2f" r="%.2f" fill="#%02x%02x%02x"/>' % (cx, cy, r, *c))
    parts.append("</svg>")
    return "\n".join(parts) + "\n"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def w(rel, text):
    with open(os.path.join(ROOT, rel), "w") as f:
        f.write(text)
def png(rel, text, px):
    cairosvg.svg2png(bytestring=text.encode(), write_to=os.path.join(ROOT, rel), output_width=px, output_height=px)

ANY_R, MASK_R = 27.0, 23.5      # Kugel = 54 % bzw. 47 % der Kante (vorher ~82 %)
rounded = svg(ANY_R, 22)        # Tab-Icon: eigene runde Ecken
square = svg(ANY_R, 0)          # iOS/PWA: System rundet selbst
mask = svg(MASK_R, 0)           # Android-Maske: Safe-Zone

w("public/favicon.svg", rounded)
w("public/icons/icon-any.svg", rounded)
w("public/icons/icon-maskable.svg", mask)
png("public/icons/icon-192.png", square, 192)
png("public/icons/icon-512.png", square, 512)
png("public/icons/apple-touch-icon.png", square, 180)
png("public/icons/icon-maskable-512.png", mask, 512)
png("ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png", square, 1024)
print("Icons geschrieben.")
# iOS verlangt ein App-Icon ohne Alphakanal.
from PIL import Image
_p = os.path.join(ROOT, "ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png")
Image.open(_p).convert("RGB").save(_p)
