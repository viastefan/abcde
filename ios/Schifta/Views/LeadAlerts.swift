import SwiftUI

// Was die Leitung wissen muss: Ausfälle mit Umplanung (`GET /api/autopilot`) und
// wiederkehrende Reinigungen (`GET/POST /api/services`). Wie im Web.

struct DueService: Decodable, Identifiable, Equatable {
    var service: String
    var name: String
    var rhythm: String?
    var last: String?
    var next: String?
    var days: Int?
    /// "ueberfaellig" | "bald" | "ok" | "unbekannt"
    var state: String
    var snoozed: Bool?
    var siteId: String
    var siteName: String
    var id: String { siteId + service }
    var isDue: Bool { snoozed != true && (state == "bald" || state == "ueberfaellig") }
}

@MainActor
final class DueModel: ObservableObject {
    @Published var list: [DueService] = []
    private let api = APIClient.shared
    private struct R: Decodable { var due: LossyList<DueService>? }
    func load() async { if let r: R = try? await api.get("api/services") { withAnimation(.schifta) { list = r.due?.items ?? [] } } }
    func send(_ d: DueService, _ body: [String: Any]) async {
        do {
            let r: R = try await api.request("POST", "api/services", body: body.merging(["site": d.siteId, "service": d.service]) { a, _ in a })
            Haptics.notify(.success)
            withAnimation(.schifta) { list = r.due?.items ?? [] }
        } catch { Haptics.notify(.error) }
    }
}

/// Eine wiederkehrende Reinigung: wann zuletzt, wann wieder, was tun.
struct DueCard: View {
    let due: DueService
    @ObservedObject var model: DueModel
    var later = false
    @State private var picking = false
    @State private var day = Date()
    @State private var plan = false

    private var text: String {
        var s = ""
        if let l = Fmt.date(fromDayKey: due.last) {
            let n = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: l), to: Calendar.current.startOfDay(for: Date())).day ?? 0
            s = n <= 0 ? T("Zuletzt heute.") : n == 1 ? T("Zuletzt gestern.") : T("Zuletzt vor %d Tagen, am %@.", n, Fmt.date(l))
        } else { s = T("Noch nie eingetragen.") }
        if let n = Fmt.date(fromDayKey: due.next) { s += " " + (due.state == "ueberfaellig" ? T("War fällig am %@.", Fmt.date(n)) : T("Wieder am %@.", Fmt.date(n))) }
        return s
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                SitePhotoBadge(name: due.siteName, size: 54, mark: true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(due.name).font(Typo.section).foregroundStyle(Palette.ink)
                    Text(due.siteName).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            Text(text).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            if picking {
                HStack {
                    DatePicker("", selection: $day, in: ...Date(), displayedComponents: .date).labelsHidden().tint(Palette.live)
                    Spacer()
                    pill(T("Eintragen"), main: true) { Task { await model.send(due, ["action": "done", "date": Fmt.dayKey(day)]) }; picking = false }
                }
            } else {
                HStack(spacing: 8) {
                    pill(T("Einplanen"), main: due.state != "ok") { plan = true }
                    pill(due.last == nil ? T("Letztes Mal eintragen") : T("War schon"), main: false) { withAnimation(.schifta) { picking = true } }
                    if later { pill(T("Später"), main: false) { Task { await model.send(due, ["action": "later", "days": 7]) } } }
                }
            }
        }
        .padding(18)
        .background(due.state == "ueberfaellig" ? Palette.tintCopper : Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .sheet(isPresented: $plan, onDismiss: { Task { await model.load() } }) {
            NewTaskSheet(presetSite: due.siteName, presetTitle: due.name).presentationDetents(Metrics.tall).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
    }

    private func pill(_ t: String, main: Bool, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(Typo.small.weight(.bold)).lineLimit(1).minimumScaleFactor(0.8).foregroundStyle(main ? Palette.startGlyph : Palette.ink)
                .padding(.horizontal, 16).frame(height: 44).background(main ? Palette.ink : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }
}

/// Alle wiederkehrenden Reinigungen aller Objekte.
struct ObjectsWithDue: View {
    @StateObject private var model = DueModel()
    @State private var loaded = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if loaded && model.list.isEmpty { EmptyState(symbol: "calendar.badge.clock", title: T("Noch nichts Wiederkehrendes"), text: T("Gib am Objekt bei der Reinigungsart an, wie oft Fenster oder Grundreinigung dran sind.")) }
                ForEach(model.list) { DueCard(due: $0, model: model) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Wieder dran"))
        .refreshable { await model.load() }
        .task { await model.load(); loaded = true }
    }
}

/// Auf „Heute" für die Leitung: wer fällt aus, was ist wieder dran. Sonst unsichtbar.
struct LeadAlerts: View {
    private struct Event: Decodable, Identifiable, Equatable {
        struct Move: Decodable, Equatable { struct Entry: Decodable, Equatable { var date: String? }; var state: String; var entry: Entry? }
        var id: String
        var personName: String
        var personEmail: String
        var from: String
        var to: String
        var undoneAt: String?
        var moves: [Move]
    }
    private struct R: Decodable { var events: LossyList<Event>? }

    @EnvironmentObject private var state: AppState
    @StateObject private var due = DueModel()
    @State private var events: [Event] = []
    @State private var popup = false
    @AppStorage("schifta.dueSeen") private var seen = ""

    private var live: [Event] {
        let today = Fmt.dayKey(Date())
        return events.filter { e in e.undoneAt == nil && e.to >= today && e.moves.contains { ($0.entry?.date ?? "") >= today } }
    }
    private var hot: [DueService] { due.list.filter(\.isDue) }

    var body: some View {
        VStack(spacing: 10) {
            ForEach(live.prefix(2)) { e in
                NavigationLink { WebAreaView(title: T("Ausfall und Planung"), section: "assign") } label: {
                    line(T("%@ fällt aus", e.personName.components(separatedBy: " ").first ?? e.personName), sub(e), warn: e.moves.contains { $0.state != "gebucht" }) { Avatar(name: e.personName, size: 48, email: e.personEmail) }
                }
                .buttonStyle(PressStyle())
            }
            if let d = hot.first {
                Button { popup = true } label: {
                    line(hot.count == 1 ? T("%@ ist wieder dran", d.name) : T("%d Reinigungen sind wieder dran", hot.count), hot.prefix(2).map(\.siteName).joined(separator: ", "), warn: d.state == "ueberfaellig") { Image("i3d-kalender").resizable().scaledToFit().frame(width: 46, height: 46) }
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(.bottom, live.isEmpty && hot.isEmpty ? -Metrics.sectionGap : 0)
        .task {
            if let r: R = try? await state.api.get("api/autopilot") { withAnimation(.schifta) { events = r.events?.items ?? [] } }
            await due.load()
            // Einmal am Tag von selbst, dann nur noch auf Wunsch.
            let today = Fmt.dayKey(Date())
            if !hot.isEmpty, seen != today { seen = today; try? await Task.sleep(nanoseconds: 1_500_000_000); popup = true }
        }
        .sheet(isPresented: $popup) {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text(T("Das ist wieder dran")).font(.system(size: 28, weight: .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                    ForEach(hot) { DueCard(due: $0, model: due, later: true) }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
            }
            .background(Palette.paper)
            .presentationDetents([.medium, .fraction(0.88)]).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
        .onChange(of: hot.isEmpty) { _, none in if none { popup = false } }
    }

    private func sub(_ e: Event) -> String {
        let open = e.moves.filter { $0.state == "offen" }.count
        let wait = e.moves.contains { $0.state == "vorschlag" }
        return AbsencesView.range(e.from, e.to) + ", " + (wait ? T("Ersatz steht bereit") : open > 0 ? T("%d noch offen", open) : T("alles ist besetzt"))
    }

    private func line<I: View>(_ title: String, _ sub: String, warn: Bool, @ViewBuilder _ icon: () -> I) -> some View {
        HStack(spacing: 14) {
            icon()
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Typo.section).foregroundStyle(Palette.ink)
                Text(sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.faint)
        }
        .padding(16)
        .background(warn ? Palette.tintCopper : Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .shadow(color: .black.opacity(0.04), radius: 14, y: 6)
    }
}
