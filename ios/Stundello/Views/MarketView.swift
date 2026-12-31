import SwiftUI

// MARK: - Daten (`/api/market`, Formen wie lib/market-data.ts)

struct MarketPerson: Decodable, Equatable {
    var email: String
    var name: String
    var avatarUrl: String?
    var city: String?
    var about: String?
    var kinds: [String]?
    var stars: Double?
    var ratings: Int?
    var jobs: Int?
    var kept: Int?
    var zip: String?
    var radiusKm: Int?
    var active: Bool?
    var years: Int?
    var gear: [String]?
    var langs: [String]?
    var insured: Bool?
    /// Gewerbe und Haftpflicht sind hinterlegt.
    var checked: Bool?
    /// Nur im eigenen Profil: Tage (0 = Montag), Tageszeiten, Wunsch je Stunde, wie vollständig.
    var days: [Int]?
    var slots: [String]?
    var minRate: Double?
    /// Eigener Preis: ob Betriebe ihn sehen (eigenes Profil), und der gezeigte Preis (Sicht der Betriebe).
    var showRate: Bool?
    var rate: Double?
    /// Wie viele Hinweise auf passende Aufträge: alle, gut oder top.
    var alert: String?
    var complete: Int?
    /// Betriebe dürfen mich finden und fragen.
    var findable: Bool?
}
/// Eine Person, wie Betriebe sie beim Suchen sehen: ohne E-Mail, Nachname und Foto.
struct MarketHelper: Decodable, Equatable, Identifiable {
    var key: String
    var name: String
    var city: String
    var km: Int
    var kinds: [String]?
    var about: String?
    var stars: Double?
    var ratings: Int?
    var jobs: Int?
    var score: Int
    var years: Int?
    var gear: [String]?
    var langs: [String]?
    /// Eigener Preis je Stunde, nur wenn die Person ihn zeigt.
    var rate: Double?
    var avatarUrl: String?
    var id: String { key }
}
/// Ausfall: Objekt und Zeit stehen schon fest.
struct CoverNeed: Equatable, Identifiable {
    var site: String
    var date: String
    var start: String
    var end: String
    var event: String
    var move: String
    var id: String { event + move }
}
/// Wie gut Auftrag und Person zusammenpassen, mit Gründen (lib/market-data.ts).
struct MarketMatch: Decodable, Equatable {
    struct Part: Decodable, Equatable { var key: String; var got: Double; var max: Double; var note: String; var n: Double? }
    var score: Int
    var parts: [Part]
}
struct MarketFace: Decodable, Equatable { var email: String; var name: String; var avatarUrl: String? }
struct MarketMessage: Decodable, Equatable { var by: String; var name: String?; var text: String; var at: String }
struct MarketRating: Decodable, Equatable { var stars: Int; var text: String? }
struct MarketBooking: Decodable, Equatable, Identifiable {
    struct Team: Decodable, Equatable { var name: String; var people: [MarketFace] }
    var person: MarketPerson
    var match: MarketMatch?
    var size: Int?
    var team: Team?
    var status: String
    var at: String
    var messages: [MarketMessage]?
    var forWorker: MarketRating?
    var forLead: MarketRating?
    /// Der Beleg zur Zusage liegt bereit.
    var deal: Bool?
    /// Einsatztage für denselben Betrieb in 90 Tagen, erst ab dem Hinweis.
    var bond: Int?
    var id: String { person.email + at }
    var isOn: Bool { status == "angefragt" || status == "bestaetigt" }
}
struct MarketGig: Decodable, Equatable, Identifiable {
    struct Pay: Decodable, Equatable { var type: String; var amount: Double }
    struct Firm: Decodable, Equatable { var name: String; var stars: Double?; var ratings: Int? }
    var id: String
    var title: String?
    var kind: String
    var date: String
    var start: String
    var end: String
    var pay: Pay
    var spots: Int
    var taken: Int
    var mode: String
    var note: String?
    var material: Bool?
    var zip: String?
    var city: String
    var lat: Double
    var lng: Double
    var km: Int?
    var match: MarketMatch?
    var company: Firm
    var state: String
    var address: String?
    var site: String?
    /// Der Betrieb hat mich dafür gefragt.
    var asked: Bool?
    /// So oft wäre ich mit diesem Auftrag in 90 Tagen bei diesem Betrieb, erst ab dem Hinweis.
    var bond: Int?
    /// Nur für den Betrieb: wen er gefragt hat.
    var askedKeys: [String]?
    var mine: MarketBooking?
    var bookings: [MarketBooking]?

    var minutes: Int {
        func m(_ t: String) -> Int {
            let p = t.split(separator: ":").compactMap { Int($0) }
            return p.count == 2 ? p[0] * 60 + p[1] : 0
        }
        let d = m(end) - m(start)
        return d > 0 ? d : d + 1440
    }
    /// Was eine Person dafür bekommt.
    var total: Double { pay.type == "fest" ? pay.amount : (Double(minutes) / 60 * pay.amount * 100).rounded() / 100 }
    var color: Color { MarketKind.color(kind) }
    var name: String { (title ?? "").isEmpty ? MarketKind.name(kind) : (title ?? "") }
    var isLive: Bool { state == "offen" || state == "voll" }
}
struct MarketTeam: Decodable, Equatable { var id: String; var name: String; var code: String; var owner: String; var people: [MarketFace] }
/// Freischaltung (lib/market-pass.ts): anschauen geht immer, annehmen nur damit.
struct MarketPass: Decodable, Equatable {
    var ok: Bool
    var at: String?
    var name: String?
    var firm: String?
    var form: String?
    var country: String?
    var birth: String?
    var street: String?
    var zip: String?
    var city: String?
    var insurer: String?
    var taxEnd: String?
    var idEnd: String?
    var vatId: String?
    var doc: String?
}
struct MarketResponse: Decodable {
    var pass: MarketPass?
    struct Here: Decodable { var city: String; var lat: Double; var lng: Double; var radiusKm: Int }
    var me: MarketPerson?
    var here: Here
    var gigs: LossyList<MarketGig>
    var mine: LossyList<MarketGig>
    var posted: LossyList<MarketGig>?
    /// Nur für Betriebe: Leute in der Nähe.
    var people: LossyList<MarketHelper>?
    var team: MarketTeam?
    var myEmail: String
    var myName: String?
}

enum MarketKind {
    static let all = ["unterhalt", "grund", "glas", "treppenhaus", "bau", "sonder"]
    static func name(_ k: String) -> String {
        switch k {
        case "grund": return T("Grundreinigung")
        case "glas": return T("Glasreinigung")
        case "treppenhaus": return T("Treppenhaus")
        case "bau": return T("Bauendreinigung")
        case "sonder": return T("Sonderreinigung")
        default: return T("Unterhaltsreinigung")
        }
    }
    static func color(_ k: String) -> Color {
        switch k {
        case "grund": return Color(hex: 0xC93A5E)
        case "glas": return Color(hex: 0x1197AB)
        case "treppenhaus": return Color(hex: 0x8459D8)
        case "bau": return Color(hex: 0xB9810F)
        case "sonder": return Color(hex: 0xE0703A)
        default: return Palette.link
        }
    }
    static func eur(_ v: Double) -> String {
        let whole = v == v.rounded()
        return whole ? "\(Int(v)) €" : String(format: "%.2f €", v).replacingOccurrences(of: ".", with: ",")
    }
    static func day(_ key: String) -> String {
        guard let d = Fmt.date(fromDayKey: key) else { return key }
        if Calendar.current.isDateInToday(d) { return T("Heute") }
        if Calendar.current.isDateInTomorrow(d) { return T("Morgen") }
        return Fmt.dayShort(d)
    }
}

/// Umbrechende Reihe für Kapseln.
struct WrapRow: Layout {
    var spacing: CGFloat = 7
    /// Abstand der Zeilen, sonst wie zwischen den Teilen.
    var rows: CGFloat? = nil
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 320
        let slots = arrange(width, subviews)
        return CGSize(width: width, height: slots.last.map { $0.y + $0.h } ?? 0)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (i, s) in arrange(bounds.width, subviews).enumerated() {
            subviews[i].place(at: CGPoint(x: bounds.minX + s.x, y: bounds.minY + s.y), proposal: ProposedViewSize(width: s.w, height: s.h))
        }
    }
    private struct Slot { var x: CGFloat; var y: CGFloat; var w: CGFloat; var h: CGFloat }
    private func arrange(_ width: CGFloat, _ subviews: Subviews) -> [Slot] {
        var out: [Slot] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var line: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(ProposedViewSize(width: width, height: nil))
            if x > 0 && x + s.width > width { x = 0; y += line + (rows ?? spacing); line = 0 }
            out.append(Slot(x: x, y: y, w: s.width, h: s.height))
            x += s.width + spacing
            line = max(line, s.height)
        }
        return out
    }
}

@MainActor
final class MarketModel: ObservableObject {
    @Published var data: MarketResponse?
    @Published var busy = false
    @Published var error: String?
    @Published var won: String?
    /// Seit dem Öffnen neu dazugekommen: leuchtet auf dem Radar.
    @Published var fresh: Set<String> = []
    /// Umkreis zum Ausprobieren, solange es noch kein Profil gibt.
    var km = 50
    private var seen: Set<String>?

    func load(_ state: AppState) async {
        do {
            let r: MarketResponse = try await state.api.get("api/market", query: ["km": "\(km)"], cacheKey: "market")
            take(r)
        } catch { if data == nil { self.error = state.handle(error) } }
    }
    private func take(_ r: MarketResponse) {
        let ids = Set(r.gigs.items.map(\.id))
        if let seen { fresh.formUnion(ids.subtracting(seen)) }
        seen = (seen ?? []).union(ids)
        withAnimation(.schifta) { data = r }
    }
    @discardableResult
    func call(_ state: AppState, _ body: [String: Any]) async -> Bool {
        busy = true
        error = nil
        defer { busy = false }
        do {
            let r: MarketResponse = try await state.api.request("POST", "api/market", body: body)
            seen = nil
            take(r)
            if body["action"] as? String == "take", let id = body["id"] as? String,
               r.mine.items.first(where: { $0.id == id })?.mine?.status == "bestaetigt" {
                won = id
                Haptics.notify(.success)
            }
            return true
        } catch {
            self.error = state.handle(error)
            Haptics.notify(.error)
            return false
        }
    }
}

// MARK: - Seite

/// Marktplatz (Stefan, 15.12.2026): Google-Karte mit Aufträgen in der Region, mit einem
/// Tipp annehmen, allein oder als Team. Betriebe stellen hier ein. Wie MarketView.tsx.
struct MarketView: View {
    @EnvironmentObject private var state: AppState
    /// „Meine Karte" in den Einstellungen: gleich das eigene Profil öffnen.
    var opensCard = false
    @StateObject private var model = MarketModel()
    private enum Tab: String, CaseIterable { case post, people, find, mine }
    private enum Panel: String, Identifiable { case profile, post, pass; var id: String { rawValue } }
    @State private var tab: Tab?
    @State private var kind = ""
    @State private var openId: String?
    @State private var panel: Panel?
    /// Wer gleich gefragt werden soll.
    @State private var helper: MarketHelper?
    @State private var choosing = false
    /// Auftrag, für den gerade Profil oder Freischaltung ausgefüllt wird: danach geht es dort weiter.
    @State private var back: String?
    private func move(_ next: @escaping () -> Void) {
        openId = nil; panel = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45, execute: next)
    }
    private func goOn() {
        guard let id = back else { return }
        let needsPass = model.data?.pass?.ok != true
        move { if needsPass { panel = .pass } else { back = nil; openId = id } }
    }

    private var gigs: [MarketGig] { (model.data?.gigs.items ?? []).filter { kind.isEmpty || $0.kind == kind } }
    private var posted: [MarketGig]? { model.data?.posted?.items }
    private var current: Tab { tab ?? (posted != nil ? .post : .find) }
    private var asks: Int { (posted ?? []).filter { $0.state == "offen" }.reduce(0) { $0 + ($1.bookings ?? []).filter { $0.status == "angefragt" }.count } }
    private func gig(_ id: String) -> MarketGig? {
        guard let d = model.data else { return nil }
        return (d.gigs.items + d.mine.items + (d.posted?.items ?? [])).first { $0.id == id }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                // Damit jeder merkt, dass hier noch gebaut wird (Stefan, 27.12.2026, 12:09).
                HStack(spacing: 10) {
                    BetaTag()
                    Text(T("Hier wächst noch etwas. Sag uns, was fehlt.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                .padding(.bottom, 4).accessibilityElement(children: .combine)
                if let d = model.data {
                    top(d)
                    switch current {
                    case .find: find(d)
                    case .mine: mineList(d)
                    case .post: postList
                    case .people: helpers(d)
                    }
                } else if let e = model.error {
                    Text(e).font(Typo.body).foregroundStyle(Palette.soft)
                } else { SkeletonCards(count: 3, height: 150) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .pageBackground()
        .titleBacking()
        .pageTitle(T("Marktplatz"))
        .refreshable { await model.load(state) }
        .task {
            // Solange die Seite offen ist, kommt Neues von selbst.
            var first = opensCard
            while !Task.isCancelled {
                await model.load(state)
                if first { first = false; panel = .profile }
                try? await Task.sleep(for: .seconds(45))
            }
        }
        .sheet(item: Binding(get: { openId.map { SheetId(id: $0) } }, set: { openId = $0?.id; if $0 == nil { model.error = nil; model.won = nil } })) { s in
            if let g = gig(s.id) {
                GigSheet(gig: g, model: model, onProfile: { back = s.id; move { panel = .profile } }, onPass: { back = s.id; move { panel = .pass } })
                    .presentationDetents(Metrics.tall).schiftaSheet()
            } else { Color.clear.onAppear { openId = nil } }
        }
        .confirmationDialog(T("Für welchen Auftrag?"), isPresented: $choosing, titleVisibility: .visible, presenting: helper) { h in
            ForEach((posted ?? []).filter { $0.state == "offen" && $0.askedKeys?.contains(h.key) != true }.prefix(5)) { g in
                Button((g.site ?? g.city) + ", " + MarketKind.day(g.date) + ", " + g.start) { Task { if await model.call(state, ["action": "ask", "id": g.id, "people": [h.key]]) { Haptics.notify(.success) } } }
            }
            Button(T("Neuer Auftrag")) { panel = .post }
            Button(T("Abbrechen"), role: .cancel) {}
        }
        .sheet(item: $panel) { p in
            Group {
                switch p {
                case .profile: MarketProfileSheet(model: model, onPass: { move { panel = .pass } }, onSaved: goOn)
                case .pass: MarketPassSheet(model: model, onSaved: goOn)
                case .post: MarketPostSheet(model: model, ask: helper.map { [$0] } ?? []) { tab = .post }
                }
            }
            .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }
    private struct SheetId: Identifiable { var id: String }

    private func top(_ d: MarketResponse) -> some View {
        HStack(spacing: 8) {
            HStack(spacing: 2) {
                // Zwei Seiten: Betriebe vergeben und finden Leute, Selbstständige finden Aufträge.
                if posted != nil {
                    seg(.post, T("Vergeben"), asks)
                    seg(.people, T("Leute"), 0)
                    if !d.mine.items.isEmpty { seg(.mine, T("Meine"), d.mine.items.filter(\.isLive).count) }
                } else {
                    seg(.find, T("Finden"), 0)
                    seg(.mine, T("Meine"), d.mine.items.filter(\.isLive).count)
                }
            }
            .padding(4).background(Palette.fill, in: Capsule())
            Spacer(minLength: 0)
            if posted == nil {
                Button { model.error = nil; back = nil; panel = .profile } label: {
                    Avatar(name: d.myName ?? d.me?.name ?? "", size: 44, email: d.myEmail, opens: false)
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Dein Profil"))
            }
        }
    }
    private func seg(_ t: Tab, _ title: String, _ n: Int) -> some View {
        let on = current == t
        return Button { Haptics.select(); withAnimation(.schifta) { tab = t } } label: {
            HStack(spacing: 6) {
                Text(title).font(.pt(15, .semibold)).lineLimit(1)
                if n > 0 { Text("\(n)").font(.pt(14, .heavy)).foregroundStyle(Palette.startGlyph).padding(.horizontal, 7).padding(.vertical, 2).background(Palette.live, in: Capsule()) }
            }
            .foregroundStyle(on ? Palette.ink : Palette.soft)
            .padding(.horizontal, 13).frame(minHeight: 40)
            .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.06), radius: 5, y: 2) } }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder private func find(_ d: MarketResponse) -> some View {
        MarketMapCard(data: d, gigs: gigs, fresh: model.fresh) { openId = $0 } onRadius: { r in
            if d.me == nil { model.km = r; Task { await model.load(state) } } else { Task { await model.call(state, ["action": "profile", "radiusKm": r]) } }
        }
        let kinds = MarketKind.all.filter { k in d.gigs.items.contains { $0.kind == k } }
        if kinds.count > 1 {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 7) {
                    KindChip(title: T("Alle"), color: nil, on: kind.isEmpty) { kind = "" }
                    ForEach(kinds, id: \.self) { k in
                        KindChip(title: MarketKind.name(k), color: MarketKind.color(k), on: kind == k) { withAnimation(.schifta) { kind = kind == k ? "" : k } }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
            }
            .padding(.horizontal, -Metrics.pagePadding)
        }
        if d.me == nil, !gigs.isEmpty {
            Button { Haptics.tap(); panel = .profile } label: {
                HStack(spacing: 14) {
                    MatchRing(score: 92, size: 44)
                    Text(T("Mit Profil siehst du, wie gut jeder Auftrag zu dir passt.")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                }
                .padding(16).cardGround(26).environment(\.onCard, true)
            }
            .buttonStyle(PressStyle())
        }
        if gigs.isEmpty {
            empty(T("Gerade ist nichts frei"), d.me == nil ? T("Leg dein Profil an, dann sagen wir dir bei neuen Aufträgen sofort Bescheid.") : T("Sobald ein Betrieb in deiner Nähe etwas einstellt, bekommst du Bescheid."), d.me == nil ? T("Profil anlegen") : nil) { panel = .profile }
        }
        ForEach(gigs) { g in GigCard(gig: g, fresh: model.fresh.contains(g.id)) { openId = g.id } }
    }

    @ViewBuilder private func helpers(_ d: MarketResponse) -> some View {
        let list = d.people?.items ?? []
        if list.isEmpty {
            // Niemand in der Nähe ist kein leerer Kasten, sondern der Anfang (Stefan, 26.12.2026, 10:53): die blaue Karte mit dem
            // Stand und darunter in drei Zeilen, wie es weitergeht.
            Button { postNew() } label: {
                MarketTeaser(lead: true, title: T("Wer übernimmt den Auftrag?"), text: T("Sag Nello, was zu tun ist. Wer passt, bekommt sofort Bescheid."), key: T("Nello fragen"))
            }
            .buttonStyle(PressStyle())
            // Der Weg als eine Linie mit drei Stationen (Stefan, 26.12.2026, 12:18): man sieht, dass eins auf das andere folgt.
            Text(T("So läuft es ab")).sectionHead().padding(.top, 14)
            VStack(alignment: .leading, spacing: 0) {
                stepLine("i3d-chat", T("Du sagst, was fehlt"), T("Objekt, Tag und Uhrzeit, in einem Satz."), Spark.blue)
                stepLine("i3d-glocke", T("Selbstständige melden sich"), T("Nur wer passt und in der Nähe ist."), Spark.amber)
                stepLine("i3d-freigabe", T("Du suchst aus"), T("Erst dann sieht die Person die Adresse."), Spark.teal, last: true)
            }
            .padding(.horizontal, 18).padding(.top, 20).padding(.bottom, 18).frame(maxWidth: .infinity, alignment: .leading)
            .cardGround(26)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Text(T("Wer übernimmt den Auftrag?")).sectionHead()
                Text(T("Selbstständige in deiner Nähe. Frag direkt an, sie entscheiden selbst.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            .padding(.top, 8)
        }
        let open = (posted ?? []).filter { $0.state == "offen" }
        ForEach(list) { h in
            HelperCard(person: h, asked: open.contains { $0.askedKeys?.contains(h.key) == true }, main: h.key == list.first?.key) {
                model.error = nil; helper = h
                if open.isEmpty { panel = .post } else { choosing = true }
            }
        }
        if let e = model.error { Text(e).font(Typo.strong).foregroundStyle(Palette.danger) }
    }

    @ViewBuilder private func mineList(_ d: MarketResponse) -> some View {
        let past = d.mine.items.filter { !$0.isLive }
        let earned = past.filter { $0.state == "vorbei" && $0.mine?.status == "bestaetigt" }.reduce(0.0) { $0 + $1.total }
        if d.mine.items.isEmpty {
            empty(T("Noch kein Auftrag"), T("Was du annimmst, steht hier mit Adresse und Kontakt."), T("Aufträge finden")) { withAnimation(.schifta) { tab = .find } }
        }
        if earned > 0 {
            VStack(alignment: .leading, spacing: 0) {
                Text(MarketKind.eur(earned.rounded())).font(.pt(64, .heavy)).tracking(-3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                Text(T("im Marktplatz verdient")).font(Typo.section).foregroundStyle(Palette.soft)
            }
        }
        ForEach(d.mine.items.filter(\.isLive).reversed()) { g in GigCard(gig: g, fresh: false) { openId = g.id } }
        if !past.isEmpty { Text(T("Geschafft")).sectionHead().padding(.top, 14) }
        ForEach(past) { g in GigCard(gig: g, fresh: false) { openId = g.id } }
    }

    @ViewBuilder private var postList: some View {
        Button { postNew() } label: {
            MarketTeaser(lead: true, title: T("Auftrag zu vergeben?"), text: T("Sag es Nello. Selbstständige in der Nähe sehen den Auftrag sofort."), key: T("Nello fragen"))
        }
        .buttonStyle(PressStyle())
        ForEach(posted ?? []) { g in GigCard(gig: g, fresh: false) { openId = g.id } }
    }

    /// Aufträge entstehen im Gespräch mit Nello statt in einem langen Formular (Stefan, 26.12.2026, 10:53).
    private func postNew() {
        Haptics.tap(); model.error = nil; helper = nil
        panel = .post
    }

    private func stepLine(_ icon: String, _ title: String, _ sub: String, _ tone: Color, last: Bool = false) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(icon).renderingMode(.template).resizable().scaledToFit().frame(width: 21, height: 21).foregroundStyle(tone)
                .frame(width: 42, height: 42).background(tone.opacity(0.11), in: Circle())
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(sub).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.bottom, last ? 0 : 22)
            Spacer(minLength: 0)
        }
        // Die Verbindung liegt hinter den Kreisen und reicht genau bis zur nächsten Station.
        .background(alignment: .topLeading) {
            if !last { Capsule().fill(LinearGradient(colors: [tone.opacity(0.35), tone.opacity(0.08)], startPoint: .top, endPoint: .bottom)).frame(width: 2).padding(.top, 46).padding(.bottom, 4).padding(.leading, 20) }
        }
        .accessibilityElement(children: .combine)
    }

    private func empty(_ title: String, _ sub: String, _ button: String?, _ go: @escaping () -> Void) -> some View {
        VStack(spacing: 8) {
            Text(title).font(Typo.section).tracking(-0.3).foregroundStyle(Palette.ink)
            Text(sub).font(Typo.body).foregroundStyle(Palette.soft)
            if let button {
                Button(action: go) { Text(button).font(Typo.strong).foregroundStyle(Palette.keyGlyph).padding(.horizontal, 24).frame(minHeight: 48).background(Palette.key, in: Capsule()) }
                    .buttonStyle(PressStyle()).padding(.top, 10)
            }
        }
        .multilineTextAlignment(.center).padding(.horizontal, 22).padding(.vertical, 40).frame(maxWidth: .infinity)
        .cardGround(26).environment(\.onCard, true)
    }
}

/// Eine Person aus Sicht des Betriebs. `go` fehlt: nur ansehen (kleine Zeile beim Ausfall).
struct HelperCard: View {
    let person: MarketHelper
    var asked = false
    var main = true
    var go: (() -> Void)? = nil

    private var sub: String {
        var p: [String] = []
        if let s = person.stars, (person.ratings ?? 0) > 0 { p.append("★ " + String(format: "%.1f", locale: Locale.current, s)) }
        p.append(person.city); p.append("\(person.km) km")
        return p.filter { !$0.isEmpty }.joined(separator: ", ")
    }
    private var tags: [String] {
        (person.rate.map { [T("%@ je Stunde", MarketKind.eur($0))] } ?? []) + (person.years.map { [MarketSkill.years($0)] } ?? []) + (person.kinds ?? []).prefix(3).map { MarketKind.name($0) } + (person.langs ?? []).prefix(3).map { MarketSkill.lang($0) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                MatchRing(score: person.score, size: go == nil ? 52 : 68, name: person.name, url: person.avatarUrl)
                VStack(alignment: .leading, spacing: 2) {
                    Text(person.name).font(go == nil ? Typo.strong : .pt(20, .heavy)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            if let go {
                if let a = person.about, !a.isEmpty { Text(a).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                if !tags.isEmpty {
                    WrapRow { ForEach(tags, id: \.self) { t in Text(t).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(minHeight: 34).background(Palette.fill, in: Capsule()) } }
                }
                Button { Haptics.tap(); go() } label: {
                    Text(asked ? T("Angefragt") : T("Anfragen")).font(.pt(17, .heavy)).foregroundStyle(asked || !main ? Palette.ink : Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(asked || !main ? AnyShapeStyle(Palette.fill) : Palette.key, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(go == nil ? 12 : 18).frame(maxWidth: .infinity, alignment: .leading)
        .background(go == nil ? Palette.lift : Palette.surface, in: RoundedRectangle(cornerRadius: go == nil ? 26 : 34, style: .continuous)).environment(\.onCard, true)
    }
}

/// Niemand im Team frei: wer im Marktplatz könnte (Stefan, 16.12.2026). `auto` sucht von selbst,
/// sonst erst auf Tipp. Gefragt wird nur, wenn die Leitung es will.
struct MarketCoverBox: View {
    @EnvironmentObject private var state: AppState
    let need: CoverNeed
    let auto: Bool
    var main = true
    let onDone: () -> Void
    @StateObject private var model = MarketModel()
    @State private var people: [MarketHelper]?
    @State private var posting = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let people {
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Im Marktplatz")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(people.isEmpty ? T("Auftrag einstellen, wer passt, bekommt Bescheid.") : T("%d Selbstständige in der Nähe", people.count)).font(Typo.small).foregroundStyle(Palette.soft)
                }
                ForEach(people) { HelperCard(person: $0) }
            }
            Button { Haptics.tap(); Task { if people == nil { await find() }; posting = true } } label: {
                Text((people ?? []).isEmpty ? T("Im Marktplatz suchen") : T("Anfragen")).font(Typo.strong).foregroundStyle(auto && main ? Palette.startGlyph : Palette.ink)
                    .frame(maxWidth: .infinity, minHeight: 48).background(auto && main ? Palette.action : Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle())
        }
        .task(id: need.id) { if auto { await find() } }
        .sheet(isPresented: $posting) {
            MarketPostSheet(model: model, ask: people ?? [], cover: need, onDone: onDone).environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private func find() async {
        struct R: Decodable { var people: LossyList<MarketHelper>? }
        let r: R? = try? await state.api.get("api/market", query: ["cover": "1", "site": need.site, "date": need.date, "start": need.start, "end": need.end])
        withAnimation(.schifta) { people = Array((r?.people?.items ?? []).prefix(3)) }
    }
}

struct KindChip: View {
    let title: String
    let color: Color?
    let on: Bool
    let go: () -> Void
    var body: some View {
        Button { Haptics.select(); go() } label: {
            HStack(spacing: 8) {
                if let color { Circle().fill(on ? .white : color).frame(width: 8, height: 8) }
                Text(title).font(.pt(15, .bold)).lineLimit(1)
            }
            .foregroundStyle(on ? Palette.pickedInk : Palette.ink)
            .padding(.horizontal, 14).frame(minHeight: 38)
            .background(on ? Palette.picked : Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Karte

struct GigCard: View {
    let gig: MarketGig
    let fresh: Bool
    let go: () -> Void
    @Environment(\.colorScheme) private var scheme

    private var tag: (String, Color)? {
        if let all = gig.bookings {
            let n = all.filter { $0.status == "angefragt" }.count
            if gig.state == "offen" && n > 0 { return (n == 1 ? T("1 Anfrage") : T("%d Anfragen", n), Palette.live) }
            switch gig.state {
            case "voll": return (T("Besetzt"), Palette.good)
            case "vorbei": return (T("Vorbei"), Palette.soft)
            case "abgesagt": return (T("Abgesagt"), Palette.soft)
            default: return (T("Offen"), gig.color)
            }
        }
        if gig.state == "abgesagt", gig.mine != nil { return (T("Abgesagt"), Palette.soft) }
        if let b = gig.mine, b.isOn {
            if gig.state == "vorbei" { return b.forLead == nil && b.status == "bestaetigt" ? (T("Jetzt bewerten"), Palette.live) : (T("Erledigt"), Palette.soft) }
            return b.status == "bestaetigt" ? (T("Du bist dabei"), Palette.good) : (T("Angefragt"), gig.color)
        }
        if let m = gig.match { return (T("%d %% passt", m.score), MatchRing.tint(m.score)) }
        if gig.asked == true, gig.mine == nil { return (T("Fragt dich an"), Palette.live) }
        return fresh ? (T("Neu"), Palette.live) : nil
    }
    private var place: String {
        var parts = [gig.site ?? gig.city]
        if let km = gig.km, gig.bookings == nil { parts.append("\(km) km") }
        parts.append("\(gig.minutes / 60)\(gig.minutes % 60 == 0 ? "" : ":" + String(format: "%02d", gig.minutes % 60)) h")
        return parts.joined(separator: ", ")
    }

    /// Schrift in der Farbe der Art; im Dunkelmodus aufgehellt, damit sie auf dem getönten Grund gut lesbar bleibt.
    private var tone: Color {
        guard scheme == .dark else { return gig.color }
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        UIColor(gig.color).getRed(&r, green: &g, blue: &b, alpha: &a)
        let t: CGFloat = 0.38
        return Color(red: r + (1 - r) * t, green: g + (1 - g) * t, blue: b + (1 - b) * t)
    }

    /// Weiße Karte wie überall: links was und wann, rechts der Preis, darunter leise wer und wie viele Plätze (Stefan, 26.12.2026, 08:41).
    var body: some View {
        Button { Haptics.tap(); go() } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(gig.name).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1)
                        Text(MarketKind.day(gig.date) + ", " + gig.start + "–" + gig.end).font(.pt(15, .medium)).foregroundStyle(Palette.ink).lineLimit(1)
                        Text(place).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    VStack(alignment: .trailing, spacing: 1) {
                        Text(gig.bookings == nil ? MarketKind.eur(gig.total) : "\(gig.taken)/\(gig.spots)").font(.pt(22, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                        Text(gig.bookings != nil ? T("besetzt") : gig.pay.type == "fest" ? T("Festpreis") : T("%@ je Stunde", MarketKind.eur(gig.pay.amount))).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    .lineLimit(1).fixedSize()
                }
                HStack(spacing: 8) {
                    // Die Art als kleiner Farbpunkt, damit man sie auf der Karte und hier wiederfindet.
                    Circle().fill(tone).frame(width: 8, height: 8).accessibilityHidden(true)
                    if gig.bookings == nil {
                        Text(gig.company.name).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                        if let v = gig.company.stars { StarText(value: v) }
                    }
                    Spacer(minLength: 4)
                    if let tag {
                        Text(tag.0).font(.pt(14, .semibold)).foregroundStyle(tag.1).lineLimit(1).padding(.horizontal, 10).frame(height: 28).background(tag.1.opacity(0.13), in: Capsule()).fixedSize()
                    } else if gig.spots > 1 {
                        Text(T("%d von %d frei", gig.spots - gig.taken, gig.spots)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
                    }
                }
            }
            .multilineTextAlignment(.leading)
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .topLeading)
            .cardGround(22)
            .opacity(gig.isLive ? 1 : 0.72)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .transition(.asymmetric(insertion: .move(edge: .top).combined(with: .opacity), removal: .opacity))
    }
}

struct StarText: View {
    let value: Double
    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "star.fill").font(.mark(13, .bold)).foregroundStyle(Color(hex: 0xE8A31B))
            Text(String(format: value == value.rounded() ? "%.0f" : "%.1f", value).replacingOccurrences(of: ".", with: ",")).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
        }
    }
}
