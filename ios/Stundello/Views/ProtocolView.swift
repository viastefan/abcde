import SwiftUI
import UIKit

// Protokoll der Firma (Stefan, 15.12.2026): alles, was passiert ist, als ein
// Verlauf. Oben das Siegel der Prüfsummen-Kette, darunter Bereiche, Personen
// und Suche. Server: GET /api/admin/protocol/feed. Web: ProtocolFeed.tsx.

struct ProtocolFeed: Decodable {
    /// Bei einem Bruch: ab welchem Eintrag, wann der war und ob davor etwas fehlt („luecke") oder er selbst geändert wurde („inhalt").
    struct Chain: Decodable { var valid: Bool?; var count: Int?; var since: String?; var brokenSeq: Int?; var brokenAt: String?; var broken: String? }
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
    /// Sprung zum gebrochenen Eintrag: die Liste beginnt dort.
    @State private var from: String?
    @State private var sharing: ShareFile?

    private struct Area { var id: String; var name: String; var symbol: String; var color: Color }
    private var areas: [Area] {
        [
            Area(id: "zeiten", name: T("Zeiten"), symbol: "clock.fill", color: Palette.link),
            Area(id: "plan", name: T("Plan"), symbol: "calendar", color: Color(hex: 0x7A5AE0)),
            Area(id: "geld", name: T("Geld"), symbol: "eurosign", color: Palette.good),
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
                nothing
                ForEach(days) { day($0) }
                if next != nil { ProgressView().frame(maxWidth: .infinity, minHeight: 60).onAppear { Task { await loadMore() } } }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .scrollDismissesKeyboard(.immediately)
        .pageBackground()
        .pageTitle(T("Protokoll"))
        .toolbar {
            if !items.isEmpty {
                HeadItem(.topBarTrailing) {
                    Button(action: share) { HeadIcon("square.and.arrow.up") }.accessibilityLabel(T("Als PDF teilen"))
                }
            }
        }
        .sheet(item: $sharing) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .refreshable { await load() }
        .task(id: [area, person, word, from ?? ""]) {
            if !word.isEmpty { try? await Task.sleep(nanoseconds: 300_000_000) }
            if !Task.isCancelled { await load() }
        }
    }

    @ViewBuilder private var nothing: some View {
        if !loaded { SkeletonCards(count: 3, height: 110) }
        else if failed && items.isEmpty { EmptyState(symbol: "wifi.slash", title: T("Das hat nicht geklappt"), text: T("Zieh nach unten, um es noch einmal zu versuchen.")) }
        else if items.isEmpty { EmptyState(symbol: "checkmark.shield", title: T("Hier steht noch nichts"), text: T("Sobald etwas passiert, erscheint es hier.")) }
    }

    private func share() {
        Haptics.tap()
        let firm = state.company?.company?.name ?? ""
        if let u = ProtocolPaper.make(items: items, firm: firm, ok: chain?.valid != false) { sharing = ShareFile(url: u) }
    }

    // MARK: Siegel

    /// Weiß und in den Grund eingelassen statt der dunklen Karte (Stefan, 31.12.2026, 03:46). Farbe trägt nur das Schild.
    private var sealCard: some View {
        // Solange nichts geladen ist, wird auch nichts behauptet.
        let known = chain != nil, ok = chain?.valid ?? true
        let tone = !known ? Palette.soft : ok ? Palette.link : Palette.danger
        return VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 14) {
                Image(systemName: !known ? "shield" : ok ? "checkmark.shield.fill" : "exclamationmark.shield.fill")
                    .font(.mark(28, .bold)).foregroundStyle(tone)
                    .frame(width: 58, height: 58).background(tone.opacity(0.1), in: Circle())
                    .scaleEffect(shown ? 1 : 0.7).animation(.spring(response: 0.5, dampingFraction: 0.6), value: shown)
                VStack(alignment: .leading, spacing: 2) {
                    Text(!known ? (failed ? T("Gerade nicht erreichbar") : T("Wird geprüft")) : ok ? T("Lückenlos geprüft") : T("Hier stimmt etwas nicht")).font(.pt(22, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                        .lineLimit(1).minimumScaleFactor(0.8)
                    if known { Text(sealLine).font(Typo.small).foregroundStyle(Palette.soft).contentTransition(.numericText()) }
                }
                Spacer(minLength: 0)
            }
            if known, !ok { breach } else {
            Text(ok ? T("Jeder Eintrag trägt eine Nummer und hängt am Eintrag davor. Ändert jemand etwas nachträglich, fällt es hier auf.") : T("Ein Eintrag wurde nachträglich verändert oder entfernt."))
                .font(Typo.small).foregroundStyle(ok ? Palette.soft : Palette.danger).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
        .onAppear { shown = true }
    }
    /// Ab welchem Eintrag es nicht mehr stimmt (Prüfung 31.12.2026, 6.13), mit dem Weg dorthin.
    private var breach: some View {
        let why = chain?.broken == "luecke" ? T("Davor fehlt ein Eintrag oder die Reihenfolge wurde geändert.") : chain?.broken == "inhalt" ? T("Dieser Eintrag wurde nachträglich geändert.") : T("Ein Eintrag wurde nachträglich verändert oder entfernt.")
        return VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                if let no = chain?.brokenSeq {
                    let at: String = chain?.brokenAt.map { ", " + Say.stamp($0) } ?? ""
                    Text(T("Ab Eintrag Nr. %d", no) + at).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                }
                Text(why).font(Typo.small).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            if chain?.brokenAt != nil {
                Button { Haptics.tap(); jump() } label: {
                    Text(from == nil ? T("Zum Eintrag") : T("Alles zeigen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 44).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
    }
    /// Der Server liefert, was vor einem Zeitpunkt liegt: eine Sekunde nach dem Eintrag steht er ganz oben.
    private func jump() {
        guard from == nil, let at = ISODate.parse(chain?.brokenAt) else { withAnimation(.schifta) { from = nil }; return }
        withAnimation(.schifta) { area = ""; person = ""; word = ""; from = ISODate.string(at.addingTimeInterval(1)) }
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
        .padding(.horizontal, 18).frame(height: 48).background(Palette.surface, in: Capsule()).environment(\.onCard, true)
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
                                    Avatar(name: p.name, size: 50, email: p.email, opens: false).padding(3)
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
                if let symbol { Image(systemName: symbol).font(.mark(13, .bold)).foregroundStyle(on ? Palette.pickedInk : color) }
                Text(t).font(.pt(16, .bold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
            }
            .padding(.horizontal, 16).frame(height: 42).background(on ? Palette.picked : Palette.surface, in: Capsule())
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
            Text(dayName(d.id)).sectionHead()
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(d.items.enumerated()), id: \.element.id) { i, e in row(e, last: i == d.items.count - 1) }
            }
            .padding(.vertical, 8).padding(.horizontal, 16)
            .cardGround(26).environment(\.onCard, true)
        }
        .transition(.opacity)
    }
    private func numberLine(_ no: Int, _ seal: String, _ cut: Bool) -> String {
        let base = T("Nr. %d", no) + " · " + String(seal.prefix(6))
        return cut ? base + " · " + T("ab hier unterbrochen") : base
    }
    private func row(_ e: ProtocolFeed.Item, last: Bool) -> some View {
        let a = look(e.area), cut = chain?.valid == false && e.no != nil && e.no == chain?.brokenSeq
        return HStack(alignment: .top, spacing: 14) {
            // Ruhiger: Zeichen auf zarter Fläche statt buntem Kreis, Text in normaler Stärke, Uhrzeit rechts, Nummer klein darunter (Stefan, 30.12.2026, 03:49).
            Image(systemName: a.symbol).font(.mark(14, .semibold)).foregroundStyle(a.color)
                .frame(width: 34, height: 34).background(a.color.opacity(0.12), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(e.name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Spacer(minLength: 4)
                    Text(Fmt.time(iso: e.at)).font(.pt(14, .medium)).monospacedDigit().foregroundStyle(Palette.soft)
                }
                Text(e.text).font(.pt(15, .regular)).foregroundStyle(Palette.ink).lineSpacing(2).fixedSize(horizontal: false, vertical: true).textMenu(e.text)
                if let no = e.no, let seal = e.seal {
                    Text(numberLine(no, seal, cut)).font(.pt(14, cut ? .bold : .medium)).monospaced().foregroundStyle(cut ? Palette.danger : Palette.faint)
                        .fixedSize(horizontal: false, vertical: true)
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
        if let before = before ?? from { q["before"] = before }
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
            withAnimation(.schifta) { failed = true; loaded = true }
            // Steht schon etwas da, sagt eine Meldung, dass es der letzte Stand ist.
            if !items.isEmpty { state.notice = state.handle(error) }
        }
    }
    private func loadMore() async {
        guard let n = next, !more else { return }
        more = true
        defer { more = false }
        let r: ProtocolFeed
        do { r = try await state.api.get("api/admin/protocol/feed", query: query(n)) }
        catch {
            // Beim Scrollen abgebrochen heißt nicht zu Ende: dann bleibt der Weg zum Rest offen.
            if !Task.isCancelled { let text = state.handle(error); if !text.isEmpty { state.notice = text; next = nil } }
            return
        }
        let have = Set(items.map(\.id))
        items += (r.items?.items ?? []).filter { !have.contains($0.id) }
        next = r.next
    }
}


/// Das Protokoll als PDF, auf dem Gerät gesetzt: genau die Einträge, die gerade zu sehen sind (mit Filter und Suche).
enum ProtocolPaper {
    static func make(items: [ProtocolFeed.Item], firm: String, ok: Bool) -> URL? {
        let page = CGRect(x: 0, y: 0, width: 595, height: 842), left: CGFloat = 48, width: CGFloat = 595 - 96
        let head = UIFont.systemFont(ofSize: 20, weight: .bold), strong = UIFont.systemFont(ofSize: 10.5, weight: .semibold)
        let plain = UIFont.systemFont(ofSize: 10.5, weight: .regular), small = UIFont.monospacedSystemFont(ofSize: 8.5, weight: .regular)
        let ink = UIColor.black, soft = UIColor(white: 0.42, alpha: 1)
        let day = DateFormatter(); day.locale = Locale.current; day.dateFormat = "EEEE, d. MMMM yyyy"
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Protokoll.pdf")
        let renderer = UIGraphicsPDFRenderer(bounds: page)
        do {
            try renderer.writePDF(to: url) { ctx in
                var y: CGFloat = 0, lastDay = ""
                func draw(_ text: String, _ font: UIFont, _ color: UIColor, gap: CGFloat) {
                    let attr: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color]
                    let box = (text as NSString).boundingRect(with: CGSize(width: width, height: 2000), options: [.usesLineFragmentOrigin], attributes: attr, context: nil)
                    if y + box.height > 842 - 54 { ctx.beginPage(); y = 54 }
                    (text as NSString).draw(with: CGRect(x: left, y: y, width: width, height: box.height + 2), options: [.usesLineFragmentOrigin], attributes: attr, context: nil)
                    y += box.height + gap
                }
                ctx.beginPage(); y = 54
                draw(T("Protokoll"), head, ink, gap: 4)
                draw([firm, ok ? T("Lückenlos geprüft") : T("Hier stimmt etwas nicht"), T("%d Einträge", items.count)].filter { !$0.isEmpty }.joined(separator: " · "), plain, soft, gap: 16)
                for e in items {
                    let d = ISODate.parse(e.at).map { day.string(from: $0) } ?? ""
                    if d != lastDay { lastDay = d; y += 6; draw(d, strong, ink, gap: 6) }
                    draw(Fmt.time(iso: e.at) + "  " + e.name, strong, ink, gap: 1)
                    draw(e.text, plain, ink, gap: 1)
                    if let no = e.no, let seal = e.seal { draw(T("Nr. %d", no) + " · " + seal, small, soft, gap: 8) } else { y += 8 }
                }
            }
            return url
        } catch { return nil }
    }
}
