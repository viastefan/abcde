#!/usr/bin/env python3
"""Findet Klassen, die sich App und Website teilen (Stefan, 28.12.2026: Nellos `.nz` hat einen Abschnitt der Startseite zerquetscht).
Vor jedem Push laufen lassen, wenn neue CSS-Klassen dazukommen: python3 scripts/css-doppelt.py   Ausgabe leer = alles gut."""
import glob, re, sys, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
APP = [p for p in glob.glob('src/app/styles/*.css') if os.path.basename(p) in ('nello.css', 'desk-neu.css', 'desk-tag.css', 'schild.css')]
OK = {'rounded-card', 'sticky', 'truncate', 'text-soft', 'app', 'dark'}
site = {}
for f in glob.glob('src/components/site/**/*.tsx', recursive=True) + glob.glob('src/app/**/page.tsx', recursive=True) + ['src/components/SiteChrome.tsx', 'src/components/SiteNav.tsx']:
    for m in re.findall(r'className=(?:"([^"]+)"|\{`([^`]+)`\}|\{([^}]+)\})', open(f).read()):
        for w in re.findall(r'[a-zA-Z][\w-]+', ' '.join(m)): site.setdefault(w, f)
schlecht = 0
for p in APP:
    for k in sorted(set(re.findall(r'\.([a-zA-Z][\w-]+)', open(p).read()))):
        if k in site and k not in OK and not k.startswith('is-'): print(f'{p}: .{k} gibt es auch in {site[k]}'); schlecht = 1
sys.exit(schlecht)
