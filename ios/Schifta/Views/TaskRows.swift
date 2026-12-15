import SwiftUI

// MARK: - Häkchen mit Effekt

/// Abgerundetes Quadrat wie bei Muse. Beim Erledigen füllt es sich kupfer, das Häkchen
/// zeichnet sich, ein kurzer Funken-Ring springt heraus, dazu ein Haptik-Tipp.
struct TaskCheck: View {
    let done: Bool
    let action: () -> Void
    @State private var burst = false
    @State private var pop = false

    var body: some View {
        Button(action: action) {
            ZStack {
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .strokeBorder(done ? Color.clear : Palette.faint.opacity(0.7), lineWidth: 2)
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(Palette.live)
                    .scaleEffect(done ? 1 : 0.2)
                    .opacity(done ? 1 : 0)
                Image(systemName: "checkmark")
                    .font(.system(size: 15, weight: .heavy))
                    .foregroundStyle(.white)
                    .scaleEffect(done ? 1 : 0.2)
                    .opacity(done ? 1 : 0)
                ForEach(0..<8, id: \.self) { i in
                    Circle()
                        .fill(i.isMultiple(of: 2) ? Palette.live : Palette.sun)
                        .frame(width: 5, height: 5)
                        .offset(y: burst ? -26 : -10)
                        .rotationEffect(.degrees(Double(i) * 45))
                        .scaleEffect(burst ? 0.2 : 1)
                        .opacity(burst ? 0 : (done ? 1 : 0))
                }
            }
            .frame(width: 30, height: 30)
            .scaleEffect(pop ? 1.18 : 1)
            .contentShape(Rectangle().inset(by: -8))
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.success, trigger: done) { _, new in new && Haptics.enabled }
        .onChange(of: done) { _, new in
            guard new else { burst = false; return }
            burst = false
            withAnimation(.spring(response: 0.28, dampingFraction: 0.45)) { pop = true }
            withAnimation(.easeOut(duration: 0.55).delay(0.05)) { burst = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) {
                withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { pop = false }
            }
        }
        .animation(.spring(response: 0.32, dampingFraction: 0.62), value: done)
        .accessibilityLabel(done ? T("Erledigt") : T("Offen"))
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: - Mini-Zähler

/// Kleiner „1/2"-Container neben der Aufgabe (Stefan, 15.12.2026); die Zahl rollt live mit.
struct TaskCountChip: View {
    let done: Int
    let total: Int
    private var full: Bool { total > 0 && done >= total }

    var body: some View {
        Text(verbatim: "\(done)/\(total)")
            .font(.system(size: 14, weight: .bold))
            .monospacedDigit()
            .contentTransition(.numericText(value: Double(done)))
            .foregroundStyle(full ? Palette.live : Palette.soft)
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(full ? Palette.live.opacity(0.12) : Palette.fill, in: Capsule())
            .animation(.schifta, value: done)
            .accessibilityLabel(T("%d von %d Bereichen erledigt", done, total))
    }
}

// MARK: - Zeile (ohne Karte, wie Muse)

struct TaskRowView: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    var showDate: Bool = false
    var assignee: String? = nil
    @State private var local: Bool?

    private var done: Bool { local ?? task.isComplete }
    /// Beim Abhaken sofort der Zielstand, sonst der echte Stand der Bereiche.
    private var shownCount: Int { local.map { $0 ? task.totalCount : 0 } ?? task.doneCount }

    private var meta: String {
        var parts: [String] = []
        if showDate, let date = Fmt.date(fromDayKey: task.date) { parts.append(Fmt.dayShort(date)) }
        if let time = task.dueTime, !time.isEmpty { parts.append(T("%@ Uhr", time)) }
        if let site = task.siteName, !site.isEmpty { parts.append(site) }
        if let assignee { parts.append(assignee) }
        var text = parts.joined(separator: " · ")
        if let note = task.note, !note.isEmpty { text += (text.isEmpty ? "" : "\n") + note }
        return text
    }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            TaskCheck(done: done) { toggleAll() }
                .padding(.top, 1)
            NavigationLink {
                TaskDetailView(taskId: task.id)
            } label: {
                VStack(alignment: .leading, spacing: 6) {
                    Text(task.title ?? T("Aufgabe"))
                        .font(.system(size: 22, weight: .semibold))
                        .tracking(-0.3)
                        .foregroundStyle(done ? Palette.faint : Palette.ink)
                        .strikethrough(done, color: Palette.faint)
                        .multilineTextAlignment(.leading)
                    if !meta.isEmpty {
                        Text(meta)
                            .font(.system(size: 17, weight: .medium))
                            .foregroundStyle(Palette.soft.opacity(done ? 0.6 : 1))
                            .multilineTextAlignment(.leading)
                            .lineLimit(3)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if task.totalCount > 1 {
                TaskCountChip(done: shownCount, total: task.totalCount).padding(.top, 3)
            }
            Menu {
                NavigationLink { TaskDetailView(taskId: task.id) } label: { Label(T("Öffnen"), systemImage: "arrow.up.right") }
                Button { toggleAll() } label: {
                    Label(done ? T("Wieder öffnen") : T("Alles erledigt"), systemImage: done ? "arrow.uturn.backward" : "checkmark")
                }
            } label: {
                Image(systemName: "ellipsis")
                    .rotationEffect(.degrees(90))
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(Palette.soft)
                    .frame(width: 30, height: 36)
                    .contentShape(Rectangle())
            }
        }
        .animation(.schifta, value: done)
        .onChange(of: task.isComplete) { _, _ in local = nil }
    }

    private func toggleAll() {
        let target = !done
        local = target
        Task {
            for area in task.areaList where area.isDone != target {
                await state.toggleArea(taskId: task.id, areaId: area.id)
            }
            local = nil
        }
    }
}

// MARK: - Abschnitts-Kopf mit Status-Punkt

struct TaskGroupHeader: View {
    enum Tone { case today, overdue, upcoming }
    let title: String
    let count: Int
    let tone: Tone

    private var color: Color {
        switch tone {
        case .today: return Palette.ink
        case .overdue: return Palette.live
        case .upcoming: return Palette.soft
        }
    }

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle().fill(color.opacity(0.16))
                Circle().fill(color).frame(width: 10, height: 10)
            }
            .frame(width: 34, height: 34)
            Text(title)
                .font(.system(size: 24, weight: .bold))
                .tracking(-0.4)
                .foregroundStyle(color)
            Text("\(count)")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Palette.faint)
            Spacer(minLength: 0)
        }
        .accessibilityAddTraits(.isHeader)
    }
}
