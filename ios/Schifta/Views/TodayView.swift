import SwiftUI

/// HEUTE-DASHBOARD — oben „Was heute ansteht", darunter modulare Kacheln,
/// JE ROLLE mit eigenen Inhalten (Leitbild: @joisoftware-Heute-Dashboard):
/// - Arbeitskraft: laufende Schicht, heutige Aufgaben, heutige Zeiten.
/// - Admin: Team-Stand (anwesend/geplant/offene Aufgaben), Team-Liste, letzte Kontrollen.
/// - Client: eigene Objekte, letzte Kontrollen, Kontrolle eintragen.
struct TodayView: View {
    @EnvironmentObject private var state: AppState
    @State private var closeoutShift: Shift?
    @State private var inspectionSite: JobSite?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header
                    if state.isPreview { PreviewBanner() }

                    switch state.lens {
                    case .worker: workerModules
                    case .admin: adminModules
                    case .client: clientModules
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                .padding(.bottom, 24)
            }
            .background(SchiftaTheme.paper)
            .navigationBarTitleDisplayMode(.inline)
            .refreshable { await state.reload() }
            .safeAreaInset(edge: .bottom) {
                if state.lens != .client { ComposerView() }
            }
            .sheet(item: $closeoutShift) { shift in
                CloseoutView(shift: shift, mode: .addLater)
            }
            .sheet(item: $inspectionSite) { site in
                InspectionFormView(preselectedSite: site.name)
            }
        }
    }

    // MARK: Kopf

    private var header: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(greeting)
                .schiftaTitle()
                .foregroundStyle(SchiftaTheme.ink)
            Text(dateLabel)
                .schiftaBody()
                .foregroundStyle(SchiftaTheme.soft)
        }
    }

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: Date())
        let part = hour < 11 ? "Guten Morgen" : (hour < 18 ? "Guten Tag" : "Guten Abend")
        let first = state.userName.split(separator: " ").first.map(String.init) ?? ""
        return first.isEmpty ? part : "\(part), \(first)"
    }

    private var dateLabel: String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "EEEE, d. MMMM"
        return f.string(from: Date())
    }

    // MARK: Arbeitskraft

    @ViewBuilder
    private var workerModules: some View {
        if let active = state.activeShift {
            SchiftaCard {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 8) {
                        StatusDot(color: active.status == "paused" ? SchiftaTheme.pause : SchiftaTheme.live)
                        Text(active.status == "paused" ? "Pause läuft" : "Schicht läuft")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.soft)
                    }
                    TimelineView(.periodic(from: .now, by: 10)) { context in
                        Text(ISODate.duration(active.netMs(now: context.date)))
                            .schiftaHero()
                            .foregroundStyle(SchiftaTheme.ink)
                    }
                    if let label = active.label {
                        Text(label).schiftaBody().foregroundStyle(SchiftaTheme.soft)
                    }
                }
            }
        }

        if !state.todayTasks.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Heute anstehend")
                    .schiftaSection()
                    .foregroundStyle(SchiftaTheme.ink)
                ForEach(state.todayTasks) { task in
                    SchiftaCard {
                        HStack(spacing: 16) {
                            ProgressRing(done: task.doneCount, total: task.areas.count)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(task.title)
                                    .font(.system(size: 17, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.ink)
                                if let due = task.dueTime {
                                    Text("Bis \(due) Uhr")
                                        .schiftaCaption()
                                        .foregroundStyle(SchiftaTheme.soft)
                                }
                            }
                            Spacer()
                            if task.isComplete {
                                Image(systemName: "checkmark.circle.fill")
                                    .foregroundStyle(SchiftaTheme.live)
                                    .font(.system(size: 22))
                            }
                        }
                    }
                }
            }
        }

        let done = state.todayShifts.filter { $0.status == "done" }
        if !done.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Heute erledigt")
                    .schiftaSection()
                    .foregroundStyle(SchiftaTheme.ink)
                ForEach(done) { shift in
                    SchiftaCard {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text("\(ISODate.timeLabel(shift.startAt)) – \(ISODate.timeLabel(shift.endAt)) Uhr")
                                    .font(.system(size: 16, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.ink)
                                Spacer()
                                Text(ISODate.duration(shift.netMs()))
                                    .font(.system(size: 16, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.soft)
                            }
                            if let label = shift.label {
                                Text(label).schiftaCaption().foregroundStyle(SchiftaTheme.soft)
                            }
                            if let closeout = shift.closeout {
                                HStack(spacing: 7) {
                                    StatusDot(color: closeout.condition.dotColor, size: 8)
                                    Text(closeout.condition.label)
                                        .font(.system(size: 14, weight: .medium))
                                        .foregroundStyle(SchiftaTheme.soft)
                                }
                            } else {
                                Button {
                                    closeoutShift = shift
                                } label: {
                                    Label("Abschluss ergänzen", systemImage: "square.and.pencil")
                                        .font(.system(size: 14, weight: .semibold))
                                }
                                .foregroundStyle(SchiftaTheme.ink)
                            }
                        }
                    }
                }
            }
        }

        if state.activeShift == nil && state.todayTasks.isEmpty && done.isEmpty {
            EmptyState(symbol: "calendar", title: "Heute steht noch nichts an.")
        }
    }

    // MARK: Admin

    @ViewBuilder
    private var adminModules: some View {
        if let overview = state.overview {
            SchiftaCard {
                HStack(spacing: 0) {
                    statBlock(value: "\(overview.summary.present)", label: "Anwesend")
                    statBlock(value: "\(overview.summary.plannedToday)", label: "Geplant")
                    statBlock(value: "\(overview.summary.openTasks)", label: "Offene Aufgaben")
                }
            }

            VStack(alignment: .leading, spacing: 12) {
                Text("Team heute")
                    .schiftaSection()
                    .foregroundStyle(SchiftaTheme.ink)
                ForEach(overview.members) { member in
                    SchiftaCard {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(spacing: 8) {
                                StatusDot(color: member.active != nil ? SchiftaTheme.live : SchiftaTheme.line)
                                Text(member.name)
                                    .font(.system(size: 17, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.ink)
                                Spacer()
                                if let active = member.active {
                                    Text("seit \(ISODate.timeLabel(active.startAt))")
                                        .schiftaCaption()
                                        .foregroundStyle(SchiftaTheme.soft)
                                }
                            }
                            if let active = member.active, let label = active.label {
                                Text(label).schiftaCaption().foregroundStyle(SchiftaTheme.soft)
                            }
                            ForEach(member.todayPlan, id: \.title) { plan in
                                Text("\(plan.startTime)\(plan.endTime.map { " – \($0)" } ?? "") · \(plan.title)")
                                    .schiftaCaption()
                                    .foregroundStyle(SchiftaTheme.soft)
                            }
                            ForEach(member.tasksToday, id: \.title) { progress in
                                HStack(spacing: 8) {
                                    ProgressRing(done: progress.done, total: progress.total, size: 30)
                                    Text(progress.title)
                                        .schiftaCaption()
                                        .foregroundStyle(SchiftaTheme.soft)
                                }
                            }
                        }
                    }
                }
            }
        } else {
            EmptyState(symbol: "person.3", title: "Noch keine Firma oder kein Team angelegt.")
        }

        recentInspections
    }

    private func statBlock(value: String, label: String) -> some View {
        VStack(spacing: 4) {
            Text(value)
                .font(.system(size: 32, weight: .bold))
                .foregroundStyle(SchiftaTheme.ink)
            Text(label)
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(SchiftaTheme.soft)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: Client

    @ViewBuilder
    private var clientModules: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Deine Objekte")
                .schiftaSection()
                .foregroundStyle(SchiftaTheme.ink)
            if state.sites.isEmpty {
                EmptyState(symbol: "building.2", title: "Dir ist noch kein Objekt zugeordnet.")
            }
            ForEach(state.sites) { site in
                SchiftaCard {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(site.name)
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.ink)
                        if let last = state.inspections.first(where: { $0.site == site.name }) {
                            Text("Letzte Kontrolle: \(ISODate.timeLabel(last.at)) Uhr · \(last.doneCount)/\(last.areas.count) Bereiche")
                                .schiftaCaption()
                                .foregroundStyle(SchiftaTheme.soft)
                        } else {
                            Text("Noch keine Kontrolle eingetragen.")
                                .schiftaCaption()
                                .foregroundStyle(SchiftaTheme.soft)
                        }
                        Button {
                            inspectionSite = site
                        } label: {
                            Label("Kontrolle eintragen", systemImage: "clipboard")
                                .font(.system(size: 15, weight: .semibold))
                        }
                        .foregroundStyle(SchiftaTheme.ink)
                    }
                }
            }
        }

        recentInspections
    }

    // MARK: Kontrollen (Admin + Client)

    @ViewBuilder
    private var recentInspections: some View {
        if !state.inspections.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Letzte Kontrollen")
                    .schiftaSection()
                    .foregroundStyle(SchiftaTheme.ink)
                ForEach(state.inspections.prefix(3)) { inspection in
                    InspectionCard(inspection: inspection)
                }
            }
        }
    }
}

/// Eine Kontrolle als ruhige Karte (Objekt, wer, Bereiche mit Zustand).
struct InspectionCard: View {
    let inspection: Inspection

    var body: some View {
        SchiftaCard {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(inspection.site)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(SchiftaTheme.ink)
                    Spacer()
                    Text(ISODate.timeLabel(inspection.at) + " Uhr")
                        .schiftaCaption()
                        .foregroundStyle(SchiftaTheme.faint)
                }
                Text("\(inspection.byRole == "client" ? "Kontrolle" : "Rundgang") · \(inspection.byName)")
                    .schiftaCaption()
                    .foregroundStyle(SchiftaTheme.soft)
                ForEach(inspection.areas, id: \.label) { area in
                    HStack(spacing: 8) {
                        Image(systemName: area.done ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(area.done ? SchiftaTheme.live : SchiftaTheme.faint)
                            .font(.system(size: 15))
                        Text(area.label)
                            .font(.system(size: 15))
                            .foregroundStyle(SchiftaTheme.ink)
                        Spacer()
                        if let condition = area.condition {
                            HStack(spacing: 5) {
                                StatusDot(color: condition.dotColor, size: 7)
                                Text(condition.shortLabel)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(SchiftaTheme.soft)
                            }
                        }
                    }
                }
                if let note = inspection.note {
                    Text(note).schiftaBody().foregroundStyle(SchiftaTheme.soft)
                }
            }
        }
    }
}
