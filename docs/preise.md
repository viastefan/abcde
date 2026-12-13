# Preis pro Mitarbeiter (Stand 13.12.2026)

Eine Quelle der Wahrheit: `src/lib/tarif.ts`. Website (Start, /preise, /vergleich, /reinigung, FAQ),
App (Tarif-Karte, Tarif-Sheet) und die Abrechnungs-Zählung lesen von dort. Prüfung: `node --experimental-strip-types scripts/tarif-check.mjs`.

## Modell

| | je Mitarbeiter und Monat | ab dem 26. Mitarbeiter | Mindestpreis je Firma |
|---|---|---|---|
| Free | 0 € | – | – |
| Plus | 8 € | 6 € | 49 € |
| Ultra | 12 € | 9 € | 79 € |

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

| Mitarbeiter | Schifta Plus | Schifta Ultra (KI inkl.) | PlanD (geschätzt) | PlanD + Paula (geschätzt) |
|---|---|---|---|---|
| 5 | 49 € | 79 € | 50 € | 149 € |
| 15 | 120 € | 180 € | 150 € | 249 € |
| 50 | 350 € | 525 € | 500 € | 599 € |

Leitplanken der Anweisung: bei 15 Mitarbeitern Plus 120 € < 150 €, Ultra 180 € deutlich < 249 €. ✓

**Anker 149 €:** Plus landet bei 19 Mitarbeitern bei 152 €, Ultra bei 12 Mitarbeitern bei 144 € — eine typische Reinigungsfirma
mit 12–19 Kräften zahlt also rund 149 € im Monat.

## Offen für Stefan

- Jahreszahlungs-Vorteil ist bewusst nicht eingebaut (Marge bei kleinen Firmen zu knapp). Vorschlag: 2 Monate geschenkt ab 15 MA.
- Es gibt noch keine echte Zahlungsabwicklung; der Tarif-Wechsel speichert den Tarif, abgerechnet wird nicht automatisch.
