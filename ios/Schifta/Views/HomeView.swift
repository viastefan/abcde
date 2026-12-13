import SwiftUI

/// Heute, für alle, die arbeiten: die Schicht-Karte mit der runden
/// Start-Taste, darunter was heute geplant und gearbeitet ist.
struct HomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var selectedSite: String?
    @State private var showLocationIntro = false
    @State private var confirmEnd = false
    /// Projekt-Filter wie im Web (Stefan, 14.12.2026): leer = alle Projekte.
    @AppStorage("schifta.activeSite") private var activeSite: String = ""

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

    private var openTaskCount: Int {
        state.tasks.filter { !$0.isComplete && ($0.date ?? "") <= todayKey && inSite($0.siteName) }.count
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(state.firstName.isEmpty ? T("Hallo") : T("Hallo %@", state.firstName))
                            .font(Typo.largeTitle)
                            .foregroundStyle(Palette.ink)
                        Text(Fmt.dayLong(Date()))
                            .font(Typo.body)
                            .foregroundStyle(Palette.soft)
                    }

                    ShiftCard(
                        shift: state.activeShift,
                        sites: state.sites,
                        selectedSite: $selectedSite,
                        busy: state.busyShift,
                        onStart: startTapped,
                        onPause: { act("pause") },
                        onResume: { act("resume") },
                        onEnd: { confirmEnd = true }
                    )

                    if openTaskCount > 0 {
                        Card(padding: 18) {
                            HStack(spacing: 14) {
                                Image(systemName: "checklist")
                                    .font(.system(.title3, design: .default, weight: .semibold))
                                    .foregroundStyle(Palette.primary)
                                Text(openTaskCount == 1 ? T("1 Aufgabe ist offen") : T("%d Aufgaben sind offen", openTaskCount))
                                    .font(Typo.strong)
                                    .foregroundStyle(Palette.ink)
                                Spacer(minLength: 0)
                            }
                        }
                    }

                    if !todayPlan.isEmpty {
                        VStack(spacing: 12) {
                            SectionTitle(text: T("Heute geplant"))
                            ForEach(todayPlan) { entry in
                                PlanCard(entry: entry)
                            }
                        }
                    }

                    if !todayShifts.isEmpty {
                        VStack(spacing: 12) {
                            SectionTitle(text: T("Heute gearbeitet"))
                            ForEach(todayShifts) { shift in
                                ShiftRowCard(shift: shift)
                            }
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
            }
            .pageBackground()
            .refreshable { await state.refreshAll() }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { projectMenu }
                ToolbarItem(placement: .topBarTrailing) { InboxBell() }
            }
            .task {
                // Solange die Seite sichtbar ist: alle 20 Sekunden den Stand holen.
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 20_000_000_000)
                    if Task.isCancelled { break }
                    await state.refreshShifts()
                }
            }
        }
        .sheet(isPresented: $showLocationIntro) {
            LocationIntroSheet {
                showLocationIntro = false
                Task {
                    await state.location.requestAuthorization()
                    await state.startShift(label: selectedSite)
                }
            }
        }
        .confirmationDialog(T("Schicht beenden?"), isPresented: $confirmEnd, titleVisibility: .visible) {
            Button(T("Schicht beenden")) { act("stop") }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    /// Natives Projekt-Menü (Stefan, 14.12.2026, 00:33 Uhr): echtes
    /// SwiftUI-`Menu` — ab iOS 26 zeichnet das System es in Liquid Glass,
    /// Haken am gewählten Projekt, „Alle Projekte" oben.
    private var projectMenu: some View {
        Menu {
            Picker(T("Projekt"), selection: $activeSite) {
                Label(T("Alle Projekte"), systemImage: "square.grid.2x2").tag("")
                ForEach(state.sites) { site in
                    Text(site.name).tag(site.name)
                }
            }
            .pickerStyle(.inline)
        } label: {
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(state.company?.company?.name ?? "Schifta")
                        .font(.system(size: 16, weight: .heavy))
                        .foregroundStyle(Palette.ink)
                        .lineLimit(1)
                    Text(activeSite.isEmpty ? T("Alle Projekte") : activeSite)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Palette.soft)
                        .lineLimit(1)
                }
                Image(systemName: "chevron.up.chevron.down")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(Palette.soft)
            }
            .fixedSize()
        }
        .menuOrder(.fixed)
        .accessibilityLabel(T("Projekt wählen"))
    }

    /// Start: beim ersten Mal erst erklären, dann fragt das System nach dem Standort.
    private func startTapped() {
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

// MARK: - Schicht-Karte

struct ShiftCard: View {
    let shift: Shift?
    let sites: [JobSite]
    @Binding var selectedSite: String?
    let busy: Bool
    let onStart: () -> Void
    let onPause: () -> Void
    let onResume: () -> Void
    let onEnd: () -> Void

    @ScaledMetric(relativeTo: .largeTitle) private var timerSize: CGFloat = 54

    var body: some View {
        Group {
            if let shift {
                Card(padding: 24) { running(shift) }
            } else {
                idle
                    .padding(24)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(
                        LinearGradient(colors: [Color(hex: 0xD96D2F), Color(hex: 0xC2581F), Color(hex: 0xA3441A)], startPoint: .topLeading, endPoint: .bottomTrailing),
                        in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    )
                    .shadow(color: Color(hex: 0x963C12).opacity(0.35), radius: 22, y: 14)
            }
        }
        .animation(.schifta, value: shift?.status)
    }

    private var idle: some View {
        VStack(spacing: 22) {
            Text(T("Bereit für die Schicht"))
                .font(Typo.title)
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, alignment: .leading)

            if !sites.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(sites) { site in
                            let isSelected = selectedSite == site.name
                            Button {
                                selectedSite = isSelected ? nil : site.name
                            } label: {
                                Text(site.name)
                                    .font(Typo.small.weight(.semibold))
                                    .foregroundStyle(isSelected ? Color(hex: 0xA3441A) : .white)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 11)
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

            Button(action: onStart) {
                ZStack {
                    Circle().fill(Color.white)
                        .shadow(color: Color(hex: 0x5A1E06).opacity(0.4), radius: 16, y: 10)
                    if busy {
                        ProgressView().tint(Color(hex: 0xC2581F))
                    } else {
                        Image(systemName: "play.fill")
                            .font(.system(size: 40, weight: .bold))
                            .foregroundStyle(Color(hex: 0xC2581F))
                            .offset(x: 3)
                    }
                }
                .frame(width: 116, height: 116)
            }
            .buttonStyle(PressStyle())
            .disabled(busy)
            .accessibilityLabel(T("Schicht starten"))
            .padding(.vertical, 4)
        }
    }

    private func running(_ shift: Shift) -> some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 10) {
                StatusDot(color: shift.isPaused ? Palette.field : Palette.live)
                Text(shift.isPaused ? T("Pause") : (shift.label ?? T("Schicht läuft")))
                    .font(Typo.title)
                    .foregroundStyle(Palette.ink)
                    .lineLimit(2)
            }

            TimelineView(.periodic(from: .now, by: 1)) { context in
                Text(Fmt.clock(ms: shift.netMs(now: context.date)))
                    .font(.system(size: timerSize, weight: .heavy))
                    .monospacedDigit()
                    .foregroundStyle(Palette.ink)
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .accessibilityLabel(T("Arbeitszeit %@", Fmt.duration(ms: shift.netMs(now: context.date))))
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(T("Beginn %@ Uhr", Fmt.time(iso: shift.startAt)))
                if shift.isPaused, let label = shift.label {
                    Text(label)
                }
                if shift.breakMs() >= 60_000 {
                    Text(T("Pause bisher %@", Fmt.duration(ms: shift.breakMs())))
                }
            }
            .font(Typo.body)
            .foregroundStyle(Palette.soft)

            HStack(spacing: 12) {
                if shift.isPaused {
                    QuietButton(title: T("Weiter"), systemImage: "play.fill", action: onResume)
                } else {
                    QuietButton(title: T("Pause"), systemImage: "pause.fill", action: onPause)
                }
                PrimaryButton(title: T("Beenden"), isLoading: busy, action: onEnd)
            }
        }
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

    var body: some View {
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
