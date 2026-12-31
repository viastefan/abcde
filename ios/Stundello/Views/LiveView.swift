import SwiftUI
import MapKit

/// Heute, für die Leitung: wer gerade im Einsatz ist, wer Pause macht, wer fehlt, wer heute noch kommt und wer schon fertig ist.
/// Daten: `GET /api/admin/overview`, dazu nur bei laufenden Schichten die Standorte. Jeder Mensch steht genau einmal da.
struct LiveView: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var missing = AusfallStore.shared
    @StateObject private var place = LiveWhereModel()
    @State private var members: [OverviewMember] = []
    @State private var loaded = false
    @State private var failed = false
    /// Standorte je Person (Server entscheidet je Betrachter, was er sieht).
    @State private var geos: [String: TodayGeo] = [:]
    @State private var mapPerson: OverviewMember?
    @State private var deciding: AusfallItem?
    /// In einem fremden NavigationStack (Dashboard) ohne eigenen Stack.
    var embedded: Bool = false
    @AppStorage("schifta.activeSite") private var activeSite: String = ""

    /// Projekt-Filter: wer dort im Einsatz oder heute eingeteilt ist.
    private func inSite(_ m: OverviewMember) -> Bool {
        guard !activeSite.isEmpty else { return true }
        let names = [m.active?.site?.name, m.active?.label] + (m.todayPlan?.items ?? []).map { $0.label ?? $0.title }
        return names.contains { ($0 ?? "").trimmingCharacters(in: .whitespaces).caseInsensitiveCompare(activeSite) == .orderedSame }
    }

    /// Das Team ohne Auftraggeber, nach Namen.
    private var sorted: [OverviewMember] {
        members.filter { $0.memberRole != "client" && inSite($0) }.sorted { $0.displayName.localizedCaseInsensitiveCompare($1.displayName) == .orderedAscending }
    }

    private enum Spot { case works, pause, missing, later, done, free }
    private func gone(_ m: OverviewMember) -> AusfallItem? {
        missing.items.first { $0.isToday && $0.missing && $0.email == m.id && $0.decision != "ersatz" }
    }
    private func spot(_ m: OverviewMember) -> Spot {
        if let a = m.active { return a.status == "paused" ? .pause : .works }
        if gone(m) != nil { return .missing }
        if m.nextToday() != nil { return .later }
        return m.workedToday() > 0 ? .done : .free
    }

    var body: some View {
        if embedded {
            content.pageTitle(T("Team live"))
        } else {
            NavigationStack { content }
        }
    }

    private var content: some View {
        let all = sorted
        let groups = Dictionary(grouping: all, by: { spot($0) })
        let working = all.filter { $0.active != nil }
        let later = (groups[.later] ?? []).sorted { ($0.nextToday()?.startTime ?? "") < ($1.nextToday()?.startTime ?? "") }
        let onMap = working.filter { geos[$0.id] != nil }
        // Nur ich, und ich habe heute nichts vor: dann steht allein die Einladung ins Team da, in der Mitte.
        let alone = loaded && !failed && members.count <= 1 && all.allSatisfy { spot($0) == .free }
        return ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                if !alone, loaded || !members.isEmpty, !(failed && members.isEmpty) { LiveHero(members: working, total: all.count, next: later.first, worked: all.reduce(0) { $0 + $1.workedToday() }, names: all.map(\.displayName)) }
                if failed && members.isEmpty { LoadFailed { Task { await load() } }.midScreen() }
                if !onMap.isEmpty { LiveMap(people: onMap, geos: geos) { mapPerson = $0 } }
                if alone {
                    EmptyState(symbol: "person.2", title: T("Noch niemand im Team"), text: T("Sobald Menschen deiner Firma beitreten, siehst du hier, wer gerade arbeitet."))
                }
                section(T("Im Einsatz"), groups[.works] ?? [])
                section(T("Pause"), groups[.pause] ?? [])
                section(T("Nicht angetreten"), groups[.missing] ?? [])
                section(T("Kommt heute noch"), later)
                section(T("Schon fertig"), groups[.done] ?? [])
                if !alone { free(groups[.free] ?? []) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
            .animation(.spring(response: 0.55, dampingFraction: 0.82), value: members)
        }
        .pageBackground()
        .refreshable { await load(); await missing.load(state, overview: members) }
        .sheet(item: $mapPerson) { person in
            PersonMapSheet(person: person, geo: geos[person.id])
                .presentationDetents([.medium, .large])
                .schiftaSheet()
        }
        .sheet(item: $deciding) { i in AusfallSheet(item: i).environmentObject(state).schiftaSheet() }
        .toolbar {
            if !embedded { ToolbarItem(placement: .topBarLeading) { ProjectMenu() } }
            HeadItem(.topBarTrailing) { InboxBell() }
        }
        .onChange(of: state.livePulse) { _, _ in Task { await load() } }
        .task {
            if let cached = state.api.cached(AdminOverview.self, key: "overview") {
                members = cached.members?.items ?? []
            }
            await load()
            // Wer fehlt oder abgesagt hat: einmal beim Öffnen, danach beim Ziehen und nach jeder Entscheidung.
            await missing.load(state, overview: members)
            // Solange die Seite sichtbar ist: alle 30 Sekunden den Stand holen.
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 30_000_000_000)
                if Task.isCancelled { break }
                await load()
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
                        LiveMemberCard(member: member, index: i, place: place, gone: member.active == nil ? gone(member) : nil, action: action(member))
                            .transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .scale(scale: 0.94).combined(with: .opacity)))
                    }
                }
            }
        }
    }

    /// Was ein Tipp auf die Karte tut: wer fehlt, wird entschieden, wer arbeitet, steht auf der Karte. Sonst ist die Karte keine Taste.
    private func action(_ m: OverviewMember) -> (() -> Void)? {
        if m.active == nil, let i = gone(m) { return { deciding = i } }
        if geos[m.id] != nil { return { mapPerson = m } }
        return nil
    }

    @ViewBuilder private func free(_ list: [OverviewMember]) -> some View {
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                SectionTitle(text: T("Heute frei"))
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 18) {
                        ForEach(list) { m in
                            VStack(spacing: 7) {
                                Avatar(name: m.displayName, size: 58, email: m.email).opacity(0.75)
                                Text(Who.short(m.displayName, m.email, among: list.map(\.displayName))).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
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

    private func load() async {
        do {
            let res: AdminOverview = try await state.api.get("api/admin/overview", cacheKey: "overview")
            let fresh = res.members?.items ?? []
            if fresh != members { withAnimation(.schifta) { members = fresh } }
            failed = false
            // Standorte gibt es nur, solange jemand arbeitet. Sonst spart die Seite beide Anfragen.
            if fresh.contains(where: { $0.active != nil }) {
                if let today: TodayResponse = try? await state.api.get("api/projects/today") {
                    var map: [String: TodayGeo] = [:]
                    for p in today.team?.items ?? [] { if let g = p.geo { map[p.email.lowercased()] = g } }
                    geos = map
                }
                await place.load(state)
            } else {
                geos = [:]
                place.clear()
            }
        } catch {
            if error is CancellationError { return }
            failed = true
            if !loaded, !members.isEmpty { state.notice = state.handle(error) } else { state.handle(error) }
        }
        loaded = true
    }
}

/// Was heute für eine Person noch ansteht und was sie schon gearbeitet hat, aus derselben Übersicht. Dieselbe Regel wie am Server
/// (`started` in lib/ausfall.ts): angetreten ist, wer in der Zeit gearbeitet hat oder höchstens eine Stunde vorher gestartet ist.
extension OverviewMember {
    private var ended: [(from: Date, to: Date, rest: Double)] {
        (todayShifts?.items ?? []).compactMap { s in
            guard let a = ISODate.parse(s.startAt), let b = ISODate.parse(s.endAt) else { return nil }
            return (from: a, to: b, rest: s.breakMinutes ?? 0)
        }
    }

    /// Der nächste Einsatz von heute, der noch nicht vorbei und noch nicht gearbeitet ist.
    func nextToday(_ now: Date = Date()) -> OverviewPlan? {
        let day = Calendar.current.startOfDay(for: now), worked = ended
        return (todayPlan?.items ?? []).sorted { ($0.startTime ?? "") < ($1.startTime ?? "") }.first { p in
            guard let a = ShiftCard.minutes(p.startTime) else { return worked.isEmpty }
            let from = day.addingTimeInterval(Double(a) * 60)
            var to = from.addingTimeInterval(4 * 3600)
            // Über Mitternacht endet der Einsatz erst morgen.
            if let b = ShiftCard.minutes(p.endTime) { to = day.addingTimeInterval(Double(b > a ? b : b + 1440) * 60) }
            if to <= now { return false }
            return !worked.contains { ($0.from >= from.addingTimeInterval(-3600) && $0.from < to) || ($0.from < from && $0.to > from.addingTimeInterval(300)) }
        }
    }

    /// Minuten Arbeit heute, ohne Pausen, laufende Schicht eingeschlossen.
    func workedToday(_ now: Date = Date()) -> Int {
        var sum: Double = 0
        for s in ended { sum += max(0, s.to.timeIntervalSince(s.from) / 60 - s.rest) }
        if let a = active, let start = ISODate.parse(a.startAt) { sum += max(0, now.timeIntervalSince(start) / 60 - (a.breakMinutes ?? 0)) }
        return Int(sum.rounded())
    }
}

/// Oben auf „Team live": die Gesichter schweben frei im grünen Verlauf, hinter jedem nur ein weiches Licht, keine Ringe und keine Linien
/// (Stefan, 26.12.2026, 12:52). Darunter wie bei den Tageskarten: leise der Tag, groß die eine Zahl, die zählt, und was als Nächstes kommt.
private struct LiveHero: View {
    let members: [OverviewMember]
    let total: Int
    let next: OverviewMember?
    let worked: Int
    let names: [String]
    @Environment(\.accessibilityReduceMotion) private var calm

    private func reach(_ n: Int) -> Double { min(128, Double(n) * 24 + 22) }

    private var headline: String { members.isEmpty ? T("Gerade arbeitet niemand") : T("%d von %d im Einsatz", members.count, max(total, members.count)) }
    /// Die Zeile darunter: was das Team heute schon geschafft hat, sonst wer als Nächstes kommt. Vorher war die Karte ohne laufende Schicht leer.
    private var line: String {
        var coming: String?
        if let next, let at = next.nextToday()?.startTime, !at.isEmpty { coming = T("Als Nächstes um %@", at) + ", " + Who.short(next.displayName, next.email, among: names) }
        let sum: String? = worked > 0 ? T("Heute zusammen %@", ShiftCard.brief(worked)) : nil
        if members.isEmpty { return coming ?? sum ?? T("Heute ist nichts mehr geplant.") }
        return sum ?? coming ?? ""
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if !members.isEmpty {
                TimelineView(.animation(minimumInterval: 1 / 30, paused: calm)) { ctx in
                    let t = calm ? 0 : ctx.date.timeIntervalSinceReferenceDate
                    let shown = Array(members.prefix(6))
                    ZStack {
                        ForEach(Array(shown.enumerated()), id: \.element.id) { i, m in
                            let spread = shown.count == 1 ? 0 : (Double(i) / Double(shown.count - 1) - 0.5) * 2
                            let size = 80 - abs(spread) * 20
                            let paused = m.active?.status == "paused"
                            Avatar(name: m.displayName, size: size, email: m.email, live: false)
                                .background { if !paused { LiveHalo(size: size, tone: Palette.on, delay: Double(i) * 0.5) } }
                                .saturation(paused ? 0.15 : 1).opacity(paused ? 0.75 : 1)
                                .offset(x: spread * reach(shown.count), y: abs(spread) * 12 + sin(t * 1.1 + Double(i) * 1.7) * 4)
                                .zIndex(1 - abs(spread))
                                .transition(.scale.combined(with: .opacity))
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
                .frame(height: 118)
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(Fmt.dayLong(Date())).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                Text(headline).font(.pt(26, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).contentTransition(.numericText(value: Double(members.count)))
                if !line.isEmpty { Text(line).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).contentTransition(.opacity).padding(.top, 2) }
            }
            // Rechts steht das Zeichen: der Titel bricht davor um und läuft nicht hinein (Stefan, 30.12.2026, 21:16).
            .padding(.trailing, members.isEmpty ? 76 : 0)
        }
        .padding(20).frame(maxWidth: .infinity, minHeight: members.isEmpty ? 104 : nil, alignment: .leading)
        .background {
            SunkGround(tone: members.isEmpty ? PageTone.slate : PageTone.live, radius: 28)
                .cutMark(112, radius: 28) { if members.isEmpty { SunkIcon(name: "team", size: 112) } }
        }
        .accessibilityElement(children: .ignore).accessibilityLabel([headline, line].filter { !$0.isEmpty }.joined(separator: ". "))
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
                            Avatar(name: p.displayName, size: 48, email: p.email, opens: false, live: false)
                                .background { if p.active?.status != "paused" { LiveHalo(size: 48) } }
                                .shadow(color: .black.opacity(0.18), radius: 6, y: 2)
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(p.displayName)
                    }
                }
            }
        }
        .mapControlVisibility(.hidden)
        .frame(height: 230)
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
}

/// Eine Person, eine Karte: Gesicht, Objekt, Zeit. Läuft die Schicht, kommen der Fortschritt und der Standort dazu.
struct LiveMemberCard: View {
    let member: OverviewMember
    var index = 0
    @ObservedObject var place: LiveWhereModel
    /// Fehlt heute ohne Absage.
    var gone: AusfallItem? = nil
    var action: (() -> Void)? = nil

    private var paused: Bool { member.active?.status == "paused" }
    private var plan: OverviewPlan? { member.nextToday() }
    private var site: String {
        if let active = member.active { return active.site?.name ?? active.label ?? "" }
        if let gone { return gone.site }
        if let plan { return plan.label ?? plan.title ?? "" }
        // Schon fertig: wo zuletzt gearbeitet wurde.
        return (member.todayShifts?.items ?? []).last?.label ?? ""
    }
    private var openTasks: Int { member.openTasks?.items.count ?? 0 }

    /// Anteil der geplanten Zeit, die schon vorbei ist.
    private func progress(_ now: Date) -> Double? {
        guard let active = member.active, let start = ISODate.parse(active.startAt) else { return nil }
        let plan = member.todayPlan?.items.first { ($0.label ?? $0.title) == site } ?? member.todayPlan?.items.first
        guard let a = ShiftCard.minutes(plan?.startTime), let b = ShiftCard.minutes(plan?.endTime) else { return nil }
        // Geht der Einsatz über Mitternacht, liegt das Ende am nächsten Tag.
        let stop = Calendar.current.startOfDay(for: start).addingTimeInterval(Double(b > a ? b : b + 1440) * 60)
        guard stop > start else { return nil }
        return min(1, max(0.02, now.timeIntervalSince(start) / stop.timeIntervalSince(start)))
    }

    private func worked(_ now: Date) -> String {
        guard let start = ISODate.parse(member.active?.startAt) else { return "" }
        return ShiftCard.brief(Int(max(0, now.timeIntervalSince(start) / 60 - (member.active?.breakMinutes ?? 0))))
    }

    private var since: String {
        guard let active = member.active else { return "" }
        if paused {
            let at = Fmt.time(iso: active.breakStartedAt)
            return at.isEmpty ? T("Pause") : T("Pause seit %@ Uhr", at)
        }
        return T("seit %@ Uhr", Fmt.time(iso: active.startAt))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let action { Button { Haptics.tap(); action() } label: { main }.buttonStyle(PressStyle()).accessibilityHint(gone == nil ? T("Zeigt den Standort") : T("Entscheiden")) } else { main }
            if member.active != nil { LiveWhereLine(model: place, email: member.id) }
        }
        .padding(18)
        .cardGround().environment(\.onCard, true)
    }

    private var main: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                Avatar(name: member.displayName, size: 52, email: member.email, live: false)
                    .background { if member.active != nil && !paused { LiveHalo(size: 52, delay: Double(index) * 0.5) } }
                    .saturation(paused ? 0.2 : 1)
                VStack(alignment: .leading, spacing: 4) {
                    if let gone { StateTag(text: gone.tag, tone: gone.tone) }
                    Text(Who.shown(member.displayName, member.email)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                    // Das Objekt mit seinem Zeichen in der Zeile, statt als Plakette auf dem Gesicht.
                    if !site.isEmpty {
                        HStack(spacing: 7) { SiteBadge(name: site, size: 20); Text(site).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8) }.font(Typo.small)
                    }
                }
                .layoutPriority(1)
                Spacer(minLength: 4)
                time.lineLimit(1).fixedSize()
            }
            // „seit 12:09 Uhr" steht am Balken: so haben Name und Objekt die ganze Breite und werden nie abgeschnitten.
            if member.active != nil {
                HStack(spacing: 12) {
                    TimelineView(.periodic(from: .now, by: 30)) { ctx in
                        if let p = progress(ctx.date) { bar(p) }
                    }
                    Text(since).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if openTasks > 0 { Text(openTasks == 1 ? T("1 Aufgabe ist offen") : T("%d Aufgaben sind offen", openTasks)).font(Typo.small).foregroundStyle(Palette.soft) }
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    /// Rechts immer dieselbe Art Wert: laufend oder fertig die Arbeitszeit, sonst wann es losgeht. Vorher fehlte bei „Kommt heute noch" die Uhrzeit.
    @ViewBuilder private var time: some View {
        if member.active != nil {
            TimelineView(.periodic(from: .now, by: 30)) { ctx in
                Text(worked(ctx.date)).font(Typo.strong).foregroundStyle(paused ? Palette.soft : Palette.ink).contentTransition(.numericText())
            }
        } else if let from = gone?.startTime ?? plan?.startTime, !from.isEmpty {
            let to = gone.map { $0.endTime ?? "" } ?? plan?.endTime ?? ""
            VStack(alignment: .trailing, spacing: 1) {
                Text(from).font(Typo.strong).foregroundStyle(Palette.ink)
                if !to.isEmpty { Text(T("bis %@", to)).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
            }
        } else if member.workedToday() > 0 {
            Text(ShiftCard.brief(member.workedToday())).font(Typo.strong).foregroundStyle(Palette.ink)
        }
    }

    private func bar(_ p: Double) -> some View {
        GeometryReader { g in
            Capsule().fill(Palette.ink.opacity(0.07))
                .overlay(alignment: .leading) {
                    Capsule().fill(LinearGradient(colors: paused ? [Palette.faint.opacity(0.5), Palette.faint] : [Palette.on.opacity(0.45), Palette.on], startPoint: .leading, endPoint: .trailing))
                        .frame(width: max(7, g.size.width * p)).animation(.schifta, value: p)
                }
        }
        .frame(height: 6)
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
                    Text(Who.shown(person.displayName, person.email)).font(Typo.section).foregroundStyle(Palette.ink)
                    Text(kindLine + (geo?.at.map { ", " + Fmt.time(iso: $0) } ?? ""))
                        .font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            if let geo {
                let coord = CLLocationCoordinate2D(latitude: geo.lat, longitude: geo.lng)
                Map(initialPosition: .region(MKCoordinateRegion(center: coord, latitudinalMeters: 700, longitudinalMeters: 700))) {
                    Annotation(person.displayName, coordinate: coord, anchor: .bottom) { GlassPin(size: 46) { Avatar(name: person.displayName, size: 36, email: person.email, live: false) } }.annotationTitles(.hidden)
                }
                .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
            }
        }
        .padding(20)
    }
}
