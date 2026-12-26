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

    private var rows: [WageRow] { res?.rows ?? [] }
    private var isLead: Bool { res?.role == "lead" }
    private var total: Double { rows.reduce(0) { $0 + ($1.totalAmount ?? 0) } }
    private var minutes: Int { rows.reduce(0) { $0 + ($1.minutes ?? 0) } }
    private var open: Int { rows.reduce(0) { $0 + ($1.shiftsOpen ?? 0) } }
    private var approved: Int { rows.reduce(0) { $0 + ($1.shiftsApproved ?? 0) } }
    private var activeCount: String { String(approved) }
    private var monthLabel: String {
        guard let m = res?.month, let d = Fmt.date(fromDayKey: m + "-01") else { return res?.month ?? "" }
        return d.formatted(.dateTime.month(.wide).year())
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if !loaded && res == nil {
                    SkeletonCards(count: 3, height: 150)
                } else if rows.isEmpty {
                    EmptyState(symbol: "eurosign.circle", title: T("Noch kein Verdienst"), text: T("Sobald Schichten freigegeben sind, steht er hier."))
                    ProtectionLink()
                } else {
                    hero
                    if !isLead, let r = rows.first { breakdown(r) }
                    if !isLead { ProtectionLink() }
                    if isLead {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(T("Pro Person")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                            VStack(spacing: 4) { ForEach(rows) { personRow($0) } }
                                .padding(6)
                                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 32, style: .continuous)).environment(\.onCard, true)
                        }
                        NavigationLink { PayrollAdminView() } label: {
                            Label(T("Löhne freigeben und auszahlen"), systemImage: "arrow.right")
                                .font(.pt(16, .heavy)).foregroundStyle(Palette.keyGlyph)
                                .frame(maxWidth: .infinity, minHeight: 54).background(Palette.key, in: Capsule())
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

    private var hero: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(monthLabel).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(.white.opacity(0.7))
            Text(Money.eur(total)).font(.pt(44, .heavy)).monospacedDigit().foregroundStyle(.white)
                .contentTransition(.numericText())
            Text(isLead ? T("Lohnsumme aller Mitarbeitenden") : T("Dein Verdienst bisher"))
                .font(.pt(14, .semibold)).foregroundStyle(.white.opacity(0.75))
            HStack(spacing: 8) {
                fact(Money.hours(minutes), T("Stunden"))
                fact(activeCount, T("Freigegeben"))
                fact("\(open)", T("Offen"))
            }
            .padding(.top, 10)
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading)
        // 26.12.2026 (Stefan: „Verdienst-Container in geilem Gradient und Icon raus"): Marine nach Blau wie die Profilkarte,
        // ohne Zeichen in der Ecke. Vorher fast schwarz mit einem Preisschild.
        .background(LinearGradient(stops: [.init(color: Color(hex: 0x0A132A), location: 0),
                                           .init(color: Color(hex: 0x2C4A6E), location: 0.5), .init(color: Color(hex: 0x5D7A98), location: 0.82),
                                           .init(color: Color(hex: 0x7AC3FF), location: 1.15)],
                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: RoundedRectangle(cornerRadius: 36, style: .continuous))
    }

    private func fact(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(v).font(.pt(17, .heavy)).monospacedDigit().foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
            // Eine Zeile, nie mitten im Wort umbrechen („Freigege ben").
            Text(l).font(.pt(14, .semibold)).foregroundStyle(.white.opacity(0.72)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .padding(12).frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
        .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    /// Woraus sich der Betrag zusammensetzt: Balken + Zeilen.
    private func breakdown(_ r: WageRow) -> some View {
        var parts: [(String, Double, UInt32)] = []
        parts.append((T("Grundlohn"), r.baseAmount ?? 0, 0x0A132A))
        parts.append((T("Nacht"), r.nightAmount ?? 0, 0x5B5BD6))
        parts.append((T("Sonntag"), r.sundayAmount ?? 0, 0x38495B))
        parts.append((T("Feiertag"), r.holidayAmount ?? 0, 0x18A3A3))
        parts.append((T("Bonus"), r.bonusAmount ?? 0, 0xE9B90F))
        parts = parts.filter { (p: (String, Double, UInt32)) -> Bool in p.1 > 0 }
        let sum: Double = max(1, parts.reduce(0.0) { (s: Double, p: (String, Double, UInt32)) -> Double in s + p.1 })
        return VStack(alignment: .leading, spacing: 14) {
            Text(T("So setzt er sich zusammen")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
            GeometryReader { geo in
                HStack(spacing: 3) {
                    ForEach(parts, id: \.0) { p in
                        Capsule().fill(Color(hex: p.2)).frame(width: max(6, (geo.size.width - CGFloat(parts.count) * 3) * p.1 / sum))
                    }
                }
            }
            .frame(height: 12)
            VStack(spacing: 10) {
                ForEach(parts, id: \.0) { p in
                    HStack {
                        Circle().fill(Color(hex: p.2)).frame(width: 9, height: 9)
                        Text(p.0).font(Typo.body).foregroundStyle(Palette.soft)
                        Spacer()
                        Text(Money.eur(p.1)).font(Typo.body.weight(.bold)).monospacedDigit().foregroundStyle(Palette.ink)
                    }
                }
                if let rate = r.hourlyRate {
                    HStack { Text(T("Stundenlohn")).font(Typo.body).foregroundStyle(Palette.soft); Spacer(); Text(Money.eur(rate)).font(Typo.body.weight(.bold)).foregroundStyle(Palette.ink) }
                }
                if (r.freeDays ?? 0) > 0 {
                    HStack { Text(T("Freie Tage")).font(Typo.body).foregroundStyle(Palette.soft); Spacer(); Text("\(r.freeDays ?? 0)").font(Typo.body.weight(.bold)).foregroundStyle(Palette.ink) }
                }
            }
            if (r.shiftsOpen ?? 0) > 0 {
                Label(T("%d Schichten warten noch auf Freigabe.", r.shiftsOpen ?? 0), systemImage: "hourglass")
                    .font(Typo.small.weight(.semibold)).foregroundStyle(Palette.live)
            }
        }
        .padding(20)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 32, style: .continuous)).environment(\.onCard, true)
    }

    private func personRow(_ r: WageRow) -> some View {
        let share = total > 0 ? (r.totalAmount ?? 0) / total : 0
        return HStack(spacing: 12) {
            Avatar(name: r.name ?? r.email, size: 42, email: r.email)
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    Text(r.name ?? r.email).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Spacer()
                    Text(Money.eur(r.totalAmount)).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                }
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Palette.fill)
                        Capsule().fill(Palette.ink).frame(width: max(4, g.size.width * share))
                    }
                }.frame(height: 5)
                Text(subline(r))
                    .font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
    }

    private func subline(_ r: WageRow) -> String {
        let h: String = Money.hours(r.minutes)
        let o: Int = r.shiftsOpen ?? 0
        return o > 0 ? h + " · " + T("%d offen", o) : h
    }

    private func load() async {
        if res == nil, let cached = state.api.cached(WageSummaryResponse.self, key: "wages") { res = cached }
        do { res = try await state.api.get("api/wages/summary", cacheKey: "wages") } catch { state.notice = state.handle(error) }
        loaded = true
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
                    EmptyState(symbol: "key", title: T("Keine Schlüssel"), text: isAdmin ? T("Lege den ersten Schlüssel an – oben mit Plus.") : T("Dir sind keine Schlüssel zugeordnet."))
                } else {
                    PageHead(icon: "i3d-schluessel", form: .key, title: items.count == 1 ? T("1 Schlüssel") : T("%d Schlüssel", items.count), text: out == 0 ? T("Alle im Kasten.") : T("%d gerade unterwegs.", out))
                    HStack(spacing: 10) {
                        stat("\(items.count)", T("Schlüssel"))
                        stat("\(out)", T("Ausgegeben"))
                        stat("\(items.count - out)", T("Im Kasten"))
                    }
                    ForEach(groups, id: \.0) { g in
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 10) {
                                SitePhotoBadge(name: g.0, size: 30)
                                Text(g.0).font(.pt(20, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink)
                            }
                            VStack(spacing: 4) { ForEach(g.1) { keyRow($0) } }
                                .padding(6)
                                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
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
                ToolbarItem(placement: .topBarTrailing) {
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

    private func stat(_ v: String, _ l: String) -> some View {
        VStack(spacing: 2) {
            Text(v).font(.pt(22, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
            Text(l).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 14)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }

    private func keyRow(_ k: KeyItem) -> some View {
        HStack(spacing: 12) {
            Image("i3d-freigabe").resizable().scaledToFit().frame(width: 36, height: 36)
            VStack(alignment: .leading, spacing: 2) {
                Text(k.label).font(Typo.strong).foregroundStyle(Palette.ink)
                if let n = k.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2) }
            }
            Spacer(minLength: 8)
            if let h = k.holderName {
                HStack(spacing: 6) {
                    Avatar(name: h, size: 26, email: k.holderEmail)
                    Text(h.components(separatedBy: " ").first ?? h).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                }
                .padding(.leading, 4).padding(.trailing, 10).padding(.vertical, 4)
                .background(Palette.fill, in: Capsule())
            } else {
                Text(T("Im Kasten")).font(.pt(14, .bold)).foregroundStyle(Palette.soft)
                    .padding(.horizontal, 10).padding(.vertical, 6).background(Palette.fill, in: Capsule())
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .contentShape(Rectangle())
        .onTapGesture {
            guard isAdmin else { return }
            Haptics.tap(); issuing = k
        }
        .accessibilityAddTraits(isAdmin ? .isButton : [])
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
            withAnimation(.schifta) { items = r.keys ?? [] }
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
                Text(T("Schlüssel anlegen")).font(Typo.largeTitle).foregroundStyle(Palette.ink).padding(.top, 24)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(state.sites) { s in
                            let on = site == s.name
                            Button { site = s.name } label: {
                                HStack(spacing: 8) {
                                    SitePhotoBadge(name: s.name, size: 26)
                                    Text(s.name).font(Typo.strong).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                                }
                                .padding(.leading, 6).padding(.trailing, 14).padding(.vertical, 6)
                                .background(on ? Palette.action : Palette.fill, in: Capsule())
                            }.buttonStyle(PressStyle())
                        }
                    }
                }
                .scrollClipDisabled()
                TextField(T("Bezeichnung, z. B. Haupteingang"), text: $label).fieldStyle()
                Stepper(value: $count, in: 1...20) { Text(T("%d Stück", count)).font(Typo.strong).foregroundStyle(Palette.ink) }
                TextField(T("Notiz (optional)"), text: $note, axis: .vertical).lineLimit(1...3).fieldStyle()
                Button { save() } label: {
                    Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Anlegen")) } }
                        .font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 58).background(site.isEmpty ? AnyShapeStyle(Palette.faint.opacity(0.55)) : Palette.key, in: Capsule())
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
