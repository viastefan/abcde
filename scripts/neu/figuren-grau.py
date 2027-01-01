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
 "studio":  dict(a=(G(.74), 0, .38, 0, .35), b=(G(.20), .1, .42, 0, .3), c=(G(.030), 0, .40, 0, .4), m=(G(.72), 1, .22, 0, 0), g=(G(.016), .2, .07, 0, 1)),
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


STILE["nacht"] = dict(a=(G(.115), .25, .42, 0, .3), b=(G(.050), .3, .45, 0, .2), c=(G(.018), 0, .5, 0, .2), m=(G(.62), 1, .25, 0, 0), g=(G(.42), .2, .22, 0, .6))
n1 = neu
def neu():
    n1(); tag = stil != "nacht"
    stoff("mittel", G(.36 if tag else .075), .05, .5, 0, .2); stoff("zart", G(.58 if tag else .15), 0, .6, 0, .15)
    if not tag:  # nachts brennt Licht, weiß, nie gelb
        b = S["fenster"].node_tree.nodes["Principled BSDF"]; b.inputs["Emission Color"].default_value = (.9, .93, 1, 1); b.inputs["Emission Strength"].default_value = .30
def k(x0, x1, y0, y1, z0, z1, m, f=.0015): return kasten((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, f, stufen=3)
def vorn(x, z, b, h, y, sprossen=1, quer_=0, m="fenster", bank=True):
    """Fenster in der Front (Blick nach -y): Glas, Rahmen, Sprossen, Fensterbank."""
    r = .0075; k(x - b / 2, x + b / 2, y - .003, y + .01, z, z + h, m, .0005)
    for q in (x - b / 2 - r / 2, x + b / 2 + r / 2): k(q - r / 2, q + r / 2, y - .013, y + .01, z - r, z + h + r, "platte", .0008)
    for q in (z - r, z + h): k(x - b / 2, x + b / 2, y - .013, y + .01, q, q + r, "platte", .0008)
    for i in range(sprossen): q = x - b / 2 + (i + 1) * b / (sprossen + 1); k(q - .0022, q + .0022, y - .008, y + .01, z, z + h, "platte", .0004)
    for i in range(quer_): q = z + (i + 1) * h / (quer_ + 1); k(x - b / 2, x + b / 2, y - .008, y + .01, q - .002, q + .002, "platte", .0004)
    if bank: k(x - b / 2 - .014, x + b / 2 + .014, y - .022, y + .01, z - r - .007, z - r, "zart", .0008)
def seite(y, z, b, h, x, sprossen=1, quer_=0, m="fenster", bank=True):
    r = .0075; k(x - .01, x + .003, y - b / 2, y + b / 2, z, z + h, m, .0005)
    for q in (y - b / 2 - r / 2, y + b / 2 + r / 2): k(x - .01, x + .013, q - r / 2, q + r / 2, z - r, z + h + r, "platte", .0008)
    for q in (z - r, z + h): k(x - .01, x + .013, y - b / 2, y + b / 2, q, q + r, "platte", .0008)
    for i in range(sprossen): q = y - b / 2 + (i + 1) * b / (sprossen + 1); k(x - .01, x + .008, q - .0022, q + .0022, z, z + h, "platte", .0004)
    for i in range(quer_): q = z + (i + 1) * h / (quer_ + 1); k(x - .01, x + .008, y - b / 2, y + b / 2, q - .002, q + .002, "platte", .0004)
    if bank: k(x - .01, x + .022, y - b / 2 - .014, y + b / 2 + .014, z - r - .007, z - r, "zart", .0008)
def tuer(x, b, h, y, fluegel=2):
    k(x - b / 2 - .012, x + b / 2 + .012, y - .012, y + .01, 0, h + .012, "platte", .001); k(x - b / 2, x + b / 2, y - .015, y + .01, 0, h, "fenster", .0005)
    for i in range(fluegel + 1): q = x - b / 2 + i * b / fluegel; k(q - .004, q + .004, y - .020, y + .01, 0, h, "dunkel", .0006)
    k(x - b / 2, x + b / 2, y - .020, y + .01, h - .007, h, "dunkel", .0006); k(x - b / 2, x + b / 2, y - .020, y + .01, 0, .012, "dunkel", .0006)
    for s in ((-1, 1) if fluegel == 2 else (1,)): q = x + s * .010; k(q - .0018, q + .0018, y - .029, y - .025, h * .32, h * .68, "metall", .0006)
def grund(x0, x1, y0, y1): k(x0, x1, y0, y1, -.016, 0, "zart", .003); k(x0 + .012, x1 - .012, y0 + .012, y1 - .012, -.001, .0012, "platte", .0004)
def attika(x0, x1, y0, y1, z, m="tief"):
    k(x0 - .006, x1 + .006, y0 - .006, y1 + .006, z, z + .016, m, .0015); k(x0 + .012, x1 - .012, y0 + .012, y1 - .012, z + .013, z + .0175, "mittel", .0005)
def technik(x, y, z):
    k(x - .05, x + .05, y - .035, y + .035, z, z + .036, "zart", .002)
    for i in range(7): q = x - .042 + i * .014; k(q - .002, q + .002, y - .0375, y - .035, z + .006, z + .030, "dunkel", .0003)
def hecke(x0, x1, y0, y1, h=.030): k(x0, x1, y0, y1, 0, .014, "tief", .002); k(x0 + .004, x1 - .004, y0 + .004, y1 - .004, .012, h, "mittel", .006)
def netz(v, f, m, fase=.0015):
    me = bpy.data.meshes.new("n"); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new("n", me); bpy.context.scene.collection.objects.link(o); return fertig(o, m, fase, glatt=False, stufen=2)
def dach(x0, x1, y0, y1, z, h, first="x", m="tief", ue=.028, naht=.032):
    """Falzdach mit Überstand: zwei Flächen, feine Stehfalze, First."""
    if first == "x": p = lambda a, b, c: (a, b, c); A0, A1, B0, B1 = x0 - ue, x1 + ue, y0, y1
    else: p = lambda a, b, c: (b, a, c); A0, A1, B0, B1 = y0 - ue, y1 + ue, x0, x1
    M = (B0 + B1) / 2; st = h / (M - B0); d = .014
    netz([p(a, b, c) for a in (A0 + ue, A1 - ue) for b, c in ((B0, z), (B1, z), (M, z + h))], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (0, 2, 5, 3)], "platte", 0)
    for s in (-1, 1):
        e = M + s * (M - B0 + ue); ze = z + h - st * abs(e - M)
        v = [p(a, b, c) for a in (A0, A1) for b, c in ((M, z + h), (e, ze), (e, ze + d), (M, z + h + d))]
        netz(v, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m, 0)
        n = round((A1 - A0) / naht)
        for i in range(n + 1): a = A0 + .003 + i * (A1 - A0 - .006) / n; rohr([p(a, M, z + h + d + .001), p(a, e, ze + d + .001)], .0024, m, gerade=True)
    rohr([p(A0, M, z + h + d + .002), p(A1, M, z + h + d + .002)], .006, m, gerade=True)
def markise(x0, x1, y, z, t=.085, f=.045, n=11):
    b = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * b; m = "platte" if i % 2 else "tief"
        netz([(a, y, z), (a + b, y, z), (a + b, y - t, z - f), (a, y - t, z - f), (a, y, z - .005), (a + b, y, z - .005), (a + b, y - t, z - f - .005), (a, y - t, z - f - .005)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, 0)
        k(a + .0004, a + b - .0004, y - t - .003, y - t + .001, z - f - .024, z - f + .001, m, .001)
    k(x0 - .004, x1 + .004, y - .012, y + .004, z - .006, z + .008, "metall", .002)
def schrift(t, ort, g, m, dreh=(PI / 2, 0, 0), tief_=.003):
    c = bpy.data.curves.new("t", "FONT"); c.body = t; c.size = g; c.extrude = tief_; c.align_x = "CENTER"; c.align_y = "CENTER"
    try: c.font = bpy.data.fonts.load("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", check_existing=True)
    except Exception: pass
    o = bpy.data.objects.new("t", c); o.location = ort; o.rotation_euler = dreh; bpy.context.scene.collection.objects.link(o); c.materials.append(S[m]); o.parent = W
def runde(b, h, r, mx=0, mz=0, n=10):
    return [(mx + sx * (b / 2 - r) + r * math.cos(w), mz + sz * (h / 2 - r) + r * math.sin(w)) for sx, sz, a in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for w in [(a + i / n) * PI / 2 for i in range(n + 1)]]

def buero():
    grund(-.42, .36, -.30, .27); k(-.02, .27, -.16, .21, 0, .11, "fenster")
    X0, X1, Y0, Y1, n, h = -.05, .29, -.20, .23, 7, .098
    for x in (-.03, .05, .19, .27): k(x - .007, x + .007, -.188, -.174, 0, .11, "platte")
    for y in (-.05, .08, .21): k(.262, .276, y - .007, y + .007, 0, .11, "platte")
    for i in range(7): q = -.02 + i * .29 / 6; k(q - .0015, q + .0015, -.164, -.158, 0, .11, "metall", .0004)
    z0 = .11; top = z0 + n * h; k(X0 + .016, X1 - .016, Y0 + .016, Y1 - .016, z0, top, "fenster")
    for i in range(n + 1): k(X0, X1, Y0, Y1, z0 + i * h - .009, z0 + i * h + .009, "platte", .002); 
    for i in range(n):
        k(X0 + .010, X1 - .010, Y0 + .010, Y1 - .010, z0 + i * h + .009, z0 + i * h + .024, "zart", .0005)
    for i in range(15): x = X0 + .004 + i * (X1 - X0 - .008) / 14; k(x - .003, x + .003, Y0 + .002, Y0 + .020, z0, top, "lamelle", .0006)
    for i in range(18): y = Y0 + .004 + i * (Y1 - Y0 - .008) / 17; k(X1 - .020, X1 - .002, y - .003, y + .003, z0, top, "lamelle", .0006)
    attika(X0, X1, Y0, Y1, top + .006); technik(.13, .08, top + .022); technik(.05, .15, top + .022); rohr([(.24, .17, top), (.24, .17, top + .11)], .0022, "metall", gerade=True)
    k(-.36, -.05, -.10, .21, 0, .31, "stein")
    for z in (.045, .175):
        for x in (-.305, -.205, -.105): vorn(x, z, .070, .088, -.10)
    attika(-.36, -.052, -.10, .21, .31); technik(-.24, .08, .326)
    tuer(.12, .085, .085, -.162); k(.05, .19, -.27, -.155, .098, .108, "tief", .002); k(.06, .18, -.30, -.20, 0, .005, "zart"); hecke(-.34, -.10, -.19, -.15); hecke(.305, .335, -.14, .18)
def haus_(breit, tief2, stock, first, hoehe):
    X, Y, h = breit / 2, tief2 / 2, .165; z = stock * h + .02
    grund(-X - .09, X + .07, -Y - .11, Y + .05); k(-X, X, -Y, Y, 0, z, "stein"); k(-X - .004, X + .004, -Y - .004, Y + .004, 0, .020, "zart", .001); dach(-X, X, -Y, Y, z, hoehe, first); return X, Y, h, z
def wohnen():
    X, Y, h, z = haus_(.50, .42, 2, "y", .24)
    for s in range(2):
        for x in ((-.155, .155) if s == 0 else (-.155, 0, .155)): vorn(x, .055 + s * h, .070, .088, -Y)
        for y in (-.12, 0, .12): seite(y, .055 + s * h, .062, .088, X)
    vorn(0, z + .045, .060, .075, -Y); tuer(0, .070, .118, -Y, 1); k(-.065, .065, -Y - .085, -Y, .140, .149, "tief", .002); rohr([(-.055, -Y - .075, 0), (-.055, -Y - .075, .14)], .003, "metall", gerade=True); rohr([(.055, -Y - .075, 0), (.055, -Y - .075, .14)], .003, "metall", gerade=True)
    k(-.05, .05, -Y - .06, -Y, 0, .008, "zart"); k(.115, .165, .03, .08, z + .08, z + .285, "stein", .002); k(.108, .172, .023, .087, z + .275, z + .288, "tief", .002); hecke(-.235, -.07, -Y - .065, -Y - .028); hecke(.07, .235, -Y - .065, -Y - .028)
    for i in range(3): rohr([(X + .012, Y - .01, .03), (X + .012, Y - .01, z)], .0045, "metall", gerade=True)
def kita():
    X, Y, h, z = haus_(.62, .44, 1, "y", .22); ring(.040, .006, (0, -Y - .004, z + .085), "platte", (PI / 2, 0, 0)); quer(.038, .012, (0, -Y, z + .085), "fenster", fase=.001, achse="y")
    for x in (-.21, .21): vorn(x, .050, .105, .088, -Y, 2)
    for y in (-.11, .08): seite(y, .050, .090, .088, X, 2)
    tuer(0, .085, .118, -Y); k(-.08, .08, -Y - .085, -Y, .142, .150, "tief", .002)
    for a, b, c, m in ((.235, -.305, .0, "platte"), (.290, -.285, .0, "mittel"), (.262, -.296, .046, "tief")): kasten((.044, .044, .044), (a, b, c + .023), m, .004, (0, 0, .25 * (1 if m == "tief" else -.4)))
    for i in range(11): q = -.37 + i * .022; k(q - .005, q + .005, -Y - .088, -Y - .082, 0, .055, "platte", .002)
    for q in (.018, .040): k(-.375, -.145, -Y - .082, -Y - .078, q - .003, q + .003, "zart", .0008)
def schule():
    grund(-.50, .50, -.27, .25)
    for s in (-1, 1):
        a, b = sorted((s * .115, s * .43)); k(a, b, -.14, .19, 0, .30, "stein"); dach(a, b, -.14, .19, .30, .13, "x")
        for z in (.045, .180):
            for q in (.19, .275, .36): vorn(s * q, z, .052, .080, -.14)
    for z in (.045, .180):
        for y in (-.06, .03, .12): seite(y, z, .052, .080, .43)
    k(-.118, .118, -.185, .20, 0, .40, "stein"); dach(-.118, .118, -.185, .20, .40, .12, "y"); quer(.045, .012, (0, -.185, .325), "platte", fase=.002, achse="y"); ring(.045, .005, (0, -.191, .325), "dunkel", (PI / 2, 0, 0)); k(-.002, .002, -.196, -.191, .325, .355, "dunkel", .0004); k(0, .022, -.196, -.191, .323, .327, "dunkel", .0004)
    for x in (-.055, .055): vorn(x, .170, .050, .075, -.185)
    tuer(0, .095, .110, -.185); k(-.08, .08, -.265, -.185, .128, .137, "tief", .002); k(-.085, .085, -.26, -.185, 0, .007, "zart"); k(-.10, .10, -.235, -.185, 0, .012, "zart")
    rohr([(0, -.02, .50), (0, -.02, .67)], .0028, "metall", gerade=True); k(0, .070, -.021, -.019, .620, .665, "tief", .0004); hecke(-.42, -.13, -.20, -.165); hecke(.13, .42, -.20, -.165)
def laden(schild=None, oben=True):
    hh = .31 if oben else .20; grund(-.36, .36, -.34, .22); k(-.30, .30, -.19, .19, 0, hh, "stein")
    for x in (-.185, .185): vorn(x, .030, .170, .110, -.19, 1, 0, bank=False)
    tuer(0, .090, .140, -.19); markise(-.285, .285, -.19, .192, n=15)
    if oben:
        for x in (-.215, -.075, .075, .215): vorn(x, .215, .070, .065, -.19)
        for y in (-.10, .0, .10): seite(y, .215, .056, .065, .30)
    for y in (-.085, .085): seite(y, .050, .100, .085, .30, 2)
    attika(-.30, .30, -.19, .19, hh); technik(.15, .08, hh + .016); return hh + .016
def kaufhaus():
    z = laden(); k(-.065, .065, -.185, -.165, z + .012, z + .165, "tief", .006); rohr([(-.035, -.175, z), (-.035, -.175, z + .03)], .004, "metall", gerade=True); rohr([(.035, -.175, z), (.035, -.175, z + .03)], .004, "metall", gerade=True)
    k(-.030, .030, -.190, -.184, z + .045, z + .100, "platte", .004); bogen([(-.016, -.187, z + .098), (-.016, -.187, z + .125), (.016, -.187, z + .125), (.016, -.187, z + .098)], .0035, "platte", .4)
    for x in (-.245, .245): kasten((.040, .040, .040), (x, -.285, .020), "mittel", .003); rund(.016, .040, .062, "zart", x=x, y=-.285, fase=.003)
def gastro():
    z = laden(oben=False); k(-.060, .060, -.185, -.165, z + .012, z + .155, "tief", .006)
    for x in (-.03, .03): rohr([(x, -.175, z), (x, -.175, z + .03)], .004, "metall", gerade=True)
    for q in (-.010, 0, .010): k(-.022 + q - .0022, -.022 + q + .0022, -.190, -.184, z + .100, z + .130, "platte", .001)
    k(-.0335, -.0105, -.190, -.184, z + .092, z + .101, "platte", .002); k(-.025, -.019, -.190, -.184, z + .040, z + .095, "platte", .0015); k(.018, .024, -.190, -.184, z + .040, z + .130, "platte", .0015); k(.022, .034, -.190, -.184, z + .082, z + .130, "platte", .004)
    for x in (-.20, .20):
        rund(.042, .066, .072, "platte", x=x, y=-.285, fase=.002); rund(.004, .004, .067, "metall", x=x, y=-.285, fase=.0005); rund(.022, 0, .004, "dunkel", x=x, y=-.285, fase=.001)
        for s in (-1, 1): rund(.018, .036, .042, "mittel", x=x + s * .068, y=-.288, fase=.002); [rohr([(x + s * .068 + .012 * math.cos(w), -.288 + .012 * math.sin(w), .037), (x + s * .068 + .016 * math.cos(w), -.288 + .016 * math.sin(w), 0)], .0016, "dunkel", gerade=True) for w in (.5, 2.1, 3.6, 5.2)]
def fitness():
    grund(-.36, .36, -.28, .24); k(-.30, .30, -.19, .19, 0, .30, "stein"); k(-.262, .262, -.193, -.18, .03, .262, "fenster")
    for i in range(10): q = -.262 + i * .524 / 9; k(q - .004, q + .004, -.208, -.18, .018, .274, "platte", .001)
    for q in (.022, .146, .268): k(-.266, .266, -.206, -.18, q - .005, q + .005, "platte", .001)
    for y in (-.10, .0, .10): seite(y, .060, .070, .170, .30, 0, 2, bank=False)
    tuer(0, .110, .136, -.200); attika(-.30, .30, -.19, .19, .30); k(-.03, .03, -.02, .02, .315, .335, "dunkel", .003); rohr([(0, 0, .33), (0, 0, .385)], .007, "metall", gerade=True); quer(.0095, .30, (0, 0, .392), "metall", fase=.002)
    for s in (-1, 1):
        for d, r, m in ((.070, .062, "tief"), (.098, .062, "dunkel"), (.124, .046, "tief")): quer(r, .022, (s * d, 0, .392), m, fase=.004); ring(r * .72, .0016, (s * (d + .0112), 0, .392), "zart", (0, PI / 2, 0))
    hecke(-.29, -.09, -.255, -.220); hecke(.09, .29, -.255, -.220)
def halle():
    grund(-.44, .44, -.30, .26); k(-.38, .38, -.20, .21, 0, .22, "stein")
    for i in range(31): q = -.372 + i * .744 / 30; k(q - .002, q + .002, -.203, -.199, .0, .22, "zart", .0004)
    for y in range(17): q = -.19 + y * .39 / 16; k(.379, .383, q - .002, q + .002, .0, .22, "zart", .0004)
    for i in range(3):
        a = -.38 + i * .76 / 3; b = a + .76 / 3; netz([(a, y, c) if p else (b, y, c) for y in (-.205, .215) for p, c in ((1, .22), (0, .22), (0, .36))], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (0, 2, 5, 3)], "tief", 0)
        for j in range(12): y = -.20 + j * .41 / 11; rohr([(a, y, .222), (b, y, .362)], .0024, "tief", gerade=True)
        k(b - .001, b + .004, -.185, .195, .240, .345, "fenster", .0005); [k(b, b + .007, y - .002, y + .002, .235, .350, "platte", .0004) for y in [-.185 + j * .38 / 8 for j in range(9)]]
    for x in (-.255, -.060):
        k(x - .088, x + .088, -.212, -.19, 0, .165, "platte", .001)
        for j in range(8): k(x - .078, x + .078, -.216, -.19, .004 + j * .0195, .0215 + j * .0195, "mittel", .002)
        k(x - .078, x + .078, -.2175, -.19, .1018, .1185, "fenster", .001)
    tuer(.155, .058, .118, -.203, 1); k(.10, .21, -.27, -.20, .135, .142, "tief", .002); vorn(.29, .075, .100, .060, -.20, 2)
    for a, b, c in ((-.385, -.26, 0), (-.335, -.27, 0), (-.362, -.262, .042)): kasten((.044, .044, .040), (a, b, c + .020), "zart", .0015); k(a - .004, a + .004, b - .0225, b + .0225, c + .0005, c + .0408, "mittel", .0004)
def oeffentlich():
    for i in range(4): d = .022 * i; k(-.40 + d, .40 - d, -.32 + d, .28 - d, i * .016, (i + 1) * .016, "platte", .0015)
    z = .064; k(-.28, .28, -.12, .19, z, z + .27, "stein")
    for i in range(6):
        x = -.265 + i * .106; rund(.0215, z + .012, z + .245, "platte", x=x, y=-.20, r2=.0185, fase=.001); k(x - .028, x + .028, -.228, -.172, z, z + .012, "platte", .002); k(x - .027, x + .027, -.227, -.173, z + .245, z + .258, "platte", .002)
        for j in range(16): w = j / 16 * 2 * PI; rohr([(x + .0212 * math.cos(w), -.20 + .0212 * math.sin(w), z + .02), (x + .0184 * math.cos(w), -.20 + .0184 * math.sin(w), z + .24)], .0014, "zart", gerade=True)
    k(-.305, .305, -.235, .20, z + .258, z + .295, "platte", .002); k(-.315, .315, -.245, .21, z + .295, z + .305, "zart", .002); dach(-.30, .30, -.23, .20, z + .305, .135, "y", ue=.018); ring(.030, .004, (0, -.233, z + .355), "zart", (PI / 2, 0, 0)); quer(.028, .010, (0, -.230, z + .355), "tief", fase=.001, achse="y")
    tuer_z(0, .10, .20, -.12, z)
    for x in (-.19, .19): vorn(x, z + .07, .060, .120, -.12, 1, 1)
    for y in (-.06, .035, .13): seite(y, z + .07, .050, .120, .28, 1, 1)
def tuer_z(x, b, h, y, z): k(x - b / 2 - .014, x + b / 2 + .014, y - .014, y + .01, z, z + h + .014, "platte"); k(x - b / 2, x + b / 2, y - .018, y + .01, z, z + h, "tief"); k(x - .0015, x + .0015, y - .020, y, z, z + h, "dunkel", .0003); [k(x + s * b / 4 - .016, x + s * b / 4 + .016, y - .021, y, z + q, z + q + .07, "mittel", .002) for s in (-1, 1) for q in (.02, .11)]
def praxis():
    grund(-.38, .36, -.28, .24)
    k(-.31, -.06, -.14, .19, 0, .31, "stein"); k(.05, .30, -.14, .19, 0, .31, "stein"); k(-.062, .052, -.165, .19, 0, .355, "tief")
    for z in (.050, .195):
        for x in (-.245, -.130, .115, .230): vorn(x, z, .066, .085, -.14)
        for y in (-.065, .035, .130): seite(y, z, .056, .085, .30)
    vorn(-.005, .205, .070, .085, -.165); tuer(-.005, .080, .120, -.165); k(-.07, .06, -.245, -.165, .142, .151, "platte", .002); attika(-.31, -.064, -.14, .19, .31); attika(.054, .30, -.14, .19, .31); attika(-.060, .050, -.165, .19, .355, "dunkel")
    k(-.062, .052, -.130, -.112, .378, .492, "platte", .008); k(-.018, .008, -.135, -.110, .395, .475, "tief", .0004); k(-.045, .035, -.1348, -.110, .422, .448, "tief", .0004); technik(.18, .08, .326); hecke(-.30, -.09, -.215, -.178); hecke(.08, .29, -.215, -.178)
def hotel():
    grund(-.34, .36, -.30, .24); n, h = 5, .125; z0 = .15; top = z0 + n * h; k(-.27, .27, -.18, .19, 0, top, "stein"); k(-.275, .275, -.185, .195, z0 - .008, z0 + .006, "zart")
    k(-.255, .255, -.184, -.17, .020, .125, "fenster"); [k(q - .003, q + .003, -.190, -.17, .012, .130, "dunkel", .0006) for q in [-.255 + i * .51 / 10 for i in range(11)]]
    for i in range(n):
        z = z0 + i * h + .022
        for x in (-.200, -.085, .030): vorn(x, z, .070, .078, -.18, bank=False); k(x - .050, x + .050, -.225, -.18, z - .016, z - .009, "platte", .001); [rohr([(x - .047 + j * .094 / 8, -.222, z - .010), (x - .047 + j * .094 / 8, -.222, z + .026)], .0012, "dunkel", gerade=True) for j in range(9)]; k(x - .050, x + .050, -.2245, -.2195, z + .025, z + .029, "dunkel", .0008)
        for y in (-.105, .0, .105): seite(y, z, .060, .078, .27)
    k(.140, .205, -.232, -.212, z0 + .06, top - .06, "tief", .006); [k(.160, .185, -.214, -.178, q, q + .008, "metall", .001) for q in (z0 + .12, top - .13)]
    for i, b in enumerate("HOTEL"): schrift(b, (.1725, -.234, top - .115 - i * .088), .066, "platte")
    attika(-.27, .27, -.18, .19, top); technik(-.1, .08, top + .016); technik(.1, .1, top + .016); tuer(0, .100, .112, -.186); k(-.11, .11, -.285, -.18, .134, .145, "tief", .003); [rohr([(x, -.275, 0), (x, -.275, .135)], .0035, "metall", gerade=True) for x in (-.10, .10)]; k(-.045, .045, -.30, -.19, 0, .003, "mittel", .0005)
    for x in (-.19, .19): rund(.018, 0, .034, "dunkel", x=x, y=-.245, r2=.022, fase=.002); kugel((.027, .027, .030), (x, -.245, .058), "mittel")
def autohaus():
    grund(-.46, .44, -.34, .24); k(-.36, .36, -.04, .19, 0, .24, "stein"); k(-.345, .20, -.052, -.03, .012, .228, "fenster")
    for i in range(7): q = -.345 + i * .545 / 6; k(q - .004, q + .004, -.060, -.03, 0, .235, "platte", .001)
    k(-.345, .20, -.058, -.03, .118, .124, "platte", .0008); seite(.075, .070, .130, .100, .36, 2); tuer(.28, .07, .128, -.045, 1)
    k(-.42, .41, -.30, .22, .240, .282, "tief", .006); k(-.405, .395, -.285, .205, .236, .242, "platte", .001)
    for x in (-.375, .365): rund(.0085, 0, .24, "platte", x=x, y=-.265, fase=.001)
    # Wagen: flache Limousine, sauber aus Querschnitten
    cx, cy = -.03, -.185; L = .17
    platte([(-.050, .022), (.050, .022), (.055, .050), (.046, .066), (-.046, .066), (-.055, .050)], .001, "mittel", 0) if False else None
    netz2 = [(-L, .030), (-L, .060), (-L + .05, .070), (-.045, .074), (.0, .108), (.070, .108), (.118, .076), (L - .004, .070), (L, .050), (L - .002, .030)]
    for (b, m, P) in ((.100, "platte", [(x, z) for x, z in netz2 if z < .09] ), (.086, "fenster", [(-.052, .072), (-.004, .1045), (.072, .1045), (.116, .072)])):
        v = [(cx + x, cy + s * b / 2, z) for s in (-1, 1) for x, z in P]; q = len(P); netz(v, [tuple(range(q)), tuple(range(2 * q - 1, q - 1, -1))] + [(i, (i + 1) % q, q + (i + 1) % q, q + i)[::-1] for i in range(q)], m, .006 if m == "platte" else .003)
    k(cx - .004, cx + .072, cy - .040, cy + .040, .1035, .1095, "platte", .003); [k(cx + q - .003, cx + q + .003, cy - .0445, cy + .0445, .072, .106, "platte", .001) for q in (.034,)]
    for x in (-.105, .105):
        for s in (-1, 1): quer(.027, .018, (cx + x, cy + s * .046, .027), "dunkel", fase=.004, achse="y"); quer(.017, .019, (cx + x, cy + s * .0465, .027), "metall", fase=.002, achse="y")
    k(cx - L - .002, cx - L + .004, cy - .040, cy - .018, .050, .057, "metall", .001); k(cx - L - .002, cx - L + .004, cy + .018, cy + .040, .050, .057, "metall", .001)
def haus(): buero()
def blatt(b, h, r, d, m, x=0, mx=0, mz=0, f=.006): return platte(runde(b, h, r, mx, mz), d, m, f, x=x)
def aufgaben():
    blatt(.62, .80, .085, .050, "platte", 0, 0, .42, .010); blatt(.24, .085, .030, .030, "metall", .030, 0, .795, .006); blatt(.11, .030, .014, .034, "dunkel", .034, 0, .800, .004)
    for i, l in enumerate((.30, .22, .26)):
        z = .600 - i * .165; blatt(.088, .088, .024, .012, "tief" if i < 2 else "zart", .028, -.185, z, .003); blatt(l, .030, .0145, .010, "mittel", .027, -.085 + l / 2, z, .003)
        if i < 2: rohr([(.037, -.207, z + .001), (.037, -.191, z - .017), (.037, -.160, z + .020)], .0062, "platte", gerade=True)
def kalender():
    blatt(.76, .76, .095, .060, "platte", 0, 0, .38, .010); platte([(-.382, .590)] + [(y, z) for y, z in reversed(runde(.764, .30, .096, 0, .612)) if z > .612] + [(.382, .590)], .063, "tief", .006)
    for y in (-.20, .20): rohr([(.0, y, .715), (.0, y, .835)], .018, "metall", gerade=True); rund(.021, .745, .757, "dunkel", x=0, y=y, fase=.002)
    for z in range(3):
        for s in range(4): on = (z, s) == (1, 2); blatt(.104, .104, .030, .012, "dunkel" if on else "zart", .032, -.255 + s * .170, .455 - z * .150, .003)
    rohr([(.041, .068, .306), (.041, .081, .290), (.041, .106, .322)], .0058, "platte", gerade=True)
def chat():
    blatt(.62, .42, .135, .050, "tief", -.070, .115, .60, .010); blatt(.68, .46, .145, .056, "platte", .030, -.065, .33, .012)
    netz([(x, y, z) for x in (.004, .056) for y, z in ((-.31, .22), (-.15, .115), (-.345, .035))], [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], "platte", .008)
    for i, l in enumerate((.36, .24)): blatt(l, .034, .0165, .010, "mittel" if i == 0 else "zart", .059, -.245 + l / 2, .375 - i * .085, .003)
def schluessel():
    a = platte([(r * math.cos(w), .78 + r * math.sin(w)) for r, ws in ((.17, [i / 48 * 2 * PI for i in range(48)]),) for w in ws], .040, "tief", .008); loch = quer(.066, .2, (0, 0, .82), "tief", fase=0); b = a.modifiers.new("loch", "BOOLEAN"); b.object = loch; b.operation = "DIFFERENCE"; loch.hide_render = True
    a.modifiers.move(len(a.modifiers) - 1, 0); ring(.066, .005, (.019, 0, .82), "metall", (0, PI / 2, 0)); blatt(.115, .075, .012, .052, "metall", 0, 0, .615, .006)
    platte([(-.040, .60), (-.040, .065), (0, .02), (.040, .065), (.040, .10), (.066, .125), (.040, .150), (.040, .185), (.074, .215), (.040, .245), (.040, .285), (.060, .310), (.040, .335), (.040, .60)], .020, "metall", .002); k(.0095, .0112, -.016, -.006, .09, .575, "mittel", .0004); W.rotation_euler = (0, 0, 0)
    ring(.115, .009, (0, 0, .955), "metall", (PI / 2 + .25, 0, .75))
def markt():
    grund(-.44, .44, -.30, .24); k(-.36, .36, -.15, .0, 0, .215, "stein")
    for i in range(29): q = -.354 + i * .708 / 28; k(q - .0095, q + .0095, -.158, -.148, .012, .205, "platte", .002)
    for j in range(7): q = -.142 + j * .135 / 6; k(.358, .366, q - .0085, q + .0085, .012, .205, "platte", .002)
    k(-.39, .39, -.185, .02, .215, .232, "zart", .003)
    for x in (-.36, .36):
        for y in (-.165, .17): rohr([(x, y, 0 if y > 0 else .23), (x, y, .60 if y > 0 else .53)], .008, "metall", gerade=True)
    markise(-.41, .41, .19, .625, t=.42, f=.115, n=13); blatt_v = k(-.085, .085, -.170, -.155, .065, .155, "tief", .012); rohr([(-.026, -.173, .110), (-.006, -.173, .090), (.032, -.173, .132)], .006, "platte", gerade=True)
    for x, m in ((-.27, "zart"), (-.155, "mittel")): [k(x - .05, x + .05, -.135, -.045, .234 + i * .016, .245 + i * .016, m, .002) for i in range(3)]
    for x in (-.045, .010, .065): rund(.018, .232, .300, "platte", x=x, y=-.09, fase=.005); rund(.008, .299, .318, "dunkel", x=x, y=-.09, fase=.001); rund(.0184, .250, .280, "mittel", x=x, y=-.09, fase=.0005); k(x - .022, x + .004, -.095, -.085, .316, .326, "tief", .002)
    rund(.046, .232, .320, "tief", x=.225, y=-.085, r2=.060, fase=.003); ring(.060, .004, (.225, -.085, .320), "metall"); rund(.055, .305, .312, "mittel", x=.225, y=-.085, fase=.001); bogen([(.165, -.085, .318), (.172, -.11, .395), (.278, -.11, .395), (.285, -.085, .318)], .003, "metall", .15)
ALLE.update(buero=buero, haus=haus, wohnen=wohnen, kita=kita, schule=schule, kaufhaus=kaufhaus, gastro=gastro, fitness=fitness, halle=halle, oeffentlich=oeffentlich, praxis=praxis, hotel=hotel, autohaus=autohaus, aufgaben=aufgaben, kalender=kalender, chat=chat, schluessel=schluessel, markt=markt)
ZEICHEN = ("aufgaben", "kalender", "chat", "schluessel")
fl = flaeche
def flaeche(ort, zu, gr, staerke, farbe): fl(ort, zu, gr, staerke * (1.14 if stil != "nacht" else 1.6), (1, 1, 1))
def bild(name):
    neu(); sc = bpy.context.scene; ALLE[name](); bpy.context.view_layer.update()
    blick = Vector((-2.3, 2.15, -1.18) if name not in ZEICHEN else (-2.9, 1.35, -.62)).normalized(); q = blick.to_track_quat("-Z", "Y"); M = q.to_matrix().transposed(); dg = bpy.context.evaluated_depsgraph_get(); P = []
    for o in sc.objects:
        if o.type in ("MESH", "CURVE", "FONT") and not o.hide_render: e = o.evaluated_get(dg); me = e.to_mesh(); P += [M @ (e.matrix_world @ v.co) for v in me.vertices]; e.to_mesh_clear()
    lo = Vector((min(p[i] for p in P) for i in range(3))); hi = Vector((max(p[i] for p in P) for i in range(3))); s = 1 / max(hi.x - lo.x, hi.y - lo.y); W.scale = (s, s, s); W.location = Vector((0, .15, .5)) - q.to_matrix() @ ((lo + hi) / 2 * s); Z = (0, .15, .5)
    bpy.context.view_layer.update(); unten = W.location.z + (-.016 if name not in ZEICHEN else .0) * s
    if not os.environ.get("OHNE_SCHATTEN"): bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, unten - .001)); bpy.context.object.is_shadow_catcher = True; bpy.context.object.data.materials.append(S["zart"])
    flaeche((-1.1, -1.9, 1.9), Z, (.9, 1.2), 34, 0); flaeche((2.0, -.2, 1.2), Z, (.8, 1.8), 13, 0); flaeche((0, .3, 2.5), Z, (1.5, 1.3), 15, 0)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = GRUND; bg.inputs[1].default_value = .62 if stil != "nacht" else .55
    kam = bpy.data.cameras.new("k"); kam.type = "ORTHO"; kam.ortho_scale = 1.16; ko = bpy.data.objects.new("k", kam); sc.collection.objects.link(ko); ko.location = Vector(Z) - blick * 3.5; ko.rotation_euler = q.to_euler(); sc.camera = ko
    r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = proben; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; r.film_transparent = True; r.resolution_x = r.resolution_y = kante; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; sc.view_settings.view_transform = "Standard"
    r.filepath = f"{ordner}/{stil}-{name}.png"; bpy.ops.render.render(write_still=True)
if __name__ == "__main__":
    for n in namen: bild(n)
