import sys
# VERALTET (seit 16.12.2026): Icons und Favicons sind die Punkte-Iris, nie der Schriftzug, nie Orange.
# Neu erzeugen nur mit scripts/gen-aven.py. Dieses Skript überschriebe sie mit dem alten Stand.
if "--trotzdem" not in sys.argv: sys.exit("Veraltet: Icons kommen aus scripts/gen-aven.py (Punkte-Iris).")
#!/usr/bin/env python3
"""
Alle Icons aus dem Schriftzug „Stundello" (Stefan, 15.12.2026, 20:08 Uhr: Zeichen
raus, nur der Name; die Iris bleibt Aven). Manrope 800, orange auf Weiß (21:16 Uhr).
Favicons sind zu klein für sieben Buchstaben und tragen das F derselben Schrift.
Aufruf:  python3 scripts/gen_wordmark_icons.py [Pfad zur iOS-Assets.xcassets]
Braucht: pip install fonttools cairosvg pillow
"""
import io, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import cairosvg
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = TTFont(os.path.join(R, 'scripts/font/manrope-800.ttf')); G = F.getGlyphSet(); C = F.getBestCmap(); EM = F['head'].unitsPerEm
ORA, GRUND = '#DE6A2C', '#FFFFFF'

def word(text, width, cx, cy, fill, track=-.045, only=None):
    """Pfad des Textes, auf `width` gebracht und optisch auf (cx, cy) zentriert."""
    x, pos = 0, []
    for ch in text: pos.append((C[ord(ch)], x)); x += G[C[ord(ch)]].width + track * EM
    b = [1e9, 1e9, -1e9, -1e9]
    for g, dx in pos:
        p = BoundsPen(G); G[g].draw(TransformPen(p, (1, 0, 0, 1, dx, 0)))
        b = [min(b[0], p.bounds[0]), min(b[1], p.bounds[1]), max(b[2], p.bounds[2]), max(b[3], p.bounds[3])]
    k = width / (b[2] - b[0]); out = ''
    for i, (g, dx) in enumerate(pos):
        if only is not None and i != only: continue
        p = SVGPathPen(G, lambda v: f'{v:.2f}'); G[g].draw(TransformPen(p, (k, 0, 0, -k, cx + (dx - (b[0] + b[2]) / 2) * k, cy + (b[1] + b[3]) / 2 * k))); out += p.getCommands()
    return f'<path d="{out}" fill="{fill}"/>', (b[3] - b[1]) * k

def svg(body, w=100, h=100, bg=True, r=0):
    grund = f'<rect width="{w}" height="{h}" rx="{r}" fill="{GRUND}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">{grund}{body}</svg>'
def png(s, w, path=None, h=None, rgb=False):
    im = Image.open(io.BytesIO(cairosvg.svg2png(s.encode(), output_width=w, output_height=h or w))).convert('RGB' if rgb else 'RGBA')
    if path: os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path)
    return im
def text(p, s): open(p, 'w').write(s)
P = os.path.join(R, 'public'); I = os.path.join(P, 'icons')

app = svg(word('Stundello', 76, 50, 50, ORA)[0])
mask = svg(word('Stundello', 64, 50, 50, ORA)[0])
text(f'{I}/icon-any.svg', app); text(f'{I}/icon-maskable.svg', mask)
png(app, 192, f'{I}/icon-192.png', rgb=True); png(app, 512, f'{I}/icon-512.png', rgb=True); png(app, 180, f'{I}/apple-touch-icon.png', rgb=True); png(mask, 512, f'{I}/icon-maskable-512.png', rgb=True)

# Favicons: das F
def s_mark(fill, w, bg, r=0): return svg(word('F', w, 50, 50, fill)[0], bg=bg, r=r)
fav = s_mark(ORA, 48, True, 24)
text(f'{P}/favicon-app.svg', fav); text(f'{P}/favicon.svg', fav)
for n in (16, 32, 48, 192): png(fav, n, f'{I}/fav-app-{n}.png')
for n in (16, 32, 48): png(fav, n, f'{P}/favicon-{n}.png')
png(fav, 48).save(f'{P}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
hell, dunkel = s_mark('#171410', 62, False), s_mark('#fff', 62, False)
text(f'{P}/favicon-site.svg', hell.replace('fill="#171410"', 'class="m"').replace('100">', '100"><style>.m{fill:#171410}@media(prefers-color-scheme:dark){.m{fill:#fff}}</style>', 1))
for n in (16, 32, 48, 192): png(hell, n, f'{I}/fav-site-light-{n}.png'); png(dunkel, n, f'{I}/fav-site-dark-{n}.png')

# Vorschaubild beim Teilen
og = svg(word('Stundello', 760, 600, 315, ORA)[0], 1200, 630)
png(og, 1200, f'{P}/og-image.png', 630, True)

# Android (sicherer Bereich 66 von 108) und Desktop (macOS-Kachel mit Rand)
png(svg(word('Stundello', 56, 50, 50, ORA)[0], bg=False), 432, f'{R}/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png')
mac = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect x="100" y="100" width="824" height="824" rx="185" fill="{GRUND}"/>{word("Stundello", 620, 512, 512, ORA)[0]}</svg>'
png(mac, 1024, f'{R}/desktop/build/icon.png')

# App-Icon, Startbild und Logo-Kugel: scripts/gen-aven.py
