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
    /// Alles abgehakt, aber nie abgegeben, verschwand am nächsten Tag für beide Seiten. Eine Woche lang steht es jetzt hier.
    private var overdue: [SchiftaTask] {
        let week = Fmt.dayKey(Date().addingTimeInterval(-7 * 86400))
        return state.tasks.filter { t in
            let day = t.date ?? ""
            return day < todayKey && (!t.isComplete || (t.stage == .ready && day >= week))
        }
    }
    private var upcoming: [SchiftaTask] { Array(state.tasks.filter { ($0.date ?? "") > todayKey }.prefix(30)) }

    var body: some View {
        if embedded {
            content
        } else {
            NavigationStack { content }
        }
    }

    private var examples: [String] { [T("Fenster putzen morgen"), T("Müllbeutel nachfüllen")] }

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 34) {
                let none = toReview.isEmpty && today.isEmpty && overdue.isEmpty && upcoming.isEmpty && stillWaiting.isEmpty
                if none {
                    // Ging das Laden schief, steht das da, nie „Keine Aufgaben".
                    if state.tasksFailed, state.tasks.isEmpty { LoadFailed { Task { await state.refreshTasks() } }.midScreen() }
                    else {
                        EmptyState(title: T("Keine Aufgaben"), text: T("Sobald dir jemand eine Aufgabe gibt, steht sie hier."),
                                   ways: state.lens == .client ? [] : [NelloWay(T("Aufgabe anlegen")) { state.noteTarget = .task }, NelloWay(T("Material melden")) { state.noteTarget = .material },
                                                                         NelloWay(T("Mit Nello anlegen")) { AvenGate.shared.suggest(examples[0]) }])
                    }
                }
                group(T("Zum Abnehmen"), toReview, tone: .today)
                progress
                group(T("Heute"), todayShown, tone: .today)
                group(T("Wartet auf Abnahme"), stillWaiting, tone: .upcoming)
                group(T("Liegen geblieben"), overdue, tone: .overdue)
                group(T("Demnächst"), upcoming, tone: .upcoming)
                // Nello steht unter dem Inhalt, nicht darüber (Stefan, 31.12.2026, 00:59: „unter dem Stapel eingliedern").
                if state.lens != .client, !none { NelloHint(say: examples) }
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
        // Ist der gewählte Stand leer geworden, zeigt die Seite wieder alles.
        .onChange(of: pickedEmpty) { _, empty in if empty { picked = nil } }
    }

    private enum Pile: Int, CaseIterable { case open, waiting, accepted }
    private func pile(_ t: SchiftaTask) -> Pile { t.stage == .accepted ? .accepted : t.stage == .waiting ? .waiting : .open }
    /// Antippen zeigt in „Heute" nur diesen Stand, noch einmal antippen wieder alles.
    @State private var picked: Pile?
    private var todayShown: [SchiftaTask] { picked.map { p in today.filter { pile($0) == p } } ?? today }
    /// Gezählt wird über den ganzen Tag: bei der Leitung stehen die abgegebenen nicht unter „Heute", sondern unter „Zum Abnehmen".
    /// Vorher sprang die Kachel „In Prüfung" bei ihr sofort zurück, der Tipp tat nichts.
    private var pickedEmpty: Bool {
        guard let p = picked else { return false }
        return !state.tasks.contains { $0.date == todayKey && pile($0) == p }
    }

    /// Der Tag in drei kleinen Kacheln (Stefan, 26.12.2026, 10:08): offen, in Prüfung, abgenommen. Die, um die es gerade
    /// geht, leuchtet im Verlauf der App; der Balken zeigt ihren Anteil am Tag.
    @ViewBuilder private var progress: some View {
        let all = state.tasks.filter { $0.date == todayKey }
        if all.count > 1 {
            let n = Pile.allCases.map { p in all.filter { pile($0) == p }.count }
            let now = picked ?? Pile.allCases.first { n[$0.rawValue] > 0 } ?? .open
            HStack(spacing: 8) {
                tile(.open, T("Offen"), "circle.dashed", n[0], all.count, now)
                tile(.waiting, T("In Prüfung"), "hourglass", n[1], all.count, now)
                tile(.accepted, T("Abgenommen"), "checkmark.seal.fill", n[2], all.count, now)
            }
            .animation(.schifta, value: n)
            .animation(.schifta, value: picked)
        }
    }
    private func tile(_ p: Pile, _ title: String, _ symbol: String, _ n: Int, _ total: Int, _ now: Pile) -> some View {
        let on = p == now && n > 0
        let ink: Color = on ? .white : n == 0 ? Palette.faint : Palette.ink
        return Button {
            Haptics.select()
            picked = picked == p ? nil : p
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center) {
                    Text("\(n)").font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(ink).contentTransition(.numericText(value: Double(n)))
                    Spacer(minLength: 0)
                    Image(systemName: symbol).font(.mark(15, .semibold)).foregroundStyle(on ? Color.white : n == 0 ? Palette.faint : Palette.send)
                        .frame(width: 30, height: 30).background(on ? Color.white.opacity(0.18) : Palette.fill, in: Circle())
                }
                Text(title).font(.pt(14, .medium)).foregroundStyle(on ? Color.white.opacity(0.9) : Palette.soft).lineLimit(1).allowsTightening(true).minimumScaleFactor(0.9)
                    .padding(.top, 2)
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(on ? Color.white.opacity(0.24) : Palette.fill)
                        Capsule().fill(on ? Color.white : Palette.send).frame(width: g.size.width * CGFloat(n) / CGFloat(max(1, total)))
                    }
                }
                .frame(height: 4).padding(.top, 10)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
                if on { DoneGlow().clipShape(shape) } else { shape.fill(Palette.surface) }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .disabled(n == 0)
        .accessibilityElement(children: .ignore).accessibilityLabel(title + ": \(n)").accessibilityAddTraits(picked == p ? [.isButton, .isSelected] : .isButton)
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
        guard let name = state.company?.members?.items.first(where: { $0.email.lowercased() == email })?.displayName else { return nil }
        return Who.shown(name, email)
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
