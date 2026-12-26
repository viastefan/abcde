#!/usr/bin/env python3
"""Erzeugt src/app/styles/desk-hell.css: die helle Desktop-Oberfläche der Web-App (Stefan, 25.12.2026:
„Mach Buttons weiß, weniger Schatten, besser einfach alles").

Liest alle App-Stile, sammelt die Regeln, die eine dunkle Fläche mit heller Schrift setzen
(background: var(--color-ink) + color: var(--color-paper)), und schreibt dafür Überschreibungen:
Tasten weiß mit feiner Linie, Gewähltes im hellen Mint. Dazu Felder mit Linie statt getönter Fläche.
Gilt nur am Rechner (ab 1024 px), nur im hellen Modus, nur in der App-Hülle (.sb-page).
Neu erzeugen: python3 scripts/desk-hell.py
"""
import re, glob, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = [ROOT + "/src/app/globals.css"] + sorted(
    f for f in glob.glob(ROOT + "/src/app/styles/*.css")
    if os.path.basename(f) not in ("site-head.css", "site-mp.css", "site-motion.css", "light.css", "desk-hell.css"))
PFX = "html:not(.dark):has(.sb-page):not(#d1):not(#d2)"

def rules(css, ctx=""):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    i, n, out = 0, len(css), []
    while i < n:
        j = css.find("{", i)
        if j < 0: break
        pre = css[i:j].strip()
        d, k = 1, j + 1
        while k < n and d:
            d += css[k] == "{"; d -= css[k] == "}"; k += 1
        body = css[j + 1:k - 1]
        if pre.startswith("@media") or pre.startswith("@supports") or pre.startswith("@layer"):
            out += rules(body, ctx + " " + pre)
        elif not pre.startswith("@"):
            out.append((pre, body, ctx))
        i = k
    return out

def split(sel):
    parts, d, cur = [], 0, ""
    for ch in sel:
        if ch in "([": d += 1
        if ch in ")]": d -= 1
        if ch == "," and d == 0: parts.append(cur.strip()); cur = ""
        else: cur += ch
    if cur.strip(): parts.append(cur.strip())
    return parts

def scoped(sel, pfx=None):
    pfx = pfx or PFX
    m = re.match(r"^(html|:root)((?:[.:#\[][^\s>+~]*)?)", sel)
    if m:
        rest = sel[m.end():]
        extra = m.group(2) if m.group(1) == "html" else ""
        return pfx + extra + rest
    return pfx + " " + sel

BG = re.compile(r"background(?:-color)?\s*:\s*var\(--color-(?:ink|primary)\)")
FG = re.compile(r"(?<![-\w])color\s*:\s*(?:var\(--color-paper\)|#fff(?:fff)?\b|white\b)")
FILL = re.compile(r"background(?:-color)?\s*:\s*(?:var\(--color-fill\)|rgba?\(0,\s*0,\s*0,\s*0?\.0[3-7]\))")
STATE = re.compile(r"\[aria-(?:pressed|selected|current|checked)|\.is-(?:on|active|sel|cur|open|now)\b|\.active\b|:checked|\.on\b")
SKIP = re.compile(r"\.dark|\.site-|::|:before|:after|\.s2b|\.gr-|\.au-|\.unf\b|\.lp-|\.bn\b|\.ps-|\.kt-|\.fs\b|\.kon-|\.bga-|\.blog|\.tg-|:disabled")

btn, sel_bg, sel_fg, ind, field = [], [], [], [], []
for f in FILES:
    for pre, body, ctx in rules(open(f).read()):
        if "prefers-color-scheme: dark" in ctx: continue
        bg, fg, fill = BG.search(body), FG.search(body), FILL.search(body)
        for s in split(pre):
            if SKIP.search(s): continue
            st = STATE.search(s)
            if bg and fg: (sel_bg if st else btn).append(s)
            elif bg and not fg: ind.append(s)
            elif fg and st and not bg: sel_fg.append(s)
            if fill and re.search(r"outline\s*:\s*(?:none|0)", body) and not st: field.append(s)

def uniq(a):
    seen, out = set(), []
    for s in a:
        if s not in seen: seen.add(s); out.append(s)
    return out
btn, sel_bg, sel_fg, ind, field = map(uniq, (btn, sel_bg, sel_fg, ind, field))

# Nicht alles Dunkle ist eine Taste: Bilder bleiben, Marken und eigene Sprechblasen werden Mint, nur echte Tasten weiß.
LAST = lambda s: re.split(r"[\s>+~]+", s.strip())[-1]
MEDIA = re.compile(r"^(?:img|svg|video)\b|-av\b")
TASTE = re.compile(r"^(?:button|a)\b|-(?:go|send|btn|add|main|save|cta|end|new|invadd|addbtn|finish|do|ready)\b|\.is-(?:main|stop|resume|plus|new|ready)\b|\.se-in|\.tc-btn")
drop = lambda a: [s for s in a if not MEDIA.search(LAST(s)) and ":hover" not in s]
btn, sel_bg, sel_fg, ind, field = map(drop, (btn, sel_bg, sel_fg, ind, field))
marks = [s for s in btn if not (TASTE.search(LAST(s)) or re.search(r"button\b", s))]
btn = [s for s in btn if s not in marks] + [s for s in ind if TASTE.search(LAST(s))]
ind = [s for s in ind if s not in btn]
sel_bg += marks
field = [s for s in field if s != ".agr-ask textarea"]

# Flächen aus light.css umdrehen: dort ist der Grund weiß und die Karten sind getönt (#fafafa).
# Hier ist der Grund hellgrau, die Karten sind weiß mit feiner Linie, Flächen in einer Karte hellgrau.
surf = ""
for pre, body, ctx in rules(open(ROOT + "/src/app/styles/light.css").read()):
    if ".site-scope.site-scope" in pre or ".auth-stage" in pre.split(":not(")[0] or not pre.startswith("html:not(.dark):root"): continue
    b = " ".join(body.split())
    sels = [PFX + s.strip()[len("html:not(.dark):root"):] for s in split(pre)]
    head = ",\n".join("  " + s for s in sels)
    if "--lift: #ffffff" in b and "> *" in pre:
        surf += head + " { --color-fill: #f2f2f2; --lift: #fafafa; --page-field: #fafafa; --area-surface: #fafafa; }\n"
    elif "--lift: #fdfdfc" in b and "dialog" in pre:
        surf += head + " { --color-fill: #f2f2f2; --lift: #fafafa; --page-field: #fafafa; --area-surface: #fafafa; }\n"
    elif b.startswith("background") and "#fdfdfc" in b:
        if ".sheet-surface :is" in pre: surf += head + " { background-color: #fafafa !important; }\n"
        else: surf += head + " { background-color: #ffffff !important; box-shadow: 0 0 0 1px rgb(0 0 0 / .035) !important; }\n"

def block(sels, body, pfx=None):
    return ",\n".join("  " + scoped(s, pfx) for s in sels) + " {\n    " + body + "\n  }\n" if sels else ""

# Neues Markensystem der Website (Stefan, 26.12.2026): Haupttasten im hellen Blau mit weißer Schrift, auf jeder
# Breite, hell wie dunkel. Gewähltes bleibt, wie die App es zeichnet (Marine mit heller Schrift, wie die Reiter der Website).
ALL = "html:has(.sb-page):not(#d1):not(#d2)"
B = "background: #5d7a98 !important; background-image: none !important; color: #fff !important; box-shadow: none !important;"
F = "box-shadow: inset 0 0 0 1.5px #0a132a !important;"
out = '''/* ERZEUGT von scripts/desk-hell.py, nicht von Hand ändern.
   Tasten der App im neuen Blau der Website (26.12.2026), auf jeder Breite. Darunter die helle Oberfläche am Rechner
   (ab 1024 px, nur hell, nur App-Hülle): weiße Karten auf neutralem hellem Grund, feine Linie statt Schatten. */
%(btn)s%(ALL)s :is(button, a, [role="button"], label).bg-ink.text-paper,
%(ALL)s :is(button, a, [role="button"], label).bg-primary.text-white,
%(ALL)s :is(button, a, [role="button"], label).bg-ink.text-white {
  %(B)s
}
%(ALL)s :is(.dc-card .dc-go, .dc-card .dc-btns button.is-main) { %(B)s }
%(ALL)s .agr-ask button { %(B)s }
@media (min-width: 1024px) {
  /* Flächen: weiße Karten auf neutralem hellem Grund, feine Linie statt Schatten. */
  %(P)s { --pg-card: #ffffff; --pg-shadow: 0 0 0 1px rgb(0 0 0 / .035); --color-fill: #f2f2f2; --color-line: #ebebeb; --color-divider: #f0f0f0;
    --color-primary-faint: #ffffff; --color-primary-soft: #f2f2f2; --color-secondary-soft: #f2f2f2; --color-field: #f2f2f2;
    --lift: #ffffff; --page-card: #ffffff; --page-field: #ffffff; --area-surface: #ffffff; }
%(surf)s
  %(P)s body, %(P)s .sb-page { background: #f7f7f7 !important; }
  /* Weniger Schatten: eine feine Linie statt weicher Wolken. */
  %(P)s .shadow-pop, %(P)s .shadow-sm, %(P)s .shadow-md, %(P)s .shadow-lg { box-shadow: 0 0 0 1px rgb(0 0 0 / .035) !important; }
  %(P)s .dc { box-shadow: 0 0 0 1px rgb(0 0 0 / .035); }
  /* Schichtkarte: ruhige Fläche ohne Verlauf; Schilder in ruhigem Grau. */
  %(P)s .dc-card { background-image: none !important; background-color: #fafafa !important; }
  %(P)s .dc-pill { background: #f2f2f2 !important; color: #141414 !important; }
  /* Vertrag schicken: Vorlagen und Nebentasten weiß mit Linie, der KI-Kasten ruhig. */
  %(P)s .agr-tpl button, %(P)s .agr-do button:not(.is-main):not(.is-red) { height: 40px; padding: 0 15px; font-size: 15px; font-weight: 500; background: #fff !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .13) !important; }
  %(P)s .agr-ask { background: #fafafa !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .08); }
  /* Felder: weiß mit feiner Linie statt getönter Fläche, dunkler Rand beim Schreiben (nie blau). */
%(field)s  %(P)s :is(input, textarea, select):is(.mat-row, [class*="bg-fill"]) {
    background: #fff !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14) !important;
  }
%(focus)s  %(P)s :is(input, textarea, select):is(.mat-row, [class*="bg-fill"]):focus {
    %(F)s
  }
  /* Fenster: ruhiger Titel. */
  %(P)s .sheet-title-up { font-size: 23px !important; line-height: 1.2 !important; letter-spacing: -.02em !important; }
  /* Tasten am Rechner nie hoch (Stefan, 26.12.2026: „die Buttons am Desktop nicht so groß"): höchstens 46 px, Schrift 15 px. */
%(klein)s  %(P)s :is(.dc-card .dc-go, .dc-card .dc-btns button.is-main, .agr-ask button) { min-height: 0 !important; max-height: 46px !important; font-size: 15px !important; }
}
''' % dict(P=PFX, ALL=ALL, B=B, F=F, surf=surf,
    klein=block(btn, "min-height: 0 !important; max-height: 46px !important; font-size: 15px !important;") if btn else "",
    btn=block(btn, B, ALL).replace("\n  ", "\n").replace("  html", "html", 1) if btn else "",
    field=block(field, "background: #fff !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14) !important;"),
    focus=block([s + ":focus" for s in field], F))
open(ROOT + "/src/app/styles/desk-hell.css", "w").write(out)
print("Tasten", len(btn), "| gewählt (bleibt wie in der App)", len(sel_bg), "| Felder", len(field), "| Bytes", len(out))
if os.environ.get("ZEIG"):
    for name, a in (("TASTEN", btn), ("GEWAEHLT", sel_bg), ("FELDER", field)):
        print("\n" + name); print("\n".join(x[:110] for x in a[: int(os.environ["ZEIG"])]))
