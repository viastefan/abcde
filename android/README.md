# Stundello für Android

Native Android-App (Kotlin, Jetpack Compose). Sie spricht dieselbe HTTP-API wie die Web-App
(`https://www.schifta.de`). Schicht, Aufgaben, Plan, Chat und Eingang sind nativ, alle weiteren Bereiche
kommen eingebettet aus der Web-App (`ui/web/`), damit sie immer auf demselben Stand sind.

## Voraussetzungen

- Android Studio (Ladybug oder neuer) mit Android SDK 36
- JDK 17 oder 21 (das mitgelieferte JDK von Android Studio reicht)

## Öffnen und starten

1. Android Studio: **File → Open** und den Ordner `android/` wählen (nicht das ganze Repository).
2. Beim ersten Öffnen lädt Gradle die Abhängigkeiten; Android Studio legt `local.properties` mit dem SDK-Pfad an.
3. Gerät oder Emulator (ab Android 8.0, API 26) wählen und **Run** drücken.

Auf der Kommandozeile:

```bash
cd android
./gradlew assembleDebug          # Debug-APK: app/build/outputs/apk/debug/
./gradlew installDebug           # auf ein verbundenes Gerät
./gradlew bundleRelease          # AAB für Google Play (braucht keystore.properties, siehe STORE.md)
```

Anderer Server (zum Beispiel eine Vorschau):

```bash
./gradlew assembleDebug -PschiftaBaseUrl=https://meine-vorschau.vercel.app
```

Es wird nur `https` angenommen (Klartext ist in `network_security_config.xml` gesperrt).

## Ausprobieren ohne Konto

Auf der Startseite **Demo ansehen** wählen, dann „Als Mitarbeiter ansehen“ oder „Als Leitung ansehen“.

## Aufbau

```
app/src/main/kotlin/de/schifta/app/
  SchiftaApp.kt, MainActivity.kt   eine Activity, alles Weitere ist Compose
  core/                            ApiClient (OkHttp), Models, SessionStore (Cookie, verschlüsselt),
                                   Cache (zuerst der gemerkte Stand, dann frisch), Settings, LocationProvider
  ui/theme/                        Farben und Schrift (hell und dunkel, keine dynamischen Farben)
  ui/components/                   Tasten, Karten, Sheet, Listen-Gerüst
  ui/web/                          alle weiteren Bereiche (Areas.kt = Liste, WebArea.kt = Ansicht)
  ui/auth, home, tasks, plan, chat, inbox, times, admin, settings
app/src/main/res/                  Texte (de, en, pl, ru), Icon, XML-Regeln
tools/strings.py                   Quelle aller Texte; schreibt die vier strings.xml
tools/make-icon.py                 erzeugt das Icon-Zeichen aus dem iOS-Icon
STORE.md                           alles für Google Play
```

## Texte ändern

Nie eine `strings.xml` von Hand ändern. Text in `tools/strings.py` eintragen (alle vier Sprachen), dann:

```bash
python3 tools/strings.py
```

## Icon neu erzeugen

Wenn sich `ios/Schifta/Assets.xcassets/AppIcon.appiconset/icon-1024.png` ändert:

```bash
python3 tools/make-icon.py       # braucht Pillow; gibt icon_top / icon_bottom aus
```

Die zwei ausgegebenen Farben in `app/src/main/res/values/colors.xml` eintragen.

## Stand der Prüfung

Dieses Projekt wurde in einer Umgebung ohne Android SDK geschrieben. `./gradlew assembleDebug` lief dort
nicht (das Android-Gradle-Plugin ließ sich nicht laden). Der Kotlin-Code wurde ersatzweise gegen
Compose Multiplatform 1.7.3 und die Android-Plattformklassen typgeprüft und übersetzt; Ressourcen, Manifest,
R8 und das Verhalten auf einem Gerät sind ungeprüft. Einzelheiten stehen am Ende von `STORE.md`.
