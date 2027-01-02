#if DEBUG
import SwiftUI

// Szenen 160 bis 169 (Agent B, 02.01.2027): Nello plant die Woche, die Leitung gibt frei oder ändert; absagen mit Grund. Alles Beispieldaten
// auf dem Gerät, keine Anfrage verlässt die App.
//  160 Wochenplan als Karte im Gespräch, eine Lücke, Feiertag und Wetter als Hinweis · 161 dieselbe Karte nach „Freigeben"
//  162 zwei Objekte in einem Vorschlag · 163 eine Zeile ändern (Blatt: wer, wann, entfernen)
//  164 Absage als Karte mit Grund und Warnlage · 165 Absage erledigt
//  166 Kalender: Einsatz einer anderen Person antippen (Blatt: genau diese Schicht ändern) · 167 Schild „Eingeplant" an einer Zeile
enum SzenenB {
    @MainActor @ViewBuilder
    static func seite(_ nr: Int, _ state: AppState) -> some View {
        Group {
            switch nr {
            case 160: AvenAskSheet(sample: [.init(role: "user", text: "Plane nächste Woche die Schichten für die Praxis Dr. Sommer"), .init(role: "assistant", text: "Praxis Dr. Sommer: 5 Einsätze für 2 Personen, eine Lücke. Gib frei oder ändere, was nicht passt.", show: NelloShow(kind: "weekplan", plan: woche()), intro: "Praxis Dr. Sommer: 5 Einsätze für 2 Personen, eine Lücke. Gib frei oder ändere, was nicht passt.")])
            case 161: AvenAskSheet(sample: [.init(role: "user", text: "Freigeben"), .init(role: "assistant", text: "Eingetragen.", show: NelloShow(kind: "weekplan", plan: woche(frei: true)), intro: "Eingetragen.")])
            case 162: AvenAskSheet(sample: [.init(role: "user", text: "Plane nächste Woche Praxis und Büro wie letzte Woche"), .init(role: "assistant", text: "Praxis Dr. Sommer und Büro am Stadtpark: 7 Einsätze für 3 Personen. Alles besetzt.", show: NelloShow(kind: "weekplan", plan: woche(zwei: true)), intro: "Praxis Dr. Sommer und Büro am Stadtpark: 7 Einsätze für 3 Personen. Alles besetzt.")])
            case 163: Blatt { PlanRowSheet(planId: "p1", day: woche().days[1], row: woche().days[1].rows[0], many: false) { _ in }.fittedSheet() }
            case 164: AvenAskSheet(sample: [.init(role: "user", text: "Sag die Einsätze morgen in der Praxis ab"), .init(role: "assistant", text: "Diese 2 Einsätze würde ich absagen. Wähle den Grund, dann sage ich allen Bescheid.", show: NelloShow(kind: "cancel", cancel: absage()), intro: "Diese 2 Einsätze würde ich absagen. Wähle den Grund, dann sage ich allen Bescheid.")])
            case 165: AvenAskSheet(sample: [.init(role: "user", text: "Sag die Einsätze morgen in der Praxis ab"), .init(role: "assistant", text: "Erledigt.", show: NelloShow(kind: "cancel", cancel: absage(erledigt: true)), intro: "Erledigt.")])
            case 166: Blatt { PlanEntryEditSheet(entry: einsatz, members: leute, done: { _ in }, more: {}).fittedSheet() }
            default: NavigationStack { ScrollView { VStack(alignment: .leading, spacing: 18) {
                PlanFace(entry: einsatz) { HStack(spacing: 8) { Avatar(name: "Anna Berger", size: 24, email: "anna@beispiel.de"); Text(verbatim: "Anna Berger").font(.pt(14, .medium)).foregroundStyle(Palette.soft); Spacer(minLength: 0) } }
                    .overlay(alignment: .bottomTrailing) { FreshPlanMark().padding(10) }
            }.padding(20) }.pageBackground() }
            }
        }
        .onAppear {
            // Alle Szenen hier zeigen die Sicht der Leitung.
            guard state.me?.role != "lead" else { return }
            state.me?.role = "lead"
            state.company?.isOwner = true
            state.company?.myMemberRole = "admin"
        }
    }

    private static func tag(_ plus: Int) -> String {
        let c = Calendar(identifier: .gregorian), heute = c.startOfDay(for: Date())
        let montag = c.date(byAdding: .day, value: 7 - ((c.component(.weekday, from: heute) + 5) % 7), to: heute) ?? heute
        return Fmt.dayKey(c.date(byAdding: .day, value: plus, to: montag) ?? montag)
    }
    private static let leute = [CalMember(name: "Anna Berger", email: "anna@beispiel.de"), CalMember(name: "Marco Weiß", email: "marco@beispiel.de"), CalMember(name: "Stefan Huber", email: "leitung@beispiel.de")]
    private static var einsatz: ScheduleEntry {
        var e = ScheduleEntry(id: "b1", date: tag(1), startTime: "08:00", endTime: "12:00", title: "Unterhaltsreinigung", label: "Praxis Dr. Sommer")
        e.userEmail = "anna@beispiel.de"
        return e
    }

    private static func zeile(_ tag: Int, _ ort: String, _ von: String, _ bis: String, _ wer: (String, String)?, _ warum: String, wahl: [(String, String, String)] = []) -> NelloPlan.Row {
        NelloPlan.Row(key: "\(ort)|\(tag)|\(von)", site: ort, startTime: von, endTime: bis, email: wer?.1, name: wer?.0, why: wer == nil ? nil : warum, gap: wer == nil ? warum : nil,
                      options: wahl.map { NelloPlan.Option(email: $0.1, name: $0.0, why: $0.2) })
    }

    static func woche(frei: Bool = false, zwei: Bool = false) -> NelloPlan {
        let anna = ("Anna Berger", "anna@beispiel.de"), marco = ("Marco Weiß", "marco@beispiel.de"), stefan = ("Stefan Huber", "leitung@beispiel.de")
        let praxis = "Praxis Dr. Sommer", buero = "Büro am Stadtpark"
        let kann = [("Marco Weiß", "marco@beispiel.de", "kennt das Objekt"), ("Stefan Huber", "leitung@beispiel.de", "an dem Tag frei")]
        var tage: [NelloPlan.Day] = [
            .init(date: tag(0), label: nil, rows: [zeile(0, praxis, "08:00", "12:00", anna, "arbeitet dort meist montags", wahl: kann)]),
            .init(date: tag(1), label: nil, rows: [zeile(1, praxis, "08:00", "12:00", marco, "arbeitet dort meist dienstags", wahl: [("Anna Berger", "anna@beispiel.de", "kennt das Objekt"), ("Stefan Huber", "leitung@beispiel.de", "an dem Tag frei")])]),
            .init(date: tag(2), label: nil, rows: [zeile(2, praxis, "08:00", "12:00", anna, "wie letzte Woche", wahl: kann)]),
            .init(date: tag(3), label: nil, rows: [zeile(3, praxis, "08:00", "12:00", marco, "arbeitet dort meist donnerstags", wahl: [("Stefan Huber", "leitung@beispiel.de", "an dem Tag frei")])]),
            .init(date: tag(4), label: nil, rows: [frei || zwei ? zeile(4, praxis, "08:00", "12:00", stefan, "an dem Tag frei") : zeile(4, praxis, "08:00", "12:00", nil, "Niemand frei: Anna abwesend, Marco hat schon einen Einsatz (07:00–13:00 Uhr).")]),
        ]
        if zwei {
            tage[1].rows.append(zeile(1, buero, "17:00", "19:00", anna, "wie letzte Woche"))
            tage[3].rows.append(zeile(3, buero, "17:00", "19:00", anna, "wie letzte Woche"))
        }
        let zahl = tage.reduce(0) { $0 + $1.rows.count }
        return NelloPlan(id: "p1", status: frei ? "uebernommen" : "entwurf", from: tag(0), to: tag(6), title: zwei ? praxis + " und " + buero : praxis, days: tage, total: zahl, open: frei || zwei ? 0 : 1,
                         notes: zwei ? [] : ["Do: starker Schnee gemeldet in Landshut. Der Einsatz steht trotzdem im Vorschlag."],
                         created: frei ? zahl : nil)
    }

    static func absage(erledigt: Bool = false) -> NelloCancel {
        NelloCancel(items: [.init(entryId: "b1", email: "anna@beispiel.de", name: "Anna Berger", site: "Praxis Dr. Sommer", date: tag(1), day: nil, time: "08:00–12:00"),
                            .init(entryId: "b2", email: "marco@beispiel.de", name: "Marco Weiß", site: "Praxis Dr. Sommer", date: tag(1), day: nil, time: "17:00–19:00")],
                    reasons: NelloCancel.standard, pick: "unwetter", weather: "Starker Schnee gemeldet in Landshut.", done: erledigt ? 2 : nil, kept: nil)
    }

    /// Ein Fenster über einer Seite.
    private struct Blatt<C: View>: View {
        @ViewBuilder let inhalt: () -> C
        @EnvironmentObject private var state: AppState
        @State private var offen = false
        var body: some View { WelcomeView().sheet(isPresented: $offen) { inhalt().environmentObject(state) }.onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { offen = true } } }
    }
}
#endif
