import SwiftUI
import MapKit

/// „Heute" für alle Rollen — Dashboard 2.0 wie die Web-App (Stefan,
/// 14.12.2026): Begrüßung fett + grau, Schnellzugriff mit 3D-Zeichen,
/// Schicht-Karte in Kupfer, Aufgaben mit Ring, für die Leitung das Team
/// live. Reihenfolge wie im Web (AGENTS.md).
struct HomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var selectedSite: String?
    @State private var showLocationIntro = false
    @State private var confirmEnd = false
    @State private var pickSite = false
    @State private var overview: [OverviewMember] = []
    @State private var serverGreeting = ""
    /// Projekt-Filter wie im Web (Stefan, 14.12.2026): leer = alle Projekte.
    @AppStorage("schifta.activeSite") private var activeSite: String = ""
    @State private var route: HomeRoute?
    @State private var shiftTarget: ShiftTarget?

    private func inSite(_ name: String?) -> Bool {
        activeSite.isEmpty || (name ?? "").trimmingCharacters(in: .whitespaces).caseInsensitiveCompare(activeSite) == .orderedSame
    }

    private var todayKey: String { Fmt.dayKey(Date()) }

    private var todayPlan: [ScheduleEntry] {
        state.schedule.filter { $0.date == todayKey && inSite($0.label ?? $0.title) }
    }

    private var todayShifts: [Shift] {
        state.shifts
            .filter { shift in
                guard shift.isDone, let start = shift.startDate else { return false }
                return Calendar.current.isDateInToday(start)
            }
            .sorted { $0.startAt < $1.startAt }
    }

    /// Heute fällige und überfällige Aufgaben im gewählten Projekt.
    private var dueTasks: [SchiftaTask] {
        let raw = state.tasks.filter { ($0.date ?? "") <= todayKey && inSite($0.siteName) }
        // Wiederkehrende Aufgaben (gleicher Titel, Objekt, Person) nur einmal zeigen: die neueste.
        func key(_ t: SchiftaTask) -> String { [(t.title ?? "").lowercased(), (t.siteName ?? "").lowercased(), (t.forEmail ?? "").lowercased()].joined(separator: "|") }
        var newest: [String: SchiftaTask] = [:]
        for t in raw {
            let k = key(t)
            if let have = newest[k], (have.date ?? "") >= (t.date ?? "") { continue }
            newest[k] = t
        }
        return raw.filter { newest[key($0)]?.id == $0.id }
    }
    private var openTasks: [SchiftaTask] { dueTasks.filter { !$0.isComplete } }

    private var isLead: Bool { state.lens == .admin }

    /// Objekt für „Vor Ort": gewähltes Projekt, sonst das der heutigen Aufgabe bzw. des heutigen Einsatzes.
    private var briefingSite: String? {
        if !activeSite.isEmpty { return activeSite }
        if let t = dueTasks.compactMap({ $0.siteName }).first(where: { !$0.isEmpty }) { return t }
        return todayPlan.compactMap { $0.label }.first(where: { !$0.isEmpty })
    }

    private var todayEntriesEmpty: Bool {
        let key = Fmt.dayKey(Date())
        return !state.schedule.contains { $0.date == key }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    VStack(alignment: .leading, spacing: 0) {
                        greeting
                        NewsStrip()
                    }

                    if isLead { FirstStepsCard() }

                    if state.lens != .client {
                        TodayContainer(
                            isLead: isLead,
                            overview: overview,
                            selectedSite: $selectedSite,
                            onStart: startTapped,
                            onPause: { act("pause") },
                            onResume: { act("resume") },
                            onEnd: { confirmEnd = true },
                            onOpen: { shiftTarget = $0 }
                        )
                        .padding(.horizontal, -10)
                    } else {
                        ShiftCard(
                            shift: state.activeShift,
                            next: isLead ? nil : state.nextShiftEntries.first,
                            more: 0,
                            sites: state.sites,
                            selectedSite: $selectedSite,
                            busy: state.busyShift,
                            onStart: startTapped,
                            onPause: { act("pause") },
                            onResume: { act("resume") },
                            onEnd: { confirmEnd = true }
                        )
                        .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                        .onTapGesture {
                            if state.activeShift != nil { shiftTarget = .active }
                            else if let e = state.nextShiftEntries.first { shiftTarget = .entry(e) }
                            else { shiftTarget = .idle }
                        }
                    }

                    // Reihenfolge (Stefan, 15.12.2026): Heute, Aufgaben, Schnellzugriff, Team.
                    TasksCard(due: dueTasks, open: openTasks, isLead: isLead)

                    if state.lens != .client {
                        VStack(alignment: .leading, spacing: 14) {
                            Text(T("Schnellzugriff")).font(.system(size: 28, weight: .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                            QuickAccessStrip(isLead: isLead)
                        }
                        .padding(.top, 10)
                    }
                    if isLead && !overview.isEmpty { TeamCard(members: overview).padding(.top, 10) }

                    if !isLead { PointsChip() }

                    HomeObjectsSection()

                    if !isLead, let briefSite = briefingSite {
                        SiteBriefingCard(site: briefSite)
                    }

                    if !isLead { EmployerCard() }

                    if isLead && !todayPlan.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            SectionTitle(text: T("Heute geplant"))
                            ForEach(todayPlan) { entry in
                                PlanCard(entry: entry)
                            }
                        }
                    }

                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 6)
                .padding(.bottom, 32)
            }
            .avenPullAtEnd(state.lens != .client)
            .pageBackground()
            .refreshable {
                await state.refreshAll()
                await loadOverview()
            }
            .toolbar {
                MenuToolbar()
                if !AppConfig.useSidebar { AvatarToolbar() }
                PlusToolbar()
            }
            .onChange(of: state.homeRoute) { _, r in
                if let r { route = r; state.homeRoute = nil }
            }
            .navigationDestination(item: $route) { r in
                switch r {
                case .tasks: TasksView(embedded: true)
                case .plan: PlanView(embedded: true)
                case .hours: TimesheetView()
                case .inbox: InboxView()
                case .sites: SitesView(embedded: true)
                case .team: LiveView(embedded: true)
                case .absences: AbsencesView()
                case .earnings: EarningsView()
                case .keys: KeysView()
                }
            }
            .task {
                await loadGreeting()
                await SiteIconStore.shared.load(state)
            }
            .task {
                if let cached = state.api.cached(AdminOverview.self, key: "overview") {
                    overview = cached.members?.items ?? []
                }
                await loadOverview()
                // Solange die Seite sichtbar ist: alle 20 Sekunden den Stand holen.
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 20_000_000_000)
                    if Task.isCancelled { break }
                    await state.refreshShifts()
                    await state.refreshTasks()
                    await loadOverview()
                }
            }
        }
        .sheet(item: $shiftTarget) { target in ShiftDetailSheet(target: target) }
        .sheet(isPresented: $showLocationIntro) {
            LocationIntroSheet {
                showLocationIntro = false
                Task {
                    await state.location.requestAuthorization()
                    await state.startShift(label: selectedSite)
                }
            }
        }
        .sheet(isPresented: $pickSite) {
            SitePickSheet { name in
                selectedSite = name
                pickSite = false
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { startTapped() }
            }
            .presentationDetents([.medium, .large]).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
        .alert(T("Schicht beenden?"), isPresented: $confirmEnd) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Beenden"), role: .destructive) { act("stop") }
        } message: {
            Text(T("Deine Zeit wird gespeichert und an die Leitung gemeldet."))
        }
    }

    /// „👋 Hallo Kerstin. 3 offen, du packst das." — fett + grau im selben Satz.
    private var greeting: some View {
        let name = state.firstName
        var strong = name.isEmpty ? T("Hallo.") : T("Hallo %@.", name)
        var soft: String = openTasks.isEmpty
            ? T("Heute ist alles erledigt.")
            : (openTasks.count == 1 ? T("1 offen, du packst das.") : T("%d offen, du packst das.", openTasks.count))
        if !serverGreeting.isEmpty {
            if let comma = serverGreeting.firstIndex(of: ",") {
                strong = String(serverGreeting[..<comma]) + ","
                soft = String(serverGreeting[serverGreeting.index(after: comma)...]).trimmingCharacters(in: .whitespaces)
            } else { strong = serverGreeting; soft = "" }
        }
        return (Text(Image(systemName: "hand.wave.fill")).foregroundStyle(Palette.sun) + Text(" ") + Text(strong).foregroundStyle(Palette.ink) + Text(" " + soft).foregroundStyle(Palette.soft))
            .font(.system(size: 30, weight: .heavy))
            .tracking(-0.8)
            .lineSpacing(-2)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, 0)
    }

    private func loadGreeting() async {
        struct G: Decodable { var text: String? }
        let last = UserDefaults.standard.string(forKey: "schifta.lastGreeting") ?? ""
        if let g: G = try? await state.api.get("api/greeting", query: last.isEmpty ? [:] : ["last": last]), let t = g.text, !t.isEmpty {
            withAnimation(.schifta) { serverGreeting = t }
            UserDefaults.standard.set(t, forKey: "schifta.lastGreeting")
        }
    }

    private func loadOverview() async {
        guard isLead else { return }
        if let res: AdminOverview = try? await state.api.get("api/admin/overview", cacheKey: "overview") {
            overview = res.members?.items ?? []
        }
    }

    /// Start: beim ersten Mal erst erklären, dann fragt das System nach dem Standort.
    private func startTapped() {
        // Ohne Objekt keine Schicht „ins Blaue": erst fragen, wo gearbeitet wird.
        if (selectedSite ?? "").isEmpty && !state.sites.isEmpty {
            pickSite = true
            return
        }
        if state.location.isUndecided {
            showLocationIntro = true
        } else {
            Task { await state.startShift(label: selectedSite) }
        }
    }

    private func act(_ action: String) {
        guard let shift = state.activeShift else { return }
        Task { await state.shiftAction(action, shift: shift) }
    }
}

// MARK: - Schnellzugriff

/// Leiste mit 3D-Zeichen wie im Web: der schnelle Weg in die Bereiche.
struct QuickStrip: View {
    let isLead: Bool

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 4) {
                item("i3d-aufgaben", T("Aufgaben")) { TasksView(embedded: true) }
                item("i3d-kalender", T("Plan")) { PlanView(embedded: true) }
                item("i3d-sanduhr", T("Stunden")) { TimesheetView() }
                item("i3d-glocke", T("Eingang")) { InboxView() }
                if isLead {
                    item("i3d-objekte", T("Objekte")) { SitesView(embedded: true) }
                    item("i3d-team", T("Team")) { LiveView(embedded: true) }
                }
            }
            .padding(.horizontal, Metrics.pagePadding - 6)
        }
    }

    private func item<D: View>(_ image: String, _ title: String, @ViewBuilder destination: @escaping () -> D) -> some View {
        NavigationLink {
            destination()
        } label: {
            VStack(spacing: 6) {
                Image(image)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 44, height: 44)
                Text(title)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Palette.soft)
                    .lineLimit(1)
            }
            .frame(minWidth: 72)
            .padding(.vertical, 6)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

// MARK: - Aufgaben-Karte

/// Ring mit erledigt/gesamt, Satz fett + grau, die nächsten offenen
/// Aufgaben zum Antippen, „Alle Aufgaben".
struct TasksCard: View {
    let due: [SchiftaTask]
    let open: [SchiftaTask]
    let isLead: Bool

    private var done: Int { due.count - open.count }
    private var frac: Double { due.isEmpty ? 0 : Double(done) / Double(due.count) }

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(T("Aufgaben"))
                    .font(.system(size: 28, weight: .heavy))
                    .tracking(-0.7)
                    .foregroundStyle(Palette.ink)
                Text(due.isEmpty ? "0" : "\(done)/\(due.count)")
                    .font(.system(size: 20, weight: .bold))
                    .monospacedDigit()
                    .foregroundStyle(Palette.faint)
                Spacer(minLength: 0)
            }
            if open.isEmpty {
                Text(due.isEmpty ? T("Heute steht nichts an.") : T("Alles erledigt."))
                    .font(Typo.body).foregroundStyle(Palette.soft)
            }
            ForEach(open.prefix(5)) { task in
                TaskRowView(task: task)
                    .transition(.asymmetric(insertion: .opacity, removal: .move(edge: .bottom).combined(with: .opacity)))
            }
            // Erledigtes bleibt sichtbar (Stefan, 15.12.2026): durchgestrichen unter „Heute erledigt".
            let finished = due.filter { $0.isComplete }
            if !finished.isEmpty {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill").foregroundStyle(Palette.live)
                    Text(T("Heute erledigt")).font(.system(size: 17, weight: .heavy)).foregroundStyle(Palette.soft)
                    Text("\(finished.count)").font(.system(size: 15, weight: .heavy)).foregroundStyle(Palette.faint)
                }
                .padding(.top, 4)
                ForEach(finished.prefix(5)) { task in
                    TaskRowView(task: task)
                        .opacity(0.85)
                        .transition(.asymmetric(insertion: .move(edge: .top).combined(with: .opacity).combined(with: .scale(scale: 0.96)), removal: .opacity))
                }
            }
            NavigationLink {
                TasksView(embedded: true)
            } label: {
                HStack(spacing: 4) {
                    Text(T("Alle Aufgaben"))
                    Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold))
                }
                .font(Typo.strong)
                .foregroundStyle(Palette.ink)
            }
            .buttonStyle(PressStyle())
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.8), value: due.map { $0.isComplete })
    }
}

// MARK: - Team live (Leitung)

struct TeamCard: View {
    let members: [OverviewMember]
    @State private var appeared = false
    private var live: [OverviewMember] { members.filter { $0.active != nil } }

    var body: some View {
        NavigationLink {
            LiveView(embedded: true)
        } label: {
            // Überschrift steht draußen wie bei „Aufgaben"; im Container nur die Leute.
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline) {
                    Text(T("Team"))
                        .font(.system(size: 28, weight: .heavy)).tracking(-0.7)
                        .foregroundStyle(Palette.ink)
                    Spacer()
                    HStack(spacing: 6) {
                        StatusDot(color: live.isEmpty ? Palette.faint : Palette.live, size: 8)
                        Text(live.isEmpty ? T("Niemand live") : T("%d von %d live", live.count, members.count))
                            .font(.system(size: 14, weight: .bold))
                            .foregroundStyle(live.isEmpty ? Palette.soft : Palette.live)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background((live.isEmpty ? Palette.fill : Palette.live.opacity(0.12)), in: Capsule())
                }
                Card(padding: 16) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 14) {
                            ForEach(Array(members.sorted { ($0.active != nil ? 0 : 1) < ($1.active != nil ? 0 : 1) }.enumerated()), id: \.element.id) { i, m in
                                VStack(spacing: 6) {
                                    Avatar(name: m.displayName, size: 54, email: m.email)
                                        .overlay(Circle().strokeBorder(m.active != nil ? Palette.live : .clear, lineWidth: 2.5).padding(-3))
                                        .shadow(color: .black.opacity(appeared ? 0.08 : 0), radius: 8, y: 4)
                                    Text(m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName)
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(Palette.soft)
                                        .lineLimit(1)
                                        .opacity(appeared ? 1 : 0)
                                }
                                .frame(width: 66)
                                // Wie auf der Website: erst alle gestapelt links, dann fahren sie nacheinander auseinander.
                                .offset(x: appeared ? 0 : -CGFloat(i) * 80, y: appeared ? 0 : 6)
                                .scaleEffect(appeared ? 1 : 0.55)
                                .opacity(appeared ? 1 : 0)
                                .animation(.spring(response: 0.55, dampingFraction: 0.72).delay(Double(i) * 0.07), value: appeared)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
        }
        .buttonStyle(PressStyle())
        .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { appeared = true } }
        .onDisappear { appeared = false }
    }
}

// MARK: - Schicht-Karte

struct ShiftCard: View {
    let shift: Shift?
    var next: ScheduleEntry? = nil
    var more: Int = 0
    /// Nur für die Leitung gefüllt: daraus zeigt die Karte, wer gerade vor Ort arbeitet.
    var overview: [OverviewMember] = []
    let sites: [JobSite]
    @Binding var selectedSite: String?
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @State private var showPlaces = false
    let busy: Bool
    let onStart: () -> Void
    let onPause: () -> Void
    let onResume: () -> Void
    let onEnd: () -> Void

    @ScaledMetric(relativeTo: .largeTitle) private var timerSize: CGFloat = 54
    @ObservedObject private var siteColors = SiteIconStore.shared

    /// Farbe des Objekts (Stefan, 15.12.2026): die Karte nimmt die Objektfarbe an.
    private func tint(_ name: String?) -> Color {
        guard let n = name, !n.isEmpty else { return Color(hex: 0xC2581F) }
        return siteColors.color(for: n)
    }

    var body: some View {
        Group {
            if let shift {
                running(shift)
                    .padding(22)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background {
                        LiveGlow(paused: shift.isPaused)
                            .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    }
                    .background(
                        CardWave(color: tint(shift.label), calm: shift.isPaused),
                        in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    )
                    .shadow(color: tint(shift.label).opacity(0.3), radius: 22, y: 14)
            } else {
                idle
                    .padding(24)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background {
                        LiveGlow(paused: true)
                            .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    }
                    .background(
                        CardWave(color: tint(next?.label ?? next?.title ?? selectedSite), calm: false),
                        in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    )
                    .shadow(color: tint(next?.label ?? next?.title ?? selectedSite).opacity(0.32), radius: 22, y: 14)
            }
        }
        .animation(.schifta, value: shift?.status)
    }

    /// Bereit-Zustand wie im Web: Chip „Bereit", Titel links, runde
    /// Start-Taste rechts, darunter die Objekte zum Antippen.
    private var idle: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 7) {
                        Circle().fill(Color.white).frame(width: 7, height: 7)
                        Text(next.map { nextChip($0) } ?? T("Bereit"))
                            .font(.system(size: 14, weight: .heavy))
                            .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, 11)
                    .padding(.vertical, 6)
                    .background(Color.white.opacity(0.2), in: Capsule())
                    Text(next.map { $0.label ?? $0.title ?? T("Einsatz") } ?? T("Bereit für die Schicht"))
                        .font(.system(size: 28, weight: .heavy))
                        .tracking(-0.7)
                        .foregroundStyle(.white)
                        .fixedSize(horizontal: false, vertical: true)
                    if let next, let line = state.site(forEntry: next)?.addressLine {
                        Button { routeTo(state.site(forEntry: next)) } label: {
                            Label(line, systemImage: "arrow.triangle.turn.up.right.diamond.fill")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(.white.opacity(0.92))
                                .multilineTextAlignment(.leading)
                        }
                        .buttonStyle(.plain)
                    } else if let selectedSite {
                        Label(selectedSite, systemImage: "mappin.and.ellipse")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(.white.opacity(0.85))
                            .lineLimit(1)
                    }
                    if more > 0 {
                        Text(T("+ %d weitere heute", more)).font(.system(size: 13, weight: .bold)).foregroundStyle(.white.opacity(0.75))
                    }
                }
                Spacer(minLength: 0)
                Button(action: onStart) {
                    ZStack {
                        Circle().fill(Color.white)
                            .shadow(color: Color(hex: 0x5A1E06).opacity(0.4), radius: 16, y: 10)
                        if busy {
                            ProgressView().tint(Color(hex: 0xC2581F))
                        } else {
                            Image(systemName: "play.fill")
                                .font(.system(size: 30, weight: .bold))
                                .foregroundStyle(Color(hex: 0xC2581F))
                                .offset(x: 2)
                        }
                    }
                    .frame(width: 84, height: 84)
                }
                .buttonStyle(PressStyle())
                .disabled(busy)
                .accessibilityLabel(T("Schicht starten"))
            }

            if let here = next?.label ?? next?.title ?? selectedSite {
                OnSiteCrew(site: here, overview: overview, own: nil)
            }

            if !sites.isEmpty || true {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Button { showPlaces = true } label: {
                            Label(T("Ort suchen"), systemImage: "magnifyingglass")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .background(Color.white.opacity(0.18), in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                        ForEach(sites.filter { s in
                            guard let next else { return true }
                            let n = (next.label ?? next.title ?? "").lowercased()
                            return s.name.lowercased() != n && s.name != state.site(forEntry: next)?.name
                        }) { site in
                            let isSelected = selectedSite == site.name
                            Button {
                                withAnimation(.schifta) { selectedSite = isSelected ? nil : site.name }
                            } label: {
                                Text(site.name)
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundStyle(isSelected ? Color(hex: 0xA3441A) : .white)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 10)
                                    .background(isSelected ? Color.white : Color.white.opacity(0.18), in: Capsule())
                            }
                            .buttonStyle(PressStyle())
                            .accessibilityAddTraits(isSelected ? .isSelected : [])
                        }
                    }
                    .padding(.horizontal, 24)
                }
                .padding(.horizontal, -24)
                .accessibilityLabel(T("Objekt wählen"))
            }
        }
        .sheet(isPresented: $showPlaces) {
            PlacePickerSheet { picked in withAnimation(.schifta) { selectedSite = picked } }
        }
    }

    private func nextChip(_ e: ScheduleEntry) -> String {
        let range = e.timeRange.isEmpty ? "" : " · " + e.timeRange
        let today = Fmt.dayKey(Date())
        if e.date == today { return e.timeRange.isEmpty ? T("Bereit") : e.timeRange }
        if let d = Fmt.date(fromDayKey: e.date) { return Fmt.dayShort(d) + range }
        return T("Bereit")
    }

    private func routeTo(_ site: JobSite?) {
        guard let site else { return }
        var comps = URLComponents(string: "https://maps.apple.com/")
        if let lat = site.lat, let lng = site.lng {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: "\(lat),\(lng)"), URLQueryItem(name: "dirflg", value: "d")]
        } else if let line = site.addressLine {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: line), URLQueryItem(name: "dirflg", value: "d")]
        }
        if let url = comps?.url { openURL(url) }
    }

    /// Laufende Schicht (Stefan, 15.12.2026): Objekt groß mit Icon oben, Status-Pille,
    /// Arbeitszeit groß. In der Pause wird die Karte dunkel, die Arbeitszeit steht
    /// sichtbar still und ein eigener Pausen-Block zählt mit — man sieht es sofort.
    private func running(_ shift: Shift) -> some View {
        let site = shift.label ?? ""
        let paused = shift.isPaused
        let accent = tint(shift.label)
        return VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .center, spacing: 12) {
                if !site.isEmpty { SitePhotoBadge(name: site, size: 46, onColor: true) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(site.isEmpty ? T("Schicht") : site)
                        .font(.system(size: 24, weight: .heavy)).tracking(-0.5)
                        .foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                    Text(T("seit %@ Uhr", Fmt.time(iso: shift.startAt)))
                        .font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.72))
                }
                Spacer(minLength: 8)
                ShiftStatusPill(paused: paused, accent: accent)
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(paused ? T("Arbeitszeit · angehalten") : T("Arbeitszeit"))
                    .font(.system(size: 12.5, weight: .heavy)).textCase(.uppercase).tracking(0.4)
                    .foregroundStyle(.white.opacity(0.6))
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    Text(Fmt.clock(ms: shift.netMs(now: context.date)))
                        .font(.system(size: timerSize, weight: .heavy))
                        .monospacedDigit()
                        .foregroundStyle(.white.opacity(paused ? 0.42 : 1))
                        .minimumScaleFactor(0.6)
                        .lineLimit(1)
                        .contentTransition(.numericText())
                        .accessibilityLabel(T("Arbeitszeit %@", Fmt.duration(ms: shift.netMs(now: context.date))))
                }
            }

            if paused, let since = shift.openBreakStart {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    HStack(spacing: 14) {
                        Image(systemName: "cup.and.saucer.fill").font(.system(size: 19, weight: .bold)).foregroundStyle(accent)
                            .frame(width: 44, height: 44).background(Color.white, in: Circle())
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Pause seit %@ Uhr", Fmt.time(since))).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.75))
                            Text(Fmt.clock(ms: max(0, context.date.timeIntervalSince(since) * 1000)))
                                .font(.system(size: 28, weight: .heavy)).monospacedDigit().foregroundStyle(.white)
                                .contentTransition(.numericText())
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(14)
                    .background(Color.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Color.white.opacity(0.35), lineWidth: 1))
                }
            }

            if !paused && shift.breakMs() >= 60_000 {
                Label(T("Pause bisher %@", Fmt.duration(ms: shift.breakMs())), systemImage: "cup.and.saucer.fill")
                    .font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.8))
            }

            OnSiteCrew(site: site, overview: overview, own: shift)

            ShiftMapPreview(site: sites.first { $0.name.lowercased() == site.lowercased() })

            if paused {
                Button(action: onResume) {
                    HStack(spacing: 12) {
                        Image(systemName: "play.fill").font(.system(size: 20, weight: .bold))
                        Text(T("Weiterarbeiten")).font(.system(size: 20, weight: .heavy))
                    }
                    .foregroundStyle(accent)
                    .frame(maxWidth: .infinity, minHeight: 62)
                    .background(Color.white, in: Capsule())
                }
                .buttonStyle(PressStyle())
                Button(action: onEnd) {
                    Text(T("Schicht beenden")).font(Typo.strong).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Color.white.opacity(0.14), in: Capsule())
                }
                .buttonStyle(PressStyle())
            } else {
                HStack(spacing: 12) {
                    Button(action: onPause) {
                        Label(T("Pause"), systemImage: "pause.fill")
                            .font(Typo.strong)
                            .foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 56)
                            .background(Color.white.opacity(0.2), in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    Button(action: onEnd) {
                        Group {
                            if busy { ProgressView().tint(accent) } else { Text(T("Beenden")) }
                        }
                        .font(Typo.strong)
                        .foregroundStyle(accent)
                        .frame(maxWidth: .infinity, minHeight: 56)
                        .background(Color.white, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    .disabled(busy)
                }
            }
        }
        .animation(.schifta, value: paused)
    }

    private func fact(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(value).font(.system(size: 17, weight: .heavy)).monospacedDigit().foregroundStyle(.white).lineLimit(1)
            Text(label).font(.system(size: 12, weight: .semibold)).foregroundStyle(.white.opacity(0.65))
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

/// Wer gerade am Objekt arbeitet, als Profilbilder auf der Heute-Karte (nur Leitung).
/// Die eigene Schicht kommt direkt aus dem App-Stand, das Team aus der Übersicht (alle 20 s).
struct OnSiteCrew: View {
    @EnvironmentObject private var state: AppState
    let site: String
    let overview: [OverviewMember]
    let own: Shift?

    private struct Person: Identifiable, Equatable {
        let id: String
        let name: String
        let label: String
        let paused: Bool
    }

    private var people: [Person] {
        guard !overview.isEmpty, !site.isEmpty else { return [] }
        let key = site.lowercased()
        let me = state.me?.email.lowercased()
        var list: [Person] = []
        if let own, let me {
            let name = overview.first { $0.id == me }?.displayName ?? state.firstName
            list.append(Person(id: me, name: name, label: T("Du"), paused: own.isPaused))
        }
        for m in overview where m.id != me {
            guard let a = m.active, (a.label ?? "").lowercased() == key || (a.site?.name ?? "").lowercased() == key else { continue }
            let first = m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName
            list.append(Person(id: m.id, name: m.displayName, label: first, paused: a.status == "paused"))
        }
        return list
    }

    var body: some View {
        let all = people
        if !all.isEmpty {
            HStack(spacing: 12) {
                HStack(spacing: -10) {
                    ForEach(all.prefix(4)) { p in
                        Avatar(name: p.name, size: 38, email: p.id)
                            .overlay(Circle().strokeBorder(.white, lineWidth: 2))
                            .opacity(p.paused ? 0.6 : 1)
                            .transition(.scale.combined(with: .opacity))
                    }
                    if all.count > 4 {
                        Text(verbatim: "+\(all.count - 4)").font(.system(size: 14, weight: .heavy)).foregroundStyle(Palette.ink)
                            .frame(width: 38, height: 38).background(Palette.surface, in: Circle())
                            .overlay(Circle().strokeBorder(.white, lineWidth: 2))
                    }
                }
                Text(T("Vor Ort: %@", all.map { $0.paused ? T("%@ (Pause)", $0.label) : $0.label }.joined(separator: ", ")))
                    .font(.system(size: 15, weight: .bold)).foregroundStyle(.white)
                    .lineLimit(2)
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            .animation(.schifta, value: all)
        }
    }
}

/// „Läuft" als ruhig schwingende Balken statt Punkt: man sieht sofort, dass die Zeit läuft.
struct LiveBars: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var color: Color = .white
    var height: CGFloat = 14

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: reduceMotion)) { context in
            let t = context.date.timeIntervalSinceReferenceDate
            HStack(spacing: height * 0.18) {
                ForEach(0..<4, id: \.self) { i in
                    Capsule().fill(color).frame(width: height * 0.2, height: bar(i, t))
                }
            }
            .frame(height: height)
        }
        .accessibilityHidden(true)
    }

    private func bar(_ i: Int, _ t: Double) -> CGFloat {
        guard !reduceMotion else { return height * 0.7 }
        let speed: Double = i.isMultiple(of: 2) ? 2.6 : 3.5
        let wave: Double = 0.5 + 0.5 * sin(t * speed + Double(i) * 1.3)
        return height * CGFloat(0.35 + 0.65 * wave)
    }
}

/// Status-Pille der Schicht, auf der farbigen Karte und im Schicht-Blatt gleich.
struct ShiftStatusPill: View {
    let paused: Bool
    /// Objektfarbe; auf der Karte eingelassen in derselben Farbe, im Blatt Farbe auf hell.
    let accent: Color
    var onColor = true

    private var ink: Color { onColor ? accent.mix(with: .white, by: 0.72) : accent }

    var body: some View {
        HStack(spacing: 7) {
            if paused { Image(systemName: "pause.fill").font(.system(size: 12, weight: .heavy)) }
            else { LiveBars(color: ink, height: 13) }
            Text(paused ? T("Pause") : T("Läuft")).font(.system(size: 14, weight: .heavy)).contentTransition(.opacity)
        }
        .foregroundStyle(ink)
        .padding(.horizontal, 13).padding(.vertical, 8)
        .background {
            if onColor {
                // Wie in die Karte eingedrückt: dunklere Objektfarbe mit Innenschatten, unten ein Lichtrand.
                Capsule()
                    .fill(accent.mix(with: .black, by: 0.22).shadow(.inner(color: .black.opacity(0.38), radius: 3, x: 0, y: 2)))
                    .overlay(Capsule().stroke(LinearGradient(colors: [.clear, .white.opacity(0.22)], startPoint: .top, endPoint: .bottom), lineWidth: 1))
            } else {
                Capsule().fill(accent.opacity(0.13))
            }
        }
        .animation(.schifta, value: paused)
    }
}

/// Ruhige Wellen über die ganze Karte (Stefan, 15.12.2026): drei weiche, helle
/// Bänder ziehen langsam durch. In der Pause noch langsamer; bei „Bewegung reduzieren" still.
struct LiveGlow: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var paused = false

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: reduceMotion)) { context in
            let t = context.date.timeIntervalSinceReferenceDate * (paused ? 0.35 : 1)
            Canvas { g, size in
                let layers: [(Double, Double, Double, Double, Double)] = [
                    // Höhe (Anteil), Amplitude, Wellenlänge, Tempo, Deckkraft
                    (0.30, 22, 1.25, 0.32, 0.10),
                    (0.52, 18, 0.95, -0.24, 0.07),
                    (0.74, 14, 1.6, 0.18, 0.06),
                ]
                for (base, amp, len, speed, alpha) in layers {
                    var p = Path()
                    let w = size.width, h = size.height
                    let y0 = h * base
                    p.move(to: CGPoint(x: 0, y: h))
                    var x: Double = 0
                    while x <= w + 8 {
                        let k = x / w * .pi * 2 / len
                        let y = y0 + amp * sin(k + t * speed) + amp * 0.35 * sin(k * 2.3 - t * speed * 1.4)
                        p.addLine(to: CGPoint(x: x, y: y))
                        x += 8
                    }
                    p.addLine(to: CGPoint(x: w, y: h))
                    p.closeSubpath()
                    g.fill(p, with: .linearGradient(Gradient(colors: [.white.opacity(alpha), .white.opacity(0)]),
                                                    startPoint: CGPoint(x: 0, y: y0 - amp), endPoint: CGPoint(x: 0, y: h)))
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

// MARK: - Standort-Erklärung

/// Erklärung vor der System-Frage: wozu, wann, und dass Ablehnen in Ordnung ist.
struct LocationIntroSheet: View {
    let onContinue: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Image(systemName: "location.fill")
                .font(.system(size: 34, weight: .bold))
                .foregroundStyle(Palette.primary)
                .padding(.top, 8)
            Text(T("Standort nur beim Start und Ende"))
                .font(Typo.title)
                .foregroundStyle(Palette.ink)
            Text(T("Schifta hält deinen Standort nur in dem Moment fest, in dem du eine Schicht startest oder beendest. So steht der Einsatzort bei deiner Arbeitszeit."))
                .font(Typo.body)
                .foregroundStyle(Palette.soft)
            Text(T("Dazwischen und im Hintergrund wird nichts geortet. Wenn du ablehnst, läuft deine Schicht trotzdem."))
                .font(Typo.body)
                .foregroundStyle(Palette.soft)
            Spacer(minLength: 12)
            PrimaryButton(title: T("Weiter"), action: onContinue)
        }
        .padding(.horizontal, Metrics.pagePadding)
        .padding(.top, 24)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .pageBackground()
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }
}

// MARK: - Karten für den Tag

struct PlanCard: View {
    let entry: ScheduleEntry
    /// Hinweis bei Überschneidung mit einem anderen Einsatz am selben Tag.
    var clash: String? = nil
    @State private var detail: ShiftTarget?

    var body: some View {
        content
            .contentShape(Rectangle())
            .onTapGesture { detail = .entry(entry) }
            .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
    }

    private var content: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 6) {
                Text(entry.timeRange.isEmpty ? T("Ohne Uhrzeit") : T("%@ Uhr", entry.timeRange))
                    .font(Typo.strong)
                    .foregroundStyle(Palette.primary)
                Text(entry.title ?? entry.label ?? T("Einsatz"))
                    .font(Typo.section)
                    .foregroundStyle(Palette.ink)
                if let label = entry.label, !label.isEmpty, label != entry.title {
                    Text(label)
                        .font(Typo.body)
                        .foregroundStyle(Palette.soft)
                }
                if let note = entry.note, !note.isEmpty {
                    Text(note)
                        .font(Typo.body)
                        .foregroundStyle(Palette.soft)
                }
                if let clash {
                    Label(clash, systemImage: "exclamationmark.circle.fill")
                        .font(Typo.small.weight(.bold))
                        .foregroundStyle(Palette.danger)
                        .padding(.top, 2)
                }
            }
        }
    }
}

struct ShiftRowCard: View {
    let shift: Shift
    /// Mit Tag davor („Mo., 15. Dez.“), für Listen über mehrere Tage.
    var showDay: Bool = false

    private var range: String {
        let start = Fmt.time(iso: shift.startAt)
        let end = Fmt.time(iso: shift.endAt)
        let times = T("%@ Uhr", end.isEmpty ? start : "\(start) – \(end)")
        if showDay, let date = shift.startDate { return Fmt.dayShort(date) + ", " + times }
        return times
    }

    var body: some View {
        Card(padding: 18) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(shift.label ?? T("Ohne Objekt"))
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                    Text(range)
                        .font(Typo.body)
                        .foregroundStyle(Palette.soft)
                    if shift.approval?.status == "freigegeben" {
                        Text(T("Freigegeben"))
                            .font(Typo.small.weight(.semibold))
                            .foregroundStyle(Palette.live)
                    } else if shift.approval?.status == "zurueck" {
                        Text(T("Zurückgegeben"))
                            .font(Typo.small.weight(.semibold))
                            .foregroundStyle(Palette.danger)
                    }
                }
                Spacer(minLength: 8)
                Text(Fmt.duration(ms: shift.netMs()))
                    .font(Typo.strong)
                    .foregroundStyle(Palette.ink)
            }
        }
    }
}


/// Hintergrund der Heute-Karte: Objektfarbe als ruhige Welle (Stefan, 15.12.2026).
/// In der Pause wird sie gedämpft, damit man es sofort sieht — ohne neue Farbe.
struct CardWave: ShapeStyle {
    let color: Color
    var calm: Bool = false
    func resolve(in environment: EnvironmentValues) -> some ShapeStyle {
        LinearGradient(
            stops: [
                .init(color: color.mix(with: .white, by: calm ? 0.05 : 0.14), location: 0),
                .init(color: color, location: 0.5),
                .init(color: color.mix(with: .black, by: calm ? 0.42 : 0.24), location: 1),
            ],
            startPoint: .topLeading, endPoint: .bottomTrailing
        )
    }
}


/// „Wo arbeitest du?" vor dem Start, wenn kein Objekt gewählt ist.
struct SitePickSheet: View {
    @EnvironmentObject private var state: AppState
    let pick: (String) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Wo arbeitest du?")).font(.system(size: 28, weight: .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                    Text(T("Wähle das Objekt, dann startet die Zeit.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
                .padding(.top, 26)
                VStack(spacing: 4) {
                    ForEach(state.sites) { s in
                        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); pick(s.name) } label: {
                            HStack(spacing: 14) {
                                SiteBadge(name: s.name, size: 46)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(s.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                    if let a = s.addressLine { Text(a).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                                }
                                Spacer(minLength: 8)
                                Image(systemName: "play.fill").font(.system(size: 13, weight: .heavy)).foregroundStyle(.white)
                                    .frame(width: 34, height: 34).background(SiteIconStore.shared.color(for: s.name), in: Circle())
                            }
                            .padding(.horizontal, 12).padding(.vertical, 10).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(6)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 30)
        }
        .pageBackground()
    }
}
