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
}
struct MarketFace: Decodable, Equatable { var email: String; var name: String; var avatarUrl: String? }
struct MarketMessage: Decodable, Equatable { var by: String; var name: String?; var text: String; var at: String }
struct MarketRating: Decodable, Equatable { var stars: Int; var text: String? }
struct MarketBooking: Decodable, Equatable, Identifiable {
    struct Team: Decodable, Equatable { var name: String; var people: [MarketFace] }
    var person: MarketPerson
    var size: Int?
    var team: Team?
    var status: String
    var at: String
    var messages: [MarketMessage]?
    var forWorker: MarketRating?
    var forLead: MarketRating?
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
    var company: Firm
    var state: String
    var address: String?
    var site: String?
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
struct MarketResponse: Decodable {
    struct Here: Decodable { var city: String; var lat: Double; var lng: Double; var radiusKm: Int }
    var me: MarketPerson?
    var here: Here
    var gigs: LossyList<MarketGig>
    var mine: LossyList<MarketGig>
    var posted: LossyList<MarketGig>?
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
        case "grund": return Color(hex: 0xD9622B)
        case "glas": return Color(hex: 0x1197AB)
        case "treppenhaus": return Color(hex: 0x8459D8)
        case "bau": return Color(hex: 0xB9810F)
        case "sonder": return Color(hex: 0xD4548F)
        default: return Color(hex: 0x2F7DE1)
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
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 320
        let rows = arrange(width, subviews)
        return CGSize(width: width, height: rows.last.map { $0.y + $0.h } ?? 0)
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
            if x > 0 && x + s.width > width { x = 0; y += line + spacing; line = 0 }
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
    private var seen: Set<String>?

    func load(_ state: AppState) async {
        do {
            let r: MarketResponse = try await state.api.get("api/market", cacheKey: "market")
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

/// Marktplatz (Stefan, 15.12.2026): Radar mit Aufträgen in der Region, mit einem
/// Tipp annehmen, allein oder als Team. Betriebe stellen hier ein. Wie MarketView.tsx.
struct MarketView: View {
    @EnvironmentObject private var state: AppState
    @StateObject private var model = MarketModel()
    private enum Tab: String, CaseIterable { case post, find, mine }
    private enum Panel: String, Identifiable { case profile, post; var id: String { rawValue } }
    @State private var tab: Tab?
    @State private var kind = ""
    @State private var openId: String?
    @State private var panel: Panel?

    private var gigs: [MarketGig] { (model.data?.gigs.items ?? []).filter { kind.isEmpty || $0.kind == kind } }
    private var posted: [MarketGig]? { model.data?.posted?.items }
    private var current: Tab { tab ?? (posted != nil && model.data?.me == nil ? .post : .find) }
    private var asks: Int { (posted ?? []).filter { $0.state == "offen" }.reduce(0) { $0 + ($1.bookings ?? []).filter { $0.status == "angefragt" }.count } }
    private func gig(_ id: String) -> MarketGig? {
        guard let d = model.data else { return nil }
        return (d.gigs.items + d.mine.items + (d.posted?.items ?? [])).first { $0.id == id }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let d = model.data {
                    top(d)
                    switch current {
                    case .find: find(d)
                    case .mine: mineList(d)
                    case .post: postList
                    }
                } else if let e = model.error {
                    Text(e).font(Typo.body).foregroundStyle(Palette.soft)
                } else { SkeletonCards(count: 3, height: 150) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .pageBackground()
        .pageTitle(T("Marktplatz"))
        .refreshable { await model.load(state) }
        .task {
            // Solange die Seite offen ist, kommt Neues von selbst.
            while !Task.isCancelled {
                await model.load(state)
                try? await Task.sleep(for: .seconds(12))
            }
        }
        .sheet(item: Binding(get: { openId.map { SheetId(id: $0) } }, set: { openId = $0?.id; if $0 == nil { model.error = nil; model.won = nil } })) { s in
            if let g = gig(s.id) {
                GigSheet(gig: g, model: model, onProfile: { openId = nil; DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { panel = .profile } })
                    .presentationDetents(Metrics.tall).presentationDragIndicator(.visible).presentationCornerRadius(40)
            } else { Color.clear.onAppear { openId = nil } }
        }
        .sheet(item: $panel) { p in
            Group {
                switch p {
                case .profile: MarketProfileSheet(model: model)
                case .post: MarketPostSheet(model: model) { tab = .post }
                }
            }
            .presentationDetents(Metrics.tall).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
    }
    private struct SheetId: Identifiable { var id: String }

    private func top(_ d: MarketResponse) -> some View {
        HStack(spacing: 8) {
            HStack(spacing: 2) {
                if posted != nil { seg(.post, T("Vergeben"), asks) }
                seg(.find, T("Finden"), 0)
                seg(.mine, T("Meine"), d.mine.items.filter(\.isLive).count)
            }
            .padding(4).background(Palette.fill, in: Capsule())
            Spacer(minLength: 0)
            Button { model.error = nil; panel = .profile } label: {
                Avatar(name: d.myName ?? d.me?.name ?? "", size: 46, email: d.myEmail)
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Dein Profil"))
        }
    }
    private func seg(_ t: Tab, _ title: String, _ n: Int) -> some View {
        let on = current == t
        return Button { Haptics.select(); withAnimation(.schifta) { tab = t } } label: {
            HStack(spacing: 6) {
                Text(title).font(.pt(16, .bold)).lineLimit(1)
                if n > 0 { Text("\(n)").font(.pt(14, .heavy)).foregroundStyle(.white).padding(.horizontal, 7).padding(.vertical, 2).background(Palette.live, in: Capsule()) }
            }
            .foregroundStyle(on ? Palette.ink : Palette.soft)
            .padding(.horizontal, 13).frame(minHeight: 40)
            .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.08), radius: 8, y: 3) } }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder private func find(_ d: MarketResponse) -> some View {
        MarketRadar(data: d, gigs: gigs, fresh: model.fresh) { openId = $0 } onRadius: { r in
            if d.me == nil { panel = .profile } else { Task { await model.call(state, ["action": "profile", "radiusKm": r]) } }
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
        if gigs.isEmpty {
            empty(T("Gerade ist nichts frei"), d.me == nil ? T("Leg dein Profil an, dann sagen wir dir bei neuen Aufträgen sofort Bescheid.") : T("Sobald ein Betrieb in deiner Nähe etwas einstellt, bekommst du Bescheid."), d.me == nil ? T("Profil anlegen") : nil) { panel = .profile }
        }
        ForEach(gigs) { g in GigCard(gig: g, fresh: model.fresh.contains(g.id)) { openId = g.id } }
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
        if !past.isEmpty { Text(T("Geschafft")).font(Typo.title).foregroundStyle(Palette.ink).padding(.top, 14) }
        ForEach(past) { g in GigCard(gig: g, fresh: false) { openId = g.id } }
    }

    @ViewBuilder private var postList: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(T("Heute fehlt jemand?")).font(.pt(32, .heavy)).tracking(-1.2).foregroundStyle(.white)
            Text(T("Stell den Auftrag ein. Selbstständige in der Nähe sehen ihn sofort.")).font(Typo.body).foregroundStyle(.white.opacity(0.74))
            Button { model.error = nil; panel = .post } label: {
                Text(T("Auftrag einstellen")).font(.pt(18, .heavy)).foregroundStyle(Color(hex: 0x1D1D1F)).frame(maxWidth: .infinity, minHeight: 56).background(.white, in: Capsule())
            }
            .buttonStyle(PressStyle()).padding(.top, 10)
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading)
        .background(MarketRadar.sky, in: RoundedRectangle(cornerRadius: 38, style: .continuous))
        ForEach(posted ?? []) { g in GigCard(gig: g, fresh: false) { openId = g.id } }
    }

    private func empty(_ title: String, _ sub: String, _ button: String?, _ go: @escaping () -> Void) -> some View {
        VStack(spacing: 8) {
            Text(title).font(.pt(26, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
            Text(sub).font(Typo.body).foregroundStyle(Palette.soft)
            if let button {
                Button(action: go) { Text(button).font(Typo.strong).foregroundStyle(Palette.startGlyph).padding(.horizontal, 24).frame(minHeight: 50).background(Palette.ink, in: Capsule()) }
                    .buttonStyle(PressStyle()).padding(.top, 10)
            }
        }
        .multilineTextAlignment(.center).padding(.horizontal, 22).padding(.vertical, 40).frame(maxWidth: .infinity)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 34, style: .continuous))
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
                if let color { Circle().fill(color).frame(width: 11, height: 11) }
                Text(title).font(.pt(15, .bold)).lineLimit(1)
            }
            .foregroundStyle(on ? Palette.startGlyph : Palette.ink)
            .padding(.horizontal, 15).frame(minHeight: 44)
            .background(on ? Palette.ink : Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Radar

/// Ich in der Mitte, Aufträge nach Himmelsrichtung und Entfernung. Dunkel auch im Hellen.
struct MarketRadar: View {
    let data: MarketResponse
    let gigs: [MarketGig]
    let fresh: Set<String>
    let onPick: (String) -> Void
    let onRadius: (Int) -> Void
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var ping = false

    static let sky = RadialGradient(colors: [Color(hex: 0x3F2315), Color(hex: 0x1B1411), Color(hex: 0x100D0C)], center: UnitPoint(x: 0.5, y: 0.34), startRadius: 0, endRadius: 380)

    private struct Dot: Identifiable { var gig: MarketGig; var x: Double; var y: Double; var id: String { gig.id } }

    /// Gleiche Rechnung wie im Web; wer zu dicht liegt, rückt ab.
    private var dots: [Dot] {
        let h = data.here
        var out: [Dot] = gigs.prefix(20).map { g in
            let dx: Double = (g.lng - h.lng) * cos(h.lat * .pi / 180)
            let dy: Double = g.lat - h.lat
            let a: Double = atan2(dy, dx)
            let share: Double = min(1, Double(g.km ?? 1) / Double(max(1, h.radiusKm)))
            let r: Double = 19 + 27 * share.squareRoot()
            return Dot(gig: g, x: 50 + cos(a) * r, y: 50 - sin(a) * r)
        }
        for _ in 0..<40 {
            for i in out.indices {
                let cx: Double = out[i].x - 50, cy: Double = out[i].y - 50
                let c: Double = max(0.01, (cx * cx + cy * cy).squareRoot())
                if c < 19 { out[i].x = 50 + cx / c * 19; out[i].y = 50 + cy / c * 19 }
                for j in out.indices where j != i {
                    var dx: Double = out[i].x - out[j].x
                    if dx == 0 { dx = 0.1 }
                    let dy: Double = (out[i].y - out[j].y) * 1.8
                    let d: Double = (dx * dx + dy * dy).squareRoot()
                    if d < 19 { out[i].x += dx / d * 0.7; out[i].y += dy / d * 0.45 }
                }
                out[i].x = min(89, max(11, out[i].x))
                out[i].y = min(94, max(6, out[i].y))
            }
        }
        return out
    }

    var body: some View {
        VStack(spacing: 0) {
            GeometryReader { geo in field(geo.size) }
                .aspectRatio(1 / 0.94, contentMode: .fit)
            HStack(alignment: .bottom, spacing: 13) {
                Text("\(gigs.count)").font(.pt(72, .heavy)).tracking(-4).foregroundStyle(.white).contentTransition(.numericText())
                VStack(alignment: .leading, spacing: 1) {
                    Text(gigs.count == 1 ? T("Auftrag frei") : T("Aufträge frei")).font(.pt(21, .heavy)).tracking(-0.5).foregroundStyle(.white)
                    Text(T("%d km um %@", data.here.radiusKm, data.here.city)).font(Typo.small).foregroundStyle(.white.opacity(0.68))
                }
                .padding(.bottom, 13)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 22)
            HStack(spacing: 6) { ForEach([10, 25, 50, 100], id: \.self) { r in radius(r) } }
                .padding(.horizontal, 13).padding(.bottom, 13)
        }
        .background(Self.sky, in: RoundedRectangle(cornerRadius: 40, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: 40, style: .continuous))
        .onAppear { if !still { withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { ping = true } } }
    }

    private func radius(_ r: Int) -> some View {
        let on = data.here.radiusKm == r
        return Button { Haptics.select(); onRadius(r) } label: {
            Text("\(r) km").font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.8)
                .foregroundStyle(on ? Color(hex: 0x1D1D1F) : .white)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(on ? Color.white : Color.white.opacity(0.11), in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func field(_ size: CGSize) -> some View {
        let side: CGFloat = min(size.width, size.height)
        return ZStack {
            ForEach([0.95, 0.64, 0.34], id: \.self) { s in
                Circle().strokeBorder(.white.opacity(0.11), lineWidth: 1.5).frame(width: side * s, height: side * s)
            }
            TimelineView(.animation(minimumInterval: 1 / 60, paused: still)) { ctx in
                let turn: Double = still ? 40 : ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 5.5) / 5.5 * 360
                Circle()
                    .fill(AngularGradient(stops: [.init(color: .clear, location: 0), .init(color: .clear, location: 0.78), .init(color: Color(hex: 0xF08A4B).opacity(0.36), location: 1)], center: .center))
                    .frame(width: side * 0.95, height: side * 0.95)
                    .rotationEffect(.degrees(turn))
            }
            Avatar(name: data.myName ?? "", size: 56, email: data.myEmail)
                .overlay(Circle().stroke(.white.opacity(0.16), lineWidth: 4).padding(-4))
                .shadow(color: Color(hex: 0xF08A4B).opacity(0.5), radius: 26)
            ForEach(dots) { d in pin(d, size) }
        }
        .frame(width: size.width, height: size.height)
    }

    private func pin(_ d: Dot, _ size: CGSize) -> some View {
        let g = d.gig
        return Button { Haptics.tap(); onPick(g.id) } label: {
            Text(MarketKind.eur(g.total.rounded())).font(.system(size: 16, weight: .heavy)).monospacedDigit().foregroundStyle(.white)
                .padding(.horizontal, 12).frame(height: 40)
                .background(g.color, in: Capsule())
                .background { if fresh.contains(g.id) { Capsule().stroke(g.color, lineWidth: 3).scaleEffect(ping ? 1.7 : 1).opacity(ping ? 0 : 1) } }
                .shadow(color: g.color.opacity(0.6), radius: 10, y: 5)
        }
        .buttonStyle(PressStyle())
        .position(x: size.width * d.x / 100, y: size.height * d.y / 100)
        .transition(.scale.combined(with: .opacity))
        .accessibilityLabel("\(g.name), \(g.city), \(MarketKind.day(g.date)), \(MarketKind.eur(g.total))")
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
            case "voll": return (T("Besetzt"), Color(hex: 0x2F9A5C))
            case "vorbei": return (T("Vorbei"), Palette.soft)
            case "abgesagt": return (T("Abgesagt"), Palette.soft)
            default: return (T("Offen"), gig.color)
            }
        }
        if gig.state == "abgesagt", gig.mine != nil { return (T("Abgesagt"), Palette.soft) }
        if let b = gig.mine, b.isOn {
            if gig.state == "vorbei" { return b.forLead == nil && b.status == "bestaetigt" ? (T("Jetzt bewerten"), Palette.live) : (T("Erledigt"), Palette.soft) }
            return b.status == "bestaetigt" ? (T("Du bist dabei"), Color(hex: 0x2F9A5C)) : (T("Angefragt"), gig.color)
        }
        return fresh ? (T("Neu"), Palette.live) : nil
    }
    private var place: String {
        var parts = [gig.site ?? gig.city]
        if let km = gig.km, gig.bookings == nil { parts.append("\(km) km") }
        parts.append("\(gig.minutes / 60)\(gig.minutes % 60 == 0 ? "" : ":" + String(format: "%02d", gig.minutes % 60)) h")
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Button { Haptics.tap(); go() } label: {
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(gig.name).font(.pt(16, .heavy)).foregroundStyle(gig.color)
                        if let tag {
                            Text(tag.0).font(.pt(14, .bold)).foregroundStyle(tag.1).padding(.horizontal, 10).padding(.vertical, 4).background(tag.1.opacity(0.15), in: Capsule())
                        }
                    }
                    Spacer(minLength: 0)
                    VStack(alignment: .trailing, spacing: 0) {
                        Text(gig.bookings == nil ? MarketKind.eur(gig.total) : "\(gig.taken)/\(gig.spots)").font(.pt(31, .heavy)).tracking(-1.4).monospacedDigit().foregroundStyle(Palette.ink)
                        Text(gig.bookings != nil ? T("besetzt") : gig.pay.type == "fest" ? T("Festpreis") : T("%@ je Stunde", MarketKind.eur(gig.pay.amount))).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                }
                Text("\(MarketKind.day(gig.date)), \(gig.start) \(T("bis")) \(gig.end)").font(.pt(19, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                Text(place).font(Typo.small).foregroundStyle(Palette.soft)
                HStack(spacing: 5) {
                    if gig.bookings == nil {
                        Text(gig.company.name).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.ink)
                        if let s = gig.company.stars { StarText(value: s) }
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 4) {
                        ForEach(0..<min(8, gig.spots), id: \.self) { i in
                            Circle().fill(i < gig.taken ? gig.color : .clear).overlay(Circle().strokeBorder(gig.color, lineWidth: 2)).frame(width: 11, height: 11)
                        }
                    }
                    .accessibilityLabel(T("%d von %d frei", gig.spots - gig.taken, gig.spots))
                }
                .padding(.top, 7)
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 19).padding(.vertical, 17)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(gig.isLive ? gig.color.opacity(scheme == .dark ? 0.2 : 0.1) : Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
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
            Text(String(format: value == value.rounded() ? "%.0f" : "%.1f", value).replacingOccurrences(of: ".", with: ",")).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink)
        }
    }
}
