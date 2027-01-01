"""Das Haus als 3D-Skizze (Stefan, 01.01.2027, 14:00). Dasselbe Modell wie figuren-grau.py, gezeichnet statt fotografiert: Tuschelinien mit leichter Hand,
überstehende Ecken, dazu je nach Art Papier, Schatten oder Schraffur. Aufruf: python haus-skizze.py <ordner> <proben> <kante> <art> <name>   art: tusche, modell, entwurf, nacht"""
import sys, os
art, motiv = sys.argv[4], sys.argv[5]
sys.argv[4] = "nacht" if art == "nacht" else "gips"
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "figuren-grau.py")).read().rsplit('if __name__ == "__main__":', 1)[0])
import bpy
_render = bpy.ops.render.render
def linien():
    sc = bpy.context.scene; r = sc.render; r.use_freestyle = True; r.line_thickness_mode = "ABSOLUTE"; r.line_thickness = 1
    vl = bpy.context.view_layer; vl.use_freestyle = True; fs = vl.freestyle_settings; fs.crease_angle = math.radians(140)
    while fs.linesets: fs.linesets.remove(fs.linesets[0])
    def satz(n, dicke, farbe, alpha, versatz, strecke, seed, rand=False):
        ls = fs.linesets.new(n); st = bpy.data.linestyles.new(n); ls.linestyle = st
        ls.select_silhouette = ls.select_border = True; ls.select_crease = not rand; ls.select_external_contour = True
        st.color = farbe; st.alpha = alpha; st.thickness = dicke; st.caps = "ROUND"; st.use_chaining = True
        st.use_length_min = True; st.length_min = kante * .006
        st.geometry_modifiers.new("s", "SAMPLING").sampling = kante * .012
        q = st.geometry_modifiers.new("n", "PERLIN_NOISE_2D"); q.amplitude = versatz; q.frequency = 4 / kante * 10; q.octaves = 2; q.seed = seed
        if strecke: st.geometry_modifiers.new("b", "BACKBONE_STRETCHER").backbone_length = strecke
        d = st.thickness_modifiers.new("d", "NOISE"); d.amplitude = dicke * .22; d.period = 60; d.seed = seed
    hell = art == "nacht"; f = (.93, .94, .96) if hell else (.055, .058, .065); k_ = kante / 1000
    satz("fein", 1.25 * k_, f, .85, 1.1 * k_, 6 * k_, 3)
    satz("zweit", .7 * k_, f, .34, 2.6 * k_, 15 * k_, 11)
    if art != "modell": satz("rand", 2.2 * k_, f, .95, 1.1 * k_, 12 * k_, 5, True)
def rendern(**kw):
    sc = bpy.context.scene
    if art in ("tusche", "entwurf", "nacht"):
        # Alles eine Papierfarbe, nur die Linien zählen; beim Entwurf bleibt das Licht als weicher Ton.
        for m in bpy.data.materials:
            b = m.node_tree and m.node_tree.nodes.get("Principled BSDF")
            if not b: continue
            glas = m.name.startswith(("fenster", "scheibe", "glas")); v = b.inputs["Base Color"].default_value[0]
            if art == "entwurf": b.inputs["Base Color"].default_value = (.34, .35, .37, 1) if glas else (.90, .90, .91, 1); b.inputs["Metallic"].default_value = 0; b.inputs["Roughness"].default_value = .9; b.inputs["Coat Weight"].default_value = 0
            else:
                p = (.93, .93, .94) if art == "tusche" else (.022, .024, .028); g = (.74, .75, .77) if art == "tusche" else (.075, .08, .09)
                n = m.node_tree; e = n.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*(g if glas else p), 1); n.links.new(e.outputs[0], n.nodes["Material Output"].inputs[0])
    linien(); sc.view_settings.view_transform = "Standard"; sc.render.filepath = f"{ordner}/skizze-{art}-{motiv}.png"; return _render(**kw)
bild_ = bild
class _R:
    def __getattr__(s, n): return rendern if n == "render" else getattr(bpy.ops.render, n)
import types
_ops = types.SimpleNamespace(**{n: getattr(bpy.ops, n) for n in ("mesh", "object", "wm") if hasattr(bpy.ops, n)}, render=_R())
class _B:
    ops = _ops
    def __getattr__(s, n): return getattr(__import__("bpy"), n)
echt = bpy; bpy = _B(); bild(motiv)
