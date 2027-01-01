"""Ruhige 3D-Bilder in Schwarz, Weiß und Grau (Stefan, 01.01.2027, 12:07: „sehen voll kindisch aus … einfach in unserem Grau"). Gebaut wie Architekturmodelle:
dünne Platten, feine Lamellen, tiefe Fenster, keine Kugeln, keine dicken runden Kanten. Aufruf: python figuren-grau.py <ordner> <proben> <kante> <stil> <name …>"""
import sys, os
stil, namen = sys.argv[4], sys.argv[5:]; sys.argv = sys.argv[:4]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "geraete.py")).read().rsplit("for n in nur or ALLE", 1)[0])

GRUND = (.95, .95, .96, 1)
G = lambda v: (v, v, v * 1.015)
#            hell, mittel, dunkel  (Farbe, Metall, Rauheit, Glas, Lack)
STILE = {
 "gips":    dict(a=(G(.80), 0, .92, 0, 0), b=(G(.62), 0, .92, 0, 0), c=(G(.40), 0, .9, 0, 0), m=(G(.70), 0, .8, 0, 0), g=(G(.30), 0, .55, 0, 0)),
 "studio":  dict(a=(G(.78), 0, .38, 0, .35), b=(G(.20), .1, .42, 0, .3), c=(G(.030), 0, .40, 0, .4), m=(G(.72), 1, .22, 0, 0), g=(G(.016), .2, .07, 0, 1)),
 "graphit": dict(a=(G(.055), .35, .40, 0, .3), b=(G(.030), .3, .45, 0, .2), c=(G(.012), 0, .5, 0, .2), m=(G(.62), 1, .25, 0, 0), g=(G(.24), .9, .16, 0, .6)),
 "glas":    dict(a=(G(.94), 0, .30, .82, .5), b=(G(.72), 0, .34, .7, .4), c=(G(.34), 0, .32, .55, .4), m=(G(.80), 1, .18, 0, 0), g=(G(.55), 0, .2, .8, .6)),
}
ART = dict(weiss="a", faser="a", hell="b", blau="a", grau="b", dunkel="c", gummi="c", borste="c", schirm="g", scheibe="g", glas="g", licht="m", metall="m", stein="a", platte="a", lamelle="a", fenster="g", tief="b")
alt = neu
def neu():
    alt(); S.clear()
    for k, v in ART.items():
        f, me, ra, gl, la = STILE[stil][v]; stoff(k, f, me, ra, gl, la)
        if gl: S[k].node_tree.nodes["Principled BSDF"].inputs["IOR"].default_value = 1.28

def k(x0, x1, y0, y1, z0, z1, m, f=.0015): return kasten((x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, f, stufen=3)
def turm(x0, x1, y0, y1, z0, stock, h, lam, tiefe=.014):
    oben = z0 + stock * h; k(x0 + tiefe, x1 - tiefe, y0 + tiefe, y1 - tiefe, z0, oben, "fenster")
    for i in range(stock + 1): k(x0, x1, y0, y1, z0 + i * h - .006, z0 + i * h + .006, "platte")
    n = round((x1 - x0) / lam); m = round((y1 - y0) / lam)
    for i in range(n + 1): x = x0 + .003 + i * (x1 - x0 - .006) / n; k(x - .0028, x + .0028, y0 + .001, y0 + tiefe + .002, z0, oben, "lamelle", .0006)
    for i in range(m + 1): y = y0 + .003 + i * (y1 - y0 - .006) / m; k(x1 - tiefe - .002, x1 - .001, y - .0028, y + .0028, z0, oben, "lamelle", .0006)
    k(x0, x1, y0, y1, oben, oben + .022, "platte"); k(x0 + .012, x1 - .012, y0 + .012, y1 - .012, oben + .012, oben + .0235, "tief")
def buero():
    k(-.47, .33, -.30, .30, -.016, 0, "platte", .003)
    k(-.02, .25, -.17, .21, 0, .095, "fenster")                                   # zurückgesetztes Erdgeschoss
    for x in (-.035, .065, .165, .265): k(x - .006, x + .006, -.205, -.193, 0, .095, "platte")
    for y in (-.08, .04, .16): k(.259, .271, y - .006, y + .006, 0, .095, "platte")
    turm(-.05, .28, -.215, .235, .10, 9, .083, .030)
    k(.03, .15, .02, .14, .868, .905, "platte"); k(.17, .22, -.06, .10, .868, .888, "tief")
    k(-.42, -.06, -.12, .22, 0, .075, "fenster"); turm(-.44, -.055, -.14, .235, .08, 3, .083, .030)
    k(.03, .17, -.285, -.17, .100, .109, "platte"); k(.085, .115, -.176, -.168, 0, .088, "lamelle")
def praxis():
    k(-.50, .50, -.34, .34, -.018, 0, "platte", .003); k(-.36, .36, -.20, .24, 0, .235, "fenster")
    k(-.43, .43, -.28, .29, .235, .262, "platte", .002); k(-.36, .10, -.14, .27, .262, .46, "fenster"); k(-.41, .15, -.20, .30, .46, .484, "platte", .002)
    for i in range(27): x = -.40 + i * .0205; k(x - .0035, x + .0035, -.172, -.160, .262, .46, "lamelle", .0008)
    for i in range(20): y = -.15 + i * .0225; k(.118, .130, y - .0035, y + .0035, .262, .46, "lamelle", .0008)
    k(.13, .37, -.215, .25, 0, .235, "stein"); k(.366, .372, -.10, .14, .07, .19, "fenster")
    for x in (-.37, -.16, .05): k(x - .005, x + .005, -.262, -.252, 0, .235, "platte")
    k(-.09, .04, -.206, -.198, .0, .195, "tief"); k(-.14, .09, -.40, -.33, -.018, -.008, "platte"); k(.20, .42, -.02, .22, .262, .275, "tief")
def schluessel():
    def sch(w, off):
        p = lambda a, b: (off, a * math.cos(w) - b * math.sin(w), .5 + a * math.sin(w) + b * math.cos(w))
        ring_ = [p(.115 * math.cos(i / 40 * 2 * PI), .22 + .115 * math.sin(i / 40 * 2 * PI)) for i in range(41)]
        rohr(ring_, .027, "weiss", gerade=True); b = p(0, .085); rohr([p(0, .11), p(0, .065)], .034, "dunkel", gerade=True); rohr([p(0, .07), p(0, -.34)], .0175, "metall", gerade=True)
        for q, l in ((-.315, .075), (-.27, .052), (-.225, .070)): rohr([p(0, q), p(l, q)], .0125, "metall", gerade=True)
    sch(.20, .03); sch(-.42, -.035); ring(.085, .0065, (0, -.0, .835), "metall", (0, PI / 2, 0))
ALLE.update(buero=buero, praxis=praxis, schluessel=schluessel)
fl = flaeche
def flaeche(ort, zu, gr, staerke, farbe): fl(ort, zu, gr, staerke * (.86 if stil != "graphit" else 1.7), (1, 1, 1))
b0 = bild
def bild(n):
    b0(n)
for n in namen:
    b0(n); os.rename(f"{ordner}/{n}.png", f"{ordner}/{stil}-{n}.png")
