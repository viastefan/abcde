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

    @State private var mode = 0
    @State private var chosen = false

    /// Plan (Liste) und Kalender (komplette Web-Ansicht: Woche, Monat, Wünsche,
    /// Tausch, KI-Planung …) an einem Ort – für Mitarbeit und Leitung.
    private var content: some View {
        SoftSwitch(second: mode == 1) { listContent } b: { CalendarNativeView() }
            .pageTitle(T("Plan"))
            .toolbar { if !embedded { MenuToolbar(); PlusToolbar(place: .plan) } }
        // Die Liste zeigt nur die eigenen Einsätze. Die Leitung will zuerst alle sehen.
        .onAppear { if !chosen { chosen = true; if state.lens == .admin { mode = 1 } } }
        // Der Kalender-Knopf auf „Heute" führt direkt in den Monat (Stefan, 26.12.2026, 07:43).
        .onChange(of: state.planAsMonth) { _, want in if want { mode = 1; state.planAsMonth = false } }
        .task { if state.planAsMonth { mode = 1; state.planAsMonth = false } }
        .safeAreaInset(edge: .top, spacing: 0) {
            Picker("", selection: $mode) {
                Text(T("Liste")).tag(0)
                Text(T("Kalender")).tag(1)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 4).padding(.bottom, 10)
            .background { HeadTabsGlass() }
        }
    }

    private var listContent: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                if days.isEmpty {
                    EmptyState(symbol: "calendar", title: T("Noch nichts geplant"), text: T("Sobald du für einen Einsatz eingeteilt bist, steht er hier."))
                }
                ForEach(days) { day in
                    VStack(spacing: 12) {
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
