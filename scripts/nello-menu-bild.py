# Ein Standbild von Nellos Seide für das Bild `AvenMenu` (02.01.2027, vorher die alte Glaskugel), mit derselben Rechnung wie
# ios/Stundello/Design/NelloOrb.swift (Vertex und Fragment), in numpy. Braucht numpy und Pillow.
# Dicht abgetastet, hintere und vordere Lage getrennt gesammelt, dann vorn über hinten gelegt.
import numpy as np, sys
from PIL import Image

def render(px, t=5.2, night=0.0, strength=1.95, calm=0.0, radius=1/1.3, N=1500):
    g = np.linspace(-1, 1, N); gx, gy = np.meshgrid(g, g)
    def round_off(gx, gy):
        ax, ay = np.abs(gx), np.abs(gy)
        with np.errstate(divide='ignore', invalid='ignore'):
            w1 = 0.785398 * gy / gx; a = np.stack([gx*np.cos(w1), gx*np.sin(w1)])
            w2 = 0.785398 * gx / gy; b = np.stack([gy*np.sin(w2), gy*np.cos(w2)])
        out = np.where(ax > ay, a, b); out = np.nan_to_num(out); return out[0], out[1]
    def cloth(gx, gy):
        sx, sy = round_off(gx, gy); loose = 1 - calm
        w1 = loose*(0.55*np.sin(t*0.31) + 0.95*np.sin(t*0.47+1)*np.sin(1.5*sy+t*0.6) + 0.8*np.sin(t*0.23+2)*sx)
        w2 = loose*(0.5*np.sin(t*0.37+4) + 0.9*np.sin(t*0.29+0.5)*np.sin(1.7*sx-t*0.5) + 0.7*np.sin(t*0.41)*sy)
        w1 = w1 + calm*(0.2*np.sin(t*0.33) + 0.34*np.sin(1.8*sy+t*0.3)*sx*sx)
        ss = np.clip((np.abs(sy)-0.35)/0.65, 0, 1); ss = ss*ss*(3-2*ss)
        w2 = w2 + calm*(0.17*np.sin(t*0.27+1.3) + 0.5*np.sin(t*0.21+0.6)*ss*sy)
        x, y, z = sx, sy, np.zeros_like(sx)
        c, s = np.cos(w1), np.sin(w1); x, z = c*x + s*z, c*z - s*x       # turnY
        c, s = np.cos(w2), np.sin(w2); y, z = c*y - s*z, c*z + s*y       # turnX
        return x, y, z
    e = 0.012
    px_, py_, pz_ = cloth(gx, gy)
    ax, ay, az = cloth(gx+e, gy); bx, by, bz = cloth(gx-e, gy); cx, cy, cz = cloth(gx, gy+e); dx, dy, dz = cloth(gx, gy-e)
    ux, uy, uz = ax-bx, ay-by, az-bz; vx, vy, vz = cx-dx, cy-dy, cz-dz
    nx, ny, nz = uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx + 1e-7
    nz = nz/np.sqrt(nx*nx+ny*ny+nz*nz)
    mx, my = round_off(gx, gy); r = np.sqrt(mx*mx+my*my)
    d = 0.25*np.sin(t*0.13)
    x = mx*np.cos(d)+my*np.sin(d); y = -mx*np.sin(d)+my*np.cos(d)
    b = x + 0.2*np.sin(1.9*y+t*0.27) + 0.14*np.sin(t*0.19+1)
    def sm(a, c, v): k = np.clip((v-a)/(c-a), 0, 1); return k*k*(3-2*k)
    def mix(a, c, k): return a + (c-a)*k
    col = lambda rgb: np.array(rgb)[:, None, None]
    c = mix(col((0.36,0.74,1.0)), col((0.16,0.50,0.98)), sm(-0.24,0.04,b))
    c = mix(c, mix(col((0.07,0.20,0.68)), col((0.10,0.27,0.86)), night), sm(-0.04,0.13,b))
    c = mix(c, mix(col((0.45,0.62,0.98)), col((0.24,0.54,1.0)), night), sm(0.15,0.36,b))
    c = mix(c, mix(col((0.78,0.88,1.0)), col((0.50,0.78,1.0)), night), sm(0.32,0.64,b))
    b1 = (b+0.2)/0.36; b2 = (b-0.12)/0.17
    dense = 0.05 + 0.3*np.exp(-b1*b1) + 0.42*np.exp(-b2*b2) + 0.17*sm(0.1,0.6,b)
    dense = (dense + 0.2*night)*mix(1.0, 0.72+0.28*np.sin(1.4*y-t*0.2), 0.8)
    thick = np.minimum(1/np.maximum(np.abs(nz), 0.1), 7)
    s = 1 - np.exp(-dense*strength*(0.55*thick + 0.225*thick*thick + 0.25))
    s = np.maximum(s, 0.2*sm(0.985, 0.998, r))
    inside = r <= 1.0
    # Auf den Schirm
    S = px*4
    sxp = ((px_*radius*0.5+0.5)*S).astype(int).clip(0, S-1); syp = ((1-(py_*radius*0.5+0.5))*S).astype(int).clip(0, S-1)
    layers = []
    for front in (False, True):
        sel = inside & ((nz > 0) == front)
        idx = (syp[sel]*S + sxp[sel])
        cnt = np.bincount(idx, minlength=S*S).astype(float)
        a = np.bincount(idx, weights=s[sel], minlength=S*S)
        rgb = [np.bincount(idx, weights=(c[k]*s)[sel], minlength=S*S) for k in range(3)]
        ok = cnt > 0; cnt[~ok] = 1
        layers.append((np.stack([x_/cnt for x_ in rgb]).reshape(3,S,S), (a/cnt).reshape(S,S)))
    (rb, ab), (rf, af) = layers
    rgb = rf + rb*(1-af); al = af + ab*(1-af)
    out = np.concatenate([rgb, al[None]]).reshape(4, px, 4, px, 4).mean(axis=(2,4))
    al = np.clip(out[3], 1e-6, 1)
    img = np.stack([np.clip(out[k]/al, 0, 1) for k in range(3)] + [np.clip(out[3],0,1)], axis=-1)
    return Image.fromarray((img*255).round().astype('uint8'), 'RGBA')

if __name__ == '__main__':
    # python3 scripts/nello-menu-bild.py  → schreibt die sechs Bilder von `AvenMenu` neu (System-Menüs zeigen Nello als Bild).
    import os
    D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'ios', 'Stundello', 'Assets.xcassets', 'AvenMenu.imageset') + os.sep
    for n, px in (('1x', 26), ('2x', 52), ('3x', 78)):
        render(px, t=23.0, strength=1.95, radius=0.96, N=1200).save(D + f'AvenMenu-light@{n}.png')
        render(px, t=23.0, night=1.0, strength=2.3, radius=0.96, N=1200).save(D + f'AvenMenu-dark@{n}.png')
