import SwiftUI

/// Was Nello gerade sieht: höchstens drei Dinge, die heute zählen, jedes mit einem Tipp zu erledigen (Stefan, 31.12.2026, 12:04:
/// „Sowieso Nello viel krasser ausbauen"). Liest nur, was die App schon geladen hat, fragt also nichts zusätzlich ab.
struct NelloSees: View {
    var ask: (String) -> Void
    @EnvironmentObject private var state: AppState
    @ObservedObject private var missing = AusfallStore.shared

    private struct Sight: Identifiable {
        let id: String
        var face: (name: String, email: String)? = nil
        var symbol = "checklist"
        let title: String
        let text: String
        var when = ""
        let key: String
        let wish: String
        var alarm = false
    }

    /// Der nächste eigene Einsatz, der heute noch kommt.
    private var nextToday: ScheduleEntry? {
        let today = Fmt.dayKey(Date()), now = Fmt.time(Date())
        let rest = state.schedule.filter { e in e.date == today && (e.startTime ?? "") > now }
        return rest.min { a, b in (a.startTime ?? "") < (b.startTime ?? "") }
    }

    private var sights: [Sight] {
        let today = Fmt.dayKey(Date())
        var out: [Sight] = []
        if state.lens == .admin {
            for i in missing.items where i.needsMe && i.date >= today {
                let first = i.name.components(separatedBy: " ").first ?? i.name
                let when = i.isToday ? T("heute") : Fmt.date(fromDayKey: i.date).map { Fmt.dayShort($0) } ?? ""
                let time = [i.startTime, i.endTime].compactMap { $0 }.joined(separator: "–")
                out.append(Sight(id: "a" + i.id + i.email, face: (i.name, i.email), title: i.missing ? T("%@ fehlt", first) : T("%@ kann nicht", first),
                                 text: i.site, when: "\(when), \(i.startTime)", key: T("Ersatz finden"), wish: T("Finde Ersatz für %@: %@, %@ %@", i.name, i.site, when, time), alarm: i.missing))
            }
        } else if state.lens == .worker, let next = nextToday {
            out.append(Sight(id: "s" + next.id, symbol: "clock", title: next.place(state.sites), text: T("Heute um %@", next.startTime ?? ""), key: T("Aufgaben"), wish: T("Was muss ich heute erledigen?")))
        }
        let late = state.tasks.filter { t in t.completedAt == nil && !t.isComplete && (t.date ?? "9") < today }.count
        if late > 0 {
            out.append(Sight(id: "late", title: late == 1 ? T("1 Aufgabe ist überfällig") : T("%d Aufgaben sind überfällig", late), text: T("Nello zeigt dir, welche"), key: T("Zeigen"), wish: T("Welche Aufgaben sind überfällig?")))
        }
        return Array(out.prefix(3))
    }

    var body: some View {
        let list = sights
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                Text(T("Das sehe ich gerade")).sectionHead()
                VStack(spacing: 2) {
                    ForEach(list) { s in
                        Button { Haptics.tap(); ask(s.wish) } label: { row(s) }.buttonStyle(PressStyle())
                    }
                }
                .padding(6).cardGround(26)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func row(_ s: Sight) -> some View {
        HStack(spacing: 12) {
            Group {
                if let f = s.face { Avatar(name: f.name, size: 42, email: f.email, live: false) }
                else { Image(systemName: s.symbol).font(.mark(17, .medium)).foregroundStyle(Palette.ink).frame(width: 42, height: 42).background(Palette.fill, in: Circle()) }
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(s.title).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(s.alarm ? TagTone.red.ink : Palette.ink)
                Text(s.text).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                if !s.when.isEmpty { Text(s.when.prefix(1).uppercased() + s.when.dropFirst()).font(.pt(14, .medium)).monospacedDigit().foregroundStyle(Palette.soft) }
            }
            // Objektnamen stehen immer in einer Zeile.
            .lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 6)
            Text(s.key).font(.pt(15, .semibold)).foregroundStyle(Palette.pickedInk).lineLimit(1).fixedSize()
                .padding(.horizontal, 13).frame(height: 36).background(Palette.picked, in: Capsule())
        }
        .padding(.horizontal, 8).padding(.vertical, 9).frame(minHeight: 62).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
