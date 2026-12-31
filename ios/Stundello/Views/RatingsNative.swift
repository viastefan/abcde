import SwiftUI

// MARK: - Bewertungen (`GET/POST /api/ratings`, Web: RatingsView.tsx, Regeln: src/lib/ratings.ts)
// Stefan, 28.12.2026, 14:26. Die Leitung sieht, wie zufrieden die Leute an jedem Objekt sind, gibt Lob weiter oder lässt nachbessern.
// Bewertet wird ein Raum, nie eine Person. Gerechnet wird am Server, damit Web, iPhone und Android dasselbe zeigen.

struct RatingItem: Decodable, Identifiable {
    var id: String
    var site: String
    var room: String?
    var stars: Int
    var tags: [String]?
    var text: String?
    var at: String
    var from: String?
    var praised: Int?
    var followed: Bool?
}

struct RatingsResponse: Decodable {
    struct Row: Decodable, Identifiable { var name: String; var avg: Double; var count: Int; var id: String { name } }
    struct Site: Decodable, Identifiable { var name: String; var avg: Double; var count: Int; var rooms: [Row]?; var id: String { name } }
    var avg: Double?
    var count: Int?
    var before: Double?
    var dist: [Int]?
    var weeks: [Double?]?
    var sites: [Site]?
    var items: LossyList<RatingItem>?
}

enum RatingText {
    static func tag(_ t: String) -> String {
        switch t {
        case "frisch": return T("Riecht frisch")
        case "glanz": return T("Alles glänzt")
        case "ordentlich": return T("Schön ordentlich")
        case "voll": return T("Alles aufgefüllt")
        case "geruch": return T("Riecht nicht gut")
        case "staub": return T("Staub oder Flecken")
        case "muell": return T("Müll ist voll")
        case "vergessen": return T("Etwas vergessen")
        default: return ""
        }
    }
    static func number(_ n: Double) -> String { n.formatted(.number.precision(.fractionLength(1))) }
}

/// Fünf Sterne, auch halb gefüllt.
struct StarRow: View {
    let value: Double
    var size: CGFloat = 16
    private var row: some View { HStack(spacing: size * 0.12) { ForEach(0..<5, id: \.self) { _ in Image(systemName: "star.fill").font(.mark(size, .bold)) } } }
    var body: some View {
        row.foregroundStyle(Palette.fill)
            .overlay { row.foregroundStyle(Palette.calm).mask(alignment: .leading) { GeometryReader { g in Rectangle().frame(width: g.size.width * min(1, max(0, value / 5))) } } }
            .fixedSize()
            .accessibilityElement(children: .ignore).accessibilityLabel(T("%@ von 5 Sternen", RatingText.number(value)))
    }
}

struct RatingsNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: RatingsResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var site = ""
    @State private var busy = ""
    @State private var problem: (id: String, text: String)?
    @State private var more = 12
    private struct Ok: Decodable {}

    private var items: [RatingItem] { (res?.items?.items ?? []).filter { site.isEmpty || $0.site == site } }

    var body: some View {
        AreaShell(title: T("Bewertungen"), loaded: loaded, isEmpty: (res?.items?.items ?? []).isEmpty, failed: failed, icon: "i3d-bewertung",
                  emptyTitle: T("Noch keine Bewertungen"),
                  emptyText: T("Häng ein Raum-Schild auf. Wer es scannt, gibt mit einem Tipp Sterne, ganz ohne Konto."), onRefresh: load) {
            if let res {
                head(res)
                if let w = res.weeks, w.compactMap({ $0 }).count > 2 { weeks(w) }
                SectionTitle(text: T("Objekte")).padding(.top, 10)
                ForEach(res.sites ?? []) { s in siteCard(s) }
                SectionTitle(text: T("Das sagen die Leute")).padding(.top, 10)
                ForEach(items.prefix(more)) { i in card(i) }
                if items.count > more { QuietButton(title: T("Mehr zeigen")) { more += 24 } }
            }
        }
        .task { await load() }
    }

    private func head(_ r: RatingsResponse) -> some View {
        Card(padding: 22) {
            HStack(alignment: .center, spacing: 26) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(r.avg.map(RatingText.number) ?? "–").font(.pt(56, .semibold)).tracking(-3).foregroundStyle(Palette.ink)
                    StarRow(value: r.avg ?? 0, size: 15)
                }
                VStack(spacing: 7) {
                    ForEach(Array((r.dist ?? []).enumerated()), id: \.offset) { i, n in
                        HStack(spacing: 10) {
                            Text("\(5 - i)").font(Typo.small).foregroundStyle(Palette.soft).frame(width: 11)
                            GeometryReader { g in
                                ZStack(alignment: .leading) { Capsule().fill(Palette.fill); Capsule().fill(Palette.calm).frame(width: g.size.width * CGFloat(n) / CGFloat(max(1, r.dist?.max() ?? 1))) }
                            }.frame(height: 8)
                        }
                    }
                }.accessibilityHidden(true)
            }
            Text(sentence(r)).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).padding(.top, 14)
        }
    }

    private func sentence(_ r: RatingsResponse) -> String {
        let n = r.count ?? 0, base = n == 1 ? T("1 Bewertung in 90 Tagen") : T("%d Bewertungen in 90 Tagen", n)
        guard let a = r.avg, let b = r.before else { return base }
        let d = ((a - b) * 10).rounded() / 10
        return base + ", " + (d == 0 ? T("so gut wie davor") : d > 0 ? T("%@ besser als davor", RatingText.number(d)) : T("%@ schwächer als davor", RatingText.number(-d)))
    }

    private func weeks(_ w: [Double?]) -> some View {
        Card(padding: 20) {
            Text(T("Die letzten zwölf Wochen")).font(Typo.small).foregroundStyle(Palette.soft)
            HStack(alignment: .bottom, spacing: 5) {
                ForEach(Array(w.enumerated()), id: \.offset) { _, v in
                    RoundedRectangle(cornerRadius: 6, style: .continuous).fill(v == nil ? Palette.fill : Palette.calm).frame(height: v.map { 8 + CGFloat(($0 - 1) / 4) * 62 } ?? 5)
                }
            }.frame(height: 70, alignment: .bottom).padding(.top, 12).accessibilityHidden(true)
        }
    }

    private func siteCard(_ s: RatingsResponse.Site) -> some View {
        let on = site == s.name
        return Button { Haptics.select(); withAnimation(.schifta) { site = on ? "" : s.name; more = 12 } } label: {
            Card(padding: 18) {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        Text(s.count == 1 ? T("1 Bewertung") : T("%d Bewertungen", s.count)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 8)
                    Image(systemName: "star.fill").font(.mark(15, .bold)).foregroundStyle(Palette.calm).accessibilityHidden(true)
                    Text(RatingText.number(s.avg)).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                }
                if on, let rooms = s.rooms, !rooms.isEmpty {
                    VStack(spacing: 11) {
                        ForEach(rooms) { r in
                            HStack(spacing: 10) {
                                Text(r.name).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1)
                                Spacer(minLength: 8)
                                StarRow(value: r.avg, size: 12)
                                Text(RatingText.number(r.avg)).font(Typo.body).monospacedDigit().foregroundStyle(Palette.ink)
                            }
                        }
                    }.padding(.top, 14)
                }
            }
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func card(_ i: RatingItem) -> some View {
        Card(padding: 18) {
            HStack { StarRow(value: Double(i.stars)); Spacer(minLength: 8); Text(Fmt.stamp(iso: i.at)).font(Typo.small).foregroundStyle(Palette.soft) }
            if let t = i.text, !t.isEmpty { Text(t).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).padding(.top, 10) }
            let words = (i.tags ?? []).map(RatingText.tag).filter { !$0.isEmpty }
            if !words.isEmpty { Text(words.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.ink).padding(.top, 8) }
            Text([site.isEmpty ? i.site : "", i.room ?? "", i.from ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading).padding(.top, 8)
            foot(i).padding(.top, 12)
            if let problem, problem.id == i.id {
                Text(problem.text).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).padding(14)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous)).padding(.top, 10)
            }
        }
    }

    @ViewBuilder private func foot(_ i: RatingItem) -> some View {
        if let n = i.praised { done(n == 1 ? T("An 1 Person weitergegeben") : T("An %d weitergegeben", n)) }
        else if i.followed == true { done(T("Steht bei Beanstandungen")) }
        else {
            Button { act(i) } label: {
                Group { if busy == i.id { ProgressView() } else { Text(i.stars >= 4 ? T("Lob weitergeben") : T("Nachbessern lassen")) } }
                    .font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 18).frame(minHeight: 42).background(Palette.fill, in: Capsule())
            }.buttonStyle(PressStyle()).disabled(!busy.isEmpty)
        }
    }
    private func done(_ t: String) -> some View { Text(t).font(Typo.small).foregroundStyle(Palette.soft) }

    private func act(_ i: RatingItem) {
        guard busy.isEmpty else { return }
        busy = i.id; problem = nil
        Task {
            do { let _: Ok = try await state.api.request("POST", "api/ratings", body: [i.stars >= 4 ? "praise" : "follow": i.id]); Haptics.notify(.success); await load() }
            catch { problem = (i.id, state.handle(error)) }
            busy = ""
        }
    }

    private func load() async {
        do { let r: RatingsResponse = try await state.api.get("api/ratings", cacheKey: "ratings"); withAnimation(.schifta) { res = r }; failed = false }
        catch {
            if res == nil { res = state.api.cached(RatingsResponse.self, key: "ratings") }
            failed = res == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}
