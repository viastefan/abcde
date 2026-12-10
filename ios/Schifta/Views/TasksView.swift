import SwiftUI

/// AUFGABEN: heutige Aufgaben mit Bereichs-Checklisten — jeder Bereich
/// trägt sein Icon in seiner Farbe, Abhaken läuft über die echte API
/// (PATCH /api/tasks, Aktion „toggle") und der Fortschritts-Ring zählt mit.
struct TasksView: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if state.isPreview { PreviewBanner() }

                    if !state.todayTasks.isEmpty {
                        section(title: "Heute", tasks: state.todayTasks)
                    }
                    let open = state.tasks.filter { task in
                        task.date < todayString && !task.isComplete
                    }
                    if !open.isEmpty {
                        section(title: "Noch offen", tasks: open)
                    }
                    if state.todayTasks.isEmpty && open.isEmpty {
                        EmptyState(symbol: "checklist", title: "Keine Aufgaben für heute.")
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 24)
            }
            .background(SchiftaTheme.paper)
            .navigationTitle("Aufgaben")
            .navigationBarTitleDisplayMode(.large)
            .refreshable { await state.reload() }
        }
    }

    private var todayString: String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    private func section(title: String, tasks: [SchiftaTask]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title)
                .schiftaSection()
                .foregroundStyle(SchiftaTheme.ink)
            ForEach(tasks) { task in
                taskCard(task)
            }
        }
    }

    private func taskCard(_ task: SchiftaTask) -> some View {
        SchiftaCard {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 16) {
                    ProgressRing(done: task.doneCount, total: task.areas.count, size: 52)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(task.title)
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.ink)
                        HStack(spacing: 10) {
                            Text(task.date)
                            if let due = task.dueTime { Text("bis \(due) Uhr") }
                        }
                        .schiftaCaption()
                        .foregroundStyle(SchiftaTheme.soft)
                    }
                    Spacer()
                    if task.isComplete {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(SchiftaTheme.live)
                            .font(.system(size: 24))
                    }
                }
                if let note = task.note {
                    Text(note).schiftaBody().foregroundStyle(SchiftaTheme.soft)
                }
                Divider()
                VStack(spacing: 2) {
                    ForEach(task.areas) { area in
                        Button {
                            Task { await state.toggleArea(task: task, area: area) }
                        } label: {
                            AreaRow(areaKey: area.icon, label: area.label, done: area.done)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}
