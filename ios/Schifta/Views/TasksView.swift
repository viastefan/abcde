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
            VStack(alignment: .leading, spacing: 34) {
                if today.isEmpty && overdue.isEmpty && upcoming.isEmpty {
                    EmptyState(symbol: "checklist", title: T("Keine Aufgaben"), text: T("Sobald dir jemand eine Aufgabe gibt, steht sie hier."))
                }
                group(T("Heute"), today, tone: .today)
                group(T("Noch offen"), overdue, tone: .overdue)
                group(T("Demnächst"), upcoming, tone: .upcoming)
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Aufgaben"))
        .toolbar { if !embedded { MenuToolbar(); PlusToolbar() } }
        .refreshable { await state.refreshTasks() }
        .task { await state.refreshTasks() }
    }

    @ViewBuilder
    private func group(_ title: String, _ items: [SchiftaTask], tone: TaskGroupHeader.Tone) -> some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 22) {
                TaskGroupHeader(title: title, count: items.count, tone: tone)
                ForEach(items) { task in
                    TaskRowView(task: task, showDate: task.date != todayKey, assignee: assigneeName(task))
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
