import SwiftUI

// MARK: - Häkchen mit Effekt

/// Schlichter Kreis: erledigt in Kupfer, das Häkchen in der Farbe des Grundes (dunkel bei Dunkel).
/// Nur im Moment des Abhakens springt ein kurzer Funken-Ring heraus, dazu ein Haptik-Tipp.
struct TaskCheck: View {
    let done: Bool
    let action: () -> Void
    @State private var burst = false
    /// Funken nur beim Abhaken, nie auf schon erledigten Zeilen.
    @State private var sparks = false
    @State private var pop = false

    var body: some View {
        Button(action: action) {
            ZStack {
                // Immer Kreise (Stefan, 15.12.2026).
                Circle()
                    .strokeBorder(done ? Color.clear : Palette.faint.opacity(0.7), lineWidth: 2)
                Circle()
                    .fill(Palette.live)
                    .scaleEffect(done ? 1 : 0.2)
                    .opacity(done ? 1 : 0)
                Image(systemName: "checkmark")
                    .font(.mark(13, .heavy))
                    .foregroundStyle(Palette.paper)
                    .scaleEffect(done ? 1 : 0.2)
                    .opacity(done ? 1 : 0)
                ForEach(0..<8, id: \.self) { i in
                    Circle()
                        .fill(i.isMultiple(of: 2) ? Palette.live : Palette.sun)
                        .frame(width: 5, height: 5)
                        .offset(y: burst ? -26 : -10)
                        .rotationEffect(.degrees(Double(i) * 45))
                        .scaleEffect(burst ? 0.2 : 1)
                        .opacity(sparks && !burst ? 1 : 0)
                }
            }
            .frame(width: 26, height: 26)
            .scaleEffect(pop ? 1.18 : 1)
            .contentShape(Rectangle().inset(by: -8))
        }
        .buttonStyle(PressStyle())
        .sensoryFeedback(.success, trigger: done) { _, new in new && Haptics.enabled }
        .onChange(of: done) { _, new in
            guard new else { sparks = false; burst = false; return }
            sparks = true
            burst = false
            withAnimation(.spring(response: 0.28, dampingFraction: 0.45)) { pop = true }
            withAnimation(.easeOut(duration: 0.55).delay(0.05)) { burst = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) {
                withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { pop = false }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { sparks = false }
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
            .font(.pt(14, .bold))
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

// MARK: - Aufgaben je Objekt

/// Aufgaben am selben Objekt liegen zusammen in einem Kasten, Bild und Name stehen nur einmal oben (Stefan, 26.12.2026, 08:05).
struct TaskSiteGroups<Row: View>: View {
    @EnvironmentObject private var state: AppState
    let tasks: [SchiftaTask]
    /// Auf der Aufgaben-Seite groß: Objekt mit Bild und Adresse, auf „Heute" klein.
    var large = false
    @ViewBuilder let row: (SchiftaTask) -> Row

    private struct Pack: Identifiable { let id: String; let name: String; var tasks: [SchiftaTask] }
    private var packs: [Pack] {
        var out: [Pack] = []
        for t in tasks {
            let name = (t.siteName ?? "").trimmingCharacters(in: .whitespaces)
            if let i = out.firstIndex(where: { $0.id == name.lowercased() }) { out[i].tasks.append(t) }
            else { out.append(Pack(id: name.lowercased(), name: name, tasks: [t])) }
        }
        return out
    }

    @ViewBuilder private func siteHead(_ name: String) -> some View {
        let site = state.sites.first { $0.name.lowercased() == name.lowercased() }
        let head = HStack(spacing: 13) {
            SitePhotoBadge(name: name, size: 54)
            VStack(alignment: .leading, spacing: 1) {
                Text(name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                if let l = site?.addressLine { Text(l).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
        if let site {
            NavigationLink { ObjectDetailView(row: ObjectRow(id: site.id, name: site.name, city: site.city, address: site.addressLine)) } label: { head }.buttonStyle(PressStyle())
        } else { head }
    }

    var body: some View {
        VStack(spacing: 8) {
            ForEach(packs) { p in
                VStack(alignment: .leading, spacing: large ? 22 : 14) {
                    if !p.name.isEmpty {
                        if large { siteHead(p.name) } else {
                            HStack(spacing: 9) {
                                SitePhotoBadge(name: p.name, size: 26)
                                Text(p.name).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                        }
                    }
                    ForEach(p.tasks) { t in row(t).transition(.opacity) }
                }
                .padding(large ? 18 : 14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: large ? 26 : 22, style: .continuous))
            }
        }
    }
}


// MARK: - Zeile

struct TaskRowView: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    var showDate: Bool = false
    var assignee: String? = nil
    /// Im Objekt-Kasten steht der Name schon oben und in der Zeile nicht noch einmal.
    var hideSite = false
    /// Aufgaben-Seite (Stefan, 26.12.2026, 08:33): größer, der ganze Titel in bis zu zwei Zeilen, und jeder Bereich lässt sich
    /// direkt hier abhaken, ohne die Aufgabe zu öffnen.
    var large = false
    @State private var local: Bool?

    private var done: Bool { local ?? task.isComplete }
    /// Beim Abhaken sofort der Zielstand, sonst der echte Stand der Bereiche.
    private var shownCount: Int { local.map { $0 ? task.totalCount : 0 } ?? task.doneCount }

    private var meta: String {
        var parts: [String] = []
        if showDate, let date = Fmt.date(fromDayKey: task.date) { parts.append(Fmt.dayShort(date)) }
        if let time = task.dueTime, !time.isEmpty { parts.append(T("%@ Uhr", time)) }
        if !hideSite, let site = task.siteName, !site.isEmpty { parts.append(site) }
        if let assignee { parts.append(assignee) }
        var text = parts.joined(separator: " · ")
        if let note = task.note, !note.isEmpty { text += (text.isEmpty ? "" : "\n") + note }
        return text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            line
            if large, !done, task.areaList.count > 1 {
                ForEach(task.areaList) { a in areaLine(a) }.transition(.opacity)
            }
        }
        .animation(.schifta, value: done)
    }

    private func areaLine(_ a: TaskArea) -> some View {
        Button { Haptics.select(); Task { await state.toggleArea(taskId: task.id, areaId: a.id) } } label: {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 7, style: .continuous).fill(a.isDone ? Palette.action : Palette.fill)
                    if a.isDone { Image(systemName: "checkmark").font(.mark(11, .heavy)).foregroundStyle(Palette.startGlyph) }
                }
                .frame(width: 22, height: 22)
                Text(a.label ?? T("Bereich")).font(.pt(15, .medium)).foregroundStyle(a.isDone ? Palette.faint : Palette.ink)
                    .strikethrough(a.isDone, color: Palette.faint).multilineTextAlignment(.leading)
                if a.isHigh, !a.isDone { Image(systemName: "flag.fill").font(.mark(11, .semibold)).foregroundStyle(Palette.danger).accessibilityLabel(T("Wichtig")) }
                Spacer(minLength: 0)
            }
            .padding(.leading, 38).frame(minHeight: 38).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(a.isDone ? .isSelected : [])
    }

    private var line: some View {
        // Kreis etwas kleiner und genau mittig neben dem Text (Stefan, 26.12.2026, 07:48).
        HStack(alignment: .center, spacing: large ? 12 : 10) {
            TaskCheck(done: done) { toggleAll() }
                .scaleEffect(large ? 1 : 0.86)
            NavigationLink {
                TaskDetailView(taskId: task.id)
            } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Text(task.title ?? T("Aufgabe"))
                        // Gleich groß wie der Schnellzugriff und immer eine Zeile (Stefan, 26.12.2026, 08:05); ganz steht der Name in der Aufgabe.
                        .font(.pt(large ? 17 : 15, .semibold))
                        .foregroundStyle(done ? Palette.faint : Palette.ink)
                        .strikethrough(done, color: Palette.faint)
                        .lineLimit(large ? 2 : 1).multilineTextAlignment(.leading)
                    if !meta.isEmpty {
                        Text(meta)
                            .font(.pt(14, .medium))
                            .foregroundStyle(Palette.soft.opacity(done ? 0.6 : 1))
                            .multilineTextAlignment(.leading)
                            .lineLimit(2)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            if task.totalCount > 1 {
                TaskCountChip(done: shownCount, total: task.totalCount).padding(.top, -1)
            }
        }
        // Statt Drei-Punkte-Menü: lange drücken (Stefan, 15.12.2026).
        .contextMenu {
            Button { toggleAll() } label: {
                Label(done ? T("Wieder öffnen") : T("Alles erledigt"), systemImage: done ? "arrow.uturn.backward" : "checkmark")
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
        case .overdue: return Color(light: 0xB7791F, dark: 0xE8B45A)
        case .upcoming: return Palette.soft
        }
    }

    var body: some View {
        // Klarer (Stefan, 25.12.2026: „was macht das für einen Sinn"): kein Kreis mehr davor, der wie ein Haken-Feld aussah.
        // Unter „Liegen geblieben" steht, was das ist: Aufgaben früherer Tage, die noch nicht abgehakt sind.
        VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(title)
                    .font(.pt(24, .bold))
                    .tracking(-0.4)
                    .foregroundStyle(color)
                Text("\(count)")
                    .font(.pt(20, .semibold))
                    .foregroundStyle(Palette.faint)
                Spacer(minLength: 0)
            }
            if tone == .overdue {
                Text(T("Von früheren Tagen, noch nicht abgehakt")).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
        .accessibilityAddTraits(.isHeader)
    }
}
