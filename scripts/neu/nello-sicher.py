#!/usr/bin/env python3
"""
Nello als Sicherheitsmann (Stefan, 02.01.2027: „bei Sicher mit Stundello einen Nello Safety Man hin"). Zusammengesetzt aus seinen vorhandenen Bildern:
der Nello im Anzug, darauf die Kappe des Nello mit dem Wagen in Dunkelblau, dazu Abzeichen an Kappe und Jacke. Danach scripts/nello-netz.py laufen lassen.
Aufruf: python3 scripts/neu/nello-sicher.py   (braucht numpy und opencv)
"""
import cv2, numpy as np
D = "public/media/nello/"
lies = lambda n: cv2.imread(D + n + ".webp", cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
OBEN, K, DX, DY = 44, 1.19, 138, -2

a = cv2.copyMakeBorder(lies("anzug"), OBEN, 1, 0, 1, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
H, W = a.shape[:2]
w = lies("wagen")
# Die Kappe aus dem Bild schneiden: Haube und Schirm
haube = np.array([[331, 84], [336, 70], [352, 58], [371, 46], [392, 28], [420, 14], [455, 7], [505, 7], [545, 17], [566, 20], [588, 33], [620, 60], [645, 95], [663, 135], [673, 175], [670, 215], [657, 244], [690, 275], [718, 302], [733, 322], [731, 340], [715, 341], [688, 330], [655, 303], [618, 268], [588, 244], [566, 226], [548, 212], [512, 197], [470, 180], [430, 160], [396, 138], [368, 120], [345, 108]], np.float32)
m = np.zeros(w.shape[:2], np.uint8); cv2.fillPoly(m, [np.round(haube * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
m = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 1.1) * w[:, :, 3]
# Farbe raus, Falten und Nähte behalten, dann dunkles Blau wie die Jacke
hell = cv2.cvtColor(w[:, :, :3], cv2.COLOR_BGR2GRAY); weich = cv2.GaussianBlur(hell, (0, 0), 26); fein = hell - cv2.GaussianBlur(hell, (0, 0), 3.2); mittel = cv2.GaussianBlur(hell, (0, 0), 3.2) - weich
n = np.clip(.5 + (weich - .78) * 1.5 + mittel * .55 + fein * 1.6, 0, 1)
dunkel, licht = np.array([52, 24, 18], np.float32) / 255, np.array([122, 74, 58], np.float32) / 255
kappe = dunkel + (licht - dunkel) * n[..., None]
M = np.array([[K, 0, DX], [0, K, DY + OBEN]], np.float32)
kk = cv2.warpAffine(np.dstack([kappe * m[..., None], m]), M, (W, H), flags=cv2.INTER_AREA if K < 1 else cv2.INTER_CUBIC); km = np.clip(kk[:, :, 3], 0, 1)
# Schatten der Kappe auf dem Kopf
s = np.clip(cv2.GaussianBlur(cv2.warpAffine(km, np.float32([[1, 0, -6], [0, 1, 17]]), (W, H)), (0, 0), 11) - km, 0, 1)[..., None] * .62
rgb, al = a[:, :, :3] * (1 - s), a[:, :, 3]
rgb = rgb * (1 - km[..., None]) + np.clip(kk[:, :, :3], 0, 1); al = np.maximum(al, km)

def schild(cx, cy, g, grad):
    """Ein kleines Schild aus gebürstetem Silber mit dem S von Stundello."""
    global rgb
    f = 4; t = np.linspace(0, 1, 40); p = [(-1, -.92), (-.5, -.98), (0, -1.18), (.5, -.98), (1, -.92)]
    r = [(1 - .02 * k, -.92 + 1.1 * k) for k in t] + [(.98 * np.cos(k * np.pi / 2) ** .9, .18 + 1.1 * np.sin(k * np.pi / 2)) for k in t]
    v = np.array(p + r + [(-x, y) for x, y in reversed(r)], np.float32) * g
    c, q = np.cos(np.radians(grad)), np.sin(np.radians(grad)); v = v @ np.array([[c, q], [-q, c]], np.float32) + [cx, cy]
    flaeche = lambda u: cv2.resize(cv2.fillPoly(np.zeros((H * f, W * f), np.uint8), [np.round(u * f).astype(np.int32)], 255, cv2.LINE_AA), (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    aussen, innen = flaeche(v), flaeche((v - [cx, cy]) * .8 + [cx, cy])
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); l = np.clip(.5 - ((x - cx) * .5 + (y - cy)) / (2.6 * g), 0, 1)
    rng = np.random.default_rng(7); korn = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), sigmaX=3, sigmaY=.6) * .05
    silber = (np.array([.72, .66, .62]) + np.array([.27, .31, .34]) * l[..., None]) + korn[..., None]
    blau = np.array([.94, .46, .06]) * (.74 + .34 * l[..., None]) + korn[..., None] * .5
    sch = cv2.GaussianBlur(cv2.warpAffine(aussen, np.float32([[1, 0, 3], [0, 1, 6]]), (W, H)), (0, 0), 5)[..., None] * .55
    rgb = rgb * (1 - sch * (1 - aussen[..., None])); rgb = rgb * (1 - aussen[..., None]) + silber * aussen[..., None]; rgb = rgb * (1 - innen[..., None]) + np.clip(blau, 0, 1) * innen[..., None]
    # das S aus dem Logo (scripts/neu/s-zeichen.png)
    z = cv2.imread("scripts/neu/s-zeichen.png", cv2.IMREAD_UNCHANGED)[:, :, 3].astype(np.float32) / 255; zh, zw = z.shape; m2 = 1.22 * g / zh
    z = cv2.GaussianBlur(z, (0, 0), .5 / m2); R = np.array([[c, -q], [q, c]], np.float32) * m2
    z = cv2.warpAffine(z, np.c_[R, np.array([cx, cy]) - R @ np.array([zw / 2, zh / 2])].astype(np.float32), (W, H))[..., None]; rgb = rgb * (1 - z) + .98 * z

schild(690, 116 + OBEN, 36, 24)   # Kappe
schild(343, 640 + OBEN, 40, 6)    # Jacke
aus = np.dstack([np.clip(rgb, 0, 1), al]); aus = aus[: H // 4 * 4, : W // 4 * 4]
cv2.imwrite(D + "sicher.webp", np.round(aus * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90]); print(aus.shape)
