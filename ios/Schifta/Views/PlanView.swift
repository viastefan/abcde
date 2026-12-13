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

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                if days.isEmpty {
                    EmptyState(symbol: "calendar", title: T("Noch nichts geplant"), text: T("Sobald du für einen Einsatz eingeteilt bist, steht er hier."))
                }
                ForEach(days) { day in
                    VStack(spacing: 12) {
                        SectionTitle(text: title(for: day.key))
                        ForEach(day.entries) { entry in
                            PlanCard(entry: entry)
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(T("Plan"))
        .refreshable { await state.refreshSchedule() }
        .task { await state.refreshSchedule() }
    }

    private func title(for key: String) -> String {
        guard let date = Fmt.date(fromDayKey: key) else { return key }
        if Calendar.current.isDateInToday(date) { return T("Heute") }
        if Calendar.current.isDateInTomorrow(date) { return T("Morgen") }
        return Fmt.dayLong(date)
    }
}
