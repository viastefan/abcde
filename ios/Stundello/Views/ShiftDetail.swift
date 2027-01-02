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
    @State private var ending: Shift?
    @State private var assigning: ScheduleEntry?
    /// Eben zugewiesenes Objekt: das Blatt zeigt es sofort.
    @State private var assigned: String?
    @State private var askRemove = false
    /// Höhe des Inhalts: das Blatt eines Einsatzes ist genau so hoch wie nötig.
    @State private var fit: CGFloat = 560
    /// Eine Unterseite ist offen, dann gehört ihr die ganze Höhe.
    @State private var pushed = false
    @StateObject private var info = ShiftInfoModel()
    /// Eine beendete Schicht von heute, ganz aufgeschlagen (Plan, Lohn, Freigabe, Verlauf).
    @State private var worked: Shift?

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
        if let e = entry { return assigned ?? e.place(state.sites) }
        return active?.label
    }

    private var site: JobSite? {
        let name = (siteName ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard !name.isEmpty else { return nil }
        return state.sites.first { $0.name.lowercased() == name }
    }

    private var isLive: Bool {
        guard let active, !foreign else { return false }
        switch target {
        case .active: return true
        case .idle: return false
        case .entry(let e):
            let a = (active.label ?? "").lowercased(), b = (e.label ?? e.title ?? "").lowercased()
            return e.date == Fmt.dayKey(Date()) && (a.isEmpty || a == b)
        }
    }

    /// Starten nur heute und nur für sich selbst.
    /// Ist der Einsatz schon erledigt, startet eine Kraft ihn nicht noch einmal.
    private var canStart: Bool {
        !foreign && (entry == nil || entry?.date == Fmt.dayKey(Date())) && !info.gone && !(state.lens == .worker && info.info?.shift?.status == "done")
    }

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

    /// Was der Server an Aufgaben kennt und die App noch nicht geladen hat.
    private var serverTasks: [ShiftInfo.Job] {
        let known = Set(state.tasks.map(\.id))
        return (info.info?.tasks ?? []).filter { !known.contains($0.id) && !($0.title ?? "").isEmpty }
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
        if entry != nil { return T("Ohne Objekt") }
        return isLive ? T("Schicht läuft") : T("Heute")
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Aufbau (Stefan, 26.12.2026, 10:58: „sieht wirklich alles kacke aus"): oben in einer blauen Karte Objekt, Zeit und Tag,
                    // darunter die eine Taste, dann was man tun kann, der Weg, wer dabei ist und was hier zählt.
                    if let e = entry { entryHeader(e) } else { header }
                    if let e = entry { AusfallBanner(entry: e) }
                    if isLive, let active { liveCard(active) } else if canStart { startCard }
                    // Ist die Schicht zu diesem Einsatz beendet, steht hier ihr Stand: wartet, freigegeben oder zurückgegeben mit Grund.
                    // Die Leitung gibt sie genau hier frei oder schickt sie zurück (Stefan, 02.01.2027: „über das Schicht-Blatt freigeben").
                    if let e = entry, !isLive, (e.date ?? "") <= Fmt.dayKey(Date()) { ShiftApprovalBlock(entry: e, site: siteName ?? "") }
                    if !tasksHere.isEmpty || !serverTasks.isEmpty || (entry != nil && job != nil) { tasksCard }
                    if let e = detailEntry {
                        ShiftActionsBlock(entry: e, live: isLive, model: info, hasSite: !(siteName ?? "").isEmpty,
                                          assign: leads(e) && !state.sites.isEmpty ? { assigning = e } : nil,
                                          remove: leads(e) && foreign ? { askRemove = true } : nil)
                    }
                    if site != nil { ShiftMapPreview(site: site, showsDistance: true, onRoute: { if let site { route(site) } }) }
                    if let s = site { toSite(s) }
                    if let i = info.info { ShiftPeopleBlock(info: i) }
                    if let n = siteName, !n.isEmpty { FocusSection(site: n, quiet: true, day: entry?.date); RoomsSection(site: n, quiet: true, soft: true); OnSiteSection(site: n, quiet: true) }
                    if !foreign, !todayShifts.isEmpty, entry == nil || entry?.date == Fmt.dayKey(Date()) { timesheetCard }
                    if detailEntry == nil { EmployerCard() }
                    if let v = entry?.via, !v.isEmpty { ViaMark(via: v).padding(.horizontal, 4) }
                    if let note = entry?.note, !note.isEmpty {
                        Card(padding: 18) {
                            VStack(alignment: .leading, spacing: 6) {
                                label(T("Notiz"))
                                Text(note).font(Typo.body).foregroundStyle(Palette.ink).textMenu(note)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 6)
                .padding(.bottom, 40)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { fit = $0 }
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
            // Beim Einsatz sitzt das X in der Kopfkarte, sonst stünde darüber ein leerer Kopf (M29).
            .toolbar(entry != nil ? .hidden : .visible, for: .navigationBar)
            .task(id: detailEntry?.id) { if let e = detailEntry { await info.load(e) } }
            .locationBlockAlert(state)
            .centerPopup(item: $ending) { shift in
                EndShiftPopup(shift: shift) { reason in
                    Task { await state.shiftAction("stop", shift: shift, earlyReason: reason); dismiss() }
                }
                .environmentObject(state)
            }
            .sheet(item: $assigning) { e in
                AssignSiteSheet(entry: e, back: true) { name in
                    assigned = name
                    Task { await info.load(e) }
                }
                .environmentObject(state)
            }
            .sheet(item: $worked, onDismiss: { Task { await state.refreshShifts() } }) { s in TimesheetDaySheet(id: s.id).fittedSheet() }
            .alert(T("Einsatz löschen?"), isPresented: $askRemove) {
                Button(T("Abbrechen"), role: .cancel) {}
                Button(T("Löschen"), role: .destructive) { if let e = entry { Task { await remove(e) } } }
            } message: {
                Text(T("%@ bekommt eine Nachricht.", (info.info?.person?.name ?? T("Die Person")).components(separatedBy: " ").first ?? ""))
            }
        }
        .presentationDetents(pushed ? [.large] : entry != nil ? [.height(fit + Metrics.gripSpace), .large] : [.medium, .large])
        .schiftaSheet()
    }

    private func label(_ text: String) -> some View {
        Text(text).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
    }

    // MARK: Kopf

    /// Leitung und der Einsatz liegt nicht in der Vergangenheit: Objekt zuweisen und löschen.
    private func leads(_ e: ScheduleEntry) -> Bool { state.lens == .admin && (e.date ?? "") >= Fmt.dayKey(Date()) }

    private func remove(_ e: ScheduleEntry) async {
        do {
            _ = try await state.api.raw("POST", "api/admin/assign", body: ["kind": "schedule.delete", "forEmail": e.userEmail ?? "", "entryId": e.id])
            Haptics.notify(.success)
            await state.refreshSchedule()
            state.planTick += 1
            dismiss()
        } catch { info.error = state.handle(error) }
    }

    /// Alles, was die App selbst weiß, steht sofort da, auch wenn der Server den Einsatz nicht kennt (M30):
    /// Objekt mit Bild, Zeit groß, Person mit Gesicht.
    private func entryHeader(_ e: ScheduleEntry) -> some View {
        let mail = e.userEmail ?? state.me?.email ?? ""
        let member = state.company?.members?.items.first { $0.email.lowercased() == mail.lowercased() }
        let person = info.info?.person?.name ?? member?.displayName ?? (foreign ? nil : state.me?.name) ?? mail
        return VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 13) {
                if let n = siteName, !n.isEmpty { SitePhotoBadge(name: n, size: 64) }
                Text(title).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                // Kein X mehr in der Karte (Stefan, 02.01.2027: „das X kann weg beim Schicht-Container"): das Blatt zieht man herunter.
                Spacer(minLength: 0)
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(e.timeRange.isEmpty ? T("Ohne Uhrzeit") : e.timeRange)
                    .font(.pt(34, .heavy)).tracking(-1).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                if let day = dayLine {
                    Text([isLive ? "" : (e.isNow() ? T("Jetzt") : whenLine ?? ""), day].filter { !$0.isEmpty }.joined(separator: ", "))
                        .font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
            }
            HStack(spacing: 11) {
                Avatar(name: person, size: 40, email: mail, url: info.info?.person?.avatarUrl)
                Text(foreign ? person : T("Ich")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 0)
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(tone: (siteName ?? "").isEmpty ? nil : SiteIconStore.shared.color(for: siteName ?? ""), radius: 30) }
        .accessibilityElement(children: .contain)
    }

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
                if let crew = info.info?.crew, !crew.isEmpty {
                    HStack(spacing: -9) {
                        ForEach(crew.prefix(3)) { p in Avatar(name: p.name, size: 32, email: p.email, url: p.avatarUrl) }
                    }
                    .transition(.scale(scale: 0.6).combined(with: .opacity)).accessibilityHidden(true)
                }
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(tone: (siteName ?? "").isEmpty ? nil : SiteIconStore.shared.color(for: siteName ?? ""), radius: 30) }
        .accessibilityElement(children: .contain)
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
                .buttonStyle(PressStyle()).disabled(state.busyShift)
            } else {
                HStack(spacing: 12) {
                    Button { Haptics.firm(); Task { await state.shiftAction("pause", shift: shift) } } label: {
                        Label(T("Pause"), systemImage: "pause.fill")
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(state.busyShift)
                    Button { Haptics.firm(); ending = state.activeShift } label: {
                        Text(T("Beenden"))
                            .font(Typo.strong).foregroundStyle(Color.white)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.stop, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            if shift.isPaused {
                Button { Haptics.firm(); ending = state.activeShift } label: {
                    Text(T("Schicht beenden")).font(Typo.strong).foregroundStyle(Color.white)
                        .frame(maxWidth: .infinity, minHeight: 46).background(Palette.stop, in: Capsule())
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
        } else if let why = state.tooEarly(siteName) {
            Text(why).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        } else {
            Button {
                Haptics.firm()
                // Die Frage nach Start und Live-Standort stellt „Heute".
                if let siteName, !siteName.isEmpty { dismiss(); state.startHere(siteName) }
                else if !state.sites.isEmpty { dismiss(); state.pickSiteAsk = true }
                else { Task { await state.startShift(label: siteName) } }
            } label: {
                // Dieselbe Taste wie auf „Heute": Graublau, nicht die Farbe des Objekts (Stefan, 26.12.2026, 06:39).
                Label(T("Schicht starten"), systemImage: "play.fill")
                    .font(.pt(17, .semibold)).foregroundStyle(Palette.keyGlyph)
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
                .onAppear { pushed = true }.onDisappear { pushed = false }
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
                    // Jede Zeile ist antippbar und öffnet das Blatt der Schicht; bei beendeten steht der Stand der Freigabe dabei.
                    Button { Haptics.tap(); worked = shift } label: {
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(shift.label ?? T("Ohne Objekt")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                Text(Fmt.time(iso: shift.startAt) + " – " + (shift.endAt != nil ? Fmt.time(iso: shift.endAt) : T("läuft")))
                                    .font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 6)
                            VStack(alignment: .trailing, spacing: 4) {
                                Text(Fmt.duration(ms: shift.netMs())).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                                if shift.isDone { ApprovalTag(status: shift.approval?.status) }
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityHint(T("Zeigt alles zu dieser Schicht"))
                }
                NavigationLink { TimesheetView().onAppear { pushed = true }.onDisappear { pushed = false } } label: {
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
                    // Die Tätigkeit des Einsatzes (z. B. „Klos") gehört zu dem, was zu tun ist (L1).
                    if entry != nil, let job, !tasksHere.contains(where: { ($0.title ?? "").lowercased() == job.lowercased() }), !serverTasks.contains(where: { ($0.title ?? "").lowercased() == job.lowercased() }) {
                        Text(job).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    }
                    ForEach(tasksHere) { task in TaskRowView(task: task, hideSite: true) }
                    ForEach(serverTasks) { t in Text(t.title ?? "").font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}
