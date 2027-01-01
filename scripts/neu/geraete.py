"""Alle Gerätearten als 3D-Bild im Stil des Akku-Saugers (Stefan, 31.12.2026, 21:55: „So auch Geräte in der app darstellen"). Eigene Entwürfe in Weiß und Stundello-Blau, ohne Marke.
Aufruf: python scripts/neu/geraete.py <ordner> [proben] [kante] [name …]   (Python 3.11 mit dem Modul bpy, Cycles auf der CPU, durchsichtiger Grund)
Der Akku-Sauger selbst kommt aus sauger.py. Verteilen in Web, iPhone und Android: scripts/neu/geraete-verteilen.py"""
import math, sys
import bpy, bmesh
from mathutils import Matrix, Vector

ordner = sys.argv[1]; proben = int(sys.argv[2]) if len(sys.argv) > 2 else 48; kante = int(sys.argv[3]) if len(sys.argv) > 3 else 640; nur = sys.argv[4:]
PI = math.pi
GRUND = (.80, .88, 1, 1)  # Farbe der Umgebung
W = None  # Wurzel des Modells, alles hängt daran
S = {}    # Stoffe

def stoff(name, farbe, metall=0.0, rau=0.35, glas=0.0, lack=0.0, leuchtet=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*farbe, 1); b.inputs["Metallic"].default_value = metall; b.inputs["Roughness"].default_value = rau
    b.inputs["Transmission Weight"].default_value = glas; b.inputs["Coat Weight"].default_value = lack; b.inputs["Coat Roughness"].default_value = 0.05
    if leuchtet: b.inputs["Emission Color"].default_value = (*farbe, 1); b.inputs["Emission Strength"].default_value = leuchtet
    if glas: b.inputs["IOR"].default_value = 1.08
    S[name] = m

def neu():
    global W
    bpy.ops.wm.read_factory_settings(use_empty=True); S.clear()
    stoff("weiss", (.74, .77, .82), rau=.3, lack=.6); stoff("grau", (.30, .33, .38), metall=.55, rau=.3); stoff("dunkel", (.035, .045, .07), rau=.42, lack=.3); stoff("gummi", (.022, .026, .036), rau=.62)
    stoff("blau", (.02, .20, .86), metall=.75, rau=.2, lack=.8); stoff("hell", (.16, .50, 1.0), metall=.35, rau=.25, lack=.7); stoff("glas", (.86, .95, 1.0), rau=.0, glas=1.0, lack=1.0); stoff("metall", (.62, .67, .74), metall=1.0, rau=.28)
    stoff("borste", (.06, .32, .95), rau=.85); stoff("faser", (.82, .86, .93), rau=.95); stoff("licht", (.35, .75, 1.0), leuchtet=5.0); stoff("schirm", (.02, .03, .06), rau=.08, lack=1.0); stoff("scheibe", (.012, .022, .055), rau=.34)
    W = bpy.data.objects.new("wurzel", None); bpy.context.scene.collection.objects.link(W)

def fertig(o, m, fase=0.0, glatt=True, winkel=40, stufen=6):
    o.data.materials.append(S[m]); o.parent = W
    if fase:
        b = o.modifiers.new("f", "BEVEL"); b.width = fase; b.segments = stufen; b.limit_method = "ANGLE"; b.angle_limit = math.radians(winkel)
    if glatt and o.type == "MESH":
        for p in o.data.polygons: p.use_smooth = True
        n = o.modifiers.new("n", "WEIGHTED_NORMAL"); n.keep_sharp = True
    return o
def rund(r, z0, z1, m, x=0., y=0., r2=None, fase=.003, ecken=96):
    bpy.ops.mesh.primitive_cone_add(vertices=ecken, radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0, location=(x, y, (z0 + z1) / 2)); return fertig(bpy.context.object, m, fase)
def kasten(g, ort, m, fase=.01, dreh=(0, 0, 0), stufen=8):
    bpy.ops.mesh.primitive_cube_add(size=1, location=ort, rotation=dreh); o = bpy.context.object; o.scale = g; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return fertig(o, m, fase, stufen=stufen)
def quer(r, l, ort, m, fase=.004, achse="x", ecken=96):
    d = (0, PI / 2, 0) if achse == "x" else (PI / 2, 0, 0); bpy.ops.mesh.primitive_cylinder_add(vertices=ecken, radius=r, depth=l, location=ort, rotation=d); return fertig(bpy.context.object, m, fase)
def ring(r, d, ort, m, dreh=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=d, major_segments=96, minor_segments=20, location=ort, rotation=dreh); return fertig(bpy.context.object, m)
def kugel(g, ort, m, dreh=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, radius=1, location=ort, rotation=dreh); o = bpy.context.object; o.scale = g; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return fertig(o, m)
def weg(p, n=160):
    """Weiche Linie durch alle Punkte (Catmull-Rom)."""
    q = [Vector(p[0]) * 2 - Vector(p[1])] + [Vector(x) for x in p] + [Vector(p[-1]) * 2 - Vector(p[-2])]; aus = []
    for i in range(n + 1):
        t = i / n * (len(p) - 1); k = min(int(t), len(p) - 2); t -= k; a, b, c, d = q[k:k + 4]
        aus.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return aus
def rohr(p, r, m, rillen=False, n=None, gerade=False):
    """Rohr oder geriffelter Schlauch entlang der Punkte."""
    l = [Vector(x) for x in p] if gerade else weg(p, n or (520 if rillen else 120))
    k = bpy.data.curves.new("k", "CURVE"); k.dimensions = "3D"; k.bevel_depth = r; k.bevel_resolution = 10; k.use_fill_caps = True
    s = k.splines.new("POLY"); s.points.add(len(l) - 1)
    for i, (a, v) in enumerate(zip(s.points, l)): a.co = (*v, 1); a.radius = (1.0 if i % 6 < 3 else .84) if rillen else 1
    o = bpy.data.objects.new("rohr", k); bpy.context.scene.collection.objects.link(o); k.materials.append(S[m]); s.use_smooth = True; o.parent = W; return o
def bogen(p, r, m, ecke=.05):
    """Rohr mit geraden Stücken und gleichmäßig runden Ecken."""
    P = [Vector(x) for x in p]; l = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, v = (a - b).normalized(), (c - b).normalized(); e = min(ecke, (a - b).length * .5, (c - b).length * .5)
        l += [((b + u * e) * (1 - t) ** 2 + b * 2 * t * (1 - t) + (b + v * e) * t ** 2) for t in [i / 14 for i in range(15)]]
    return rohr(l + [P[-1]], r, m, gerade=True)
def platte(umriss, breite, m, fase=.02, x=0., stufen=8, winkel=25):
    """Seitenansicht (y, z) in die Breite gezogen, mit runden Kanten."""
    me = bpy.data.meshes.new("p"); bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x - breite / 2, y, z)) for y, z in umriss])
    e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in e["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(breite, 0, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("p", me); bpy.context.scene.collection.objects.link(o); return fertig(o, m, fase, stufen=stufen, winkel=winkel)
def rad(r, b, ort, nabe="weiss"):
    quer(r, b, ort, "gummi", fase=min(b, r) * .32); quer(r * .60, b * 1.06, ort, nabe, fase=.004); quer(r * .20, b * 1.16, ort, "hell", fase=.003)
def rolle(x, y, r=.026):
    kasten((r * 1.1, r * 1.5, r * 1.1), (x, y, r * 1.9), "grau", .006); quer(r, r * .9, (x, y, r), "gummi", fase=r * .3)
def duese(ort, dreh=0., b=.27):
    c, s = math.cos(dreh), math.sin(dreh); x, y = ort
    kasten((b, .085, .034), (x, y, .026), "weiss", .015, (0, 0, dreh)); kasten((b * 1.01, .030, .016), (x + s * .034, y - c * .034, .013), "blau", .006, (0, 0, dreh))
    kasten((.05, .055, .034), (x - s * .012, y + c * .012, .054), "dunkel", .012, (0, 0, dreh))

# ---------- Modelle: vorn ist -y (im Bild links), die rechte Seite ist +x ----------
def staubsauger():
    rund(.150, .055, .085, "dunkel", fase=.012); rund(.158, .080, .255, "weiss", r2=.150, fase=.020); rund(.161, .238, .262, "blau", fase=.006); rund(.155, .258, .345, "weiss", r2=.120, fase=.040)
    rund(.082, .338, .352, "schirm", fase=.004); ring(.070, .0022, (0, 0, .3535), "licht"); quer(.017, .03, (.0, -.162, .175), "dunkel", achse="y"); kasten((.075, .02, .03), (0, -.150, .292), "dunkel", .008, (-.55, 0, 0))
    bogen([(-.085, .02, .315), (-.085, .02, .425), (.085, .02, .425), (.085, .02, .315)], .0135, "dunkel", .045)
    for w in (45, 135, 225, 315): rolle(.118 * math.cos(math.radians(w)), .118 * math.sin(math.radians(w)), .030)
    kasten((.05, .03, .05), (.152, -.02, .165), "hell", .010, (0, 0, .13))
    oben, fuss = Vector((-.16, -.395, .66)), Vector((-.10, -.52, .070))
    rohr([(0, -.170, .175), (0, -.235, .185), (.02, -.30, .29), (.03, -.27, .50), (-.03, -.27, .695), (-.13, -.345, .735), tuple(oben)], .0190, "dunkel", rillen=True)
    v = fuss - oben; rohr([oben, oben + v * .16], .0215, "weiss", gerade=True); rohr([oben + v * .14, oben + v * .96], .0140, "blau", gerade=True); rohr([oben + v * .50, oben + v * .56], .0190, "weiss", gerade=True); rohr([oben + v * .90, fuss], .0185, "weiss", gerade=True)
    duese((-.095, -.535), .25)
def nasssauger():
    for sx in (-1, 1): bogen([(sx * .155, -.13, .06), (sx * .155, .165, .06), (sx * .155, .185, .56), (0, .185, .56)], .0135, "dunkel", .06)
    rund(.150, .075, .37, "metall", fase=.022); rund(.1545, .120, .132, "blau", fase=.004); rund(.1545, .325, .337, "blau", fase=.004); rund(.165, .368, .392, "dunkel", fase=.008); rund(.160, .390, .50, "blau", r2=.128, fase=.045); rund(.088, .495, .507, "weiss", fase=.005)
    for i in range(18):
        w = i / 18 * 2 * PI; kasten((.004, .010, .028), (.1475 * math.cos(w), .1475 * math.sin(w), .425), "schirm", .001, (0, 0, w + PI / 2))
    bogen([(-.055, 0, .50), (-.055, 0, .553), (.055, 0, .553), (.055, 0, .50)], .0125, "weiss", .035)
    for s in (-1, 1): rad(.078, .034, (s * .185, .135, .078)); rolle(s * .12, -.125, .028); kasten((.020, .022, .055), (s * .160, -.005, .368), "hell", .006)
    quer(.024, .045, (0, -.158, .250), "dunkel", achse="y")
    oben, fuss = Vector((-.17, -.43, .74)), Vector((-.10, -.56, .07))
    rohr([(0, -.180, .250), (0, -.265, .270), (.03, -.32, .42), (.02, -.29, .64), (-.05, -.32, .80), (-.14, -.385, .815), tuple(oben)], .0215, "gummi", rillen=True)
    v = fuss - oben; rohr([oben, oben + v * .15], .0230, "weiss", gerade=True); rohr([oben + v * .13, oben + v * .97], .0150, "metall", gerade=True); rohr([oben + v * .90, fuss], .0200, "weiss", gerade=True); duese((-.095, -.575), .25, .31)
def scheuersaugmaschine():
    platte([(-.30, .115), (.27, .115), (.30, .17), (.27, .26), (-.22, .26), (-.31, .19)], .34, "dunkel", .030)
    platte([(-.255, .235), (.265, .235), (.285, .42), (.225, .50), (-.095, .475), (-.255, .36)], .365, "weiss", .055); platte([(-.075, .455), (.215, .478), (.250, .535), (.165, .605), (-.020, .565)], .325, "blau", .040)
    kasten((.21, .15, .012), (0, .07, .602), "hell", .006, (.24, 0, 0)); kasten((.004, .24, .055), (.185, .02, .345), "blau", .002); kasten((.006, .16, .010), (.186, .02, .300), "licht", .002)
    rund(.205, .055, .115, "weiss", y=-.225, r2=.180, fase=.026); rund(.209, .050, .070, "blau", y=-.225, fase=.006); rund(.190, .006, .052, "borste", y=-.225, r2=.200, fase=.004); rund(.055, .112, .165, "grau", y=-.225, fase=.012)
    for s in (-1, 1): rad(.108, .045, (s * .192, .125, .108))
    bogen([(-.150, .25, .455), (-.150, .335, .70), (-.150, .425, .735), (.150, .425, .735), (.150, .335, .70), (.150, .25, .455)], .0165, "dunkel", .05)
    platte([(.235, .615), (.345, .700), (.360, .745), (.330, .765), (.215, .665)], .205, "weiss", .018); kasten((.120, .070, .008), (.0, .272, .7225), "schirm", .004, (.72, 0, 0)); kasten((.060, .007, .010), (0, .262, .7225), "licht", .002, (.72, 0, 0))
    l = [(x, .395 - .55 * x * x, .060) for x in [i / 12 * .27 for i in range(-12, 13)]]
    rohr(l, .021, "weiss", gerade=True); rohr([(x, y + .004, .028) for x, y, _ in l], .015, "gummi", gerade=True); rohr([(0, .30, .13), (0, .355, .085)], .018, "grau", gerade=True)
    rohr([(.05, .385, .075), (.085, .445, .19), (.075, .425, .34), (.055, .29, .44)], .0190, "gummi", rillen=True, n=240)
def einscheibenmaschine():
    rund(.215, .042, .115, "weiss", r2=.180, fase=.034); rund(.2195, .036, .062, "blau", fase=.008); rund(.198, .002, .038, "borste", fase=.006); rund(.105, .108, .150, "grau", fase=.012); rund(.098, .145, .285, "blau", fase=.024); rund(.100, .180, .190, "weiss", fase=.003); rund(.080, .280, .305, "dunkel", r2=.066, fase=.010)
    for i in range(20):
        w = i / 20 * 2 * PI; kasten((.004, .008, .040), (.0965 * math.cos(w), .0965 * math.sin(w), .232), "schirm", .001, (0, 0, w + PI / 2))
    a, b = Vector((0, .155, .125)), Vector((0, .455, .96)); v = b - a
    kasten((.13, .085, .085), (0, .150, .125), "dunkel", .022)
    for s in (-1, 1): rad(.045, .026, (s * .088, .205, .050))
    for s in (-1, 1): rohr([a + Vector((s * .036, 0, 0)), b + Vector((s * .036, 0, 0))], .0125, "metall", gerade=True)
    w = math.atan2(v.y, v.z); m = a + v * .52
    kasten((.190, .115, .290), tuple(m + Vector((0, -.050, .018))), "weiss", .036, (-w, 0, 0)); kasten((.192, .040, .020), tuple(m + Vector((0, -.012, .165))), "hell", .006, (-w, 0, 0)); kasten((.194, .117, .022), tuple(m + Vector((0, -.066, -.046))), "blau", .006, (-w, 0, 0))
    kasten((.135, .075, .105), tuple(b), "dunkel", .024, (-w, 0, 0)); kasten((.072, .010, .024), tuple(b + Vector((0, -.036, .022))), "licht", .003, (-w, 0, 0))
    for s in (-1, 1): quer(.0165, .125, (s * .125, .455, .965), "weiss"); quer(.0195, .085, (s * .150, .455, .965), "gummi", fase=.007); kasten((.075, .010, .016), (s * .125, .428, .935), "hell", .004)
def hochdruckreiniger():
    platte([(-.145, .085), (.135, .085), (.150, .20), (.120, .52), (.060, .585), (-.055, .585), (-.130, .50), (-.160, .22)], .270, "weiss", .055); platte([(-.166, .150), (-.150, .150), (-.118, .490), (-.050, .575), (-.080, .586), (-.142, .505), (-.176, .230)], .190, "blau", .010)
    kasten((.275, .20, .035), (0, .0, .165), "blau", .012); kasten((.23, .20, .05), (0, -.03, .055), "dunkel", .018)
    for s in (-1, 1): rad(.112, .052, (s * .160, .095, .112))
    bogen([(-.105, .075, .50), (-.105, .135, .80), (.105, .135, .80), (.105, .075, .50)], .0150, "metall", .05); quer(.0215, .13, (0, .135, .80), "gummi", fase=.008)
    quer(.040, .024, (0, -.150, .425), "weiss", achse="y", fase=.006).rotation_euler = (PI / 2 - .18, 0, 0); quer(.032, .028, (0, -.152, .4245), "schirm", achse="y", fase=.003).rotation_euler = (PI / 2 - .18, 0, 0); kasten((.004, .006, .024), (.006, -.168, .432), "licht", .001, (-.18, -.6, 0))
    quer(.092, .036, (.158, -.010, .400), "dunkel", fase=.010); quer(.100, .010, (.142, -.010, .400), "blau", fase=.003); quer(.100, .010, (.206, -.010, .400), "blau", fase=.003)
    for i in range(3): ring(.082, .0115, (.156 + i * .018, -.010, .400), "gummi", (0, PI / 2, 0))
    quer(.024, .020, (.214, -.010, .400), "weiss")
    rohr([(.176, -.095, .395), (.190, -.150, .300), (.180, -.260, .160), (.120, -.345, .185), (.060, -.350, .34), (.055, -.305, .470)], .0110, "gummi")
    a, b = Vector((.055, -.285, .50)), Vector((-.075, -.525, .045)); v = b - a
    rohr([a, a + v * .24], .0200, "dunkel", gerade=True); rohr([a + v * .02 + Vector((0, .010, .01)), a + Vector((.012, .035, -.085))], .0165, "dunkel", gerade=True); rohr([a + v * .22, a + v * .92], .0095, "metall", gerade=True); rohr([a + v * .24, a + v * .30], .0150, "hell", gerade=True); rohr([a + v * .88, b], .0165, "blau", gerade=True)
def dampfreiniger():
    kugel((.170, .225, .135), (0, 0, .175), "weiss"); kugel((.150, .200, .125), (0, .008, .212), "blau"); ring(1, .028, (0, .003, .176), "dunkel").scale = (.166, .219, .30)
    bogen([(0, -.115, .28), (0, -.105, .395), (0, .105, .395), (0, .125, .28)], .0165, "weiss", .06); quer(.022, .10, (0, 0, .395), "gummi", achse="y", fase=.008)
    rund(.030, .325, .348, "dunkel", y=0, fase=.006); rund(.018, .345, .356, "hell", fase=.003); kasten((.075, .012, .030), (0, -.205, .185), "schirm", .006, (.12, 0, 0)); kasten((.040, .012, .008), (0, -.2095, .186), "licht", .002, (.12, 0, 0))
    for s in (-1, 1): rad(.070, .034, (s * .160, .105, .072)); rolle(s * .075, -.130, .030)
    rohr([(0, .195, .205), (0, .285, .225), (.09, .335, .36), (.15, .255, .53), (.10, .06, .615), (.02, -.13, .60), (-.04, -.255, .515)], .0155, "gummi", rillen=True)
    a, b = Vector((-.04, -.250, .520)), Vector((-.115, -.455, .075)); v = b - a
    rohr([a, a + v * .20], .0235, "weiss", gerade=True); rohr([a + v * .06, a + v * .06 + Vector((.01, .055, -.055))], .0150, "weiss", gerade=True); rohr([a + v * .17, a + v * .94], .0135, "blau", gerade=True); rohr([a + v * .86, b], .0180, "weiss", gerade=True)
    kasten((.235, .100, .034), (-.120, -.470, .032), "weiss", .014, (0, 0, .28)); kasten((.245, .108, .016), (-.120, -.470, .010), "faser", .007, (0, 0, .28)); kasten((.05, .05, .034), (-.116, -.458, .060), "dunkel", .012, (0, 0, .28))
def leiter():
    H = 1.0; v = lambda s, t: Vector((s * (.215 - .070 * t), -.235 + .215 * t, H * t)); h = lambda s, t: Vector((s * (.190 - .060 * t), .275 - .215 * t, H * .97 * t))
    def holm(f, s, m, b, d):
        a, e = f(s, .0), f(s, 1); r = e - a; o = kasten((b, d, r.length), tuple((a + e) / 2), m, .009); o.rotation_mode = "QUATERNION"; o.rotation_quaternion = r.to_track_quat("Z", "Y"); return o
    for s in (-1, 1):
        holm(v, s, "blau", .030, .062); holm(h, s, "metall", .024, .038)
        for f, m in ((v, "gummi"), (h, "gummi")): a = f(s, .012); kasten((.044, .076 if f is v else .052, .050), tuple(a + Vector((0, 0, .008))), m, .010)
    for i in range(5):
        t = .165 + i * .168; a = v(1, t); kasten((a.x * 2 - .010, .105, .026), (0, a.y + .012, a.z), "weiss", .008); kasten((a.x * 2 - .040, .012, .028), (0, a.y - .037, a.z), "hell", .003)
        for k in range(3): kasten((a.x * 2 - .050, .006, .005), (0, a.y - .006 + k * .022, a.z + .014), "grau", .001)
    for t in (.30, .62): a = h(1, t); quer(.0095, a.x * 2, (0, a.y, a.z), "metall", fase=.001)
    kasten((.330, .160, .040), (0, .010, H + .008), "weiss", .016); kasten((.250, .100, .010), (0, .010, H + .030), "blau", .004)
    for s in (-1, 1):
        a, e = v(s, .46), h(s, .46); rohr([a, (a + e) / 2 + Vector((0, 0, -.006)), e], .0065, "dunkel", gerade=True)
def fahrzeug():
    B = .52
    platte([(-.62, .15), (.60, .15), (.62, .22), (.615, .60), (.575, .665), (-.18, .665), (-.255, .635), (-.44, .415), (-.605, .345), (-.635, .27)], B, "weiss", .050, stufen=10)
    platte([(-.625, .150), (.615, .150), (.622, .235), (-.638, .235)], B + .010, "blau", .016)
    for s in (-1, 1):
        platte([(-.395, .405), (-.225, .610), (-.120, .610), (-.120, .405)], .006, "scheibe", .003, x=s * (B / 2 + .001), stufen=3); kasten((.006, .006, .37), (s * (B / 2 + .002), -.095, .425), "grau", .001); kasten((.006, .006, .37), (s * (B / 2 + .002), .230, .425), "grau", .001)
        kasten((.012, .050, .012), (s * (B / 2 + .006), -.055, .385), "dunkel", .004); kasten((.012, .050, .012), (s * (B / 2 + .006), .180, .385), "dunkel", .004); kasten((.050, .030, .066), (s * (B / 2 + .040), -.350, .435), "dunkel", .012)
        for y in (-.385, .370):
            quer(.126, .06, (s * (B / 2 - .026), y, .135), "dunkel", fase=.004); quer(.104, .062, (s * (B / 2 - .008), y, .104), "gummi", fase=.018); quer(.064, .066, (s * (B / 2 - .006), y, .104), "metall", fase=.006); quer(.020, .070, (s * (B / 2 - .004), y, .104), "hell", fase=.003)
        kasten((.075, .030, .052), (s * .185, -.612, .315), "licht", .012, (-.10, 0, 0)); kasten((.006, .30, .024), (s * (B / 2 + .003), .390, .505), "hell", .002); kasten((.006, .19, .024), (s * (B / 2 + .003), .335, .455), "blau", .002)
    platte([(-.452, .428), (-.446, .420), (-.262, .632), (-.270, .640)], B - .085, "scheibe", .003, stufen=3); kasten((.22, .012, .030), (0, -.637, .268), "dunkel", .008); kasten((B - .10, .020, .050), (0, -.632, .190), "dunkel", .012)
def reinigungswagen():
    kasten((.36, .72, .030), (0, 0, .105), "dunkel", .012); kasten((.34, .70, .016), (0, 0, .125), "blau", .006)
    for s in (-1, 1): rolle(s * .145, -.30, .040); rad(.075, .032, (s * .175, .285, .075))
    for s in (-1, 1): bogen([(s * .150, .20, .12), (s * .150, .20, .80), (s * .150, .335, .875)], .0125, "metall", .06)
    quer(.0185, .325, (0, .335, .875), "gummi", fase=.007); quer(.0115, .30, (0, .20, .70), "metall")
    kasten((.285, .115, .47), (0, .285, .445), "blau", .050); kasten((.315, .145, .034), (0, .285, .695), "weiss", .014)
    for y, m in ((-.205, "hell"), (.030, "weiss")):
        o = rund(.112, .135, .345, m, y=y, r2=.140, fase=.008); ring(.140, .0085, (0, y, .345), m); rund(.128, .325, .338, "schirm" if m == "weiss" else "dunkel", y=y, fase=.001); bogen([(-.143, y, .335), (-.136, y - .125, .235), (.136, y - .125, .235), (.143, y, .335)], .0045, "metall", .07) if m == "hell" else None
    kasten((.150, .140, .085), (0, .030, .395), "dunkel", .016); kasten((.130, .020, .110), (0, .085, .455), "hell", .008); rohr([(.080, .030, .41), (.110, .045, .60)], .0100, "metall", gerade=True); quer(.0150, .050, (.110, .046, .605), "gummi")
    a, b = Vector((-.040, -.200, .30)), Vector((-.115, -.040, 1.10)); rohr([a, b], .0110, "metall", gerade=True); v = b - a; rohr([a + v * .84, b], .0155, "blau", gerade=True)
    for i in range(46):
        w = i * 2.399; q = math.sqrt(i / 46) * .072; rohr([(-.040 + q * .3 * math.cos(w), -.200 + q * .3 * math.sin(w), .470), (-.040 + q * 1.15 * math.cos(w), -.200 + q * 1.15 * math.sin(w), .425), (-.040 + q * 1.25 * math.cos(w), -.200 + q * 1.25 * math.sin(w), .345)], .0105, "faser", n=10)
    rund(.030, .455, .505, "blau", x=-.052, y=-.172, r2=.020, fase=.008)
def kehrmaschine():
    platte([(-.30, .075), (.27, .075), (.30, .15), (.26, .29), (.02, .335), (-.22, .255), (-.325, .15)], .40, "weiss", .048); platte([(-.215, .235), (.030, .315), (.225, .275), (.195, .335), (.030, .375), (-.190, .290)], .345, "blau", .024)
    kasten((.405, .40, .028), (0, -.01, .135), "blau", .010)
    for s in (-1, 1): rad(.125, .042, (s * .222, .150, .125))
    for s in (-1, 1):
        x, y = s * .165, -.330; rund(.050, .080, .110, "dunkel", x=x, y=y, fase=.010); rund(.022, .108, .128, "hell", x=x, y=y, fase=.005)
        for i in range(56):
            w = i / 56 * 2 * PI; c, d = math.cos(w), math.sin(w); rohr([(x + .034 * c, y + .034 * d, .078), (x + .110 * c, y + .110 * d, .006)], .0062, "borste", gerade=True)
        kasten((.050, .130, .026), (x, y + .085, .130), "grau", .010)
    bogen([(-.170, .20, .22), (-.170, .505, .80), (.170, .505, .80), (.170, .20, .22)], .0145, "metall", .06); quer(.0200, .215, (0, .505, .80), "gummi", fase=.008); quer(.045, .024, (.208, .235, .250), "hell", fase=.008)
def saugroboter():
    rund(.172, .014, .030, "dunkel", fase=.006); rund(.176, .028, .088, "weiss", fase=.012); rund(.1775, .044, .054, "blau", fase=.002); rund(.160, .086, .0915, "schirm", fase=.002); rund(.157, .0905, .0935, "weiss", fase=.002)
    ring(.158, .0016, (0, 0, .0925), "licht"); rund(.050, .092, .122, "blau", y=.040, fase=.006); rund(.044, .120, .126, "schirm", y=.040, fase=.002); rund(.020, .0925, .0965, "hell", y=-.080, fase=.002); ring(.028, .0014, (0, -.080, .0945), "licht")
    for i in range(24):
        w = i / 24 * 2 * PI; kasten((.003, .004, .012), (.0495 * math.cos(w), .040 + .0495 * math.sin(w), .107), "schirm", .0005, (0, 0, w + PI / 2))
    for s in (-1, 1):
        for i in range(3):
            w = i / 3 * 2 * PI + .5 * s; x, y = s * .118, -.128
            for k in range(7): rohr([(x, y, .012), (x + .058 * math.cos(w + k * .07), y + .058 * math.sin(w + k * .07), .005)], .0019, "dunkel", gerade=True)
def sonstiges():
    rund(.150, .010, .270, "blau", r2=.190, fase=.012); ring(.192, .0105, (0, 0, .270), "blau"); rund(.178, .240, .255, "schirm", fase=.001); rund(.172, .225, .243, "hell", r2=.176, fase=.001)
    bogen([(-.200, 0, .256), (-.186, -.215, .125), (.186, -.215, .125), (.200, 0, .256)], .0062, "metall", .10); quer(.0140, .11, (0, -.215, .125), "weiss", fase=.005); [quer(.013, .014, (s * .200, 0, .256), "weiss", fase=.003) for s in (-1, 1)]
    x, y = .035, .075; rund(.056, .13, .345, "weiss", x=x, y=y, fase=.014); rund(.057, .215, .285, "hell", x=x, y=y, fase=.002); rund(.055, .343, .400, "weiss", x=x, y=y, r2=.022, fase=.012); rund(.025, .398, .432, "dunkel", x=x, y=y, fase=.004)
    platte([(y - .085, .447), (y - .085, .474), (y + .050, .486), (y + .058, .455), (y + .020, .430), (y - .020, .430)], .034, "blau", .009, x=x); platte([(y - .052, .448), (y - .034, .448), (y - .044, .372), (y - .062, .378)], .020, "dunkel", .005, x=x); quer(.0090, .022, (x, y - .094, .461), "weiss", achse="y", fase=.003)
    a, b = Vector((-.070, -.030, .20)), Vector((-.175, -.060, .52)); v = b - a; rohr([a, b], .0125, "weiss", gerade=True); rohr([a + v * .72, b + v * .03], .0165, "dunkel", gerade=True)
    o = kasten((.130, .070, .070), (.095, -.065, .285), "faser", .026, (.35, .30, .5)); o = kasten((.134, .074, .018), (.103, -.058, .318), "borste", .008, (.35, .30, .5))

ALLE = dict(staubsauger=staubsauger, nasssauger=nasssauger, scheuersaugmaschine=scheuersaugmaschine, einscheibenmaschine=einscheibenmaschine, hochdruckreiniger=hochdruckreiniger, dampfreiniger=dampfreiniger, leiter=leiter, fahrzeug=fahrzeug, reinigungswagen=reinigungswagen, kehrmaschine=kehrmaschine, saugroboter=saugroboter, sonstiges=sonstiges)

def flaeche(ort, zu, gr, staerke, farbe):
    l = bpy.data.lights.new("l", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = gr; l.energy = staerke; l.color = farbe
    o = bpy.data.objects.new("l", l); o.location = ort; o.rotation_euler = (Vector(zu) - Vector(ort)).to_track_quat("-Z", "Y").to_euler(); bpy.context.scene.collection.objects.link(o)

def bild(name):
    neu(); sc = bpy.context.scene; ALLE[name](); bpy.context.view_layer.update()
    blick = Vector((-2.5, 1.95, -.95 if name != "saugroboter" else -2.0)).normalized(); q = blick.to_track_quat("-Z", "Y"); M = q.to_matrix().transposed()
    dg = bpy.context.evaluated_depsgraph_get(); P = []
    for o in sc.objects:
        if o.type in ("MESH", "CURVE"):
            e = o.evaluated_get(dg); me = e.to_mesh(); P += [M @ (e.matrix_world @ v.co) for v in me.vertices]; e.to_mesh_clear()
    lo = Vector((min(p[i] for p in P) for i in range(3))); hi = Vector((max(p[i] for p in P) for i in range(3))); g = max(hi.x - lo.x, hi.y - lo.y); k = 1.0 / g  # größte Kante im Bild = 1
    W.scale = (k, k, k); mitte = q.to_matrix() @ ((lo + hi) / 2 * k); W.location = Vector((0, .15, .5)) - mitte
    Z = (0, .15, .5)
    flaeche((-1.6, -1.2, 1.7), Z, (1.1, 1.9), 27, (1, .98, .96)); flaeche((1.7, .3, 1.0), Z, (.35, 1.9), 24, (.62, .80, 1)); flaeche((.4, -2.2, .5), Z, (1.6, 1.0), 8, (.92, .96, 1)); flaeche((0, .6, 2.3), Z, (1.2, .8), 11, (1, 1, 1))
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = GRUND; w.node_tree.nodes["Background"].inputs[1].default_value = .42
    kam = bpy.data.cameras.new("k"); kam.type = "ORTHO"; kam.ortho_scale = 1.06; ko = bpy.data.objects.new("k", kam); sc.collection.objects.link(ko); ko.location = Vector(Z) - blick * 3.5; ko.rotation_euler = q.to_euler(); sc.camera = ko
    r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = proben; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.film_transparent_glass = True
    r.film_transparent = True; r.resolution_x = r.resolution_y = kante; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; sc.view_settings.view_transform = "Standard"; r.filepath = f"{ordner}/{name}.png"
    bpy.ops.render.render(write_still=True)

for n in nur or ALLE: bild(n)
