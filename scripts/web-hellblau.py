#!/usr/bin/env python3
"""Ein Blau überall: Hellblau #4B9BF0 (Stefan, 27.12.2026, 00:12: „Hellblau überall", App, Web-App, Website, App-Symbol).
Ersetzt web-stahlblau.py. Stahlblau, Marine und Graublau werden je nach Aufgabe umgesetzt:
  fast schwarzes Marine      -> neutrales Schwarz oder Dunkelgrau, gleiche Helligkeit
  dunkles und mittleres Blau -> Fläche #4B9BF0 (Abstufungen bleiben), Schrift #2F83DA, im Dunkeln Schrift #7DB9F7, Fläche neutral
  blaustichiges Grau         -> neutrales Grau
Mehrfach ausführbar. Aufruf nach jedem Zusammenführen: python3 scripts/web-hellblau.py src"""
import colorsys, pathlib, re, sys

LASSEN = {(0x4b,0x9b,0xf0),(0x4b,0x93,0xe2),(0x2f,0x83,0xda),(0x7d,0xb9,0xf7),(0x7a,0xc3,0xff),(0x5a,0xa9,0xf6),(0x55,0xa5,0xf5),(0x62,0xae,0xf7),
          # Farben fremder Marken
          (0x42,0x85,0xf4),(0x1a,0x73,0xe8),(0x06,0x68,0xe1),(0x00,0x81,0xfb),(0x08,0x66,0xff),(0x18,0x77,0xf2),(0x25,0xd3,0x66),(0x0a,0x66,0xc2)}
NICHT = {"BrandLogo.tsx", "BrandLogos.tsx", "archiv.module.css",
         "hellblau.css", "orb.ts", "reise.css", "ShaderLogo.tsx"}   # von Hand abgestimmt: Verläufe, Glaskugel, Szenen, Licht im Lade-S

def um(r, g, b, schrift, dunkel):
    if max(r, g, b) > 255 or (r, g, b) in LASSEN: return None
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if not (195 <= h * 360 <= 245) or b - r < 8 or s < .08: return None
    if 207 <= h * 360 <= 215 and s >= .76 and l > .4: return None   # ist schon unser Hellblau
    lum = round(.3 * r + .59 * g + .11 * b)
    grau = lambda v: (max(0, v - 1), v, min(255, v + 1))
    def blau(l2, s2=.845): return tuple(round(v * 255) for v in colorsys.hls_to_rgb(210.9 / 360, min(.985, l2), s2))
    if l < .165 or (l < .34 and dunkel and not schrift): return grau(lum)
    if s < .26 and l < .6: return grau(lum)
    if schrift and l < .34 and not dunkel: return (0x14, 0x14, 0x14)   # dunkles Marine als Schrift wird Tinte, nicht Blau
    if schrift and l < .6: return (0x7d, 0xb9, 0xf7) if dunkel else (0x2f, 0x83, 0xda)
    if l < .34: return blau(.52 + (l - .165) * .5)
    if l < .6: return blau(.618 + (l - .465) * .75)
    if s < .2: return grau(lum)
    return blau(max(l, .72), .9)   # leise Tönung bleibt eine Tönung

FARBE = re.compile(r"#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?(?![0-9a-zA-Z_-])|(rgba?\(\s*)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(?=[\s,/)])")

def tausche(text, schrift, dunkel):
    def f(m):
        if m[1]:
            c = um(*(int(m[1][i:i + 2], 16) for i in (0, 2, 4)), schrift, dunkel)
            return m[0] if not c else "#%02x%02x%02x" % c + (m[2] or "")
        c = um(int(m[4]), int(m[6]), int(m[8]), schrift, dunkel)
        return m[0] if not c else f"{m[3]}{c[0]}{m[5]}{c[1]}{m[7]}{c[2]}"
    return FARBE.sub(f, text)

SCHRIFT = re.compile(r"^\s*(?:color|-webkit-text-fill-color|caret-color|text-decoration-color|stroke)\s*$")

def css(t):
    aus, i, waehler = [], 0, ""
    # Regel für Regel: der Wähler sagt hell oder dunkel, die Eigenschaft Schrift oder Fläche.
    for m in re.finditer(r"([^{}]*)([{}])", t):
        stueck, klammer = m[1], m[2]
        if klammer == "{": waehler = stueck; aus.append(stueck + "{")
        else:
            d = ".dark" in waehler.replace(":not(.dark)", "") or "is-dark" in waehler or "dunkel" in waehler
            teile = re.split(r"(;)", stueck)
            for k, p in enumerate(teile):
                if ":" in p:
                    name, wert = p.split(":", 1)
                    nackt = re.sub(r"/\*.*?\*/", "", name, flags=re.S)
                    teile[k] = name + ":" + tausche(wert, bool(SCHRIFT.match(nackt)), d)
            aus.append("".join(teile) + "}")
        i = m.end()
    return "".join(aus) + t[i:]

def code(t):
    t = re.sub(r"(text-\[)(#[0-9a-fA-F]{6})(\])", lambda m: m[1] + tausche(m[2], True, False) + m[3], t)
    return tausche(t, False, False)

n = 0
for q in pathlib.Path(sys.argv[1]).rglob("*"):
    if q.suffix not in (".css", ".tsx", ".ts") or q.name in NICHT: continue
    o = q.read_text(); t = css(o) if q.suffix == ".css" else code(o)
    if t != o: q.write_text(t); n += 1
print("geändert", n)
