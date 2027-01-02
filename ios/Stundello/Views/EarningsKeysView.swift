import SwiftUI

// MARK: - Verdienst (`GET /api/wages/summary`)

struct WageSummaryResponse: Decodable {
    var role: String?
    var month: String?
    var rows: [WageRow]?
}

struct WageRow: Decodable, Identifiable, Hashable {
    var email: String
    var name: String?
    var hourlyRate: Double?
    var minutes: Int?
    var nightMinutes: Int?
    var sundayMinutes: Int?
    var holidayMinutes: Int?
    var baseAmount: Double?
    var nightAmount: Double?
    var earlyAmount: Double?
    var sundayAmount: Double?
    var holidayAmount: Double?
    var bonusPct: Double?
    var bonusAmount: Double?
    var freeDays: Int?
    var totalAmount: Double?
    var shiftsApproved: Int?
    var shiftsOpen: Int?
    var id: String { email }
}

enum Money {
    static func eur(_ v: Double?) -> String {
        guard let v else { return "–" }
        let f = NumberFormatter()
        f.numberStyle = .currency
        f.currencyCode = "EUR"
        f.locale = Locale(identifier: "de_DE")
        return f.string(from: NSNumber(value: v)) ?? "\(v) €"
    }
    static func hours(_ minutes: Int?) -> String {
        let m = minutes ?? 0
        return String(format: "%d:%02d h", m / 60, m % 60)
    }
}

/// Verdienst des laufenden Monats: die eigene Zeile, bei der Leitung alle Personen.
struct EarningsView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: WageSummaryResponse?
    @State private var loaded = false
    @State private var failed = false

    /// Leitungssicht nur, wenn die Leitung sie auch gewählt hat. In der Mitarbeitersicht („Putzkonto") steht hier nichts über andere,
    /// auch wenn das Konto Leitungsrechte hat (Stefan, 02.01.2027: „fremde Löhne gehen mich nichts an, nur Admin").
    private var isLead: Bool { res?.role == "lead" && state.lens == .admin }
    /// Der Server liefert in der Mitarbeitersicht schon nur die eigene Zeile (`mine=1`); hier noch einmal gefiltert, falls ein
    /// älterer Server alle schickt.
    private var rows: [WageRow] {
        let all = res?.rows ?? []
        guard !isLead else { return all }
        let mine = (state.me?.email ?? "").lowercased()
        return all.filter { $0.email.lowercased() == mine }
    }
    private var total: Double { rows.reduce(0) { $0 + ($1.totalAmount ?? 0) } }
    private var minutes: Int { rows.reduce(0) { $0 + ($1.minutes ?? 0) } }
    private var open: Int { rows.reduce(0) { $0 + ($1.shiftsOpen ?? 0) } }
    private var approved: Int { rows.reduce(0) { $0 + ($1.shiftsApproved ?? 0) } }
    private var monthLabel: String {
        guard let m = res?.month, let d = Fmt.date(fromDayKey: m + "-01") else { return res?.month ?? "" }
        return d.formatted(.dateTime.month(.wide).year())
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if !loaded && res == nil {
                    SkeletonCards(count: 3, height: 150)
                } else if res == nil, failed {
                    // Nicht geladen heißt nicht „kein Verdienst".
                    EmptyState(title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen."))
                } else if rows.isEmpty {
                    EmptyState(title: T("Noch kein Verdienst"), text: T("Sobald Schichten freigegeben sind, steht er hier."))
                    ProtectionLink()
                } else {
                    hero
                    if !isLead, let r = rows.first, hasBreakdown(r) { breakdown(r) }
                    // Wann der Lohn kommt und ob er schon als gezahlt vermerkt ist: nur die eigenen Monate.
                    if !isLead { PayMonthsCard() }
                    if !isLead { ProtectionLink() }
                    if isLead {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(T("Pro Person")).sectionHead()
                            VStack(spacing: 4) { ForEach(rows) { personRow($0) } }
                                .padding(6)
                                .cardGround(26).environment(\.onCard, true)
                        }
                        // Ruhige graue Taste, nie blau (Stefan, 02.01.2027).
                        NavigationLink { PayrollAdminView() } label: {
                            Text(T("Löhne freigeben und auszahlen"))
                                .font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                                .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                        }.buttonStyle(PressStyle())
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
        .pageBackground()
        .pageTitle(T("Verdienst"))
        .refreshable { await load() }
        .task { await load() }
    }

    /// Oben der Betrag des Monats (neu 26.12.2026, 12:49 und 13:14): im Verlauf der Seite, daneben groß das Zeichen.
    /// 02.01.2027 (Stefan: „Taste oben: Text nicht mittig, keine blaue Taste, oben schöner"): unter der Zahl steht, was noch wartet, als
    /// ruhige graue Zeile mit dem Text in der Mitte, und in einem Satz, wozu die Freigabe da ist. Keine gefüllte Taste mehr.
    private var hero: some View {
        GlowHead(icon: "geld", tone: PageTone.money) {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(isLead ? T("Löhne") + ", " + monthLabel : monthLabel + ", " + T("brutto")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    Text(Money.eur(total)).font(.fixed(44, .heavy)).tracking(-1.3).lineLimit(1).minimumScaleFactor(0.6).contentTransition(.numericText(value: total))
                        .padding(.trailing, 70)
                    Text(Money.hours(minutes).replacingOccurrences(of: " h", with: " ") + T("Std.") + ", " + (approved == 1 ? T("1 Schicht freigegeben") : T("%d Schichten freigegeben", approved))).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                if isLead, total > 0, rows.filter({ ($0.totalAmount ?? 0) > 0 }).count > 1 { shares }
                if !isLead, let rate = rows.first?.hourlyRate { rateLine(rate) }
                // Bei der Kraft steht dieselbe Zahl schon unter „Zusammensetzung", mit dem Weg zum Stundenzettel.
                if open > 0, isLead {
                    VStack(alignment: .leading, spacing: 8) {
                        NavigationLink { ApprovalsView() } label: { waitingRow }.buttonStyle(PressStyle())
                        Text(T("Für den Lohn zählen nur freigegebene Zeiten.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                            .frame(maxWidth: .infinity, alignment: .center).multilineTextAlignment(.center)
                    }
                }
            }
        }
    }

    /// „1 Schicht wartet auf Freigabe": grau, Text genau in der Mitte.
    private var waitingRow: some View {
        HStack(spacing: 8) {
            Image(systemName: "clock").font(.mark(14, .semibold)).foregroundStyle(Palette.soft)
            Text(open == 1 ? T("1 Schicht wartet auf Freigabe") : T("%d Schichten warten auf Freigabe", open)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
        }
        .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 44, alignment: .center)
        .background(Palette.wellKey, in: Capsule()).contentShape(Capsule())
    }

    /// Der eigene Stundenlohn, mit dem Weg zum Vertrag, in dem er steht.
    private func rateLine(_ rate: Double) -> some View {
        NavigationLink { ProtectionView() } label: {
            HStack(spacing: 8) {
                Text(T("%@ je Stunde", Money.eur(rate))).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                Text(T("laut Vertrag")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                Spacer(minLength: 0)
            }
            .lineLimit(1).minimumScaleFactor(0.85).frame(minHeight: 44).contentShape(Rectangle()).padding(.vertical, -8)
        }
        .buttonStyle(PressStyle())
    }

    /// Wer wie viel Anteil hat, als ein Band.
    private var shares: some View {
        let list = rows.filter { ($0.totalAmount ?? 0) > 0 }.sorted { ($0.totalAmount ?? 0) > ($1.totalAmount ?? 0) }
        return GeometryReader { g in
            HStack(spacing: 3) {
                ForEach(Array(list.enumerated()), id: \.element.id) { i, r in
                    Capsule().fill(PageTone.money.opacity(max(0.28, 1 - Double(i) * 0.2))).frame(width: max(6, (g.size.width - CGFloat(list.count - 1) * 3) * CGFloat((r.totalAmount ?? 0) / max(total, 0.01))))
                }
            }
        }
        .frame(height: 8).clipShape(Capsule()).accessibilityHidden(true)
    }

    /// Woraus sich der Betrag zusammensetzt (neu 26.12.2026, 08:47): Überschrift frei auf der Seite, darunter ruhige
    /// Zeilen in einer Größe. Den Balken gibt es erst, wenn es mehr als einen Teil zu vergleichen gibt.
    private func breakdown(_ r: WageRow) -> some View {
        var parts: [(String, Double, Color)] = []
        parts.append((T("Grundlohn"), r.baseAmount ?? 0, Color(light: 0x2F7FD6, dark: 0x1F7AF0)))
        parts.append((T("Nacht"), r.nightAmount ?? 0, Color(light: 0x8CC3FB, dark: 0x9CCBFA)))
        parts.append((T("Früh"), r.earlyAmount ?? 0, Color(light: 0x5FB0F5, dark: 0x7FBEF7)))
        parts.append((T("Sonntag"), r.sundayAmount ?? 0, Color(hex: 0x7AC3FF)))
        parts.append((T("Feiertag"), r.holidayAmount ?? 0, Color(light: 0xA9D0F9, dark: 0xC9CDD3)))
        parts.append((T("Bonus"), r.bonusAmount ?? 0, Color(hex: 0xE9B90F)))
        parts = parts.filter { (p: (String, Double, Color)) -> Bool in p.1 > 0 }
        let sum: Double = max(0.01, parts.reduce(0.0) { (s: Double, p: (String, Double, Color)) -> Double in s + p.1 })
        let waiting = r.shiftsOpen ?? 0
        return VStack(alignment: .leading, spacing: 12) {
            Text(T("Zusammensetzung")).sectionHead()
            VStack(spacing: 0) {
                if parts.count > 1 {
                    GeometryReader { geo in
                        HStack(spacing: 3) {
                            ForEach(parts, id: \.0) { p in
                                Capsule().fill(p.2).frame(width: max(8, (geo.size.width - CGFloat(parts.count - 1) * 3) * p.1 / sum))
                            }
                        }
                    }
                    .frame(height: 8).clipShape(Capsule()).padding(.top, 14).padding(.bottom, 8)
                }
                ForEach(parts, id: \.0) { p in line(p.0, Money.eur(p.1), dot: parts.count > 1 ? p.2 : nil) }
                // Der Stundenlohn steht oben in der Karte, mit dem Weg zum Vertrag.
                if (r.freeDays ?? 0) > 0 { line(T("Freie Tage"), "\(r.freeDays ?? 0)") }
                if waiting > 0 {
                    NavigationLink { TimesheetView() } label: {
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(waiting == 1 ? T("1 Schicht offen") : T("%d Schichten offen", waiting)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                Text(T("Zählt nach der Freigabe mit")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            Text(T("Ansehen")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph)
                                .padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                        }
                        .frame(minHeight: 60).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 18).padding(.vertical, 6)
            .cardGround(26).environment(\.onCard, true)
        }
    }
    /// Ohne Beträge, freie Tage und offene Schichten gibt es nichts aufzuschlüsseln.
    private func hasBreakdown(_ r: WageRow) -> Bool {
        let sum = (r.baseAmount ?? 0) + (r.nightAmount ?? 0) + (r.earlyAmount ?? 0) + (r.sundayAmount ?? 0) + (r.holidayAmount ?? 0) + (r.bonusAmount ?? 0)
        return sum > 0 || (r.freeDays ?? 0) > 0 || (r.shiftsOpen ?? 0) > 0
    }
    private func line(_ name: String, _ value: String, dot: Color? = nil) -> some View {
        HStack(spacing: 10) {
            if let dot { Circle().fill(dot).frame(width: 8, height: 8) }
            Text(name).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            Spacer(minLength: 8)
            Text(value).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
        }
        .lineLimit(1).frame(minHeight: 46)
    }

    private func personRow(_ r: WageRow) -> some View {
        let share = total > 0 ? (r.totalAmount ?? 0) / total : 0
        return HStack(spacing: 14) {
            Avatar(name: r.name ?? r.email, size: 46, email: r.email)
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline) {
                    Text(state.shownName(r.name ?? r.email, r.email)).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Text(Money.eur(r.totalAmount)).font(Typo.strong).foregroundStyle((r.totalAmount ?? 0) > 0 ? Palette.ink : Palette.faint)
                }
                .lineLimit(1)
                // Den Balken gibt es erst, wenn es etwas zu vergleichen gibt.
                if share > 0 {
                    GeometryReader { g in
                        Capsule().fill(Palette.ink.opacity(0.07)).overlay(alignment: .leading) {
                            Capsule().fill(LinearGradient(colors: [PageTone.money.opacity(0.55), PageTone.money], startPoint: .leading, endPoint: .trailing)).frame(width: max(6, g.size.width * share))
                        }
                    }
                    .frame(height: 6)
                }
                Text(subline(r)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 11)
    }

    private func subline(_ r: WageRow) -> String {
        let m = r.minutes ?? 0, o = r.shiftsOpen ?? 0
        var out: [String] = []
        if m > 0 { out.append(String(format: "%d:%02d ", m / 60, m % 60) + T("Std.")) }
        if o > 0 { out.append(o == 1 ? T("1 Schicht offen") : T("%d Schichten offen", o)) }
        return out.isEmpty ? T("Diesen Monat noch nichts") : out.joined(separator: ", ")
    }

    private func load() async {
        // Je Sicht ein eigener Merkzettel: was die Leitung zuletzt sah (alle Löhne), darf in der Mitarbeitersicht nie aufblitzen.
        let lead = state.lens == .admin, key = lead ? "wages" : "wages-ich"
        if res == nil, let cached = state.api.cached(WageSummaryResponse.self, key: key) { res = cached }
        do { res = try await state.api.get("api/wages/summary", query: lead ? [:] : ["mine": "1"], cacheKey: key); failed = false }
        catch { failed = true; if res != nil { state.notice = state.handle(error) } }
        loaded = true
    }
}

extension AppState {
    /// „Ich" statt des eigenen Namens (Regel), gelesen aus genau diesem Zustand. `Who.shown` geht über den zuletzt angelegten Zustand und
    /// traf die eigene Zeile nicht immer (Stefan, 02.01.2027: „bei mir steht wieder mein Name statt Ich").
    func shownName(_ name: String, _ email: String?) -> String {
        guard let email, let mine = me?.email, email.lowercased() == mine.lowercased() else { return name }
        return T("Ich")
    }
}

// MARK: - Schlüssel (`GET /api/keys`)

struct KeysResponse: Decodable {
    var role: String?
    var keys: [KeyItem]?
}

struct KeyItem: Decodable, Identifiable, Hashable {
    var id: String
    var siteName: String
    var label: String
    var holderName: String?
    var holderEmail: String?
    var issuedAt: String?
    var note: String?
}

/// Schlüssel (Stefan, 15.12.2026): nach Objekt gruppiert, wer ihn hat, und für die
/// Leitung direkt anlegen, ausgeben und zurücknehmen (`POST api/keys`).
struct KeysView: View {
    /// Vom Objekt aus geöffnet: nur, was dort steht.
    var only: String? = nil
    @EnvironmentObject private var state: AppState
    @State private var items: [KeyItem] = []
    @State private var loaded = false
    @State private var adding = false
    @State private var issuing: KeyItem?
    private struct Ok: Decodable {}

    private var isAdmin: Bool { state.lens == .admin }
    private var groups: [(String, [KeyItem])] {
        let grouped: [String: [KeyItem]] = Dictionary(grouping: items, by: { (k: KeyItem) -> String in k.siteName })
        var out: [(String, [KeyItem])] = []
        for name in grouped.keys.sorted() {
            let list: [KeyItem] = (grouped[name] ?? []).sorted { (a: KeyItem, b: KeyItem) -> Bool in a.label < b.label }
            out.append((name, list))
        }
        return out
    }
    private var out: Int { items.filter { $0.holderName != nil }.count }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if !loaded && items.isEmpty {
                    SkeletonCards(count: 3, height: 84)
                } else if items.isEmpty {
                    EmptyState(title: T("Keine Schlüssel"), text: T("Dir sind keine Schlüssel zugeordnet."), ways: isAdmin ? [NelloWay(T("Schlüssel anlegen")) { adding = true }] : [])
                } else {
                    // Ein Brett statt drei Kästchen (Stefan, 26.12.2026, 12:46): die Zahl groß, darunter jeder Schlüssel als Haken,
                    // hell, wenn er im Kasten hängt, leer, wenn ihn gerade jemand hat.
                    GlowHead(icon: "schluessel", tone: PageTone.keys, iconSize: 136) {
                        VStack(alignment: .leading, spacing: 14) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text("\(Text(verbatim: "\(items.count - out)").font(.fixed(40, .heavy)).tracking(-1))\(Text(verbatim: " " + T("von %d im Kasten", items.count)).font(.fixed(20, .semibold)))").lineLimit(1).minimumScaleFactor(0.8)
                                Text(out == 0 ? T("Alle sind da.") : out == 1 ? T("1 ist gerade unterwegs.") : T("%d sind gerade unterwegs.", out)).font(.pt(15, .medium)).opacity(0.86)
                            }
                            if items.count <= 24 {
                                HStack(spacing: 5) {
                                    ForEach(items.sorted { ($0.holderName == nil ? 0 : 1) < ($1.holderName == nil ? 0 : 1) }) { k in
                                        Capsule().fill(k.holderName == nil ? PageTone.keys : Palette.wellKey).frame(maxWidth: 18).frame(height: 6)
                                    }
                                }
                                .accessibilityHidden(true)
                            }
                        }
                    }
                    ForEach(groups, id: \.0) { g in
                        VStack(alignment: .leading, spacing: 10) {
                            VStack(spacing: 0) {
                                HStack(spacing: 12) {
                                    SitePhotoBadge(name: g.0, size: 42)
                                    Text(g.0).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                    Spacer(minLength: 6)
                                    Text(g.1.count == 1 ? T("1 Schlüssel") : T("%d Schlüssel", g.1.count)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
                                }
                                .padding(.horizontal, 14).padding(.top, 14).padding(.bottom, 6)
                                ForEach(g.1) { keyRow($0) }
                            }
                            .padding(.bottom, 8)
                            .cardGround(26).environment(\.onCard, true)
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
        .pageBackground()
        .pageTitle(T("Schlüssel"))
        .toolbar {
            if isAdmin {
                HeadItem(.topBarTrailing) {
                    Button { adding = true } label: {
                        HeadIcon("plus")
                    }
                    .accessibilityLabel(T("Neu"))
                }
            }
        }
        .sheet(isPresented: $adding, onDismiss: { Task { await load() } }) {
            KeyAddSheet().presentationDetents([.medium, .large]).schiftaSheet()
        }
        .confirmationDialog(issuing?.label ?? T("Schlüssel"), isPresented: Binding(get: { issuing != nil }, set: { if !$0 { issuing = nil } }), titleVisibility: .visible) {
            // Erst fragen, dann umbuchen: ein Tipp auf die Zeile gab den Schlüssel früher sofort zurück.
            if let k = issuing, k.holderName != nil {
                Button(T("Zurück in den Kasten")) { act(["action": "return", "id": k.id]) }
            }
            ForEach((state.company?.members?.items ?? []).filter { $0.memberRole != "client" && $0.email.lowercased() != issuing?.holderEmail?.lowercased() }) { m in
                Button(T("An %@", m.displayName)) { if let k = issuing { act(["action": "issue", "id": k.id, "email": m.email]) } }
            }
            Button(T("Abbrechen"), role: .cancel) {}
        }
        .refreshable { await load() }
        .task { await load() }
    }

    /// Ein Schlüssel: Zeichen in seiner Farbe, solange er im Kasten hängt; hat ihn jemand, steht dessen Gesicht daneben.
    private func keyRow(_ k: KeyItem) -> some View {
        Button { Haptics.tap(); issuing = k } label: {
            HStack(spacing: 12) {
                SunkIcon(name: "schluessel", size: 30).frame(width: 42)
                VStack(alignment: .leading, spacing: 1) {
                    Text(k.label).font(.pt(17, .medium)).foregroundStyle(Palette.ink).lineLimit(1)
                    if let n = k.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 8)
                if let h = k.holderName {
                    HStack(spacing: 8) {
                        Text(h.components(separatedBy: " ").first ?? h).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        Avatar(name: h, size: 32, email: k.holderEmail)
                    }
                    .lineLimit(1).fixedSize()
                } else {
                    Text(T("Im Kasten")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
                }
            }
            .padding(.horizontal, 14).frame(minHeight: 54).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(!isAdmin)
    }

    private func act(_ body: [String: Any]) {
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/keys", body: body)
                Haptics.tap()
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        do {
            let r: KeysResponse = try await state.api.get("api/keys")
            withAnimation(.schifta) { items = (r.keys ?? []).filter { k in only == nil || k.siteName.caseInsensitiveCompare(only ?? "") == .orderedSame } }
        } catch { state.notice = state.handle(error) }
        loaded = true
    }
}

struct KeyAddSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var site = ""
    @State private var label = ""
    @State private var count = 1
    @State private var note = ""
    @State private var busy = false
    private struct Ok: Decodable {}

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(T("Schlüssel anlegen")).sheetTitle().padding(.top, 24)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(state.sites) { s in
                            let on = site == s.name
                            Button { site = s.name } label: {
                                HStack(spacing: 8) {
                                    SitePhotoBadge(name: s.name, size: 26)
                                    Text(s.name).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                                }
                                .padding(.leading, 6).padding(.trailing, 14).padding(.vertical, 6)
                                .background(on ? Palette.picked : Palette.fill, in: Capsule())
                            }.buttonStyle(PressStyle())
                        }
                    }
                }
                .scrollClipDisabled()
                TextField(T("Bezeichnung, z. B. Haupteingang"), text: $label).fieldStyle()
                Stepper(value: $count, in: 1...20) { Text(T("%d Stück", count)).font(Typo.strong).foregroundStyle(Palette.ink) }
                TextField(T("Notiz (optional)"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
                Button { save() } label: {
                    Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Anlegen")) } }
                        .font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(site.isEmpty ? AnyShapeStyle(Palette.faint.opacity(0.55)) : Palette.key, in: Capsule())
                }.buttonStyle(PressStyle()).disabled(site.isEmpty || busy)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 30)
        }
        .pageBackground()
        .onAppear { if site.isEmpty { site = state.sites.first?.name ?? "" } }
    }

    private func save() {
        busy = true
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/keys", body: ["action": "add", "siteName": site, "label": label.isEmpty ? T("Schlüssel") : label, "count": count, "note": note])
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                dismiss()
            } catch { state.notice = state.handle(error) }
        }
    }
}
