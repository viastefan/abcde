import SwiftUI

// Protokoll der Firma (Stefan, 15.12.2026): alles, was passiert ist, als ein
// Verlauf. Oben das Siegel der Prüfsummen-Kette, darunter Bereiche, Personen
// und Suche. Server: GET /api/admin/protocol/feed. Web: ProtocolFeed.tsx.

struct ProtocolFeed: Decodable {
    struct Chain: Decodable { var valid: Bool?; var count: Int?; var since: String? }
    struct Person: Decodable, Identifiable, Equatable { var email: String; var name: String; var n: Int?; var id: String { email } }
    struct Item: Decodable, Identifiable, Equatable {
        var id: String
        var at: String
        var area: String
        var text: String
        var name: String
        var email: String
        var no: Int?
        var seal: String?
    }
    var chain: Chain?
    var total: Int?
    var counts: [String: Int]?
    var people: LossyList<Person>?
    var items: LossyList<Item>?
    var next: String?
}

struct ProtocolView: View {
    @EnvironmentObject private var state: AppState
    @State private var chain: ProtocolFeed.Chain?
    @State private var counts: [String: Int] = [:]
    @State private var people: [ProtocolFeed.Person] = []
    @State private var items: [ProtocolFeed.Item] = []
    @State private var next: String?
    @State private var loaded = false
    @State private var failed = false
    @State private var more = false
    @State private var area = ""
    @State private var person = ""
    @State private var word = ""
    @State private var shown = false

    private struct Area { var id: String; var name: String; var symbol: String; var color: Color }
    private var areas: [Area] {
        [
            Area(id: "zeiten", name: T("Zeiten"), symbol: "clock.fill", color: Color(hex: 0x2F7DE1)),
            Area(id: "plan", name: T("Plan"), symbol: "calendar", color: Color(hex: 0x7A5AE0)),
            Area(id: "geld", name: T("Geld"), symbol: "eurosign", color: Color(hex: 0x2F9A5C)),
            Area(id: "team", name: T("Team"), symbol: "person.2.fill", color: Color(hex: 0xD9577E)),
            Area(id: "objekte", name: T("Objekte"), symbol: "building.2.fill", color: Color(hex: 0x0E8A8A)),
            Area(id: "system", name: T("System"), symbol: "gearshape.fill", color: Color(hex: 0x7B7F87)),
        ]
    }
    private func look(_ id: String) -> Area { areas.first { $0.id == id } ?? areas[5] }

    private struct Day: Identifiable { var id: String; var items: [ProtocolFeed.Item] }
    private var days: [Day] {
        var out: [Day] = []
        for i in items {
            let key = ISODate.parse(i.at).map { Fmt.dayKey($0) } ?? String(i.at.prefix(10))
            if out.last?.id == key { out[out.count - 1].items.append(i) } else { out.append(Day(id: key, items: [i])) }
        }
        return out
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 22) {
                sealCard
                searchField
                filters
                if !loaded { SkeletonCards(count: 3, height: 110) }
                else if failed && items.isEmpty { EmptyState(symbol: "wifi.slash", title: T("Das hat nicht geklappt"), text: T("Zieh nach unten, um es noch einmal zu versuchen.")) }
                else if items.isEmpty { EmptyState(symbol: "checkmark.shield", title: T("Hier steht noch nichts"), text: T("Sobald etwas passiert, erscheint es hier.")) }
                ForEach(days) { day($0) }
                if next != nil { ProgressView().frame(maxWidth: .infinity, minHeight: 60).onAppear { Task { await loadMore() } } }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .scrollDismissesKeyboard(.immediately)
        .pageBackground()
        .pageTitle(T("Protokoll"))
        .refreshable { await load() }
        .task(id: area + "|" + person + "|" + word) {
            if !word.isEmpty { try? await Task.sleep(nanoseconds: 300_000_000) }
            if !Task.isCancelled { await load() }
        }
    }

    // MARK: Siegel

    private var sealCard: some View {
        let ok = chain?.valid ?? true
        return VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 14) {
                Image(systemName: ok ? "checkmark.shield.fill" : "exclamationmark.shield.fill")
                    .font(.mark(30, .bold)).foregroundStyle(ok ? Color(hex: 0x7CF2A0) : Color(hex: 0xFF8A7A))
                    .frame(width: 60, height: 60).background(.white.opacity(0.1), in: Circle())
                    .scaleEffect(shown ? 1 : 0.7).animation(.spring(response: 0.5, dampingFraction: 0.6), value: shown)
                VStack(alignment: .leading, spacing: 2) {
                    Text(ok ? T("Lückenlos geprüft") : T("Hier stimmt etwas nicht")).font(.pt(22, .heavy)).tracking(-0.5).foregroundStyle(.white)
                    Text(sealLine).font(Typo.small).foregroundStyle(.white.opacity(0.7)).contentTransition(.numericText())
                }
            }
            Text(ok ? T("Jeder Eintrag trägt eine Nummer und hängt am Eintrag davor. Ändert jemand etwas nachträglich, fällt es hier auf.") : T("Ein Eintrag wurde nachträglich verändert oder entfernt.")).font(Typo.small).foregroundStyle(.white.opacity(0.75))
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading)
        .background(LinearGradient(colors: [Color(hex: 0x2B2622), Color(hex: 0x16130F)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 36, style: .continuous))
        .onAppear { shown = true }
    }
    private var sealLine: String {
        let n = T("%d Einträge", chain?.count ?? 0)
        guard let s = chain?.since, let d = ISODate.parse(s) else { return n }
        return n + ", " + T("seit %@", d.formatted(.dateTime.day().month(.wide).year()))
    }

    private var searchField: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass").font(.mark(16, .bold)).foregroundStyle(Palette.soft)
            TextField(T("Name, Objekt, Vorgang"), text: $word).font(Typo.strong).foregroundStyle(Palette.ink).autocorrectionDisabled()
            if !word.isEmpty { Button { word = "" } label: { Image(systemName: "xmark.circle.fill").font(.mark(17, .bold)).foregroundStyle(Palette.faint) }.accessibilityLabel(T("Löschen")) }
        }
        .padding(.horizontal, 18).frame(height: 52).background(Palette.surface, in: Capsule()).environment(\.onCard, true)
    }

    private var filters: some View {
        VStack(alignment: .leading, spacing: 12) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    chip(T("Alles"), on: area.isEmpty) { area = "" }
                    ForEach(areas.filter { (counts[$0.id] ?? 0) > 0 }, id: \.id) { a in
                        chip(a.name, on: area == a.id, symbol: a.symbol, color: a.color) { area = area == a.id ? "" : a.id }
                    }
                }
            }
            .scrollClipDisabled()
            if people.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 14) {
                        ForEach(people) { p in
                            let on = person == p.email
                            Button { Haptics.select(); withAnimation(.schifta) { person = on ? "" : p.email } } label: {
                                VStack(spacing: 5) {
                                    Avatar(name: p.name, size: 50, email: p.email).padding(3)
                                        .overlay { Circle().strokeBorder(on ? Palette.live : .clear, lineWidth: 2.5) }
                                    Text(p.name.components(separatedBy: " ").first ?? p.name).font(.pt(14, .bold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1)
                                }
                                .frame(width: 64).opacity(person.isEmpty || on ? 1 : 0.5)
                            }
                            .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
                .scrollClipDisabled()
            }
        }
    }
    private func chip(_ t: String, on: Bool, symbol: String? = nil, color: Color = Palette.ink, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            HStack(spacing: 7) {
                if let symbol { Image(systemName: symbol).font(.mark(13, .bold)).foregroundStyle(on ? Palette.startGlyph : color) }
                Text(t).font(.pt(16, .bold)).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
            }
            .padding(.horizontal, 16).frame(height: 42).background(on ? Palette.ink : Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Verlauf

    private func dayName(_ key: String) -> String {
        guard let d = Fmt.date(fromDayKey: key) else { return key }
        if Calendar.current.isDateInToday(d) { return T("Heute") }
        if Calendar.current.isDateInYesterday(d) { return T("Gestern") }
        return d.formatted(.dateTime.weekday(.wide).day().month(.wide))
    }
    private func day(_ d: Day) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(dayName(d.id)).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(d.items.enumerated()), id: \.element.id) { i, e in row(e, last: i == d.items.count - 1) }
            }
            .padding(.vertical, 8).padding(.horizontal, 16)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 34, style: .continuous)).environment(\.onCard, true)
        }
        .transition(.opacity)
    }
    private func row(_ e: ProtocolFeed.Item, last: Bool) -> some View {
        let a = look(e.area)
        return HStack(alignment: .top, spacing: 14) {
            Image(systemName: a.symbol).font(.mark(15, .bold)).foregroundStyle(.white)
                .frame(width: 38, height: 38).background(a.color.gradient, in: Circle())
            VStack(alignment: .leading, spacing: 4) {
                Text(e.text).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                Text(e.name + ", " + Fmt.time(iso: e.at)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft)
                if let no = e.no, let seal = e.seal {
                    Label(T("Nr. %d", no) + " · " + String(seal.prefix(6)), systemImage: "checkmark.seal.fill").font(.pt(14, .semibold)).monospaced().foregroundStyle(Palette.faint)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 11)
        .background(alignment: .topLeading) {
            // Der Faden von Eintrag zu Eintrag.
            if !last { Rectangle().fill(Palette.ink.opacity(0.1)).frame(width: 2).padding(.leading, 18).padding(.top, 53).padding(.bottom, -7) }
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Laden

    private func query(_ before: String? = nil) -> [String: String] {
        var q: [String: String] = [:]
        if !area.isEmpty { q["area"] = area }
        if !person.isEmpty { q["person"] = person }
        if !word.isEmpty { q["q"] = word }
        if let before { q["before"] = before }
        return q
    }
    private func load() async {
        do {
            let r: ProtocolFeed = try await state.api.get("api/admin/protocol/feed", query: query())
            if Task.isCancelled { return }
            withAnimation(.schifta) {
                chain = r.chain; counts = r.counts ?? [:]; people = r.people?.items ?? []
                items = r.items?.items ?? []; next = r.next; failed = false; loaded = true
            }
        } catch {
            if Task.isCancelled { return }
            failed = true; loaded = true
        }
    }
    private func loadMore() async {
        guard let n = next, !more else { return }
        more = true
        defer { more = false }
        guard let r: ProtocolFeed = try? await state.api.get("api/admin/protocol/feed", query: query(n)) else { next = nil; return }
        let have = Set(items.map(\.id))
        items += (r.items?.items ?? []).filter { !have.contains($0.id) }
        next = r.next
    }
}
