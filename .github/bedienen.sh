#!/bin/bash
# Installiert die App im Emulator, geht sie mit RundgangTest durch und holt Bilder und Fehler ab.
APP=de.schifta.app.debug
mkdir -p ergebnis
timeout 120 adb wait-for-device || { echo "Emulator weg"; exit 1; }
adb shell getprop ro.build.version.release; adb shell dumpsys webviewupdate | grep -i "current webview package"
for f in $(find apk -name '*.apk'); do adb install -r -t "$f" || exit 1; done
timeout 60 adb wait-for-device || { echo "Emulator weg"; exit 1; }
adb logcat -G 8M; adb logcat -c
OK=0
# Nacheinander anfangen, damit nicht alle zugleich einen Demo-Raum holen.
sleep $(( ($(adb shell getprop ro.build.version.sdk | tr -d "\r") % 5) * 15 ))
for t in mitarbeiter leitung; do
  # Jeder Durchgang beginnt wie frisch installiert.
  adb shell pm clear $APP
  adb shell am instrument -w -e class de.schifta.app.RundgangTest#$t $APP.test/androidx.test.runner.AndroidJUnitRunner | tee ergebnis/$t.txt
  grep -q "^OK (" ergebnis/$t.txt || OK=1
  mkdir -p ergebnis/$t
  adb exec-out run-as $APP tar c -C files bilder 2>/dev/null | tar x -C ergebnis/$t || true
done
adb logcat -d > ergebnis/logcat.txt
echo "=== Abstürze"; grep -E "FATAL EXCEPTION|ANR in de.schifta|StrictMode policy violation" -A 14 ergebnis/logcat.txt | head -80
grep -q "Process: $APP" ergebnis/logcat.txt && OK=1
echo "=== Meldungen der Seiten"; grep -E "chromium.*(Uncaught|Error)" ergebnis/logcat.txt | cut -c1-260 | sort | uniq -c | sort -rn | head -20
echo "=== Kaltstart"; for i in 1 2 3; do adb shell am force-stop $APP; adb shell am start -W -n $APP/de.schifta.app.MainActivity | grep TotalTime; sleep 2; done
exit $OK
