#!/usr/bin/env python3
"""
Nellos Körper als echtes 3D-Netz (Stefan, 31.12.2026: "live 3d animieren").
Aus den freigestellten Bildern (public/media/nello/koerper.webp, hand.webp) wird die Form aufgeblasen wie ein genähtes Kissen: In der Fläche wird
die Poisson-Gleichung gelöst, die Wurzel daraus ist die Wölbung. Dazu ein Dreiecksnetz, das der Naht genau folgt. Nur neu laufen lassen, wenn sich die Bilder ändern.
Aufruf: python3 scripts/nello-netz.py   (braucht numpy und opencv)
Datei: je Teil (Körper, linker Arm, Hand) Kopf Uint16 [Punkte, davon Naht, Dreiecke], dann Int16 x y z u v (Sechzehntel Bildpunkte), dann Uint16 Ecken.
"""
import cv2, numpy as np
D = "public/media/nello/"

def bild(n):
    return cv2.imread(D + n + ".webp", cv2.IMREAD_UNCHANGED)

def woelbung(m, stufe=4):
    """Höhe über der Bildfläche in Bildpunkten; an der Naht 0, sonst rund wie ein Kissen."""
    H, W = m.shape; k = cv2.resize(m, (W // stufe, H // stufe), interpolation=cv2.INTER_AREA) > 127
    h = np.zeros(k.shape, np.float32)
    for r in (8, 4, 2, 1):  # grob vorlösen, dann feiner
        kk = cv2.resize(k.astype(np.uint8), (k.shape[1] // r, k.shape[0] // r), interpolation=cv2.INTER_AREA) > 0 if r > 1 else k
        h = cv2.resize(h, (kk.shape[1], kk.shape[0])) * kk; s = float((stufe * r) ** 2)
        for _ in range({8: 900, 4: 900, 2: 900, 1: 1200}[r]):
            h = kk * (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) + 4 * s) / 4
    return np.sqrt(np.maximum(cv2.resize(h, (W, H), interpolation=cv2.INTER_CUBIC), 0))

def netz(m, tiefe, raster, ringe, einzug, vz=0.0):
    """Punkte: Naht, dann Ringe dicht daran, dann ein Gitter innen."""
    m = (cv2.GaussianBlur(m, (0, 0), 2.2) > 127).astype(np.uint8) * 255
    n, lab, st, _ = cv2.connectedComponentsWithStats(m); m = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8) * 255
    H, W = m.shape; hoch = woelbung(m) * tiefe; ab = cv2.distanceTransform(np.pad(m, 1), cv2.DIST_L2, 5)[1:-1, 1:-1]
    gx, gy = cv2.Sobel(cv2.GaussianBlur(ab, (0, 0), 3), cv2.CV_32F, 1, 0), cv2.Sobel(cv2.GaussianBlur(ab, (0, 0), 3), cv2.CV_32F, 0, 1)
    def linie(d, weite):
        c = max(cv2.findContours((ab > d).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(np.float32)
        g = cv2.GaussianBlur(np.concatenate([c[-20:], c, c[:20]])[:, None], (1, 9), 2.4)[20:-20, 0]
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([g, g[:1]]), axis=0), axis=1))]; z = max(8, int(s[-1] / weite)); q = np.linspace(0, s[-1], z, endpoint=False)
        return np.c_[np.interp(q, s, np.r_[g[:, 0], g[0, 0]]), np.interp(q, s, np.r_[g[:, 1], g[0, 1]])]
    naht = linie(0.5, ringe[0][1]); P = [naht] + [linie(d, w) for d, w in ringe[1:]]
    letzte = ringe[-1][0] + raster * .55
    innen = [(x + (raster / 2 if j % 2 else 0), y) for j, y in enumerate(np.arange(0, H, raster * .87)) for x in np.arange(0, W, raster) if 0 <= int(x + (raster / 2 if j % 2 else 0)) < W and ab[int(y), int(x + (raster / 2 if j % 2 else 0))] > letzte]
    P = np.vstack(P + [np.array(innen).reshape(-1, 2)]).astype(np.float32); nn = len(naht)
    sd = cv2.Subdiv2D((-50, -50, W + 100, H + 100)); wo = {}
    for i, p in enumerate(P): wo[(round(float(p[0]), 3), round(float(p[1]), 3))] = i; sd.insert((float(p[0]), float(p[1])))
    T = []
    for d in sd.getTriangleList():
        e = [wo.get((round(float(d[k]), 3), round(float(d[k + 1]), 3))) for k in (0, 2, 4)]
        if None in e: continue
        mx, my = P[e].mean(0)
        if not (0 <= int(mx) < W and 0 <= int(my) < H) or m[int(my), int(mx)] == 0: continue
        a, b, c = P[e]
        if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0: e = e[::-1]
        T.append(e)
    xi, yi = np.clip(P[:, 0].round().astype(int), 0, W - 1), np.clip(P[:, 1].round().astype(int), 0, H - 1)
    z = hoch[yi, xi]; z[:nn] = 0
    # Farbe am Rand ein Stück weiter innen holen, sonst zieht sich der Bildrand beim Drehen als Streifen auf
    l = np.hypot(gx, gy)[yi, xi] + 1e-6; weg = np.maximum(0, einzug - ab[yi, xi]); UV = P + np.c_[gx[yi, xi] / l * weg, gy[yi, xi] / l * weg]
    print("Punkte", len(P), "Naht", nn, "Dreiecke", len(T), "Höhe", z.max().round()); return P, z + 0, UV, nn, np.array(T)

aus = bytearray()
def dazu(P, z, UV, nn, T):
    aus.extend(np.array([len(P), nn, len(T)], np.uint16).tobytes()); aus.extend(np.round(np.c_[P, z, UV] * 16).astype(np.int16).tobytes()); aus.extend(T.astype(np.uint16).tobytes())

k = bild("koerper"); a = k[:, :, 3].copy()
# Der linke Arm steckt im Körperbild: an der Körpernaht abtrennen, damit er für sich schwingen kann
schnitt = np.array([[-5, 455], [79, 455], [86, 482], [97, 512], [113, 541], [134, 569], [160, 594], [150, 660], [-5, 660]], np.int32)
arm = np.zeros_like(a); cv2.fillPoly(arm, [schnitt], 255)
koerper = cv2.bitwise_and(a, cv2.bitwise_not(arm)); links = cv2.bitwise_and(a, arm); cv2.circle(links, (118, 528), 44, 255, -1)
dazu(*netz(koerper, .6, 25, [(0, 8), (4, 9), (11, 13), (22, 19)], 13))
dazu(*netz(links, .95, 13, [(0, 6), (3, 7), (8, 9)], 7))
h = bild("hand"); ha = h[:, :, 3].copy(); cv2.fillPoly(ha, [np.array([[-5, 112], [18, 112], [92, 204], [140, 255], [-5, 255]], np.int32)], 0)
dazu(*netz(ha, .95, 13, [(0, 6), (3, 7), (8, 9)], 7))
open(D + "netz.bin", "wb").write(aus); print("Datei", len(aus))

# Die verkleideten Nellos (Stefan, 31.12.2026): je ein Netz aus dem ganzen Umriss, Löcher schneidet später das Bild selbst aus
for n in ("anzug", "hut", "schuerze", "wagen", "sicher"):
    aus = bytearray(); a = bild(n)[:, :, 3]; a = cv2.copyMakeBorder(a, 0, a.shape[0] % 4 and 4 - a.shape[0] % 4, 0, a.shape[1] % 4 and 4 - a.shape[1] % 4, cv2.BORDER_CONSTANT)
    voll = np.zeros_like(a); cv2.drawContours(voll, [max(cv2.findContours((a > 127).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)], -1, 255, -1)
    dazu(*netz(voll, .56, 25, [(0, 7), (3, 8), (9, 12), (20, 18)], 8)); open(D + n + ".bin", "wb").write(aus); print(n, len(aus))
