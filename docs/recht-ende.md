# Wenn etwas endet: Objekt, Auftrag, Mitarbeit (Stefan, 30.12.2026, 05:17)

Stand: Entwurf von Claude, **nicht von einem Anwalt geprüft**. Die Paragrafen sind aus dem Gedächtnis genannt und vor dem
Start zu bestätigen. Die App gibt keine Rechtsberatung und kündigt nichts von selbst.

## Was das System tut (gebaut am Server, `src/lib/offboard.ts`, noch ohne Blatt in den Apps)
| Fall | Vorschau | Was geschieht | Was bleibt |
|---|---|---|---|
| Objekt endet (gekündigt, aufgegeben, „löschen") | `site.impact`: geplante Einsätze, betroffene Menschen, laufende Schicht, Auftraggeber | `site.remove` mit `plan`: Einsätze ab heute absagen oder an ein anderes Objekt verlegen; Team und Auftraggeber bekommen eine Nachricht; Objekt wird archiviert | Gearbeitete Zeiten, Protokolle, Berichte, Archiv-Kopie des Objekts |
| Person geht (Zugang beenden) | `member.impact`: ihre geplanten Einsätze, laufende Schicht | `member.remove` mit `plan`: Einsätze absagen oder an eine Kollegin, einen Kollegen geben (bei Überschneidung bleibt der Einsatz liegen und wird gemeldet); Zugang endet sofort | Ihre Zeiten bei der Firma; ihre eigene Karte mit Nachweisen |
| Läuft gerade eine Schicht | | Nichts endet, bis die Schicht beendet ist (Antwort 409 mit Grund) | |

## Noch offen
- Blätter in iPhone, Web und Android: Vorschau zeigen („3 Einsätze, 2 Menschen"), Wahl „Absagen" oder „Verlegen", eine blaue Taste.
- Ende mit Datum in der Zukunft (Kündigungsfrist des Auftrags): Objekt trägt „endet am", Planen danach gesperrt.
- Mitarbeiter umverteilen ohne Ende: Einsätze einer Person an einem Objekt gesammelt an eine andere Person geben.
- Wiederherstellen eines archivierten Objekts.
- Aufgaben, Putzpläne und Schlüssel/Material am Objekt: mit archivieren, Rückgabe als Liste für die Leitung.

## Rechtlicher Rahmen (zu bestätigen)
- **Zugang beenden ist keine Kündigung.** Die Kündigung eines Arbeitsvertrags braucht die Schriftform auf Papier mit
  Unterschrift (§ 623 BGB), elektronisch ist sie unwirksam. Die App zeigt beim Beenden diesen Hinweis und bietet an, das
  Datum der Kündigung zu vermerken, mehr nicht.
- **Fristen.** Gesetzliche Kündigungsfristen (§ 622 BGB), in der Gebäudereinigung meist der Rahmentarifvertrag. Die App
  rechnet keine Frist aus.
- **Objekt verloren heißt nicht Arbeitsvertrag beendet.** Verliert die Firma ein Objekt, bleibt der Arbeitsvertrag bestehen.
  Übernimmt ein anderer Dienstleister das Objekt mit wesentlichem Personal, kann ein Betriebsübergang vorliegen (§ 613a BGB).
  Hinweis im Blatt, Einzelfall gehört zum Anwalt.
- **Aufbewahren.** Arbeitszeit-Aufzeichnungen mindestens zwei Jahre (§ 17 MiLoG), Lohnunterlagen sechs Jahre
  (§ 41 EStG), Buchungsbelege länger (§ 147 AO). Darum „löschen" = archivieren.
- **Löschen nach Ablauf.** Nach den Fristen sind personenbezogene Daten zu löschen (Art. 17 DSGVO). Offen: Lösch-Lauf
  mit Fristen je Datenart.
- **Rechte der Person.** Sie behält ihre eigenen Nachweise (Karte), kann Auskunft verlangen (Art. 15 DSGVO) und hat
  Anspruch auf ein Zeugnis (§ 109 GewO). Zeugnis-Vorlage: offen.
- **Auftraggeber.** Der Reinigungsvertrag mit dem Kunden wird außerhalb der App gekündigt; die App vermerkt nur das Ende.
