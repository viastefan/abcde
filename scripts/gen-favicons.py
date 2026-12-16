"""Favicons (Stefan, 16.12.2026): Website = weisse Aven-Iris auf schwarzem Grund, App = blaue Aven-Iris ohne Grund.
Nutzt dieselbe Formel wie gen-aven.py. Aufruf: python3 scripts/gen-favicons.py  (braucht cairocffi)"""
import importlib.util, os
import cairocffi as C
spec = importlib.util.spec_from_file_location("gen_aven", os.path.join(os.path.dirname(__file__), "gen-aven.py"))
g = importlib.util.module_from_spec(spec); spec.loader.exec_module(g)
g.TONE["weiss"] = ((.72, .72, .72), (1, 1, 1))
g.TONE["blau"] = ((.42, .58, .95), (.12, .42, 1))
I = "public/icons"

def like(px): return {16: 16, 32: 20, 48: 30, 192: 50}[px]

def png(path, px, mode, share, tile):
    sf = C.ImageSurface(C.FORMAT_ARGB32, px, px); c = C.Context(sf)
    if tile:
        r = px * .22; c.new_sub_path()
        for cx, cy, a in ((px - r, r, -1.5708), (px - r, px - r, 0), (r, px - r, 1.5708), (r, r, 3.1416)): c.arc(cx, cy, r, a, a + 1.5708)
        c.close_path(); c.set_source_rgb(.04, .04, .045); c.fill()
    d = g.dots(100, mode, like(px)); mx, my, span = g.fitted(d); k = px * share / span
    g.paint(c, d, px / 2 - mx * k, px / 2 - my * k, k); sf.write_to_png(path)

def svg(path, mode, share, tile):
    d = g.dots(100, mode, 50); mx, my, span = g.fitted(d); k = 100 * share / span
    body = "".join(f'<circle cx="{50 + (x - mx) * k:.2f}" cy="{50 + (y - my) * k:.2f}" r="{w * k / 2:.2f}" fill="#{int(col[0]*255):02x}{int(col[1]*255):02x}{int(col[2]*255):02x}" fill-opacity="{o:.2f}"/>' for _, x, y, w, col, o in d)
    bg = '<rect width="100" height="100" rx="22" fill="#0a0a0b"/>' if tile else ""
    open(path, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">{bg}{body}</svg>\n')

if __name__ == "__main__":
    for px in (16, 32, 48, 192):
        png(f"{I}/fav-site-white-{px}.png", px, "weiss", .74, True)
        png(f"{I}/fav-app-blue-{px}.png", px, "blau", .98, False)
    svg("public/favicon-site.svg", "weiss", .74, True)
    svg("public/favicon-app.svg", "blau", .98, False)
    svg("public/favicon.svg", "weiss", .74, True)
