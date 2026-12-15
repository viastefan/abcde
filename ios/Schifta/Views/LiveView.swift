import SwiftUI
import MapKit

/// Heute, für die Leitung: wer gerade im Einsatz ist, wer Pause macht,
/// wer heute noch kommt. Daten: `GET /api/admin/overview`.
struct LiveView: View {
    @EnvironmentObject private var state: AppState
    @State private var members: [OverviewMember] = []
    @State private var loaded = false
    /// Standorte je Person (Server entscheidet je Betrachter, was er sieht).
    @State private var geos: [String: TodayGeo] = [:]
    @State private var mapPerson: OverviewMember?
    /// In einem fremden NavigationStack (Dashboard) ohne eigenen Stack.
    var embedded: Bool = false
    @AppStorage("schifta.activeSite") private var activeSite: String = ""

    /// Projekt-Filter: wer dort im Einsatz oder heute eingeteilt ist.
    private func inSite(_ m: OverviewMember) -> Bool {
        guard !activeSite.isEmpty else { return true }
        let names = [m.active?.site?.name, m.active?.label] + (m.todayPlan?.items ?? []).map { $0.label ?? $0.title }
        return names.contains { ($0 ?? "").trimmingCharacters(in: .whitespaces).caseInsensitiveCompare(activeSite) == .orderedSame }
    }

    private var present: Int { members.filter { $0.active != nil }.count }

    private var sorted: [OverviewMember] {
        members.filter(inSite).sorted { a, b in
            let ra = rank(a)
            let rb = rank(b)
            if ra != rb { return ra < rb }
            return a.displayName.localizedCaseInsensitiveCompare(b.displayName) == .orderedAscending
        }
    }

    private func rank(_ member: OverviewMember) -> Int {
        if let active = member.active { return active.status == "paused" ? 1 : 0 }
        return (member.todayPlan?.items.isEmpty ?? true) ? 3 : 2
    }

    var body: some View {
        if embedded {
            content.navigationTitle(T("Team"))
        } else {
            NavigationStack { content }
        }
    }

    private var content: some View {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(headline)
                            .font(Typo.largeTitle)
                            .foregroundStyle(Palette.ink)
                        Text(Fmt.dayLong(Date()))
                            .font(Typo.body)
                            .foregroundStyle(Palette.soft)
                    }
                    if loaded && members.isEmpty {
                        EmptyState(symbol: "person.2", title: T("Noch niemand im Team"), text: T("Sobald Menschen deiner Firma beitreten, siehst du hier, wer gerade arbeitet."))
                    }
                    VStack(spacing: 12) {
                        ForEach(sorted) { member in
                            LiveMemberCard(member: member, geo: geos[member.id]) { mapPerson = member }
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
            }
            .pageBackground()
            .refreshable { await load() }
            .sheet(item: $mapPerson) { person in
                PersonMapSheet(person: person, geo: geos[person.id])
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
                    .presentationCornerRadius(40)
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { ProjectMenu() }
                ToolbarItem(placement: .topBarTrailing) { InboxBell() }
            }
            .task {
                if let cached = state.api.cached(AdminOverview.self, key: "overview") {
                    members = cached.members?.items ?? []
                }
                // Solange die Seite sichtbar ist: alle 20 Sekunden den Stand holen.
                while !Task.isCancelled {
                    await load()
                    try? await Task.sleep(nanoseconds: 20_000_000_000)
                }
            }
    }

    private var headline: String {
        if !loaded && members.isEmpty { return T("Heute") }
        if present == 0 { return T("Gerade arbeitet niemand") }
        return T("%d von %d im Einsatz", present, members.count)
    }

    private func load() async {
        do {
            let res: AdminOverview = try await state.api.get("api/admin/overview", cacheKey: "overview")
            let fresh = res.members?.items ?? []
            if fresh != members { withAnimation(.schifta) { members = fresh } }
            if let today: TodayResponse = try? await state.api.get("api/projects/today") {
                var map: [String: TodayGeo] = [:]
                for p in today.team?.items ?? [] { if let g = p.geo { map[p.email.lowercased()] = g } }
                geos = map
            }
        } catch {
            if !loaded { state.notice = state.handle(error) } else { state.handle(error) }
        }
        loaded = true
    }
}

struct LiveMemberCard: View {
    let member: OverviewMember
    var geo: TodayGeo? = nil
    var onMap: () -> Void = {}

    private var statusLine: String {
        if let active = member.active {
            if active.status == "paused" {
                let since = Fmt.time(iso: active.breakStartedAt)
                return since.isEmpty ? T("Pause") : T("Pause seit %@ Uhr", since)
            }
            return T("Im Einsatz seit %@ Uhr", Fmt.time(iso: active.startAt))
        }
        if let first = member.todayPlan?.items.first, let start = first.startTime, !start.isEmpty {
            return T("Geplant ab %@ Uhr", start)
        }
        return T("Heute nicht eingeteilt")
    }

    private var placeLine: String? {
        if let active = member.active {
            return active.site?.name ?? active.label
        }
        if let first = member.todayPlan?.items.first {
            return first.label ?? first.title
        }
        return nil
    }

    private var openTasks: Int { member.openTasks?.items.count ?? 0 }

    var body: some View {
        Card(padding: 18) {
            HStack(alignment: .top, spacing: 14) {
                Avatar(name: member.displayName, email: member.email)
                VStack(alignment: .leading, spacing: 4) {
                    Text(member.displayName)
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                    HStack(spacing: 8) {
                        if let active = member.active {
                            StatusDot(color: active.status == "paused" ? Palette.field : Palette.live, size: 9)
                        }
                        Text(statusLine)
                            .font(Typo.body)
                            .foregroundStyle(member.active != nil ? Palette.ink : Palette.soft)
                    }
                    if let place = placeLine, !place.isEmpty {
                        Text(place)
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft)
                    }
                    if openTasks > 0 {
                        Text(openTasks == 1 ? T("1 Aufgabe ist offen") : T("%d Aufgaben sind offen", openTasks))
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft)
                    }
                }
                Spacer(minLength: 0)
                if geo != nil {
                    Button(action: onMap) {
                        Image(systemName: "mappin.and.ellipse")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(Palette.ink)
                            .frame(width: 44, height: 44)
                            .background(Palette.fill, in: Circle())
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(T("Standort"))
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Standort

struct TodayResponse: Decodable {
    var team: LossyList<TodayPerson>?
}

struct TodayPerson: Decodable {
    var email: String
    var geo: TodayGeo?
}

struct TodayGeo: Decodable, Equatable {
    var lat: Double
    var lng: Double
    /// "live" | "start" | "site"
    var kind: String?
    var at: String?
}

extension OverviewMember: Hashable {
    func hash(into hasher: inout Hasher) { hasher.combine(email) }
}

/// Karte mit dem Standort einer Person: Live-Position, Schichtstart oder Objekt.
struct PersonMapSheet: View {
    let person: OverviewMember
    let geo: TodayGeo?

    private var kindLine: String {
        switch geo?.kind {
        case "live": return T("Aktueller Standort")
        case "start": return T("Ort des Schichtstarts")
        default: return T("Objekt")
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Avatar(name: person.displayName, size: 46, email: person.email)
                VStack(alignment: .leading, spacing: 2) {
                    Text(person.displayName).font(Typo.section).foregroundStyle(Palette.ink)
                    Text(kindLine + (geo?.at.map { " · " + Fmt.time(iso: $0) } ?? ""))
                        .font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            if let geo {
                let coord = CLLocationCoordinate2D(latitude: geo.lat, longitude: geo.lng)
                Map(initialPosition: .region(MKCoordinateRegion(center: coord, latitudinalMeters: 700, longitudinalMeters: 700))) {
                    Marker(person.displayName, coordinate: coord)
                }
                .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
            }
        }
        .padding(20)
    }
}
