#!/usr/bin/env python3
"""Store-Bilder 1080x1920 aus echten Bildschirmen: python3 tools/store-bilder.py <Ordner store vom Zweig pruefstand>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/opentype/inter/InterDisplay-ExtraBold.otf"
# Datei (Teil des Namens), erste Zeile, zweite Zeile, Grund
SHOTS = [
    ("leitung/*le-heute*", "Dein Tag", "auf einen Blick.", "#eef3fc"),
    ("mitarbeiter/*ma-laeuft*", "Ein Tipp,", "die Schicht läuft.", "#f3f4f8"),
    ("leitung/*le-objekte-bild*", "Alle Objekte", "mit echtem Bild.", "#eef3fc"),
    ("leitung/*le-aven-antwort*", "Aven fragen,", "Antwort bekommen.", "#f3f4f8"),
    ("mitarbeiter/*ma-tab_tasks*", "Raum für Raum", "abhaken.", "#eef3fc"),
    ("leitung/*le-tab_plan*", "Dein Plan,", "immer aktuell.", "#f3f4f8"),
    ("leitung/*le-inspections*", "Qualität", "sauber geprüft.", "#eef3fc"),
    ("leitung/*le-devices*", "Jedes Gerät", "an seinem Platz.", "#f3f4f8"),
]


def make(src, head, grey, bg, out):
    W, H, w, top = 1080, 1920, 860, 320
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    ft = ImageFont.truetype(FONT, 84)
    for y, line, col in ((160, head, "#1d1d1f"), (256, grey, "#6e6e73")):
        x = (W - sum(ft.getlength(c) - 2.94 for c in line)) / 2
        for c in line:
            d.text((x, y), c, font=ft, fill=col, anchor="ls")
            x += ft.getlength(c) - 2.94
    s = Image.open(src).convert("RGB")
    s = s.crop((0, int(s.height * 0.045), s.width, s.height))
    s = s.resize((w, int(s.height * w / s.width)), Image.LANCZOS).crop((0, 0, w, H - top))
    m = Image.new("L", (w * 2, H * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 2 - 1, H * 2), 130, fill=255)
    m = m.resize((w, H)).crop((0, 0, w, s.height))
    d.rounded_rectangle(((W - w) // 2 - 14, top - 14, (W + w) // 2 + 14, H + 200), 80, fill="#1d1d1f")
    im.paste(s, ((W - w) // 2, top), m)
    im.save(out, optimize=True)


if __name__ == "__main__":
    root, out = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / "store" / "bilder"
    out.mkdir(parents=True, exist_ok=True)
    for i, (pattern, *rest) in enumerate(SHOTS, 1):
        hit = sorted(root.glob(pattern))
        if hit:
            make(hit[0], *rest, out / f"{i:02d}.png")
        else:
            print("fehlt:", pattern)
