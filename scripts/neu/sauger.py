"""Akku-Stielsauger für /funktionen (Stefan, 31.12.2026: „statt gelbem Sauger und Leiter ein geiler Akku-Sauger"). Eigener Entwurf in Weiß und Stundello-Blau, ohne Marke.
Aufruf: python scripts/neu/sauger.py <ziel.png> [proben] [breite]   (Python mit dem Modul bpy, Cycles auf der CPU, durchsichtiger Grund)"""
import math, sys
import bpy
from mathutils import Matrix, Vector

ziel = sys.argv[1]; proben = int(sys.argv[2]) if len(sys.argv) > 2 else 48; breite = int(sys.argv[3]) if len(sys.argv) > 3 else 700
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def stoff(name, farbe, metall=0.0, rau=0.35, glas=0.0, lack=0.0, leuchtet=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*farbe, 1); b.inputs["Metallic"].default_value = metall; b.inputs["Roughness"].default_value = rau
    b.inputs["Transmission Weight"].default_value = glas; b.inputs["Coat Weight"].default_value = lack; b.inputs["Coat Roughness"].default_value = 0.05
    if leuchtet: b.inputs["Emission Color"].default_value = (*farbe, 1); b.inputs["Emission Strength"].default_value = leuchtet
    if glas: b.inputs["IOR"].default_value = 1.08
    return m
WEISS = stoff("weiss", (.74, .77, .82), rau=.3, lack=.6); GRAU = stoff("grau", (.30, .33, .38), metall=.55, rau=.3); DUNKEL = stoff("dunkel", (.035, .045, .07), rau=.42, lack=.3)
BLAU = stoff("blau", (.02, .20, .86), metall=.75, rau=.2, lack=.8); HELL = stoff("hell", (.16, .50, 1.0), metall=.35, rau=.25, lack=.7); GLAS = stoff("glas", (.86, .95, 1.0), rau=.0, glas=1.0, lack=1.0); SIEB = stoff("sieb", (.62, .67, .74), metall=1.0, rau=.28)
BORSTE = stoff("borste", (.06, .32, .95), rau=.85); LICHT = stoff("licht", (.35, .75, 1.0), leuchtet=5.0); SCHIRM = stoff("schirm", (.02, .03, .06), rau=.08, lack=1.0)

oben = bpy.data.objects.new("oben", None); sc.collection.objects.link(oben)  # alles am Rohr kippt gemeinsam
teil = bpy.data.objects.new("teil", None); sc.collection.objects.link(teil); teil.parent = oben; teil.location = (0, 0, -.15)  # Rohr kürzer: das Oberteil rutscht herunter
fuss = bpy.data.objects.new("fuss", None); sc.collection.objects.link(fuss)

def fertig(o, m, eltern, fase=0.0, glatt=True):
    o.data.materials.append(m); o.parent = eltern
    if fase:
        b = o.modifiers.new("f", "BEVEL"); b.width = fase; b.segments = 6; b.limit_method = "ANGLE"; b.angle_limit = math.radians(40)
    if glatt and o.type == "MESH":
        for p in o.data.polygons: p.use_smooth = True
        n = o.modifiers.new("n", "WEIGHTED_NORMAL"); n.keep_sharp = True
    return o
def rund(r, z0, z1, m, eltern=oben, x=0.0, y=0.0, r2=None, fase=0.003, ecken=96):
    bpy.ops.mesh.primitive_cone_add(vertices=ecken, radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0, location=(x, y, (z0 + z1) / 2)); return fertig(bpy.context.object, m, eltern, fase)
def kasten(gx, gy, gz, ort, m, eltern=oben, fase=0.01, dreh=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=ort, rotation=dreh); o = bpy.context.object; o.scale = (gx, gy, gz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return fertig(o, m, eltern, fase)
def schlauch(punkte, dicke, m, eltern=oben, platt=1.0):
    k = bpy.data.curves.new("k", "CURVE"); k.dimensions = "3D"; k.bevel_depth = dicke; k.bevel_resolution = 12; k.resolution_u = 32; k.use_fill_caps = True
    sp = k.splines.new("NURBS"); sp.points.add(len(punkte) - 1); sp.use_endpoint_u = True; sp.order_u = 4
    for p, w in zip(sp.points, punkte): p.co = (*w[:3], 1); p.radius = w[3] if len(w) > 3 else 1
    o = bpy.data.objects.new("schlauch", k); sc.collection.objects.link(o); o.scale = (platt, 1, 1); k.materials.append(m); o.parent = eltern; return o

# Bodendüse: flache Haube, vorn die Walze hinter Glas, ein Lichtstreif auf dem Boden
kasten(.262, .085, .040, (0, .012, .036), WEISS, fuss, .018)
def quer(r, l, ort, m, fase=.004):
    bpy.ops.mesh.primitive_cylinder_add(vertices=80, radius=r, depth=l, location=ort, rotation=(0, math.pi / 2, 0)); return fertig(bpy.context.object, m, fuss, fase)
quer(.0285, .224, (0, -.044, .031), BORSTE)
for i in range(9): quer(.0292, .006, (-.1 + i * .025, -.044, .031), HELL, .001)
h = quer(.0345, .250, (0, -.044, .0355), GLAS)
for s in (-1, 1): quer(.0365, .014, (s * .128, -.044, .036), BLAU, .005)
kasten(.17, .012, .008, (0, -.004, .058), LICHT, fuss, .003)
kasten(.060, .060, .030, (0, .036, .058), GRAU, fuss, .012)
quer(.019, .064, (0, .046, .072), DUNKEL)

# Rohr
rund(.0150, .02, .54, BLAU, fase=.001); rund(.0205, .02, .075, WEISS); rund(.0185, .075, .083, DUNKEL, fase=.001); rund(.0205, .465, .52, WEISS); rund(.0170, .458, .465, HELL, fase=.001)
# Behälter in Reihe mit dem Rohr: Glas, darin das Metallsieb
rund(.0240, .665, .700, WEISS, r2=.050, fase=.004, eltern=teil); rund(.0560, .698, .712, BLAU, eltern=teil); rund(.0535, .710, .848, GLAS, fase=.004, eltern=teil); rund(.0300, .714, .846, SIEB, fase=.002, eltern=teil)
for i in range(7): rund(.0306, .728 + i * .017, .7295 + i * .017, DUNKEL, fase=0, eltern=teil)
rund(.0575, .846, .858, WEISS, eltern=teil)
# Kranz aus Zyklonen
for i in range(14):
    w = i / 14 * 2 * math.pi; rund(.0118, .856, .905, HELL if i % 2 else BLAU, x=.0410 * math.cos(w), y=.0410 * math.sin(w), r2=.0080, fase=.002, ecken=40, eltern=teil)
rund(.0290, .856, .912, DUNKEL, eltern=teil); rund(.0545, .900, .912, WEISS, eltern=teil)
# Motor mit Luftschlitzen, oben der runde Schirm
rund(.0530, .912, .985, WEISS, fase=.010, eltern=teil)
for i in range(30):
    w = i / 30 * 2 * math.pi; kasten(.0022, .0045, .034, (.0525 * math.cos(w), .0525 * math.sin(w), .947), DUNKEL, fase=.001, dreh=(0, 0, w + math.pi / 2), eltern=teil)
rund(.0420, .984, .990, GRAU, fase=.002, eltern=teil); rund(.0370, .988, .992, SCHIRM, fase=.001, eltern=teil)
bpy.ops.mesh.primitive_torus_add(major_radius=.0285, minor_radius=.0014, major_segments=96, location=(0, 0, .9925)); fertig(bpy.context.object, LICHT, teil)
# Griff als offener Bogen, Abzug, Akku
schlauch([(0, .040, .955, 1.0), (0, .078, .985, 1.05), (0, .128, .985, 1.1), (0, .158, .940, 1.15), (0, .150, .880, 1.2), (0, .132, .820, 1.15), (0, .118, .775, 1.1), (0, .112, .750, 1.1)], .0148, WEISS, teil)
schlauch([(0, .139, .930, 1.0), (0, .134, .885, 1.0), (0, .118, .830, 1.0)], .0118, DUNKEL, teil)
kasten(.014, .016, .030, (0, .112, .892), HELL, fase=.005, dreh=(.25, 0, 0), eltern=teil)
kasten(.050, .082, .046, (0, .098, .735), WEISS, fase=.013, eltern=teil); kasten(.0515, .070, .010, (0, .098, .7145), BLAU, fase=.004, eltern=teil)
for i in range(3): kasten(.0515, .009, .004, (0, .082 + i * .016, .744), LICHT, fase=.0015, eltern=teil)

oben.location = (0, .046, .072); oben.rotation_euler = (math.radians(-17), 0, 0)

# Licht: großes weiches Fenster links, blauer Streifen rechts, Aufheller vorn
def flaeche(ort, zu, gr, staerke, farbe):
    l = bpy.data.lights.new("l", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = gr; l.energy = staerke; l.color = farbe
    o = bpy.data.objects.new("l", l); o.location = ort; o.rotation_euler = (Vector(zu) - Vector(ort)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(o)
M = (0, .15, .55)
flaeche((-1.6, -1.2, 1.7), M, (1.1, 1.9), 27, (1, .98, .96)); flaeche((1.7, .3, 1.0), M, (.35, 1.9), 24, (.62, .80, 1)); flaeche((.4, -2.2, .5), M, (1.6, 1.0), 8, (.92, .96, 1)); flaeche((0, .6, 2.3), M, (1.2, .8), 11, (1, 1, 1))
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.80, .88, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .42

kam = bpy.data.cameras.new("k"); kam.type = "ORTHO"; kam.ortho_scale = 1.10; ko = bpy.data.objects.new("k", kam); sc.collection.objects.link(ko)
ko.location = (2.5, -1.95, 1.15); ko.rotation_euler = (Vector((0, .125, .465)) - ko.location).to_track_quat("-Z", "Y").to_euler(); sc.camera = ko
r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = proben; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 10; sc.cycles.transmission_bounces = 8; sc.cycles.film_transparent_glass = True
r.film_transparent = True; r.resolution_x = breite; r.resolution_y = round(breite * 1.75); r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; sc.view_settings.view_transform = "Standard"; r.filepath = ziel
bpy.ops.render.render(write_still=True)
