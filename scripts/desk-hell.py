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

def scoped(sel):
    m = re.match(r"^(html|:root)((?:[.:#\[][^\s>+~]*)?)", sel)
    if m:
        rest = sel[m.end():]
        extra = m.group(2) if m.group(1) == "html" else ""
        return PFX + extra + rest
    return PFX + " " + sel

BG = re.compile(r"background(?:-color)?\s*:\s*var\(--color-(?:ink|primary)\)")
FG = re.compile(r"(?<![-\w])color\s*:\s*(?:var\(--color-paper\)|#fff(?:fff)?\b|white\b)")
FILL = re.compile(r"background(?:-color)?\s*:\s*(?:var\(--color-fill\)|rgba?\(0,\s*0,\s*0,\s*0?\.0[3-7]\))")
STATE = re.compile(r"\[aria-(?:pressed|selected|current|checked)|\.is-(?:on|active|sel|cur|open|now)\b|\.active\b|:checked|\.on\b")
SKIP = re.compile(r"\.dark|\.site-|::|:before|:after|\.s2b|\.gr-|\.au-|\.unf\b|\.lp-|\.bn\b|\.ps-|\.kt-|\.fs\b|\.kon-|\.bga-|\.blog|\.tg-|:disabled")

btn, sel_bg, sel_fg, ind, field = [], [], [], [], []
for f in FILES:
    for pre, body, ctx in rules(open(f).read()):
        if "max-width" in ctx or "prefers-color-scheme: dark" in ctx: continue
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
TASTE = re.compile(r"^(?:button|a)\b|-(?:go|send|btn|add|main|save|cta|end|new|invadd|addbtn|finish|do|ready)\b|\.is-(?:main|stop|resume|plus|new|ready)\b|\.se-in|\.clock-card|\.tc-btn")
drop = lambda a: [s for s in a if not MEDIA.search(LAST(s)) and ":hover" not in s]
btn, sel_bg, sel_fg, ind, field = map(drop, (btn, sel_bg, sel_fg, ind, field))
marks = [s for s in btn if not (TASTE.search(LAST(s)) or re.search(r"button\b", s))]
btn = [s for s in btn if s not in marks] + [s for s in ind if TASTE.search(LAST(s))]
ind = [s for s in ind if s not in btn]
sel_bg += marks
field = [s for s in field if s != ".agr-ask textarea"]

# Flächen aus light.css umdrehen: dort ist der Grund weiß und die Karten sind getönt (#f4f8fa).
# Hier ist der Grund hellgrau, die Karten sind weiß mit feiner Linie, Flächen in einer Karte hellgrau.
surf = ""
for pre, body, ctx in rules(open(ROOT + "/src/app/styles/light.css").read()):
    if ".site-scope.site-scope" in pre or ".auth-stage" in pre.split(":not(")[0] or not pre.startswith("html:not(.dark):root"): continue
    b = " ".join(body.split())
    sels = [PFX + s.strip()[len("html:not(.dark):root"):] for s in split(pre)]
    head = ",\n".join("  " + s for s in sels)
    if "--lift: #ffffff" in b and "> *" in pre:
        surf += head + " { --color-fill: #f1f1ef; --lift: #f6f6f4; --page-field: #f6f6f4; --area-surface: #f6f6f4; }\n"
    elif "--lift: #f4f8fa" in b and "dialog" in pre:
        surf += head + " { --color-fill: #f1f1ef; --lift: #f6f6f4; --page-field: #f6f6f4; --area-surface: #f6f6f4; }\n"
    elif b.startswith("background") and "#f4f8fa" in b:
        if ".sheet-surface :is" in pre: surf += head + " { background-color: #f6f6f4 !important; }\n"
        else: surf += head + " { background-color: #ffffff !important; box-shadow: 0 0 0 1px rgb(0 0 0 / .06) !important; }\n"

def block(sels, body):
    return ",\n".join("  " + scoped(s) for s in sels) + " {\n    " + body + "\n  }\n" if sels else ""

W = "background: #fff !important; background-image: none !important; color: var(--color-ink) !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14), 0 1px 2px rgb(0 0 0 / .05) !important;"
M = "background: #86e2c3 !important; background-image: none !important; color: #092b20 !important; box-shadow: none !important;"
out = '''/* ERZEUGT von scripts/desk-hell.py, nicht von Hand ändern. Stefan, 25.12.2026, 18:31:
   „Mach Buttons weiß, weniger Schatten, besser einfach alles". Nur Rechner (ab 1024 px), nur hell, nur App-Hülle. */
@media (min-width: 1024px) {
  /* Flächen: weiße Karten auf hellem, neutralem Grund, feine Linie statt Schatten. */
  %(P)s { --pg-card: #ffffff; --pg-shadow: 0 0 0 1px rgb(0 0 0 / .07); --color-fill: #f1f1ef; --color-line: #e7e7e4; --color-divider: #eeeeeb;
    --color-primary-faint: #ffffff; --color-primary-soft: #f1f1ef; --color-secondary-soft: #f1f1ef; --color-field: #f1f1ef;
    --lift: #ffffff; --page-card: #ffffff; --page-field: #ffffff; --area-surface: #ffffff; }
%(surf)s
  %(P)s body, %(P)s .sb-page { background: #f6f6f4 !important; }
  /* Weniger Schatten: eine feine Linie statt weicher Wolken. */
  %(P)s .shadow-pop, %(P)s .shadow-sm, %(P)s .shadow-md, %(P)s .shadow-lg { box-shadow: 0 0 0 1px rgb(0 0 0 / .07) !important; }
  %(P)s .dc { box-shadow: 0 0 0 1px rgb(0 0 0 / .06); }
  /* Schichtkarte: keine Tönung in Objektfarbe, ruhige Fläche; Schilder im hellen Mint. */
  %(P)s .dc-card { background-image: none !important; background-color: #f6f6f4 !important; }
  %(P)s .dc-pill { background: #dff5ec !important; color: #092b20 !important; }
  /* Vertrag schicken: Vorlagen und Nebentasten weiß mit Linie, der KI-Kasten neutral, seine Taste im hellen Mint. */
  %(P)s .agr-tpl button, %(P)s .agr-do button:not(.is-main):not(.is-red) { height: 40px; padding: 0 15px; font-size: 15px; font-weight: 500; background: #fff !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .13) !important; }
  %(P)s .agr-ask { background: #f6f6f4 !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .08); }
  %(P)s .agr-ask button { background: #86e2c3 !important; color: #092b20 !important; }
  /* Tasten: weiß mit feiner Linie, dunkle Schrift, kaum Schatten. */
%(btn)s  %(P)s :is(button, a, [role="button"], label).bg-ink.text-paper,
  %(P)s :is(button, a, [role="button"], label).bg-primary.text-white,
  %(P)s :is(button, a, [role="button"], label).bg-ink.text-white {
    %(W)s
  }
  /* Gewähltes (Reiter, Kapseln, Schieber): helles Mint mit dunkler Schrift. */
%(sel)s%(ind)s%(fg)s  /* Felder: weiß mit feiner Linie statt getönter Fläche, grüner Rand beim Schreiben. */
%(field)s  %(P)s :is(input, textarea, select):is(.mat-row, [class*="bg-fill"]) {
    background: #fff !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14) !important;
  }
%(focus)s  %(P)s :is(input, textarea, select):is(.mat-row, [class*="bg-fill"]):focus {
    box-shadow: inset 0 0 0 1.5px #0e9f6e, 0 0 0 3px rgb(14 159 110 / .14) !important;
  }
  /* Fenster: ruhiger Titel. */
  %(P)s .sheet-title-up { font-size: 23px !important; line-height: 1.2 !important; letter-spacing: -.02em !important; }
}
''' % dict(P=PFX, W=W, surf=surf,
    btn=block(btn, W), sel=block(sel_bg, M), ind=block(ind, "background: #86e2c3 !important; background-image: none !important;"),
    fg=block(sel_fg, "color: #092b20 !important;"),
    field=block(field, "background: #fff !important; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .14) !important;"),
    focus=block([s + ":focus" for s in field], "box-shadow: inset 0 0 0 1.5px #0e9f6e, 0 0 0 3px rgb(14 159 110 / .14) !important;"))
open(ROOT + "/src/app/styles/desk-hell.css", "w").write(out)
print("Tasten", len(btn), "| gewählt", len(sel_bg), "| Schieber", len(ind), "| Schrift gewählt", len(sel_fg), "| Felder", len(field), "| Bytes", len(out))
if os.environ.get("ZEIG"):
    for name, a in (("TASTEN", btn), ("GEWAEHLT", sel_bg), ("SCHIEBER", ind), ("SCHRIFT", sel_fg), ("FELDER", field)):
        print("\n" + name); print("\n".join(s[:110] for s in a[: int(os.environ["ZEIG"])]))
