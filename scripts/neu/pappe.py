"""Pappe für alle Container (Stefan, 31.12.2026: "überall so Papier mäßig"): Korn, Fasern und feine Wolken als durchsichtiges Bild, kachelt nahtlos, passt auf jede Farbe.
Aufruf: python3 scripts/neu/pappe.py  ->  public/media/gemalt/pappe.webp (540 x 540, liegt mit 300 px, siehe --pappe in neu.module.css)"""
import numpy as np
from PIL import Image
S = 540; rng = np.random.default_rng(11)
def weich(a, r):
    f = np.fft.fftfreq(S); return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (f[:, None] ** 2 + f[None] ** 2))))
def relief(a): g = np.roll(a, -1, 0) - np.roll(a, 1, 0) + np.roll(a, -1, 1) - np.roll(a, 1, 1); return g / g.std()
rausch = lambda: rng.normal(size=(S, S))
faser = np.zeros((S, S))
for _ in range(560):
    a, l, px, py, k = rng.uniform(0, 6.3), rng.integers(14, 60), rng.uniform(0, S), rng.uniform(0, S), rng.uniform(-.045, .045)
    t = np.arange(l * 2) / 2; w = a + k * t
    faser[(py + np.cumsum(np.sin(w)) / 2).astype(int) % S, (px + np.cumsum(np.cos(w)) / 2).astype(int) % S] += rng.choice([-1, .7])
faser = weich(faser, .9); wolke = weich(rausch(), 34); wolke /= wolke.std()
p = 2.0 * relief(weich(rausch(), 1.2)) + 1.0 * relief(weich(rausch(), 4)) + .8 * wolke + 9 * faser
aus = np.zeros((S, S, 4)); aus[..., :3] = np.where(p[..., None] < 0, [38, 48, 84], [255, 255, 255]); aus[..., 3] = np.clip(np.abs(p) * np.where(p < 0, 1.15, 3.2), 0, 60)
# auf 400 px verkleinert (gezeigt wird sie mit 300), dreimal nebeneinander gelegt, damit die Kanten weiter aneinander passen: halb so schwer (Stefan, 31.12.2026: Ladezeit)
Image.fromarray(np.tile(aus.astype("uint8"), (3, 3, 1)), "RGBA").resize((1200, 1200), Image.LANCZOS).crop((400, 400, 800, 800)).save("public/media/gemalt/pappe.webp", quality=1, alpha_quality=12, method=6)
