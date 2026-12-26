#!/usr/bin/env python3
"""Stahlblau → Hellblau #4B9BF0 in Bildern und Filmen (Stefan, 27.12.2026: „Hellblau überall").
Eine Farbtabelle für beides: python3 scripts/hellblau-bilder.py bild <datei…>   |   film <ein> <aus> [crf]
Nur einmal je Datei laufen lassen; Hellblau selbst bleibt unverändert."""
import subprocess, sys, tempfile
import numpy as np
from PIL import Image

def stufe(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def um(rgb, satt=.2):
    """rgb: (..., 3) in 0..1"""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn; l = (mx + mn) / 2
    s = np.where(d > 0, d / np.maximum(1 - np.abs(2 * l - 1), 1e-4), 0)
    h = np.where(d > 0, np.where(mx == b, 240 + 60 * (r - g) / np.maximum(d, 1e-5), np.where(mx == g, 120 + 60 * (b - r) / np.maximum(d, 1e-5), 0)), 0)
    # Nur Stahlblau: Farbton 206 bis 226, gedämpft; echtes Hellblau (Sättigung über .75) ist schon richtig.
    w = stufe(h, 203, 209) * (1 - stufe(h, 224, 232)) * stufe(s, satt, satt + .16) * (1 - stufe(s, .66, .78)) * stufe(l, .16, .3) * stufe(d, .012, .035)
    l2 = np.where(l < .465, l * (.618 / .465), .618 + (l - .465) * (.382 / .535)); s2 = np.where(l < .75, .845, .9)
    c = (1 - np.abs(2 * l2 - 1)) * s2; hh = 210.9 / 60; x = c * (1 - abs(hh % 2 - 1)); m = l2 - c / 2
    return rgb * (1 - w[..., None]) + np.stack([m, x + m, c + m], -1) * w[..., None]

def wuerfel(n=65):
    a = np.linspace(0, 1, n); b, g, r = np.meshgrid(a, a, a, indexing="ij")
    t = um(np.stack([r, g, b], -1)).reshape(-1, 3)
    f = tempfile.NamedTemporaryFile("w", suffix=".cube", delete=False)
    f.write(f"LUT_3D_SIZE {n}\n" + "\n".join("%.5f %.5f %.5f" % tuple(v) for v in t)); f.close(); return f.name

if __name__ == "__main__":
    art, rest = sys.argv[1], sys.argv[2:]
    if art == "film":
        ein, aus = rest[:2]; crf = rest[2] if len(rest) > 2 else "21"
        codec = ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", crf, "-row-mt", "1", "-cpu-used", "3", "-c:a", "copy"] if aus.endswith("webm") else ["-c:v", "libx264", "-preset", "medium", "-crf", crf, "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-c:a", "copy"]
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", ein, "-vf", f"lut3d=file={wuerfel()}:interp=tetrahedral", *codec, aus], check=True)
    else:
        for p in rest:
            i = Image.open(p); icc = i.info.get("icc_profile"); al = i.convert("RGBA"); a = np.asarray(al).astype(np.float32) / 255
            n = a.copy(); n[..., :3] = um(a[..., :3])
            o = Image.fromarray((n * 255).round().clip(0, 255).astype(np.uint8)); o = o if i.mode in ("RGBA", "LA", "P") else o.convert("RGB")
            k = {"quality": 90} if p.endswith(("webp", "jpg")) else {}
            if icc: k["icc_profile"] = icc
            o.save(p, **k); print(p)
