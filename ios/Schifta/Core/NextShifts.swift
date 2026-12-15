import Foundation

extension AppState {
    /// Heute noch Anstehendes (höchstens 2); ist heute nichts mehr, nur die nächste Schicht.
    var nextShiftEntries: [ScheduleEntry] {
        let today = Fmt.dayKey(Date())
        let nowText = Fmt.time(Date())
        let sorted = schedule
            .filter { ($0.date ?? "") >= today }
            .sorted { ($0.date ?? "", $0.startTime ?? "") < ($1.date ?? "", $1.startTime ?? "") }
        let todays = sorted.filter { $0.date == today && (($0.endTime ?? "").isEmpty || ($0.endTime ?? "") > nowText) }
        if !todays.isEmpty { return Array(todays.prefix(2)) }
        return Array(sorted.filter { $0.date != today }.prefix(1))
    }

    func site(forEntry entry: ScheduleEntry) -> JobSite? {
        let name = (entry.label ?? entry.title ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard !name.isEmpty else { return nil }
        return sites.first { $0.name.lowercased() == name }
    }
}
