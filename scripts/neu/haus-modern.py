"""Das Haus einfach und modern (Stefan, 01.01.2027, 14:14: „zu fein, einfacher, moderner"). Wenige große Körper, weiche Ecken, kein Kleinkram.
Aufruf: python haus-modern.py <ordner> <proben> <kante> <art>   art: kontur, block, glas, block-nacht, glas-nacht, kontur-nacht"""
import sys, os
art = sys.argv[4]; nachts = art.endswith("-nacht"); kern = art.split("-")[0]
sys.argv[4:] = ["glas" if kern == "glas" else "nacht" if nachts else "studio", "buero"]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figuren-grau.py")).read().rsplit('if __name__ == "__main__":', 1)[0])
def stoff_(name, farbe, rau, glas=0, lack=0, licht=0, metall=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"].inputs
    b["Base Color"].default_value = (*farbe, 1); b["Roughness"].default_value = rau; b["Transmission Weight"].default_value = glas; b["Coat Weight"].default_value = lack; b["Metallic"].default_value = metall
    if glas: b["IOR"].default_value = 1.16
    if licht: b["Emission Color"].default_value = (1, 1, 1, 1); b["Emission Strength"].default_value = licht
    return m
def q(x0, x1, y0, y1, z0, z1, m, r=.03):
    me = bpy.data.meshes.new("q"); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    # Erst die senkrechten Ecken groß, dann alle Kanten klein: weich wie ein Gerät, nicht wie ein Haus aus Pappe.
    senk = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
    bmesh.ops.bevel(bm, geom=senk, offset=min(r, (x1 - x0) * .49, (y1 - y0) * .49), segments=14, profile=.5, affect="EDGES")
    k = min(.007, (z1 - z0) * .3); rund = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(60)]
    bmesh.ops.bevel(bm, geom=rund, offset=k, segments=4, profile=.5, affect="EDGES")
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new("q", me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); o.parent = W
    for p in me.polygons: p.use_smooth = True
    md = o.modifiers.new("n", "WEIGHTED_NORMAL"); md.keep_sharp = True
    return o
import bmesh
def modern():
    if nachts: koerper, decke, glasb, boden = stoff_("k", G(.075), .45, lack=.35), stoff_("d", G(.05), .5), stoff_("g", G(.9), .25, licht=.95), stoff_("b", G(.022), .6)
    else: koerper, decke, glasb, boden = stoff_("k", G(.82), .42, lack=.25), stoff_("d", G(.60), .5), stoff_("g", G(.018), .10, lack=1), stoff_("b", G(.70), .5)
    if kern == "glas":
        koerper = stoff_("k", G(.95 if not nachts else .55), .34, glas=.90, lack=.6); decke = stoff_("d", G(.9 if not nachts else .5), .3, glas=.7); glasb = stoff_("g", G(.10 if not nachts else .9), .25, licht=1.3 if nachts else 0)
    # Drei große Scheiben, jede ein Stück versetzt; dazwischen je ein durchgehendes Glasband.
    h, fuge, r = .205, .085, .075
    for i, (x0, x1, y0, y1) in enumerate(((-.27, .27, -.21, .21), (-.34, .17, -.17, .25), (-.20, .34, -.25, .15))):
        z = i * (h + fuge)
        e = .035; q(x0 + e, x1 - e, y0 + e, y1 - e, z, z + fuge + .01, glasb, r - .02)
        q(x0, x1, y0, y1, z + fuge, z + fuge + h, koerper, r)
    q(-.40, .40, -.34, .34, -.026, 0, boden, .10)
ALLE["buero"] = modern
if kern != "kontur":
    _render = bpy.ops.render.render; bild("buero"); os.replace(f"{ordner}/{stil}-buero.png", f"{ordner}/modern-{art}.png"); sys.exit()
import types
echt = bpy.ops.render.render
def rendern(**kw):
    sc = bpy.context.scene; f = (.95, .96, .97) if nachts else (.06, .063, .07)
    for m in bpy.data.materials:
        b = m.node_tree and m.node_tree.nodes.get("Principled BSDF")
        if not b: continue
        w = {"g": .60 if nachts else .055, "k": .012 if nachts else .97, "b": .006 if nachts else .90}.get(m.name.split(".")[0], .9); n = m.node_tree
        e = n.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (w, w, w * 1.01, 1); n.links.new(e.outputs[0], n.nodes["Material Output"].inputs[0])
    r = sc.render; r.use_freestyle = True; r.line_thickness_mode = "ABSOLUTE"; r.line_thickness = 1
    vl = bpy.context.view_layer; vl.use_freestyle = True; fs = vl.freestyle_settings; fs.crease_angle = math.radians(120)
    while fs.linesets: fs.linesets.remove(fs.linesets[0])
    ls = fs.linesets.new("l"); st = bpy.data.linestyles.new("l"); ls.linestyle = st; ls.select_silhouette = True; ls.select_border = ls.select_crease = False; ls.select_external_contour = True
    st.color = f; st.thickness = kante * .0085; st.caps = "ROUND"; st.use_chaining = True; st.use_length_min = True; st.length_min = kante * .03
    st.geometry_modifiers.new("s", "SAMPLING").sampling = kante * .004
    sc.view_settings.view_transform = "Standard"; r.filepath = f"{ordner}/modern-{art}.png"; return echt(**kw)
class _R:
    def __getattr__(s, n): return rendern if n == "render" else getattr(echt_bpy.ops.render, n)
echt_bpy = bpy
class _B:
    ops = types.SimpleNamespace(**{n: getattr(echt_bpy.ops, n) for n in ("mesh", "object", "wm")}, render=_R())
    def __getattr__(s, n): return getattr(echt_bpy, n)
bpy = _B(); bild("buero")
