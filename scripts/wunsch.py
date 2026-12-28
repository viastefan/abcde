# „Dir fehlt etwas? Wir bauen es ein.": ein Handy als Baustelle, ein Kran setzt die neue Kachel ein (Stefan, 27.12.2026).
# Bildfolge für WunschGarantie.tsx:  python scripts/wunsch.py 800 16 '/tmp/wunsch/%.png' w0 … w35   Werkzeug und Farben aus viertel.py
import os
_v = [p for p in (os.path.join(os.path.dirname(os.path.abspath(__file__)), n) for n in ('viertel.py', 'dio.py')) if os.path.exists(p)][0]
exec(open(_v).read().split('# ── Raum')[0])
mat('gehaeuse', '#dfe9f6', '#f4f8fd', 16, rau=.5); mat('display', '#d9e8fb', '#eff6fe', 12); mat('sockel', '#a4cdf9', '#dbeafd', 18, sanft=True); mat('leucht', '#4b95ec', '#a4d0fc', 7)
def rund(t, b, d, h, r, p, m, fase=.05):
    """Platte mit runden Ecken, Unterkante auf p."""
    pts = []
    for cx, cy, a0 in ((b/2-r, d/2-r, 0), (-b/2+r, d/2-r, 90), (-b/2+r, -d/2+r, 180), (b/2-r, -d/2+r, 270)):
        for k in range(13): a = math.radians(a0 + k * 7.5); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    n = len(pts); me = bpy.data.meshes.new('r'); me.from_pydata([(x, y, 0) for x, y in pts] + [(x, y, h) for x, y in pts], [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
    o = bpy.data.objects.new('r', me); sc.collection.objects.link(o); o.location = p; return t._fertig(o, m, fase, 3)
def stab(t, a, b, r, m):
    a, b = Vector(a), Vector(b); v = b - a; bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=r, depth=v.length, location=(a + b) / 2, rotation=v.to_track_quat('Z', 'Y').to_euler()); return t._fertig(bpy.context.object, m, 0)
g = Teil((0, 0, 0), -1, 'da')
rund(g, 5.4, 10.4, .5, .95, (0, 0, 0), 'gehaeuse', .14); rund(g, 5.0, 10.0, .06, .78, (0, 0, .47), 'display', .02); rund(g, 1.3, .36, .05, .18, (0, 4.5, .53), 'dunkel', .02)
Z0 = .53
def kachel(x, y, b, d, h, m): k = Teil((x, y, Z0), -1, 'da'); rund(k, b, d, h, .36, (0, 0, 0), m, .07); return k
k1 = kachel(0, 2.72, 4.4, 2.3, .34, 'blau'); rund(k1, 1.0, 1.0, .08, .3, (-1.45, .35, .33), 'weiss', .02); rund(k1, 1.7, .22, .06, .1, (.15, .58, .33), 'weiss', .02); rund(k1, 1.1, .18, .06, .08, (-.15, .2, .33), 'hell', .02); rund(k1, 3.9, .5, .1, .24, (0, -.62, .33), 'weiss', .03); k1.zyl(.09, .1, (-1.6, -.62, .46), 'blau', .02)
k2 = kachel(-1.14, .42, 2.12, 1.95, .34, 'weiss')                      # Kalender
rund(k2, 1.15, 1.05, .12, .18, (0, 0, .33), 'zart', .03); rund(k2, 1.15, .3, .16, .12, (0, .4, .33), 'blau', .03); [rund(k2, .2, .2, .06, .05, (-.33 + i * .33, .02 - j * .3, .45), 'blau' if (i, j) == (1, 1) else 'hell', .015) for i in range(3) for j in range(2)]
k3 = kachel(1.14, .42, 2.12, 1.95, .34, 'sand')                         # Uhr
k3.zyl(.56, .14, (0, 0, .4), 'weiss', .03, n=64); k3.ring(.56, .055, (0, 0, .47), 'blau'); k3.box((.07, .36, .04), (0, .15, .49), 'dunkel', .01); k3.box((.28, .07, .04), (.1, 0, .49), 'dunkel', .01)
k4 = kachel(-1.14, -1.78, 2.12, 1.95, .34, 'hell')                      # Liste mit Haken
for i in range(3): rund(k4, .28, .28, .09, .08, (-.5, .45 - i * .45, .33), 'blau' if i < 2 else 'weiss', .02); rund(k4, .85, .16, .07, .07, (.22, .45 - i * .45, .33), 'weiss', .02)
sl = Teil((1.14, -1.78, Z0), -1, 'da')                                   # freier Platz: gestrichelter Rahmen
for i in range(22):
    u = i / 22 * 2 * (2.0 + 1.83); b, d = 1.0, .915
    if u < 2.0: q, dr = (-b + u, d), 0
    elif u < 3.83: q, dr = (b, d - (u - 2.0)), 1
    elif u < 5.83: q, dr = (b - (u - 3.83), -d), 0
    else: q, dr = (-b, -d + (u - 5.83)), 1
    sl.box((.2, .06, .03) if not dr else (.06, .2, .03), (q[0], q[1], .015), 'blau', .01)
lt = Teil((0, -3.95, Z0), -1, 'da'); rund(lt, 4.0, .92, .22, .45, (0, 0, 0), 'weiss', .07); [lt.kug(.15, (-1.4 + i * .7, 0, .22), 'blau' if i == 0 else 'hell', (1, 1, .55)) for i in range(5)]
# Kran hinter dem Handy, Ausleger über dem freien Platz
KX, KY, HT = 1.14, 6.7, 6.5
kr = Teil((KX, KY, 0), -1, 'da'); rund(kr, 2.6, 2.4, .36, .3, (0, 0, 0), 'weiss', .07); rund(kr, 1.5, 1.4, .5, .2, (0, 0, .34), 'blau', .06)
w = .34
for sx in (-w, w):
    for sy in (-w, w): stab(kr, (sx, sy, .7), (sx, sy, HT), .055, 'weiss')
n = 9
for i in range(n):
    z0, z1 = .8 + i * (HT - .9) / n, .8 + (i + 1) * (HT - .9) / n; s = 1 if i % 2 else -1
    for a, b in (((-w * s, -w, z0), (w * s, -w, z1)), ((w, -w * s, z0), (w, w * s, z1)), ((-w, -w * s, z0), (-w, w * s, z1)), ((-w * s, w, z0), (w * s, w, z1))): stab(kr, a, b, .032, 'hell')
rund(kr, 1.0, 1.0, .8, .18, (0, -.1, HT - .05), 'blau', .06); kr.box((.8, .06, .4), (0, -.6, HT + .4), 'glas', .02)
AL = 10.2
for sx in (-.26, .26): stab(kr, (sx, 2.6, HT + 1.0), (sx, -AL, HT + 1.0), .05, 'weiss')
stab(kr, (0, 2.4, HT + 1.5), (0, -AL + .3, HT + 1.5), .05, 'weiss')
for i in range(22):
    y0, y1 = 2.4 - i * .62, 2.4 - (i + 1) * .62; s = 1 if i % 2 else -1
    if y1 < -AL: break
    stab(kr, (-.26, y0, HT + 1.0), (0, (y0 + y1) / 2, HT + 1.5), .028, 'hell'); stab(kr, (.26, y0, HT + 1.0), (0, (y0 + y1) / 2, HT + 1.5), .028, 'hell'); stab(kr, (-.26 * s, y0, HT + 1.0), (.26 * s, y1, HT + 1.0), .026, 'hell')
stab(kr, (0, 0, HT + 2.7), (0, 0, HT + .7), .09, 'blau'); stab(kr, (0, 0, HT + 2.7), (0, -7.2, HT + 1.5), .025, 'dunkel'); stab(kr, (0, 0, HT + 2.7), (0, 2.4, HT + 1.4), .025, 'dunkel'); rund(kr, 1.1, .8, 1.1, .12, (0, 2.3, HT - .1), 'tief', .05)
ka_ = Teil((KX, 0, HT + .92), -1, 'da'); ka_.box((.7, .6, .16), (0, 0, 0), 'blau', .04)          # Laufkatze
seil = [Teil((KX, 0, 0), -1, 'da') for _ in range(2)]
for s, dx in zip(seil, (-.16, .16)): s.zyl(.022, 1, (dx, 0, .5), 'dunkel', 0, n=10)
hk = Teil((KX, 0, 0), -1, 'da'); hk.box((.5, .26, .3), (0, 0, .15), 'blau', .06); hk.ring(.13, .04, (0, 0, -.08), 'dunkel', (0, math.pi / 2, 0))
geh = Teil((KX, 0, 0), -1, 'da')
for x, y in ((-.8, -.7), (.8, -.7), (-.8, .7), (.8, .7)): stab(geh, (0, 0, 1.25), (x, y, 0), .016, 'dunkel')
nk = Teil((KX, 0, 0), -1, 'da'); rund(nk, 2.12, 1.95, .34, .36, (0, 0, 0), 'leucht', .07)              # die neue Kachel mit Stern
import itertools
pts = [(math.cos(-math.pi / 2 + i * math.pi / 5 + math.pi) * (.56 if i % 2 == 0 else .29), math.sin(-math.pi / 2 + i * math.pi / 5 + math.pi) * (.56 if i % 2 == 0 else .29)) for i in range(10)]
me = bpy.data.meshes.new('st'); me.from_pydata([(x, y, .33) for x, y in pts] + [(x, y, .47) for x, y in pts], [], [tuple(range(10))[::-1], tuple(range(10, 20))] + [(i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i) for i in range(10)]); so_ = bpy.data.objects.new('st', me); sc.collection.objects.link(so_); nk._fertig(so_, 'weiss', .05)
# Kleinzeug
kl = Teil((-3.45, 4.2, 0), -1, 'da'); [rund(kl, 1.25, .95, .34, .16, (dx, dy, dz), m, .05) for dx, dy, dz, m in ((0, 0, 0, 'sand'), (.1, .05, .34, 'zart'), (-.05, -.03, .68, 'hell'))]
pf2 = Teil((3.75, -3.9, 0), -1, 'da'); pf2.zyl(.34, .5, (0, 0, .25), 'weiss', .05, r2=.42)
for k in range(13):
    w, nei = k * 2.4, .16 + .062 * k; l = .78 - .018 * k; o = pf2.kug(1, (math.cos(w) * math.sin(nei) * l, math.sin(w) * math.sin(nei) * l, .5 + math.cos(nei) * l), 'blau' if k % 3 == 0 else 'hell', (.07, .2, l * .8)); o.rotation_euler = (0, nei, w)
bd = Teil((.15, 1.15, -.62), -1, 'da'); rund(bd, 9.4, 14.6, .62, 2.0, (0, 0, 0), 'sockel', .16)
exec(open(_v).read().split('# ── Licht und Kamera')[1].split('def stelle')[0].split('\n', 1)[1])
sonne.rotation_euler = Vector((-.55, -.42, 1.0)).to_track_quat('Z', 'Y').to_euler(); so.color = lin('#fff2dc')[:3]; so.energy = 2.25; so.angle = math.radians(4); bg.inputs[1].default_value = .84
for t in ALLE: t.e.location = t.fuss
def stelle(t):
    y = 1.6 + (-1.78 - 1.6) * weich(klemm(t / .42)); senk = weich(klemm((t - .36) / .38)); zu = klemm((t - .74) / .08); hoch = weich(klemm((t - .82) / .18))
    schw = math.sin(t * 26) * .05 * (1 - klemm(t / .5)) + .06 * math.sin(klemm(t / .42) * math.pi)
    zk = HT - 2.7 - (HT - 2.7 - Z0) * senk
    ka_.e.location = (KX, y, HT + .92); nk.e.location = (KX, y + schw * (1 - senk), zk if t < .74 else Z0 - .06 * math.sin(zu * math.pi)); nk.e.rotation_euler = (schw * .8 * (1 - senk), 0, (1 - senk) * .28)
    m = M['leucht'].node_tree.nodes['Principled BSDF']; m.inputs['Emission Color'].default_value = lin('#4b9bf0'); m.inputs['Emission Strength'].default_value = .26 * weich(zu)
    zh = zk + 1.6 + hoch * 3.0; hk.e.location = (KX, y + schw * .6 * (1 - senk), zh); geh.e.location = (KX, y + schw * (1 - senk), zk + .34); geh.e.rotation_euler = nk.e.rotation_euler
    for o in geh.kinder: o.hide_render = t > .75
    for s in seil: s.e.location = (KX, y + schw * .6 * (1 - senk), zh + .28); s.e.scale = (1, 1, HT + .86 - zh - .28)
    for o in sl.kinder: o.hide_render = t > .73
    aw = math.radians(-54 + 9 * weich(t)); el = math.radians(36); ziel = Vector((.2, 1.0, 2.35)); ab = 16.9 / 2 / math.tan(ka.angle / 2)
    kam.location = ziel + Vector((math.cos(aw) * math.cos(el), math.sin(aw) * math.cos(el), math.sin(el))) * ab; kam.rotation_euler = (kam.location - ziel).to_track_quat('Z', 'Y').to_euler()
if __name__ == '__main__':
    import time
    for n in sys.argv[4:]:
        ziel = AUS.replace('%', n)
        if os.path.exists(ziel): continue
        a = time.time(); stelle(int(n[1:]) / 35); sc.render.filepath = ziel[:-4] + '.tmp.png'; bpy.ops.render.render(write_still=True); os.rename(ziel[:-4] + '.tmp.png', ziel); print('BILD', n, round(time.time() - a, 1), flush=True)
