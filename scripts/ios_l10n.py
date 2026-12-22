"""iPhone-Texte in allen vier Sprachen ergänzen (de, en, pl, ru).

Aufruf aus dem Repo:
  python3 -c "import sys; sys.path.insert(0,'scripts'); from ios_l10n import add; add({'Deutsch': ('English','Polski','Русский')})"
Der deutsche Text ist der Schlüssel (so steht er in T("…")). Schon vorhandene Schlüssel bleiben unverändert.
"""
import os
B = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "ios", "Stundello") + os.sep

def add(K):
    for n, l in enumerate(("de", "en", "pl", "ru")):
        f = B + f"{l}.lproj/Localizable.strings"
        t = open(f).read().rstrip("\n")
        a = [f'"{k}" = "{k if n == 0 else v[n - 1]}";' for k, v in K.items() if f'"{k}" =' not in t]
        open(f, "w").write(t + "\n" + "".join(x + "\n" for x in a))
        print(l, len(a))
