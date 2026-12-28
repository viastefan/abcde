# Das 3D-Viertel vom Marktplatz (Stefan, 27.12.2026): Haus öffnet sich, Raum richtet sich ein, Uhr und Morgenlicht laufen,
# Haus schließt sich, das Viertel wächst. Bildfolge für MarktReise.tsx, gerechnet mit Blender (pip install bpy, Python 3.13).
#   python scripts/viertel.py 800 16 '/tmp/viertel/%.png' c0 … c33  o0 … o7  a0 … a25  b0 … b14
#   c = vom Raum hinauf übers Viertel (rückwärts: Tauchflug), o = letztes Stück des Tauchflugs in den leeren Raum,
#   k0 = Karte von oben (MarktBuehne.tsx),
#   a = der Raum richtet sich ein, b = Uhr von 06:00 bis 08:00. Danach als WebP (Qualität 80) nach public/media/viertel.
# 28.12.2026: ruhige, gemalte Fassung. pinsel.jpg und pinsel-weich.jpg kommen aus malen.c (graue Pinselstriche) und liegen auf Dächern, Wänden und Boden.
# Die Kurve „breite" muss zu breite() in MarktReise.tsx passen. c33 druckt die Orte der Dächer für die Köpfe und Preisschilder.
import bpy, sys, math, random, os
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
G, S, AUS = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
random.seed(4)

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (1,)
M = {}
PINSEL = bpy.data.images.load(os.path.abspath(os.environ.get('PINSEL', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pinsel.jpg')))); PINSEL.colorspace_settings.name = 'Non-Color'
SANFT = bpy.data.images.load(os.path.abspath(os.environ.get('SANFT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pinsel-weich.jpg')))); SANFT.colorspace_settings.name = 'Non-Color'
WELT = bpy.data.objects.new('welt', None); sc.collection.objects.link(WELT)
def mat(n, farbe, licht=None, gross=9, rau=.8, metall=0, leucht=0, spec=.15, welt=False, sanft=False, stufen=None, ruhig=False):
    """Gemalt (Stefan, 28.12.2026): jede Fläche läuft in Pinselstrichen von farbe nach licht, dieselbe Malerei wie in den Hintergründen (malen.c). gross = Meter je Bild."""
    m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; N = nt.nodes.new; L = nt.links.new
    b.inputs['Base Color'].default_value = lin(farbe); b.inputs['Roughness'].default_value = rau; b.inputs['Metallic'].default_value = metall; b.inputs['Specular IOR Level'].default_value = spec
    if licht:
        tc, mp, bild, ma, mi = N('ShaderNodeTexCoord'), N('ShaderNodeMapping'), N('ShaderNodeTexImage'), N('ShaderNodeMapRange'), N('ShaderNodeMix')
        if welt: tc.object = WELT
        bild.image = SANFT if sanft else PINSEL; bild.projection = 'BOX'; bild.projection_blend = .25; bild.extension = 'MIRROR'; mp.inputs['Scale'].default_value = (1 / gross,) * 3
        L(tc.outputs['Object'], mp.inputs['Vector']); L(mp.outputs['Vector'], bild.inputs['Vector'])
        if welt: mp.inputs['Location'].default_value = (.5, .5, .5)
        else:
            oi, vm = N('ShaderNodeObjectInfo'), N('ShaderNodeCombineXYZ'); mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 7.3
            if ruhig: mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = .36; mu.inputs[2].default_value = .32   # bleibt im Bild, keine gespiegelte Naht
            L(oi.outputs['Random'], mu.inputs[0]); [L((oi.outputs['Random'] if k % 2 and not ruhig else mu.outputs[0]), vm.inputs[k]) for k in range(3)]; L(vm.outputs[0], mp.inputs['Location'])
        ma.inputs['From Min'].default_value = .28; ma.inputs['From Max'].default_value = .82; L(bild.outputs['Color'], ma.inputs['Value'])
        mi.data_type = 'RGBA'; L(ma.outputs[0], mi.inputs['Factor']); mi.inputs[6].default_value = lin(farbe); mi.inputs[7].default_value = lin(licht); L(mi.outputs[2], b.inputs['Base Color'])
        if stufen:
            cr = N('ShaderNodeValToRGB'); e = cr.color_ramp.elements; L(ma.outputs[0], cr.inputs['Fac']); L(cr.outputs[0], b.inputs['Base Color'])
            while len(e) < len(stufen): e.new(.5)
            for q, (p, f) in zip(e, stufen): q.position = p; q.color = lin(f)
    if leucht: b.inputs['Emission Color'].default_value = lin(farbe); b.inputs['Emission Strength'].default_value = leucht
    M[n] = m
mat('weiss', '#f0f5fc', '#ffffff', 16); mat('wand', '#eaf1fb', '#ffffff', 13); mat('blau', '#4b95ec', '#a4d0fc', 7); mat('tief', '#4189e0', '#86bbf7', 7); mat('hell', '#a3ccf8', '#dcecfe', 8)
mat('zart', '#d8e8fb', '#f6faff', 12); mat('sand', '#f6e9cd', '#fffaf0', 12); mat('holz', '#f0e0c0', '#fdf6e6', 7); mat('dunkel', '#456791'); mat('metall', '#d5e0ec', rau=.35, metall=.4)
mat('grund', '#a8cffa', '#f4f9ff', 58, welt=True, sanft=True, stufen=[(0, '#84bcf7'), (.45, '#afd5fc'), (.8, '#dcecfe'), (1, '#f8f3e6')]); mat('weg', '#f6faff', '#ffffff', 30, welt=True, sanft=True); mat('glas', '#8dbef6', '#b0d3fa', 9, rau=.6)
mat('dach', '#4b95ec', '#a9d3fd', 13, ruhig=True); mat('schirm', '#7dbbf8', leucht=.35)

ALLE = []
class Teil:
    """Ein Bauteil mit Fußpunkt. an = wann es erscheint, art = wie."""
    def __init__(s, fuss, an=0, art='pop', dauer=.07, dreh=0):
        s.e = bpy.data.objects.new('t', None); sc.collection.objects.link(s.e); s.fuss = Vector(fuss); s.an, s.art, s.dauer, s.dreh = an, art, dauer, dreh; s.kinder = []; s.e.rotation_euler[2] = dreh; ALLE.append(s)
    def _fertig(s, o, m, fase, seg=3):
        o.parent = s.e; o.data.materials.append(M[m])
        if fase:
            b = o.modifiers.new('b', 'BEVEL'); b.width = fase; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .6
            for p in o.data.polygons: p.use_smooth = True
            w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False
        s.kinder.append(o); return o
    def box(s, g, p, m, fase=.03, r=(0, 0, 0)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=r); o = bpy.context.object; o.scale = g; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        return s._fertig(o, m, min(fase, min(g) * .45))
    def zyl(s, r, h, p, m, fase=.02, rot=(0, 0, 0), r2=None, n=48):
        bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=p, rotation=rot); return s._fertig(bpy.context.object, m, fase)
    def kug(s, r, p, m, st=(1, 1, 1)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=32, ring_count=18, location=p); o = bpy.context.object; o.scale = st
        for q in o.data.polygons: q.use_smooth = True
        return s._fertig(o, m, 0)
    def ring(s, R, r, p, m, rot=(0, 0, 0)):
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=64, minor_segments=14, location=p, rotation=rot); o = bpy.context.object
        for q in o.data.polygons: q.use_smooth = True
        return s._fertig(o, m, 0)

klemm = lambda x: max(0., min(1., x))
weich = lambda t: t * t * (3 - 2 * t)
def feder(t):  # schießt leicht über und setzt sich
    t = klemm(t); c = 1.5; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2

# ── Raum ──────────────────────────────────────────────
W = 2.35
b = Teil((0, 0, 0), -.2, 'da'); b.box((5.1, 5.1, .3), (0, 0, -.17), 'weiss', .1)
for i in range(11):
    p = Teil((-2 + i * .4, 0, 0), .0 + i * .008, 'fall', .07); p.box((.388, 4.4, .05), (0, 0, .02), 'holz' if i % 3 else 'sand', .012)
wl = Teil((-W, 0, 0), -.2, 'da')   # linke Rückwand mit Fenster
FY, FB, FU, FO = .1, 2.1, .95, 2.35
H = 2.75
wl.box((.16, 2.268 + FY - FB / 2, H), (0, (-2.268 + FY - FB / 2) / 2, H / 2), 'wand', .02)
wl.box((.16, 2.268 - FY - FB / 2, H), (0, (2.268 + FY + FB / 2) / 2, H / 2), 'wand', .02)
wl.box((.16, FB, FU), (0, FY, FU / 2), 'wand', .01); wl.box((.16, FB, H - FO), (0, FY, (H + FO) / 2), 'wand', .01)
fr = Teil((-W, FY, 0), .16, 'pop', .07)
for y in (-FB / 2, 0, FB / 2): fr.box((.1, .07, FO - FU), (0, y, (FO + FU) / 2), 'weiss', .015)
for z in (FU, FO): fr.box((.1, FB + .07, .07), (0, 0, z), 'weiss', .015)
fr.box((.34, FB + .26, .06), (.12, 0, FU - .02), 'weiss', .02)
wb = Teil((0, W, 0), -.2, 'da'); wb.box((4.86, .16, H), (0, 0, H / 2), 'wand', .02)
fl = Teil((0, W - .09, 0), .17, 'wachs', .07)
for i in range(16):
    for j in range(4): fl.box((.272, .03, .272), (-2.1 + i * .28, 0, .2 + j * .28), 'zart' if (i * 7 + j * 5) % 4 else 'hell', .012)
# Uhr
UX, UZ = .95, 2.02
uhr = Teil((UX, W - .1, UZ), .23, 'pop', .07)
uhr.zyl(.42, .07, (0, -.03, 0), 'weiss', .02, (math.pi / 2, 0, 0), n=64); uhr.ring(.42, .038, (0, -.05, 0), 'blau', (math.pi / 2, 0, 0))
for i in range(12):
    w = i * math.pi / 6; uhr.box((.022 if i % 3 else .034, .02, .05 if i % 3 else .085), (math.sin(w) * .33, -.075, math.cos(w) * .33), 'dunkel', .004, (0, w, 0))
def zeiger(l, d, y, m):
    e = bpy.data.objects.new('z', None); sc.collection.objects.link(e); e.parent = uhr.e; e.location = (0, y, 0)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, l / 2 - .03)); o = bpy.context.object; o.scale = (d, .018, l); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.parent = e; o.data.materials.append(M[m]); return e
zs, zm = zeiger(.21, .036, -.092, 'dunkel'), zeiger(.31, .024, -.108, 'blau'); uhr.zyl(.032, .05, (0, -.1, 0), 'dunkel', .006, (math.pi / 2, 0, 0))
# Liege an der Rückwand
li = Teil((-1.15, 1.45, .05), .2, 'pop', .08)
li.box((1.5, .46, .1), (0, 0, .07), 'metall', .03); li.box((.34, .34, .34), (0, 0, .28), 'weiss', .05); li.box((1.42, .78, .09), (.2, 0, .49), 'weiss', .03); li.box((1.4, .76, .15), (.2, 0, .61), 'blau', .07)
li.box((.62, .74, .14), (-.72, 0, .74), 'blau', .06, (0, .5, 0)); li.box((.34, .5, .1), (-.82, 0, .88), 'weiss', .05, (0, .5, 0))
# Teppich, Tisch, Stuhl
te = Teil((.95, -.55, .05), .235, 'pop', .07); te.zyl(1.12, .03, (0, 0, .012), 'zart', .012, n=80); te.zyl(.94, .034, (0, 0, .014), 'hell', .01, n=80)
ti = Teil((1.2, -.2, .06), .255, 'pop', .08)
ti.box((1.7, .78, .07), (0, 0, .76), 'weiss', .03); ti.box((.42, .68, .7), (.58, 0, .37), 'hell', .03); [ti.box((.3, .02, .16), (.58, -.345, .16 + k * .22), 'weiss', .01) for k in range(3)]
[ti.zyl(.032, .74, (-.76, y, .37), 'metall', .006) for y in (-.3, .3)]
mo = Teil((1.1, -.06, .855), .285, 'pop', .06, -.0); mo.zyl(.15, .02, (0, .06, .01), 'metall', .006); mo.box((.05, .03, .2), (0, .08, .12), 'metall', .01); mo.box((.74, .045, .46), (0, .05, .42), 'dunkel', .02); mo.box((.69, .01, .41), (0, .026, .42), 'schirm', .008)
mo.box((.5, .16, .02), (0, -.24, .012), 'weiss', .008); mo.kug(.045, (.36, -.24, .015), 'weiss', (1, 1.4, .5))
ta = Teil((1.82, -.36, .855), .3, 'pop', .05); ta.zyl(.06, .12, (0, 0, .06), 'blau', .01)
st = Teil((.85, -1.08, .06), .29, 'pop', .07, .5)
[st.box((.34, .05, .035), (math.cos(k * 1.2566) * .16, math.sin(k * 1.2566) * .16, .07), 'metall', .012, (0, 0, k * 1.2566)) for k in range(5)]; st.zyl(.03, .34, (0, 0, .25), 'metall', .005); st.box((.52, .52, .1), (0, 0, .47), 'blau', .05); st.box((.48, .08, .5), (0, -.25, .84), 'blau', .04, (.12, 0, 0))
# Regal
re_ = Teil((-.55, W - .2, 1.72), .27, 'pop', .06); re_.box((1.05, .26, .05), (0, 0, 0), 'weiss', .015)
for k, (x, m, h, r) in enumerate([(-.38, 'blau', .2, .055), (-.24, 'zart', .26, .05), (-.1, 'hell', .16, .06), (.1, 'sand', .22, .05)]): re_.zyl(r, h, (x, 0, h / 2 + .025), m, .012)
re_.box((.2, .16, .24), (.34, 0, .145), 'blau', .015)
# Pflanze
pf = Teil((-1.85, -1.85, .05), .3, 'pop', .08); pf.zyl(.2, .4, (0, 0, .2), 'weiss', .03, r2=.25)
for k in range(13):
    w, nei = k * 2.4, .16 + .062 * k; l = .5 - .012 * k; o = pf.kug(1, (math.cos(w) * math.sin(nei) * l, math.sin(w) * math.sin(nei) * l, .4 + math.cos(nei) * l), 'blau' if k % 3 == 0 else 'hell', (.045, .13, l * .8)); o.rotation_euler = (0, nei, w)
# Eimer, Wischer, Schild
ei = Teil((-.35, -1.35, .05), .32, 'pop', .07); ei.zyl(.21, .4, (0, 0, .2), 'blau', .02, r2=.27); ei.zyl(.245, .02, (0, 0, .37), 'zart', .004); ei.ring(.265, .018, (0, 0, .4), 'tief')
wi = Teil((-1.0, -.75, .05), .33, 'pop', .07); wi.box((.62, .17, .06), (0, 0, .035), 'zart', .025); wi.box((.44, .1, .05), (0, 0, .085), 'blau', .02)
wi.zyl(.019, 1.6, (0, -.29, .83), 'metall', .003, (.36, 0, 0)); wi.zyl(.026, .3, (0, -.53, 1.47), 'blau', .006, (.36, 0, 0))
# ── Haus schließt sich ────────────────────────────────
HA = .60
va = Teil((W, 0, 0), HA, 'wachs', .035); va.box((.16, 4.53, H), (0, 0, H / 2), 'weiss', .005)
vb = Teil((0, -W, 0), HA + .004, 'wachs', .035); vb.box((4.86, .16, H), (0, 0, H / 2), 'weiss', .005)
vf = Teil((0, 0, 0), HA + .034, 'wachs', .02)
for y in (-1.5, 1.5): vf.box((.06, 1.1, 1.3), (W + .08, y, 1.55), 'glas', .02)
vf.box((.06, .95, 2.05), (W + .08, 0, 1.08), 'blau', .02); vf.box((.9, 1.5, .09), (W + .42, 0, 2.35), 'blau', .03)
for x in (-1.5, 0, 1.5): vf.box((1.05, .06, 1.3), (x, -W - .08, 1.55), 'glas', .02)
for s in range(1):
    og = Teil((0, 0, H + s * 2.7), .705, 'wachs', .055); og.box((4.9, 4.9, 2.68), (0, 0, 1.35), 'weiss', .05); og.box((4.98, 4.98, .1), (0, 0, .03), 'zart', .02)
    for q in (-1.5, 0, 1.5):
        og.box((.06, 1.05, 1.35), (2.46, q, 1.45), 'glas', .02); og.box((1.05, .06, 1.35), (q, -2.46, 1.45), 'glas', .02)
da = Teil((0, 0, H), HA + .046, 'dach', .02); da.box((5.2, 5.2, .28), (0, 0, .14), 'weiss', .05); da.box((4.6, 4.6, .06), (0, 0, .3), 'zart', .02); da.box((1.2, 1.2, .6), (-.9, .9, .6), 'hell', .05); da.box((1.0, .7, .35), (1.2, -.9, .47), 'weiss', .04)
# ── Viertel ───────────────────────────────────────────
boden = Teil((0, 0, -.33), -1, 'scheibe'); boden.zyl(1, .5, (0, 0, -.27), 'grund', .0, n=160)
R = 27.5
wege = Teil((0, 0, -.33), -1, 'wege')
for v in (-5.6, 5.6):
    for a in (0, 1):
        l = 2 * math.sqrt(R * R - 5.6 * 5.6) - 1.2; w1 = wege.box((l, 2.7, .05) if a == 0 else (2.7, l, .05), (0, v, .005) if a == 0 else (v, 0, .008), 'weg', .0)
def fenster(t, b, d, h):
    et = max(1, int(h // 2.5))
    for s in range(et):
        z = 1.55 + s * 2.5
        if z + .7 > h: continue
        n = max(1, int(b // 1.7))
        for i in range(n): t.box((.85, .07, 1.2), ((i - (n - 1) / 2) * b / n, -d / 2, z), 'glas', .0)
        n = max(1, int(d // 1.7))
        for i in range(n): t.box((.07, .85, 1.2), (b / 2, (i - (n - 1) / 2) * d / n, z), 'glas', .0)
HAEUSER = [(-11.8, 1.2, 6.2, 6.4, 8.2, 'f', 'weiss'), (11.6, -.6, 5.6, 6.8, 5.6, 'g', 'weiss'), (1.2, -11.6, 6.6, 5.4, 5.4, 'g', 'zart'), (-.8, 11.8, 7, 5.6, 10.6, 'f', 'weiss'),
           (-12.2, -11.4, 6.4, 6.0, 5.2, 'g', 'sand'), (11.8, 11.6, 6.6, 6.6, 8.0, 'f', 'zart'), (-12, 12.2, 6.4, 6.6, 12.8, 'f', 'zart'), (12, -11.8, 5.8, 5.8, 4.6, 'g', 'weiss'),
           (-20.4, 1.4, 4.8, 6, 5.0, 'g', 'weiss'), (20.6, 1.0, 5.0, 6.4, 7.8, 'f', 'weiss'), (1.4, 20.6, 6.2, 4.8, 7.8, 'f', 'sand'), (-1.2, -20.4, 6.0, 4.6, 4.8, 'g', 'weiss'),
           (-19.4, -11.0, 4.2, 5, 4.4, 'g', 'zart'), (19.4, 10.8, 4.2, 5, 5, 'g', 'weiss'), (10.8, -19.4, 5, 4.2, 4.6, 'g', 'sand'), (-10.8, 19.6, 5, 4.2, 7.6, 'f', 'weiss')]
for x, y, b_, d_, h_, art, m in HAEUSER:
    r = math.hypot(x, y); t = Teil((x, y, -.3), .66, 'rand', math.hypot(x, y) + 1.8); t.box((b_, d_, h_), (0, 0, h_ / 2), m, .06); fenster(t, b_, d_, h_)
    if art == 'f': t.box((b_ + .3, d_ + .3, .26), (0, 0, h_ + .1), 'weiss' if m != 'weiss' else 'zart', .04); t.box((b_ * .3, d_ * .28, .7), (-b_ * .15, d_ * .14, h_ + .5), 'hell' if m != 'hell' else 'weiss', .05)
    else:
        me = bpy.data.meshes.new('dach'); bb, dd, hh = b_ / 2 + .32, d_ / 2 + .32, 1.9
        me.from_pydata([(-bb, -dd, 0), (bb, -dd, 0), (bb, dd, 0), (-bb, dd, 0), (-bb, 0, hh), (bb, 0, hh)], [], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)]); o = bpy.data.objects.new('dach', me); sc.collection.objects.link(o); o.location = (0, 0, h_ - .02); t._fertig(o, 'dach', .05, 2)
        t.box((.6, .6, 1.3), (-b_ * .24, d_ * .16, h_ + 1.2), 'weiss', .04)
n = 0
while n < 20:
    w, r = random.uniform(0, 6.283), random.uniform(6.8, 19.5); x, y = r * math.cos(w), r * math.sin(w)
    if min(abs(abs(x) - 5.6), abs(abs(y) - 5.6)) < 1.95 or any(abs(x - q[0]) < q[2] / 2 + 1.2 and abs(y - q[1]) < q[3] / 2 + 1.2 for q in HAEUSER): continue
    n += 1; t = Teil((x, y, -.3), .66, 'rand', r + 1.1); g = random.uniform(.85, 1.25); t.zyl(.86 * g, 3.0 * g, (0, 0, 1.5 * g), 'blau' if n % 3 == 0 else 'hell', .0, r2=.1 * g, n=40)
for x, y, d, m, an in [(5.0, -2.6, 0, 'blau', .8), (-5.0, 8.6, 0, 'weiss', .84), (-9.4, -5.0, 1.5708, 'hell', .86), (9.4, 6.2, 1.5708, 'blau', .88), (6.2, 15.4, 0, 'weiss', .9), (-16, 5.1, 1.5708, 'blau', .91)]:
    t = Teil((x, y, -.28), .66, 'rand', math.hypot(x, y) + 1.2, d); t.box((.95, 2.0, .5), (0, 0, .45), m, .12); t.box((.82, 1.1, .42), (0, -.1, .86), 'glas', .12)
    [t.zyl(.2, .14, (sx * .46, sy * .62, .22), 'dunkel', .03, (0, 1.5708, 0), n=20) for sx in (-1, 1) for sy in (-1, 1)]
# ── Licht und Kamera ──────────────────────────────────
so = bpy.data.lights.new('s', 'SUN'); so.angle = math.radians(2.4); sonne = bpy.data.objects.new('s', so); sc.collection.objects.link(sonne)
wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; bg = wo.node_tree.nodes['Background']; bg.inputs[0].default_value = lin('#d3e5ff')
ka = bpy.data.cameras.new('k'); ka.lens = 85; ka.clip_end = 900; kam = bpy.data.objects.new('k', ka); sc.collection.objects.link(kam); sc.camera = kam
sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = S; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 4; c.diffuse_bounces = 2; c.glossy_bounces = 2; c.use_adaptive_sampling = True; c.adaptive_threshold = .04; c.caustics_reflective = c.caustics_refractive = False
sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = G; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'; sc.render.use_persistent_data = True
sc.render.threads_mode = 'AUTO'

def stelle(t, leer=False):
    zu = weich(klemm((t - .6) / .4))            # 0 im Raum, 1 über dem Viertel
    breite = 7.3 * (62 / 7.3) ** zu
    for q in ALLE:
        k = klemm(((min(R, breite * .43) - q.dauer) / (.16 * breite)) if q.art == 'rand' else (t - q.an) / q.dauer); e = q.e; z = 0; s = (1, 1, 1)
        if q.art == 'dach': f = max(.001, weich(k)); s = (f, f, 1); z = 2.7 * max(0, feder((t - .705) / .055) if t > .705 else 0)
        if q.art == 'rand' and breite * .43 >= R: k = 1
        if q.art in ('pop', 'rand'): f = feder(k); s = (f, f, f); z = (1 - weich(k)) * (.35 if q.art == 'pop' else 1.2)
        elif q.art == 'wachs': f = max(.001, feder(k) if k < 1 else 1); s = (1, 1, f)
        elif q.art == 'fall': f = 1 - weich(k); z = f * 1.3; s = (1, 1, 1)
        elif q.art == 'scheibe': r = min(R, breite * .43) ; s = (r, r, 1)
        elif q.art == 'wege': f = min(1, breite * .43 / R); s = (f, f, 1)
        weg = (k <= 0 and q.art != 'da') or (leer and q.art != 'da' and -.1 < q.an < HA - .01)
        if q.art in ('scheibe', 'wege'): weg = t < .6 or breite * .43 < 3.7
        e.location = q.fuss + Vector((0, 0, z)); e.scale = s
        for o in q.kinder: o.hide_render = weg
    v = klemm((t - .6) / .1) if leer else 0; uh = v if leer else weich(klemm((t - .37) / .21)); std = 6 + 2 * uh           # 06:00 bis 08:00
    for e, w in ((zs, std / 12 * 2 * math.pi), (zm, (std % 1) * 2 * math.pi if uh < 1 else 0)):
        e.rotation_euler = (0, w, 0)
        for o in e.children: o.hide_render = leer or t < uhr.an + .01
    zz = weich(klemm((t - .37) / .22)); wi.e.location = Vector((-1.0 + math.sin(zz * 9.4) * .42, -.75 - zz * .55, wi.e.location[2])); wi.e.rotation_euler[2] = math.sin(zz * 9.4 + 1.2) * .35
    hoch = math.radians(24 + 13 * uh + 10 * zu); az = math.radians(172 - 24 * uh - 18 * zu)   # Sonne kommt durchs Fenster
    d = Vector((math.cos(az) * math.cos(hoch), math.sin(az) * math.cos(hoch), math.sin(hoch))); sonne.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    a, bfarb = lin('#ffdca6'), lin('#fff3df'); so.color = [a[i] + (bfarb[i] - a[i]) * uh for i in range(3)]; so.angle = math.radians(2.4 + 5 * zu); so.energy = 4.0 - 1.5 * weich(klemm(zu * 2.2)); bg.inputs[1].default_value = .88 + .08 * uh + .04 * zu
    aw = math.radians(-58 + 20 * (v if leer else weich(klemm(t / .6))) + 16 * zu); el = math.radians(31 + 6 * zu); ziel = Vector((0, 0, .95 - .25 * zu))
    ab = breite / 2 / math.tan(ka.angle / 2); kam.location = ziel + Vector((math.cos(aw) * math.cos(el), math.sin(aw) * math.cos(el), math.sin(el))) * ab; kam.rotation_euler = (kam.location - ziel).to_track_quat('Z', 'Y').to_euler()

def karte():
    """Das Viertel von oben als Karte für die Bühne (k0, zuletzt rechnen: stellt die Kamera um)."""
    stelle(1)
    for q in ALLE:
        if q.art == 'rand': q.e.location, q.e.scale = q.fuss, (1, 1, 1)
        if q.art == 'scheibe': q.e.scale = (90, 90, 1)
    ka.type = 'ORTHO'; ka.ortho_scale = 33; el, aw = math.radians(64), math.radians(-28)
    kam.location = Vector((math.cos(aw) * math.cos(el), math.sin(aw) * math.cos(el), math.sin(el))) * 200; kam.rotation_euler = kam.location.to_track_quat('Z', 'Y').to_euler(); bpy.context.view_layer.update()
    print('KARTE', [[round(v[0] * 100), round(100 - v[1] * 100)] for v in (world_to_camera_view(sc, kam, Vector((x, y, h))) for x, y, h in [(0, 0, 5.8)] + [(q[0], q[1], q[4] + 1.2) for q in HAEUSER])], flush=True)

if __name__ == '__main__':
    import time, json, os
    for n in sys.argv[4:]:                       # Namen wie c33, o4, a12, b7
        ziel = AUS.replace('%', n)
        if os.path.exists(ziel): continue
        a, i = time.time(), int(n[1:])
        {'c': lambda: stelle(.6 + .4 * i / 33), 'o': lambda: stelle(.6 + .4 * (8 - i) / 33 * 1.0, True), 'a': lambda: stelle(.012 + .358 * i / 25), 'b': lambda: stelle(.37 + .23 * (i + 1) / 15), 'k': karte}[n[0]]()
        sc.render.filepath = ziel[:-4] + '.tmp.png'; bpy.ops.render.render(write_still=True); os.rename(ziel[:-4] + '.tmp.png', ziel); print('BILD', n, round(time.time() - a, 1), flush=True)
        if n == 'c33':
            bpy.context.view_layer.update(); print('ORTE', json.dumps([[round(v[0], 3), round(1 - v[1], 3)] for v in (world_to_camera_view(sc, kam, Vector((q[0], q[1], q[4] + 1.7))) for q in HAEUSER)]), flush=True)
