import SwiftUI

// Nello plant die Woche (Stefan, 02.01.2027: „Plane diese Woche die Schichten für mein Objekt Injoy … Admin tippt nur Freigabe oder
// Ändern"). Der Vorschlag kommt vom Server (`lib/ai/week-plan`, feste Regeln) und steht als Karte im Gespräch: oben die Woche in sieben
// kleinen Spalten mit Gesichtern, darunter je Tag die Zeilen mit Uhrzeit, Person und kurzem Grund, Lücken gelb markiert. Darunter genau
// zwei Tasten. Eingetragen wird erst mit „Freigeben" (`POST api/ai/plan`, action confirm), dann bekommt jede eingeplante Person Bescheid.

struct NelloPlan: Codable, Equatable {
    struct Option: Codable, Equatable, Identifiable { var email: String; var name: String; var why: String?; var id: String { email } }
    struct Row: Codable, Equatable, Identifiable {
        var key: String, site: String, startTime: String, endTime: String
        var email: String?, name: String?, why: String?, gap: String?, warn: String?
        var options: [Option]?
        var id: String { key }
        var time: String { startTime + " – " + endTime }
    }
    struct Day: Codable, Equatable, Identifiable { var date: String; var label: String?; var rows: [Row]; var id: String { date } }
    var id: String
    /// entwurf, uebernommen oder verworfen.
    var status: String
    var from: String
    var to: String
    var title: String?
    var days: [Day]
    var total: Int?, open: Int?
    var notes: [String]?
    var created: Int?

    var isDraft: Bool { status == "entwurf" }
    var filled: Int { days.reduce(0) { $0 + $1.rows.filter { $0.email != nil }.count } }
    var sites: Set<String> { Set(days.flatMap { $0.rows.map(\.site) }) }
}

/// Freigeben, eine Zeile ändern, per Satz nachbessern: immer derselbe Weg, zurück kommt die Karte mit neuem Stand.
@MainActor
enum NelloPlanRun {
    struct Answer: Decodable { var created: Int?; var skipped: [String]?; var show: NelloShow?; var error: String?; var intro: String? }

    static func send(_ body: [String: Any], _ state: AppState) async throws -> Answer {
        let (data, _) = try await state.api.raw("POST", "api/ai/plan", body: body, timeout: 60)
        return try JSONDecoder().decode(Answer.self, from: data)
    }

    /// Legt alle besetzten Zeilen als echte Einsätze an. Danach lädt der Plan neu, überall.
    static func release(_ plan: NelloPlan, _ state: AppState) async throws -> (plan: NelloPlan, created: Int, skipped: [String]) {
        let a = try await send(["action": "confirm", "id": plan.id], state)
        var next = a.show?.plan ?? plan
        if a.show?.plan == nil { next.status = "uebernommen"; next.created = a.created }
        state.planTick += 1
        Task { await state.refreshSchedule() }
        return (next, a.created ?? next.filled, a.skipped ?? [])
    }

    /// „Freigeben", „passt so", „eintragen": getippt oder gesagt zählt wie die Taste.
    static func means(_ text: String) -> Bool {
        let t = text.lowercased().trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        guard t.count <= 28 else { return false }
        return ["freigeben", "freigabe", "gib frei", "gib es frei", "passt so", "passt", "so eintragen", "eintragen", "trag es ein", "übernehmen", "ja freigeben", "approve", "release"].contains(t)
    }
}

struct NelloWeekPlanCard: View {
    let plan: NelloPlan
    /// Neuer Stand der Karte (nach Ändern oder Freigeben).
    var change: (NelloPlan) -> Void
    /// „Ändern" per Satz: das Gespräch setzt den Cursor ins Feld.
    var tell: () -> Void = {}

    @EnvironmentObject private var state: AppState
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var editing = false
    @State private var busy = false
    @State private var problem: String?
    @State private var pick: Pick?
    /// Eben freigegeben: die Gesichter setzen sich einmal.
    @State private var landed = false

    private struct Pick: Identifiable { let day: NelloPlan.Day; let row: NelloPlan.Row; var id: String { row.key } }
    private var many: Bool { plan.sites.count > 1 }
    private var done: Bool { plan.status == "uebernommen" }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            head
            strip
            VStack(alignment: .leading, spacing: 12) { ForEach(plan.days) { day($0) } }
            if let notes = plan.notes, !notes.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(notes, id: \.self) { n in
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Image(systemName: Self.symbol(n)).font(.mark(13, .semibold)).foregroundStyle(Palette.soft).frame(width: 18)
                            Text(n).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
            }
            if let problem {
                Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            foot
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
        .animation(.schifta, value: plan)
        .animation(.schifta, value: editing)
        .sheet(item: $pick) { p in
            PlanRowSheet(planId: plan.id, day: p.day, row: p.row, many: many) { next in change(next) }
                .environmentObject(state).fittedSheet()
        }
        .onChange(of: plan.status) { _, now in if now != "entwurf" { editing = false } }
    }

    private static func symbol(_ note: String) -> String {
        if note.contains("Schnee") || note.contains("Glätte") { return "cloud.snow" }
        if note.contains("Sturm") || note.contains("Gewitter") { return "wind" }
        return "info.circle"
    }

    // MARK: Kopf

    private var head: some View {
        HStack(alignment: .center, spacing: 12) {
            if let one = plan.sites.first, !many { SitePhotoBadge(name: one, size: 46) }
            VStack(alignment: .leading, spacing: 2) {
                Text(plan.title ?? T("Wochenplan")).font(.pt(20, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1)
                Text(span).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 0)
            if done { StateTag(text: T("Eingetragen"), tone: .green) }
            else if plan.status == "verworfen" { StateTag(text: T("Verworfen"), tone: .yellow) }
            else if let open = plan.open, open > 0 { StateTag(text: open == 1 ? T("1 Lücke") : T("%d Lücken", open), tone: .yellow) }
        }
    }

    private var span: String {
        guard let a = Fmt.date(fromDayKey: plan.from), let b = Fmt.date(fromDayKey: plan.to) else { return "" }
        return Fmt.dayMonth(a) + " " + T("bis") + " " + Fmt.dayMonth(b)
    }

    // MARK: Die Woche in sieben Spalten

    private var week: [Date] {
        guard let sunday = Fmt.date(fromDayKey: plan.to) else { return [] }
        return (0..<7).compactMap { Calendar.current.date(byAdding: .day, value: $0 - 6, to: sunday) }
    }

    private var strip: some View {
        HStack(alignment: .top, spacing: 4) {
            ForEach(week, id: \.self) { d in column(d) }
        }
    }

    /// Eine Tagesspalte. Eigene Funktion mit einzeln benannten Teilen: als ein Ausdruck war es dem Übersetzer zu viel.
    private func column(_ d: Date) -> some View {
        let key = Fmt.dayKey(d)
        let rows: [NelloPlan.Row] = plan.days.first { $0.date == key }?.rows ?? []
        let past = key < plan.from
        let ground: Color = rows.isEmpty ? Color.clear : (done ? Palette.picked : Palette.fill)
        let names: String = rows.map { ($0.name ?? T("Offen")) + " " + $0.time }.joined(separator: ", ")
        let spoken: String = Fmt.dayLong(d) + ", " + (rows.isEmpty ? T("Nichts geplant") : names)
        let dayNo = "\(Calendar.current.component(.day, from: d))"
        return VStack(spacing: 5) {
            Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
            Text(verbatim: dayNo).font(.pt(16, .semibold)).foregroundStyle(rows.isEmpty ? Palette.faint : Palette.ink)
            faces(rows).frame(height: 26)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 8)
        .background(ground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .opacity(past ? 0.45 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
    }

    /// Höchstens zwei runde Zeichen je Spalte: Gesichter, eine Lücke als gelbes Fragezeichen, sonst die Zahl.
    @ViewBuilder private func faces(_ rows: [NelloPlan.Row]) -> some View {
        if rows.isEmpty { Color.clear } else {
            HStack(spacing: -7) {
                ForEach(Array(rows.prefix(rows.count > 2 ? 1 : 2).enumerated()), id: \.element.key) { i, r in
                    Group {
                        if let n = r.name, r.email != nil { Avatar(name: n, size: 24, email: r.email, opens: false, live: false) } else { gapMark(24) }
                    }
                    .zIndex(Double(3 - i))
                    .scaleEffect(landed && !calm ? 1.12 : 1)
                }
                if rows.count > 2 {
                    Text(verbatim: "+\(rows.count - 1)").font(.fixed(11, .bold)).foregroundStyle(Palette.ink).frame(width: 24, height: 24).background(Palette.surface, in: Circle())
                }
            }
        }
    }

    private func gapMark(_ size: CGFloat) -> some View {
        Image(systemName: "questionmark").font(.fixed(size * 0.46, .heavy)).foregroundStyle(TagTone.yellow.ink)
            .frame(width: size, height: size).background(TagTone.yellow.fill, in: Circle())
    }

    // MARK: Zeilen je Tag

    private func day(_ d: NelloPlan.Day) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(Fmt.date(fromDayKey: d.date).map { Fmt.dayLong($0) } ?? (d.label ?? d.date)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
            VStack(spacing: 4) {
                ForEach(d.rows) { r in
                    if editing, plan.isDraft {
                        Button { Haptics.tap(); pick = Pick(day: d, row: r) } label: { line(r) }.buttonStyle(PressStyle())
                            .accessibilityHint(T("Person oder Zeit ändern"))
                    } else { line(r) }
                }
            }
        }
    }

    private func line(_ r: NelloPlan.Row) -> some View {
        let open = r.email == nil
        return HStack(alignment: .center, spacing: 12) {
            if let n = r.name, !open { Avatar(name: n, size: 38, email: r.email, opens: false, live: false) } else { gapMark(38) }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 8) {
                    Text(open ? T("Offen") : Who.shown((r.name ?? "").components(separatedBy: " ").first ?? "", r.email)).font(.pt(16, .semibold)).foregroundStyle(open ? TagTone.yellow.ink : Palette.ink).lineLimit(1)
                    Text(verbatim: r.time).font(.pt(15, .medium)).monospacedDigit().foregroundStyle(open ? TagTone.yellow.ink : Palette.soft).lineLimit(1).fixedSize()
                }
                if many { Text(r.site).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1) }
                let sub = open ? (r.gap ?? "") : [r.why ?? "", r.warn ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
                if !sub.isEmpty { Text(sub).font(.pt(14, .medium)).foregroundStyle(open ? TagTone.yellow.ink : Palette.soft).fixedSize(horizontal: false, vertical: true).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 0)
            if editing, plan.isDraft {
                Image(systemName: "pencil").font(.mark(13, .bold)).foregroundStyle(Palette.ink).frame(width: 32, height: 32).background(Palette.surface, in: Circle())
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 9).frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
        .background(open ? TagTone.yellow.wash : Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    // MARK: Fuß: genau zwei Tasten

    @ViewBuilder private var foot: some View {
        if done {
            HStack(spacing: 12) {
                SealCheck(size: 52).frame(width: 34, height: 34)
                Text((plan.created ?? plan.filled) == 1 ? T("1 Einsatz eingetragen. Das Team weiß Bescheid.") : T("%d Einsätze eingetragen. Das Team weiß Bescheid.", plan.created ?? plan.filled))
                    .font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .transition(.opacity.combined(with: .scale(scale: 0.94, anchor: .leading)))
        } else if plan.isDraft {
            VStack(alignment: .leading, spacing: 10) {
                if editing {
                    Text(T("Tippe eine Zeile an oder sag, was anders sein soll.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: 8) {
                    Button { Haptics.tap(); withAnimation(.schifta) { editing.toggle() }; if editing { tell() } } label: {
                        Text(editing ? T("Fertig") : T("Ändern")).font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                    Button { release() } label: {
                        Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Freigeben")) } }
                            .font(Typo.strong).foregroundStyle(plan.filled > 0 ? Palette.keyGlyph : Palette.soft)
                            .frame(maxWidth: .infinity, minHeight: 48).background(plan.filled > 0 ? AnyShapeStyle(Palette.action) : AnyShapeStyle(Palette.fill), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || plan.filled == 0)
                    .accessibilityHint(T("Legt alle Einsätze an und sagt dem Team Bescheid."))
                }
            }
        }
    }

    private func release() {
        guard !busy else { return }
        Haptics.firm()
        busy = true; problem = nil
        Task {
            do {
                let r = try await NelloPlanRun.release(plan, state)
                withAnimation(.spring(response: 0.5, dampingFraction: 0.82)) { change(r.plan) }
                Haptics.notify(r.skipped.isEmpty ? .success : .warning)
                if !r.skipped.isEmpty { problem = T("Nicht eingetragen:") + "\n" + r.skipped.joined(separator: "\n") }
                // Eine kleine, ruhige Bewegung: die Gesichter setzen sich.
                withAnimation(.spring(response: 0.32, dampingFraction: 0.6)) { landed = true }
                try? await Task.sleep(for: .milliseconds(380))
                withAnimation(.spring(response: 0.5, dampingFraction: 0.8)) { landed = false }
            } catch {
                problem = state.handle(error)
                Haptics.notify(.error)
            }
            busy = false
        }
    }
}

/// Eine Zeile des Vorschlags ändern: wer, wann, oder ganz entfernen. Danach rechnet der Server den Rest neu.
struct PlanRowSheet: View {
    let planId: String
    let day: NelloPlan.Day
    let row: NelloPlan.Row
    let many: Bool
    var done: (NelloPlan) -> Void

    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var who: String?
    @State private var start: Date
    @State private var end: Date
    @State private var busy = false
    @State private var problem: String?
    @State private var askRemove = false

    init(planId: String, day: NelloPlan.Day, row: NelloPlan.Row, many: Bool, done: @escaping (NelloPlan) -> Void) {
        self.planId = planId; self.day = day; self.row = row; self.many = many; self.done = done
        _who = State(initialValue: row.email)
        _start = State(initialValue: Self.clock(row.startTime))
        _end = State(initialValue: Self.clock(row.endTime))
    }

    private static let format: DateFormatter = { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"; return f }()
    private static func clock(_ s: String) -> Date { format.date(from: s) ?? Date() }
    private var from: String { Self.format.string(from: start) }
    private var to: String { Self.format.string(from: end) }
    /// Wer die Zeile gerade hat, steht vorn; dahinter alle, die an dem Tag wirklich können.
    private var people: [NelloPlan.Option] {
        var out: [NelloPlan.Option] = []
        if let e = row.email, let n = row.name { out.append(.init(email: e, name: n, why: row.why)) }
        for o in row.options ?? [] where !out.contains(where: { $0.email == o.email }) { out.append(o) }
        return out
    }
    private var changed: Bool { who != row.email || from != row.startTime || to != row.endTime }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(Fmt.date(fromDayKey: day.date).map { Fmt.dayLong($0) } ?? day.date).sheetTitle()
                    Text(row.site).font(.pt(17, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Wer")).sectionHead()
                    if people.isEmpty {
                        Text(row.gap ?? T("An dem Tag ist niemand frei.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    } else {
                        WrapRow(spacing: 8) {
                            ForEach(people) { p in FaceChip(name: p.name, email: p.email, on: who == p.email) { who = p.email } }
                            PickChip(T("Offen lassen"), on: who == nil) { who = nil }
                        }
                        if let p = people.first(where: { $0.email == who }), let why = p.why, !why.isEmpty {
                            Text(why).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Wann")).sectionHead()
                    HStack(spacing: 12) { PlanTimeTile(label: T("Beginn"), at: $start); PlanTimeTile(label: T("Ende"), at: $end) }
                }
                if let problem {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
        } foot: {
            BigButton(title: T("Übernehmen"), busy: busy) { save(removing: false) }.disabled(!changed)
            Button { Haptics.tap(); askRemove = true } label: {
                Text(T("Zeile entfernen")).font(Typo.strong).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).disabled(busy)
        }
        .pageBackground()
        .confirmationDialog(T("Diese Zeile aus dem Vorschlag nehmen?"), isPresented: $askRemove, titleVisibility: .visible) {
            Button(T("Entfernen"), role: .destructive) { save(removing: true) }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    private func save(removing: Bool) {
        guard !busy else { return }
        busy = true; problem = nil
        var body: [String: Any] = ["action": "edit", "id": planId, "key": row.key]
        if removing { body["remove"] = true } else {
            if who != row.email { body["email"] = who.map { $0 as Any } ?? NSNull() }
            if from != row.startTime || to != row.endTime { body["startTime"] = from; body["endTime"] = to }
        }
        let send = body
        Task {
            do {
                let a = try await NelloPlanRun.send(send, state)
                if let next = a.show?.plan { Haptics.notify(.success); done(next); dismiss() }
                else { problem = a.error ?? T("Das hat nicht geklappt. Versuch es gleich noch einmal.") }
            } catch { problem = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }
}

// MARK: - Absagen mit Grund

/// „Sag den Einsatz morgen bei Injoy ab": die Einsätze, der Grund zur Wahl (auch Unwetter oder Schnee), dann die Freigabe.
/// Erst danach wird gestrichen (`POST api/schedule/cancel`), und jede betroffene Person bekommt sofort eine Nachricht mit dem Grund.
struct NelloCancel: Codable, Equatable {
    struct Item: Codable, Equatable, Identifiable { var entryId: String; var email: String; var name: String; var site: String; var date: String; var day: String?; var time: String?; var id: String { entryId } }
    struct Reason: Codable, Equatable, Identifiable { var id: String; var label: String }
    var items: [Item]
    var reasons: [Reason]?
    var pick: String?
    var weather: String?
    /// Nur auf dem Gerät: schon abgesagt (so viele) oder doch nicht.
    var done: Int?
    var kept: Bool?

    /// Die Gründe in der Sprache der App; was der Server neu schickt, steht mit seinem Wortlaut da.
    static func word(_ r: Reason) -> String {
        switch r.id {
        case "unwetter": return T("Unwetter oder Schnee")
        case "kunde": return T("Kunde hat abgesagt")
        case "geschlossen": return T("Objekt geschlossen")
        case "planung": return T("Plan geändert")
        default: return r.label
        }
    }
    static let standard: [Reason] = [.init(id: "unwetter", label: "Unwetter oder Schnee"), .init(id: "kunde", label: "Kunde hat abgesagt"), .init(id: "geschlossen", label: "Objekt geschlossen"), .init(id: "planung", label: "Plan geändert")]
}

@MainActor
enum NelloCancelRun {
    private struct Answer: Decodable { var cancelled: Int?; var told: Int? }
    /// Streicht die Einsätze und sagt Bescheid. Zurück: wie viele abgesagt wurden.
    static func send(_ items: [(entryId: String, email: String)], reason: String?, _ state: AppState) async throws -> Int {
        var body: [String: Any] = ["items": items.map { ["entryId": $0.entryId, "email": $0.email] }]
        if let reason { body["reason"] = reason }
        let (data, _) = try await state.api.raw("POST", "api/schedule/cancel", body: body, timeout: 60)
        let a = try JSONDecoder().decode(Answer.self, from: data)
        state.planTick += 1
        Task { await state.refreshSchedule() }
        return a.cancelled ?? items.count
    }
}

struct NelloCancelCard: View {
    let cancel: NelloCancel
    var change: (NelloCancel) -> Void

    @EnvironmentObject private var state: AppState
    @State private var reason: String?
    @State private var busy = false
    @State private var problem: String?

    private var reasons: [NelloCancel.Reason] { cancel.reasons ?? NelloCancel.standard }
    private var chosen: String? { reason ?? cancel.pick }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(spacing: 4) { ForEach(cancel.items) { row($0) } }
            if let n = cancel.done {
                HStack(spacing: 12) {
                    SealCheck(size: 52).frame(width: 34, height: 34)
                    Text(n == 1 ? T("1 Einsatz abgesagt. Die Person weiß Bescheid.") : T("%d Einsätze abgesagt. Alle wissen Bescheid.", n)).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .transition(.opacity.combined(with: .scale(scale: 0.94, anchor: .leading)))
            } else if cancel.kept == true {
                Text(T("Okay, nichts geändert.")).font(Typo.strong).foregroundStyle(Palette.soft)
            } else {
                if let w = cancel.weather, !w.isEmpty {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Image(systemName: "cloud.snow").font(.mark(14, .semibold)).foregroundStyle(TagTone.yellow.ink)
                        Text(w).font(.pt(15, .medium)).foregroundStyle(TagTone.yellow.ink).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Grund")).sectionHead()
                    WrapRow(spacing: 8) {
                        ForEach(reasons) { r in PickChip(NelloCancel.word(r), on: chosen == r.id) { reason = chosen == r.id ? "" : r.id } }
                    }
                }
                if let problem {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                HStack(spacing: 8) {
                    Button { Haptics.tap(); var c = cancel; c.kept = true; withAnimation(.schifta) { change(c) } } label: {
                        Text(T("Doch nicht")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                    Button { go() } label: {
                        Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Absagen")) } }
                            .font(Typo.strong).foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                    .accessibilityHint(T("Streicht die Einsätze und sagt den Betroffenen Bescheid."))
                }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
        .animation(.schifta, value: cancel)
    }

    private func row(_ i: NelloCancel.Item) -> some View {
        HStack(spacing: 12) {
            SitePhotoBadge(name: i.site, size: 46)
                .overlay(alignment: .bottomTrailing) {
                    Avatar(name: i.name, size: 24, email: i.email, opens: false, live: false).padding(2).background(Palette.fill, in: Circle()).offset(x: 7, y: 7)
                }
                .padding(.trailing, 5).padding(.bottom, 5)
            VStack(alignment: .leading, spacing: 2) {
                Text(i.site).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                Text([Fmt.date(fromDayKey: i.date).map { Fmt.dayShort($0) } ?? (i.day ?? ""), (i.time ?? "").replacingOccurrences(of: "–", with: " – ")].filter { !$0.isEmpty }.joined(separator: ", "))
                    .font(.pt(15, .medium)).monospacedDigit().foregroundStyle(Palette.soft).lineLimit(1)
                Text(Who.shown(i.name, i.email)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 10).padding(.vertical, 9).frame(maxWidth: .infinity, minHeight: 64, alignment: .leading)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .opacity(cancel.done != nil ? 0.55 : 1)
        .accessibilityElement(children: .combine)
    }

    private func go() {
        guard !busy else { return }
        Haptics.firm()
        busy = true; problem = nil
        let why = (chosen ?? "").isEmpty ? nil : chosen
        Task {
            do {
                let n = try await NelloCancelRun.send(cancel.items.map { (entryId: $0.entryId, email: $0.email) }, reason: why, state)
                var c = cancel; c.done = n
                withAnimation(.spring(response: 0.5, dampingFraction: 0.82)) { change(c) }
                Haptics.notify(.success)
            } catch { problem = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }
}
