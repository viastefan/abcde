import SwiftUI

/// Eine Fokus-Regel (`lib/focus.ts`): an diesen Wochentagen achtet am Objekt jemand (oder alle) auf etwas Bestimmtes.
struct FocusRule: Codable, Identifiable, Equatable {
    var id: String
    var site: String?
    /// 1 = Montag bis 7 = Sonntag.
    var days: [Int]
    var what: String
    var who: String?
    var whoName: String?

    /// Kurze Wochentage in der Sprache der App: „Mo, Di".
    @MainActor static func dayName(_ d: Int) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.locale = Locale(identifier: L10n.shared.localeIdentifier)
        let names = cal.shortStandaloneWeekdaySymbols
        guard names.count == 7, (1...7).contains(d) else { return "" }
        // Das System zählt ab Sonntag.
        return names[d % 7].trimmingCharacters(in: CharacterSet(charactersIn: "."))
    }
    @MainActor var dayLine: String { days.count == 7 ? T("Jeden Tag") : days.map { Self.dayName($0) }.joined(separator: ", ") }
}

/// Fokus am Objekt (Stefan, 29.12.2026, 23:18: „wer macht was am besten, an welchen Tagen. Injoy Mo/Di Kursräume, Kerstin Mi/Do die
/// WCs, andere Fr die Sauna"). Die Leitung legt die Regeln an, alle anderen sehen nur, was heute für sie gilt. Kennt der Server die
/// Regeln noch nicht, bleibt der Abschnitt weg.
struct FocusSection: View {
    let site: String
    /// Im Einsatz-Blatt: nur zeigen, was heute gilt, nichts zum Einrichten.
    var quiet = false
    /// Tag des Einsatzes (`YYYY-MM-DD`); ohne Angabe heute.
    var day: String? = nil
    @EnvironmentObject private var state: AppState

    private var isToday: Bool { day == nil || day == Fmt.dayKey(Date()) }

    private struct Answer: Decodable { var lead: Bool?; var rules: [FocusRule]?; var today: [FocusRule]? }
    @State private var rules: [FocusRule] = []
    @State private var today: [FocusRule] = []
    @State private var lead = false
    @State private var known = false
    @State private var editing: FocusRule?

    private var edits: Bool { lead && !quiet }

    var body: some View {
        Group {
            if known, edits || !today.isEmpty {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    HStack {
                        Text(edits ? T("Fokus") : isToday ? T("Heute im Fokus") : T("Im Fokus")).sectionHead()
                        Spacer(minLength: 8)
                        if edits, !rules.isEmpty { SectionKey(title: T("Neu"), symbol: "plus") { add() } }
                    }
                    VStack(spacing: 8) {
                        if edits {
                            ForEach(rules) { r in
                                Button { Haptics.tap(); editing = r } label: { row(r, days: true) }.buttonStyle(PressStyle())
                            }
                            if rules.isEmpty {
                                Button { Haptics.tap(); add() } label: { SiteLine(symbol: "scope", title: T("Fokus festlegen")).cardGround(26).environment(\.onCard, true) }.buttonStyle(PressStyle())
                            }
                        } else {
                            ForEach(today) { r in row(r, days: false) }
                        }
                    }
                }
            }
        }
        .task(id: site + "|" + (day ?? "")) { await load() }
        .sheet(item: $editing) { r in
            FocusEditSheet(site: site, rule: r, all: rules) { now in withAnimation(.schifta) { rules = now }; Task { await load() } }
        }
    }

    private func add() { editing = FocusRule(id: "", site: site, days: [], what: "", who: nil, whoName: nil) }

    private func row(_ r: FocusRule, days: Bool) -> some View {
        HStack(spacing: 14) {
            Image(systemName: "scope").font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
            VStack(alignment: .leading, spacing: 2) {
                Text(r.what).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                let who = r.who == nil ? T("Alle") : Who.shown(r.whoName ?? r.who ?? "", r.who)
                Text(days ? r.dayLine + ", " + who : who).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16).frame(minHeight: 62)
        .cardGround(26).environment(\.onCard, true).contentShape(Rectangle())
    }

    private func load() async {
        do {
            var q = ["site": site]
            if let day { q["date"] = day }
            let a: Answer = try await state.api.get("api/focus", query: q)
            withAnimation(.schifta) { rules = a.rules ?? []; today = a.today ?? []; lead = a.lead == true; known = true }
        } catch {
            // Alter Stand des Servers oder kein Netz: der Abschnitt bleibt einfach weg.
            if rules.isEmpty && today.isEmpty { known = false }
        }
    }
}

/// Eine Regel anlegen oder ändern: worauf, an welchen Tagen, wer.
struct FocusEditSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let site: String
    let rule: FocusRule
    let all: [FocusRule]
    let done: ([FocusRule]) -> Void

    @State private var what = ""
    @State private var days: Set<Int> = []
    @State private var who = ""
    @State private var busy = false
    @State private var error: String?
    private struct Saved: Decodable { var rules: [FocusRule]? }

    private var fresh: Bool { rule.id.isEmpty }
    private var cleanWhat: String { what.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var team: [Member] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" } }

    var body: some View {
        FormSheet(title: fresh ? T("Fokus festlegen") : T("Fokus ändern"), button: T("Speichern"), ready: !cleanWhat.isEmpty && !days.isEmpty, busy: busy, error: error, go: { save(remove: false) }) {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Worauf achten?")).sectionHead()
                TextField(T("z. B. Kursräume"), text: $what, axis: .vertical).lineLimit(1...3).fieldStyle()
            }
            VStack(alignment: .leading, spacing: 10) {
                Text(T("An welchen Tagen?")).sectionHead()
                HStack(spacing: 6) {
                    ForEach(1...7, id: \.self) { d in
                        let on = days.contains(d)
                        Button { Haptics.select(); withAnimation(.schifta) { if on { days.remove(d) } else { days.insert(d) } } } label: {
                            Text(FocusRule.dayName(d)).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                                .foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 44)
                                .background(on ? Palette.picked : Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Wer?")).sectionHead()
                WrapRow(spacing: 8) {
                    PickChip(T("Alle"), on: who.isEmpty) { who = "" }
                    ForEach(team) { m in
                        PickChip(Who.shown(m.displayName, m.email), on: who == m.email.lowercased()) { who = m.email.lowercased() }
                    }
                }
            }
            if !fresh {
                Button { Haptics.tap(); save(remove: true) } label: {
                    Text(T("Fokus löschen")).font(.pt(16, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(busy)
            }
        }
        .presentationDetents(Metrics.tall).schiftaSheet()
        .onAppear {
            what = rule.what
            days = Set(rule.days)
            who = rule.who ?? ""
        }
    }

    private func save(remove: Bool) {
        guard !busy else { return }
        busy = true; error = nil
        var next = all.filter { $0.id != rule.id || fresh }
        if !remove {
            next.append(FocusRule(id: rule.id, site: site, days: days.sorted(), what: cleanWhat, who: who.isEmpty ? nil : who, whoName: nil))
        }
        let body: [String: Any] = ["site": site, "rules": next.map { r -> [String: Any] in
            var o: [String: Any] = ["days": r.days, "what": r.what]
            if !r.id.isEmpty { o["id"] = r.id }
            if let w = r.who, !w.isEmpty { o["who"] = w }
            return o
        }]
        Task {
            defer { busy = false }
            do {
                let s: Saved = try await state.api.request("PUT", "api/focus", body: body)
                Haptics.notify(.success)
                done(s.rules ?? next)
                dismiss()
            } catch {
                Haptics.notify(.error)
                self.error = state.handle(error)
            }
        }
    }
}
