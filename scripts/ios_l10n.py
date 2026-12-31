"""iPhone-Texte in allen Sprachen ergänzen (de, en, pl, ru, ar, sq).

Aufruf aus dem Repo:
  python3 -c "import sys; sys.path.insert(0,'scripts'); from ios_l10n import add; add({'Deutsch': ('English','Polski','Русский')})"
Der deutsche Text ist der Schlüssel (so steht er in T("…")). Schon vorhandene Schlüssel bleiben unverändert.
"""
import os
import re
B = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ios", "Stundello") + os.sep

def add(K):
    # Arabisch und Albanisch (seit 30.12.2026): fünfter und sechster Wert im Tupel. Fehlen sie, steht dort vorerst Englisch.
    for n, l in enumerate(("de", "en", "pl", "ru", "ar", "sq")):
        f = B + f"{l}.lproj/Localizable.strings"
        t = open(f).read().rstrip("\n")
        # Ein nacktes " im Wert macht die ganze Datei unlesbar und der Bau scheitert.
        e = lambda s: re.sub(r'(?<!\\)"', r'\"', s)
        a = [f'"{k}" = "{e(k if n == 0 else (v[n - 1] if n - 1 < len(v) else v[0]))}";' for k, v in K.items() if f'"{k}" =' not in t]
        open(f, "w").write(t + "\n" + "".join(x + "\n" for x in a))
        print(l, len(a))
