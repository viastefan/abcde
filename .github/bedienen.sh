#!/bin/bash
# Installiert die App im Emulator, geht sie mit RundgangTest durch und holt Bilder und Fehler ab.
APP=de.stundello.app.debug
mkdir -p ergebnis
timeout 120 adb wait-for-device || { echo "Emulator weg"; exit 1; }
adb shell getprop ro.build.version.release; adb shell dumpsys webviewupdate | grep -i "current webview package"
for f in $(find apk -name '*.apk' ! -name '*smoke*'); do adb install -r -t "$f" || exit 1; done
timeout 60 adb wait-for-device || { echo "Emulator weg"; exit 1; }
adb logcat -G 8M; adb logcat -c
OK=0
SDK=$(adb shell getprop ro.build.version.sdk | tr -d "\r")
# Nacheinander anfangen, damit nicht alle zugleich einen Demo-Raum holen.
sleep $(( (SDK % 5) * 15 ))
for t in mitarbeiter leitung; do
  # Jeder Durchgang beginnt wie frisch installiert.
  adb shell pm clear $APP || { echo "Emulator weg"; OK=1; break; }
  # Ab Android 13 gilt die Sprache der App erst, wenn sie einmal lief.
  if [ "$SDK" -ge 33 ]; then
    adb shell am start -W -n $APP/de.schifta.app.MainActivity >/dev/null; sleep 8
    adb shell cmd locale set-app-locales $APP --user 0 --locales de-DE; sleep 5
    adb shell am force-stop $APP
  fi
  timeout 1100 adb shell am instrument -w -e class de.schifta.app.RundgangTest#$t $APP.test/androidx.test.runner.AndroidJUnitRunner | tee ergebnis/$t.txt
  # Der Grund steht als Anmerkung am Lauf, auch ohne Zugriff auf das Protokoll.
  grep -q "^OK (" ergebnis/$t.txt || { OK=1; echo "::error::$t: $(grep -E -m3 "Error|Exception|Failure" ergebnis/$t.txt | tr '\n' ' ' | cut -c1-600)"; }
  mkdir -p ergebnis/$t
  adb exec-out run-as $APP tar c -C files bilder 2>/dev/null | tar x -C ergebnis/$t || true
done
timeout 60 adb logcat -d > ergebnis/logcat.txt
echo "=== Abstürze"; grep -E "FATAL EXCEPTION|ANR in de.stundello|StrictMode policy violation" -A 14 ergebnis/logcat.txt | head -80
grep -q "Process: $APP" ergebnis/logcat.txt && OK=1
echo "=== Meldungen der Seiten"; grep -E "chromium.*(Uncaught|Error)" ergebnis/logcat.txt | cut -c1-260 | sort | uniq -c | sort -rn | head -20
echo "=== Kaltstart"; for i in 1 2 3; do timeout 20 adb shell am force-stop $APP || break; timeout 30 adb shell am start -W -n $APP/de.schifta.app.MainActivity | grep TotalTime; sleep 2; done
# Die verkleinerte Fassung (R8) startet, meldet sich in der Demo an und zeigt echte Daten.
if [ "$SDK" = 30 ]; then
  echo "=== Verkleinerte Fassung"; adb logcat -c
  adb install -r "$(find apk -name '*smoke*.apk')" && timeout 180 python3 .github/smoke.py || OK=1
  adb logcat -d | grep -E "FATAL EXCEPTION" -A 14 | head -30
fi
exit $OK
