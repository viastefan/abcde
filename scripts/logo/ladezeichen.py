"""Das S fürs Ladebild (Stefan, 26.12.2026, 12:06): flach, ganz leicht hellgrau und in den Grund eingelassen, statt weiß und gewölbt.
Oben innen ein Hauch Schatten, unten eine feine Lichtkante, mehr nicht. Hell auf F7F7F7, dunkel auf 03060F.
Aufruf im Ordner ios/Stundello: python3 ../../scripts/logo/ladezeichen.py"""
from PIL import Image
import numpy as np, cv2
a0 = np.array(Image.open('Assets.xcassets/StundelloS.imageset/hell.png').convert('RGBA'))[:, :, 3]

def make(h, pad, face, shade, light, depth):
    q = 3; H = h * q; W = round(a0.shape[1] * H / a0.shape[0]); P = pad * q
    a = np.pad(cv2.resize(a0, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, P)
    s = H * .012
    blur = lambda x, k: cv2.GaussianBlur(x, (0, 0), k)
    # Schatten der oberen Kante fällt nach innen, die Lichtkante liegt knapp unter der Form auf dem Grund.
    inner = np.clip(blur(1 - np.roll(a, int(s * 1.1), 0), s * 1.6), 0, 1) * a * depth
    rim = np.clip(np.roll(a, max(1, int(s * .55)), 0) - a, 0, 1)
    col = np.array(face, np.float32) * (1 - inner[..., None]) + np.array(shade, np.float32) * inner[..., None]
    oa = a + rim * light * (1 - a)
    rgb = (col * a[..., None] + 255. * (rim * light * (1 - a))[..., None]) / np.maximum(oa, 1e-4)[..., None]
    out = np.dstack([rgb, oa * 255]).clip(0, 255)
    return Image.fromarray(cv2.resize(out, (out.shape[1] // q, out.shape[0] // q), interpolation=cv2.INTER_AREA).round().astype(np.uint8), 'RGBA')

for s, h in ((2, 200), (3, 300)):
    make(h, h // 6, (228, 228, 230), (176, 177, 182), .95, .75).save(f'Assets.xcassets/LaunchLogo.imageset/hell@{s}x.png')
    make(h, h // 6, (27, 36, 58), (6, 10, 22), .10, .8).save(f'Assets.xcassets/LaunchLogo.imageset/dunkel@{s}x.png')
