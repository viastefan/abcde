import SwiftUI

/// Aufgaben: heute, offen von früher, demnächst. Antippen öffnet die
/// Bereiche zum Abhaken. Daten: `GET /api/tasks`.
struct TasksView: View {
    @EnvironmentObject private var state: AppState
    var embedded: Bool = false

    private var todayKey: String { Fmt.dayKey(Date()) }

    private var today: [SchiftaTask] { state.tasks.filter { $0.date == todayKey } }
    private var overdue: [SchiftaTask] { state.tasks.filter { ($0.date ?? "") < todayKey && !$0.isComplete } }
    private var upcoming: [SchiftaTask] { Array(state.tasks.filter { ($0.date ?? "") > todayKey }.prefix(30)) }

    var body: some View {
        if embedded {
            content
        } else {
            NavigationStack { content }
        }
    }

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                if today.isEmpty && overdue.isEmpty && upcoming.isEmpty {
                    EmptyState(symbol: "checklist", title: T("Keine Aufgaben"), text: T("Sobald dir jemand eine Aufgabe gibt, steht sie hier."))
                }
                group(T("Heute"), today)
                group(T("Noch offen"), overdue)
                group(T("Demnächst"), upcoming)
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(T("Aufgaben"))
        .toolbar { if !embedded { ToolbarItem(placement: .topBarLeading) { MenuButton() }; ToolbarItem(placement: .topBarTrailing) { PlusMenu() } } }
        .refreshable { await state.refreshTasks() }
        .task { await state.refreshTasks() }
    }

    @ViewBuilder
    private func group(_ title: String, _ items: [SchiftaTask]) -> some View {
        if !items.isEmpty {
            VStack(spacing: 12) {
                SectionTitle(text: title)
                ForEach(items) { task in
                    NavigationLink {
                        TaskDetailView(taskId: task.id)
                    } label: {
                        TaskCard(task: task, showDate: task.date != todayKey, assignee: assigneeName(task))
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }

    /// Die Leitung sieht alle Aufgaben der Firma, darum steht dabei, wer sie hat.
    private func assigneeName(_ task: SchiftaTask) -> String? {
        guard state.lens == .admin, let email = task.forEmail?.lowercased() else { return nil }
        return state.company?.members?.items.first { $0.email.lowercased() == email }?.displayName
    }
}

struct TaskCard: View {
    let task: SchiftaTask
    var showDate: Bool = false
    var assignee: String? = nil

    private var meta: String {
        var parts: [String] = []
        if showDate, let date = Fmt.date(fromDayKey: task.date) { parts.append(Fmt.dayShort(date)) }
        if let time = task.dueTime, !time.isEmpty { parts.append(T("%@ Uhr", time)) }
        if let site = task.siteName, !site.isEmpty { parts.append(site) }
        if let assignee { parts.append(assignee) }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Card(padding: 18) {
            HStack(spacing: 14) {
                Image(systemName: task.isComplete ? "checkmark.circle.fill" : "circle")
                    .font(.system(.title2, design: .default, weight: .semibold))
                    .foregroundStyle(task.isComplete ? Palette.live : Palette.faint)
                VStack(alignment: .leading, spacing: 4) {
                    Text(task.title ?? T("Aufgabe"))
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                        .multilineTextAlignment(.leading)
                    if !meta.isEmpty {
                        Text(meta)
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 8)
                if task.totalCount > 0 {
                    Text("\(task.doneCount)/\(task.totalCount)")
                        .font(Typo.strong)
                        .monospacedDigit()
                        .foregroundStyle(task.isComplete ? Palette.live : Palette.ink)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Eine Aufgabe mit ihren Bereichen. Abhaken: `PATCH /api/tasks`
/// (`action: "toggle"`, `areaId`, `done`).
struct TaskDetailView: View {
    @EnvironmentObject private var state: AppState
    let taskId: String

    private var task: SchiftaTask? { state.tasks.first { $0.id == taskId } }

    var body: some View {
        ScrollView {
            if let task {
                VStack(alignment: .leading, spacing: 20) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(task.title ?? T("Aufgabe"))
                            .font(Typo.largeTitle)
                            .foregroundStyle(Palette.ink)
                        if let site = task.siteName, !site.isEmpty {
                            Text(site)
                                .font(Typo.body)
                                .foregroundStyle(Palette.soft)
                        }
                        if let note = task.note, !note.isEmpty {
                            Text(note)
                                .font(Typo.body)
                                .foregroundStyle(Palette.soft)
                        }
                    }

                    if task.totalCount > 0 {
                        ProgressView(value: Double(task.doneCount), total: Double(task.totalCount))
                            .tint(Palette.live)
                            .accessibilityLabel(T("%d von %d erledigt", task.doneCount, task.totalCount))
                    }

                    VStack(spacing: 10) {
                        ForEach(task.areaList) { area in
                            Button {
                                Task { await state.toggleArea(taskId: task.id, areaId: area.id) }
                            } label: {
                                Card(padding: 18) {
                                    HStack(spacing: 14) {
                                        Image(systemName: area.isDone ? "checkmark.circle.fill" : "circle")
                                            .font(.system(.title2, design: .default, weight: .semibold))
                                            .foregroundStyle(area.isDone ? Palette.live : Palette.faint)
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(area.label ?? T("Bereich"))
                                                .font(Typo.strong)
                                                .foregroundStyle(area.isDone ? Palette.soft : Palette.ink)
                                                .strikethrough(area.isDone, color: Palette.faint)
                                                .multilineTextAlignment(.leading)
                                            if let note = area.note, !note.isEmpty {
                                                Text(note)
                                                    .font(Typo.small)
                                                    .foregroundStyle(Palette.soft)
                                                    .multilineTextAlignment(.leading)
                                            }
                                        }
                                        Spacer(minLength: 0)
                                    }
                                }
                            }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel(area.label ?? T("Bereich"))
                            .accessibilityValue(area.isDone ? T("Erledigt") : T("Offen"))
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
                .animation(.schifta, value: task.doneCount)
            } else {
                EmptyState(symbol: "checklist", title: T("Diese Aufgabe gibt es nicht mehr"))
            }
        }
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
    }
}
