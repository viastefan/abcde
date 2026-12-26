#!/usr/bin/env python3
"""Erzeugt src/app/styles/app-farben.css: die Farben der Web-App wie in der iPhone- und Android-App
(AGENTS.md „Farben hell und dunkel", von Stefan am 26.12.2026 freigegeben).

Hell, am Handy: Grund #F7F7F7, Karten weiß mit Haarlinie #EBEBEB, Felder darin #F2F2F2, Schrift #141414 (26.12.2026, 12:33, neutral wie die iPhone-App). Quelle ist light.css; dort liegt die
Stufung umgekehrt (weißer Grund, graue Karten), hier wird jede Fläche übersetzt. Am Rechner gilt desk-hell.css.
Dunkel, überall: Grund #03060E, Karten #121B2E, Felder darin #1C2742, Blätter #101828 mit Karten #1E2940. Quelle sind
alle App-Stile mit einer fest gesetzten dunklen Fläche.
Gilt nur in der App-Hülle (.sb-page), nie auf der Website. Neu erzeugen: python3 scripts/app-farben.py
"""
import glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
quelle = open(ROOT + "/scripts/desk-hell.py", encoding="utf-8").read().split("def split(sel)")[0]
baustein = {"__file__": ROOT + "/scripts/desk-hell.py"}
exec(compile(quelle, "desk-hell.py", "exec"), baustein)
rules, FILES = baustein["rules"], [f for f in baustein["FILES"] if not f.endswith("app-farben.css")]

HELL = "html:not(.dark):has(.sb-page):not(#m1):not(#m2)"
DUNKEL = "html.dark:has(.sb-page):not(#m1):not(#m2)"
out = ["/* Erzeugt von scripts/app-farben.py. Nicht von Hand ändern. */"]

def klammer(sel):
    i = sel.index(":is(") + 4; k, d = i, 1
    while d: d += {"(": 1, ")": -1}.get(sel[k], 0); k += 1
    return sel[i:k - 1]
KARTEN = next(klammer(sel) for sel, body, _ in rules(open(ROOT + "/src/app/styles/light.css", encoding="utf-8").read()) if ":is(.dc," in sel and "--color-fill" in body)
KARTEN = re.sub(r"\s+", " ", KARTEN)

# ── Hell, Handy ─────────────────────────────────────────────────────────────────────────────────
STUFE = {"#ffffff": "#f7f7f7", "#fdfdfc": "#ffffff", "#fbfaf8": "#f2f2f2", "#faf8f6": "#ebebeb", "#fbf9f7": "#f2f2f2"}
def hell(wert): return re.sub(r"#[0-9a-fA-F]{6}\b", lambda m: STUFE.get(m.group(0).lower(), m.group(0)), wert)

out.append("@media (max-width: 1023.98px) {")
for sel, body, ctx in rules(open(ROOT + "/src/app/styles/light.css", encoding="utf-8").read()):
    if ".auth-stage.au-root" in sel or ".auth-stage .lm-stage" in sel or sel.startswith("html:not(.dark) .site-scope"): continue
    neu = hell(body).strip()
    if ".sheet-surface" in sel and ":is(.os-services" not in sel:
        # Blätter umgekehrt: Grund weiß, Karten darin hellgrau.
        neu = body.replace("#ffffff", "#FFF").replace("#fdfdfc", "#f5f5f5").replace("#FFF", "#ffffff").strip()
    if neu == body.strip(): continue
    sel = re.sub(r"html:not\(\.dark\):root", HELL, sel)
    if "!important" not in neu and "--" not in neu: neu = re.sub(r"(background(?:-color)?:[^;]+)", r"\1 !important", neu)
    out.append("  " + sel + " { " + re.sub(r"\s+", " ", neu) + " }")
out.append("  " + HELL + " body { background: #f7f7f7; }")
# Haarlinie um weiße Karten auf dem Grund, nicht um Karten in Karten und nicht in Fenstern.
FENSTER = ':is(.sheet-surface, .sheet-surface-paper, [role="dialog"])'
out.append("  " + HELL + " :is(" + KARTEN + "):not(:is(" + KARTEN + ") *):not(" + FENSTER + " *) { box-shadow: 0 0 0 1px rgb(0 0 0 / .035); }")
out.append("}")

# Schrift neutral statt Marine, auf jeder Breite.
out.append(HELL + " { --color-ink: #141414; --color-inkfix: #141414; --color-accent: #141414; --color-primary: #141414; --color-soft: #666666; --color-secondary: #666666; --color-faint: #8a8a8a; }")

# ── Dunkel ──────────────────────────────────────────────────────────────────────────────────────
out += [
    DUNKEL + " { --color-paper: #03060e; --color-ink: #f1f3f8; --color-soft: #b3bacc; --color-faint: #8a93a8; --color-fill: #121b2e; --color-line: #1c2742; --color-divider: #18223a;"
    " --color-primary-soft: #18223a; --color-primary-faint: #121b2e; --color-secondary-soft: #1c2742; --pg-card: #121b2e; --page-card: #121b2e; --page-field: #18223a; --area-surface: #121b2e; --task-card: #121b2e; }",
    DUNKEL + " body { background: #03060e; }",
    DUNKEL + " :is(" + KARTEN + ") { --color-fill: #1c2742; --page-field: #1c2742; --area-surface: #1c2742; --color-primary-faint: #1c2742; --color-primary-soft: #1c2742; }",
    DUNKEL + ' :is(.sheet-surface, .sheet-surface-paper, [role="dialog"]) { --color-paper: #101828; --color-fill: #1e2940; --pg-card: #1e2940; --page-card: #1e2940; --page-field: #1e2940; --area-surface: #1e2940; --task-card: #1e2940; }',
    DUNKEL + " .dc-card { --dc-surface: #18223a; }",
]
LASSEN = ("map-ground", "flaeche", "uz-app", "bk-root", "fs-mock", "tb-ring", "site-", "kif-logo", "inv-paper", ".avd")
BLATT = ("sheet-surface",)
BLATTKARTE = ("sheet-tile", "sheet-icon", "sheet-x")
GLAS = ("shift-glass", "detail-glass", "map-ctrl", "ct-field", "kc-box")
INNEN = ("cal2-row", "contract-row", "sd-tile", "bk-opt", "bk-day", "bk-time", "bk-field", "ophoto-input", "lv-opt", "pdf button", "pc-tick", "lm-btn", "ab-seg-b", "ivs-seg-b", "pcs-seg", "kc-bubble", "pc-thumb", "sheet-x")
def ton(sel):
    if any(x in sel for x in LASSEN): return None
    if any(x in sel for x in BLATT): return "#101828"
    if any(x in sel for x in BLATTKARTE): return "#1e2940"
    if any(x in sel for x in GLAS): return "#18223a"
    if any(x in sel for x in INNEN): return "#1c2742"
    return "#121b2e"
gesehen = set()
for f in FILES:
    for sel, body, ctx in rules(open(f, encoding="utf-8").read()):
        if ".dark" not in sel or "not(.dark)" in sel or ".site-scope" in sel or ".auth" in sel: continue
        m = re.search(r"background(?:-color)?\s*:\s*(#0[0-9a-f]{5})\s*(?:!important)?\s*(?:;|$)", body)
        t = m and ton(sel)
        if not t: continue
        ziel = re.sub(r"(?:html)?\.dark(?=[ .:])", DUNKEL, re.sub(r"\s+", " ", sel))
        zeile = ziel + " { background-color: " + t + " !important; }"
        if (zeile, ctx) in gesehen: continue
        gesehen.add((zeile, ctx))
        out.append((ctx.strip() + " { " + zeile + " }") if ctx.strip() else zeile)

# ── Keine schwarzen und keine weißen Tasten ─────────────────────────────────────────────────────
# Alles, was die Schriftfarbe als Fläche trägt (gewählte Kapsel, Haupttaste, Zähler), wird Graublau mit weißer Schrift.
# Gilt hell und dunkel, am Handy und am Rechner.
OHNE = ("::selection", ".cal-band", ".clock-card", ".fs-m", ".ki-", ".kip-", ".kih-", ".pc-", ".irc-", ".au-", ".site-", ".auth", ".tc-free", ".tile-blue", ".obj-seg-on")
def teile(sel):
    weg, d, cur = [], 0, ""
    for ch in sel:
        d += {"(": 1, "[": 1, ")": -1, "]": -1}.get(ch, 0)
        if ch == "," and d == 0: weg.append(cur.strip()); cur = ""
        else: cur += ch
    return weg + [cur.strip()]
blau, gesehen = [], set()
for f in FILES:
    for sel, body, ctx in rules(open(f, encoding="utf-8").read()):
        if ctx.strip() or not re.search(r"background(?:-color)?\s*:\s*(?:var\(--color-ink\)|#0a132a)\s*(?:!important)?\s*(?:;|$)", body): continue
        for t in teile(re.sub(r"\s+", " ", sel)):
            t = re.sub(r"^(?:html)?(?::not\(\.dark\)|\.dark)(?::root)? ", "", t)
            if any(x in t for x in OHNE) or t in gesehen: continue
            gesehen.add(t); blau.append(t)
blau += [f'[class~="{k}"]:not(.auth-stage *):not(.site-scope *)' for k in ("bg-ink", "bg-primary")] + [".hub-rail b"]
def tasten(pfx, einzug=""):
    out.append(einzug + ",\n".join(einzug + pfx + " " + t for t in blau).lstrip() + " { background-color: #5d7a98 !important; color: #fff !important; }")
    out.append(einzug + pfx + ' [class~="bg-ink"] :is(.text-white, [class*="text-white/"], .text-paper):not(.auth-stage *):not(.site-scope *) { color: #fff !important; }')
def schrift(pfx): out.append(pfx + ' :is(.inbox-tab[aria-selected="true"], [class~="bg-primary"] :is(.text-white, [class*="text-white/"])) { color: #fff !important; }')
schrift(HELL); tasten(HELL)
tasten(DUNKEL)
schrift(DUNKEL)

open(ROOT + "/src/app/styles/app-farben.css", "w", encoding="utf-8").write("\n".join(out) + "\n")
print("app-farben.css:", len(out), "Zeilen")
