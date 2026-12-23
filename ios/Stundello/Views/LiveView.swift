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
            content.pageTitle(T("Team live"))
        } else {
            NavigationStack { content }
        }
    }

    private var working: [OverviewMember] { sorted.filter { $0.active != nil } }
    private func group(_ r: Int) -> [OverviewMember] { sorted.filter { rank($0) == r } }
    private var onMap: [OverviewMember] { sorted.filter { geos[$0.id] != nil && $0.active != nil } }

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                LiveHero(members: working, total: sorted.count, headline: headline)
                if !onMap.isEmpty { LiveMap(people: onMap, geos: geos) { mapPerson = $0 } }
                // Wer ist am Objekt, wer nicht, und was fehlt für den Live-Standort (nur während laufender Schichten).
                LiveWhereSection(gap: 26)
                if loaded && members.isEmpty {
                    EmptyState(symbol: "person.2", title: T("Noch niemand im Team"), text: T("Sobald Menschen deiner Firma beitreten, siehst du hier, wer gerade arbeitet."))
                }
                section(T("Im Einsatz"), group(0))
                section(T("Pause"), group(1))
                section(T("Kommt heute noch"), group(2))
                let free = group(3)
                if !free.isEmpty {
                    VStack(alignment: .leading, spacing: Metrics.headingGap) {
                        SectionTitle(text: T("Heute frei"))
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 18) {
                                ForEach(free) { m in
                                    VStack(spacing: 7) {
                                        Avatar(name: m.displayName, size: 58, email: m.email).opacity(0.75)
                                        Text(m.displayName.components(separatedBy: " ").first ?? "").font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                                    }
                                    .frame(width: 68).accessibilityElement(children: .combine)
                                }
                            }
                            .padding(.horizontal, Metrics.pagePadding)
                        }
                        .padding(.horizontal, -Metrics.pagePadding)
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
            .animation(.spring(response: 0.55, dampingFraction: 0.82), value: members)
        }
        .pageBackground()
        .refreshable { await load() }
        .sheet(item: $mapPerson) { person in
            PersonMapSheet(person: person, geo: geos[person.id])
                .presentationDetents([.medium, .large])
                .schiftaSheet()
        }
        .toolbar {
            if !embedded { ToolbarItem(placement: .topBarLeading) { ProjectMenu() } }
            ToolbarItem(placement: .topBarTrailing) { InboxBell() }
        }
        .onChange(of: state.livePulse) { _, _ in Task { await load() } }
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

    @ViewBuilder
    private func section(_ title: String, _ list: [OverviewMember]) -> some View {
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                SectionTitle(text: title)
                VStack(spacing: 10) {
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, member in
                        LiveMemberCard(member: member, index: i, geo: geos[member.id]) { mapPerson = member }
                            .transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .scale(scale: 0.94).combined(with: .opacity)))
                    }
                }
            }
        }
    }

    private var headline: String {
        if !loaded && members.isEmpty { return T("Heute") }
        if working.isEmpty { return T("Gerade arbeitet niemand") }
        return T("%d von %d im Einsatz", working.count, sorted.count)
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

/// Wellen um ein Gesicht, solange die Person arbeitet. In der Pause ruht es.
struct LivePulse: View {
    var size: CGFloat
    var color: Color = Palette.live
    var delay: Double = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        if calm {
            Circle().strokeBorder(color, lineWidth: 3).frame(width: size + 9, height: size + 9)
        } else {
            TimelineView(.animation(minimumInterval: 1 / 30)) { ctx in
                let t = ctx.date.timeIntervalSinceReferenceDate + delay
                ZStack {
                    ForEach(0..<2, id: \.self) { i in
                        let k = (t / 2.8 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1)
                        Circle().fill(color.opacity(0.28 * (1 - k))).frame(width: size, height: size).scaleEffect(1 + 0.55 * k)
                    }
                }
            }
        }
    }
}

/// Oben auf „Team live": wer gerade arbeitet, leicht schwebend, mit Zahl.
private struct LiveHero: View {
    let members: [OverviewMember]
    let total: Int
    let headline: String
    @Environment(\.accessibilityReduceMotion) private var calm

    private func reach(_ n: Int) -> Double { min(130, Double(n) * 23 + 20) }

    var body: some View {
        VStack(spacing: 16) {
            ZStack {
                if members.isEmpty {
                    Image("i3d-team").resizable().scaledToFit().frame(width: 104, height: 104)
                } else {
                    TimelineView(.animation(minimumInterval: 1 / 30, paused: calm)) { ctx in
                        let t = calm ? 0 : ctx.date.timeIntervalSinceReferenceDate
                        let shown = Array(members.prefix(6))
                        ZStack {
                            ForEach(Array(shown.enumerated()), id: \.element.id) { i, m in
                                let spread = shown.count == 1 ? 0 : (Double(i) / Double(shown.count - 1) - 0.5) * 2
                                let size = 78 - abs(spread) * 22
                                Avatar(name: m.displayName, size: size, email: m.email)
                                    .background { if m.active?.status != "paused" { LivePulse(size: size, delay: Double(i) * 0.7) } }
                                    .overlay(Circle().strokeBorder(Palette.surface, lineWidth: 3))
                                    .saturation(m.active?.status == "paused" ? 0.2 : 1)
                                    .offset(x: spread * reach(shown.count), y: abs(spread) * 14 + sin(t * 1.1 + Double(i) * 1.7) * 5)
                                    .zIndex(1 - abs(spread))
                                    .transition(.scale.combined(with: .opacity))
                            }
                        }
                    }
                }
            }
            .frame(height: 122)
            Text(headline).font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center).contentTransition(.numericText(value: Double(members.count)))
        }
        .frame(maxWidth: .infinity).padding(.vertical, 24).padding(.horizontal, 18)
        .background {
            RoundedRectangle(cornerRadius: 38, style: .continuous).fill(Palette.surface)
                .overlay { RoundedRectangle(cornerRadius: 38, style: .continuous).fill(RadialGradient(colors: [Palette.live.opacity(members.isEmpty ? 0.06 : 0.2), .clear], center: .top, startRadius: 0, endRadius: 260)) }
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(headline)
    }
}

/// Karte mit allen, die gerade arbeiten und ihren Ort teilen.
private struct LiveMap: View {
    let people: [OverviewMember]
    let geos: [String: TodayGeo]
    let open: (OverviewMember) -> Void
    var body: some View {
        Map(initialPosition: .automatic, interactionModes: [.pan, .zoom]) {
            ForEach(people) { p in
                if let g = geos[p.id] {
                    Annotation("", coordinate: CLLocationCoordinate2D(latitude: g.lat, longitude: g.lng)) {
                        Button { Haptics.tap(); open(p) } label: {
                            Avatar(name: p.displayName, size: 46, email: p.email)
                                .background { if p.active?.status != "paused" { LivePulse(size: 46) } }
                                .overlay(Circle().strokeBorder(.white, lineWidth: 3))
                                .shadow(color: .black.opacity(0.22), radius: 8, y: 4)
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(p.displayName)
                    }
                }
            }
        }
        .mapControlVisibility(.hidden)
        .frame(height: 230)
        .clipShape(RoundedRectangle(cornerRadius: 38, style: .continuous))
    }
}

struct LiveMemberCard: View {
    let member: OverviewMember
    var index = 0
    var geo: TodayGeo? = nil
    var onMap: () -> Void = {}

    private var paused: Bool { member.active?.status == "paused" }
    private var place: String? {
        if let active = member.active { return active.site?.name ?? active.label }
        guard let first = member.todayPlan?.items.first else { return nil }
        return first.label ?? first.title
    }
    private var openTasks: Int { member.openTasks?.items.count ?? 0 }

    /// Anteil der geplanten Zeit, die schon vorbei ist.
    private func progress(_ now: Date) -> Double? {
        guard let active = member.active, let start = ISODate.parse(active.startAt) else { return nil }
        let plan = member.todayPlan?.items.first { ($0.label ?? $0.title) == place } ?? member.todayPlan?.items.first
        guard let end = plan?.endTime, end.count >= 5, let h = Int(end.prefix(2)), let m = Int(end.dropFirst(3).prefix(2)),
              let stop = Calendar.current.date(bySettingHour: h, minute: m, second: 0, of: now), stop > start else { return nil }
        return min(1, max(0.02, now.timeIntervalSince(start) / stop.timeIntervalSince(start)))
    }

    private func worked(_ now: Date) -> String {
        guard let start = ISODate.parse(member.active?.startAt) else { return "" }
        return Fmt.duration(ms: max(0, now.timeIntervalSince(start) * 1000 - (member.active?.breakMinutes ?? 0) * 60_000))
    }

    private var line: String {
        if let active = member.active {
            if paused {
                let since = Fmt.time(iso: active.breakStartedAt)
                return since.isEmpty ? T("Pause") : T("Pause seit %@ Uhr", since)
            }
            return T("seit %@ Uhr", Fmt.time(iso: active.startAt))
        }
        if let start = member.todayPlan?.items.first?.startTime, !start.isEmpty { return T("ab %@ Uhr", start) }
        return ""
    }

    var body: some View {
        Button { if geo != nil { Haptics.tap(); onMap() } } label: {
            VStack(spacing: 14) {
                HStack(spacing: 16) {
                    Avatar(name: member.displayName, size: 56, email: member.email)
                        .background { if member.active != nil && !paused { LivePulse(size: 56, delay: Double(index) * 0.9) } }
                        .overlay(alignment: .bottomTrailing) { if let place, !place.isEmpty { SiteBadge(name: place, size: 25).overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Palette.surface, lineWidth: 2.5)).offset(x: 6, y: 4) } }
                    VStack(alignment: .leading, spacing: 3) {
                        Text(member.displayName).font(Typo.section).foregroundStyle(Palette.ink).lineLimit(1)
                        Text([place, line].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 0)
                    if member.active != nil {
                        TimelineView(.periodic(from: .now, by: 30)) { ctx in
                            Text(worked(ctx.date)).font(Typo.strong).monospacedDigit().foregroundStyle(paused ? Palette.soft : Palette.live).contentTransition(.numericText())
                        }
                    }
                }
                if member.active != nil {
                    TimelineView(.periodic(from: .now, by: 30)) { ctx in
                        if let p = progress(ctx.date) {
                            GeometryReader { g in
                                Capsule().fill(Palette.fill)
                                    .overlay(alignment: .leading) { Capsule().fill((paused ? Palette.soft : Palette.live).gradient).frame(width: g.size.width * p).animation(.schifta, value: p) }
                            }
                            .frame(height: 7)
                        }
                    }
                }
                if openTasks > 0 && member.active != nil {
                    Text(openTasks == 1 ? T("1 Aufgabe ist offen") : T("%d Aufgaben sind offen", openTasks)).font(Typo.small).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(18)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)).environment(\.onCard, true)
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
        .accessibilityHint(geo != nil ? T("Zeigt den Standort") : "")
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
                    Text(kindLine + (geo?.at.map { ", " + Fmt.time(iso: $0) } ?? ""))
                        .font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            if let geo {
                let coord = CLLocationCoordinate2D(latitude: geo.lat, longitude: geo.lng)
                Map(initialPosition: .region(MKCoordinateRegion(center: coord, latitudinalMeters: 700, longitudinalMeters: 700))) {
                    Marker(person.displayName, coordinate: coord)
                }
                .clipShape(RoundedRectangle(cornerRadius: 32, style: .continuous))
            }
        }
        .padding(20)
    }
}
