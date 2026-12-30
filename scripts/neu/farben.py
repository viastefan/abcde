"""Färbt das Blau der App-Bilder in Nellos Farben um (nur für /neu, die Originale bleiben). python3 scripts/neu/farben.py [wand|bilder|film]
Weiß bleibt weiß, hellblaue Flächen werden zart, kräftiges Blau wird kräftig. Die Farbe wandert schräg über das Bild: Grün, Orange, Rosa."""
import subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

P = Path("public/media"); Z = P / "neu/app"; Z.mkdir(parents=True, exist_ok=True)
STOPS = np.array([[62, 184, 52], [246, 150, 24], [238, 104, 172]], np.float32)

def tabelle():
    """Je Farbe (6 Bit je Kanal): Anteil Farbe, Helligkeit des Grunds, Tiefe der Farbe."""
    g = (np.arange(64, dtype=np.float32) + .5) / 64
    r, gr, b = np.meshgrid(g, g, g, indexing="ij")
    hi, lo = np.maximum(np.maximum(r, gr), b), np.minimum(np.minimum(r, gr), b)
    d = np.maximum(hi - lo, 1e-4)
    ton = np.where(hi == b, 240 + 60 * (r - gr) / d, np.where(hi == gr, 120 + 60 * (b - r) / d, 0))
    blau = np.clip((ton - 190) / 8, 0, 1) * np.clip((246 - ton) / 10, 0, 1) * np.clip((d - .035) / .05, 0, 1)
    satt = np.clip(d / np.maximum(hi, .05) / .69, 0, 1.15)
    return blau, satt, hi
BLAU, SATT, HELL = (np.float32(x) for x in tabelle())

def farbband(h, w, weite=1.):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    s = (x / w * .75 + y / h * .25) * weite
    s = 1 - np.abs((s % 2) - 1)
    i = np.clip(s * 2, 0, 1.9999); k = i.astype(int); f = np.clip((i - k)[..., None] * 3 - 1, 0, 1); f = f * f * (3 - 2 * f)  # kurze Übergänge, sonst wird es oliv
    return STOPS[k] * (1 - f) + STOPS[k + 1] * f

def um(a, band):
    q = a >> 2; i = (q[..., 0], q[..., 1], q[..., 2])
    bl, sa, he = BLAU[i][..., None], SATT[i][..., None], HELL[i][..., None]
    ziel = np.minimum(255, he * (255 * np.maximum(1 - sa, 0) + band * 1.05 * sa))
    return np.uint8(np.clip(a * (1 - bl) + ziel * bl, 0, 255))

def bild(auftrag):
    von, nach, weite = auftrag
    im = Image.open(von); alpha = im.getchannel("A") if im.mode == "RGBA" else None
    a = np.asarray(im.convert("RGB")); out = Image.fromarray(um(a, farbband(*a.shape[:2], weite)))
    if alpha: out.putalpha(alpha)
    out.save(nach, quality=88, method=6)

def stueck(auftrag):
    n, ab, dauer = auftrag; w, h = 1280, 800
    rein = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(ab), "-t", str(dauer), "-i", P / "buehne/schicht.mp4", "-vf", "fps=30", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    raus = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", "30", "-i", "-", "-c:v", "libx264", "-threads", "1", "-crf", "21", "-preset", "medium", "-pix_fmt", "yuv420p", f"/tmp/film{n}.mp4"], stdin=subprocess.PIPE)
    band = farbband(h, w)
    while len(b := rein.stdout.read(w * h * 3)) == w * h * 3: raus.stdin.write(um(np.frombuffer(b, np.uint8).reshape(h, w, 3), band).tobytes())
    raus.stdin.close(); raus.wait()

if __name__ == "__main__":
    was = sys.argv[1:] or ["wand", "bilder", "film"]; auf = []
    if "wand" in was: auf.append((P / "neu/wand-roh.webp", P / "neu/wand.webp", 5.))
    if "bilder" in was:
        auf += [(P / f"buehne/{n}.webp", Z / f"{n}.webp", 1.) for n in ("schicht-poster", "plan", "team", "objekte")]
        auf += [(P / f"handy/{n}.webp", Z / f"handy-{n}.webp", 1.) for n in ("heute", "plan", "team", "objekte")]
    with ProcessPoolExecutor(3) as p:
        list(p.map(bild, auf))
        if "film" in was:
            list(p.map(stueck, [(i, i * 3.6, 3.6) for i in range(3)]))
            Path("/tmp/filme.txt").write_text("".join(f"file '/tmp/film{i}.mp4'\n" for i in range(3)))
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", "/tmp/filme.txt", "-c", "copy", "-movflags", "+faststart", Z / "schicht.mp4"], check=True)
