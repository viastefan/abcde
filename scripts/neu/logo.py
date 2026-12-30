"""Das S in Nellos Seidenfarben (Probe auf /neu). Licht und Falten kommen aus dem blauen Original, nur die Farbe ist neu. python3 scripts/neu/logo.py"""
from PIL import Image
P = "public/brand/"
im = Image.open(P + "stundello-s-stahl.png").convert("RGBA"); w, h = im.size; px = im.load()
STOPS = [(0, (92, 214, 60)), (.3, (190, 214, 40)), (.52, (255, 171, 43)), (.74, (255, 140, 120)), (1, (246, 138, 208))]
def farbe(t):
    for (a, c), (b, d) in zip(STOPS, STOPS[1:]):
        if t <= b: return [c[i] + (d[i] - c[i]) * (t - a) / (b - a) for i in range(3)]
    return STOPS[-1][1]
hell = lambda p: .3 * p[0] + .59 * p[1] + .11 * p[2]
werte = [hell(px[x, y]) for y in range(h) for x in range(w) if px[x, y][3] > 200]; mitte = sum(werte) / len(werte)
for y in range(h):
    for x in range(w):
        p = px[x, y]
        if not p[3]: continue
        c, l = farbe(min(1, max(0, .82 * y / h + .18 * (1 - x / w)))), (hell(p) - mitte) / 255
        px[x, y] = tuple(round(v + (255 - v) * l * 1.5 if l > 0 else v * (1 + l * .95)) for v in c) + (p[3],)
im.save(P + "stundello-s-seide.png", optimize=True)
