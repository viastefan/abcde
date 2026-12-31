# Tarife im App Store

Stand 31.12.2026. Auftrag von Stefan, 12:04: „dass man die dort im Chat gleich buchen könnte, so über den App Store, da eine Logik dahinter einbauen."

## Was fertig ist

- **App:** `ios/Stundello/Core/PlanShop.swift` kauft mit StoreKit 2. Tarif-Blatt (`Views/PlanBooking.swift`) und Nellos Chat (`Views/PlanChat.swift`) nutzen beide dieselbe Stelle.
- **Server:** `src/lib/appstore.ts` prüft den von Apple unterschriebenen Beleg selbst (Kette bis „Apple Root CA - G3", Unterschrift, App, Firma) und schaltet die Firma frei.
  - `POST /api/company/appstore`: Beleg aus der App.
  - `POST /api/billing/appstore`: Meldungen von Apple (verlängert, abgelaufen, erstattet).
- **Kein doppeltes Abo:** Läuft schon eines über Stripe, wird dort umgestellt. Läuft eines über den App Store, sperrt der Server die Buchung über Stripe und die App führt zu den Abos von Apple.
- **Ende:** Bleibt eine Meldung aus, endet der Tarif drei Tage nach dem bezahlten Zeitraum (`src/lib/jobs.ts`).
- **Prüfung:** `npx tsx scripts/appstore-check.ts` (nachgebaute Kette), `scripts/konnektor-anmelden-check.mjs` (lokaler Server).

Noch nicht prüfbar: ein echter Kauf. Dafür braucht es die Produkte unten.

## Was nur Stefan machen kann (App Store Connect)

1. Vertrag „Bezahlte Apps" mit Bank und Steuer abschließen.
2. Eine Abo-Gruppe „Stundello" anlegen. Darin die Produkte mit genau diesen Namen. Es müssen nicht alle sein: Die App zeigt nur, was es gibt.

| Name des Produkts | Tarif | Für bis zu | Preis heute im Web, netto im Monat |
| --- | --- | --- | --- |
| `de.stundello.plus.3.monat` | Plus | 3 | 148 € |
| `de.stundello.plus.5.monat` | Plus | 5 | 240 € |
| `de.stundello.plus.10.monat` | Plus | 10 | 480 € |
| `de.stundello.plus.15.monat` | Plus | 15 | 720 € |
| `de.stundello.plus.20.monat` | Plus | 20 | 960 € |
| `de.stundello.ultra.10.monat` | Ultra | 10 | 699 € |
| `de.stundello.ultra.15.monat` | Ultra | 15 | 1.035 € |

Jährlich heißt es `.jahr` statt `.monat`. Weitere Größen: Plus 30, 50, 100 und Ultra 20, 30, 50, 100. Ultra gehört in der Gruppe über Plus, sonst wechselt Apple nicht sofort.

3. Adresse für Meldungen eintragen (App Store Server Notifications, Version 2): `https://stundello.com/api/billing/appstore`, für Test und Betrieb.

## Zu entscheiden

- **Preis:** Im App Store ist der angezeigte Preis brutto, und Apple behält eine Provision. Bei gleichen Preisen wie im Web bleibt weniger übrig. Höher ansetzen oder schlucken entscheidet Stefan.
- **Größen statt Preis je Person:** Der App Store kennt keinen Preis je Mitarbeiter. Wächst das Team über die Größe hinaus, sperrt Stundello nichts.
- **Hohe Beträge** (viele Jahresabos, große Teams) muss Apple womöglich erst freigeben. Das vor dem Anlegen in App Store Connect nachsehen.
