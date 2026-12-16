#!/bin/bash
# Installiert die App im Emulator, geht sie mit RundgangTest durch und holt Bilder und Fehler ab.
mkdir -p ergebnis
for f in $(find apk -name '*.apk'); do adb install -r -t "$f" || exit 1; done
adb logcat -c
adb shell am instrument -w -r de.schifta.app.debug.test/androidx.test.runner.AndroidJUnitRunner | tee ergebnis/test.txt
adb pull /sdcard/Android/data/de.schifta.app.debug/files/bilder ergebnis/ || true
adb logcat -d > ergebnis/logcat.txt
echo "=== Abstürze"; grep -E "FATAL EXCEPTION|ANR in de.schifta|Force finishing" -A 14 ergebnis/logcat.txt | head -80
echo "=== Geschwindigkeit"; adb shell dumpsys gfxinfo de.schifta.app.debug | grep -E "Total frames|Janky|percentile" | head -8
! grep -qE "^FAILURES|shortMsg=|INSTRUMENTATION_FAILED|FATAL EXCEPTION" ergebnis/test.txt && grep -q "^OK (" ergebnis/test.txt && ! grep -q "Process: de.schifta.app" ergebnis/logcat.txt
