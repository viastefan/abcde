"""Startet die verkleinerte Fassung im Emulator, tippt sich in die Demo und prüft, ob echte Daten ankommen."""
import re
import subprocess
import sys
import time


def adb(*a):
    return subprocess.run(["adb", "shell", *a], capture_output=True, text=True, timeout=40).stdout


def seen():
    adb("uiautomator", "dump", "/sdcard/d.xml")
    return re.findall(r'text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', adb("cat", "/sdcard/d.xml"))


def tap(words, wait=40):
    end = time.time() + wait
    while time.time() < end:
        for t, x1, y1, x2, y2 in seen():
            if t in words:
                time.sleep(1.2)
                adb("input", "tap", str((int(x1) + int(x2)) // 2), str((int(y1) + int(y2)) // 2))
                return True
        time.sleep(1)
    return False


adb("am", "start", "-n", "de.stundello.app.smoke/de.schifta.app.MainActivity")
time.sleep(6)
ok = tap(["View demo", "Demo ansehen"])
time.sleep(2)
ok = ok and tap(["View as employee", "Als Mitarbeiter ansehen"])
end = time.time() + 60
texts = []
while ok and time.time() < end:
    texts = [t for t, *_ in seen() if t]
    # Der Firmenname steht nicht mehr auf „Heute": echte Daten erkennt man an den Objekten der Demo.
    if any(w in t for t in texts for w in ("Demo Reinigung", "Büro am Stadtpark", "Praxis Dr. Sommer", "Kita Sonnenhof")):
        print("Läuft:", texts[:14])
        sys.exit(0)
    time.sleep(2)
print("::error::Verkleinerte Fassung zeigt keine Daten:", texts[:20])
sys.exit(1)
