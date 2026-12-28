"""Logo-Paket zum Weitergeben: python3 scripts/logo/paket.py [Zielordner]. Nimmt die fertigen Dateien aus scripts/app-symbol.py."""
import io, re, sys
from pathlib import Path
import cairosvg
R = Path(__file__).resolve().parent.parent.parent
src = (R / "scripts/app-symbol.py").read_text().split('\nvoll("ios')[0]
__file__ = str(R / "scripts/app-symbol.py")
exec(src)
Z = Path(sys.argv[1] if len(sys.argv) > 1 else "stundello-logo"); Z.mkdir(parents=True, exist_ok=True)
wort = re.search(r' d="([^"]+)"', (R / "scripts/logo/stundello-wort.svg").read_text())[1]
FLACH = Image.new("RGBA", (N, N), "white"); FLACH.putalpha(S.getchannel("A"))


def s_bild(q, h):
    k = q.crop(S.getchannel("A").getbbox()); return k.resize((round(k.width * h / k.height), h), Image.LANCZOS)


def logo(q, farbton, h=480, breit=3.2, luft=.23):
    """`breit`: Schriftzug im Verhältnis zur Höhe des S, wie im Kopf der Website."""
    s = s_bild(q, h); ww = h * breit; wh = ww * .1637; x = s.width + h * luft
    b = Image.new("RGBA", (round(x + ww), h), (255, 255, 255, 0)); b.alpha_composite(s, (0, 0))
    w = malen(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 163.7" width="{round(ww)}" height="{round(wh)}"><path fill="{farbton}" d="{wort}"/></svg>')
    b.alpha_composite(w, (round(x) - max(0, round(x) + w.width - b.width), round((h - wh) / 2))); return b


logo(S, "#121314").save(Z / "stundello-logo-farbig.png")
logo(S, "#FFFFFF").save(Z / "stundello-logo-farbig-fuer-dunkel.png")
logo(FLACH, "#FFFFFF").save(Z / "stundello-logo-weiss.png")
# Kopf der Mails, gleiche Maße wie bisher.
for n, f in (("mail-logo-klar", "#121314"), ("mail-logo-klar-hell", "#FFFFFF")):
    p = R / f"public/brand/{n}.png"; g = Image.open(p).size; l = logo(S, f, breit=3.7, luft=.28); k = min(g[0] / l.width, g[1] / l.height)
    l = l.resize((round(l.width * k), round(l.height * k)), Image.LANCZOS); b = Image.new("RGBA", g, (255, 255, 255, 0)); b.alpha_composite(l, (0, (g[1] - l.height) // 2)); b.save(p)
s_bild(S, 1024).save(Z / "stundello-s-farbig.png")
s_bild(FLACH, 1024).save(Z / "stundello-s-weiss.png")
bild(1024).convert("RGB").save(Z / "stundello-app-symbol.png")
bild(1024, grund="dunkel").convert("RGB").save(Z / "stundello-app-symbol-dunkel.png")
