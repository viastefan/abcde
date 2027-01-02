"""Karte der Frankfurter Innenstadt am blauen Punkt der Sicherheitsseite (Stefan, 02.01.2027: „eine Grafik passend einlegen und verblassen"): echte Straßen und Häuser in hellem Blau, rundum auslaufend, ohne Namen.
Daten: © OpenStreetMap-Mitwirkende (ODbL), der Hinweis steht auf der Karte.
Aufruf: je Kachel curl -A "map-render/1.0" -o k1.osm "https://api.openstreetmap.org/api/0.6/map?bbox=8.6640,50.1020,8.6760,50.1100" (sechs Kacheln von 8.664/50.102 bis 8.700/50.118), dazu die Flächen des Mains über relation/<Nummer>/full, dann
python3 -I scripts/neu/karte-frankfurt.py k1.osm … r1.osm  ->  public/media/neu/frankfurt.webp"""
import math, sys
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFilter, ImageChops
LAT, LNG, MPP = 50.1098, 8.6820, 1.16
B, H, F, FEIN = 1000, 760, 2, 2; S = F * FEIN
ort = lambda la, ln: ((B / 2 + (ln - LNG) * 111320 * math.cos(math.radians(LAT)) / MPP) * S, (H / 2 - (la - LAT) * 111320 / MPP) * S)
punkt, wege, rel = {}, {}, {}
tags = lambda e: {t.get("k"): t.get("v") for t in e.iter("tag")}
for f in sys.argv[1:]:
    for e in ET.parse(f).getroot():
        if e.tag == "node": punkt[e.get("id")] = ort(float(e.get("lat")), float(e.get("lon")))
        elif e.tag == "way": wege[e.get("id")] = ([n.get("ref") for n in e.iter("nd")], tags(e))
        elif e.tag == "relation": rel[e.get("id")] = ([(m.get("type"), m.get("ref"), m.get("role")) for m in e.iter("member")], tags(e))
lin = lambda w: [punkt[n] for n in wege[w][0] if n in punkt]
def ringe(x, rolle):
    teile = [lin(r) for a, r, o in rel[x][0] if a == "way" and (o or "outer") == rolle and r in wege]; teile = [t for t in teile if len(t) > 1]; fertig = []
    while teile:
        a = teile.pop(0); weiter = True
        while weiter and a[0] != a[-1]:
            weiter = False
            for i, b in enumerate(teile):
                if b[0] == a[-1]: a = a + b[1:]
                elif b[-1] == a[-1]: a = a + b[::-1][1:]
                elif b[-1] == a[0]: a = b[:-1] + a
                elif b[0] == a[0]: a = b[::-1][:-1] + a
                else: continue
                teile.pop(i); weiter = True; break
        fertig.append(a)
    return fertig
GRUND, GRUEN, WASSER, HAUS = (236, 244, 254), (222, 238, 253), (126, 182, 250), (205, 226, 252)
im = Image.new("RGB", (B * S, H * S), GRUND); d = ImageDraw.Draw(im)
def farbe(t):
    if t.get("natural") == "water" or t.get("waterway") == "riverbank": return WASSER
    if t.get("leisure") in ("park", "garden") or t.get("landuse") in ("grass", "forest", "recreation_ground"): return GRUEN
for ton in (GRUEN, WASSER):
    for w, (_, t) in wege.items():
        p = lin(w)
        if farbe(t) == ton and len(p) > 3 and p[0] == p[-1]: d.polygon(p, ton)
    for x, (_, t) in rel.items():
        if farbe(t) == ton:
            for a in ringe(x, "outer"): len(a) > 2 and d.polygon(a, ton)
            for a in ringe(x, "inner"): len(a) > 2 and d.polygon(a, GRUND)
for w, (_, t) in wege.items():
    p = lin(w)
    if "building" in t and len(p) > 3: d.polygon(p, HAUS)
for x, (_, t) in rel.items():
    if "building" in t:
        for a in ringe(x, "outer"): len(a) > 2 and d.polygon(a, HAUS)
        for a in ringe(x, "inner"): len(a) > 2 and d.polygon(a, GRUND)
BREIT = {"motorway": 9, "trunk": 9, "primary": 9, "secondary": 8, "tertiary": 6.5, "unclassified": 5, "residential": 5, "living_street": 4.5, "pedestrian": 4.5, "service": 2, "footway": 1, "cycleway": 1}
for b, p in sorted(((BREIT[t["highway"]], lin(w)) for w, (_, t) in wege.items() if t.get("highway") in BREIT and not t.get("tunnel") and t.get("area") != "yes"), key=lambda x: x[0]):
    if len(p) < 2: continue
    d.line(p, "#ffffff", round(b * S), joint="curve")
    for x, y in (p[0], p[-1]): r = b * S / 2; d.ellipse((x - r, y - r, x + r, y + r), "#ffffff")
im = im.resize((B * F, H * F), Image.LANCZOS)
im.save("public/media/neu/frankfurt.webp", quality=74, method=6); print(im.size)
