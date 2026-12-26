#!/usr/bin/env python3
"""Erzeugt src/app/styles/laufweite.css: eine Laufweiten-Staffel für die ganze Web-App (Stefan, 26.12.2026:
„Schrift komplett stimmig machen").

Die App-Stile setzen die Laufweite je Bauteil von Hand, von -.01em bis -.057em. Mit den leichteren
Schriftstärken wirkten die sehr engen Zeilen gequetscht, und kleine Texte standen enger als große.
Dieses Skript liest alle App-Stile und schreibt Überschreibungen nach einer Staffel, die nur von der
Schriftgröße abhängt:

    ab 26 px  -.04em      20 bis 25 px  -.034em      16 bis 19 px  -.024em
    13.5 bis 15 px  -.016em      darunter  -.008em

Es lockert nur (nie enger als vorher), Sperrungen und 0 bleiben, wie sie sind. Steht die Größe nicht in
derselben Regel, gilt nur die Obergrenze -.034em. Gilt in der App-Hülle (.sb-page), auf jeder Breite.
Neu erzeugen: python3 scripts/laufweite.py
"""
import re, glob, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = ROOT + "/src/app/styles/laufweite.css"
FILES = [ROOT + "/src/app/globals.css"] + sorted(
    f for f in glob.glob(ROOT + "/src/app/styles/*.css")
    if os.path.basename(f) not in ("site-head.css", "site-mp.css", "site-motion.css", "desk-hell.css", "laufweite.css"))
PFX = "html:has(.sb-page):not(#l1):not(#l2)"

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
        extra = m.group(2) if m.group(1) == "html" else ""
        return PFX + extra + sel[m.end():]
    return PFX + " " + sel

LS = re.compile(r"letter-spacing\s*:\s*(-?(?:\d*\.)?\d+)em\s*(!important)?")
FS = re.compile(r"(?<![-\w])font-size\s*:\s*((?:\d*\.)?\d+)px")
SKIP = re.compile(r"\.site-|\.au-|\.lp-|\.blog|\.bn\b|\.kon-|\.mpn-|\.sbn-|\.s2b|\.gr-|\.ps-|\.kt-|\.fs\b|\.bga-|\.tg-|\.wis-art|\.docs-")

def target(size):
    # Enger (Stefan, 26.12.2026, 10:26: „überall zu viel letter spacing").
    if size is None: return -0.034
    if size >= 26: return -0.04
    if size >= 20: return -0.034
    if size >= 16: return -0.024
    if size >= 13.5: return -0.016
    return -0.008

def fmt(v):
    return "0" if abs(v) < 1e-9 else (("%.3f" % v).rstrip("0").rstrip(".") + "em").replace("-0.", "-.")

groups = {}
for f in FILES:
    for pre, body, ctx in rules(open(f, encoding="utf-8").read()):
        m = LS.search(body)
        if not m: continue
        cur = float(m.group(1))
        if cur >= -0.012: continue
        fs = FS.search(body)
        want = target(float(fs.group(1)) if fs else None)
        if cur >= want - 0.004: continue
        sels = [s for s in split(pre) if not SKIP.search(s)]
        if not sels: continue
        key = (ctx.strip(), fmt(want), bool(m.group(2)))
        groups.setdefault(key, [])
        for s in sels:
            x = scoped(s)
            if x not in groups[key]: groups[key].append(x)

out = ["/* ERZEUGT von scripts/laufweite.py. Nicht von Hand ändern, Skript neu laufen lassen. */"]
n = 0
for (ctx, want, imp), sels in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1])):
    rule = ",\n".join(sels) + " { letter-spacing: " + want + (" !important" if imp else "") + "; }"
    n += len(sels)
    if ctx:
        for part in re.findall(r"@(?:media|supports|layer)[^@]*", ctx): rule = part.strip() + " {\n" + rule + "\n}"
    out.append(rule)
out.append(PFX + " body { letter-spacing: -.016em; }")
open(OUT, "w", encoding="utf-8").write("\n".join(out) + "\n")
print(n, "Selektoren in", len(groups), "Gruppen")
