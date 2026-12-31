#!/bin/bash
# Installiert den Testbau im Emulator und lässt KlickTest jede Taste antippen. Bilder und Listen landen in klick/.
APP=de.stundello.app.debug
mkdir -p klick
adb wait-for-device
for f in $(find android/app/build/outputs/apk -name '*.apk' ! -name '*smoke*'); do adb install -r -t "$f" || exit 1; done
adb logcat -G 8M; adb logcat -c
for t in leitung mitarbeit; do
  adb shell pm clear $APP
  adb shell am start -W -n $APP/de.schifta.app.MainActivity >/dev/null; sleep 6
  adb shell cmd locale set-app-locales $APP --user 0 --locales de-DE; sleep 3; adb shell am force-stop $APP
  timeout $(( MINUTEN * 60 + 420 )) adb shell am instrument -w -e minuten "$MINUTEN" -e class de.schifta.app.KlickTest#$t $APP.test/androidx.test.runner.AndroidJUnitRunner | tee klick/lauf-$t.txt | tail -5
  adb exec-out run-as $APP tar c -C files klick 2>/dev/null | tar x -C . || true
done
adb logcat -d | grep -E "FATAL EXCEPTION|ANR in de.stundello" -A 25 | head -300 > klick/abstuerze.txt
adb logcat -d | grep -E "chromium.*(Uncaught|Error)" | cut -c1-260 | sort | uniq -c | sort -rn | head -40 > klick/seiten-meldungen.txt
exit 0
