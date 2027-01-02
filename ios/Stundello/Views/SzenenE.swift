#if DEBUG
import SwiftUI

// Szenen 190 bis 199 (02.01.2027): Lohn, Stundenzettel, Abwesenheiten, Versicherung, Freigaben, Objekte-Liste und der Datenschutz zwischen
// Mitarbeitern. Alles Beispieldaten auf dem Gerät, keine Anfrage verlässt die App.
//
//   190  Verdienst in der Mitarbeitersicht: der Server antwortet wie einer Leitung (alle Löhne), zu sehen ist nur das Eigene
//   191  Verdienst der Leitung                       mit -e2: Löhne der Leitung mit „Auszahlung" (gezahlt, fällig, Anfrage)
//   192  Stundenzettel mit Lohn-Grafik und Auszahlung
//   193  Blatt des Tages (Leitung gibt frei)         mit -e2: Schicht-Blatt eines Einsatzes mit Freigabe
//   194  Abwesenheiten in der Mitarbeitersicht: nur ich, mit Krank-Statistik und laufender Krankmeldung
//   195  Abwesenheiten der Leitung: wer fehlt heute und diese Woche
//   196  Zuschläge
//   197  Versicherung und Lohndaten, Mitarbeitersicht mit -e2: Leitung mit Schadenmeldungen
//   198  Schaden melden
//   199  Objekte-Liste in der Mitarbeitersicht       mit -e2: Objekte-Liste der Leitung
//
// In den Mitarbeiter-Szenen schickt der Beispiel-Server absichtlich zu viel (Zeilen der anderen): so zeigt das Bild, dass die App selbst
// nichts über andere anzeigt.

enum SzenenE {
    static let nummern = 190...199
    nonisolated static func zweite() -> Bool { ProcessInfo.processInfo.arguments.contains("-e2") }
    nonisolated private static func nr() -> Int { Szenen.aktiv ?? 0 }
    /// Diese Szenen zeigen die Leitungssicht.
    nonisolated static func leitung(_ nr: Int) -> Bool {
        switch nr {
        case 191, 193, 195, 196, 198: return true
        case 197, 199: return zweite()
        default: return false
        }
    }

    @MainActor @ViewBuilder
    static func seite(_ nr: Int, _ state: AppState) -> some View { Buehne(nr: nr) }

    // MARK: Zustand

    private static func lies<T: Decodable>(_ any: Any) -> T? {
        guard let d = try? JSONSerialization.data(withJSONObject: any) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }
    nonisolated private static func iso(_ minuten: Int) -> String { ISO8601DateFormatter().string(from: Date().addingTimeInterval(Double(minuten) * 60)) }
    nonisolated private static func uhr(_ minuten: Int) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"
        return f.string(from: Date().addingTimeInterval(Double(minuten) * 60))
    }
    nonisolated private static func tag(_ plus: Int) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Calendar.current.date(byAdding: .day, value: plus, to: Date()) ?? Date())
    }
    /// „YYYY-MM", so viele Monate zurück.
    nonisolated private static func monat(_ zurueck: Int) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM"
        return f.string(from: Calendar.current.date(byAdding: .month, value: -zurueck, to: Date()) ?? Date())
    }
    nonisolated private static let praxis = "Praxis Dr. Sommer"
    nonisolated private static let buero = "Büro am Stadtpark"
    nonisolated private static let kita = "Kita Sonnenhof"
    /// Das vierte Objekt trägt absichtlich einen langen Namen und keine Straße: so zeigt die Liste, dass der Name einzeilig bleibt.
    nonisolated private static let orte: [[String: Any]] = [
        ["name": "Praxis Dr. Sommer", "street": "Altstadt 12", "zip": "84028", "city": "Landshut", "lat": 48.5369, "lng": 12.1522, "radiusM": 150],
        ["name": "Büro am Stadtpark", "street": "Luitpoldstraße 26", "zip": "84034", "city": "Landshut", "lat": 48.5436, "lng": 12.1389, "radiusM": 150],
        ["name": "Kita Sonnenhof", "street": "Ringelstecherwiese 4", "zip": "84036", "city": "Kumhausen", "lat": 48.5270, "lng": 12.1660, "radiusM": 150],
        ["name": "Fitnesspark Isarauen mit Wellnessbereich", "city": "Landshut"]]

    /// Die Firma der Szene, so wie `GET /api/company` sie schickt.
    nonisolated private static func firma(_ chef: Bool) -> [String: Any] {
        let leute: [[String: Any]] = [["name": "Lena Hofer", "email": "lena@beispiel.de", "memberRole": "worker"], ["name": "Anna Berger", "email": "anna@beispiel.de", "memberRole": "worker"],
                                      ["name": "Marco Weiß", "email": "marco@beispiel.de", "memberRole": "worker"], ["name": "Stefan Huber", "email": "leitung@beispiel.de", "memberRole": "admin"]]
        let haus: [String: Any] = ["id": "beispiel", "name": "Glanzwerk Landshut", "ownerEmail": "leitung@beispiel.de", "tarif": "ultra", "industry": "Reinigung", "sites": orte]
        return ["company": haus, "isOwner": chef, "myMemberRole": chef ? "admin" : "worker", "members": leute]
    }

    /// Konto und Firma der Szene: Kraft (Lena) oder Leitung (Stefan Huber), dazu Plan, Schichten und Aufgaben.
    @MainActor static func fuellen(_ s: AppState, _ nr: Int) {
        let chef = leitung(nr)
        s.me = lies(["name": chef ? "Stefan Huber" : "Lena Hofer", "email": chef ? "leitung@beispiel.de" : "lena@beispiel.de", "role": chef ? "lead" : "solo"])
        s.company = lies(firma(chef))
        var plan: [[String: Any]] = [], schichten: [[String: Any]] = [], aufgaben: [[String: Any]] = []
        let ich = chef ? "leitung@beispiel.de" : "lena@beispiel.de"
        func einsatz(_ id: String, _ plus: Int, _ wo: String, _ von: String, _ bis: String, _ wer: String) -> [String: Any] {
            ["id": id, "date": tag(plus), "startTime": von, "endTime": bis, "label": wo, "title": wo, "userEmail": wer, "createdAt": iso(-60 * 40)]
        }
        func fertig(_ id: String, _ wo: String, _ von: Int, _ bis: Int, frei: String? = nil, grund: String? = nil) -> [String: Any] {
            var x: [String: Any] = ["id": id, "status": "done", "startAt": iso(von), "endAt": iso(bis), "label": wo]
            if let frei { var a: [String: Any] = ["status": frei]; if let grund { a["comment"] = grund }; x["approval"] = a }
            return x
        }
        switch nr {
        case 192:
            // Ein Monat Arbeit: die letzten drei Wochen, jeden zweiten Tag, die älteren schon freigegeben.
            for i in 0..<14 where i % 2 == 0 || i < 3 {
                let von = -(i * 1440 + 300), wo = [praxis, buero, kita][i % 3]
                schichten.append(fertig("w\(i)", wo, von, von + 180 + (i % 3) * 30, frei: i > 2 ? "freigegeben" : i == 2 ? "zurueck" : nil, grund: i == 2 ? "Bitte die Pause nachtragen." : nil))
            }
        case 199:
            plan = [einsatz("o1", 0, praxis, "17:00", "19:00", ich), einsatz("o2", 2, kita, "06:00", "09:30", ich)]
            if chef { plan.append(einsatz("o3", 1, buero, "07:00", "10:00", "anna@beispiel.de")) }
            schichten = [fertig("v1", buero, -1700, -1520, frei: "freigegeben"), fertig("v2", praxis, -4500, -4300, frei: "freigegeben")]
            aufgaben = [["id": "t1", "title": "Fenster im Wartezimmer", "siteName": praxis, "date": tag(0), "forEmail": ich, "areas": [["id": "a1", "label": "Wartezimmer", "done": false] as [String: Any]]],
                        ["id": "t2", "title": "Küche gründlich", "siteName": praxis, "date": tag(0), "forEmail": ich, "areas": [["id": "a2", "label": "Küche", "done": false] as [String: Any]]]]
        case 193:
            plan = [einsatz("e9", 0, buero, uhr(-330), uhr(-120), "anna@beispiel.de")]
        default: break
        }
        s.schedule = plan.compactMap { lies($0) }
        s.shifts = schichten.compactMap { lies($0) }
        s.tasks = aufgaben.compactMap { lies($0) }
    }

    /// Die Seite der Szene, erst wenn Konto und Firma stehen: sonst lädt sie mit der falschen Sicht.
    private struct Buehne: View {
        let nr: Int
        @EnvironmentObject private var state: AppState
        @State private var bereit = false
        @State private var blatt = false

        var body: some View {
            Group {
                if bereit { seite } else { Color.clear }
            }
            .onAppear {
                guard !bereit else { return }
                SzenenE.fuellen(state, nr)
                bereit = true
                if nr == 193 || nr == 198 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { blatt = true } }
            }
        }

        @ViewBuilder private var seite: some View {
            switch nr {
            case 190: NavigationStack { EarningsView() }
            case 191: NavigationStack { if SzenenE.zweite() { PayrollAdminView() } else { EarningsView() } }
            case 192: NavigationStack { TimesheetView() }
            case 193:
                Color.clear.pageBackground().sheet(isPresented: $blatt) {
                    if SzenenE.zweite(), let e = state.schedule.first { ShiftDetailSheet(target: .entry(e)) }
                    else { TimesheetDaySheet(id: "s1", email: "anna@beispiel.de").fittedSheet() }
                }
            case 194, 195: NavigationStack { AbsencesView() }
            case 196: NavigationStack { SurchargeView() }
            case 197: NavigationStack { StaffView() }
            case 198:
                Color.clear.pageBackground().sheet(isPresented: $blatt) {
                    ClaimFormSheet(policies: [StaffResponse.Policy(id: "1", kind: "haftpflicht", name: "Beispiel Versicherung", number: "HV-4711", until: nil, phone: nil)]).fittedSheet()
                }
            default: SitesView()
            }
        }
    }

    // MARK: Antworten statt Server

    /// Gibt es für diese Szene eine eigene Antwort? Sonst gilt, was `SzenenSeiten.antwort` für alle Seiten bereithält.
    nonisolated static func kennt(_ path: String, _ query: [String: String]) -> Bool { nummern.contains(Self.nr()) && antwort(path, query) != nil }

    nonisolated static func antwort(_ path: String, _ query: [String: String]) -> Any? {
        let n = Self.nr()
        guard nummern.contains(n) else { return nil }
        let lena: [String: Any] = ["email": "lena@beispiel.de", "name": "Lena Hofer"], anna: [String: Any] = ["email": "anna@beispiel.de", "name": "Anna Berger"]
        let marco: [String: Any] = ["email": "marco@beispiel.de", "name": "Marco Weiß"]
        switch path {
        // Die Firma bleibt die der Szene, auch wenn eine Seite sie neu lädt.
        case "api/company": return firma(leitung(n))
        case "api/sites" where n == 199:
            return ["sites": [["name": praxis, "icon": "praxis", "address": "Altstadt 12, 84028 Landshut"], ["name": buero, "icon": "buero", "address": "Luitpoldstraße 26, 84034 Landshut"],
                              ["name": kita, "icon": "kita", "address": "Ringelstecherwiese 4, 84036 Kumhausen"], ["name": "Fitnesspark Isarauen mit Wellnessbereich", "icon": "fitness"]]]
        case "api/wages/summary" where n == 190:
            // Wie ein alter Server einer Leitung antworten würde: alle drei. Die Seite zeigt nur die eigene Zeile.
            return ["role": "lead", "month": monat(0), "rows": [
                lena.merging(["hourlyRate": 15.0, "minutes": 1650, "baseAmount": 412.5, "nightAmount": 18.75, "sundayAmount": 31.2, "totalAmount": 462.45, "shiftsApproved": 9, "shiftsOpen": 1]) { a, _ in a },
                anna.merging(["hourlyRate": 15.5, "minutes": 1200, "totalAmount": 310.0, "shiftsApproved": 6, "shiftsOpen": 0]) { a, _ in a },
                marco.merging(["hourlyRate": 16.0, "minutes": 900, "totalAmount": 240.0, "shiftsApproved": 4, "shiftsOpen": 2]) { a, _ in a }]] as [String: Any]
        case "api/wages" where query["scope"] == "mine":
            let frage: [String: Any] = ["month": monat(2), "email": "lena@beispiel.de", "name": "Lena Hofer", "text": "Ist die Überweisung schon raus?", "at": iso(-1500), "count": 1,
                                        "answer": ["text": "Geht am Montag raus.", "at": iso(-900), "byName": "Stefan Huber"]]
            return ["role": "member", "lines": [
                ["month": monat(0), "status": "offen", "amount": 462.45, "shifts": 9, "shiftsOpen": 1, "pay": ["state": "offen", "dueOn": monat(-1) + "-15", "late": false] as [String: Any]] as [String: Any],
                ["month": monat(1), "status": "freigegeben", "amount": 1240.5, "shifts": 21, "shiftsOpen": 0, "pay": ["state": "faellig", "dueOn": monat(0) + "-15", "late": false] as [String: Any]] as [String: Any],
                ["month": monat(2), "status": "freigegeben", "amount": 1188.0, "shifts": 20, "shiftsOpen": 0, "pay": ["state": "faellig", "dueOn": monat(1) + "-15", "late": true, "daysLate": 18, "ask": frage] as [String: Any]] as [String: Any],
                ["month": monat(3), "status": "ausgezahlt", "amount": 1302.75, "shifts": 22, "shiftsOpen": 0, "pay": ["state": "ausgezahlt", "dueOn": monat(2) + "-15", "late": false, "paidAt": iso(-60 * 24 * 50), "method": "ueberweisung", "received": true] as [String: Any]] as [String: Any],
                ["month": monat(4), "status": "ausgezahlt", "amount": 1105.2, "shifts": 19, "shiftsOpen": 0, "pay": ["state": "ausgezahlt", "dueOn": monat(3) + "-15", "late": false, "paidAt": iso(-60 * 24 * 80), "method": "ueberweisung"] as [String: Any]] as [String: Any]]] as [String: Any]
        case "api/wages" where n == 191:
            let m = query["month"] ?? monat(1)
            let frage: [String: Any] = ["month": m, "email": "lena@beispiel.de", "name": "Lena Hofer", "text": "Ist die Überweisung schon raus?", "at": iso(-1500), "count": 1]
            return ["role": "lead", "month": m, "months": (0..<6).map { monat($0) }, "lines": [
                lena.merging(["month": m, "status": "freigegeben", "amount": 1240.5, "minutes": 4960, "shifts": 21, "shiftsOpen": 0, "hourlyRate": 15.0, "pay": ["state": "faellig", "dueOn": monat(0) + "-15", "late": false, "ask": frage] as [String: Any]]) { a, _ in a },
                anna.merging(["month": m, "status": "ausgezahlt", "amount": 980.0, "minutes": 3800, "shifts": 17, "shiftsOpen": 0, "hourlyRate": 15.5, "pay": ["state": "ausgezahlt", "dueOn": monat(0) + "-15", "late": false, "paidAt": iso(-2000), "method": "ueberweisung"] as [String: Any]]) { a, _ in a },
                marco.merging(["month": m, "status": "offen", "amount": 640.0, "minutes": 2400, "shifts": 10, "shiftsOpen": 2, "hourlyRate": 16.0, "pay": ["state": "faellig", "dueOn": monat(0) + "-15", "late": false] as [String: Any]]) { a, _ in a }]] as [String: Any]
        case "api/timesheet" where n == 192 && query["from"] != nil:
            // Dieselben Tage wie die Schichten der Szene, mit Stundenlohn und Betrag; die jüngsten warten noch auf die Freigabe.
            var rows: [[String: Any]] = []
            for i in 0..<14 where i % 2 == 0 || i < 3 {
                let von = -(i * 1440 + 300), min = 180 + (i % 3) * 30
                rows.append(["id": "w\(i)", "email": "lena@beispiel.de", "name": "Lena Hofer", "label": [praxis, buero, kita][i % 3], "status": "done", "startAt": iso(von), "endAt": iso(von + min),
                             "minutes": min, "rate": 15.0, "wage": Double(min) / 60 * 15.0, "locked": i > 2])
            }
            return ["rows": rows, "lead": false] as [String: Any]
        case "api/timesheet" where n == 193 && query["shift"] != nil:
            let zeile: [String: Any] = ["id": "s1", "email": "anna@beispiel.de", "name": "Anna Berger", "label": buero, "status": "done", "startAt": iso(-330), "endAt": iso(-150), "minutes": 165, "breakMinutes": 15,
                                        "plannedStart": uhr(-330), "plannedEnd": uhr(-120), "plannedMinutes": 210, "short": 45, "rate": 15.5, "wage": 42.63, "locked": false, "tasksDone": 3, "tasksAll": 4]
            let geschehen: [[String: Any]] = [["at": iso(-330), "kind": "start", "title": "Angefangen"], ["at": iso(-240), "kind": "pause", "title": "Pause", "text": "15 min"], ["at": iso(-225), "kind": "weiter", "title": "Weiter"],
                                              ["at": iso(-200), "kind": "aufgabe", "title": "Küche fertig"], ["at": iso(-150), "kind": "ende", "title": "Fertig", "text": "Kunde hat früher geschlossen"]]
            let saetze: [[String: String]] = [["area": "ort", "level": "fact", "text": "Am Objekt angefangen und beendet"], ["area": "zeit", "level": "finding", "text": "45 Minuten früher beendet als geplant"],
                                              ["area": "pause", "level": "fact", "text": "15 Minuten Pause"], ["area": "aufgaben", "level": "note", "text": "3 von 4 Aufgaben erledigt"]]
            return ["events": geschehen, "label": buero, "row": zeile,
                    "check": ["verdict": "ansehen", "points": [[String: Any]](), "ok": false, "texts": ["de": ["title": "1 Auffälligkeit", "findings": ["45 Minuten früher beendet als geplant"]] as [String: Any]]] as [String: Any],
                    "lines": ["de": saetze]] as [String: Any]
        case "api/timesheet" where n == 193 && query["day"] != nil:
            return ["day": tag(0), "lead": true, "rows": [["id": "s1", "email": "anna@beispiel.de", "name": "Anna Berger", "label": buero, "status": "done", "startAt": iso(-330), "endAt": iso(-150), "minutes": 165,
                                                          "breakMinutes": 15, "plannedStart": uhr(-330), "plannedEnd": uhr(-120), "plannedMinutes": 210, "short": 45, "rate": 15.5, "wage": 42.63, "locked": false] as [String: Any]]] as [String: Any]
        case "api/schedule/detail" where n == 193:
            return ["person": ["name": "Anna Berger", "email": "anna@beispiel.de", "me": false] as [String: Any], "planned": true, "shift": ["status": "done"], "canDecide": true,
                    "employer": ["id": "beispiel", "name": "Glanzwerk Landshut", "own": true] as [String: Any]] as [String: Any]
        case "api/absences" where n == 194:
            // Wie ein alter Server einer Leitung antworten würde: auch Annas Urlaub und Marcos Krankmeldung, dazu die Konten des Teams.
            // Zu sehen ist nur das Eigene.
            let meine: [[String: Any]] = [
                ["id": "a1", "kind": "krank", "from": tag(-1), "to": tag(1), "status": "beantragt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de"],
                ["id": "a2", "kind": "urlaub", "from": tag(12), "to": tag(18), "status": "genehmigt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de"],
                ["id": "a3", "kind": "krank", "from": tag(-64), "to": tag(-62), "status": "genehmigt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de"],
                ["id": "a4", "kind": "krank", "from": tag(-150), "to": tag(-149), "status": "genehmigt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de"],
                ["id": "a5", "kind": "urlaub", "from": tag(70), "to": tag(74), "status": "beantragt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de"]]
            let fremde: [[String: Any]] = [
                ["id": "b1", "kind": "urlaub", "from": tag(-1), "to": tag(4), "status": "genehmigt", "userName": "Anna Berger", "userEmail": "anna@beispiel.de"],
                ["id": "b2", "kind": "krank", "from": tag(0), "to": tag(1), "status": "beantragt", "userName": "Marco Weiß", "userEmail": "marco@beispiel.de", "note": "Rücken"]]
            return ["me": ["email": "lena@beispiel.de", "role": "lead"], "sickNoteFromDay": 3, "absences": meine + fremde,
                    "vacation": ["year": Int(tag(0).prefix(4)) ?? 2027, "entitlement": 24, "taken": 0, "approvedDays": 5, "pendingDays": 5, "remaining": 24, "confirmed": true, "rules": ["24 Tage im Jahr bei einer Fünf-Tage-Woche."]] as [String: Any],
                    "balances": [anna.merging(["entitlement": 24, "taken": 2, "planned": 4, "remaining": 18]) { a, _ in a }, marco.merging(["entitlement": 22, "taken": 0, "planned": 0, "remaining": 22]) { a, _ in a }]] as [String: Any]
        case "api/absences" where n == 195:
            let alle: [[String: Any]] = [
                ["id": "b1", "kind": "urlaub", "from": tag(-1), "to": tag(4), "status": "genehmigt", "userName": "Anna Berger", "userEmail": "anna@beispiel.de"],
                ["id": "b2", "kind": "krank", "from": tag(0), "to": tag(1), "status": "beantragt", "userName": "Marco Weiß", "userEmail": "marco@beispiel.de"],
                ["id": "b3", "kind": "urlaub", "from": tag(21), "to": tag(25), "status": "beantragt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de", "note": "Skiurlaub"],
                ["id": "b4", "kind": "urlaub", "from": tag(3), "to": tag(5), "status": "genehmigt", "userName": "Lena Hofer", "userEmail": "lena@beispiel.de"]]
            return ["me": ["email": "leitung@beispiel.de", "role": "lead"], "sickNoteFromDay": 3, "absences": alle,
                    "vacation": ["year": Int(tag(0).prefix(4)) ?? 2027, "entitlement": 30, "taken": 0, "approvedDays": 0, "pendingDays": 0, "remaining": 30, "confirmed": true, "rules": ["30 Tage im Jahr."]] as [String: Any],
                    "balances": [lena.merging(["entitlement": 24, "taken": 0, "planned": 3, "remaining": 21]) { a, _ in a }, anna.merging(["entitlement": 24, "taken": 2, "planned": 4, "remaining": 18]) { a, _ in a },
                                 marco.merging(["entitlement": 22, "taken": 0, "planned": 0, "remaining": 22, "confirmed": false]) { a, _ in a }]] as [String: Any]
        case "api/admin/payroll/settings" where n == 196:
            return ["settings": ["nightPct": 25, "earlyPct": 0, "sundayPct": 50, "holidayPct": 100, "nightFrom": "20:00", "nightTo": "06:00", "earlyFrom": "04:00", "earlyTo": "06:00"] as [String: Any]]
        case "api/staff" where n == 197 && query["claims"] != nil:
            return ["claims": [
                ["id": "c1", "kind": "glas", "what": "Beim Fensterputzen ist die Scheibe der Eingangstür gesprungen.", "day": tag(-3), "site": buero, "status": "gemeldet", "at": iso(-4000), "byName": "Stefan Huber",
                 "insurer": "Beispiel Versicherung", "history": [["at": iso(-4000), "status": "entwurf", "byName": "Stefan Huber"], ["at": iso(-3900), "status": "gemeldet", "byName": "Stefan Huber"]]] as [String: Any],
                ["id": "c2", "kind": "schluessel", "what": "Schlüssel zum Hintereingang verloren.", "day": tag(-40), "site": praxis, "status": "reguliert", "at": iso(-60000), "byName": "Stefan Huber"] as [String: Any]]]
        case "api/staff" where n == 197 && !zweite():
            // Wie ein alter Server einer Leitung antworten würde: mit der Liste des Teams. Die Seite zeigt nur die eigenen Angaben.
            let form: [String: Any] = ["birth": "1990-05-12", "street": "Altstadt 10", "zip": "84028", "city": "Landshut", "healthKind": "gesetzlich", "healthName": "AOK Bayern", "social": "", "socialNone": false,
                                       "birthName": "", "birthPlace": "", "birthCountry": "", "other": "nein", "taxId": "", "iban": "", "idNote": false]
            return ["role": "lead", "country": "DE", "me": ["form": form, "missing": ["iban", "idNote"], "at": iso(-90), "ends": ["social": "•••• 103", "taxId": "•••• 719"]] as [String: Any],
                    "people": [anna.merging(["missing": ["iban"]]) { a, _ in a }, marco.merging(["missing": ["birth", "address"]]) { a, _ in a }],
                    "firm": ["betriebsnummer": "12345678", "policies": [["id": "1", "kind": "haftpflicht", "name": "Beispiel Versicherung"]]] as [String: Any]] as [String: Any]
        default: return nil
        }
    }
}
#endif
