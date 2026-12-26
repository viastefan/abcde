import MapKit
import SwiftUI

/// Was eine Schicht-Unterseite zeigt: die laufende Schicht, einen geplanten Einsatz
/// oder – ohne laufende Schicht – den Überblick „Heute".
enum ShiftTarget: Identifiable {
    case active
    case entry(ScheduleEntry)
    case idle

    var id: String {
        switch self {
        case .active: return "active"
        case .entry(let e): return "entry-" + e.id
        case .idle: return "idle"
        }
    }
}

/// Eigene Unterseite je Schicht (Schublade): Uhr, Ort mit Karte, Stundenzettel,
/// Arbeitgeber, Aufgaben am Objekt, Notiz. Alles an einem Ort.
struct ShiftDetailSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss
    let target: ShiftTarget
    @State private var confirmEnd = false
    @State private var confirmStart = false
    @StateObject private var info = ShiftInfoModel()

    /// Einsatz einer anderen Person: ansehen und entscheiden, aber nicht starten.
    private var foreign: Bool { entry?.userEmail.map { $0.lowercased() != state.me?.email.lowercased() } ?? false }

    private var detailEntry: ScheduleEntry? {
        if let e = entry { return e }
        guard isLive, let name = active?.label?.lowercased() else { return nil }
        return state.schedule.first { $0.date == Fmt.dayKey(Date()) && ($0.label ?? $0.title ?? "").lowercased() == name }
    }

    private var entry: ScheduleEntry? {
        if case .entry(let e) = target { return e }
        return nil
    }

    private var active: Shift? { state.activeShift }

    @ObservedObject private var siteColors = SiteIconStore.shared
    /// Farbe des Objekts, genau wie auf der Karte „Heute" (Stefan, 15.12.2026, 21:54 Uhr).
    private var tint: Color {
        guard let n = siteName, !n.isEmpty else { return Palette.noSite }
        return siteColors.color(for: n)
    }

    /// Objektname dieser Schicht.
    private var siteName: String? {
        if let e = entry { return e.label ?? e.title }
        return active?.label
    }

    private var site: JobSite? {
        let name = (siteName ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard !name.isEmpty else { return nil }
        return state.sites.first { $0.name.lowercased() == name }
    }

    private var isLive: Bool {
        guard let active else { return false }
        switch target {
        case .active: return true
        case .idle: return false
        case .entry(let e):
            let a = (active.label ?? "").lowercased(), b = (e.label ?? e.title ?? "").lowercased()
            return e.date == Fmt.dayKey(Date()) && (a.isEmpty || a == b)
        }
    }

    /// Starten nur heute und nur für sich selbst.
    private var canStart: Bool { !foreign && (entry == nil || entry?.date == Fmt.dayKey(Date())) && !info.gone }

    private var todayShifts: [Shift] {
        state.shifts
            .filter { s in
                guard let start = s.startDate else { return false }
                return Calendar.current.isDateInToday(start)
            }
            .sorted { $0.startAt < $1.startAt }
    }

    private var tasksHere: [SchiftaTask] {
        guard let name = siteName?.lowercased(), !name.isEmpty else { return [] }
        return state.tasks.filter { ($0.siteName ?? "").lowercased() == name && ($0.date ?? "") <= Fmt.dayKey(Date()) }
    }

    private var title: String {
        if let name = siteName, !name.isEmpty { return name }
        return isLive ? T("Schicht läuft") : T("Heute")
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header
                    if isLive, let active { liveCard(active) } else if canStart { startCard }
                    if let e = detailEntry { ShiftActionsBlock(entry: e, live: isLive, model: info) }
                    locationCard
                    if let i = info.info { ShiftPeopleBlock(info: i) }
                    if let n = siteName, !n.isEmpty { RoomsSection(site: n); OnSiteSection(site: n) }
                    if !foreign { timesheetCard }
                    if !tasksHere.isEmpty { tasksCard }
                    if detailEntry == nil { EmployerCard() }
                    if let note = entry?.note, !note.isEmpty {
                        Card(padding: 18) {
                            VStack(alignment: .leading, spacing: 6) {
                                label(T("Notiz"))
                                Text(note).font(Typo.body).foregroundStyle(Palette.ink)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                // Die leise Zeile steht auf Höhe des X, darunter bleibt kein leerer Streifen (Stefan, 26.12.2026, 10:19).
                .padding(.top, !isLive && whenLine != nil ? -36 : 0)
                .padding(.bottom, 40)
            }
            .pageBackground()
            .navigationBarTitleDisplayMode(.inline)
            .foldingHead(title, sub: [shiftDay.map { Fmt.dayShort($0) }, entry?.timeRange].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "), after: 44)
            .toolbar {
                HeadItem(.topBarTrailing) {
                    Button { dismiss() } label: {
                        HeadIcon("xmark")
                    }
                    .accessibilityLabel(T("Schließen"))
                }
            }
            .task(id: detailEntry?.id) { if let e = detailEntry { await info.load(e) } }
            .locationBlockAlert(state)
            .alert(T("Schicht starten?"), isPresented: $confirmStart) {
                Button(T("Abbrechen"), role: .cancel) {}
                Button(T("Starten")) {
                    Task {
                        if state.location.isUndecided { await state.location.requestAuthorization() }
                        await state.startShift(label: siteName)
                    }
                }
            } message: {
                Text((siteName ?? "").isEmpty ? T("Deine Zeit läuft ab jetzt.") : T("%@. Deine Zeit läuft ab jetzt.", siteName ?? ""))
            }
            .alert(T("Schicht beenden?"), isPresented: $confirmEnd) {
                Button(T("Abbrechen"), role: .cancel) {}
                Button(T("Beenden"), role: .destructive) { if let a = active { Task { await state.shiftAction("stop", shift: a); dismiss() } } }
            } message: {
                Text(T("Deine Zeit wird gespeichert und an die Leitung gemeldet."))
            }
        }
        .presentationDetents([.medium, .large])
        .schiftaSheet()
    }

    private func label(_ text: String) -> some View {
        Text(text).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
    }

    // MARK: Kopf

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            // Kein Kasten „Geplant" (Stefan, 26.12.2026, 10:19): eine leise Zeile sagt, wann es so weit ist.
            if !isLive, let when = whenLine {
                Group { if entry?.isNow() == true { NowTag() } else { Text(when).font(.pt(15, .bold)).foregroundStyle(Palette.link).lineLimit(1) } }
                    .frame(height: 24, alignment: .leading)
            }
            Text(title).font(.pt(32, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
            // Tag und Schicht (Stefan, 15.12.2026): Tag kräftig, Schicht dezent darunter.
            VStack(alignment: .leading, spacing: 2) {
                if let day = dayLine { Text(day).foregroundStyle(Palette.ink) }
                if let line = shiftLine { Text(line).foregroundStyle(Palette.soft) }
                if foreign, let p = info.info?.person { Text(p.name).foregroundStyle(Palette.soft) }
            }
            .font(.pt(20, .bold)).tracking(-0.3)
        }
    }

    /// „Beginnt in 40 Min.", „Heute", „Morgen", „In 3 Tagen", „Vorbei" oder „Erledigt".
    private var whenLine: String? {
        guard let e = entry, let day = Fmt.date(fromDayKey: e.date) else { return nil }
        if info.info?.shift?.status == "done" { return T("Erledigt") }
        let cal = Calendar.current
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: Date()), to: cal.startOfDay(for: day)).day ?? 0
        if days < 0 { return T("Vorbei") }
        if days == 0 {
            if let start = ShiftCard.minutes(e.startTime) {
                let left = ShiftCard.left(start, Date())
                if left > 0 { return T("Beginnt in %@", ShiftCard.span(left)) }
            }
            return T("Heute")
        }
        return days == 1 ? T("Morgen") : T("In %@ Tagen", "\(days)")
    }

    /// Tag, an dem die Schicht begonnen hat (bei Nachtschichten also der Vortag), sonst der geplante Tag.
    private var shiftDay: Date? {
        if isLive, let start = active?.startDate { return start }
        if let e = entry { return Fmt.date(fromDayKey: e.date) }
        return nil
    }

    private var dayLine: String? {
        if let d = shiftDay { return Fmt.dayLong(d) }
        return siteName == nil ? Fmt.dayLong(Date()) : nil
    }

    /// Geplante Zeit, falls es für Tag und Objekt einen Einsatz gibt, sonst der echte Beginn.
    private var shiftLine: String? {
        var plan = entry
        if plan == nil, let d = shiftDay, let name = siteName?.lowercased(), !name.isEmpty {
            let key = Fmt.dayKey(d)
            plan = state.schedule.first { $0.date == key && ($0.label ?? $0.title ?? "").lowercased() == name }
        }
        if let range = plan?.timeRange, !range.isEmpty { return T("Schicht %@ Uhr", range) }
        if isLive, let a = active { return T("Schicht seit %@ Uhr", Fmt.time(iso: a.startAt)) }
        return nil
    }

    // MARK: Zeituhr

    private func liveCard(_ shift: Shift) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            ShiftStatusPill(paused: shift.isPaused, accent: tint, onColor: false)
            TimelineView(.periodic(from: .now, by: 1)) { context in
                Text(Fmt.clock(ms: shift.netMs(now: context.date)))
                    .font(.pt(52, .heavy)).monospacedDigit()
                    .foregroundStyle(Palette.ink).minimumScaleFactor(0.6).lineLimit(1)
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(T("Beginn %@ Uhr", Fmt.time(iso: shift.startAt)))
                if shift.isPaused, let since = shift.openBreakStart {
                    TimelineView(.periodic(from: .now, by: 1)) { context in
                        Text(T("Pause seit %@ Uhr · %@", Fmt.time(since), Fmt.clock(ms: max(0, context.date.timeIntervalSince(since) * 1000))))
                            .font(Typo.strong)
                    }
                }
                if shift.breakMs() >= 60_000 { Text(T("Pause gesamt %@", Fmt.duration(ms: shift.breakMs()))) }
            }
            .font(Typo.body).foregroundStyle(Palette.soft)
            if shift.isPaused {
                Button { Haptics.notify(.success); Task { await state.shiftAction("resume", shift: shift) } } label: {
                    Label(T("Pause beenden"), systemImage: "play.fill")
                        .font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                }
                .buttonStyle(PressStyle())
            } else {
                HStack(spacing: 12) {
                    Button { Haptics.firm(); Task { await state.shiftAction("pause", shift: shift) } } label: {
                        Label(T("Pause"), systemImage: "pause.fill")
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.ink.opacity(0.07), in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    Button { Haptics.firm(); confirmEnd = true } label: {
                        Text(T("Beenden"))
                            .font(Typo.strong).foregroundStyle(Palette.keyGlyph)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            if shift.isPaused {
                Button { Haptics.firm(); confirmEnd = true } label: {
                    Text(T("Schicht beenden")).font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 46).background(Palette.ink.opacity(0.07), in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(22)
        .frame(maxWidth: .infinity, alignment: .leading)
        // Ruhige Karte wie auf „Heute“ (19.12.2026): helle Fläche mit Tinte, die Objektfarbe nur als Schein und Rand.
        .background {
            let shape = RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
            shape.fill(Palette.surface)
                .overlay(RadialGradient(colors: [tint.opacity(0.24), .clear], center: .topTrailing, startRadius: 0, endRadius: 320).clipShape(shape))
                .overlay(shape.strokeBorder(tint.opacity(shift.isPaused ? 0.3 : 0.72), lineWidth: 2))
        }
    }

    /// Die Starttaste steht frei, ohne Kasten und ohne „Noch nicht gestartet": das sagt die Taste selbst (Stefan, 26.12.2026, 10:19).
    @ViewBuilder private var startCard: some View {
        if active != nil {
            Text(T("Du hast bereits eine laufende Schicht.")).font(Typo.body).foregroundStyle(Palette.soft)
        } else {
            Button {
                Haptics.firm(); confirmStart = true
            } label: {
                // Dieselbe Taste wie auf „Heute": Graublau, nicht die Farbe des Objekts (Stefan, 26.12.2026, 06:39).
                Label(T("Schicht starten"), systemImage: "play.fill")
                    .font(.pt(19, .heavy)).foregroundStyle(Palette.startGlyph)
                    .frame(maxWidth: .infinity, minHeight: 50).background(Palette.action, in: Capsule())
            }
            .buttonStyle(PressStyle())
            .disabled(state.busyShift)
        }
    }

    // MARK: Ort

    private var coordinate: CLLocationCoordinate2D? {
        guard let lat = site?.lat, let lng = site?.lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }

    @ViewBuilder
    private var locationCard: some View {
        if site != nil {
            Card(padding: 0) {
                VStack(alignment: .leading, spacing: 0) {
                    if let c = coordinate {
                        Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: 500, longitudinalMeters: 500)), interactionModes: [.zoom, .pan]) {
                            Marker(site?.name ?? "", coordinate: c)
                            UserAnnotation()
                        }
                        .frame(height: 190)
                    }
                    // Straße und Ort in zwei Zeilen, daneben die Route. „Zum Objekt" als Zeile: eine große Taste je Seite genügt.
                    VStack(alignment: .leading, spacing: 14) {
                        if let s = site {
                            HStack(spacing: 12) {
                                if let parts = s.addressParts {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(parts.street).font(.pt(17, .bold)).foregroundStyle(Palette.ink)
                                        if !parts.town.isEmpty { Text(parts.town).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
                                    }
                                    .lineLimit(1).minimumScaleFactor(0.8)
                                }
                                Spacer(minLength: 0)
                                Button { Haptics.tap(); route(s) } label: {
                                    HStack(spacing: 6) {
                                        Image(systemName: "location.north.fill").font(.mark(12, .bold))
                                        Text(T("Route")).font(.pt(14, .bold)).lineLimit(1).fixedSize()
                                    }
                                    .foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                                    .padding(.vertical, 4).contentShape(Rectangle())
                                }
                                .buttonStyle(PressStyle())
                            }
                            NavigationLink {
                                ObjectDetailView(row: ObjectRow(id: s.name, name: s.name, address: s.addressLine, imageUrl: SiteIconStore.shared.photos[s.name.lowercased()]))
                            } label: {
                                HStack(spacing: 8) {
                                    Text(T("Zum Objekt")).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                    Spacer(minLength: 8)
                                    Image(systemName: "chevron.right").font(.mark(12, .heavy)).foregroundStyle(Palette.faint)
                                }
                                .frame(minHeight: 30).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .padding(18)
                }
                .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            }
        }
    }

    private func route(_ site: JobSite) {
        var comps = URLComponents(string: "https://maps.apple.com/")
        if let lat = site.lat, let lng = site.lng {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: "\(lat),\(lng)"), URLQueryItem(name: "dirflg", value: "d")]
        } else if let line = site.addressLine {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: line), URLQueryItem(name: "dirflg", value: "d")]
        }
        if let url = comps?.url { openURL(url) }
    }

    // MARK: Stundenzettel

    private var timesheetCard: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    label(T("Stundenzettel heute"))
                    Spacer()
                    let total = todayShifts.reduce(0.0) { $0 + $1.netMs() }
                    Text(Fmt.duration(ms: total)).font(Typo.strong).foregroundStyle(Palette.ink)
                }
                if todayShifts.isEmpty {
                    Text(T("Heute noch keine Zeit erfasst.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
                ForEach(todayShifts) { shift in
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(shift.label ?? T("Ohne Objekt")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(Fmt.time(iso: shift.startAt) + " – " + (shift.endAt != nil ? Fmt.time(iso: shift.endAt) : T("läuft")))
                                .font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        Spacer()
                        Text(Fmt.duration(ms: shift.netMs())).font(Typo.body).monospacedDigit().foregroundStyle(Palette.ink)
                    }
                }
                NavigationLink { TimesheetView() } label: {
                    HStack(spacing: 4) {
                        Text(T("Ganzer Stundenzettel"))
                        Image(systemName: "chevron.right").font(.mark(13, .bold))
                    }
                    .font(Typo.strong).foregroundStyle(Palette.ink)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: Aufgaben am Objekt

    private var tasksCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            label(T("Aufgaben hier"))
            ForEach(tasksHere.prefix(6)) { task in TaskRowView(task: task) }
        }
    }
}
