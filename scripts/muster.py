#!/usr/bin/env python3
"""Muster der Website (Stefan, 26.12.2026, 23:51: „Gradienten, Muster"). Vier Motive, alle aus der Arbeit der Kunden:
  bahn    Wischbahnen: breite Bögen wie der Zug eines Abziehers über Glas
  licht   Fensterlicht: schräge Lichtstreifen auf einer sauberen Scheibe
  kranz   Zeitkranz: die sechzig Striche einer Uhr
  welle   Wasser: ruhige Linien, die nach oben auslaufen
  fliese  Fliesen: feine Fugen, die zur Seite verschwinden
Weiß für blaue Flächen, „-b" in Blau für helle. Verwendung: src/app/styles/hellblau.css. Aufruf: python3 scripts/muster.py"""
import math
from pathlib import Path
Z = Path(__file__).resolve().parent.parent / "public/muster"
def svg(w, h, body, defs=""): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>'
def grad(i, x1, y1, x2, y2, stops, c): return f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">' + "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, a in stops) + "</linearGradient>"
for name, c, k in (("", "#fff", 1), ("-b", "#4b9bf0", .62)):
    # Bahn: jeder Bogen startet kräftig und läuft aus, wie Wasser vor der Gummilippe.
    d = grad("a", 60, 900, 900, 120, ((0, 0), (.42, .26 * k), (.8, .1 * k), (1, 0)), c)
    b = "".join(f'<circle cx="900" cy="900" r="{r}" stroke-width="{w}" opacity="{o}"/>' for r, w, o in ((210, 92, .7), (338, 104, 1), (478, 112, .85), (628, 118, .62), (786, 124, .4)))
    (Z / f"bahn{name}.svg").write_text(svg(900, 900, f'<g fill="none" stroke="url(#a)">{b}</g>', d))
    d2 = grad("a", 840, 900, 0, 120, ((0, 0), (.42, .26 * k), (.8, .1 * k), (1, 0)), c)
    (Z / f"bahn-links{name}.svg").write_text(svg(900, 900, f'<g fill="none" stroke="url(#a)">{b.replace(chr(99) + 'x="900"', 'cx="0"')}</g>', d2))
    # Licht: ein breiter und zwei schmale Streifen.
    d = grad("a", 700, 0, 420, 800, ((0, .42 * k), (.6, .12 * k), (1, 0)), c)
    p = "".join(f'<path d="M{x} 0h{w}L{x + w - 340} 800H{x - 340}z" opacity="{o}"/>' for x, w, o in ((520, 190, 1), (742, 44, .8), (836, 270, .62), (1150, 60, .4)))
    (Z / f"licht{name}.svg").write_text(svg(1300, 800, f'<g fill="url(#a)">{p}</g>', d))
    # Kranz: kurze Striche für Minuten, lange für Stunden, innen ein leiser zweiter Ring.
    s = ""
    for i in range(60):
        a = math.radians(i * 6); lang = i % 5 == 0; r1, r2 = (352 if lang else 392), 440
        s += f'<path d="M{450 + r1 * math.sin(a):.1f} {450 - r1 * math.cos(a):.1f}L{450 + r2 * math.sin(a):.1f} {450 - r2 * math.cos(a):.1f}" stroke-width="{9 if lang else 4}" opacity="{(.62 if lang else .36) * k:.2f}"/>'
    s += f'<circle cx="450" cy="450" r="270" stroke-width="46" opacity="{.16 * k:.2f}"/><circle cx="450" cy="450" r="180" stroke-width="30" opacity="{.1 * k:.2f}"/>'
    (Z / f"kranz{name}.svg").write_text(svg(900, 900, f'<g fill="none" stroke="{c}" stroke-linecap="round">{s}</g>'))
    # Welle: Linien mit wechselnder Höhe, unten dicht und klar, oben weich.
    s = ""
    for n in range(15):
        y0 = 580 - n * 34 - n * n * .55; amp = 16 + n * 2.6; ph = n * .42
        pts = [(x, y0 + amp * math.sin(x / 210 + ph) + amp * .45 * math.sin(x / 97 - ph * 1.7)) for x in range(-20, 1421, 40)]
        q = f"M{pts[0][0]} {pts[0][1]:.1f}" + "".join(f"Q{pts[i][0]} {pts[i][1]:.1f} {(pts[i][0] + pts[i + 1][0]) / 2:.0f} {(pts[i][1] + pts[i + 1][1]) / 2:.1f}" for i in range(1, len(pts) - 1))
        s += f'<path d="{q}" opacity="{max(.05, (1 - n / 15) * .62) * k:.2f}"/>'
    (Z / f"welle{name}.svg").write_text(svg(1400, 600, f'<g fill="none" stroke="{c}" stroke-width="2.4">{s}</g>'))
    # Fliesen: ein paar Platten sind frisch gewischt und etwas heller.
    m = '<pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M80 0H0V80" fill="none" stroke="%s" stroke-width="1.6"/></pattern><radialGradient id="g" cx="1" cy="0" r="1.05"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="m"><path fill="url(#g)" d="M0 0h1200v800H0z"/></mask>' % c
    hell = "".join(f'<path d="M{x * 80} {y * 80}h80v80h-80z" opacity="{o * k:.2f}"/>' for x, y, o in ((13, 1, .34), (11, 0, .22), (12, 3, .26), (9, 2, .2), (14, 4, .22), (10, 5, .16), (7, 1, .16), (8, 4, .14)))
    (Z / f"fliese{name}.svg").write_text(svg(1200, 800, f'<g mask="url(#m)"><path fill="url(#p)" opacity="{.5 * k:.2f}" d="M0 0h1200v800H0z"/><g fill="{c}">{hell}</g></g>', m))
print(*(f"{p.name} {p.stat().st_size}" for p in sorted(Z.iterdir())))
