import SwiftUI

/// Aufgaben: heute, offen von früher, demnächst. Antippen öffnet die
/// Bereiche zum Abhaken. Daten: `GET /api/tasks`.
struct TasksView: View {
    @EnvironmentObject private var state: AppState
    var embedded: Bool = false

    private var todayKey: String { Fmt.dayKey(Date()) }

    /// Leitung: was abgegeben ist und auf die Abnahme wartet, steht ganz oben, egal von welchem Tag.
    private var toReview: [SchiftaTask] { state.lens == .admin ? state.tasks.filter { $0.stage == .waiting } : [] }
    private var today: [SchiftaTask] { state.tasks.filter { $0.date == todayKey && !(state.lens == .admin && $0.stage == .waiting) } }
    /// Früher abgegeben, aber noch ohne Entscheidung: die Person sieht, dass es noch läuft.
    private var stillWaiting: [SchiftaTask] { state.lens == .admin ? [] : state.tasks.filter { ($0.date ?? "") < todayKey && $0.stage == .waiting && ($0.date ?? "") >= Fmt.dayKey(Date().addingTimeInterval(-7 * 86400)) } }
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
                if toReview.isEmpty && today.isEmpty && overdue.isEmpty && upcoming.isEmpty && stillWaiting.isEmpty {
                    EmptyState(symbol: "checklist", title: T("Keine Aufgaben"), text: T("Sobald dir jemand eine Aufgabe gibt, steht sie hier."))
                }
                group(T("Zum Abnehmen"), toReview, tone: .today)
                progress
                group(T("Heute"), today, tone: .today)
                group(T("Wartet auf Abnahme"), stillWaiting, tone: .upcoming)
                group(T("Liegen geblieben"), overdue, tone: .overdue)
                group(T("Demnächst"), upcoming, tone: .upcoming)
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .avenPullAtEnd(state.lens != .client)
        .pageBackground()
        .pageTitle(T("Aufgaben"))
        .toolbar { if !embedded { MenuToolbar() }; if !embedded || state.lens == .admin { PlusToolbar(place: .tasks) } }
        .refreshable { await state.refreshTasks() }
        .task { await state.refreshTasks() }
    }

    /// Der Tag auf einen Blick: offen, wartet, abgenommen, mit einem Balken, der live mitläuft.
    @ViewBuilder private var progress: some View {
        let all = state.tasks.filter { $0.date == todayKey }
        if all.count > 1 {
            let ok = all.filter { $0.stage == .accepted }.count, wait = all.filter { $0.stage == .waiting }.count, open = all.count - ok - wait
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top, spacing: 8) { fact(open, T("Offen")); fact(wait, T("In Prüfung")); fact(ok, T("Abgenommen")) }
                GeometryReader { g in
                    let w = g.size.width
                    ZStack(alignment: .leading) {
                        Capsule().fill(Palette.fill)
                        Capsule().fill(Palette.send.opacity(0.38)).frame(width: w * CGFloat(ok + wait) / CGFloat(all.count))
                        Capsule().fill(Palette.action).frame(width: w * CGFloat(ok) / CGFloat(all.count))
                    }
                }
                .frame(height: 8)
            }
            .padding(18)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            .animation(.schifta, value: ok * 100 + wait)
            .accessibilityElement(children: .combine)
        }
    }
    private func fact(_ n: Int, _ t: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(n)").font(.pt(22, .heavy)).tracking(-0.4).monospacedDigit().foregroundStyle(n == 0 ? Palette.faint : Palette.ink).contentTransition(.numericText())
            Text(t).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func group(_ title: String, _ items: [SchiftaTask], tone: TaskGroupHeader.Tone) -> some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                TaskGroupHeader(title: title, count: items.count, tone: tone)
                TaskSiteGroups(tasks: items, large: true) { task in
                    TaskRowView(task: task, showDate: task.date != todayKey, assignee: assigneeName(task), hideSite: true, large: true)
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
                    .font(.pt(22, .bold))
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
                if task.totalCount > 1 { TaskCountChip(done: task.doneCount, total: task.totalCount) }
            }
        }
        .accessibilityElement(children: .combine)
    }
}
