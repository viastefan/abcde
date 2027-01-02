import SwiftUI

// MARK: - Auszahlung: Stand je Monat (`GET/POST /api/wages`, Server: lib/wage-pay.ts)
//
// Stefan, 02.01.2027: „Verdienst auszahlen geregelt, Anfrage bei verspäteter Auszahlung. Bezahlt, ausstehend usw. mit Farben. Admin
// bestätigt die Auszahlung." Drei Stände: offen (grau), fällig (gelb, nach dem Zahltag rot), ausgezahlt (grün). Die Leitung vermerkt
// „gezahlt", einzeln oder für alle; die Person sieht den Stand und fragt nach, wenn ein fälliger Lohn auf sich warten lässt.
// Hier fließt kein Geld und es stehen keine Bankdaten. Nichts davon geht an Nello oder ein Sprachmodell.

struct PayAskInfo: Decodable, Hashable {
    struct Answer: Decodable, Hashable { var text: String; var at: String?; var byName: String? }
    var month: String
    var email: String
    var name: String?
    var text: String?
    var at: String
    var count: Int?
    var answer: Answer?
    var closedAt: String?
}

struct PayInfo: Decodable, Hashable {
    /// "ohne-vertrag" | "offen" | "faellig" | "ausgezahlt"
    var state: String
    /// Spätester Zahltag, YYYY-MM-DD.
    var dueOn: String?
    var late: Bool?
    var daysLate: Int?
    var paidAt: String?
    var method: String?
    var paidByName: String?
    /// Hat die Person den Eingang bestätigt (true) oder gemeldet, dass er fehlt (false)?
    var received: Bool?
    var ask: PayAskInfo?
}

struct PayLine: Decodable, Identifiable, Hashable {
    var email: String?
    var name: String?
    /// "YYYY-MM"
    var month: String
    var status: String?
    var amount: Double?
    var minutes: Double?
    var shifts: Int?
    var shiftsOpen: Int?
    var hourlyRate: Double?
    var pay: PayInfo?
    var id: String { (email ?? "") + month }
}

struct PayLines: Decodable {
    var role: String?
    var month: String?
    var lines: LossyList<PayLine>?
}

/// Worte und Farben der Auszahlung, überall dieselben.
enum PaySay {
    /// Grau heißt: noch nichts zu tun.
    static func tone(_ p: PayInfo?) -> TagTone? {
        switch p?.state {
        case "ausgezahlt": return .green
        case "faellig": return p?.late == true ? .red : .yellow
        default: return nil
        }
    }
    /// Kräftige Farbe für Punkte und Striche.
    static func dot(_ p: PayInfo?) -> Color {
        switch p?.state {
        case "ausgezahlt": return Palette.go
        case "faellig": return p?.late == true ? Palette.danger : Spark.amber
        default: return Palette.ink.opacity(0.16)
        }
    }
    static func word(_ p: PayInfo?) -> String {
        switch p?.state {
        case "ausgezahlt": return T("Ausgezahlt")
        case "faellig": return p?.late == true ? T("Überfällig") : T("Fällig")
        case "ohne-vertrag": return T("Ohne Stundensatz")
        default: return T("Offen")
        }
    }
    static func dayOnly(_ iso: String?) -> String { ISODate.parse(iso).map { Fmt.dayMonth($0) } ?? "" }
    /// Ein Satz dazu: wann es fällig ist, seit wann überfällig, wann und wie ausgezahlt.
    static func line(_ p: PayInfo?) -> String {
        guard let p else { return "" }
        switch p.state {
        case "ausgezahlt":
            let day = dayOnly(p.paidAt)
            return (day.isEmpty ? T("Ausgezahlt") : T("Ausgezahlt am %@", day)) + ", " + Say.method(p.method)
        case "faellig":
            if p.late == true { let n = max(1, p.daysLate ?? 1); return n == 1 ? T("Seit 1 Tag überfällig") : T("Seit %d Tagen überfällig", n) }
            return p.dueOn.map { T("Spätestens am %@", Say.day($0)) } ?? T("Fällig")
        case "ohne-vertrag": return T("Noch kein Stundenlohn hinterlegt")
        default: return T("Der Monat läuft noch")
        }
    }
    static func monthShort(_ key: String) -> String {
        guard let d = Fmt.date(fromDayKey: key + "-01") else { return key }
        return d.formatted(.dateTime.month(.abbreviated).locale(Locale(identifier: L10n.shared.localeIdentifier)))
    }
}

/// Das Schild mit dem Stand: grau, gelb, rot oder grün.
struct PayTag: View {
    let pay: PayInfo?
    var body: some View {
        let tone = PaySay.tone(pay)
        Text(PaySay.word(pay)).font(.pt(14, .semibold)).lineLimit(1).fixedSize()
            .foregroundStyle(tone?.ink ?? Palette.soft)
            .padding(.horizontal, 10).frame(height: 26)
            .background(tone?.fill ?? Palette.ink.opacity(0.06), in: Capsule())
    }
}

// MARK: - Für die Person: die letzten Monate mit Stand

/// Auszahlung aus Sicht der Person: oben die Monate als Punkte in der Farbe ihres Stands, darunter je Monat Betrag, Stand und Zahltag.
/// Ist ein Lohn fällig, fragt eine kleine Taste bei der Leitung nach. Steht unter „Verdienst" und im Stundenzettel.
struct PayMonthsCard: View {
    @EnvironmentObject private var state: AppState
    /// Diesen Monat zeigt die Seite schon groß: hier steht dann nur sein Stand, nicht noch einmal der Betrag.
    var skipAmountOf: String? = nil
    @State private var lines: [PayLine] = []
    @State private var asking: PayLine?

    private var shown: [PayLine] {
        lines.filter { l in
            let s = l.pay?.state ?? "offen"
            return s != "ohne-vertrag" && ((l.amount ?? 0) > 0 || s == "faellig" || s == "ausgezahlt")
        }
    }

    var body: some View {
        // Ein Stapel statt einer Gruppe: auch leer gibt es ihn, sonst liefe das Laden nie an.
        VStack(spacing: 0) {
            if !shown.isEmpty {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    Text(T("Auszahlung")).sectionHead()
                    VStack(alignment: .leading, spacing: 0) {
                        if shown.count > 1 { dots.padding(.horizontal, 18).padding(.top, 18).padding(.bottom, 8) }
                        ForEach(shown) { row($0) }
                        Text(T("Der Lohn ist spätestens am 15. des Folgemonats fällig. Die App überweist nichts, sie zeigt den Stand."))
                            .font(.pt(14, .medium)).foregroundStyle(Palette.faint).fixedSize(horizontal: false, vertical: true)
                            .padding(.horizontal, 18).padding(.top, 8).padding(.bottom, 16)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cardGround(26).environment(\.onCard, true)
                }
            }
        }
        .task { await load() }
        .sheet(item: $asking, onDismiss: { Task { await load() } }) { l in PayAskSheet(line: l).fittedSheet() }
    }

    /// Jeder Monat eine Spalte: so hoch wie der Betrag, in der Farbe des Stands. Der älteste steht links.
    private var dots: some View {
        DotColumns(columns: shown.reversed().map { l in
            DotColumns.Column(id: l.month, label: PaySay.monthShort(l.month), value: max(0, l.amount ?? 0), tone: PaySay.dot(l.pay))
        }, most: 5, dot: 11)
    }

    private func row(_ l: PayLine) -> some View {
        let p = l.pay, ask = p?.ask
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(Say.month(l.month)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(PaySay.line(p)).font(.pt(14, .medium)).foregroundStyle(p?.late == true ? Palette.danger : Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 4) {
                    if l.month != skipAmountOf { Text(T("%@ brutto", Fmt.euro(l.amount ?? 0))).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize() }
                    PayTag(pay: p)
                }
            }
            if let ask, ask.closedAt == nil {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Nachgefragt am %@", PaySay.dayOnly(ask.at))).font(.pt(14, .semibold)).foregroundStyle(Palette.ink)
                    if let t = ask.text, !t.isEmpty { Text("„" + t + "“").font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                    if let a = ask.answer {
                        Text(T("Antwort von %@", a.byName ?? T("der Leitung")) + ": " + a.text).font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).padding(.top, 2)
                    }
                }
                .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            if p?.state == "faellig" {
                Button { Haptics.tap(); asking = l } label: {
                    Text(ask != nil && ask?.closedAt == nil ? T("Noch einmal nachfragen") : T("Bei der Leitung nachfragen")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 40).background(Palette.smallKey, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
            if p?.state == "ausgezahlt", p?.received == nil {
                NavigationLink { ProtectionView() } label: {
                    Text(T("Ist dein Lohn da? Hier bestätigen")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 40).background(Palette.smallKey, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(.horizontal, 18).padding(.vertical, 12)
        .accessibilityElement(children: .contain)
    }

    private func load() async {
        // Ohne Firma antwortet die Route mit einem Fehler; dann bleibt der Abschnitt weg.
        if let r: PayLines = try? await state.api.get("api/wages", query: ["scope": "mine"]) {
            withAnimation(.schifta) { lines = r.lines?.items ?? [] }
        }
    }
}

/// Kurze Nachricht an die Leitung, wenn ein fälliger Lohn noch nicht als ausgezahlt vermerkt ist.
struct PayAskSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let line: PayLine
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    var body: some View {
        FormSheet(title: T("Nach dem Lohn fragen"), button: T("Senden"), ready: true, busy: busy, error: error, go: send) {
            VStack(alignment: .leading, spacing: 6) {
                Text(Say.month(line.month) + ", " + T("%@ brutto", Fmt.euro(line.amount ?? 0))).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(PaySay.line(line.pay)).font(Typo.small).foregroundStyle(line.pay?.late == true ? Palette.danger : Palette.soft)
            }
            TextField(T("Nachricht, wenn du magst"), text: $text, axis: .vertical).lineLimit(1...6).fieldStyle()
            Text(T("Deine Leitung bekommt eine Nachricht und sieht die Frage bei deinem Lohn. Das geht einmal am Tag.")).font(Typo.small).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["action": "ask", "month": line.month, "text": text.trimmingCharacters(in: .whitespacesAndNewlines)]
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/wages", body: body)
                Haptics.notify(.success); dismiss()
                state.notice = T("Deine Frage ist bei der Leitung.")
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

// MARK: - Für die Leitung: wer ist ausgezahlt, wer wartet

/// „Löhne gezahlt" (Stefan, 02.01.2027): oben die Zahl, darunter jede Person als Punkt in der Farbe ihres Stands, wer nachgefragt hat,
/// und die eine Taste, die alle fälligen Löhne des Monats als gezahlt vermerkt. Einzeln geht es weiter an jeder Person darunter.
struct PayoutBoard: View {
    @EnvironmentObject private var state: AppState
    let month: String?
    /// Ändert sich, wenn die Seite darum herum neu geladen hat.
    var stamp: String = ""
    /// Danach lädt die Seite ihre Zeilen neu.
    var changed: () async -> Void = {}
    @State private var lines: [PayLine] = []
    @State private var askAll = false
    @State private var busy = false
    @State private var answering: PayLine?
    private struct All: Decodable {
        struct Skipped: Decodable { var name: String; var why: String }
        var paid: Int?
        var skipped: [Skipped]?
    }

    /// Nur wer in dem Monat etwas zu bekommen hat.
    private var people: [PayLine] { lines.filter { ($0.pay?.state ?? "offen") != "ohne-vertrag" && (($0.amount ?? 0) > 0 || ($0.shifts ?? 0) + ($0.shiftsOpen ?? 0) > 0) } }
    private var paid: Int { people.filter { $0.pay?.state == "ausgezahlt" }.count }
    private var due: [PayLine] { people.filter { $0.pay?.state == "faellig" } }
    private var late: Int { due.filter { $0.pay?.late == true }.count }
    private var asks: [PayLine] { people.filter { $0.pay?.ask != nil && $0.pay?.ask?.closedAt == nil && $0.pay?.state != "ausgezahlt" } }
    /// Wer mit „alle" vermerkt werden kann: freigegebene Zeiten sind da.
    private var ready: [PayLine] { people.filter { $0.pay?.state != "ausgezahlt" && ($0.shifts ?? 0) > 0 && $0.email?.lowercased() != ownCase } }
    /// Über den eigenen Lohn entscheidet eine eingeladene Leitung nicht selbst.
    private var ownCase: String? { state.company?.isOwner == true ? nil : state.me?.email.lowercased() }

    var body: some View {
        VStack(spacing: 0) {
            if let month, !people.isEmpty {
                DayCard(line: T("Auszahlung") + ", " + Say.month(month), number: "\(paid)", word: T("von %d ausgezahlt", people.count), icon: "geld") {
                    VStack(alignment: .leading, spacing: 10) {
                        DotRow(tones: people.sorted { order($0) < order($1) }.map { PaySay.dot($0.pay) }, height: 22)
                        legend
                    }
                    .padding(.bottom, 2)
                    if !asks.isEmpty {
                        VStack(spacing: 0) { ForEach(asks) { askRow($0) } }.padding(.vertical, 4).dayWell()
                    }
                    if !ready.isEmpty {
                        Button { Haptics.tap(); askAll = true } label: {
                            Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(ready.count == 1 ? T("1 Lohn als gezahlt vermerken") : T("Alle %d als gezahlt vermerken", ready.count)) } }
                                .font(.pt(17, .semibold)).foregroundStyle(Palette.keyGlyph).lineLimit(1).minimumScaleFactor(0.85)
                                .frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule()).contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(busy)
                    }
                    Text(hint(month)).font(.pt(14, .medium)).foregroundStyle(late > 0 ? Palette.danger : Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                .confirmationDialog(T("Löhne als gezahlt vermerken"), isPresented: $askAll, titleVisibility: .visible) {
                    Button(T("Überweisung")) { payAll(month, "ueberweisung") }
                    Button(T("Bar gegen Quittung")) { payAll(month, "bar") }
                    Button(T("Über das Lohnbüro")) { payAll(month, "lohnbuero") }
                    Button(T("Abbrechen"), role: .cancel) {}
                } message: { Text(T("Jede Person bekommt sofort Bescheid, dass ihr Lohn da ist. Die App überweist nichts.")) }
            }
        }
        .task(id: (month ?? "") + stamp) { await load() }
        .sheet(item: $answering, onDismiss: { Task { await load() } }) { l in PayAnswerSheet(line: l).fittedSheet() }
    }

    /// Überfällig zuerst, dann fällig, offen, ausgezahlt: so stehen die Farben in Gruppen.
    private func order(_ l: PayLine) -> Int {
        switch l.pay?.state {
        case "faellig": return l.pay?.late == true ? 0 : 1
        case "ausgezahlt": return 3
        default: return 2
        }
    }

    private var legend: some View {
        let open = people.count - paid - due.count
        let parts: [(Int, Color, String)] = [(late, Palette.danger, T("überfällig")), (due.count - late, Spark.amber, T("fällig")), (open, Palette.ink.opacity(0.16), T("offen")), (paid, Palette.go, T("ausgezahlt"))]
        return HStack(spacing: 14) {
            ForEach(Array(parts.filter { $0.0 > 0 }.enumerated()), id: \.offset) { _, p in
                HStack(spacing: 6) {
                    Circle().fill(p.1).frame(width: 10, height: 10)
                    Text("\(p.0) " + p.2).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                }
            }
            Spacer(minLength: 0)
        }
    }

    private func hint(_ month: String) -> String {
        if late > 0 { return late == 1 ? T("1 Lohn ist über dem Zahltag.") : T("%d Löhne sind über dem Zahltag.", late) }
        if let d = people.first?.pay?.dueOn, paid < people.count { return T("Zahltag spätestens am %@.", Say.day(d)) }
        return T("Alle Löhne dieses Monats sind als gezahlt vermerkt.")
    }

    private func askRow(_ l: PayLine) -> some View {
        let ask = l.pay?.ask
        return Button { Haptics.tap(); answering = l } label: {
            HStack(alignment: .top, spacing: 12) {
                Avatar(name: l.name ?? l.email ?? "", size: 40, email: l.email, opens: false, live: false)
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("%@ fragt nach", (l.name ?? "").components(separatedBy: " ").first ?? (l.name ?? ""))).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    if let t = ask?.text, !t.isEmpty { Text("„" + t + "“").font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(3).multilineTextAlignment(.leading) }
                    Text(ask?.answer == nil ? T("Antworten") : T("Beantwortet")).font(.pt(14, .semibold)).foregroundStyle(ask?.answer == nil ? Palette.link : Palette.soft)
                }
                Spacer(minLength: 0)
            }
            .padding(.leading, 10).padding(.trailing, 14).padding(.vertical, 9).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func payAll(_ month: String, _ method: String) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                let r: All = try await state.api.request("POST", "api/wages", body: ["action": "payAll", "month": month, "method": method])
                Haptics.notify(.success)
                let n = r.paid ?? 0, rest = r.skipped ?? []
                var said = n == 1 ? T("1 Lohn ist als gezahlt vermerkt.") : T("%d Löhne sind als gezahlt vermerkt.", n)
                if let first = rest.first { said += " " + T("Offen bleibt %@: %@.", first.name, first.why) }
                state.notice = said
                await load()
                await changed()
            } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        guard let month else { return }
        if let r: PayLines = try? await state.api.get("api/wages", query: ["month": month]) {
            withAnimation(.schifta) { lines = r.lines?.items ?? [] }
        }
    }
}

/// Die Leitung antwortet auf eine Anfrage, mit einem Satz.
struct PayAnswerSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let line: PayLine
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}
    private var first: String { (line.name ?? "").components(separatedBy: " ").first ?? (line.name ?? "") }

    var body: some View {
        FormSheet(title: T("Antwort an %@", first), button: T("Senden"), ready: text.trimmingCharacters(in: .whitespaces).count >= 2, busy: busy, error: error, go: send) {
            VStack(alignment: .leading, spacing: 6) {
                Text(Say.month(line.month) + ", " + PaySay.line(line.pay)).font(Typo.small).foregroundStyle(line.pay?.late == true ? Palette.danger : Palette.soft)
                if let t = line.pay?.ask?.text, !t.isEmpty { Text("„" + t + "“").font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                if let a = line.pay?.ask?.answer { Text(T("Zuletzt geantwortet: %@", a.text)).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
            }
            TextField(T("Zum Beispiel: Die Überweisung geht am Freitag raus."), text: $text, axis: .vertical).lineLimit(1...6).fieldStyle()
        }
    }

    private func send() {
        guard !busy, let email = line.email else { return }
        busy = true; error = nil
        let body: [String: Any] = ["action": "answer", "month": line.month, "email": email, "text": text.trimmingCharacters(in: .whitespacesAndNewlines)]
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/wages", body: body)
                Haptics.notify(.success); dismiss()
                state.notice = T("%@ hat deine Antwort.", first)
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
