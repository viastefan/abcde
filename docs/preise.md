> Stand 26.12.2026: Die Einrichtung kostet nichts mehr. Statt 899 € und 1.499 € gibt es die freiwillige Wunsch-Garantie für 899 € netto, 12 Monate. Ältere Rechnungen unten beruhen noch auf der Einrichtungsgebühr.

# Preise (Stand 15.12.2026, 20:20 Uhr)

Eine Quelle der Wahrheit: `src/lib/tarif.ts`. Website (Start, /preise, /vergleich, /reinigung, FAQ),
App (Tarif-Karte, Tarif-Sheet) und die Abrechnungs-Zählung lesen von dort. Prüfung: `node --experimental-strip-types scripts/tarif-check.mjs`.

## Modell

| | je Mitarbeiter und Monat | ab dem 26. Mitarbeiter | Mindestpreis je Firma |
|---|---|---|---|
| Free | 0 € | – | – |
| Plus | 48 € | 36 € | 148 €, Einrichtung 0 €, Wunsch-Garantie einmalig 899 € (freiwillig) |
| Ultra | 69 € | 52 € | 699 €, Einrichtung 0 €, Wunsch-Garantie einmalig 899 € (freiwillig) |

Alle Preise netto. KI ist in Plus und Ultra enthalten (kein Add-on). Ultra = Plus + Auto-Einteilung, Ausfall-Ersatz, KI plant den ganzen Zeitraum.

**Wer zählt:** aktive Kräfte mit Zugang (Mitglieder der Firma mit Rolle Mitarbeiter). Der Inhaber/Admin koordiniert und zählt nicht,
Kunden (Rolle Kunde) zählen nicht, entfernte Kräfte (ohne Firmenzugehörigkeit) zählen nicht. Serverseitig: `abrechenbareMitarbeiter()`
in `src/lib/tarif.ts`, abrufbar für den Inhaber über `GET /api/company/tarif` (Anzahl + Monatspreis je Tarif).

## Kostenbasis je Firma und Monat (Annahmen, nicht gemessen)

| Posten | 5 MA | 15 MA | 50 MA | Annahme |
|---|---|---|---|---|
| Vercel (anteilig, Funktionen) | 1,00 € | 1,50 € | 3,00 € | Pro-Plan 20 $ auf ~40 Firmen + Nutzung |
| Blob-Speicher (Fotos/Dokumente) | 0,20 € | 0,50 € | 1,50 € | ~3 Fotos à 300 KB je Kraft und Arbeitstag, 0,023 $/GB + Transfer |
| Resend (Codes, Einladungen, Berichte) | 0,10 € | 0,20 € | 0,60 € | ~30 Mails je Kraft und Monat, Pro-Plan anteilig |
| Support | 30,00 € | 30,00 € | 35,00 € | Ziel < 30 Min. je Firma, interner Satz 60 €/h |
| Zahlung (Karte/SEPA) | 1,00 € | 2,05 € | 5,50 € | 1,5 % + 0,25 € auf den Rechnungsbetrag |
| KI (nur mit Projekt-Schlüssel) | 0,50 € | 1,50 € | 5,00 € | ~0,10 € je Kraft; ohne Schlüssel regelbasiert = 0 €, BYOK = Kunde zahlt |
| **Summe** | **≈ 33 €** | **≈ 36 €** | **≈ 51 €** | |
| **je Mitarbeiter** | **≈ 6,60 €** | **≈ 2,40 €** | **≈ 1,00 €** | |

Der größte Posten ist Support, er ist pro Firma fast fest. Darum der **Mindestpreis**: 49 € (Plus) deckt die ~33 € einer kleinen Firma
mit ~16 € Marge; 79 € (Ultra) trägt den höheren KI- und Support-Anteil. **Mindest-Marge**, die jeder Preis liefern muss: ≥ 15 € je Firma
und Monat. Die Staffel ab dem 26. Mitarbeiter ist tragbar, weil die Kosten je Kraft bei großen Firmen unter 1,50 € fallen.

## Vergleich mit PlanD (Schätzung)

PlanD veröffentlicht keine Preise. Einzige öffentliche Zahl: rund 10 € je Mitarbeiter und Monat (Handwerksblatt), die KI-Assistentin
„Paula" ab 99 € im Monat zusätzlich (PlanD-Website). Stand 13.12.2026. Die PlanD-Spalten sind daraus **geschätzt**.

| Mitarbeiter | Stundello Plus | Stundello Ultra (KI inkl.) | PlanD (geschätzt) | PlanD + Paula (geschätzt) |
|---|---|---|---|---|
| 5 | 148 € (deckt 18 Mitarbeiter) | 699 € (deckt 69 Mitarbeiter) | 50 € | 149 € |
| 15 | 120 € | 180 € | 150 € | 249 € |
| 50 | 350 € | 525 € | 500 € | 599 € |

Leitplanken der Anweisung: bei 15 Mitarbeitern Plus 120 € < 150 €, Ultra 180 € deutlich < 249 €. ✓

**Anker 149 €:** Plus landet bei 19 Mitarbeitern bei 152 €, Ultra bei 12 Mitarbeitern bei 144 € — eine typische Reinigungsfirma
mit 12–19 Kräften zahlt also rund 149 € im Monat.

## Offen für Stefan

- Jahreszahlungs-Vorteil ist bewusst nicht eingebaut (Marge bei kleinen Firmen zu knapp). Vorschlag: 2 Monate geschenkt ab 15 MA.
- Es gibt noch keine echte Zahlungsabwicklung; der Tarif-Wechsel speichert den Tarif, abgerechnet wird nicht automatisch.

---

# Neu gerechnet (15.12.2026), Vorschlag, noch nicht live

## Was die KI wirklich kostet

Listenpreise je 1 Mio. Tokens (Eingabe / Ausgabe / aus dem Zwischenspeicher): Haiku 5.5 0,10 / 0,50 / 0,01 $,
Sonnet 5.5 2 / 10 / 0,10 $, Opus 5.5 4 / 20 / 0,20 $. Eine Frage an Aven schickt rund 8.000 Tokens Anweisung und
Werkzeuge mit, im Schnitt in 1,7 Runden, und bekommt rund 300 Tokens zurück (Annahme, bis `ai-usage` echte Werte zeigt).

| | je Frage | 1.000 Fragen |
|---|---|---|
| Sonnet, bisher ohne Zwischenspeicher | 3,0 ct | 30 € |
| Sonnet, jetzt mit Zwischenspeicher (seit v181) | 0,6 bis 1,2 ct | 6 bis 12 € |
| Sprechen in Plus (Haiku) | unter 0,1 ct | unter 1 € |

Erkennung und Stimme laufen auf dem Gerät und kosten nichts.

**Risiko:** Das Tageslimit gilt je Firma, egal wie klein sie ist: Plus 300, Ultra 1.000 Fragen am Tag. Eine Firma mit
fünf Leuten könnte in Ultra rechnerisch 30.000 Fragen im Monat stellen, das wären 180 bis 360 € bei 79 € Einnahme.

## Kosten und Marge je Firma und Monat

Support 30 € je Firma (30 Minuten zu 60 €), Server und Mails 1,30 / 2,20 / 5 €, Zahlung 1,5 % + 0,25 € plus 0,7 %
Stripe Billing, KI 15 Fragen je Kraft und Monat in Plus, 40 in Ultra.

| Mitarbeiter | Kosten Plus | Plus heute | Marge | Kosten Ultra | Ultra heute (mit −20 %) | Marge |
|---|---|---|---|---|---|---|
| 5 | 33 € | 148 € (deckt 18 Mitarbeiter) | 16 € | 35 € | 63 € | 28 € |
| 15 | 37 € | 120 € | 83 € | 42 € | 144 € | 102 € |
| 50 | 51 € | 350 € | 299 € | 65 € | 420 € | 355 € |

Der knappe Fall sind kleine Firmen, nicht die großen. Dort entscheidet der Mindestpreis.

## Markt (Dezember 2026)

| | 5 | 15 | 50 |
|---|---|---|---|
| Papershift mit Dienstplan | 60 € (24 Monate) | 90 € (24 Monate) | 339 € |
| Crew Active | 69 € | – | 379 € |
| Blink (Gebäudereinigung) | 345 € | 345 € | 394 € |
| Stundello Plus heute | 148 € (deckt 18 Mitarbeiter) | 120 € | 350 € |

Keiner davon hat eine KI, die den Plan selbst einteilt.

## Vorschlag

| | je Mitarbeiter | ab dem 26. | mindestens |
|---|---|---|---|
| Plus | 48 € | 36 € | 148 €, Einrichtung 0 €, Wunsch-Garantie einmalig 899 € (freiwillig) |
| Ultra | 69 € | 52 € | 699 €, Einrichtung 0 €, Wunsch-Garantie einmalig 899 € (freiwillig) |

- Neukunden-Rabatt auf Ultra nur noch 12 Monate statt für immer.
- KI-Limit nach Größe: Plus 20, Ultra 50 Fragen je Kraft und Tag, mindestens 100 bzw. 250 je Firma.
- Ergebnis bei 5 / 15 / 50 Leuten: Plus 59 / 120 / 350 €, Ultra 99 / 210 / 625 €.
- Plus bleibt bei 50 Leuten unter Blink und Crew Active, Ultra trägt die Planung durch Opus und das Sprechen mit Sonnet.
