# Hochstufen zum Testen frei (Schalter)

Stand 02.01.2027. Auftrag 25: „Hochstufen kurz für alle frei, ohne Zahlen, zum Testen."

## Was er tut

Steht in der Umgebung des Servers `TARIF_TEST_FREI=1`, wechselt **jede Inhaberin** den Tarif ihrer Firma ohne Kasse: Free, Plus, Ultra, hin und zurück. Ab Werk ist der Schalter **aus**; gesetzt ist er nirgends.

- Server: `src/lib/tarif-test.ts` (die Regel), `src/app/api/company/tarif/route.ts` (`GET` meldet `testFrei`, `PATCH` stellt ohne Bezahlseite um).
- iPhone: „Mehr" → „Tarif verwalten". Meldet der Server `testFrei`, zeigt das Blatt Plus und Ultra mit „Zum Testen frei" statt eines Preises, die Taste heißt „Zu Plus wechseln" bzw. „Zu Ultra wechseln". Zurück auf Free: „Plus kündigen" bzw. „Ultra kündigen" in „Mehr" (stellt im Test sofort um).
- Web: die Tarif-Seite bucht dann ebenfalls ohne Kasse (`buchbar` ist wahr, `PATCH` antwortet ohne Adresse einer Bezahlseite).

## Was er nicht tut

- Er berührt Stripe und den App Store nicht. Keine Bezahlseite, kein Abo, keine Rechnung, keine Änderung an `lib/billing.ts`.
- Er gilt nie für eine Firma, bei der ein bezahltes Abo läuft (Stripe oder App Store): dort bleibt alles beim bisherigen Weg.
- Wechseln darf weiter nur die Inhaberin. Beispiel-Firmen schalten wie bisher frei um und zählen nicht als Test.
- Er greift erst, wenn der Server mit der gesetzten Variable live gestellt ist. Das entscheidet Stefan.

## Ein- und ausschalten

1. In Vercel (Projekt `stundello`, Umgebung Production) `TARIF_TEST_FREI` auf `1` setzen und live stellen (`bash scripts/live.sh`, nur auf Stefans „live").
2. Testen.
3. Variable löschen oder auf `0` setzen und wieder live stellen.

Gültige Werte für „an": `1`, `true`, `an`, `ja`, `on`. Alles andere ist aus.

## Nach dem Test

Firmen, die in der Zeit gewechselt haben, **behalten ihren Tarif**, bis ihn jemand zurückstellt. Jeder Wechsel steht im Protokoll (`company.tarif`) mit dem Vermerk „Test ohne Zahlung". Vor dem echten Start also: Protokoll nach diesem Vermerk durchsehen und die Firmen auf Free zurückstellen oder regulär buchen lassen.

## Für den App Store

Solange der Schalter an ist, zeigt die iPhone-App die Tarife ohne Preis und ohne Verweis nach außen. Für die Prüfung durch Apple muss er aus sein: sonst ließen sich bezahlte Funktionen ohne Kauf freischalten (Regel 3.1.1).

## Prüfung

`npx tsx scripts/tarif-test-check.ts` (16 Schritte: Werte, laufendes Abo, und dass die Route zuerst die Inhaberin und das App-Store-Abo prüft).

Daneben gibt es weiter `SCHIFTA_TARIF_FREI` (einzelne Adressen, `lib/billing.ts`).
