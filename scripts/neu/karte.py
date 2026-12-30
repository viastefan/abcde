"""Beispielkarte im Feld „Standort geprüft" der Startseite: echte Straßen von Landshut im ruhigen Aussehen der Karte in der App (Stefan, 31.12.2026: "echte Karte, immer ein Beispiel, wie in der App").
Sie liegt bei uns, darum ist sie ohne Zustimmung sofort da; mit Zustimmung legt sich die echte Google-Karte darüber (NeuOrt.tsx).
Daten: © OpenStreetMap-Mitwirkende (ODbL), der Hinweis steht auf der Karte.
Aufruf: curl -A "map-render/1.0" -o k.osm "https://api.openstreetmap.org/api/0.6/map?bbox=12.14580,48.53360,12.15820,48.54080" && curl -o r1.osm https://api.openstreetmap.org/api/0.6/relation/<Nummer>/full && python3 -I scripts/neu/karte.py k.osm r1.osm …  ->  public/media/neu/karte.webp"""
import math, sys, collections
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont
LAT, LNG, MPP = 48.5372, 12.152, .62   # Mitte wie in NeuOrt.tsx, Meter je CSS-Pixel
B, H, F, FEIN = 860, 700, 2, 2         # CSS-Pixel, Bildschärfe, Kantenglättung
S = F * FEIN
def ort(la, ln): return ((B / 2 + (ln - LNG) * 111320 * math.cos(math.radians(LAT)) / MPP) * S, (H / 2 - (la - LAT) * 111320 / MPP) * S)
r = ET.parse(sys.argv[1]).getroot(); da = {(e.tag, e.get("id")) for e in r}
for datei in sys.argv[2:]:  # ganze Flächen (Isar, Wald), die über den Ausschnitt hinausgehen
    for e in ET.parse(datei).getroot():
        if (e.tag, e.get("id")) not in da: r.append(e); da.add((e.tag, e.get("id")))
punkt = {n.get("id"): ort(float(n.get("lat")), float(n.get("lon"))) for n in r.iter("node")}
tags = lambda e: {t.get("k"): t.get("v") for t in e.iter("tag")}
wege = {w.get("id"): ([punkt[n.get("ref")] for n in w.iter("nd") if n.get("ref") in punkt], tags(w)) for w in r.iter("way")}
im = Image.new("RGB", (B * S, H * S), "#f4f5f7"); d = ImageDraw.Draw(im)
def ringe(rel, rolle):  # Teilstücke einer Fläche zusammensetzen
    teile = [list(wege[m.get("ref")][0]) for m in rel.iter("member") if m.get("type") == "way" and m.get("role") == rolle and m.get("ref") in wege and wege[m.get("ref")][0]]
    fertig = []
    while teile:
        a = teile.pop(0); weiter = True
        while weiter and a[0] != a[-1]:
            weiter = False
            for i, b in enumerate(teile):
                if b[0] == a[-1]: a += b[1:]
                elif b[-1] == a[-1]: a += b[::-1][1:]
                elif b[-1] == a[0]: a = b[:-1] + a
                elif b[0] == a[0]: a = b[::-1][:-1] + a
                else: continue
                teile.pop(i); weiter = True; break
        fertig.append(a)
    return fertig
GRUEN, WASSER, HAUS, HOF = "#d3ecd6", "#a9d9ee", "#e9ebef", "#eceef1"
def farbe(t):
    if t.get("natural") == "water" or t.get("waterway") == "riverbank": return WASSER
    if t.get("landuse") in ("grass", "meadow", "forest", "village_green") or t.get("leisure") in ("park", "garden", "playground") or t.get("natural") in ("wood", "scrub", "grassland") or t.get("landuse") == "recreation_ground": return GRUEN
    if t.get("amenity") in ("parking", "school"): return HOF
REL = [(x, tags(x)) for x in r.iter("relation")]
for ton in (HOF, GRUEN, WASSER):
    for p, t in wege.values():
        if len(p) > 3 and p[0] == p[-1] and farbe(t) == ton: d.polygon(p, ton)
    for x, t in REL:
        if farbe(t) == ton:
            for a in ringe(x, "outer"): len(a) > 2 and d.polygon(a, ton)
            for a in ringe(x, "inner"): len(a) > 2 and d.polygon(a, "#f4f5f7")
for p, t in wege.values():
    if t.get("waterway") in ("river", "canal", "stream") and not t.get("tunnel") and len(p) > 1: d.line(p, WASSER, round({"river": 10, "canal": 6}.get(t["waterway"], 3) * S), joint="curve")
def haus(p): len(p) > 2 and (d.polygon(p, HAUS), d.line(p, "#dcdfe5", round(.8 * S)))
for p, t in wege.values():
    if "building" in t and len(p) > 3: haus(p)
for x, t in REL:
    if "building" in t: [haus(a) for a in ringe(x, "outer")]; [len(a) > 2 and d.polygon(a, "#f4f5f7") for a in ringe(x, "inner")]
BREIT = {"primary": 17, "secondary": 15, "tertiary": 13, "unclassified": 11, "residential": 11, "living_street": 10, "pedestrian": 10, "service": 5, "footway": 2.4, "path": 2.4, "cycleway": 2.4, "steps": 2.4}
def linie(p, f, b):
    b *= S; d.line(p, f, round(b), joint="curve")
    for x, y in (p[0], p[-1]): d.ellipse((x - b / 2, y - b / 2, x + b / 2, y + b / 2), f)
strassen = sorted(((BREIT[t["highway"]], p, t) for p, t in wege.values() if t.get("highway") in BREIT and len(p) > 1 and not (t.get("tunnel") or t.get("indoor") or "passage" in t.get("name", "").lower())), key=lambda x: x[0])
for b, p, t in strassen:
    if t.get("area") == "yes": d.polygon(p, "#ffffff"); continue
    linie(p, "#d9dde4" if b > 4 else "#e3e6eb", b + (2 if b > 4 else .8))
for b, p, t in strassen:
    if t.get("area") != "yes": linie(p, "#fdeec1" if t["highway"] == "primary" else "#fff6db" if t["highway"] == "secondary" else "#ffffff", b)
im = im.resize((B * F, H * F), Image.LANCZOS)
# Straßennamen entlang der Straße, wo Platz ist
schrift = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-Medium.otf", round(12.5 * F)); belegt = []
gruppen = collections.defaultdict(list)
for b, p, t in strassen:
    if "name" in t and b >= 9: gruppen[t["name"]].append((b, [(x / FEIN, y / FEIN) for x, y in p]))
for name, teile in sorted(gruppen.items(), key=lambda x: -max(b for b, _ in x[1])):
    w = schrift.getlength(name); oft = 0
    for b, p in sorted(teile, key=lambda z: -sum(math.dist(a, c) for a, c in zip(z[1], z[1][1:]))):
        # längste fast gerade Strecke
        best = None
        for i in range(len(p)):
            for j in range(i + 1, len(p)):
                l = math.dist(p[i], p[j])
                if l < w * 1.02: continue
                bogen = max((abs((p[j][0] - p[i][0]) * (p[i][1] - q[1]) - (p[i][0] - q[0]) * (p[j][1] - p[i][1])) / l for q in p[i:j + 1]), default=0)
                if bogen < 5 * F and (best is None or l < best[0]): best = (l, p[i], p[j])
        if not best or oft > 1: continue
        _, a, c = best; x, y = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2; wk = -math.degrees(math.atan2(c[1] - a[1], c[0] - a[0]))
        if wk > 90: wk -= 180
        if wk < -90: wk += 180
        rx, ry = abs(math.cos(math.radians(wk))) * w / 2 + 14, abs(math.sin(math.radians(wk))) * w / 2 + 14
        if not (rx < x < B * F - rx and ry < y < H * F - ry) or any(abs(x - q[0]) < rx + q[2] and abs(y - q[1]) < ry + q[3] for q in belegt) or math.dist((x, y), (B * F / 2, H * F / 2)) < 60 * F: continue
        z = Image.new("RGBA", (round(w) + 24, round(22 * F)), (255, 255, 255, 0)); ImageDraw.Draw(z).text((12, z.height / 2), name, font=schrift, fill="#6b7280", anchor="lm", stroke_width=round(1.5 * F), stroke_fill=(255, 255, 255, 235))
        z = z.rotate(wk, Image.BICUBIC, expand=True); im.paste(z, (round(x - z.width / 2), round(y - z.height / 2)), z); belegt.append((x, y, rx, ry)); oft += 1
im.save("public/media/neu/karte.webp", quality=80, method=6); print(im.size)
