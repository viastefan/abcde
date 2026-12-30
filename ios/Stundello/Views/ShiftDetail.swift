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

    /// Tätigkeit des Einsatzes (z. B. „Klos"), wenn sie nicht schon der Objektname ist.
    private var job: String? {
        let t = (detailEntry?.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty || t.lowercased() == title.lowercased() ? nil : t
    }

    /// Aufgaben zu diesem Einsatz: am selben Objekt, für diese Person oder alle, an dem Tag oder noch offen von früher.
    private var tasksHere: [SchiftaTask] {
        let name = (siteName ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard !name.isEmpty else { return [] }
        let day = entry?.date ?? Fmt.dayKey(Date())
        let mail = (entry?.userEmail ?? state.me?.email ?? "").lowercased()
        let raw = state.tasks.filter { t in
            let who = (t.forEmail ?? "").lowercased(), d = t.date ?? ""
            guard (t.siteName ?? "").trimmingCharacters(in: .whitespaces).lowercased() == name, who.isEmpty || who == mail else { return false }
            return d == day || (d < day && t.needsWork)
        }
        // Wiederkehrendes mit gleichem Titel nur einmal: die neueste.
        var newest: [String: SchiftaTask] = [:]
        for t in raw {
            let k = (t.title ?? "").lowercased()
            if (newest[k]?.date ?? "") <= (t.date ?? "") { newest[k] = t }
        }
        let keep = Set(newest.values.map(\.id))
        return raw.filter { keep.contains($0.id) }
    }

    private var title: String {
        if let name = siteName, !name.isEmpty { return name }
        return isLive ? T("Schicht läuft") : T("Heute")
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Aufbau (Stefan, 26.12.2026, 10:58: „sieht wirklich alles kacke aus"): oben in einer blauen Karte Objekt, Zeit und Tag,
                    // darunter die eine Taste, dann was man tun kann, der Weg, wer dabei ist und was hier zählt.
                    header
                    if isLive, let active { liveCard(active) } else if canStart { startCard }
                    if !tasksHere.isEmpty { tasksCard }
                    if let e = detailEntry { ShiftActionsBlock(entry: e, live: isLive, model: info) }
                    if site != nil { ShiftMapPreview(site: site, showsDistance: true, onRoute: { if let site { route(site) } }) }
                    if let s = site { toSite(s) }
                    if let i = info.info { ShiftPeopleBlock(info: i) }
                    if let n = siteName, !n.isEmpty { RoomsSection(site: n, quiet: true, soft: true); OnSiteSection(site: n, quiet: true) }
                    if !foreign, !todayShifts.isEmpty, entry == nil || entry?.date == Fmt.dayKey(Date()) { timesheetCard }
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
                .padding(.top, 6)
                .padding(.bottom, 40)
            }
            .pageBackground()
            .navigationBarTitleDisplayMode(.inline)
            .foldingHead(title, sub: [shiftDay.map { Fmt.dayShort($0) }, entry?.timeRange].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "), after: 90)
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
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 13) {
                if let n = siteName, !n.isEmpty { SitePhotoBadge(name: n, size: 50) }
                VStack(alignment: .leading, spacing: 1) {
                    if !isLive, let when = whenLine { Text(entry?.isNow() == true ? T("Jetzt") : when).font(.pt(14, .semibold)).foregroundStyle(Palette.soft) }
                    Text(title).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                    if let job { Text(job).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                Spacer(minLength: 0)
            }
            HStack(alignment: .bottom, spacing: 10) {
                VStack(alignment: .leading, spacing: 1) {
                    if let e = detailEntry, !e.timeRange.isEmpty {
                        Text(e.timeRange).font(.pt(31, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                    } else if isLive, let a = active {
                        Text(T("Seit %@ Uhr", Fmt.time(iso: a.startAt))).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).lineLimit(1)
                    }
                    if let day = dayLine { Text(foreign ? [info.info?.person?.name, day].compactMap { $0 }.joined(separator: ", ") : day).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85) }
                }
                Spacer(minLength: 0)
                // Löschen und Verschieben klein und nur als Zeichen neben der Uhrzeit (Stefan, 26.12.2026, 15:28). Wer dabei ist, steht dann nur weiter unten.
                if let e = detailEntry, !quick(e).isEmpty {
                    HStack(spacing: 8) {
                        ForEach(quick(e)) { a in
                            let planned = info.info?.planned ?? true
                            Button { Haptics.tap(); info.error = nil; info.form = a } label: {
                                Image(systemName: a == .verschieben ? "calendar" : planned ? "calendar.badge.minus" : "trash").font(.fixed(16, .semibold)).foregroundStyle(Palette.ink)
                                    .frame(width: 38, height: 38).background(Palette.wellKey, in: Circle()).frame(minHeight: 44).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle()).accessibilityLabel(a.title(planned: planned))
                        }
                    }
                    .transition(.opacity)
                } else if let crew = info.info?.crew, !crew.isEmpty {
                    HStack(spacing: -9) {
                        ForEach(crew.prefix(3)) { p in Avatar(name: p.name, size: 32, email: p.email, url: p.avatarUrl).overlay(Circle().strokeBorder(Palette.surface, lineWidth: 2)) }
                    }
                    .transition(.scale(scale: 0.6).combined(with: .opacity)).accessibilityHidden(true)
                }
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(tone: (siteName ?? "").isEmpty ? nil : SiteIconStore.shared.color(for: siteName ?? ""), radius: 30) }
        .accessibilityElement(children: .contain)
    }

    private func quick(_ e: ScheduleEntry) -> [ShiftAction] { info.actions(e, live: isLive).filter { $0 == .absage || $0 == .verschieben } }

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

    // MARK: Zeituhr

    private func liveCard(_ shift: Shift) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            ShiftStatusPill(paused: shift.isPaused, accent: Palette.link, onColor: false)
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
                        .font(.pt(17, .semibold)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                }
                .buttonStyle(PressStyle())
            } else {
                HStack(spacing: 12) {
                    Button { Haptics.firm(); Task { await state.shiftAction("pause", shift: shift) } } label: {
                        Label(T("Pause"), systemImage: "pause.fill")
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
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
                        .frame(maxWidth: .infinity, minHeight: 46).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(22)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous).fill(Palette.surface)
                .overlay { LiveEdge(radius: Metrics.cardRadius, paused: shift.isPaused) }
        }
    }

    /// Die Starttaste steht frei, ohne Kasten und ohne „Noch nicht gestartet": das sagt die Taste selbst (Stefan, 26.12.2026, 10:19).
    @ViewBuilder private var startCard: some View {
        if active != nil {
            Text(T("Du hast bereits eine laufende Schicht.")).font(Typo.body).foregroundStyle(Palette.soft)
        } else {
            Button {
                Haptics.firm()
                // Die Frage nach Start und Live-Standort stellt „Heute".
                if let siteName, !siteName.isEmpty { dismiss(); state.startHere(siteName) } else { Task { await state.startShift(label: siteName) } }
            } label: {
                // Dieselbe Taste wie auf „Heute": Graublau, nicht die Farbe des Objekts (Stefan, 26.12.2026, 06:39).
                Label(T("Schicht starten"), systemImage: "play.fill")
                    .font(.pt(17, .semibold)).foregroundStyle(Palette.startGlyph)
                    .frame(maxWidth: .infinity, minHeight: 50).background(Palette.action, in: Capsule())
            }
            .buttonStyle(PressStyle())
            .disabled(state.busyShift)
        }
    }

    // MARK: Ort

    private func toSite(_ s: JobSite) -> some View {
        NavigationLink {
            ObjectDetailView(row: ObjectRow(id: s.name, name: s.name, address: s.addressLine, imageUrl: SiteIconStore.shared.photos[s.name.lowercased()]))
        } label: {
            HStack(spacing: 10) {
                Image("i3d-objekte").resizable().scaledToFit().frame(width: 27, height: 27)
                Text(T("Zum Objekt")).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 8)
                RowArrow()
            }
            .padding(.horizontal, 20).frame(minHeight: 52)
            .cardGround(22).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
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
                        Text(Fmt.duration(ms: shift.netMs())).font(Typo.body).foregroundStyle(Palette.ink)
                    }
                }
                NavigationLink { TimesheetView() } label: {
                    HStack(spacing: 4) {
                        Text(T("Ganzer Stundenzettel"))
                    }
                    .font(Typo.strong).foregroundStyle(Palette.ink)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: Aufgaben am Objekt

    private var tasksCard: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            SectionTitle(text: T("Aufgaben"))
            Card(padding: 18) {
                VStack(alignment: .leading, spacing: 16) {
                    ForEach(tasksHere) { task in TaskRowView(task: task, hideSite: true) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}
