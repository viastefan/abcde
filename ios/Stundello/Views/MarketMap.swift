import SwiftUI
import WebKit

// MARK: - Google-Karte mit Umkreis (Stefan, 16.12.2026)

/// Dieselbe Karte wie im Web: `/market-map.html` zeichnet Google Maps, Umkreis und Preise.
/// Die App schickt nur die Daten hinein, ein Tipp auf einen Preis kommt als Meldung zurück.
struct MarketMapWeb: UIViewRepresentable {
    /// Fertiges JSON für `show(…)`.
    let payload: String
    let onPick: (String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.add(Bridge(context.coordinator), name: "pick")
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        // Ein Finger scrollt die Seite, die Karte selbst scrollt nie.
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.web = web
        if let url = absoluteURL("/market-map.html") { web.load(URLRequest(url: url)) }
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        context.coordinator.onPick = onPick
        context.coordinator.send(payload)
    }

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        web.configuration.userContentController.removeScriptMessageHandler(forName: "pick")
    }

    final class Coordinator {
        weak var web: WKWebView?
        var onPick: (String) -> Void = { _ in }
        private var ready = false
        private var wanted = ""
        private var shown = ""

        func send(_ json: String) {
            wanted = json
            guard ready, json != shown else { return }
            shown = json
            web?.evaluateJavaScript("show(\(json))")
        }
        func got(_ text: String) {
            if text == "#ready" { ready = true; shown = ""; send(wanted) } else { onPick(text) }
        }
    }
    /// Hält die Seite nicht fest, sonst bliebe die Karte nach dem Schließen im Speicher.
    private final class Bridge: NSObject, WKScriptMessageHandler {
        weak var target: Coordinator?
        init(_ target: Coordinator) { self.target = target }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let text = message.body as? String else { return }
            target?.got(text)
        }
    }
}

struct MarketMapCard: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.colorScheme) private var scheme
    let data: MarketResponse
    let gigs: [MarketGig]
    let fresh: Set<String>
    let onPick: (String) -> Void
    let onRadius: (Int) -> Void
    /// Schlüssel für die volle Karte, falls im Server hinterlegt. Ohne ihn zeigt die Seite die freie Einbettung.
    @State private var key: String?


    private struct Config: Decodable { var available: Bool?; var key: String? }
    private struct Pin: Encodable { var id: String; var lat: Double; var lng: Double; var label: String; var title: String; var color: String; var top: Bool; var fresh: Bool }
    private struct Payload: Encodable { var lat: Double; var lng: Double; var km: Int; var dark: Bool; var key: String; var avatar: String; var initials: String; var pins: [Pin] }

    private static let tints: [String: String] = ["grund": "#c93a5e", "glas": "#0e7f90", "treppenhaus": "#8459d8", "bau": "#986905", "sonder": "#e0703a"]
    private var payload: String {
        let pins: [Pin] = gigs.prefix(40).map { g in
            Pin(id: g.id, lat: g.lat, lng: g.lng, label: MarketKind.eur(g.total.rounded()), title: "\(g.name), \(g.city), \(MarketKind.day(g.date))",
                color: Self.tints[g.kind] ?? "#1f7af0", top: (g.match?.score ?? 0) >= 75, fresh: fresh.contains(g.id))
        }
        let name = data.myName ?? data.me?.name ?? ""
        let initials = name.split(separator: " ").prefix(2).compactMap(\.first).map(String.init).joined().uppercased()
        let face = absoluteURL(data.me?.avatarUrl ?? state.me?.avatarUrl)?.absoluteString ?? ""
        let p = Payload(lat: data.here.lat, lng: data.here.lng, km: data.here.radiusKm, dark: scheme == .dark, key: key ?? "", avatar: face, initials: initials, pins: pins)
        guard let d = try? JSONEncoder().encode(p) else { return "{}" }
        return String(decoding: d, as: UTF8.self)
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                Palette.fill
                if key != nil { MarketMapWeb(payload: payload) { id in Haptics.tap(); onPick(id) } }
            }
            .frame(height: 300)
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .padding(8)
            HStack(spacing: 10) {
                Text("\(gigs.count)").font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).contentTransition(.numericText())
                VStack(alignment: .leading, spacing: 0) {
                    Text(gigs.count == 1 ? T("Auftrag frei") : T("Aufträge frei")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                    Text(T("%d km um %@", data.here.radiusKm, data.here.city)).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 18).padding(.top, 6).padding(.bottom, 12)
            HStack(spacing: 2) { ForEach([10, 25, 50, 100], id: \.self) { r in radius(r) } }
                .padding(3).background(Palette.fill, in: Capsule())
                .padding(.horizontal, 12).padding(.bottom, 12)
        }
        .cardGround(30)
        .task {
            guard key == nil else { return }
            let c: Config? = try? await state.api.get("api/maps/config")
            key = c?.key ?? ""
        }
    }

    private func radius(_ r: Int) -> some View {
        let on = data.here.radiusKm == r
        return Button { Haptics.select(); onRadius(r) } label: {
            Text("\(r) km").font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.92)
                .foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 36)
                .background(on ? Palette.picked : Color.clear, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Match-Score

struct MatchRing: View {
    let score: Int
    var size: CGFloat = 76
    /// Mit Namen steht das Gesicht der Person im Ring, die Zahl als kleine Marke daran (Stefan, 30.12.2026, 14:13).
    var name: String? = nil
    var email: String? = nil
    var url: String? = nil
    @State private var shown: CGFloat = 0

    static func tint(_ s: Int) -> Color { s >= 75 ? Palette.good : s >= 50 ? Palette.link : Palette.faint }

    var body: some View {
        let c = Self.tint(score)
        ZStack {
            Circle().stroke(c.opacity(0.18), lineWidth: size * 0.08)
            Circle().trim(from: 0, to: shown).stroke(c, style: StrokeStyle(lineWidth: size * 0.08, lineCap: .round)).rotationEffect(.degrees(-90))
            if let name {
                Avatar(name: name, size: size * 0.78, email: email, url: url, opens: false, live: false)
            } else {
                Text("\(score)").font(.fixed(size * 0.32, .heavy)).foregroundStyle(Palette.ink)
            }
        }
        .overlay(alignment: .bottomTrailing) {
            if name != nil {
                Text("\(score)").font(.fixed(max(14, size * 0.2), .heavy)).foregroundStyle(.white)
                    .padding(.horizontal, 6).padding(.vertical, 2).background(c, in: Capsule()).offset(x: size * 0.1, y: size * 0.06)
            }
        }
        .padding(size * 0.04).frame(width: size, height: size)
        .onAppear { withAnimation(.easeOut(duration: 0.7)) { shown = CGFloat(score) / 100 } }
        .accessibilityElement(children: .ignore).accessibilityLabel(T("%d %% passt", score))
    }
}

/// Der Score mit seinen Gründen, jeder in einer kurzen Zeile.
struct MatchWhy: View {
    let match: MarketMatch
    var plain = false

    private func text(_ p: MarketMatch.Part) -> String {
        let v = p.n ?? 0
        let n: String = v == v.rounded() ? "\(Int(v))" : String(format: "%.1f", v).replacingOccurrences(of: ".", with: ",")
        switch p.note {
        case "done": return T("%@× genau das gemacht", n)
        case "work": return T("Genau diese Arbeit")
        case "workNo": return T("Andere Arbeit als im Profil")
        case "workOpen": return T("Arbeit im Profil noch offen")
        case "near": return T("%@ km entfernt", n)
        case "free": return T("Kein Termin im Weg")
        case "timeFits": return T("Passt zu deinen Zeiten")
        case "timeOff": return T("Außerhalb deiner Zeiten")
        case "busy": return T("Da hast du schon etwas")
        case "pay": return T("%@ € je Stunde", n)
        case "payOver": return T("%@ € je Stunde, wie gewünscht", n)
        case "payUnder": return T("%@ € je Stunde, unter deinem Wunsch", n)
        case "gearThere": return T("Material ist vor Ort")
        case "gearOwn": return T("Eigene Ausrüstung")
        case "gearBring": return T("Ausrüstung fehlt im Profil")
        case "stars": return T("%@ Sterne", n)
        case "starsNew": return T("Noch keine Bewertung")
        case "kept": return T("%@ %% eingehalten", n)
        case "keptNew": return T("Erster Auftrag hier")
        default: return ""
        }
    }
    private func tint(_ p: MarketMatch.Part) -> Color {
        let q = p.got / max(1, p.max)
        return q >= 0.75 ? Palette.good : q >= 0.4 ? Palette.link : Palette.danger
    }

    var body: some View {
        HStack(spacing: 18) {
            MatchRing(score: match.score)
            VStack(alignment: .leading, spacing: 5) {
                ForEach(match.parts, id: \.key) { p in
                    HStack(alignment: .firstTextBaseline, spacing: 9) {
                        Circle().fill(tint(p)).frame(width: 8, height: 8)
                        Text(text(p)).font(Typo.small).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .padding(plain ? 4 : 20)
        .background(plain ? Color.clear : Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}

// MARK: - Profil-Angaben

enum MarketSkill {
    static let gear = ["auto", "sauger", "einscheibe", "leiter", "mittel"]
    static let slots = ["frueh", "tag", "abend", "nacht"]
    static let langs = ["de", "en", "pl", "ru", "uk", "tr", "ro", "hr", "ar"]
    static func name(_ g: String) -> String {
        switch g {
        case "auto": return T("Eigenes Auto")
        case "sauger": return T("Staubsauger")
        case "einscheibe": return T("Einscheibenmaschine")
        case "leiter": return T("Leiter")
        default: return T("Reinigungsmittel")
        }
    }
    static func slot(_ s: String) -> String {
        switch s {
        case "frueh": return T("Früh")
        case "tag": return T("Tagsüber")
        case "abend": return T("Abends")
        default: return T("Nachts")
        }
    }
    static func lang(_ l: String) -> String {
        let loc = Locale(identifier: L10n.shared.localeIdentifier)
        return loc.localizedString(forLanguageCode: l)?.capitalized(with: loc) ?? l
    }
    static func years(_ n: Int) -> String { n == 1 ? T("1 Jahr") : T("%d Jahre", n) }
    /// 0 = Montag.
    static func day(_ d: Int) -> String {
        var c = Calendar(identifier: .gregorian)
        c.locale = Locale(identifier: L10n.shared.localeIdentifier)
        return c.shortStandaloneWeekdaySymbols[(d + 1) % 7].replacingOccurrences(of: ".", with: "")
    }
}

/// So sieht der Betrieb die Angaben: kurze Kapseln.
struct SkillTags: View {
    let person: MarketPerson
    private var list: [String] {
        var out: [String] = []
        if let r = person.rate { out.append(T("%@ je Stunde", MarketKind.eur(r))) }
        if let y = person.years { out.append(MarketSkill.years(y)) }
        out += (person.gear ?? []).map { MarketSkill.name($0) }
        out += (person.langs ?? []).map { MarketSkill.lang($0) }
        if person.insured == true { out.append(T("Versichert, eigene Angabe")) }
        return out
    }
    var body: some View {
        if !list.isEmpty {
            WrapRow(spacing: 6) {
                ForEach(list, id: \.self) { t in
                    Text(t).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 12).padding(.vertical, 7).background(Palette.fill, in: Capsule())
                }
            }
        }
    }
}
