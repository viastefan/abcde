#if DEBUG
import SwiftUI

// Szenen 180 bis 189 (Agent D, 02.01.2027): Material, Chat, Nachrichten, kleine Meldung. Alles Beispieldaten auf dem Gerät.
//  180 Material melden: gewählter Begriff mit Notizfeld („die blauen, 60 l")
//  181 Material bei der Leitung: dringend (gelb-orange), neu gemeldet (Farbe der App), bestellt, ist da (grün)
//  182 Material, langer Verlauf: die neuesten drei, darunter die Monate
//  183 Chat: Eingabe aus Glas, Plus ohne Kreis, „bearbeitet", „Nachricht zurückgezogen", Marke „Termin geändert"
//  184 Nachricht im eigenen Blatt: dringend, mit „Antworten" und „Zum Material"
//  185 Nachricht im eigenen Blatt: Einladung (grün), ohne Ziel
//  186 Kleine Meldung unten über der Such-Pille („Erinnerung ist raus.")
//  187 Ohne Netz: der graue Hinweis
//  188 Spur am Ziel: „Dringend" in derselben Farbe auf der Material-Seite
//  189 „Neue Nachricht": an wen? (Plus im Chat)
enum SzenenD {
    /// Diese Szenen zeigen die Sicht der Leitung. Die Rolle wird hier selbst gesetzt, unabhängig von der Liste in `SzenenSeiten`.
    private static let lead: Set<Int> = [181, 182, 184, 186, 187, 188]
    nonisolated static var aktiv: Bool { (180...189).contains(Szenen.aktiv ?? 0) }

    @MainActor @ViewBuilder
    static func seite(_ nr: Int, _ state: AppState) -> some View {
        Group {
            switch nr {
            case 180: Blatt { MaterialNewSheet(first: "Müllbeutel", firstNote: "die blauen, 60 l", onDone: {}).fittedSheet() }
            case 181: NavigationStack { MaterialNativeView() }
            case 182: NavigationStack { MaterialNativeView(historyOpen: true) }
            case 183: NavigationStack { ChatThreadView(person: ChatPerson(name: "Stefan Huber", email: "leitung@beispiel.de", role: "lead")) }
            case 184: Blatt { NoteSheet(pack: InboxPack(all: [note(dringend)]), fresh: true, go: {}, reply: {}, delete: {}).fittedSheet() }
            case 185: Blatt { NoteSheet(pack: InboxPack(all: [note(einladung)]), fresh: true, go: {}, reply: {}, delete: {}).fittedSheet() }
            case 186: Meldung(text: T("Erinnerung ist raus."))
            case 187: Meldung(text: APIError.transport.errorDescription ?? "")
            case 188: NavigationStack { MaterialNativeView() }.notice(.constant(nil)).onAppear { NoteTrail.shared.holds = true; NoteTrail.shared.follow(note(dringend)) }
            default: Blatt { ChatPickSheet(people: personen) { _ in }.fittedSheet() }
            }
        }
        .onAppear {
            guard lead.contains(nr), state.me?.role != "lead" else { return }
            state.me?.role = "lead"
            state.company?.isOwner = true
            state.company?.myMemberRole = "admin"
        }
    }

    /// Ein Blatt über dem Startbild, wie in `SzenenSeiten`.
    private struct Blatt<C: View>: View {
        @ViewBuilder let inhalt: () -> C
        @State private var offen = false
        var body: some View { WelcomeView().sheet(isPresented: $offen) { inhalt() }.onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { offen = true } } }
    }

    /// Die Hauptseite mit der kleinen Meldung. In der App hängt sie an der Wurzel (`RootView`), hier an der Szene.
    private struct Meldung: View {
        @EnvironmentObject private var state: AppState
        let text: String
        var body: some View {
            MainTabView().notice($state.notice)
                .onAppear {
                    NoteTrail.shared.holds = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { state.notice = text }
                }
        }
    }

    // MARK: Beispieldaten

    nonisolated private static func iso(_ minuten: Int) -> String { ISO8601DateFormatter().string(from: Date().addingTimeInterval(Double(minuten) * 60)) }
    private static func note(_ any: [String: Any]) -> AppNotification { try! JSONDecoder().decode(AppNotification.self, from: JSONSerialization.data(withJSONObject: any)) }

    private static var dringend: [String: Any] {
        ["id": "d1", "kind": "material.request", "title": "Dringend: Material für Praxis Dr. Sommer von Anna Berger", "body": "Müllbeutel × 2 (die blauen, 60 l), Handschuhe × 1 (Größe M). Notiz: Bitte bis Freitag, die alten reißen.",
         "createdAt": iso(-14), "level": "dringend", "replyTo": "anna@beispiel.de", "ref": ["type": "material", "id": "m1", "email": "anna@beispiel.de"]]
    }
    private static var einladung: [String: Any] {
        ["id": "e1", "kind": "invite", "title": "Einladung zu „Glanzwerk Landshut\"", "body": "Stefan lädt dich als Mitarbeiterin ein. Du siehst deine Einsätze, deine Zeiten und kannst Material melden.", "createdAt": iso(-40)]
    }
    private static var personen: [ChatPerson] {
        [ChatPerson(name: "Alle im Team", email: "room:alle", role: "room", site: nil, members: [ChatMate(name: "Anna Berger", email: "anna@beispiel.de"), ChatMate(name: "Marco Weiß", email: "marco@beispiel.de")]),
         ChatPerson(name: "Stefan Huber", email: "leitung@beispiel.de", role: "lead"), ChatPerson(name: "Anna Berger", email: "anna@beispiel.de", role: "solo"), ChatPerson(name: "Marco Weiß", email: "marco@beispiel.de", role: "solo")]
    }

    /// `GET api/materials`: je Stand eine Meldung, dazu ein langer Verlauf über drei Monate.
    nonisolated static var material: [String: Any] {
        func posten(_ label: String, _ qty: String, _ note: String? = nil) -> [String: Any] { note.map { ["label": label, "qty": qty, "note": $0] } ?? ["label": label, "qty": qty] }
        var liste: [[String: Any]] = [
            ["id": "m1", "userEmail": "anna@beispiel.de", "userName": "Anna Berger", "siteName": "Praxis Dr. Sommer", "urgent": true, "status": "offen", "createdAt": iso(-14),
             "items": [posten("Müllbeutel", "2", "die blauen, 60 l"), posten("Handschuhe", "1", "Größe M")], "note": "Bitte bis Freitag, die alten reißen."],
            ["id": "m2", "userEmail": "lena@beispiel.de", "userName": "Lena Hofer", "siteName": "Büro am Stadtpark", "status": "offen", "createdAt": iso(-95),
             "items": [posten("Toilettenpapier", "3", "3-lagig"), posten("Seife", "1")]],
            ["id": "m3", "userEmail": "marco@beispiel.de", "userName": "Marco Weiß", "siteName": "Kita Sonnenhof", "status": "bestellt", "createdAt": iso(-60 * 26), "statusAt": iso(-60 * 20), "orderedAt": iso(-60 * 20),
             "items": [posten("Glasreiniger", "3", "Flaschen")]],
            ["id": "m4", "userEmail": "anna@beispiel.de", "userName": "Anna Berger", "siteName": "Praxis Dr. Sommer", "status": "erledigt", "createdAt": iso(-60 * 40), "statusAt": iso(-200), "doneAt": iso(-200),
             "items": [posten("Mikrofasertücher", "10", "blau und gelb")]],
        ]
        let frueher: [(String, String, String?, String, Int)] = [
            ("Müllbeutel", "4", "120 l, schwarz", "Praxis Dr. Sommer", 3), ("Handschuhe", "2", "Größe L", "Kita Sonnenhof", 6), ("Sanitärreiniger", "2", nil, "Büro am Stadtpark", 9),
            ("Papierhandtücher", "6", "Z-Falz", "Praxis Dr. Sommer", 19), ("Seife", "3", "Nachfüllpack", "Kita Sonnenhof", 24), ("Allzweckreiniger", "1", nil, "Büro am Stadtpark", 33),
            ("Toilettenpapier", "8", nil, "Praxis Dr. Sommer", 41), ("Schwämme", "5", "mit Vlies", "Kita Sonnenhof", 52), ("Müllbeutel", "2", "die blauen, 60 l", "Büro am Stadtpark", 67),
        ]
        for (i, f) in frueher.enumerated() {
            let wann = iso(-60 * 24 * f.4)
            liste.append(["id": "alt\(i)", "userEmail": i % 2 == 0 ? "anna@beispiel.de" : "lena@beispiel.de", "userName": i % 2 == 0 ? "Anna Berger" : "Lena Hofer", "siteName": f.3, "status": "erledigt",
                          "createdAt": iso(-60 * 24 * (f.4 + 2)), "statusAt": wann, "doneAt": wann, "items": [posten(f.0, f.1, f.2)]])
        }
        return ["orders": liste]
    }

    /// `GET api/chat?with=…`: geändert, zurückgezogen, mit Marke.
    nonisolated static var gespraech: [String: Any] {
        let ich = "lena@beispiel.de", chef = "leitung@beispiel.de"
        return ["messages": [
            ["id": "c1", "fromEmail": chef, "fromName": "Stefan Huber", "toEmail": ich, "body": "Guten Morgen Lena, kurze Info zu morgen.", "createdAt": iso(-62), "readAt": iso(-60)],
            ["id": "c2", "fromEmail": chef, "fromName": "Stefan Huber", "toEmail": ich, "body": "Die Schicht in der Praxis ist auf 9 Uhr verschoben, der Schlüssel liegt am Empfang.", "createdAt": iso(-61), "readAt": iso(-60), "mark": "termin"],
            ["id": "c3", "fromEmail": ich, "fromName": "Lena Hofer", "toEmail": chef, "body": "", "createdAt": iso(-40), "readAt": iso(-39), "retractedAt": iso(-38), "removedAt": iso(-38)],
            ["id": "c4", "fromEmail": ich, "fromName": "Lena Hofer", "toEmail": chef, "body": "Passt, ich bin um 9 da. Die blauen Müllbeutel sind übrigens fast leer.", "createdAt": iso(-9), "readAt": iso(-8), "editedAt": iso(-7)],
            ["id": "c5", "fromEmail": chef, "fromName": "Stefan Huber", "toEmail": ich, "body": "Danke dir, ich bestelle sie heute.", "createdAt": iso(-3)],
        ] as [[String: Any]]]
    }
}
#endif
