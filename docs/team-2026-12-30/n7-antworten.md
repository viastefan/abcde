# Antworten zu M4 und M5 (30.12.2026, nur geklärt, nichts umgebaut)

Zeilen nach Stand des Zweigs n7 (Basis 04cf8e07 plus L3 bis L5).

## M4: Wie wird der Umsatz eines Objekts bisher berechnet?

Du legst keinen Umsatz fest. Er wird aus dem Vertrag in der Objekt-Akte und den Schichten der letzten 30 Tage gerechnet.

- Vertrag: Betrag und Abrechnung „Pauschale/Monat“, „pro Einsatz“ oder „pro Stunde“ (`src/components/objects/ObjectEditSheet.tsx:760`).
- Rechnung (`src/app/api/objects/route.ts:348–385`):
  - Pauschale: Umsatz = Betrag.
  - pro Stunde: Betrag × gearbeitete Stunden am Objekt.
  - pro Einsatz: Betrag × Anzahl Schichten am Objekt.
  - Lohnkosten = Stunden × Stundenlohn je Person. Marge = Umsatz minus Lohnkosten.
- Anzeige: iPhone (`ios/Stundello/Views/EconomicsView.swift`). In der Web-App habe ich keine Anzeige dafür gefunden.

Was daran nicht stimmt:
1. „pro Einsatz“ zählt jede Schicht. Putzen zwei Leute zusammen einmal, wird der Betrag doppelt gerechnet.
2. Lohnkosten sind nur der Stundenlohn, ohne Arbeitgeber-Anteile, Material und Anfahrt. Die Marge sieht dadurch zu gut aus.
3. Fehlt bei jemandem der Lohn, zählt die Person mit 0 € (das Feld `laborComplete` sagt nur, dass etwas fehlt).
4. Ein neues Objekt zeigt bei „pro Einsatz“ und „pro Stunde“ 0 €, obwohl Einsätze geplant sind.

Vorschlag: Ein Einsatz = ein Objekt an einem Tag zur geplanten Zeit, egal wie viele Leute. Zwei Zahlen nebeneinander: „Erwartet“ (aus Vertrag und Plan, diesen Monat) und „Bisher“ (aus den Schichten). Beim Lohn ein fester Zuschlag für Nebenkosten, den die Leitung einmal einstellt, und das Wort „geschätzt“, solange ein Lohn fehlt.

## M5.1: Zweite Leitung einladen (zweiter Chef)

Das gibt es schon. Die Rolle heißt „Admin“.

- Beim Einladen wählt nur die Inhaberin zwischen Mitarbeiter, Admin und Kunde (`src/components/InviteSheet.tsx:173`).
- Nur die Inhaberin darf Admin vergeben (`src/app/api/company/route.ts:457–466`), per Mail an genau diese Adresse, der Link gilt 7 Tage (`src/lib/invites.ts:30`).
- Ein Admin sieht und darf die Leitungs-Seiten (`src/lib/company.ts:296`, `adminCompanyOf`). Admins einladen oder entfernen darf er nicht, und über seine eigenen Zeiten und seinen Lohn entscheidet er nicht selbst (`src/lib/wage-terms.ts:41`).
- Aus einem Mitarbeiter wird man nicht per Umschalten Admin: die Inhaberin lädt die Adresse als Admin ein.

Vorschlag: In der Oberfläche „Leitung“ statt „Admin“ schreiben. Auf der Karte einer Person eine Zeile „Zur Leitung machen“, die die Einladung mit der bekannten Adresse vorausfüllt.

## M5.2: Als Leitung in die Sicht der Kraft wechseln

Für echte Firmen gibt es das nicht.

- Den Umschalter „Mitarbeiter-Ansicht“ sehen nur Demo-Konten (`src/components/AppShell.tsx:1372–1386`, Bedingung `email.startsWith("demo-")`). Er meldet in ein anderes Demo-Konto um (`AppShell.tsx:1740`).
- Am iPhone ergibt sich die Sicht fest aus der Rolle (`ios/Stundello/Core/AppState.swift:109–113`).

Vorschlag: „Meine Schichten“ als eigene Sicht für die Leitung im Konto-Menü: dieselbe Person, dieselben eigenen Daten, nur die Heute-Ansicht der Kraft. Keine fremde Person ansehen oder in ihrem Namen handeln (Datenschutz, und die Zeiten wären nicht mehr glaubwürdig). Wer nur sehen will, wie es für das Team aussieht, bekommt eine Vorschau mit Beispieldaten, klar als Vorschau beschriftet.

## M5.3: Leitung macht selbst Schichten

Das geht schon.

- Die Start-Karte steht im Web auch bei der Leitung auf „Heute“ (`src/components/HomeView.tsx:1157` und `1363`), am iPhone ebenso (`ios/Stundello/Views/HomeView.swift:91–100`).
- Die Inhaberin ist im Plan wie alle anderen einteilbar (`src/lib/assignment.ts:91–96`).
- Ist sie nicht am Objekt, gibt sie sich mit einem Grund selbst frei (`src/app/api/shifts/route.ts:298`, `farStart` mit `self: true`).
- Freigabe: Die Inhaberin gibt ihre eigenen Zeiten frei. Ein Admin kann seine eigenen nicht freigeben (`src/app/api/admin/times/route.ts:135` und `186`).
- Die Leitung bekommt zu eigenen Schichten keine Nachricht an sich selbst.
- Ihren eigenen Stundenlohn trägt nur die Inhaberin frei ein, als Rechenwert (`src/app/api/objects/route.ts:585–605`).

Vorschlag: So lassen. Auf „Heute“ der Leitung die eigene Schicht nur groß zeigen, wenn sie heute eingeplant ist oder läuft, sonst eine kleine Zeile „Selbst arbeiten“. Dann ist M5.2 meist nicht mehr nötig.
