import SwiftUI

// MARK: - Lohn und Zeiten geschützt (`GET/POST /api/protection`)

/// Gegenstück zu Protection.tsx (Stefan, 16.12.2026): Der Lohn ändert sich nur über eine
/// Vertragsänderung, der die Person zustimmt. Die Prüfung von Ort und Zeit gibt nur Hinweise,
/// entscheiden tut ein Mensch. Beide Seiten sehen denselben Wortlaut.
struct ProtectionData: Decodable {
    struct Terms: Decodable, Hashable { var hourlyRate: Double; var kind: String?; var hoursPerWeek: Double? }
    struct Change: Decodable, Identifiable, Hashable {
        var id: String; var email: String; var name: String
        var before: Terms; var after: Terms
        var from: String; var reason: String?; var status: String
        var byName: String?; var comment: String?; var belowMinimum: Double?
    }
    struct Point: Decodable, Hashable { var code: String; var level: String; var n: Double?; var name: String? }
    /// `ok` und `texts` kommen seit der Schicht-Bestätigung (30.12.2026) dazu: was der Server zusätzlich gefunden hat
    /// (Beanstandung, offene Aufgaben, früher beendet), in fertigen Sätzen je Sprache.
    struct Words: Decodable, Hashable { var findings: [String]?; var sentence: String? }
    struct Check: Decodable, Hashable {
        var verdict: String; var points: [Point]; var ok: Bool?; var texts: [String: Words]?
        /// Sätze der Auffälligkeiten in der Sprache der App, sonst deutsch.
        var findings: [String] {
            let lang = String(L10n.shared.localeIdentifier.prefix(2))
            return (texts?[lang] ?? texts?["de"])?.findings ?? []
        }
        var flagged: Bool { ok == false || verdict == "ansehen" || points.contains { $0.level == "hinweis" } }
    }
    struct Note: Decodable, Hashable { var text: String }
    struct CheckedShift: Decodable, Identifiable, Hashable {
        var id: String; var email: String; var name: String; var startAt: String; var label: String?
        var check: Check; var note: Note?
        var hints: [Point] { check.points.filter { $0.level == "hinweis" } }
    }
    struct Span: Decodable, Hashable { var startAt: String; var endAt: String?; var minutes: Int }
    struct Reply: Decodable, Hashable { var ok: Bool; var text: String? }
    struct Fix: Decodable, Identifiable, Hashable {
        var id: String; var name: String; var label: String?; var reason: String?; var byName: String
        var before: Span?; var after: Span; var answer: Reply?
    }
    struct Receipt: Decodable, Identifiable, Hashable {
        var month: String; var email: String; var name: String; var amount: Double; var paidAt: String; var method: String?; var receipt: Reply?
        var id: String { email + month }
    }
    struct Next: Decodable, Hashable { var from: String; var hourlyRate: Double }
    struct Current: Decodable, Hashable { var rate: Double?; var kind: String?; var hoursPerWeek: Double?; var state: String?; var next: Next? }
    struct Person: Decodable, Identifiable, Hashable { var email: String; var name: String; var terms: Current; var id: String { email } }
    struct Entry: Decodable, Identifiable, Hashable { var no: Int; var at: String; var text: String; var by: String?; var id: Int { no } }
    struct Chain: Decodable { var ok: Bool; var count: Int }
    struct Offer: Decodable, Hashable { var hourlyRate: Double; var kind: String?; var hoursPerWeek: Double?; var startDate: String?; var byName: String? }

    var role: String
    var name: String?
    var chain: Chain
    var changes: LossyList<Change>?
    var shifts: LossyList<CheckedShift>?
    var log: LossyList<Entry>?
    var people: LossyList<Person>?
    var fixes: LossyList<Fix>?
    var receipts: LossyList<Receipt>?
    var terms: Current?
    var offer: Offer?
    var checked: Int?
}

enum Say {
    static func day(_ key: String) -> String {
        guard let d = Fmt.date(fromDayKey: key) else { return key }
        return Fmt.dayMonth(d) + " " + String(key.prefix(4))
    }
    static func weekday(_ iso: String) -> String { ISODate.parse(iso).map { Fmt.dayShort($0) } ?? "" }
    static func month(_ key: String) -> String { Fmt.date(fromDayKey: key + "-01").map { Fmt.month($0) } ?? key }
    static func stamp(_ iso: String) -> String {
        guard let d = ISODate.parse(iso) else { return "" }
        return Fmt.dayMonth(d) + ", " + Fmt.time(d)
    }
    static func kind(_ k: String?) -> String {
        switch (k ?? "").lowercased() {
        case "minijob": return T("Minijob")
        case "teilzeit": return T("Teilzeit")
        case "vollzeit": return T("Vollzeit")
        case "aushilfe": return T("Aushilfe")
        default: return k ?? ""
        }
    }
    static func span(_ s: ProtectionData.Span) -> String {
        Fmt.time(iso: s.startAt) + "–" + Fmt.time(iso: s.endAt) + " (" + Money.hours(s.minutes) + ")"
    }
    static func method(_ m: String?) -> String {
        m == "bar" ? T("Bar gegen Quittung") : m == "lohnbuero" ? T("Über das Lohnbüro") : T("Überweisung")
    }
    static func far(_ n: Double?) -> String {
        let m = n ?? 0
        return m >= 1000 ? (m / 1000).formatted(.number.precision(.fractionLength(0...1))) + " km" : "\(Int(m)) m"
    }
    static func point(_ p: ProtectionData.Point) -> String {
        let n = Int(p.n ?? 0)
        switch p.code {
        case "ort.start.ok": return T("Am Objekt angefangen")
        case "ort.ende.ok": return T("Am Objekt beendet")
        case "ort.start.weit": return T("%@ vom Objekt entfernt angefangen", far(p.n))
        case "ort.ende.weit": return T("%@ vom Objekt entfernt beendet", far(p.n))
        case "ort.ohne": return T("Ohne Standort erfasst")
        case "ort.kuenstlich": return T("Das Gerät meldet einen künstlichen Standort")
        case "plan.ok": return T("Passt zum Plan")
        case "plan.ohne": return T("Stand nicht im Plan")
        case "plan.frueher": return T("%d Minuten vor dem Plan angefangen", n)
        case "plan.laenger": return T("%d Minuten länger als geplant", n)
        case "zeit.doppelt": return T("Überschneidet sich mit einer anderen Schicht")
        case "zeit.lang": return T("Mehr als 10 Stunden Arbeit")
        case "zeit.pause": return T("Weniger als %d Minuten Pause", n)
        case "zeit.sprung": return T("%d km in zu kurzer Zeit seit der letzten Schicht", n)
        case "zeit.offline": return T("Ohne Netz erfasst")
        case "zeit.nachtrag": return T("Nachgetragen")
        default: return p.code
        }
    }
}

struct ProtectionView: View {
    @EnvironmentObject private var state: AppState
    @State private var data: ProtectionData?
    @State private var failed = false
    @State private var amend: ProtectionData.Person?
    @State private var answer: ProtectionData.Change?
    @State private var signing = false
    @State private var openShift: String?
    @State private var explain = ""
    @State private var all = false
    private struct Ok: Decodable {}

    private var lead: Bool { data?.role == "lead" }
    private var changes: [ProtectionData.Change] { data?.changes?.items ?? [] }
    private var waiting: [ProtectionData.Change] { changes.filter { $0.status == "offen" } }
    private var past: [ProtectionData.Change] { Array(changes.filter { $0.status != "offen" }.prefix(6)) }
    /// Person: was sie noch nicht beantwortet hat. Leitung: was strittig ist.
    private var fixes: [ProtectionData.Fix] { (data?.fixes?.items ?? []).filter { lead || $0.answer == nil } }
    private var receipts: [ProtectionData.Receipt] { (data?.receipts?.items ?? []).filter { lead || $0.receipt?.ok != true } }
    private var shifts: [ProtectionData.CheckedShift] { data?.shifts?.items ?? [] }

    /// Nur eine blaue Taste auf der Seite: was zuerst eine Antwort braucht.
    private var mainKey: String {
        if data?.offer != nil { return "offer" }
        if !lead, let a = waiting.first { return "aend-" + a.id }
        if !lead, let r = receipts.first { return "lohn-" + r.month }
        if !lead, let f = fixes.first { return "korr-" + f.id }
        return "erklaeren"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                if let d = data {
                    if d.offer != nil || !waiting.isEmpty || !fixes.isEmpty || !receipts.isEmpty { openSection(d) }
                    wageSection(d)
                    timeSection(d)
                    logSection(d)
                } else if failed {
                    EmptyState(symbol: "wifi.slash", title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen."))
                } else {
                    SkeletonCards(count: 3, height: 130)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .pageBackground()
        .pageTitle(T("Lohn und Zeiten"))
        .refreshable { await load() }
        .task { await load() }
        .sheet(item: $amend, onDismiss: reload) { AmendSheet(person: $0) }
        .sheet(item: $answer, onDismiss: reload) { AnswerSheet(change: $0, name: data?.name ?? "") }
        .sheet(isPresented: $signing, onDismiss: reload) { if let o = data?.offer { OfferSheet(offer: o, name: data?.name ?? "") } }
    }

    private func title(_ t: String, _ sub: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(t).sectionHead()
            if let sub { Text(sub).font(Typo.body).foregroundStyle(Palette.soft) }
        }
    }

    private func pill(_ t: String, filled: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(filled ? Palette.pickedInk : Palette.ink)
                .padding(.horizontal, 18).frame(minHeight: 44).background(filled ? Palette.picked : Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    // Wartet auf Zustimmung
    private func openSection(_ d: ProtectionData) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            title(T("Braucht eine Antwort"))
            if let o = d.offer {
                Card { HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(T("Dein Arbeitsvertrag")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(T("%@ je Stunde", Money.eur(o.hourlyRate)) + ", " + Say.kind(o.kind)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                    pill(T("Ansehen"), filled: true) { signing = true }
                } }
            }
            ForEach(waiting) { a in
                Card { HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(lead ? a.name : T("Änderung an deinem Vertrag")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(line(a)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                    if lead { pill(T("Zurückziehen"), filled: false) { post(["action": "withdraw", "id": a.id]) } }
                    else { pill(T("Ansehen"), filled: mainKey == "aend-" + a.id) { answer = a } }
                } }
            }
            ForEach(receipts) { receiptCard($0) }
            ForEach(fixes) { fixCard($0) }
        }
    }

    private func receiptCard(_ r: ProtectionData.Receipt) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(lead ? T("%@ hat den Lohn nicht bekommen", r.name) : r.receipt == nil ? T("Ist dein Lohn da?") : T("Du hast gemeldet, dass er fehlt")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(Say.month(r.month) + ", " + Money.eur(r.amount) + ", " + Say.method(r.method)).font(Typo.small).foregroundStyle(Palette.soft)
                    if let t = r.receipt?.text, !t.isEmpty { Text(T("Antwort: %@", t)).font(Typo.small).foregroundStyle(Palette.soft) }
                }
                if !lead {
                    YesNo(yes: r.receipt == nil ? T("Ja, ist da") : T("Jetzt ist er da"), no: r.receipt == nil ? T("Fehlt") : nil, ask: T("Notiz dazu (freiwillig)"), must: false, main: mainKey == "lohn-" + r.month) { ok, text in
                        post(["action": "receipt", "month": r.month, "ok": ok, "text": text])
                    }
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func fixCard(_ x: ProtectionData.Fix) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(lead ? T("%@ widerspricht einer Korrektur", x.name) : T("%@ hat deine Zeit korrigiert", x.byName)).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text((x.label.map { $0 + ", " } ?? "") + Say.weekday(x.after.startAt)).font(Typo.small).foregroundStyle(Palette.soft)
                    if let b = x.before { Text(T("Bisher") + " " + Say.span(b)).font(Typo.body).foregroundStyle(Palette.soft) }
                    Text(T("Jetzt") + " " + Say.span(x.after)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                    if let r = x.reason { Text(T("Grund") + ": " + r).font(Typo.small).foregroundStyle(Palette.soft) }
                    if let t = x.answer?.text { Text(T("Antwort: %@", t)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink) }
                }
                if !lead {
                    YesNo(yes: T("Stimmt"), no: T("Stimmt nicht"), ask: T("Was stimmt nicht?"), must: true, main: mainKey == "korr-" + x.id) { ok, text in
                        post(["action": "fix", "shiftId": x.id, "ok": ok, "text": text])
                    }
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func line(_ a: ProtectionData.Change) -> String {
        T("%1$@ auf %2$@ ab %3$@", Money.eur(a.before.hourlyRate), Money.eur(a.after.hourlyRate), Say.day(a.from))
    }

    // Lohn festgeschrieben
    private func wageSection(_ d: ProtectionData) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            title(T("Lohn festgeschrieben"), lead ? T("Löhne ändern sich nur im Vertrag. Es gilt, sobald die Person zustimmt. Arbeit von davor behält ihren Lohn.") : T("Niemand kann deinen Lohn ohne dich ändern. Weniger Lohn rückwirkend gibt es nicht."))
            if lead {
                Card(padding: 8) {
                    VStack(spacing: 0) {
                        ForEach(d.people?.items ?? []) { p in
                            HStack(spacing: 12) {
                                Avatar(name: p.name, size: 42, email: p.email)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(p.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                    Text(p.terms.rate.map { T("%@ je Stunde", Money.eur($0)) } ?? T("Noch kein Vertrag")).font(Typo.small).foregroundStyle(Palette.soft)
                                    if let n = p.terms.next { Text(T("Ab %1$@: %2$@", Say.day(n.from), Money.eur(n.hourlyRate))).font(Typo.small).foregroundStyle(Palette.soft) }
                                }
                                Spacer(minLength: 0)
                                if p.terms.rate != nil && !waiting.contains(where: { $0.email == p.email }) { pill(T("Ändern"), filled: false) { amend = p } }
                            }
                            .padding(.horizontal, 10).frame(minHeight: 64)
                        }
                    }
                }
            } else {
                Card {
                    HStack(spacing: 14) {
                        Image("i3d-vertrag").resizable().scaledToFit().frame(width: 44, height: 44)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(d.terms?.rate.map { T("%@ je Stunde", Money.eur($0)) } ?? T("Noch kein Lohn hinterlegt")).font(.pt(20, .heavy)).foregroundStyle(Palette.ink)
                            if let n = d.terms?.next { Text(T("Ab %1$@: %2$@", Say.day(n.from), Money.eur(n.hourlyRate))).font(Typo.body).foregroundStyle(Palette.soft) }
                        }
                        Spacer(minLength: 0)
                    }
                }
            }
            ForEach(past) { a in
                Card {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(lead ? a.name : T("Vertragsänderung")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Spacer()
                            Text(status(a.status)).font(.pt(15, .bold)).foregroundStyle(Palette.soft)
                        }
                        Text(line(a)).font(Typo.small).foregroundStyle(Palette.soft)
                        if let c = a.comment, !c.isEmpty { Text(T("Antwort: %@", c)).font(Typo.small).foregroundStyle(Palette.soft) }
                    }
                }
            }
        }
    }

    private func status(_ s: String) -> String {
        s == "angenommen" ? T("Zugestimmt") : s == "abgelehnt" ? T("Abgelehnt") : T("Zurückgezogen")
    }

    // Ort und Zeit geprüft
    private func timeSection(_ d: ProtectionData) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            title(T("Ort und Zeit geprüft"), lead ? T("Stundello prüft jede Schicht. Hier steht nur, was du dir ansehen solltest. Entscheiden tust immer du.") : T("Das sieht auch deine Leitung, im selben Wortlaut. Ein Hinweis ändert nichts an deiner Zeit."))
            if shifts.isEmpty {
                Card { Text(lead && (d.checked ?? 0) > 0 ? T("Alle %d Schichten der letzten 30 Tage passen.", d.checked ?? 0) : T("Noch keine beendeten Schichten in den letzten 30 Tagen.")).font(Typo.strong).foregroundStyle(Palette.ink) }
            }
            ForEach(all ? shifts : Array(shifts.prefix(4))) { s in shiftCard(s) }
            if shifts.count > 4 {
                Button { withAnimation(.schifta) { all.toggle() } } label: {
                    Text(all ? T("Weniger zeigen") : T("Alle %d zeigen", shifts.count)).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44)
                }.buttonStyle(PressStyle())
            }
        }
    }

    private func shiftCard(_ s: ProtectionData.CheckedShift) -> some View {
        let on = openShift == s.id
        let hints = s.hints
        return Card {
            VStack(alignment: .leading, spacing: 12) {
                Button { Haptics.select(); explain = ""; withAnimation(.schifta) { openShift = on ? nil : s.id } } label: {
                    HStack(alignment: .top, spacing: 12) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(lead ? s.name : (s.label ?? T("Ohne Objekt"))).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text((lead ? (s.label.map { $0 + ", " } ?? "") : "") + Say.stamp(s.startAt)).font(Typo.small).foregroundStyle(Palette.soft)
                            if !on, let h = hints.first { Text(Say.point(h)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink) }
                        }
                        .multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Text(hints.isEmpty ? T("Passt") : T("Ansehen")).font(.pt(14, .heavy)).foregroundStyle(hints.isEmpty ? Palette.soft : Palette.ink)
                            .padding(.horizontal, 12).padding(.vertical, 6).background(Palette.fill, in: Capsule())
                    }.contentShape(Rectangle())
                }.buttonStyle(PressStyle())
                if on {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(s.check.points, id: \.self) { p in
                            Text(Say.point(p)).font(p.level == "hinweis" ? Typo.body.weight(.semibold) : Typo.body).foregroundStyle(p.level == "hinweis" ? Palette.ink : Palette.soft)
                        }
                        if let n = s.note { Text(T("Antwort: %@", n.text)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).padding(.top, 4) }
                    }
                    if !lead && !hints.isEmpty && s.note == nil {
                        TextField(T("Was war los?"), text: $explain, axis: .vertical).lineLimit(2...8).fieldStyle()
                        pill(T("Senden"), filled: mainKey == "erklaeren") { post(["action": "explain", "shiftId": s.id, "text": explain]) }
                            .disabled(explain.trimmingCharacters(in: .whitespaces).count < 3)
                    }
                }
            }
        }
    }

    // Protokoll
    private func logSection(_ d: ProtectionData) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            title(T("Protokoll"), d.chain.count == 0 ? T("Hier steht ab jetzt, wer wann etwas am Lohn oder an Zeiten getan hat.") : d.chain.ok ? T("Lückenlos. %d Einträge, jeder mit Prüfsumme. Eine spätere Änderung würde auffallen.", d.chain.count) : T("Die Kette hat eine Lücke. Deine Leitung sollte das Protokoll prüfen."))
            let entries = Array((d.log?.items ?? []).prefix(6))
            if !entries.isEmpty {
                Card {
                    VStack(alignment: .leading, spacing: 14) {
                        ForEach(entries) { e in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(e.text).font(Typo.body).foregroundStyle(Palette.ink)
                                Text(Say.stamp(e.at) + ", " + (e.by ?? "Stundello") + ", " + T("Nr. %d", e.no)).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            Text(T("Der Standort zählt nur beim Anfangen und Beenden, nicht dazwischen, nicht in Pausen und nicht danach. Die Prüfung nennt nur die Entfernung zum Objekt.")).font(Typo.small).foregroundStyle(Palette.soft)
        }
    }

    private func post(_ body: [String: Any]) {
        Task {
            do { let _: Ok = try await state.api.request("POST", "api/protection", body: body); Haptics.notify(.success); await load() }
            catch { state.notice = state.handle(error) }
        }
    }
    private func reload() { Task { await load() } }
    private func load() async {
        do { data = try await state.api.get("api/protection"); failed = false }
        catch { failed = data == nil; if data != nil { state.notice = state.handle(error) } }
    }
}

/// Ja mit einer Taste, Nein mit einem kurzen Satz.
struct YesNo: View {
    let yes: String
    let no: String?
    let ask: String
    let must: Bool
    var main = true
    let go: (Bool, String) -> Void
    @State private var open = false
    @State private var text = ""

    private func pill(_ t: String, _ filled: Bool, _ run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(filled ? Palette.pickedInk : Palette.ink)
                .padding(.horizontal, 18).frame(minHeight: 44).background(filled ? Palette.picked : Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if open {
                TextField(ask, text: $text, axis: .vertical).lineLimit(2...8).fieldStyle()
                HStack(spacing: 8) {
                    pill(T("Senden"), main) { go(false, text) }.disabled(must && text.trimmingCharacters(in: .whitespaces).count < 3)
                    pill(T("Zurück"), false) { withAnimation(.schifta) { open = false } }
                }
            } else {
                HStack(spacing: 8) {
                    pill(yes, main) { go(true, "") }
                    if let no { pill(no, false) { Haptics.select(); withAnimation(.schifta) { open = true } } }
                }
            }
        }
    }
}

// MARK: - Vorschlagen (Leitung)

struct AmendSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let person: ProtectionData.Person
    @State private var rate = ""
    @State private var kind = ""
    @State private var week = ""
    @State private var from = Calendar.current.date(from: Calendar.current.dateComponents([.year, .month], from: Calendar.current.date(byAdding: .month, value: 1, to: Date()) ?? Date())) ?? Date()
    @State private var reason = ""
    @State private var open = "rate"
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}
    private static let kinds = ["Minijob", "Teilzeit", "Vollzeit", "Aushilfe"]

    private var first: String { person.name.components(separatedBy: " ").first ?? person.name }
    private var ready: Bool { reason.trimmingCharacters(in: .whitespaces).count >= 3 && !(rate.isEmpty && kind.isEmpty && week.isEmpty) }

    var body: some View {
        FormSheet(title: T("Vertrag ändern"), button: T("An %@ schicken", first), ready: ready, busy: busy, error: error, go: send) {
            Text(T("Heute gelten %1$@ je Stunde. Die Änderung gilt erst, wenn %2$@ in der App zustimmt.", Money.eur(person.terms.rate), first)).font(Typo.body).foregroundStyle(Palette.soft)
            FormCard {
                FormRow(id: "rate", symbol: "i3d-geld", title: T("Stundenlohn"), value: rate.isEmpty ? T("Bleibt") : rate + " €", open: $open) {
                    TextField(T("Neuer Stundenlohn"), text: $rate).keyboardType(.decimalPad).fieldStyle()
                }
                FormRow(id: "kind", symbol: "i3d-vertrag", title: T("Art"), value: kind.isEmpty ? T("Bleibt") : Say.kind(kind), open: $open) {
                    WrapRow(spacing: 8) { ForEach(Self.kinds, id: \.self) { k in PickChip(Say.kind(k), on: kind == k) { kind = kind == k ? "" : k } } }
                }
                FormRow(id: "week", symbol: "i3d-uhr", title: T("Stunden je Woche"), value: week.isEmpty ? T("Bleibt") : week, open: $open) {
                    TextField(T("Stunden je Woche"), text: $week).keyboardType(.numberPad).fieldStyle()
                }
                FormRow(id: "from", symbol: "i3d-kalender", title: T("Gilt ab"), value: Fmt.dayMonth(from), open: $open) {
                    DatePicker("", selection: $from, displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn)
                }
                FormRow(id: "why", symbol: "i3d-chat", title: T("Grund"), value: reason, missing: reason.isEmpty, open: $open) {
                    TextField(T("Zum Beispiel mehr Verantwortung"), text: $reason, axis: .vertical).lineLimit(2...8).fieldStyle()
                }
            }
        }
        // Mit Griff und Rundung wie jedes Fenster: vorher füllte es den Bildschirm, ohne sichtbaren Weg zurück.
        .presentationDetents(Metrics.tall).schiftaSheet()
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["action": "propose", "email": person.email, "from": Fmt.dayKey(from), "reason": reason.trimmingCharacters(in: .whitespaces)]
        b["hourlyRate"] = rate.isEmpty ? String(person.terms.rate ?? 0) : rate
        if !kind.isEmpty { b["kind"] = kind }
        if !week.isEmpty { b["hoursPerWeek"] = week }
        let body = b
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/protection", body: body)
                Haptics.notify(.success); dismiss()
                state.notice = T("Ist bei %@. Bis zur Zustimmung bleibt alles, wie es ist.", first)
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

// MARK: - Antworten (die Person selbst)

private struct FactRows: View {
    let rows: [(String, String)]
    var body: some View {
        FormCard {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, r in
                HStack(alignment: .firstTextBaseline, spacing: 14) {
                    Text(r.0).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer(minLength: 0)
                    Text(r.1).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.trailing)
                }.padding(.horizontal, 20).padding(.vertical, 11)
            }
        }
    }
}

struct AnswerSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let change: ProtectionData.Change
    let name: String
    @State private var typed = ""
    @State private var why = ""
    @State private var declining = false
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private var rows: [(String, String)] {
        let a = change
        var r = [(T("Bisher"), T("%@ je Stunde", Money.eur(a.before.hourlyRate))), (T("Künftig"), T("%@ je Stunde", Money.eur(a.after.hourlyRate)))]
        if Say.kind(a.before.kind) != Say.kind(a.after.kind) { r.append((T("Art"), Say.kind(a.before.kind) + " → " + Say.kind(a.after.kind))) }
        if a.before.hoursPerWeek != a.after.hoursPerWeek { r.append((T("Stunden je Woche"), hours(a.before.hoursPerWeek) + " → " + hours(a.after.hoursPerWeek))) }
        r.append((T("Gilt ab"), Say.day(a.from)))
        if let why = a.reason { r.append((T("Grund"), why)) }
        return r
    }
    private func hours(_ v: Double?) -> String { v.map { $0.formatted() } ?? "–" }

    var body: some View {
        FormSheet(title: T("Passt das für dich?"), button: declining ? T("Ablehnen") : T("Zustimmen"), ready: declining || typed.trimmingCharacters(in: .whitespaces).count >= 3, busy: busy, error: error, go: send) {
            Text(T("%@ schlägt dir das vor. Ohne deine Zustimmung bleibt dein Vertrag, wie er ist.", change.byName ?? T("Deine Leitung"))).font(Typo.body).foregroundStyle(Palette.soft)
            FactRows(rows: rows)
            if let min = change.belowMinimum {
                Text(T("Das liegt unter dem gesetzlichen Mindestlohn von %@. Lass dich beraten, bevor du zustimmst.", Money.eur(min))).font(.pt(17, .semibold)).foregroundStyle(Palette.danger)
            }
            if declining { TextField(T("Warum nicht? (freiwillig)"), text: $why, axis: .vertical).lineLimit(2...8).fieldStyle() }
            else { TextField(T("Zum Zustimmen: %@", name), text: $typed).textContentType(.name).autocorrectionDisabled().fieldStyle() }
            Button { withAnimation(.schifta) { declining.toggle(); error = nil } } label: {
                Text(declining ? T("Zurück") : T("Ablehnen")).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44)
            }.buttonStyle(PressStyle())
        }
        // Mit Griff und Rundung wie jedes Fenster: vorher füllte es den Bildschirm, ohne sichtbaren Weg zurück.
        .presentationDetents(Metrics.tall).schiftaSheet()
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = declining ? ["action": "decline", "id": change.id, "comment": why] : ["action": "accept", "id": change.id, "name": typed]
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/protection", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Der erste Arbeitsvertrag, zum Unterschreiben (`POST /api/employment`, `sign`).
struct OfferSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let offer: ProtectionData.Offer
    let name: String
    @State private var typed = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private var rows: [(String, String)] {
        var r = [(T("Stundenlohn"), Money.eur(offer.hourlyRate)), (T("Art"), Say.kind(offer.kind))]
        if let h = offer.hoursPerWeek { r.append((T("Stunden je Woche"), h.formatted())) }
        if let s = offer.startDate { r.append((T("Beginn"), Say.day(s))) }
        return r
    }

    var body: some View {
        FormSheet(title: T("Dein Arbeitsvertrag"), button: T("Unterschreiben"), ready: typed.trimmingCharacters(in: .whitespaces).count >= 3, busy: busy, error: error, go: send) {
            Text(T("Danach kann deinen Lohn niemand mehr ohne dich ändern.")).font(Typo.body).foregroundStyle(Palette.soft)
            FactRows(rows: rows)
            TextField(T("Zum Unterschreiben: %@", name), text: $typed).textContentType(.name).autocorrectionDisabled().fieldStyle()
        }
        // Mit Griff und Rundung wie jedes Fenster: vorher füllte es den Bildschirm, ohne sichtbaren Weg zurück.
        .presentationDetents(Metrics.tall).schiftaSheet()
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["action": "sign", "name": typed]
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/employment", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Zeile unter Verdienst und Löhnen.
struct ProtectionLink: View {
    var body: some View {
        NavigationLink { ProtectionView() } label: {
            HStack(spacing: 14) {
                Image("i3d-vertrag").resizable().scaledToFit().frame(width: 30, height: 30)
                Text(T("Lohn und Zeiten geschützt")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 18).frame(minHeight: 60)
            .cardGround(26)
        }.buttonStyle(PressStyle())
    }
}
