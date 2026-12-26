"""Das weiße S fürs Ladebild auf Creme (Stefan, 26.12.2026, 10:51): aus der Form in StundelloS, weich gewölbt, mit Schatten.
Aufruf im Ordner ios/Stundello: python3 ../../scripts/logo/ladezeichen.py"""
from PIL import Image
import numpy as np, cv2
a0 = np.array(Image.open('Assets.xcassets/StundelloS.imageset/hell.png').convert('RGBA'))[:, :, 3]
def make(h, pad):
    H = h * 3; W = round(a0.shape[1] * H / a0.shape[0]); a = np.pad(cv2.resize(a0, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, pad * 3)
    d = cv2.distanceTransform((a > .5).astype(np.uint8), cv2.DIST_L2, 5); r = d.max() * .95
    z = cv2.GaussianBlur(np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1)) * r * .8, (0, 0), H * .016)
    gy, gx = np.gradient(z); n = np.dstack([-gx, -gy, np.ones_like(z)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-.4, -.6, .7]); L /= np.linalg.norm(L); k = np.clip((np.clip((n * L).sum(2), -1, 1) + .05) / .8, 0, 1)[..., None]
    col = np.array([186, 204, 223.]) * (1 - k) + 255 * k
    sh = cv2.GaussianBlur(np.roll(a, int(H * .035), 0), (0, 0), H * .045) * .26 + cv2.GaussianBlur(np.roll(a, int(H * .01), 0), (0, 0), H * .012) * .14
    oa = a + sh * (1 - a); rgb = (col * a[..., None] + np.array([64, 92, 124.]) * (sh * (1 - a))[..., None]) / np.maximum(oa, 1e-4)[..., None]
    out = np.dstack([rgb, oa * 255]).clip(0, 255)
    return Image.fromarray(cv2.resize(out, (out.shape[1] // 3, out.shape[0] // 3), interpolation=cv2.INTER_AREA).astype(np.uint8), 'RGBA')
for s, h in ((2, 224), (3, 336)): make(h, h // 6).save(f'Assets.xcassets/LaunchLogo.imageset/hell@{s}x.png')
