#!/usr/bin/env python3
"""Stahlblau #3F6FAE → Hellblau #4B9BF0 im ganzen Web (Stefan, 26.12.2026, 23:51: „neues Hellblau auf der App, mach das auf die komplette
Website"). Ersetzt web-stahlblau.py. Mehrfach ausführbar: das Neue liegt außerhalb des gesuchten Bereichs.
Schrift in der Akzentfarbe wird dunkler (#2673C8), damit sie auf Weiß lesbar bleibt.
Aufruf:  python3 scripts/web-hellblau.py src           Farben im Code
         python3 scripts/web-hellblau.py bild DATEI …  Bildschirmfotos der App (Webp/Png), Fotos nie
         python3 scripts/web-hellblau.py cube DATEI     Farbtabelle für Filme"""
import re, sys, colorsys, pathlib
TEXT = "#2673c8"
# Gespeicherte Wahl, Objektfarben und fremde Logos bleiben.
AUS = {"BrandLogo.tsx", "StoreBadges.tsx", "accent.ts", "avatar.ts", "AvatarStudio.tsx", "site-look.ts", "sites.ts", "wissen.ts", "onsite-data.ts", "taskicons.tsx", "market-data.ts", "rooms-data.ts"}
L_ = [(0, 0), (.21, .215), (.29, .37), (.38, .505), (.465, .618), (1, 1)]
S_ = [(0, .6), (.21, .61), (.29, .68), (.38, .72), (.465, .846), (1, .846)]
def lin(t, x):
    for (a, b), (c, d) in zip(t, t[1:]):
        if x <= c: return b + (d - b) * (x - a) / (c - a)
    return t[-1][1]
def neu(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); h *= 360
    if (r, g, b) == (63, 111, 174): return (75, 155, 240)
    if 205 <= h <= 219.5 and .36 <= s <= .565 and .19 <= l < .985: n, t = lin(L_, l), lin(S_, l)
    elif 203 <= h <= 217 and .2 <= s < .36 and l >= .84: n, t = l, .72
    else: return None
    return tuple(round(v * 255) for v in colorsys.hls_to_rgb(211 / 360, n, t))
def code(root):
    def schrift(t, i):
        k = t.rfind(";", 0, i); a = max(k, t.rfind("{", 0, i), t.rfind(",", 0, i) if "gradient" not in t[max(k, 0):i] else -1)
        return re.search(r"(^|[\s{;(\"'])(color|--[\w-]*(link|text)[\w-]*)\s*:\s*[\"']?(var\([\w-]+,\s*)?$", t[max(a, 0):i]) is not None
    n = 0
    for q in pathlib.Path(root).rglob("*"):
        if q.suffix not in (".css", ".tsx", ".ts") or q.name in AUS: continue
        t = o = q.read_text()
        def hx(m):
            x = m[1]; rgb = tuple(int(x[i:i + 2], 16) for i in (0, 2, 4)); c = neu(*rgb)
            if not c: return m[0]
            l = colorsys.rgb_to_hls(*[v / 255 for v in rgb])[1]
            if .4 < l < .56 and schrift(t, m.start()): return TEXT + x[6:]
            return "#%02x%02x%02x" % c + x[6:]
        def rg(m):
            c = neu(int(m[2]), int(m[4]), int(m[6])); return m[0] if not c else f"{m[1]}{c[0]}{m[3]}{c[1]}{m[5]}{c[2]}"
        t = re.sub(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6})(?![0-9a-zA-Z_-])", hx, t)
        t = re.sub(r"(rgba?\(\s*)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(?=[\s,/)])", rg, t)
        t = re.sub(r"(:\s*)(\d{1,3})( )(\d{1,3})( )(\d{1,3})(?=\s*[;}])", rg, t)
        if t != o: q.write_text(t); n += 1
    print("geändert", n)
def karte(a):
    """a: Feld (…, 3) in 0…1. Gibt das umgefärbte Feld und das Gewicht zurück; nur das alte Stahlblau und seine Abstufungen ändern sich."""
    import numpy as np
    mx, mn = a.max(-1), a.min(-1); d = mx - mn; l = (mx + mn) / 2
    s = np.where(d > 0, d / (1 - np.abs(2 * l - 1) + 1e-6), 0)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where((mx == b) & (d > 0), 60 * ((r - g) / (d + 1e-6) + 4), 0)
    w = np.clip((9 - np.abs(h - 214)) / 3, 0, 1) * np.clip((s - .30) / .06, 0, 1) * np.clip((.62 - s) / .05, 0, 1) * (d > .02) * (l > .19)
    nl = np.interp(l, [x for x, _ in L_], [y for _, y in L_]); ns = np.interp(l, [x for x, _ in S_], [y for _, y in S_])
    c = (1 - np.abs(2 * nl - 1)) * ns; H = 211 / 60; x = c * (1 - abs(H % 2 - 1)); m = nl - c / 2
    return np.clip(a * (1 - w[..., None]) + np.stack([m, m + x, m + c], -1) * w[..., None], 0, 1), w
def bild(paths):
    import numpy as np
    from PIL import Image
    for p in paths:
        im = Image.open(p); al = im.getchannel("A") if im.mode == "RGBA" else None
        o, w = karte(np.asarray(im.convert("RGB")).astype(np.float32) / 255)
        out = Image.fromarray((o * 255 + .5).astype(np.uint8))
        if al is not None: out.putalpha(al)
        out.save(p, **({"quality": 90, "method": 6} if str(p).endswith("webp") else {"quality": 88, "optimize": True} if str(p).endswith("jpg") else {"optimize": True}))
        print(p, f"{(w > .5).mean():.1%}")
def cube(p, n=65):
    """Farbtabelle für ffmpeg:  ffmpeg -i alt.mp4 -vf lut3d=hellblau.cube:interp=tetrahedral neu.mp4"""
    import numpy as np
    g = np.linspace(0, 1, n); b, gg, r = np.meshgrid(g, g, g, indexing="ij")
    o, _ = karte(np.stack([r, gg, b], -1))
    pathlib.Path(p).write_text(f"LUT_3D_SIZE {n}\n" + "\n".join("%.5f %.5f %.5f" % tuple(v) for v in o.reshape(-1, 3)) + "\n")
if __name__ == "__main__":
    {"bild": lambda: bild(sys.argv[2:]), "cube": lambda: cube(sys.argv[2])}.get(sys.argv[1], lambda: code(sys.argv[1]))()
