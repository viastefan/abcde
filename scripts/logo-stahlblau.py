#!/usr/bin/env python3
"""Logo-Zeichen und kleine Symbole von Graublau auf Stahlblau (Stefan, 26.12.2026). Helligkeit und Form bleiben, nur der Ton ändert sich."""
import numpy as np, colorsys, sys
from PIL import Image
def um(ein, aus, satt=1.95, hell=.97, bis=.5):
    a = np.asarray(Image.open(ein).convert("RGBA")).astype(np.float32) / 255; r, g, b, al = [a[..., i] for i in range(4)]
    mx, mn = a[..., :3].max(-1), a[..., :3].min(-1); l = (mx + mn) / 2; d = mx - mn
    s = np.where(d > 0, d / np.maximum(1 - np.abs(2 * l - 1), 1e-4), 0); m = (b >= r) & (b >= g) & (s > .1) & (s < bis) & (l > .2)
    S = np.clip(s * satt, 0, .55); L = l * hell; c = (1 - np.abs(2 * L - 1)) * S; h = 216 / 60; x = c * (1 - abs(h % 2 - 1)); k = L - c / 2
    neu = np.stack([k, x + k, c + k], -1); a[..., :3] = np.where(m[..., None], neu, a[..., :3])
    Image.fromarray((a * 255).round().clip(0, 255).astype(np.uint8)).save(aus, optimize=True); print(aus, round(float((m & (al > .1)).sum() / max(1, (al > .1).sum())), 2))
if __name__ == "__main__": um(sys.argv[1], sys.argv[2], *map(float, sys.argv[3:]))
