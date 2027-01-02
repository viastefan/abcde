import CoreLocation
import SwiftUI
import MapKit

/// „Heute" für alle Rollen — Dashboard 2.0 wie die Web-App (Stefan,
/// 14.12.2026): Begrüßung fett + grau, Schnellzugriff mit 3D-Zeichen,
/// Schicht-Karte in Kupfer, Aufgaben mit Ring, für die Leitung das Team
/// live. Reihenfolge wie im Web (AGENTS.md).
struct HomeView: View {
    @EnvironmentObject private var state: AppState
    /// Steht „2 offene Aufgaben" schon in der Tageskarte, entfällt der Abschnitt darunter.
    @State private var selectedSite: String?
    @State private var ending: Shift?
    @State private var confirmStart = false
    /// Die Antwort aus dem Start-Blatt: mit oder ohne Live-Standort.
    @State private var startWith: Bool?
    @State private var startAway: Double?
    @State private var pickSite = false
    /// Nur ein Objekt: „Ort ändern" öffnet dann dessen Adresse und Punkt statt einer Auswahl mit einem einzigen Eintrag.
    @State private var fixSite: SiteRecord?

    /// „Ort ändern" (Stefan, 31.12.2026, 05:16: „geht nicht"): Mit nur einem Objekt gab es nichts zu wählen. Die Leitung kommt jetzt zur
    /// Adresse und zum Punkt dieses Objekts, alle anderen bekommen einen Satz dazu.
    private func placeTapped() {
        if state.sites.count <= 1, state.activeShift == nil {
            if state.lens == .admin, let only = state.sites.first { fixSite = SiteRecord(name: only.name, address: only.address) }
            else { state.notice = T("Es gibt nur dieses eine Objekt.") }
            return
        }
        pickSite = true
    }
    /// Von Hand gewähltes Objekt: es startet heute außer Plan, auch wenn dort erst später ein Einsatz geplant ist.
    @State private var pickedByHand: String?
    @State private var overview: [OverviewMember] = []
    @State private var serverGreeting = ""
    @State private var greetingStamp = ""
    @Environment(\.scenePhase) private var scenePhase
    /// Projekt-Filter wie im Web (Stefan, 14.12.2026): leer = alle Projekte.
    @AppStorage("schifta.activeSite") private var activeSite: String = ""
    @State private var route: HomeRoute?
    /// Eigene Reihenfolge der Abschnitte (E3).
    @ObservedObject private var board = HomeBoard.shared
    /// Neues Konto, andere Sicht oder ein neuerer Stand vom Server: dann gilt eine andere Ordnung.
    private var boardKey: String {
        let home = state.me?.home
        return [state.me?.email ?? "", isLead ? "leitung" : "kraft", home?.leitung?.at ?? "", home?.kraft?.at ?? ""].joined(separator: "|")
    }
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
    private var openTasks: [SchiftaTask] { dueTasks.filter(\.needsWork) }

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
                ScrollViewReader { reader in
                // Ein Abschnitt ohne Inhalt nimmt keinen Platz und keinen Abstand, egal in welcher Reihenfolge (GapStack).
                GapStack() {
                    VStack(alignment: .leading, spacing: 0) {
                        greeting.padding(.top, 9)
                        NewsStrip()
                    }
                    .gapAfter(24)

                    // Fest oben, nicht verschiebbar: was auf eine Antwort wartet und wer fehlt.
                    // Möchte die eigene KI etwas eintragen, wartet es gleich hier.
                    if state.lens != .client { KiWishes(onlyWaiting: true).gapAfter(16) }
                    // Offene Unterschriften unter Anstellung und Vertrag (J3).
                    if state.lens == .worker { BeforeStartCard().gapAfter(16) }
                    // Wer fehlt (rot) oder sich abgemeldet hat (gelb), steht vor allem anderen (Stefan, 31.12.2026, 10:48).
                    if isLead { AusfallToday(overview: overview).gapAfter(16) }
                    // Wer früher anfangen möchte oder nicht am Objekt steht, wartet auf ein Ja (Stefan, 01.01.2027, 14:24).
                    if isLead { StartAsks().gapAfter(16) }

                    if state.lens == .client {
                        clientPage
                    } else {
                        // Eigene Reihenfolge (E3): anpinnen, verschieben, ausblenden, gemerkt je Konto (HomeBoard.swift).
                        let parts = board.shown(must: state.activeShift != nil || state.needsFirstSite)
                        ForEach(parts) { p in part(p, reader) }
                        if !state.sites.isEmpty { HomeEditKey() }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 6)
                // Unten genug Luft, damit das Letzte über Suche und Leiste hinaus hochgeschoben werden kann (Stefan, 26.12.2026, 07:52).
                .padding(.bottom, 150)
                #if DEBUG
                .task {
                    guard Szenen.schalter("-unten") else { return }
                    try? await Task.sleep(nanoseconds: 2_500_000_000)
                    reader.scrollTo("heute", anchor: .bottom)
                }
                #endif
                // Der Inhalt ist immer genau so breit wie die Seite: nie seitlich schiebbar (Stefan, 26.12.2026, 07:49).
                .containerRelativeFrame(.horizontal)
                }
            }
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            .avenPullAtEnd(state.lens != .client)
            .pageBackground()
            // Schwebt über Suche und Leiste; der Platz der Leiste liegt schon im Rand der Seite.
            .overlay(alignment: .bottom) { if state.lens != .client, !state.isFree { SetupDock().padding(.bottom, 112) } }
            .refreshable {
                await state.refreshAll()
                // Alles auf der Seite holt sich seinen Stand neu, auch Meldungen, Ausfälle und die Einträge der eigenen KI.
                state.livePulse += 1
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
            .onChange(of: state.livePulse) { _, _ in Task { await loadOverview() } }
            // Begrüßung passt immer zur Stunde und zur Schicht: neu bei Start, Pause, Ende und beim Zurückkommen.
            .task(id: "\(scenePhase == .active)|\(shiftStamp)") {
                if scenePhase == .active { await loadGreeting() }
            }
            .task {
                #if DEBUG
                if let w = Szenen.wahl { selectedSite = w }
                #endif
                await SiteIconStore.shared.load(state)
            }
            .task {
                if let cached = state.api.cached(AdminOverview.self, key: "overview") {
                    overview = cached.members?.items ?? []
                }
                await loadOverview()
                // Solange die Seite sichtbar ist: jede Minute den Stand holen. Vorher alle 20 Sekunden drei Anfragen,
                // 540 je Stunde bei offener App (Stefan, 30.12.2026, Vercel-Kosten). Eigene Aktionen laden sofort nach.
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 60_000_000_000)
                    if Task.isCancelled { break }
                    await state.refreshShifts()
                    await state.refreshTasks()
                    await loadOverview()
                }
            }
        }
        .onChange(of: boardKey, initial: true) { _, _ in board.use(state) }
        .sheet(isPresented: $board.editing) { HomeEditSheet().environmentObject(state).schiftaSheet() }
        .sheet(item: $shiftTarget) { target in ShiftDetailSheet(target: target) }
        .sheet(item: $fixSite) { rec in
            SiteEditorSheet(existing: rec, onDone: { Task { await state.refreshCompany() } }).modifier(SiteFitDetents()).schiftaSheet()
        }
        .sheet(isPresented: $pickSite) {
            SitePickSheet(changing: state.activeShift != nil, current: state.activeShift?.label) { name in
                pickSite = false
                if let shift = state.activeShift {
                    Task { await state.moveShift(shift, to: name) }
                    return
                }
                // Auswählen startet nichts: die Karte zeigt das Objekt, los geht es erst mit „Schicht starten".
                Haptics.select()
                pickedByHand = name
                withAnimation(.schifta) { selectedSite = name }
            }
            .presentationDetents([.medium, .large]).schiftaSheet()
        }
        .centerPopup(item: $ending) { shift in
            EndShiftPopup(shift: shift) { reason in
                Haptics.notify(.success)
                Task { await state.shiftAction("stop", shift: shift, earlyReason: reason) }
            }
            .environmentObject(state)
        }
        // Eine Frage für beides (Stefan, 26.12.2026, 23:42): startet die Schicht und klärt den Live-Standort, jedes Mal neu. Mit laufender
        // Uhr (31.12.2026, 18:20). Gestartet wird erst, wenn das Blatt zu ist: sonst verschluckt das System Hinweise wie „nicht am Objekt".
        .centerPopup(isPresented: $confirmStart, onDismiss: { if let live = startWith { startWith = nil; beginShift(live: live) } }) {
            StartPopup(site: selectedSite ?? "", away: startAway) { startWith = $0 }.environmentObject(state)
        }
        .onChange(of: state.startAsk, initial: true) { _, name in
            guard let name else { return }
            state.startAsk = nil
            guard state.activeShift == nil else { return }
            pickedByHand = name
            selectedSite = name
            // Erst das Blatt darüber schließen lassen, sonst verschluckt das System die Frage.
            Task { try? await Task.sleep(for: .milliseconds(650)); startTapped() }
        }
        // „Schicht starten" per Stimme (Nello, Stefan 02.01.2027): derselbe Weg und dieselben Sperren wie der Tipp auf die Taste,
        // die Taste drückt sich dabei sichtbar.
        .onChange(of: state.voiceStart) { _, w in
            guard let w else { return }
            state.voiceStart = nil
            guard state.activeShift == nil else { return }
            withAnimation(.schifta) { selectedSite = w.site }
            state.voicePress = w.site
            Task { try? await Task.sleep(for: .milliseconds(420)); state.voicePress = nil; startTapped() }
        }
        .onChange(of: state.pickSiteAsk) { _, ask in
            guard ask else { return }
            state.pickSiteAsk = false
            guard state.activeShift == nil else { return }
            // Erst das Blatt darüber schließen lassen.
            Task { try? await Task.sleep(for: .milliseconds(650)); pickSite = true }
        }
        .task(id: state.activeShift?.id ?? "") { await LiveShare.shared.follow(state) }
    }

    /// Ein Abschnitt von „Heute".
    @ViewBuilder private func part(_ p: HomePart, _ reader: ScrollViewProxy) -> some View {
        switch p {
        case .schicht:
            VStack(alignment: .leading, spacing: 0) {
                TodayContainer(
                    isLead: isLead,
                    overview: overview,
                    selectedSite: $selectedSite,
                    onStart: startTapped,
                    onPause: { act("pause") },
                    onResume: { act("resume") },
                    onEnd: { Haptics.firm(); ending = state.activeShift },
                    onOpen: { shiftTarget = $0 },
                    onPlace: placeTapped,
                    onReveal: {
                        // Die geöffnete Schicht steht ganz oben im Bild (Stefan, 26.12.2026, 10:14).
                        DispatchQueue.main.async { withAnimation(.spring(response: 0.5, dampingFraction: 0.88)) { reader.scrollTo("heute", anchor: .top) } }
                    }
                )
                .padding(.horizontal, -10)
                .id("heute")
                if !isLead { EarnedTodayCard() }
            }
        // Was die eigene KI heute eingetragen hat, mit Nachweis (Stefan, 31.12.2026, 10:54).
        case .ki: KiToday().gapBefore(16)
        case .aufgaben: TasksCard(due: dueTasks, open: openTasks, isLead: isLead, site: selectedSite ?? state.sites.first?.name, shown: selectedSite)
        case .schnell:
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                Text(T("Schnellzugriff")).sectionHead().homeHead(.schnell)
                QuickAccessStrip(isLead: isLead, asList: true)
            }
        case .team: DayWagesCard(home: true, team: overview)
        case .objekte: HomeObjectsSection()
        case .vorort: if let briefSite = briefingSite { SiteBriefingCard(site: briefSite) }
        case .firma: EmployerCard()
        case .geplant:
            if !todayPlan.isEmpty || overview.contains(where: { !($0.todayPlan?.items ?? []).isEmpty }) {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    Text(T("Heute geplant")).sectionHead().homeHead(.geplant)
                    PlannedDayCard(own: todayPlan, team: overview)
                }
            }
        case .punkte: if !state.sites.isEmpty { PointsChip() }
        // Fällt jemand aus oder ist etwas wieder dran, steht das gleich unter dem ersten Abschnitt.
        case .hinweise: LeadAlerts().gapBefore(16)
        }
    }

    /// Auftraggeber haben sonst ihre eigene Startseite (ClientHome); hier steht nur die schlichte Fassung.
    private var clientPage: some View {
        ShiftCard(
            shift: state.activeShift,
            next: state.nextShiftEntries.first,
            more: 0,
            sites: state.sites,
            selectedSite: $selectedSite,
            busy: state.busyShift,
            onStart: startTapped,
            onPause: { act("pause") },
            onResume: { act("resume") },
            onEnd: { Haptics.firm(); ending = state.activeShift }
        )
        .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .onTapGesture {
            if state.activeShift != nil { shiftTarget = .active }
            else if let e = state.nextShiftEntries.first { shiftTarget = .entry(e) }
            else { shiftTarget = .idle }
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
        // Genau zwei Zeilen: oben die Anrede, darunter ein Gedanke, beide gleich groß und eng
        // beieinander (Stefan, 16.12.2026). Der Server schickt nur Sätze, die in eine Zeile passen.
        let count = strong.split(separator: " ").count + 1
        return VStack(alignment: .leading, spacing: -4) {
            // Ohne Zeichen davor (Stefan, 30.12.2026, 19:17: „das ist cleaner"). Nur bei „Hallo" winkt die Hand wieder (20:22).
            if strong.hasPrefix(T("Hallo")) { HStack(spacing: 8) { Text("👋"); greetingLine(strong, Palette.ink, 1) } } else { greetingLine(strong, Palette.ink, 1) }
            if !soft.isEmpty { greetingLine(soft, Palette.soft, count) }
        }
        .font(.pt(29, .heavy))
        .tracking(-0.9)
        .id(strong + soft)
        .transition(.asymmetric(insertion: .opacity.animation(.easeOut(duration: 0.3).delay(0.16)), removal: .opacity.animation(.easeIn(duration: 0.14))))
        .accessibilityElement(children: .ignore).accessibilityLabel(strong + " " + soft).accessibilityAddTraits(.isHeader)
    }

    /// Nur ein sehr langer Name oder große Systemschrift macht die Zeile schmaler, sonst nie.
    private func greetingLine(_ text: String, _ color: Color, _ offset: Int) -> some View {
        ViewThatFits(in: .horizontal) {
            GlassWords(text: text, color: color, offset: offset).fixedSize()
            Text(text).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.92)
        }
    }

    private var shiftStamp: String { state.activeShift.map { "\($0.id)\($0.isPaused)" } ?? "" }

    private func loadGreeting() async {
        let stamp = "\(todayKey)|\(Calendar.current.component(.hour, from: Date()))|\(shiftStamp)"
        guard stamp != greetingStamp else { return }
        struct G: Decodable { var text: String? }
        let last = UserDefaults.standard.string(forKey: "schifta.lastGreeting") ?? ""
        if let g: G = try? await state.api.get("api/greeting", query: last.isEmpty ? [:] : ["last": last]), let t = g.text, !t.isEmpty {
            withAnimation(.schifta) { serverGreeting = t }
            greetingStamp = stamp
            UserDefaults.standard.set(t, forKey: "schifta.lastGreeting")
        }
    }

    private func loadOverview() async {
        if isLead, let res: AdminOverview = try? await state.api.get("api/admin/overview", cacheKey: "overview") {
            overview = res.members?.items ?? []
        }
        if state.lens != .client { await AusfallStore.shared.load(state, overview: overview) }
    }

    /// Start: beim ersten Mal erst erklären, dann fragt das System nach dem Standort.
    private func startTapped() {
        // Ohne Objekt keine Schicht „ins Blaue": erst fragen, wo gearbeitet wird.
        if (selectedSite ?? "").isEmpty && !state.sites.isEmpty {
            pickSite = true
            return
        }
        // Auch über das Widget, das Objekt oder das Blatt der Schicht geht es erst zehn Minuten vorher los.
        if let why = state.tooEarly(selectedSite) {
            Haptics.notify(.warning)
            state.notice = why
            return
        }
        // Angestellte starten nur, was heute für sie geplant ist (Stefan, 02.01.2027). Sonst fragt das Blatt kurz bei der Leitung nach.
        // Der Server prüft dasselbe noch einmal.
        if state.lens == .worker, state.company?.company?.startFree != true, let name = selectedSite, !name.isEmpty, state.unplannedOK?.lowercased() != name.lowercased(),
           !state.schedule.contains(where: { $0.date == Fmt.dayKey(Date()) && ($0.place(state.sites).isEmpty || $0.place(state.sites).lowercased() == name.lowercased()) }),
           !state.nextShiftEntries.contains(where: { ($0.label ?? $0.title ?? "").lowercased() == name.lowercased() && ($0.date ?? "") > Fmt.dayKey(Date()) }) {
            Haptics.notify(.warning)
            state.farStart = FarStart(reason: "not-planned", label: name, site: name)
            return
        }
        // Ein geplanter Einsatz startet an seinem Tag (Stefan, 29.12.2026: der Einsatz vom 31. ließ sich am 29. starten).
        // Wer das Objekt selbst gewählt hat oder „heute außer Plan" sagt, arbeitet heute ohne Plan dort.
        let wanted = (selectedSite ?? "").lowercased()
        if !wanted.isEmpty, pickedByHand?.lowercased() != wanted, state.unplannedOK?.lowercased() != wanted,
           let e = state.nextShiftEntries.first(where: { ($0.label ?? $0.title ?? "").lowercased() == wanted }),
           let d = e.date, d > Fmt.dayKey(Date()) {
            Haptics.notify(.warning)
            state.farStart = FarStart(reason: "not-today", label: selectedSite ?? "", site: selectedSite, date: d)
            return
        }
        // Immer erst kurz nachfragen: ein Tipp zu viel startet sonst die Zeit. Wer weit vom Objekt steht, liest das
        // in der Frage (Stefan, 26.12.2026: „die muss ja erst nachfragen vor Schicht starten").
        Haptics.firm()
        startAway = nil
        let target = state.sites.first { $0.name == (selectedSite ?? "") }
        if let lat = target?.lat, let lng = target?.lng, lat != 0 || lng != 0, !state.location.isUndecided {
            Task {
                let p = await state.location.currentPoint()
                if let a = p?["lat"] as? Double, let b = p?["lng"] as? Double {
                    let m = CLLocation(latitude: a, longitude: b).distance(from: CLLocation(latitude: lat, longitude: lng))
                    if m > 300 { startAway = m }
                }
                confirmStart = true
            }
        } else {
            confirmStart = true
        }
    }

    private func beginShift(live: Bool) {
        Task {
            guard live else {
                LiveShare.shared.decline(state)
                await state.startShift(label: selectedSite)
                return
            }
            // Beim ersten Mal fragt das System selbst nach der Erlaubnis.
            if state.location.isUndecided { await state.location.requestAuthorization() }
            await state.startShift(label: selectedSite)
            guard state.activeShift != nil else { return }
            if state.location.isAllowed { await LiveShare.shared.begin(state) }
            else { state.notice = T("Der Standort ist auf diesem iPhone aus. Du kannst ihn in den Einstellungen erlauben.") }
        }
    }

    private func act(_ action: String) {
        guard let shift = state.activeShift else { return }
        // Pause und Weiter fühlen sich verschieden an, das Ende ist am kräftigsten.
        if action == "pause" { Haptics.firm() } else { Haptics.notify(.success) }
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
                    .font(.pt(14, .semibold))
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
    @EnvironmentObject private var state: AppState
    let due: [SchiftaTask]
    let open: [SchiftaTask]
    let isLead: Bool
    /// Das auf „Heute" gewählte Objekt, für „Zuerst dran".
    var site: String? = nil
    /// Das Objekt, das die Schicht-Karte gerade zeigt (dort stehen seine Räume schon).
    var shown: String? = nil
    @StateObject private var now = RoomsNow()
    @State private var opened: RoomsNow.Site?
    private var rooms: Int { now.sites.count }
    private var roomsAt: String? { state.activeShift == nil && shown != nil ? nil : site }
    private var roomsHide: String? { state.activeShift == nil ? shown : nil }
    /// Jeder Abschnitt auf „Heute" steht nur da, wenn er etwas zu zeigen hat (Stefan, 16.12.2026).
    private var visible: Bool { !due.isEmpty || rooms > 0 }

    private var allOpen: Int { state.tasks.filter { !$0.isComplete }.count }
    private var done: Int { due.count - open.count }
    private var frac: Double { due.isEmpty ? 0 : Double(done) / Double(due.count) }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            if visible {
                VStack(alignment: .leading, spacing: 4) {
                    // Die Zahl der offenen Aufgaben steht live daneben, wie bei „Objekte" (Stefan, 26.12.2026, 07:51).
                    // Ein Tipp auf Überschrift oder Zahl öffnet alle Aufgaben (07:58).
                    NavigationLink { TasksView(embedded: true) } label: {
                        HStack {
                            Text(T("Aufgaben")).sectionHead()
                            if allOpen > 0 {
                                CountPill(allOpen)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityHint(T("Alle Aufgaben"))
                    .homeHead(.aufgaben)
                    if open.isEmpty && !due.isEmpty {
                        Text(due.contains { $0.stage == .waiting } ? T("Alles abgegeben, die Leitung nimmt ab.") : T("Alles erledigt.")).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                }
            }
            // Erledigtes bleibt durchgestrichen am Ende seines Objekts stehen, ohne eigene Überschrift: der Haken sagt es schon (16.12.2026).
            let listed = Array(open.prefix(10)) + Array(due.filter { !$0.needsWork && $0.date == Fmt.dayKey(Date()) }.prefix(5))
            // Vor dem Start stehen die Räume des gezeigten Objekts in der Schicht-Karte; hier dann nur die der anderen.
            if !listed.isEmpty || rooms > 0 {
                TaskSiteGroups(tasks: listed, rooms: now.sites, openRooms: { n in opened = now.sites.first { $0.site == n } }) { TaskRowView(task: $0, hideSite: true) }
            }
        }
        .task(id: "\(roomsAt ?? "")|\(roomsHide ?? "")|\(state.activeShift?.id ?? "")|\(state.livePulse)") { await now.load(state.api, at: roomsAt, hide: roomsHide) }
        .sheet(item: $opened, onDismiss: { Task { await now.load(state.api, at: roomsAt, hide: roomsHide) } }) { RoomsSheet(site: $0.site) }
        .animation(.spring(response: 0.5, dampingFraction: 0.8), value: due.map { $0.stage })
    }
}

// MARK: - Schicht-Karte

/// Die Linie um die laufende Schicht: ein zarter grüner Schein wandert langsam rundherum. In der Pause steht er still und blass.
struct LiveEdge: View {
    @Environment(\.accessibilityReduceMotion) private var still
    let radius: CGFloat
    var paused = false

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        GeometryReader { g in
            let d = hypot(g.size.width, g.size.height)
            TimelineView(.animation(minimumInterval: 1 / 30, paused: still || paused)) { tl in
                AngularGradient(stops: [
                    .init(color: Palette.on.opacity(0.55), location: 0), .init(color: Palette.on.opacity(0.12), location: 0.3),
                    .init(color: Palette.on.opacity(0.4), location: 0.55), .init(color: Palette.on.opacity(0.08), location: 0.8), .init(color: Palette.on.opacity(0.55), location: 1),
                ], center: .center)
                .frame(width: d, height: d)
                .rotationEffect(.degrees(still ? 0 : tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 9) / 9 * 360))
                .position(x: g.size.width / 2, y: g.size.height / 2)
            }
        }
        .mask { shape.strokeBorder(lineWidth: 2.5) }
        .opacity(paused ? 0.4 : 1)
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}

struct ShiftCard: View {
    let shift: Shift?
    var next: ScheduleEntry? = nil
    var more: Int = 0
    /// Nur für die Leitung gefüllt: daraus zeigt die Karte, wer gerade vor Ort arbeitet.
    var overview: [OverviewMember] = []
    /// Frisch angelegtes Objekt ohne Schicht: die Karte zeigt, was noch fehlt.
    var fresh: String? = nil
    /// Selbst gewähltes Objekt ohne Einsatz im Plan.
    var chosen: String? = nil
    var invitations: [Invitation] = []
    let sites: [JobSite]
    @Binding var selectedSite: String?
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @State private var showPlaces = false
    @State private var reportingSpecial = false
    @State private var assigning: ScheduleEntry?
    let busy: Bool
    let onStart: () -> Void
    let onPause: () -> Void
    let onResume: () -> Void
    let onEnd: () -> Void
    /// Anderes Objekt: runde Taste oben rechts in der Karte (Stefan, 26.12.2026, 11:21).
    var onPlace: (() -> Void)? = nil
    /// Kalender: zweite runde Taste daneben.
    var onCalendar: (() -> Void)? = nil
    /// „1 von 3 erledigt", hinter dem Datum.
    var progress: String? = nil
    /// Aus „Als Nächstes" geöffnet: die Karte lässt sich wieder zusammenklappen.
    var onClose: (() -> Void)? = nil

    @ObservedObject private var siteColors = SiteIconStore.shared
    /// Liegt die Karte in einer grauen Fläche (Heute-Container), ist sie weiß, sonst verschwindet sie darin.
    @Environment(\.shiftCardInset) private var inset

    /// Farbe des Objekts (Stefan, 15.12.2026): die Karte nimmt die Objektfarbe an.
    private func tint(_ name: String?) -> Color {
        guard let n = name, !n.isEmpty else { return Palette.noSite }
        return siteColors.color(for: n)
    }

    /// Ruhige Karte (Stefan, 19.12.2026): graue Fläche mit Tinte statt einer ganz gefärbten Karte.
    /// Die Farbe des Objekts ist nur noch ein Schein in der Ecke; läuft die Schicht, trägt der Rand die Farbe.
    private func calm(_ c: Color, live: Bool, paused: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
        // Die Farbe des Objekts bleibt erkennbar (Stefan, 19.12.2026, 20:49 Uhr): ein zarter Verlauf über die ganze Karte
        // plus der Schein in der Ecke, dezent genug, dass dunkle Schrift überall gut lesbar bleibt.
        // 25.12.2026, 18:06 (Stefan: „der erste Container gefällt mir gar nicht mit den Farben"): keine Tönung mehr.
        // Läuft die Schicht, wandert ein ruhiger Verlauf als Linie um die Karte (Stefan, 26.12.2026, 11:05).
        // Im Behälter nie eine zweite Fläche: im Dunkeln stand hier ein Kasten im Kasten (Stefan, 26.12.2026, 15:23).
        return shape.fill(inset ? Color.clear : Palette.surface)
            .overlay { if live { LiveEdge(radius: Metrics.cardRadius, paused: paused).transition(.opacity) } }
    }

    /// EINE Karte für „nächste Schicht" und „läuft" (Stefan, 26.12.2026, 11:05: „nicht ganz anders darstellen, sondern beim aktuellen
    /// ausgeklappten Container alles passend smooth modular anpassen"). Kopf, Haupttaste und Karte bleiben dieselben Teile an derselben
    /// Stelle; nur die Uhrzeit wird zur laufenden Zeit und „Schicht starten" rückt zur Seite und wird zu „Beenden".
    var body: some View {
        let place = shift.map { $0.label ?? "" } ?? (loose == nil ? (targetName ?? "") : "")
        let paused = shift?.isPaused ?? false
        let site = sites.first { $0.name.lowercased() == place.lowercased() }
        VStack(alignment: .leading, spacing: 16) {
            cardHead(place)

            if shift == nil, let fresh { SiteSetupRows(site: fresh, invitations: invitations) }

            if loose != nil, state.lens == .admin, !state.sites.isEmpty {
                Button { Haptics.tap(); assigning = loose } label: {
                    Text(T("Objekt zuweisen")).font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }

            // Eine Gruppe ohne eigenen Abstand: ohne Räume bleibt unter der Taste keine Lücke (M31).
            // Weit vor dem Beginn sagt der Kopf schon alles (Tag, Zeit, „In 3 Tagen"): keine zweite Kachel mit derselben Zeit
            // (Stefan, 02.01.2027, 00:49: „das hier verwirrt total"). Wer nur Geplantes startet, sieht ohne Plan auch keine Start-Taste.
            if !(calmDown && upcoming != nil) && !(planOnly && shift == nil && upcoming == nil && fresh == nil) {
            VStack(alignment: .leading, spacing: 0) {
                keys(paused: paused)

                // Was zuerst dran ist: eine Zeile unter der Taste, ein Tipp öffnet alle Räume nach Priorität.
                if shift == nil, !place.isEmpty, fresh == nil, !state.isFree, !calmDown { RoomChips(site: place).transition(.opacity) }
            }
            }

            if !place.isEmpty { OnSiteCrew(site: place, overview: overview, own: shift) }

            // Karte, darunter in einer Zeile die Adresse und die Route (Stefan, 26.12.2026, 11:21).
            if shift != nil || site != nil, !calmDown {
                let canRoute = site.map { ($0.lat ?? 0) != 0 || $0.addressLine != nil } ?? false
                ShiftMapPreview(site: site, showsDistance: true, onRoute: canRoute ? { routeTo(site) } : nil)
            }

            if shift != nil {
                Button { Haptics.tap(); reportingSpecial = true } label: {
                    Label(T("Besonderes melden"), systemImage: "exclamationmark.bubble.fill")
                        .font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
                .transition(.opacity)
            }
        }
        .padding(inset ? 14 : 20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { calm(place.isEmpty ? .clear : tint(place), live: shift != nil, paused: paused) }
        .sheet(item: $assigning) { e in AssignSiteSheet(entry: e).environmentObject(state) }
        .sheet(isPresented: $reportingSpecial) {
            if let shift { SpecialReportSheet(shift: shift).environmentObject(state).fittedSheet() }
        }
        .animation(.spring(response: 0.6, dampingFraction: 0.88), value: shift?.id)
        .animation(.schifta, value: shift?.status)
    }

    /// Kopf (Stefan, 26.12.2026, 22:46: „Container cleaner machen"): links die Datums-Kachel wie bei „Als Nächstes", daneben das Objekt.
    /// Zeit und Stand stehen nicht mehr hier, sie stecken in der Taste darunter (`LiveKey`). Ort und Kalender liegen im Menü.
    private func cardHead(_ place: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            pinLine
            headRow(place)
        }
    }

    /// Kleine farbige Zeile über dem Kopf, wie „Angepinnt" in Health (Stefan, 01.01.2027, 19:47): links Zeichen und Wort in Farbe,
    /// rechts leise, wann es so weit ist, daneben die drei Punkte. So steht jede Angabe genau einmal in der Karte.
    private var pin: (icon: String, word: String, tint: Color, when: String) {
        if let shift { return shift.isPaused ? ("pause.fill", T("Pause"), Palette.amber, "") : ("circle.fill", T("Läuft"), Palette.go, "") }
        if fresh != nil { return ("building.2.fill", T("Neues Objekt"), Palette.calm, "") }
        guard let e = upcoming, let at = e.startsAt ?? Fmt.date(fromDayKey: e.date) else { return ("calendar", T("Heute"), Palette.soft, "") }
        let days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: Date()), to: Calendar.current.startOfDay(for: at)).day ?? 0
        return ("calendar", days <= 0 ? T("Heute") : days == 1 ? T("Morgen") : T("Nächste Schicht"), Palette.calm, days > 1 ? T("In %d Tagen", days) : "")
    }
    private var pinLine: some View {
        let p = pin
        return HStack(spacing: 7) {
            Image(systemName: p.icon).font(.mark(p.icon == "circle.fill" ? 9 : 13, .bold))
            Text(p.word).font(.pt(15, .semibold)).contentTransition(.opacity)
            Spacer(minLength: 8)
            if !p.when.isEmpty { Text(p.when).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
            headMenu
        }
        .foregroundStyle(p.tint).lineLimit(1).frame(height: 26)
        .accessibilityElement(children: .contain)
    }

    private func headRow(_ place: String) -> some View {
        HStack(alignment: .center, spacing: 13) {
            // Links das Bild vom Objekt (Stefan, 26.12.2026, 22:57), der Tag steckt in der Taste darunter.
            if !place.isEmpty { SitePhotoBadge(name: place, size: 54) }
            VStack(alignment: .leading, spacing: 1) {
                // Objektnamen stehen immer in einer Zeile.
                Text(!place.isEmpty ? place : shift != nil ? T("Schicht") : loose != nil ? T("Ohne Objekt") : T("Keine Schicht geplant"))
                    .font(.pt(22, .bold)).tracking(-0.5)
                    .foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                let line = headLine(place)
                // Nie abgeschnitten: passt es nicht, fällt erst die Dauer weg, dann bricht es um.
                if !line.isEmpty {
                    ViewThatFits(in: .horizontal) {
                        Text(line).lineLimit(1).fixedSize()
                        Text(headLine(place, short: true)).lineLimit(1).fixedSize()
                        Text(headLine(place, short: true)).lineLimit(2)
                    }
                    .font(.pt(15, .medium)).foregroundStyle(Palette.soft).contentTransition(.opacity)
                }
            }
            Spacer(minLength: 0)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
    /// Der Tag, um den es geht: heute oder der des nächsten Einsatzes.
    private var day: Date { shift == nil ? upcoming.flatMap { Fmt.date(fromDayKey: $0.date) } ?? Date() : Date() }
    private func headLine(_ place: String, short: Bool = false) -> String {
        if place.isEmpty, loose == nil { return shift != nil ? "" : planOnly ? T("Deine Leitung plant die Einsätze.") : T("Starte trotzdem, du wählst das Objekt.") }
        if fresh != nil { return T("Noch nichts geplant") }
        // Ohne Einsatz im Plan steht das da, statt einer leeren Zeile (Stefan, 02.01.2027: „nur Injoy, keine Zeiten, kein Datum").
        if shift == nil, upcoming == nil { return T("Kein Einsatz geplant") }
        // Die gemachte Pause steht hier, in der Taste ist nur Platz für die laufende Zeit.
        let rest = shift.map { $0.breakMs() >= 60_000 ? T("%@ Pause", ShiftCard.brief(Int($0.breakMs() / 60_000))) : "" } ?? ""
        // Wann die Schicht ist, steht direkt unter dem Objekt (Stefan, 26.12.2026, 23:22).
        var plan = ""
        if shift == nil, let e = upcoming, !e.timeRange.isEmpty {
            plan = [e.startTime, e.endTime].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " – ")
            // Liegt der Einsatz weiter weg, gehört der Tag dazu: oben steht dann nur „In 3 Tagen".
            if !pin.when.isEmpty { plan = Fmt.dayShort(day) + ", " + plan }
            if !short, let a = Self.minutes(e.startTime), let b = Self.minutes(e.endTime), a != b { plan += ", " + Self.brief(b > a ? b - a : b - a + 1440) }
        }
        return [loose?.title ?? "", plan, rest, progress ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    @ViewBuilder private var headMenu: some View {
        if onPlace != nil || onCalendar != nil || (shift == nil && onClose != nil) {
            Menu {
                if let onPlace, !planOnly || shift != nil { Button { onPlace() } label: { Label(shift == nil ? T("Ort ändern") : T("Objekt ändern"), systemImage: "mappin.and.ellipse") } }
                if let onCalendar { Button { onCalendar() } label: { Label(T("Kalender"), systemImage: "calendar") } }
                if shift == nil, let onClose { Button { onClose() } label: { Label(T("Schließen"), systemImage: "chevron.up") } }
            } label: {
                Image(systemName: "ellipsis").font(.mark(19, .semibold)).foregroundStyle(Palette.soft).frame(width: 40, height: 44).contentShape(Rectangle())
            }
            .padding(.trailing, -10).accessibilityLabel(T("Mehr"))
        }
    }
    /// Die Taste trägt alles (Stefan, 26.12.2026, 22:46: „modularer Live-Button, Zeit und Stand direkt im Button"): vor dem Beginn zählt sie
    /// herunter, während der Schicht zählt die Arbeitszeit darin, in der Pause die Pause. Derselbe Baustein an derselben Stelle, er
    /// wechselt nur Inhalt und Farbe. Blau ist er nur, wenn es losgeht.
    /// Neues Objekt ohne geplante Schicht: zuerst planen, daneben gleich breit „Jetzt starten". Keine große Start-Taste,
    /// solange nichts geplant ist (Stefan, 30.12.2026, 20:20: „wieso steht da schon Schicht starten?").
    private var freshKeys: some View {
        HStack(spacing: 8) {
            Button { Haptics.tap(); state.noteTarget = .plan } label: {
                Text(T("Schicht planen")).font(Typo.strong).lineLimit(1).minimumScaleFactor(0.85).foregroundStyle(Palette.keyGlyph)
                    .frame(maxWidth: .infinity, minHeight: 50).background(Palette.action, in: Capsule())
            }
            Button(action: onStart) {
                Text(T("Jetzt starten")).font(Typo.strong).lineLimit(1).minimumScaleFactor(0.85).foregroundStyle(Palette.ink)
                    .frame(maxWidth: .infinity, minHeight: 50).background(Palette.fill, in: Capsule())
            }
            .disabled(busy)
        }
        .buttonStyle(PressStyle())
    }

    @ViewBuilder private func keys(paused: Bool) -> some View {
        if shift == nil, fresh != nil, upcoming == nil { freshKeys }
        else if calmDown, let e = upcoming { later(e) }
        else if shift == nil, upcoming == nil { unplanned }
        else { liveKeys(paused: paused) }
    }

    /// Erst zwölf Stunden vor dem Beginn kommt die Start-Taste (Stefan, 01.01.2027, 14:24: „dass nicht so oft dieser Schicht-starten-Button
    /// unnötig da ist"). Davor steht nur, wann es losgeht, ohne Karte und Räume.
    /// Angestellte starten nur, was geplant ist, außer die Firma erlaubt freies Starten (Stefan, 02.01.2027). Gilt auch für die Leitung,
    /// solange sie sich die Sicht der Kraft ansieht.
    private var planOnly: Bool { state.lens == .worker && state.company?.company?.startFree != true }
    private var calmDown: Bool {
        guard shift == nil, fresh == nil, let at = upcoming?.startsAt else { return false }
        return at.timeIntervalSinceNow > 12 * 3600
    }
    private func later(_ e: ScheduleEntry) -> some View {
        let at = e.startsAt ?? Date(), days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: Date()), to: Calendar.current.startOfDay(for: at)).day ?? 0
        return HStack(spacing: 14) {
            DayTile(date: at, size: 50, ground: Palette.surface)
            VStack(alignment: .leading, spacing: 1) {
                Text(days <= 0 ? T("Heute") : days == 1 ? T("Morgen") : T("In %d Tagen", days)).font(.pt(18, .semibold)).foregroundStyle(Palette.ink)
                Text(T("%@ Uhr", e.timeRange)).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 8).frame(minHeight: LiveKey.tall).background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .accessibilityElement(children: .combine)
    }
    /// Nichts geplant: starten geht trotzdem, aber leise.
    private var unplanned: some View {
        Button(action: onStart) {
            HStack(spacing: 8) {
                if busy { ProgressView().tint(Palette.ink) } else { Image(systemName: "play.fill").font(.mark(13, .bold)) }
                Text(T("Ohne Plan starten")).font(Typo.strong).lineLimit(1).minimumScaleFactor(0.85)
            }
            .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }

    private func liveKeys(paused: Bool) -> some View {
        VStack(spacing: 10) {
            HStack(spacing: 8) {
                if shift != nil, !paused {
                    Button(action: onPause) {
                        Image(systemName: "pause.fill").font(.mark(19, .bold)).foregroundStyle(Palette.ink)
                            .frame(width: 60, height: 60).background(Palette.fill, in: Circle())
                    }
                    .buttonStyle(PressStyle()).disabled(busy).accessibilityLabel(T("Pause"))
                    .transition(.scale(scale: 0.6).combined(with: .opacity))
                }
                LiveKey(shift: shift, entry: upcoming, day: day, busy: busy, run: shift == nil ? onStart : paused ? onResume : onEnd)
                    .scaleEffect(shift == nil && state.voicePress != nil && state.voicePress?.lowercased() == (targetName ?? "").lowercased() ? 0.94 : 1)
                    .animation(.spring(response: 0.25, dampingFraction: 0.6), value: state.voicePress)
            }
            if shift == nil, let e = upcoming, e.date == Fmt.dayKey(Date()) { LateKeys(entry: e).padding(.top, -10) }
            if paused, let shift {
                // Klar getrennt: oben geht es weiter, hier ist Schluss.
                Button(action: onEnd) {
                    HStack(spacing: 10) {
                        Image(systemName: "stop.fill").font(.mark(13, .bold))
                        Text(T("Schicht beenden")).font(.pt(17, .semibold))
                        Spacer(minLength: 8)
                        Text(ShiftCard.brief(Int(shift.netMs() / 60_000))).font(.pt(15, .medium)).opacity(0.8).monospacedDigit()
                    }
                    .foregroundStyle(Color.white).lineLimit(1)
                    .padding(.horizontal, 20).frame(maxWidth: .infinity, minHeight: 50)
                    .background(Palette.stop, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(busy)
                .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        // Hat die Leitung den früheren Start freigegeben? Nur die Kraft fragt das, und nur bei neuen Meldungen.
        .task(id: state.livePulse) { if shift == nil, state.lens == .worker { await EarlyStore.shared.load(state) } }
    }

    /// Bereit-Zustand (Stefan, 15.12.2026): der große Container der nächsten Schicht —
    /// Objekt mit Icon, Zeit, Karte und Adresse; kein „Ort suchen", die Leitung hat
    /// den Ort ja bestimmt. Ohne Plan fragt Play nach dem Objekt.
    private var upcoming: ScheduleEntry? {
        let planned = next ?? state.nextShiftEntries.first
        // Ist ein Objekt gewählt, für das eine Schicht geplant ist, bleibt deren Zeit stehen (Stefan, 26.12.2026:
        // „hier steht auf einmal gar keine Zeit mehr"). Vorher fiel die Zeit weg, sobald man das Objekt antippte.
        guard let own = fresh ?? chosen else { return planned }
        let same: (ScheduleEntry) -> Bool = { ($0.label ?? $0.title ?? "").lowercased() == own.lowercased() }
        if let planned, same(planned) { return planned }
        return state.nextShiftEntries.first(where: same)
    }
    /// Geplanter Einsatz ohne Objekt: die Karte sagt das, statt „Reinigung" wie einen Ort zu zeigen.
    private var loose: ScheduleEntry? {
        guard shift == nil, fresh == nil, let e = upcoming, e.place(sites).isEmpty else { return nil }
        if let own = chosen, sites.contains(where: { $0.name.lowercased() == own.lowercased() }) { return nil }
        return e
    }
    private var targetName: String? {
        if let own = fresh ?? chosen { return own }
        let n = upcoming.map { ($0.label ?? $0.title ?? "") } ?? ""
        if !n.isEmpty { return n }
        return selectedSite
    }

    /// 4845 s → „1:20:45", unter einer Stunde „20:45".
    static func countdown(_ s: TimeInterval) -> String {
        let n = max(0, Int(s.rounded(.up)))
        return n >= 3600 ? String(format: "%d:%02d:%02d", n / 3600, n / 60 % 60, n % 60) : String(format: "%02d:%02d", n / 60, n % 60)
    }

    static func left(_ start: Int, _ now: Date) -> Int {
        let c = Calendar.current.dateComponents([.hour, .minute], from: now)
        return start - ((c.hour ?? 0) * 60 + (c.minute ?? 0))
    }
    static func soon(_ start: Int, _ now: Date) -> Bool { (-5...(12 * 60)).contains(left(start, now)) }

    /// "HH:MM" → Minuten seit Mitternacht.
    static func minutes(_ hm: String?) -> Int? {
        let p = (hm ?? "").split(separator: ":").compactMap { Int($0) }
        return p.count == 2 ? p[0] * 60 + p[1] : nil
    }

    /// 210 → „3:30 Std.", 45 → „45 Min."
    static func brief(_ m: Int) -> String { m < 60 ? T("%@ Min.", "\(m)") : (m % 60 == 0 ? "\(m / 60)" : String(format: "%d:%02d", m / 60, m % 60)) + " " + T("Std.") }

    /// 80 → „1 Std. 20 Min.", 120 → „2 Std.", 45 → „45 Min."
    static func span(_ m: Int) -> String {
        let h = m / 60, r = m % 60
        if h > 0 && r > 0 { return T("%@ Std. %@ Min.", "\(h)", "\(r)") }
        return h > 0 ? T("%@ Std.", "\(h)") : T("%@ Min.", "\(r)")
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

    private func fact(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(value).font(.pt(17, .heavy)).foregroundStyle(Palette.ink).lineLimit(1)
            Text(label).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.ink.opacity(0.07), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}

/// Grund der einen blauen Taste: festes Hellblau, das nach oben heller wird, mit einem ruhigen Licht in der Ecke. Ohne Schatten.
struct StartGround: View {
    var radius: CGFloat = 24
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let blue = Palette.isPlain ? [Color(hex: 0x74B7FA), Color(hex: 0x1F7AF0), Color(hex: 0x3585DE)] : [Palette.action.opacity(0.86), Palette.action, Palette.action]
        // Eine ruhige, glatte Fläche: kein Verlauf, kein Lichtfleck, keine Kante mehr (Stefan, 30.12.2026, 20:47: „das Blau sieht
        // auch Kacke aus"; dazu „weniger Farbe, moderner", 16:08).
        shape.fill(Palette.isPlain ? blue[1] : Palette.action)
    }
}

/// Datums-Kachel: klein der Wochentag, darunter groß der Tag. Oben in der Schichtkarte und in „Als Nächstes" dieselbe.
struct DayTile: View {
    let date: Date
    var size: CGFloat = 50
    /// Auf einer grauen Zeile ist sie weiß, auf der weißen Karte grau.
    var ground: Color = Palette.fill
    /// Auf der blauen Taste ist die Kachel auch im Dunkeln weiß, die Schrift also immer dunkel.
    var onBlue = false
    var body: some View {
        VStack(spacing: -1) {
            Text(Fmt.weekdayShort(date)).font(.pt(14, .medium)).foregroundStyle(onBlue ? Color(hex: 0x666666) : Palette.soft)
            Text(verbatim: "\(Calendar.current.component(.day, from: date))").font(.fixed(size * 0.42, .bold)).foregroundStyle(onBlue ? Color(hex: 0x141414) : Palette.ink).contentTransition(.numericText())
        }
        .lineLimit(1).minimumScaleFactor(0.8)
        .frame(width: size, height: size)
        .background(ground, in: RoundedRectangle(cornerRadius: size * 0.33, style: .continuous))
        .accessibilityElement(children: .ignore).accessibilityLabel(Fmt.dayLong(date))
    }
}

/// Die modulare Taste der Schichtkarte, gebaut wie die graue Zeile „Als Nächstes" (Stefan, 26.12.2026, 22:57): gleiche Form, gleiche Höhe,
/// links die Kachel mit dem Tag. Läuft die Schicht, wird sie zur runden Taste mit schwingenden Balken und Uhr (22:59: „sieht geil aus").
/// Ein Licht, das langsam um eine Taste läuft: zeigt „bereit" (blau) oder „läuft" (grün), ohne die Fläche zu färben.
struct RunLine: View {
    var tone: Color
    var radius: CGFloat
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: still)) { c in
            let turn = still ? 40 : c.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 5) / 5 * 360
            let sweep = AngularGradient(stops: [
                .init(color: tone.opacity(0.10), location: 0), .init(color: tone, location: 0.20), .init(color: tone.opacity(0.10), location: 0.45),
                .init(color: tone.opacity(0.10), location: 0.55), .init(color: tone.opacity(0.85), location: 0.75), .init(color: tone.opacity(0.10), location: 1),
            ], center: .center, angle: .degrees(turn))
            RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(sweep, lineWidth: 2.5)
                .shadow(color: tone.opacity(0.28), radius: 5)
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}

struct LiveKey: View {
    static let tall: CGFloat = 66
    let shift: Shift?
    let entry: ScheduleEntry?
    var day = Date()
    let busy: Bool
    let run: () -> Void

    private struct Face {
        var icon = "play.fill", title = "", sub = "", side = "", spoken = ""
        /// Die Zeile links ist eine laufende Uhr.
        var clock = false, down = false
        /// Die geplante Schicht ist noch nicht dran: kein Start-Zeichen, die Taste zählt herunter (Stefan, 31.12.2026, 01:01:
        /// „man kann die Schicht nicht früher starten, als man sie einplant").
        var locked = false
        /// Der Einsatz ist zeitlich vorbei: die Uhrzeit wird leise.
        var over = false
        /// Seit mindestens 20 Minuten überfällig: Rand, Zeichen und Zeile werden rot.
        var late = false
    }

    /// Schrift und Zeichen auf den weißen Teilen der blauen Taste.
    static let deep = Color(hex: 0x2C7DD8)
    private var running: Bool { shift != nil && shift?.isPaused == false }

    var body: some View {
        // Genau auf der vollen Sekunde, damit die Uhr in der Taste stimmt.
        let asked = EarlyStore.shared.ask(entry)
        TimelineView(.periodic(from: Date(timeIntervalSinceReferenceDate: Date().timeIntervalSinceReferenceDate.rounded(.down)), by: 1)) { ctx in
            let f = face(ctx.date, asked), blue = shift == nil && !f.late
            Button { if f.locked { blocked(f) } else { run() } } label: {
                HStack(spacing: shift == nil ? 14 : 11) {
                    Group {
                        if shift == nil { DayTile(date: entry?.startsAt ?? day, size: 50, ground: blue ? .white : Palette.surface, onBlue: blue) }
                        else if running { LiveBars(color: Palette.on, height: 18).frame(width: 20) }
                        else { Image(systemName: f.icon).font(.mark(18, .bold)).frame(width: 24) }
                    }
                    VStack(alignment: .leading, spacing: 0) {
                        Text(f.title).font(f.clock ? .fixed(21, .bold) : .pt(18, .semibold)).tracking(f.clock ? -0.7 : -0.2).monospacedDigit()
                            .contentTransition(.numericText()).animation(.snappy(duration: 0.3), value: f.title)
                        // Uhrzeit und Dauer stehen oben beim Objekt; hier nur, was gerade zählt: „in 1:20 Std." oder „vor 10 Min."
                        if !f.sub.isEmpty { Text(f.sub).font(.pt(14, f.late ? .semibold : .medium)).foregroundStyle(f.late ? TagTone.red.ink : blue ? Color.white.opacity(0.92) : Palette.ink).monospacedDigit().contentTransition(.numericText(countsDown: f.down)).animation(.snappy(duration: 0.3), value: f.sub).opacity(0.86) }
                    }
                    Spacer(minLength: 4)
                    if shift == nil {
                        // Wie „Beenden" in der laufenden Schicht: die Kapsel sagt, was der Tipp tut, hier Start um genau diese Uhrzeit
                        // (Stefan, 31.12.2026, 18:20: „bring in den Button die aktuelle Uhrzeit rein").
                        if f.locked {
                            Text(f.side).font(.pt(15, .semibold)).foregroundStyle(Color(hex: 0x141414)).fixedSize()
                                .padding(.horizontal, 15).frame(height: 42).background(.white, in: Capsule()).layoutPriority(1)
                        } else {
                            HStack(spacing: 7) {
                                if busy { ProgressView().tint(Palette.calm) } else { Image(systemName: "play.fill").font(.mark(14, .bold)).foregroundStyle(f.late ? TagTone.red.ground : Palette.calm) }
                                KeyClock(now: ctx.date)
                            }
                            .foregroundStyle(blue ? Color(hex: 0x141414) : Palette.ink)
                            .padding(.leading, 13).padding(.trailing, 14).frame(height: 42).background(blue ? Color.white : Palette.lift, in: Capsule()).layoutPriority(1)
                        }
                    } else {
                        // Was der Tipp tut, als Wort in der Taste.
                        Group { if busy { ProgressView().tint(running ? Color.white : Self.deep) } else { Text(f.side).font(.pt(15, .semibold)).minimumScaleFactor(1).fixedSize() } }
                            .foregroundStyle(running ? Color.white : Palette.ink)
                            // „Beenden" immer rot (Stefan, 31.12.2026, 18:28), „Weiterarbeiten" bleibt ruhig.
                            .padding(.horizontal, 16).frame(height: 40).background(running ? Palette.stop : Palette.lift, in: Capsule()).layoutPriority(1)
                    }
                }
                .lineLimit(1).minimumScaleFactor(0.75)
                .foregroundStyle(blue ? Color.white : Palette.ink)
                .padding(.leading, shift == nil ? 8 : 17).padding(.trailing, shift == nil ? 13 : 11)
                .frame(maxWidth: .infinity, minHeight: shift == nil ? Self.tall : 60)
                // Keine blaue Fläche mehr (Stefan, 31.12.2026, 00:45): ruhiger Grund, und um die Taste läuft ein Licht. Blau, solange
                // sie bereit ist. Läuft die Schicht, trägt nur noch die Karte ihren grünen Rand (Stefan, 31.12.2026, 18:28: „um den Button
                // keinen grünen Rand, um den Container reicht").
                .background {
                    let r: CGFloat = shift == nil ? 24 : 30
                    // Ab zwölf Stunden vorher voll blau: die eine farbige Taste auf „Heute" (Stefan, 01.01.2027, 14:24).
                    RoundedRectangle(cornerRadius: r, style: .continuous).fill(f.late ? TagTone.red.wash : blue ? Palette.calm : Palette.fill)
                        .overlay { if f.late { RunLine(tone: TagTone.red.ground, radius: r) } }
                }
                .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
            .buttonStyle(PressStyle()).disabled(busy)
            .accessibilityElement(children: .ignore).accessibilityLabel(f.spoken).accessibilityValue(shift == nil && !f.locked ? T("Es ist %@ Uhr", Fmt.time(ctx.date)) : "").accessibilityAddTraits(.isButton)
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.86), value: shift?.status)
        .centerPopup(isPresented: $early, onDismiss: { if go { go = false; run() } }) {
            if let e = entry, let at = e.startsAt { EarlyPopup(entry: e, starts: at) { go = true } }
        }
    }

    @State private var early = false
    @State private var go = false
    @ObservedObject private var asks = EarlyStore.shared
    /// Zu früh getippt: das Fenster fragt, ob es abgestimmt ist, und schickt der Leitung eine kurze Anfrage. Die Leitung plant selbst und startet dort direkt.
    private func blocked(_ f: Face) {
        Haptics.tap()
        early = true
    }

    private func face(_ now: Date, _ asked: EarlyAsk?) -> Face {
        if let s = shift {
            if s.isPaused {
                let since = s.openBreakStart ?? now
                let t = Fmt.clock(ms: max(0, now.timeIntervalSince(since) * 1000))
                return Face(icon: "cup.and.saucer.fill", title: t, sub: T("Seit %@", Fmt.time(since)), side: T("Weiterarbeiten"), spoken: T("Weiterarbeiten") + ", " + T("Pause seit %@ Uhr", Fmt.time(since)), clock: true)
            }
            let ms = s.netMs(now: now)
            return Face(title: Fmt.clock(ms: ms), sub: T("Seit %@", Fmt.time(iso: s.startAt)), side: T("Beenden"), spoken: T("Beenden") + ", " + T("Arbeitszeit %@", Fmt.duration(ms: ms)), clock: true)
        }
        var f = Face(title: T("Schicht starten"), spoken: T("Schicht starten"))
        // Ohne Einsatz im Plan (die Leitung darf immer starten): die Taste sagt, dass die Zeit ab dem Tipp läuft.
        guard let e = entry, !e.timeRange.isEmpty else { f.sub = T("Nichts geplant, die Zeit läuft ab jetzt"); return f }
        f.spoken += ", " + T("%@ Uhr", e.timeRange)
        guard let a = ShiftCard.minutes(e.startTime), let b = ShiftCard.minutes(e.endTime), a != b else { return f }
        let length = b > a ? b - a : b - a + 1440
        guard let from = e.startsAt, e.date ?? "" >= Fmt.dayKey(now) else { return f }
        let left = from.timeIntervalSince(now), past = Int(-left / 60)
        // Bis zehn Minuten vor dem geplanten Beginn zählt die Taste herunter. Hat die Leitung den
        // früheren Start freigegeben, ist sie schon jetzt offen.
        if left > 600, asked?.status == "frei" {
            f.sub = T("Freigegeben, geplant %@ Uhr", Fmt.time(from))
        } else if left > 600 {
            // Was die Taste ist, steht groß, darunter läuft die Zeit; Tag und Uhrzeit stehen in der Kachel und oben beim Objekt.
            f.title = left <= 24 * 3600 ? T("Schicht starten") : T("Startet %@", Fmt.dayShort(from))
            f.sub = left <= 24 * 3600 ? T("Beginnt in %@", ShiftCard.countdown(left)) : T("%@ Uhr", Fmt.time(from)); f.down = true
            f.side = asked?.status == "offen" ? T("Angefragt") : T("Früher")
            f.spoken = T("Beginnt in %@", ShiftCard.span(max(1, Int((left / 60).rounded(.up))))) + ", " + T("Früher starten")
            f.locked = true
        } else if left > 0 {
            f.sub = T("Beginnt in %@", ShiftCard.countdown(left)); f.down = true
            f.spoken += ", " + T("Beginnt in %@", ShiftCard.span(max(1, Int((left / 60).rounded(.up)))))
        } else if past >= 20, past < length, e.request?.status != "offen" {
            f.sub = T("Seit %@ überfällig", ShiftCard.brief(past)); f.late = true
        } else if past >= 1, past < length { f.sub = T("Geplant vor %@", ShiftCard.brief(past)) }
        return f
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
            list.append(Person(id: me, name: name, label: T("Ich"), paused: own.isPaused))
        }
        for m in overview where m.id != me {
            guard let a = m.active, (a.label ?? "").lowercased() == key || (a.site?.name ?? "").lowercased() == key else { continue }
            list.append(Person(id: m.id, name: m.displayName, label: Who.short(m.displayName, m.id, among: overview.map(\.displayName)), paused: a.status == "paused"))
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
                            .opacity(p.paused ? 0.6 : 1)
                            .transition(.scale.combined(with: .opacity))
                    }
                    if all.count > 4 {
                        Text(verbatim: "+\(all.count - 4)").font(.pt(14, .heavy)).foregroundStyle(Palette.ink)
                            .frame(width: 38, height: 38).background(Palette.surface, in: Circle()).environment(\.onCard, true)
                    }
                }
                Text(T("Vor Ort: %@", all.map { $0.paused ? T("%@ (Pause)", $0.label) : $0.label }.joined(separator: ", ")))
                    .font(.pt(15, .bold)).foregroundStyle(Palette.ink)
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
            if paused { Image(systemName: "pause.fill").font(.mark(12, .heavy)) }
            else { LiveBars(color: ink, height: 13) }
            Text(paused ? T("Pause") : T("Läuft")).font(.pt(14, .heavy)).contentTransition(.opacity)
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

// MARK: - Standort-Erklärung

/// Erklärung vor der System-Frage: wozu, wann, und dass Ablehnen in Ordnung ist.
struct LocationIntroSheet: View {
    let onContinue: () -> Void
    /// Das Blatt ist genau so hoch wie sein Inhalt.
    @State private var height: CGFloat = 300

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Image(systemName: "location.fill").font(.mark(34, .bold)).foregroundStyle(Palette.primary)
                Text(T("Standort nur beim Start und Ende")).sheetTitle().fixedSize(horizontal: false, vertical: true)
                Text(T("So steht der Einsatzort bei deiner Arbeitszeit. Nie im Hintergrund.")).font(Typo.body).foregroundStyle(Palette.soft)
                    .fixedSize(horizontal: false, vertical: true)
                PrimaryButton(title: T("Weiter"), action: onContinue).padding(.top, 10)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 16)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(height + Metrics.gripSpace)]).schiftaSheet()
    }
}

// MARK: - Karten für den Tag

struct PlanCard: View {
    let entry: ScheduleEntry
    /// Hinweis bei Überschneidung mit einem anderen Einsatz am selben Tag.
    var clash: String? = nil
    @State private var detail: ShiftTarget?

    var body: some View {
        PlanFace(entry: entry, clash: clash) { EmptyView() }
            .contentShape(Rectangle())
            .onTapGesture { detail = .entry(entry) }
            .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton)
            .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
    }

}

/// Das Aussehen eines Einsatzes, gleich in Liste, Kalender und auf „Heute". `extra`: was nur dort dazukommt (Person, Anfrage).
struct PlanFace<Extra: View>: View {
    let entry: ScheduleEntry
    var clash: String? = nil
    /// Nicht angetreten (rot) oder mit Ansage (gelb): die ganze Zeile trägt die Farbe, dazu das Schild.
    var mark: AusfallItem? = nil
    @ViewBuilder let extra: Extra

    @EnvironmentObject private var state: AppState
    private var place: String { entry.place(state.sites) }
    private var job: String { (entry.title ?? "").trimmingCharacters(in: .whitespaces) }

    /// Bild und Objekt zuerst, die Zeit bündig rechts, der Hinweis als eigene leise Fläche. Kein Farbstrich mehr (Stefan, 26.12.2026, 08:39).
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center, spacing: 12) {
                if !place.isEmpty { SitePhotoBadge(name: place, size: 52) }
                else { Image(systemName: "mappin.slash").font(.mark(20, .semibold)).foregroundStyle(Palette.soft).frame(width: 52, height: 52).accessibilityHidden(true) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(place.isEmpty ? T("Ohne Objekt") : place).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1)
                    if !job.isEmpty, job.lowercased() != place.lowercased() {
                        Text(job).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .layoutPriority(-1)
                // Uhrzeiten brechen nie um (Fehler vom 19.12.2026: „21:0“ und die letzte „0“ darunter).
                if let start = entry.startTime, !start.isEmpty {
                    VStack(alignment: .trailing, spacing: 1) {
                        Text(start).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                        if let end = entry.endTime, !end.isEmpty { Text(T("bis %@", end)).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                    }
                    .monospacedDigit().lineLimit(1).fixedSize()
                } else {
                    Text(T("Ohne Uhrzeit")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize()
                }
            }
            extra
            if let mark { StateTag(text: mark.tag, tone: mark.tone) }
            ViaMark(via: entry.via)
            if let note = entry.note, !note.isEmpty {
                Text(note).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(3).multilineTextAlignment(.leading)
                    .padding(.horizontal, 13).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            if let clash {
                Text(clash).font(.pt(14, .semibold)).foregroundStyle(Palette.danger)
                    .padding(.horizontal, 13).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { if let mark { RoundedRectangle(cornerRadius: 22, style: .continuous).fill(mark.tone.wash) } else { Color.clear.cardGround(22) } }
        .environment(\.onCard, true)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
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
                            .font(.pt(15, .semibold))
                            .foregroundStyle(Palette.live)
                    } else if shift.approval?.status == "zurueck" {
                        Text(T("Zurückgegeben"))
                            .font(.pt(15, .semibold))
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


/// Hintergrund der Heute-Karte: Objektfarbe als ruhiger Verlauf, ohne Wellen (Stefan, 16.12.2026).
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


/// „Wo bist du gerade?" (Stefan, 15.12.2026): schlägt per Standort das nächste eigene Objekt
/// vor, ein Tipp startet dort. Stimmt es nicht, steht die ganze Liste nach Entfernung darunter.
/// Mit `current` ändert dasselbe Blatt das Objekt der laufenden Schicht. Web: StartPlace.tsx.
struct SitePickSheet: View {
    @EnvironmentObject private var state: AppState
    var changing = false
    var current: String?
    let pick: (String) -> Void

    @State private var looking = true
    @State private var here: CLLocation?
    @State private var query = ""

    private struct Hit: Identifiable {
        let site: JobSite
        let meters: Double?
        var id: String { site.id }
    }

    private var hits: [Hit] {
        let all: [Hit] = state.sites.map { s in
            guard let here, let lat = s.lat, let lng = s.lng, lat != 0 || lng != 0 else { return Hit(site: s, meters: nil) }
            return Hit(site: s, meters: here.distance(from: CLLocation(latitude: lat, longitude: lng)))
        }
        return all.sorted { a, b in
            let x = a.meters ?? .greatestFiniteMagnitude, y = b.meters ?? .greatestFiniteMagnitude
            return x == y ? a.site.name < b.site.name : x < y
        }
    }

    private var best: Hit? {
        guard let first = hits.first, let m = first.meters, m <= 400 else { return nil }
        return first
    }

    private func far(_ m: Double) -> String {
        if m < 1000 { return "\(max(10, Int((m / 10).rounded()) * 10)) m" }
        return String(format: m < 10_000 ? "%.1f km" : "%.0f km", locale: Locale.current, m / 1000)
    }

    private var line: String {
        if looking { return T("Wir suchen das nächste Objekt …") }
        if best != nil { return T("Dieses Objekt ist am nächsten.") }
        return here == nil ? T("Ohne Standort. Wähle das Objekt selbst.") : T("Hier in der Nähe ist keins eingetragen. Wähle selbst.")
    }

    var body: some View {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        let top = q.isEmpty ? best : nil
        let rows = hits.filter { h in
            q.isEmpty ? h.id != top?.id : (h.site.name + " " + (h.site.addressLine ?? "")).lowercased().contains(q)
        }
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(changing ? T("Objekt ändern") : T("Wo bist du gerade?")).font(.pt(30, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                    Text(line).font(Typo.body).foregroundStyle(Palette.soft)
                }
                .padding(.top, 28)
                if looking {
                    PlaceRadar().frame(maxWidth: .infinity).frame(height: 230)
                } else {
                    if let top { bestCard(top) }
                    if top != nil && !rows.isEmpty { Text(T("Doch woanders?")).font(Typo.strong).foregroundStyle(Palette.ink) }
                    if state.sites.count > 6 {
                        TextField(T("Objekt suchen"), text: $query).font(Typo.body)
                            .padding(.horizontal, 18).frame(height: 48).background(Palette.fill, in: Capsule())
                    }
                    VStack(spacing: 2) { ForEach(rows) { h in row(h) } }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 30)
            .animation(.schifta, value: looking)
        }
        .pageBackground()
        .task {
            if state.location.isUndecided { await state.location.requestAuthorization() }
            let p = await state.location.currentPoint()
            if let lat = p?["lat"] as? Double, let lng = p?["lng"] as? Double { here = CLLocation(latitude: lat, longitude: lng) }
            looking = false
            if best != nil { Haptics.notify(.success) }
        }
    }

    private func bestCard(_ h: Hit) -> some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .top, spacing: 14) {
                SitePhotoBadge(name: h.site.name, size: 60)
                VStack(alignment: .leading, spacing: 3) {
                    Text(h.site.name).font(.pt(22, .heavy)).tracking(-0.4)
                    if let a = h.site.addressLine { Text(a).font(Typo.small).opacity(0.86) }
                }
                Spacer(minLength: 0)
                if let m = h.meters {
                    Text(far(m)).font(.pt(15, .bold)).padding(.horizontal, 11).padding(.vertical, 5).background(Palette.ink.opacity(0.07), in: Capsule())
                }
            }
            .foregroundStyle(Palette.ink)
            Button { Haptics.firm(); pick(h.site.name) } label: {
                HStack(spacing: 9) {
                    Image(systemName: changing ? "checkmark" : "play.fill").font(.mark(16, .heavy))
                    Text(changing ? T("Dieses Objekt nehmen") : T("Schicht hier starten")).font(.pt(18, .bold))
                }
                .foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
            }
            .buttonStyle(PressStyle())
        }
        .padding(20)
        // Ruhige Karte (19.12.2026): helle Fläche mit Tinte, die Objektfarbe nur als Schein in der Ecke.
        .background {
            let shape = RoundedRectangle(cornerRadius: 26, style: .continuous)
            shape.fill(Palette.surface)
                .overlay(RadialGradient(colors: [SiteIconStore.shared.color(for: h.site.name).opacity(0.18), .clear], center: .topTrailing, startRadius: 0, endRadius: 320).clipShape(shape))
        }
        .transition(.scale(scale: 0.95).combined(with: .opacity))
    }

    private func row(_ h: Hit) -> some View {
        let isNow = current != nil && h.site.name == current
        return Button { Haptics.tap(); pick(h.site.name) } label: {
            HStack(spacing: 14) {
                SitePhotoBadge(name: h.site.name, size: 48)
                VStack(alignment: .leading, spacing: 2) {
                    Text(h.site.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    if let a = h.site.addressLine { Text(a).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 8)
                if isNow {
                    Text(T("Gerade")).font(.pt(15, .bold)).foregroundStyle(Palette.soft)
                } else if let m = h.meters {
                    Text(far(m)).font(.pt(15, .bold)).foregroundStyle(Palette.soft)
                }
            }
            .padding(.vertical, 9).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

/// Ruhige Wellen um den eigenen Punkt, solange der Standort gesucht wird.
private struct PlaceRadar: View {
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        TimelineView(.animation(paused: calm)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate / 2.4
            ZStack {
                ForEach(0..<3, id: \.self) { i in
                    let p = (t + Double(i) / 3).truncatingRemainder(dividingBy: 1)
                    Circle().fill(Palette.live.opacity(0.28 * (1 - p))).frame(width: 60 + 150 * p, height: 60 + 150 * p)
                }
                Circle().fill(Palette.live).frame(width: 18, height: 18).padding(5).background(.white, in: Circle())
                    .shadow(color: .black.opacity(0.06), radius: 5, y: 2)
            }
        }
        .accessibilityHidden(true)
    }
}


/// Erst die winkende Hand, dann wechselt sie weich zum Saison-Symbol (Stefan, 16.12.2026):
/// Nikolaus bis Weihnachten, Osterhase zu Ostern, dazu Silvester und Halloween. Sonst bleibt die Hand.
enum Season {
    static func emoji(_ now: Date = Date()) -> String? {
        let cal = Calendar(identifier: .gregorian)
        let c = cal.dateComponents([.year, .month, .day], from: now)
        guard let y = c.year, let m = c.month, let d = c.day else { return nil }
        if let easter = easterSunday(y, cal),
           let from = cal.date(byAdding: .day, value: -7, to: easter),
           let to = cal.date(byAdding: .day, value: 1, to: easter) {
            let today = cal.startOfDay(for: now)
            if today >= from && today <= to { return "🐰" }
        }
        if (m == 12 && d >= 27) || (m == 1 && d <= 2) { return "🎆" }
        if m == 10 && d >= 24 { return "🎃" }
        return nil
    }

    /// Gaußsche Osterformel.
    private static func easterSunday(_ y: Int, _ cal: Calendar) -> Date? {
        let a = y % 19, b = y / 100, c = y % 100
        let d = b / 4, e = b % 4, f = (b + 8) / 25
        let g = (b - f + 1) / 3, h = (19 * a + b - d - g + 15) % 30
        let i = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
        let m = (a + 11 * h + 22 * l) / 451
        let month = (h + l - 7 * m + 114) / 31
        let day = ((h + l - 7 * m + 114) % 31) + 1
        return cal.date(from: DateComponents(year: y, month: month, day: day))
    }
}

struct GreetingMark: View {
    @State private var season = false
    @State private var wave = 0.0
    private let emoji = Season.emoji()
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        ZStack {
            Image(systemName: "hand.wave.fill").font(.pt(25, .heavy))
                // Das einzige Gelb der App (Stefan, 17.12.2026, 17:00 Uhr).
                .foregroundStyle(LinearGradient(colors: [Color(hex: 0xFFD54A), Color(hex: 0xF5B300)], startPoint: .top, endPoint: .bottom))
                .rotationEffect(.degrees(wave), anchor: .bottomTrailing)
                .opacity(season ? 0 : 1).scaleEffect(season ? 0.4 : 1).rotationEffect(.degrees(season ? -24 : 0))
            if let emoji {
                Text(emoji).font(.system(size: 25))
                    .opacity(season ? 1 : 0).scaleEffect(season ? 1 : 0.4).rotationEffect(.degrees(season ? 0 : 24))
            }
        }
        .task {
            // Die Hand winkt zweimal kurz, dann steht sie still.
            if !calm {
                for angle in [16.0, -8, 14, 0] {
                    withAnimation(.easeInOut(duration: 0.22)) { wave = angle }
                    try? await Task.sleep(nanoseconds: 220_000_000)
                }
            }
            guard emoji != nil else { return }
            if !calm { try? await Task.sleep(nanoseconds: 1_600_000_000) }
            withAnimation(calm ? nil : .spring(response: 0.55, dampingFraction: 0.6)) { season = true }
        }
        .accessibilityHidden(true)
    }
}

/// Sagt der Schicht-Karte, dass sie in einer grauen Fläche liegt (dann ist sie weiß).
private struct ShiftCardInsetKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var shiftCardInset: Bool { get { self[ShiftCardInsetKey.self] } set { self[ShiftCardInsetKey.self] = newValue } }
}
