#if DEBUG
import SwiftUI

// Alle Zustände der Karte auf „Heute" (Stefan, 26.12.2026, 10:17: „Mach mal von jedem Szenario in dieser Box einen Screenshot").
// Nur in der Entwickler-Fassung. Zwei Wege:
//  · Start mit `-szene 9` (dazu `-dunkel`, `-unten`): der Prüfstand auf GitHub fotografiert so jede Szene.
//  · In der App: Mehr, „Zustände von Heute": dort lässt sich jede Szene öffnen und bedienen.
// Alles Beispieldaten auf dem Gerät. Solange eine Szene offen ist, geht keine einzige Anfrage an den Server.

@MainActor
enum Szenen {
    struct Szene: Identifiable { let id: Int; let titel: String; let wann: String }

    static let alle: [Szene] = [
        .init(id: 1, titel: "Nichts geplant", wann: "Heute keine Schicht, auch keine nächste."),
        .init(id: 2, titel: "Nächste Schicht an einem anderen Tag", wann: "Heute frei, die nächste steht im Plan."),
        .init(id: 3, titel: "Schicht beginnt bald", wann: "Heute geplant, Beginn in wenigen Stunden."),
        .init(id: 4, titel: "Mehrere Schichten heute", wann: "Die erste offen, zwei weitere darunter."),
        .init(id: 5, titel: "Neu eingeteilt", wann: "Die Leitung hat gerade eine zweite Schicht dazugelegt."),
        .init(id: 6, titel: "Schicht läuft", wann: "Gestartet, die Uhr zählt."),
        .init(id: 7, titel: "Pause", wann: "Schicht angehalten."),
        .init(id: 8, titel: "Schicht läuft, nächste danach", wann: "Zweites Objekt am selben Tag wartet."),
        .init(id: 9, titel: "Eben beendet, nächste offen", wann: "Erste Schicht fertig, zweite ist dran."),
        .init(id: 10, titel: "Alles erledigt", wann: "Alle Schichten fertig, Aufgaben offen, nächste Schicht bekannt."),
        .init(id: 11, titel: "Alles erledigt, nächste geöffnet", wann: "Tipp auf „Als Nächstes“."),
        .init(id: 12, titel: "Alles erledigt, nichts offen", wann: "Keine Aufgaben, keine nächste Schicht."),
        .init(id: 13, titel: "Ohne Plan gearbeitet", wann: "Frei gestartet und beendet, es war nichts geplant."),
        .init(id: 14, titel: "Anderes Objekt gewählt", wann: "Über „Ort ändern“ ausgesucht, noch nicht gestartet."),
        .init(id: 15, titel: "Schicht ohne Objekt", wann: "Läuft, aber ohne Ort."),
        .init(id: 16, titel: "Leitung: neues Objekt", wann: "Frisch angelegt, noch ohne Schicht."),
        .init(id: 17, titel: "Leitung: noch kein Objekt", wann: "Ganz am Anfang."),
        .init(id: 18, titel: "Leitung: Aufgaben zum Abnehmen", wann: "Eigene Schicht fertig, das Team hat abgegeben."),
        .init(id: 19, titel: "Schicht im Detail", wann: "Tipp auf die Karte einer geplanten Schicht."),
        .init(id: 20, titel: "Nachfragen", wann: "Frage an die Leitung zu einer Schicht."),
        .init(id: 21, titel: "Nachtragen mit Nello", wann: "Zeit vergessen, erzählen statt eintippen."),
        .init(id: 22, titel: "Unfall mit Nello", wann: "Nello fragt nach, was noch fehlt."),
    ]

    /// Läuft gerade eine Szene? Dann antwortet `antwort` statt des Servers.
    nonisolated(unsafe) static var aktiv: Int?
    /// Vorgewähltes Objekt der Szene.
    static var wahl: String?

    static var ausStart: Int? {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: "-szene"), a.indices.contains(i + 1) else { return nil }
        return Int(a[i + 1])
    }
    nonisolated static func schalter(_ s: String) -> Bool { ProcessInfo.processInfo.arguments.contains(s) }

    // MARK: Beispieldaten

    private static let praxis = "Praxis Dr. Sommer", buero = "Büro am Stadtpark", kita = "Kita Sonnenhof", hotel = "Hotel Lindenhof"
    private static func json<T: Decodable>(_ any: Any) -> T { try! JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: any)) }
    nonisolated private static func iso(_ minuten: Int) -> String { ISO8601DateFormatter().string(from: Date().addingTimeInterval(Double(minuten) * 60)) }
    private static func hm(_ minuten: Int) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "de_DE"); f.dateFormat = "HH:mm"
        let t = Date().addingTimeInterval(Double(minuten) * 60).timeIntervalSinceReferenceDate
        return f.string(from: Date(timeIntervalSinceReferenceDate: (t / 1800).rounded() * 1800))
    }
    private static func tag(_ plus: Int) -> String { Fmt.dayKey(Calendar.current.date(byAdding: .day, value: plus, to: Date()) ?? Date()) }

    /// Einsatz heute: von/bis in Minuten ab jetzt.
    private static func heute(_ id: String, _ wo: String, _ von: Int, _ bis: Int, neu: Bool = false) -> [String: Any] {
        ["id": id, "date": tag(0), "startTime": hm(von), "endTime": hm(bis), "label": wo, "title": wo, "assignedBy": "leitung@beispiel.de", "createdAt": iso(neu ? -20 : -60 * 30)]
    }
    private static func spaeter(_ plus: Int, _ wo: String, _ von: String, _ bis: String) -> [String: Any] {
        ["id": "n\(plus)", "date": tag(plus), "startTime": von, "endTime": bis, "label": wo, "title": wo, "createdAt": iso(-60 * 40)]
    }
    private static func fertig(_ id: String, _ wo: String?, _ von: Int, _ bis: Int) -> [String: Any] {
        var s: [String: Any] = ["id": id, "status": "done", "startAt": iso(von), "endAt": iso(bis)]
        if let wo { s["label"] = wo }
        return s
    }
    private static func laeuft(_ wo: String?, seit: Int, pauseSeit: Int? = nil) -> [String: Any] {
        var s: [String: Any] = ["id": "jetzt", "status": pauseSeit == nil ? "running" : "paused", "startAt": iso(-seit)]
        if let wo { s["label"] = wo }
        if let p = pauseSeit { s["breaks"] = [["startAt": iso(-p)]] }
        return s
    }
    private static func aufgabe(_ id: String, _ t: String, _ wo: String, abgegeben: Bool = false) -> [String: Any] {
        var a: [String: Any] = ["id": id, "title": t, "siteName": wo, "date": tag(0), "forEmail": "lena@beispiel.de",
                                "areas": [["id": "\(id)1", "label": "Küche", "done": abgegeben], ["id": "\(id)2", "label": "Flur", "done": abgegeben]]]
        if abgegeben { a["finishedAt"] = iso(-15); a["completedAt"] = iso(-15); a["finishedBy"] = "Anna Berger" }
        return a
    }
    private static var objekte: [[String: Any]] {
        [["name": praxis, "street": "Altstadt 12", "zip": "84028", "city": "Landshut", "lat": 48.5369, "lng": 12.1522, "radiusM": 150],
         ["name": buero, "street": "Luitpoldstraße 26", "zip": "84034", "city": "Landshut", "lat": 48.5436, "lng": 12.1389, "radiusM": 150],
         ["name": kita, "street": "Ringelstecherwiese 4", "zip": "84036", "city": "Kumhausen", "lat": 48.5270, "lng": 12.1660, "radiusM": 150]]
    }

    static func fuellen(_ s: AppState, _ nr: Int) {
        aktiv = nr; wahl = nil
        let leitung = (16...18).contains(nr) || (SzenenSeiten.nummern.contains(nr) && SzenenSeiten.leitung(nr))
        s.phase = .signedIn
        s.me = json(["name": "Lena Hofer", "email": leitung ? "leitung@beispiel.de" : "lena@beispiel.de", "role": leitung ? "lead" : "solo"])
        var orte = objekte
        if nr == 16 { orte.append(["name": hotel, "street": "Seligenthaler Straße 60", "zip": "84034", "city": "Landshut", "lat": 48.5450, "lng": 12.1450, "addedAt": iso(-5)]) }
        if nr == 17 || nr == 134 { orte = [] }
        s.company = json(["company": ["id": "beispiel", "name": "Glanzwerk Landshut", "ownerEmail": "leitung@beispiel.de", "tarif": [82, 107, 110].contains(nr) ? "free" : "ultra", "industry": "Reinigung", "sites": orte],
                          "isOwner": leitung, "myMemberRole": leitung ? "admin" : "worker",
                          "members": [["name": "Lena Hofer", "email": "lena@beispiel.de", "memberRole": "worker"], ["name": "Anna Berger", "email": "anna@beispiel.de", "memberRole": "worker"], ["name": "Stefan Huber", "email": "leitung@beispiel.de", "memberRole": "admin"]]])
        var plan: [[String: Any]] = [], schichten: [[String: Any]] = [], aufgaben: [[String: Any]] = []
        let montag = spaeter(2, praxis, "06:00", "09:30")
        switch nr {
        case 2: plan = [montag]
        case 3, 19, 20: plan = [heute("a", praxis, 80, 290), montag]
        case 4: plan = [heute("a", praxis, 60, 180), heute("b", buero, 210, 330), heute("c", kita, 360, 420)]
        case 5: plan = [heute("a", praxis, 60, 180), heute("b", kita, 240, 330, neu: true)]
        case 6: plan = [heute("a", praxis, -95, 120)]; schichten = [laeuft(praxis, seit: 96)]
        case 7: plan = [heute("a", praxis, -150, 60)]; schichten = [laeuft(praxis, seit: 148, pauseSeit: 12)]
        case 8: plan = [heute("a", praxis, -95, 60), heute("b", buero, 90, 210)]; schichten = [laeuft(praxis, seit: 96)]
        case 9: plan = [heute("a", praxis, -210, -2), heute("b", buero, 45, 165)]; schichten = [fertig("x", praxis, -212, -1)]
        case 10, 11:
            plan = [heute("a", praxis, -420, -210), heute("b", buero, -180, -60), montag]
            schichten = [fertig("x", praxis, -420, -210), fertig("y", buero, -180, -62)]
            aufgaben = [aufgabe("t1", "Fenster im Wartezimmer", praxis), aufgabe("t2", "Küche gründlich", buero)]
        case 12:
            plan = [heute("a", praxis, -420, -210)]; schichten = [fertig("x", praxis, -420, -210)]
        case 13: schichten = [fertig("x", buero, -200, -40)]
        case 14: plan = [montag]; wahl = kita
        case 15: schichten = [laeuft(nil, seit: 34)]
        case 36, 42: schichten = [fertig("x", praxis, -420, -210), fertig("y", buero, -180, -62), fertig("z", kita, -60 * 25, -60 * 21), fertig("w", nil, -60 * 170, -60 * 167)]
        case 41, 61: s.planAsMonth = true
        case 106:
            // Monat einer Kraft: allein, zu zweit, zu dritt, volle und halbe Stunden, vergangen und kommend.
            s.planAsMonth = true
            plan = [spaeter(-9, praxis, "08:00", "11:00"), spaeter(-7, buero, "07:30", "10:00"), spaeter(-3, praxis, "14:00", "18:00"), spaeter(0, praxis, "08:00", "11:00"), spaeter(1, kita, "06:00", "09:30"), spaeter(4, praxis, "08:00", "11:00")]
        case 117: plan = [heute("a", praxis, -4, 236)]
        case 125, 126: plan = [heute("a", praxis, nr == 125 ? -62 : -171, nr == 125 ? 178 : 9)]
        case 111: plan = [spaeter(0, praxis, "08:00", "11:00")]
        case 112: plan = [spaeter(0, praxis, "08:00", "11:00")]; schichten = [laeuft(praxis, seit: 84)]
        case 109: plan = [spaeter(0, praxis, "23:00", "23:59")]
        case 18:
            plan = [heute("a", praxis, -420, -210)]; schichten = [fertig("x", praxis, -420, -210)]
            aufgaben = [aufgabe("t1", "Fenster im Wartezimmer", praxis, abgegeben: true), aufgabe("t2", "Küche gründlich", buero, abgegeben: true)]
        default: break
        }
        s.schedule = plan.map { json($0) }
        s.shifts = schichten.map { json($0) }
        s.tasks = aufgaben.map { json($0) }
    }

    // MARK: Antworten statt Server

    nonisolated static func antwort(_ nr: Int, _ method: String, _ path: String, _ query: [String: String], _ body: [String: Any]? = nil) -> Data? {
        guard method == "GET" || path == "api/ai/fill" || (path == "api/rooms" && nr >= 30) else { return nil }
        if nr >= 30, method == "POST", path == "api/rooms" { return try? JSONSerialization.data(withJSONObject: SzenenSeiten.raumwunsch) }
        // Leere Seiten nur mit Nello (31.12.2026, 22:55).
        if (118...119).contains(nr), path == "api/tasks" { return try? JSONSerialization.data(withJSONObject: ["tasks": []] as [String: Any]) }
        if nr == 129, path == "api/incidents" { return try? JSONSerialization.data(withJSONObject: ["me": ["role": "lead"], "incidents": []] as [String: Any]) }
        if nr == 130, path == "api/devices" { return try? JSONSerialization.data(withJSONObject: ["me": ["role": "lead"], "devices": []] as [String: Any]) }
        if nr == 131, path == "api/inbox" || path == "api/notifications" { return try? JSONSerialization.data(withJSONObject: ["items": [], "notifications": []] as [String: Any]) }
        if nr == 142, path == "api/notifications" {
            return try? JSONSerialization.data(withJSONObject: ["notifications": [
                ["id": "1", "kind": "invite", "title": "Einladung zu „Sauber & Co\"", "body": "Stefan lädt dich als Auftraggeber ein — du siehst deine Objekte und kannst Kontrollen eintragen. Öffne einfach den Einladungs-Link in deiner E-Mail.", "createdAt": iso(-40), "replyTo": "leitung@beispiel.de"],
                ["id": "2", "kind": "invite", "title": "Einladung zu „Glanzwerk Landshut\"", "body": "Stefan lädt dich ein.", "createdAt": iso(-60 * 40), "readAt": iso(-60)],
                ["id": "3", "kind": "assignment", "title": "Neuer Einsatz am Montag in der Praxis Dr. Sommer", "body": "Morgen von 08:00 bis 11:00 Uhr. Der Schlüssel liegt im Tresor am Empfang.", "createdAt": iso(-60 * 50), "readAt": iso(-60)],
            ] as [[String: Any]]] as [String: Any])
        }
        if nr == 110, path == "api/ai/ask" { return try? JSONSerialization.data(withJSONObject: ["plan": ["tarif": "free", "name": "Free"], "model": true] as [String: Any]) }
        if nr >= 30, let a = SzenenSeiten.antwort(path, query) { return try? JSONSerialization.data(withJSONObject: a) }
        let any: Any
        switch path {
        case "api/greeting": any = ["text": "Guten Morgen, Lena. Schön, dass du da bist."]
        case "api/rooms":
            let wo = query["only"] ?? query["at"] ?? "Praxis Dr. Sommer"
            any = ["sites": [["site": wo, "total": 5, "rooms": [
                ["id": "1", "name": "Behandlungsraum 1", "index": 0, "done": false], ["id": "2", "name": "WC", "index": 1, "done": false],
                ["id": "3", "name": "Empfang", "index": 2, "done": false], ["id": "4", "name": "Küche", "index": 3, "done": false], ["id": "5", "name": "Flur", "index": 4, "done": false]]]]]
        case "api/schedule/detail":
            any = ["person": ["name": "Lena Hofer", "email": "lena@beispiel.de", "me": true], "planned": true,
                   "employer": ["id": "beispiel", "name": "Glanzwerk Landshut", "own": false, "contact": ["name": "Stefan Huber", "email": "leitung@beispiel.de"]] as [String: Any]] as [String: Any]
        case "api/ai/fill":
            // Wer auf die Frage antwortet, ist fertig. Vorher kam dieselbe Frage zurück und es hieß „nicht verstanden".
            if let asked = body?["asked"] as? String, let said = body?["text"] as? String {
                var fields = body?["have"] as? [String: Any] ?? [:]
                fields[asked] = said
                any = ["fields": fields, "left": 0] as [String: Any]
                break
            }
            any = nr == 22
                ? ["fields": ["kind": "unfall", "siteName": "Praxis Dr. Sommer", "place": "Auf der nassen Treppe", "description": "Auf der nassen Treppe ausgerutscht"],
                   "ask": ["field": "injury", "question": "Was ist verletzt?"], "left": 3] as [String: Any]
                : ["fields": ["date": "", "startTime": "08:00", "endTime": "12:00", "siteName": "Praxis Dr. Sommer"],
                   "ask": ["field": "reason", "question": "Warum fehlt die Zeit?", "options": [["label": "Starten vergessen", "value": "Starten vergessen"], ["label": "Akku leer", "value": "Akku leer"], ["label": "Kein Netz", "value": "Kein Netz"]]] as [String: Any], "left": 1] as [String: Any]
        case "api/sites/fresh": any = ["sites": nr == 16 ? [["name": "Hotel Lindenhof"]] : []]
        case "api/sites": any = ["sites": [["name": "Praxis Dr. Sommer", "icon": "praxis"], ["name": "Büro am Stadtpark", "icon": "buero"], ["name": "Kita Sonnenhof", "icon": "kita"]]]
        default: return nil
        }
        return try? JSONSerialization.data(withJSONObject: any)
    }
}

/// Eine Szene in Echt: die Heute-Seite mit eigenem, abgeschottetem Zustand.
struct SzenenBuehne: View {
    let nr: Int
    @StateObject private var state = AppState()
    @State private var bereit = false
    @State private var blatt = false
    @StateObject private var info = ShiftInfoModel()

    /// Die Blätter der Szenen 19 bis 22.
    @ViewBuilder private var innen: some View {
        let e = state.schedule.first
        Group {
            switch nr {
            case 19: if let e { ShiftDetailSheet(target: .entry(e)) }
            case 20: if let e { ShiftRequestForm(action: .frage, entry: e, planned: true, model: info).task { await info.load(e) }.presentationDetents([.medium, .large]).schiftaSheet() }
            case 21: CorrectionSheet().fittedSheet()
            default: IncidentReportSheet().fittedSheet()
            }
        }
        .environmentObject(state).environmentObject(L10n.shared)
    }

    /// Eine ganze Seite, mit `-lang` doppelt so lang auf halber Größe.
    @ViewBuilder private var ganz: some View {
        let seite = SzenenSeiten.seite(nr, state).environment(\.pageShown, true)
        if Szenen.schalter("-lang") {
            GeometryReader { g in
                seite.frame(width: g.size.width, height: g.size.height * 2).scaleEffect(0.5, anchor: .topLeading).offset(x: g.size.width / 4)
            }
        } else { seite }
    }

    var body: some View {
        Group {
            if bereit, nr >= 30 { ganz }
            else if bereit { HomeView().environment(\.pageShown, true).sheet(isPresented: $blatt) { innen } } else { Palette.paper.ignoresSafeArea() }
        }
        .environmentObject(state)
        .environmentObject(L10n.shared)
        .environment(\.locale, Locale(identifier: L10n.shared.localeIdentifier))
        .tracking(-0.15)
        .tint(Palette.ink)
        .preferredColorScheme(Szenen.schalter("-dunkel") ? .dark : Szenen.ausStart != nil ? .light : state.theme.scheme)
        .onAppear { Szenen.fuellen(state, nr); bereit = true; if (19...22).contains(nr) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { blatt = true } } }
    }
}

/// Liste aller Szenen (Mehr, nur in der Entwickler-Fassung).
struct SzenenListe: View {
    @EnvironmentObject private var state: AppState
    @State private var offen: Szenen.Szene?
    /// Zählt hoch: das Beispiel baut sich ganz neu auf.
    @State private var lauf = 0
    private struct Gruppe { let name: String; let ids: [Int]; let ton: Color }
    private static let gruppen: [Gruppe] = [
        Gruppe(name: "Vor der Schicht", ids: [1, 2, 3, 4, 5, 14], ton: Spark.blue),
        Gruppe(name: "Während der Schicht", ids: [6, 7, 8, 15], ton: Spark.orange),
        Gruppe(name: "Nach der Schicht", ids: [9, 10, 11, 12, 13], ton: Spark.teal),
        Gruppe(name: "Als Leitung", ids: [16, 17, 18], ton: Spark.violet),
        Gruppe(name: "Fenster", ids: [19, 20, 21, 22], ton: Spark.pink),
    ]
    private static let zeichen: [Int: String] = [
        1: "calendar", 2: "calendar.badge.clock", 3: "timer", 4: "list.bullet", 5: "person.badge.plus", 6: "play.circle", 7: "pause.circle", 8: "forward.end",
        9: "arrow.right.circle", 10: "checkmark.circle", 11: "rectangle.expand.vertical", 12: "moon", 13: "clock", 14: "mappin.and.ellipse", 15: "questionmark.circle",
        16: "building.2", 17: "plus.circle", 18: "checklist", 19: "doc.text", 20: "bubble.left", 21: "clock.arrow.circlepath", 22: "cross.case",
    ]
    /// Kurze Namen für die Kacheln.
    private static let kurz: [Int: String] = [
        2: "Nächste an anderem Tag", 4: "Mehrere heute", 8: "Läuft, danach noch eine", 9: "Eine fertig, eine offen", 11: "Nächste geöffnet", 12: "Alles fertig, nichts offen",
        13: "Ohne Plan gearbeitet", 14: "Anderes Objekt", 16: "Neues Objekt", 17: "Noch kein Objekt", 18: "Aufgaben abnehmen",
    ]
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                // Was das hier ist, steht zuerst da (Stefan, 26.12.2026, 11:53: „Was ist das?").
                Text(verbatim: "So sieht „Heute“ in jeder Lage aus. Das ist die Lena aus dem Beispiel, nicht dein Konto. Nur in der Testfassung.")
                    .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).padding(.bottom, 6)
                ForEach(Self.gruppen, id: \.name) { g in
                    Text(verbatim: g.name).sectionHead().padding(.top, 14)
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 10, alignment: .top), GridItem(.flexible(), spacing: 10, alignment: .top)], spacing: 10) {
                        ForEach(Szenen.alle.filter { g.ids.contains($0.id) }) { s in
                            Button { Haptics.tap(); lauf += 1; Szenen.aktiv = s.id; offen = s } label: {
                                VStack(alignment: .leading, spacing: 0) {
                                    Image(systemName: Self.zeichen[s.id] ?? "sun.max").font(.mark(20, .regular)).foregroundStyle(g.ton).frame(height: 24)
                                    Spacer(minLength: 12)
                                    Text(verbatim: Self.kurz[s.id] ?? s.titel).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
                                }
                                .padding(14).frame(maxWidth: .infinity, minHeight: 104, alignment: .leading).cardGround(22).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle()).accessibilityHint(s.wann)
                        }
                    }
                }
            }
            .padding(Metrics.pagePadding)
        }
        .pageBackground().pageTitle("Zustände")
        .fullScreenCover(item: $offen, onDismiss: {
            Szenen.aktiv = nil; Szenen.wahl = nil
            // Das Beispiel hat sich als laufender Zustand der App eingetragen. Blieb das so, fehlten danach überall die echten Bilder und
            // Namen (A7, Stefan, 28.12.2026: „plötzlich anderes Konto, anderer Name").
            AppState.current = state
            Task { await SiteIconStore.shared.load(state, force: true); await state.refreshAll() }
        }) { s in
            SzenenBuehne(nr: s.id).id(lauf)
                .overlay(alignment: .bottom) {
                    // Klar als Beispiel erkennbar und mit einem Wort zu schließen (Stefan, 28.12.2026, 23:39: „plötzlich anderes Konto,
                    // anderer Name, nichts mehr klickbar"). Vorher stand hier nur Nummer und Titel.
                    // Seit 31.12.2026 steht auch da, wann es so aussieht, und „Zurücksetzen" stellt das Beispiel auf Anfang.
                    VStack(alignment: .leading, spacing: 12) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(verbatim: "Beispiel: " + s.titel).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            Text(verbatim: s.wann).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        HStack(spacing: 8) {
                            taste("Zurücksetzen", voll: false) { Szenen.aktiv = s.id; lauf += 1 }
                            taste("Schließen", voll: true) { offen = nil }
                        }
                    }
                    .padding(16).glassCard(28).padding(.horizontal, 14).padding(.bottom, 8)
                }
        }
    }

    private func taste(_ wort: String, voll: Bool, _ tun: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); tun() } label: {
            Text(verbatim: wort).font(.pt(15, .semibold)).foregroundStyle(voll ? Palette.keyGlyph : Palette.ink).lineLimit(1)
                .frame(maxWidth: .infinity, minHeight: 42).background(voll ? AnyShapeStyle(Palette.action) : AnyShapeStyle(Palette.fill), in: Capsule())
        }
        .buttonStyle(PressStyle())
    }
}
#endif
