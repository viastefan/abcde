# Rollen und Ansichten

Stand 02.01.2027. Gilt für Web, iPhone und Android. Nicht anwaltlich geprüft.

## Der eine Satz

**Die Rolle vergibt der Server, die Ansicht wählt die Person. Die Ansicht ändert nur, was zu sehen ist, nie was jemand darf.**

## Rollen (Recht)

| Rolle | Woran der Server sie erkennt | Darf |
|---|---|---|
| Inhaberin | `Company.ownerEmail` | alles in ihrer Firma, dazu Tarif, Kündigung, Übergabe, Admins einladen und entfernen |
| Leitung (eingeladener Admin) | `role: "lead"` mit `memberRole: "admin"` | Alltag führen: planen, freigeben, Team und Objekte. Nie über sich selbst entscheiden (`ownCase`) |
| Mitarbeit | `memberRole: "worker"` | nur die eigenen Schichten, Zeiten, Unterlagen, den eigenen Lohn |
| Auftraggeber | `memberRole: "client"` | nur die eigenen Objekte, Kontrollen und freigegebene Dokumente (`lib/client-gate.ts`) |

- Ob jemand eine Firma führt, entscheiden `adminCompanyOf` und `leadsCompany` (`lib/company.ts`), nie das Gerät.
- Eine Rolle entsteht nur durch Gründen, durch eine Einladung an genau die Adresse oder durch den Team-Code (immer Mitarbeit). Der Team-Code macht nie eine Leitung.
- Ein Konto kann bei mehreren Firmen sein (`lib/employers.ts`). Oben am Konto steht immer die gewählte Firma, Rolle und Rechte kommen aus der Mitgliedschaft dort. Jede Firma sieht nur, was bei ihr gearbeitet wurde.

## Ansichten (Darstellung)

Wer eine Firma führt, arbeitet oft selbst mit. Dafür gibt es zwei Ansichten desselben Kontos:

- **Leitung**: planen, freigeben, das Team sehen.
- **Mitarbeit** („Mitarbeitersicht", früher „Sicht der Kraft"): die App so, wie das Team sie sieht. Nur die eigenen Schichten, Zeiten und der eigene Lohn.

Regeln:

1. Der Wechsel liegt an **einem Ort**: „Mehr", direkt unter der eigenen Karte (`LensSwitch`, iPhone `Views/EmployerHub.swift`). Er zeigt immer, welche Ansicht gilt. Nur wer die Firma führt, sieht ihn.
2. Gilt die Mitarbeitersicht, steht die Marke „Mitarbeitersicht" (`ViewTag`) bei der Rolle in „Mehr" und an der eigenen Firma auf „Heute".
3. Gemerkt wird die Wahl auf dem Gerät (`state.staffView`). Der Server erfährt sie nicht und braucht sie nicht: er prüft weiter nur die Rolle.
4. **In der Mitarbeitersicht steht nie etwas über andere Personen:** kein Lohn, kein Urlaub, keine Fehlzeiten, keine Versicherungs- und Lohndaten, keine Arbeitszahlen (Stunden, Schichten, „im Einsatz"). Das gilt auch, wenn das Konto Leitungsrechte hat. In der App fragt jede Seite dafür `state.lens`, nie `state.leads`.
5. Für echte Mitarbeitende erzwingt der **Server** dasselbe. Eine Route, die Daten anderer ausgibt, prüft die Rolle selbst (`adminCompanyOf`), nie ein Feld aus der Anfrage. Beispiel: `api/profile/card` gibt Arbeitszahlen anderer nur an die Leitung (`stats`).
6. Die angezeigte Rolle ist immer die echte (`EmployerWords.realRole`): wer die Firma führt, bleibt „Inhaber" oder „Leitung", auch in der Mitarbeitersicht.
7. Eine Ansicht gibt nie ein Recht. Es gibt keine Anfrage, mit der sich jemand „zur Leitung schaltet".

## Eigene Firma als Arbeitgeber

Ist der Arbeitgeber das eigene Konto (Inhaberin in der Mitarbeitersicht), zeigt die Karte „Arbeitgeber" die Firma mit „Deine eigene Firma" und der Marke „Mitarbeitersicht". Die Person steht nicht noch einmal als eigene Ansprechperson da.

## Leitung am Objekt

Ein Objekt kann mehrere Leitungen tragen (`JobSite.leads`, `lib/site-leads.ts`, `POST api/company` mit `site.leads`). Das ist eine **Zuordnung, kein Recht**: eintragen lässt sich nur, wer die Firma ohnehin mitführt; niemand darf dadurch mehr oder weniger. Eine neue Leitung lädt nur die Inhaberin ein; kommt die Einladung aus einem Objekt, steht die Person nach dem Annehmen gleich dort. Wer die Firma verlässt, steht an keinem Objekt mehr. Prüfung: `npx tsx scripts/objekt-leitung-check.ts`.

## Für den App Store

- Ein Konto, eine Anmeldung; kein zweites Konto für dieselbe Person nötig.
- Keine versteckten Rechte: was eine Ansicht nicht zeigt, ist trotzdem nach der Rolle geschützt.
- Tarif und Kauf hängen an der Inhaberin, nie an der Ansicht (`ios/STORE.md`, Abschnitt Tarif).

## Offen

- Der Server kennt die gewählte Ansicht nicht. Wer in der Mitarbeitersicht eine Seite öffnet, die `state.lens` vergisst, bekäme vom Server die Daten der Leitung. Jede neue Seite mit Daten anderer gehört deshalb in die Prüfung „Mitarbeitersicht" (Szenen mit `staffView`).
- Android und Web haben den einen Ort für den Wechsel noch nicht in dieser Form.
