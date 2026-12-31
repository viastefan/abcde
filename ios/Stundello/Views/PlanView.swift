import SwiftUI

/// Plan: meine kommenden Einsätze, nach Tagen. Daten: `GET /api/schedule`.
struct PlanView: View {
    @EnvironmentObject private var state: AppState
    var embedded: Bool = false

    private struct Day: Identifiable {
        let key: String
        let entries: [ScheduleEntry]
        var id: String { key }
    }

    private var days: [Day] {
        let todayKey = Fmt.dayKey(Date())
        let upcoming = state.schedule.filter { ($0.date ?? "") >= todayKey }
        let grouped = Dictionary(grouping: upcoming) { $0.date ?? "" }
        return grouped.keys.sorted().prefix(60).map { key in
            Day(key: key, entries: (grouped[key] ?? []).sorted { ($0.startTime ?? "") < ($1.startTime ?? "") })
        }
    }

    var body: some View {
        if embedded {
            content
        } else {
            NavigationStack { content }
        }
    }

    @State private var mode: CalendarNativeView.Mode = .list
    @State private var chosen = false

    /// Liste und Kalender (Tag, Woche, Monat) an einem Ort, für Mitarbeit und Leitung. Gewechselt wird wieder sichtbar oben in einer
    /// einzigen Reihe (Stefan, 26.12.2026, 22:36: „ein Tab oben, wie vorher war schon gut").
    private var content: some View {
        SoftSwitch(second: mode != .list) { listContent } b: { CalendarNativeView(mode: $mode) }
            .safeAreaInset(edge: .top, spacing: 0) { tabs }
            .pageTitle(T("Plan"))
            .toolbar { if !embedded { MenuToolbar(); PlusToolbar(place: .plan) } }
            // Die Liste zeigt nur die eigenen Einsätze. Die Leitung will zuerst alle sehen.
            .onAppear { if !chosen { chosen = true; if state.lens == .admin { mode = .month } } }
            // Der Kalender-Knopf auf „Heute" führt direkt in den Monat (Stefan, 26.12.2026, 07:43).
            .onChange(of: state.planAsMonth) { _, want in if want { mode = .month; state.planAsMonth = false } }
            .task { if state.planAsMonth { mode = .month; state.planAsMonth = false } }
    }

    private var tabs: some View {
        // Der eine Umschalter der App: niedrig, als Glas (Stefan, 31.12.2026, 03:50).
        SegmentBar(titles: CalendarNativeView.Mode.allCases.map(\.title),
                   at: Binding(get: { CalendarNativeView.Mode.allCases.firstIndex(of: mode) ?? 0 },
                               set: { i in withAnimation(.soft) { mode = CalendarNativeView.Mode.allCases[min(i, CalendarNativeView.Mode.allCases.count - 1)] } }))
        .accessibilityLabel(T("Ansicht"))
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 10)
        .background { HeadTabsGlass() }
    }

    private var listContent: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                PlanHead(text: T("Meine Einsätze")) { EmptyView() }
                if days.isEmpty {
                    EmptyState(title: T("Noch nichts geplant"), text: T("Sobald du für einen Einsatz eingeteilt bist, steht er hier."), 
                               ways: [NelloWay(T("Abwesenheit eintragen")) { state.selectedTab = 0; state.homeRoute = .absences }, NelloWay(T("Nello fragen")) { AvenGate.shared.suggest(T("Wann arbeite ich wieder?")) }])
                }
                ForEach(days) { day in
                    VStack(spacing: 8) {
                        SectionTitle(text: title(for: day.key))
                        ForEach(day.entries) { entry in
                            PlanCard(entry: entry, clash: clash(of: entry, in: day.entries))
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 140)
        }
        .avenPullAtEnd(state.lens != .client)
        .pageBackground()
        .refreshable { await state.refreshSchedule() }
        .task { await state.refreshSchedule() }
    }

    private func minutes(_ t: String?) -> Int? {
        guard let t, t.count >= 4 else { return nil }
        let p = t.split(separator: ":")
        guard p.count >= 2, let h = Int(p[0]), let m = Int(p[1]) else { return nil }
        return h * 60 + m
    }

    /// Zwei Einsätze am selben Tag zur gleichen Zeit: „Überschneidung 10:00–12:00“.
    private func clash(of entry: ScheduleEntry, in entries: [ScheduleEntry]) -> String? {
        guard let s = minutes(entry.startTime) else { return nil }
        let e = minutes(entry.endTime) ?? (s + 60)
        for other in entries where other.id != entry.id {
            guard let os = minutes(other.startTime) else { continue }
            let oe = minutes(other.endTime) ?? (os + 60)
            if s < oe && os < e {
                return T("Überschneidung %@", other.timeRange)
            }
        }
        return nil
    }

    private func title(for key: String) -> String {
        guard let date = Fmt.date(fromDayKey: key) else { return key }
        if Calendar.current.isDateInToday(date) { return T("Heute") }
        if Calendar.current.isDateInTomorrow(date) { return T("Morgen") }
        return Fmt.dayLong(date)
    }
}
