# Stripe anbinden

Stand 28.12.2026. Bis diese Schritte erledigt sind, lässt sich kein bezahlter Tarif buchen. Schlüssel gehören nie in einen Chat.

## Welches Konto

Ein eigenes, kostenloses Stripe-Konto „Stundello“, nicht das von DIRNBERGER WEB. Stripe verlangt für unabhängig betriebene
Angebote getrennte Konten (docs.stripe.com/get-started/account/multiple-accounts). Inhaber, Steuernummer und Bankkonto dürfen
dieselben sein. Auf Rechnung, Kontoauszug und Lastschrift steht dann Stundello, und die Umsätze sind in der Buchhaltung getrennt.

## 1. Konto anlegen (Stefan)

1. dashboard.stripe.com, oben links auf den Kontonamen, „Neues Konto“, Name **Stundello**, Land Deutschland.
2. Für den Testkauf reicht das schon. Vor echten Zahlungen: „Zahlungen aktivieren“ und ausfüllen. Name auf dem Kontoauszug
   STUNDELLO, Website www.stundello.de, Support info@stundello.com.

## 2. Testkauf (Spielgeld)

1. Im neuen Konto die Testumgebung öffnen, Entwickler, API-Schlüssel, geheimen Schlüssel kopieren (`sk_test_…`).
2. `Stripe testen.command` doppelklicken und einfügen. Karte, Wechsel und Kündigung laufen von selbst. Für die zwei Lastschriften
   geht die Bezahlseite auf, die Test-IBAN steht im Fenster. Dauert etwa zehn Minuten.

Ändert nichts an Stundello, Vercel oder echten Konten (`scripts/stripe-testkauf.ts`).

## 3. Echt verbinden (nur mit Stefans Ja)

1. PR 11 ist auf `main`, Schritt 2 bestanden, das Konto freigeschaltet.
2. `Stripe einrichten.command` doppelklicken: bei Vercel anmelden, Live-Schlüssel einfügen, drei Fragen beantworten.
   Es schaltet die Lastschrift ein, legt Steuersatz und Webhook an und trägt die Variablen bei Vercel ein (nur Production).
3. In Stripe unter Abrechnung, Abos und E-Mails: nach dem letzten Zahlungsversuch „Abo kündigen“ wählen, damit niemand
   dauerhaft ohne Zahlung weiterläuft. Rechnungen per E-Mail an Kunden einschalten.
4. Wirksam mit dem nächsten „live“. Danach meldet `POST /api/billing/webhook` ohne Unterschrift 400 statt 503.

## Regeln im Code

- Umsatzsteuer muss entschieden sein, sonst bleibt die Kasse zu: `STRIPE_TAX_RATE` (19 %), `STRIPE_TAX=auto` (Stripe Tax,
  kostet extra) oder `STRIPE_TAX=keine` (Kleinunternehmer; Rechnungsfußzeile und Preisseite dann anpassen).
- Bei Lastschrift ist der Tarif sofort an, die Wunsch-Garantie erst, wenn das Geld da ist. Platzt die erste Lastschrift,
  endet das Abo sofort. Platzt eine spätere, läuft der Tarif weiter, bis Stripe das Abo beendet.
- Tarifwechsel werden sofort anteilig berechnet, neue Personen im Monatsabo mit der nächsten Rechnung, im Jahresabo sofort.
- Prüfen ohne Konto: `npx tsx scripts/abrechnung-check.ts` und `npx tsx scripts/stripe-formen.ts` (braucht stripe-mock).
