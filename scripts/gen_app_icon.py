#!/usr/bin/env python3
"""
App-Icon KORREKTUR (Stefan, 13.12.2026, 05:02 Uhr): Das Icon aus der
letzten Runde war "nur eine Kugel" — es nutzte die perfekte, statische
Fibonacci-Kugel aus Logo.tsx. Das echte Stundello-Zeichen ist aber die
IRIS aus src/components/Iris.tsx: eine lebendige Punkte-Wolke, die sich
staendig VERFORMT (Wellen ueber die Oberflaeche, Atem, Drall in den
Denk-Zustaenden) — organisch und asymmetrisch, nie eine perfekte Kugel.

Dieses Skript portiert die Zeichen-Mathematik von Iris.tsx (drawDots)
1:1 nach Python und friert EINEN charakteristischen verformten Moment
ein: Zustand "reasoning" (Drall aktiv), t = 5.55 s, Phase 0.
Vermessen: Die Silhouette dieses Moments weicht ~14-20 % vom Kreis ab
(Wellen-Harmonische H2+H3 = 14,8 %, Huell-RMS 14,0 %); die alte
Logo-Kugel lag bei 0 %. Virtuelle Iris-Groesse 34 wie im App-Header
-> 228 Punkte, exakt die Punktzahl/Proportion der echten Iris.

Farb-Historie des Hintergrunds (Stefans Korrekturen):
  v36: Hellblau — Rand #8AAFF6, Mitte #ABC7FB        -> VERWORFEN
  v37: Rand #7EA6F4, Mitte #9FBEF9 (minimal dunkler) -> VERWORFEN
  v38: Rand #729DF2, Mitte #93B5F7 (noch eine Stufe) -> VERWORFEN
       (die ganze helle Blau-Richtung wirkte zu schwach/zu "boese"
       im Wechsel der Ansagen; Stefan, 13.12.2026, 05:18 Uhr:
       "Das sieht Kacke aus")
  v39: Tiefes Smaragd-Gruen — Rand #065C42, Mitte #0D8562
       (B-Reserve: #0A7454/#149E74)                   -> VERWORFEN
       (Stefan, 13.12.2026, 05:23 Uhr: "Das Gruen gefaellt mir
       nicht, und auch kein Gradient-Hintergrund, und moderner")
  v40: RICHTUNGSWECHSEL (Stefan, 13.12.2026, 05:23 Uhr):
       FLACHER Grund — KEIN Verlauf/Gradient mehr, EINE satte
       Flaeche. Modernes, weiches TIEFES ANTHRAZIT #25272D (fast
       schwarz, aber weich — NICHT der Fehler des allerersten
       Icons: das war #101216 mit Ton-in-Ton-Punkten, also
       unsichtbar; hier steht die weisse Iris mit maximalem
       Kontrast darauf).
         Variante A: Anthrazit #25272D + Iris in WEISS
           (hinten neutrales Hellgrau statt Lavendel/Mint —
           Farbstiche wirken auf Anthrazit schmutzig).
         Variante B (damals nur Nachweis-Bild): die UMKEHRUNG —
           Flaeche Marken-Creme #F4F3EE + Iris in dunkler Tinte
           #171410 (hinten warmes Mittelgrau).
  v41: Zwischenstand OHNE Icon-Aenderung (Parallel-Zusammen-
       fuehrung des zweiten Claude, SW v41).
  v42: VARIANTE B WIRD DAS APP-ICON (Stefan, 13.12.2026,
       05:27 Uhr: "Nimm das Weise Icon als App Icon" — mit
       "weiss" ist die helle Creme-Fassung B gemeint).
       FLACHE Marken-Creme #F4F3EE + Iris in dunkler Tinte
       #171410 (hinten warmes Mittelgrau #857E74), Schattenwurf
       in warmem Grau, feine Kontur #C9C2B2. -> ERSETZT durch v43
  v43: KORREKTUR / DESERT-FASSUNG (Stefan, 13.12.2026,
       05:29 Uhr — ersetzt die Creme/Tinte-Vorgabe vollstaendig):
       Moderner, HELLER, WARM-SANDIGER GRUENER Hintergrund —
       helles Wuesten-/Salbei-Gruen #C8D3AE, warm und sandig
       im Ton (Desert-Palette), FLACH ohne Verlauf. Darauf die
       Iris in einer DESERT-FARBE: warmes Terrakotta/Sandbraun,
       vorne sattes Terrakotta #A44A24, hinten helles Sandbraun
       #CE9A72 — satt genug fuer klare Lesbarkeit bis 48 px.
       Schattenwurf in warmem Sand; feine Kontur eine Stufe
       tieferes Salbei #A9B78E (Abgrenzung auf hellen Wallpapers).
       Die Creme-Fassung (v42) und Anthrazit (v40) sind damit
       abgeloest; Anthrazit bleibt Code-Reserve (--proof-a).
       -> ERSETZT durch v44
  v44: GIFTGRUEN + DUNKELGRUENE 3D-IRIS (Stefan, 13.12.2026,
       05:34 Uhr: "Das Gruen viel giftiger, wie das Apple-Gruen
       auf der Website, und dann Logo in passend dunkelgruen,
       also dunkler dazu, 3D" — Freigabe zum Ausfuehren nach
       Sicherheits-Check erteilt 05:35 Uhr):
       Grund FLACH Apple-Systemgruen #34C759, KEIN Verlauf.
       Darauf die Iris in DUNKELGRUEN mit 3D-Tiefenstaffelung:
       vorne sattes Dunkelgruen #0E5A2C, hinten helleres
       Dunkelgruen #267A40, Schattenwurf in Tiefgruen #083D1E,
       feine Kontur #219E47. Die Desert-Fassung (v43) ist damit
       abgeloest; Anthrazit bleibt Code-Reserve (--proof-a).
       -> ERSETZT durch v45
  v45: VORBILD DOKTORABC (Stefan, 13.12.2026, 05:41-05:42 Uhr:
       "Das Gruen sieht Kacke aus, mach doch einfach ein modernes
       geiles Grund-Logo in Weiss — wie das Gruen hier unten",
       mit DoktorABC-Screenshot als Referenz):
       Grund = das freundliche, satte Gruen der DoktorABC-Kachel,
       Farbe aus Stefans Screenshot ABGEGRIFFEN und als weicher
       Verlauf gebaut (oben tieferes Gruen #50A95C, unten
       frischeres, leicht gelblicheres Gruen #72B649) — dieser
       Verlauf ist fuer das Icon AUSDRUECKLICH gewuenscht und
       ersetzt hier die sonstige Flach-Regel.
       Symbol = die Iris als GRUND-LOGO in REINEM WEISS, mutig
       verdichtet: Punkte deutlich verdickt (BOLD_DOT_MUL x1,6
       zzgl. DOT_BOOST — getestet: weniger Punkte erzeugten
       Streifen/Blob, die Verdichtung laeuft ueber die Dicke),
       volle Deckkraft, FLACH ohne Schattenwurf und ohne
       Kontur-Linie — starke Silhouette wie das DoktorABC-
       Zeichen, kein feines Punkte-Rauschen, bis 32 px klar
       als weisser Punkte-Ball lesbar. Die verformte reasoning-
       Form (t = 5,55) bleibt die Basis. Die Giftgruen-Fassung
       (v44) ist damit abgeloest; Anthrazit bleibt Code-Reserve
       (--proof-a).
  v46: PUNKTE WIEDER DUENNER (Stefan, 13.12.2026, 05:46 Uhr:
       "Hier sind jetzt die Punkte zu dick?"):
       Einzige Aenderung gegenueber v45: die Punkt-Dicke geht
       von der v45-Verdickung (BOLD_DOT_MUL x1,6 zzgl. DOT_BOOST
       x1,15 = effektiv x1,84) zurueck auf eine nur LEICHTE
       Verstaerkung (BOLD_DOT_MUL x1,05 zzgl. DOT_BOOST x1,15 =
       effektiv x1,21 — etwa das Niveau der v44-Fassung x1,15,
       minimal darueber). Ergebnis: klar erkennbare EINZELNE
       Punkte mit sichtbarer Luft dazwischen — die Iris atmet
       wieder, statt als dichter Klecks zu wirken. Deckkraft
       bleibt volles Weiss (ALPHA_FLOOR 1,0). Der Hintergrund
       bleibt auf Stefans ausdrueckliche Ergaenzung (05:46 Uhr)
       PRAKTISCH UNVERAENDERT: der DoktorABC-Gruen-Verlauf
       #50A95C -> #72B649 aus v45, keine neue Farb-Idee.
       (SW-Version dieser Runde: v47 — v46 war durch die
       Parallel-Zusammenfuehrung des zweiten Claude bereits
       als SW-Stand vergeben.)
  v47: WENIGER PUNKTE — WIE DAS LOGO IN DER APP (Stefan,
       13.12.2026, 05:53 Uhr: "Noch weniger Punkte halt, wie
       das Logo in der App"):
       Das Icon traegt ab jetzt NICHT mehr den eingefrorenen
       Animations-Frame der Iris (228 Punkte, reasoning-Form),
       sondern EXAKT das statische App-Logo: die IrisMark aus
       src/components/Logo.tsx (irisCircles) — 140 Punkte,
       ruhige Fibonacci-Kugel (yaw 0,55, pitch 0,42), Punkt-
       Radien 1,15 + f*1,25 bei Huell-Radius 40, lockere
       Verteilung mit Luft. Die Geometrie ist 1:1 aus Logo.tsx
       portiert (logo_frame() unten) — kein neues Muster.
       Farbe unveraendert: volles Weiss (volle Deckkraft,
       flach) auf dem DoktorABC-Gruen-Verlauf #50A95C ->
       #72B649 aus v45/v46. DOT_BOOST steht dafuer auf 1,0 —
       die Punkt-Proportionen sind exakt die des App-Logos.
       (SW-Version dieser Runde: v48 — v47 war durch die
       Icon-Runde v46 bereits als SW-Stand vergeben.)
Darauf die Iris — bis v46 fuer das Icon gegenueber Iris.tsx
VEREINFACHT UND VERSTAERKT (Stefan: "besser einfach", in kleinster
Home-Screen-Groesse auf einen Blick lesbar): Punkte groesser
(DOT_BOOST), deckender (Alpha-Boden statt verwaschener Transparenz);
die FORM (verformte reasoning-Iris) bleibt exakt die echte.
Seit v45 gilt die Verdichtung oben; seit v46 ist die Dicke
wieder auf eine leichte Verstaerkung zurueckgefahren (s. Kopf).
Seit v47 ist die Basis das statische App-Logo (s. oben).

Erzeugt:
  public/favicon.svg, public/icons/icon-any.svg,
  public/icons/icon-maskable.svg (Wolke auf 86 % = Safe-Zone),
  public/icons/icon-192.png, icon-512.png, icon-maskable-512.png,
  public/icons/apple-touch-icon.png (180),
  public/favicon-16/32/48.png, public/favicon.ico (16/32/48),
  ios/Stundello/Assets.xcassets/AppIcon.appiconset/icon-1024.png
  (das native iOS-Icon trug noch das alte dunkle Design — gleichgezogen).
Aufruf: python3 scripts/gen_app_icon.py
"""
import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"

# --- Der eingefrorene Iris-Moment (s. Kopf) -------------------------------
STATE = "reasoning"
T = 5.55
PHASE = 0.0
SIZE = 34.0  # virtuelle Iris-Groesse wie im App-Header

# TARGETS aus Iris.tsx (nur die zeichnenden Werte)
TARGETS = {
    "idle": dict(spread=0.12, bright=0.78, scale=0.94, pulse=0.00),
    "thinking": dict(spread=0.20, bright=0.92, scale=1.00, pulse=0.04),
    "analyzing": dict(spread=0.19, bright=0.82, scale=0.94, pulse=0.03),
    "reasoning": dict(spread=0.27, bright=1.00, scale=0.98, pulse=0.09),
    "generating": dict(spread=0.15, bright=0.90, scale=1.00, pulse=0.03),
}
THINKING = {"thinking", "analyzing", "reasoning", "generating"}

# Hintergrund v45 (LIVE): DoktorABC-Gruen als weicher Verlauf,
# Farben aus Stefans Referenz-Screenshot abgegriffen (s. Kopf):
# oben tieferes Gruen, unten frischeres, leicht gelblicheres Gruen.
BG_TOP = (37, 69, 211)          # #2545D3 oben (Stundello-Primaer)
BG_BOTTOM = (61, 104, 236)      # #3D68EC unten (eine Spur heller)
# v48 (13.12.2026): Regel „kein Gruen“ — Verlauf im Stundello-Blau statt Gruen.
BG_FLAT_A = (37, 39, 45)        # A: #25272D weiches Tief-Anthrazit
SHADOW = (8, 61, 30)            # (v45 ungenutzt — Symbol ist FLACH)
SHADOW_A = (10, 10, 12)         # A: weiches Fast-Schwarz (Schattenwurf)
SHADOW_ON = False               # v45: kein Schattenwurf (Vorbild ist flach)

# Punkt-Farben v45 (LIVE): REINES WEISS, vorne wie hinten —
# das Grund-Logo steht als eine klare weisse Marke (s. Kopf).
DOT_FRONT = (255, 255, 255)
DOT_BACK = (255, 255, 255)
# Punkt-Farben A (Reserve): vorne reines Weiss, hinten neutrales
# Hellgrau (kein Farbstich — s. Kopf).
DOT_FRONT_A = (255, 255, 255)
DOT_BACK_A = (199, 201, 209)

# Feine Kontur: v45 KEINE (das Vorbild hat keine Innen-Linie).
EDGE_LINE = None

# Icon-Vereinfachung: Punkte etwas groesser + deckender (s. Kopf).
# v47: DOT_BOOST = 1,0 — die Punkt-Proportionen sind EXAKT die des
# App-Logos (Logo.tsx), keine nachtraegliche Vergroesserung mehr.
DOT_BOOST = 1.0
ALPHA_FLOOR = 1.0  # v45: volle Deckkraft — eine satte weisse Marke

# v45-Bold-Verdichtung (s. Kopf): deutlich dickere Punkte,
# volle Deckkraft — die Verdichtung laeuft ueber die Dicke.
# v46: Dicke wieder zurueckgefahren (s. Kopf) — der Multiplikator
# unten ist dafuer der einzige Regler.
# v47: ungenutzt — FRAME ist jetzt das App-Logo (logo_frame()).
BOLD_DOT_MUL = 1.05     # v46: nur noch minimale Verstaerkung (s. Kopf)


def lattice(n):
    """Fibonacci-Gitter wie Iris.tsx (lattice)."""
    golden = math.pi * (3 - math.sqrt(5))
    out = []
    for k in range(n):
        y = 1 - (k / max(1, n - 1)) * 2
        r = math.sqrt(max(0.0, 1 - y * y))
        th = golden * k
        out.append((math.cos(th) * r, y, math.sin(th) * r))
    return out


def iris_frame(state=STATE, t=T, phase=PHASE, size=SIZE, count=None):
    """Ein Standbild der echten Iris — 1:1-Port von drawDots (Iris.tsx).

    Rueckgabe: Liste (x, y, d, alpha, front) in Iris-Koordinaten,
    Mitte = (0,0); d = Punktdurchmesser, front = Tiefe 0..1.
    count: optionale Punktzahl-Ueberschreibung (Reserve).
    """
    p = TARGETS[state]
    if count is None:
        count = int(min(900, max(150, size * size * 0.085 + 130)))
    pts = lattice(count)
    radius = size * 0.46 * p["scale"] * 0.9
    flat = 0.0
    twist = 1.0 if state in THINKING else 0.0
    yaw = phase * 1.5
    pitch = 0.32 + 0.62 * flat
    cyaw, syaw = math.cos(yaw), math.sin(yaw)
    cp, sp2 = math.cos(pitch), math.sin(pitch)
    breath = (0.025 + p["pulse"]) * math.sin(t * 1.0)
    swell = 0.7 + p["spread"] * 2.2
    focal = radius * 5.6
    near = radius * 0.75
    unit = max(0.62, radius / 44)
    out = []
    for (x0, y0, z0) in pts:
        wave = (0.1 * math.sin(x0 * 2.3 + t * 0.55)
                * math.sin(y0 * 2.9 - t * 0.45 + 1.3)
                * math.sin(z0 * 2.1 + t * 0.65 + 0.5))
        ripple = 0.018 * math.sin(x0 * 5.1 - t * 0.8 + y0 * 3.7)
        r = radius * (1 + (wave + ripple) * swell + breath) * (1 + 0.14 * flat)
        tw = twist * y0 * 1.1 * math.sin(t * 0.7)
        px0 = x0 * math.cos(tw) - z0 * math.sin(tw)
        pz0 = x0 * math.sin(tw) + z0 * math.cos(tw)
        x = (px0 * cyaw - pz0 * syaw) * r
        zr = (px0 * syaw + pz0 * cyaw) * r
        yr = y0 * r * (1 - 0.8 * flat)
        y = yr * cp - zr * sp2
        z = yr * sp2 + zr * cp
        sc = focal / (focal - z)
        front = min(1.0, max(0.0, (z / radius + 1) / 2))
        blur = min(1.0, max(0.0, abs(z - near) / (radius * 1.5)))
        d = unit * (0.55 + 0.38 * front) * sc + blur * blur * unit * 0.5
        alpha = ((0.14 + 0.86 * front * front) * (1 - blur * 0.3)) / (1 + blur * blur * 0.9) * p["bright"]
        # Sichtbarkeits-Anhebung, Nicht-Grau-Zweig aus Iris.tsx
        alpha = min(1.0, alpha * 1.55 + 0.16)
        d = d * 1.5 + 0.4
        out.append((x * sc, y * sc, d, alpha, front))
    return out


def _bolden(frame, mul):
    """v45: Punkte verdicken und auf volle Deckkraft setzen."""
    return [(x, y, d * mul, 1.0, f) for (x, y, d, a, f) in frame]


def logo_frame():
    """Das statische App-Logo 1:1 aus Logo.tsx (irisCircles / IrisMark).

    140 Punkte, Fibonacci-Kugel im Ruhezustand: yaw 0,55, pitch 0,42;
    Positionen x1*40 / -y2*40 (100er-Box, Mitte 0/0), Punkt-Radius
    1,15 + f*1,25 (hier als Durchmesser d zurueckgegeben).
    Rueckgabe wie iris_frame: (x, y, d, alpha, front); alpha = 1,0 —
    die Icon-Fassung steht seit v45 in voller Deckkraft (die
    Logo-eigene Opazitaet 0,55 + f*0,45 gilt nur fuer die farbige
    App-Darstellung auf hellem Grund, nicht fuers Icon).
    """
    n = 140
    golden = math.pi * (3 - math.sqrt(5))
    yaw, pitch = 0.55, 0.42
    cyaw, syaw = math.cos(yaw), math.sin(yaw)
    cpit, spit = math.cos(pitch), math.sin(pitch)
    out = []
    for i in range(n):
        y = 1 - (i / max(1, n - 1)) * 2
        r = math.sqrt(max(0.0, 1 - y * y))
        th = golden * i
        x = math.cos(th) * r
        z = math.sin(th) * r
        x1 = x * cyaw + z * syaw
        z1 = -x * syaw + z * cyaw
        y2 = y * cpit - z1 * spit
        z2 = y * spit + z1 * cpit
        f = (z2 + 1) / 2
        out.append((x1 * 40, -y2 * 40, 2 * (1.15 + f * 1.25), 1.0, f))
    return out


# v47: Das Icon IST das App-Logo (Logo.tsx) — nicht mehr der
# eingefrorene Animations-Frame (bis v46: _bolden(iris_frame(), ...)).
FRAME = logo_frame()
ENV = max(math.hypot(x, y) + d / 2 for (x, y, d, a, f) in FRAME)


def dot_rgba(front, alpha):
    """Ton 'weiss', Icon-Fassung: Tiefe in 24 Stufen wie dotColor() in
    Iris.tsx, aber mit Alpha-Boden — kein verwaschenes Verblassen, damit
    das Zeichen auch klein klar lesbar bleibt."""
    fq = round(front * 24) / 24
    r = round(DOT_BACK[0] + (DOT_FRONT[0] - DOT_BACK[0]) * fq)
    g = round(DOT_BACK[1] + (DOT_FRONT[1] - DOT_BACK[1]) * fq)
    b = round(DOT_BACK[2] + (DOT_FRONT[2] - DOT_BACK[2]) * fq)
    a = ALPHA_FLOOR + (1 - ALPHA_FLOOR) * min(1.0, alpha)
    return (r, g, b, int(255 * a))


def bg_image(S):
    """Hintergrund v45: weicher Vertikal-Verlauf DoktorABC-Gruen,
    oben BG_TOP (tiefer) -> unten BG_BOTTOM (frisch, gelblicher)."""
    strip = Image.new("RGBA", (1, S))
    px = strip.load()
    for yy in range(S):
        t = yy / max(1, S - 1)
        px[0, yy] = tuple(round(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t)
                          for i in range(3)) + (255,)
    return strip.resize((S, S))


def render(size, fill=0.80):
    """Full-Bleed-Icon (OS maskiert selbst); fill = Huell-Anteil der Breite."""
    ss = 3
    S = size * ss
    k = (S * fill / 2) / ENV
    img = bg_image(S)
    cx = cy = S / 2
    if SHADOW_ON:
        # Weicher Schatten der vorderen Punkte (3D-Anmutung) —
        # v45 AUS: das DoktorABC-Vorbild ist flach (s. Kopf).
        sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        for (x, y, d, a, f) in FRAME:
            if f > 0.45:
                al = int(70 * (f - 0.45) / 0.55 * a)
                r = d / 2 * k * DOT_BOOST
                sd.ellipse([cx + x * k + 0.012 * S - r, cy + y * k + 0.02 * S - r,
                            cx + x * k + 0.012 * S + r, cy + y * k + 0.02 * S + r],
                           fill=SHADOW + (al,))
        sh = sh.filter(ImageFilter.GaussianBlur(0.012 * S))
        img = Image.alpha_composite(img, sh)
    dr = ImageDraw.Draw(img)
    for (x, y, d, a, f) in sorted(FRAME, key=lambda p: p[4]):
        r = d / 2 * k * DOT_BOOST
        dr.ellipse([cx + x * k - r, cy + y * k - r, cx + x * k + r, cy + y * k + r],
                   fill=dot_rgba(f, a))
    if EDGE_LINE is not None:
        # Feine Kontur knapp innenliegend (v42-v44; v45: keine).
        inset = max(1, round(S * 0.009))
        lw = max(1, round(S * 0.0035))
        dr.rectangle([inset, inset, S - 1 - inset, S - 1 - inset],
                     outline=EDGE_LINE + (255,), width=lw)
    return img.resize((size, size), Image.LANCZOS).convert("RGB")


def svg(fill=0.80, rounded=True):
    """Dieselbe Iris-Wolke als Vektor (100er-ViewBox)."""
    k = (fill * 50) / ENV
    circles = []
    for (x, y, d, a, f) in FRAME:
        r_, g_, b_, a_ = dot_rgba(f, a)
        circles.append(
            f'<circle cx="{50 + x * k:.2f}" cy="{50 + y * k:.2f}" r="{d / 2 * k * DOT_BOOST:.2f}" '
            f'fill="rgb({r_},{g_},{b_})" fill-opacity="{a_ / 255:.2f}"/>'
        )
    rx = ' rx="22"' if rounded else ""
    top = "#%02x%02x%02x" % BG_TOP
    bot = "#%02x%02x%02x" % BG_BOTTOM
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n'
        '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{top}"/>'
        f'<stop offset="1" stop-color="{bot}"/>'
        '</linearGradient></defs>\n'
        f'<rect x="0" y="0" width="100" height="100"{rx} fill="url(#g)"/>\n'
        + "\n".join(circles)
        + "\n</svg>\n"
    )


def write_ico(path, images):
    """Minimaler ICO-Writer (PNG-codierte Eintraege)."""
    entries, data = [], b""
    offset = 6 + 16 * len(images)
    for size, blob in images:
        entries.append(
            struct.pack("<BBBBHHII", size if size < 256 else 0, size if size < 256 else 0,
                        0, 0, 1, 32, len(blob), offset)
        )
        data += blob
        offset += len(blob)
    head = struct.pack("<HHH", 0, 1, len(images))
    path.write_bytes(head + b"".join(entries) + data)


def main():
    import io
    import sys

    # Nur Nachweis-Bild der Reserve-Variante A: python3 gen_app_icon.py
    # --proof-a <pfad.png>  (schreibt NICHTS ins Repo)
    if len(sys.argv) == 3 and sys.argv[1] == "--proof-a":
        globals()["BG_TOP"] = BG_FLAT_A
        globals()["BG_BOTTOM"] = BG_FLAT_A
        globals()["DOT_FRONT"] = DOT_FRONT_A
        globals()["DOT_BACK"] = DOT_BACK_A
        globals()["SHADOW"] = SHADOW_A
        globals()["SHADOW_ON"] = True
        globals()["ALPHA_FLOOR"] = 0.45
        render(512).save(sys.argv[2])
        print("OK: Nachweis-Bild Reserve-Variante A erzeugt (Anthrazit + Weiss).")
        return

    (PUB / "icons").mkdir(exist_ok=True)
    render(192).save(PUB / "icons" / "icon-192.png")
    render(512).save(PUB / "icons" / "icon-512.png")
    render(512, fill=0.80 * 0.86).save(PUB / "icons" / "icon-maskable-512.png")
    render(180).save(PUB / "icons" / "apple-touch-icon.png")
    ico_imgs = []
    for s in (16, 32, 48):
        p = PUB / f"favicon-{s}.png"
        render(s).save(p)
        buf = io.BytesIO()
        render(s).save(buf, format="PNG")
        ico_imgs.append((s, buf.getvalue()))
    write_ico(PUB / "favicon.ico", ico_imgs)
    (PUB / "favicon.svg").write_text(svg())
    (PUB / "icons" / "icon-any.svg").write_text(svg())
    (PUB / "icons" / "icon-maskable.svg").write_text(svg(fill=0.80 * 0.86))
    ios_icon = ROOT / "ios" / "Stundello" / "Assets.xcassets" / "AppIcon.appiconset" / "icon-1024.png"
    if ios_icon.parent.exists():
        render(1024).save(ios_icon)
    print("OK: Icons erzeugt (v47: das App-Logo aus Logo.tsx als Icon — 140 Punkte statt 228, ruhige Fibonacci-Kugel yaw 0,55/pitch 0,42, Punkt-Radien exakt 1,15 + f*1,25, DOT_BOOST 1,0; volles Weiss, volle Deckkraft, flach auf dem unveraenderten DoktorABC-Gruen-Verlauf #50A95C -> #72B649, keine Kontur).")


if __name__ == "__main__":
    main()
