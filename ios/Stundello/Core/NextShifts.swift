import Foundation

extension AppState {
    /// Heute noch Anstehendes (höchstens 2); ist heute nichts mehr, nur die nächste Schicht.
    var nextShiftEntries: [ScheduleEntry] {
        let today = Fmt.dayKey(Date())
        let nowText = Fmt.time(Date())
        let sorted = schedule
            .filter { ($0.date ?? "") >= today }
            .sorted { ($0.date ?? "", $0.startTime ?? "") < ($1.date ?? "", $1.startTime ?? "") }
        let todays = sorted.filter { e in
            guard e.date == today else { return false }
            let end = e.endTime ?? ""
            // Geht der Einsatz über Mitternacht (22:00 bis 06:00), ist er heute noch nicht vorbei.
            return end.isEmpty || end > nowText || end <= (e.startTime ?? "")
        }
        if !todays.isEmpty { return Array(todays.prefix(2)) }
        return Array(sorted.filter { $0.date != today }.prefix(1))
    }

    /// Heute dort geplant, aber mehr als zehn Minuten hin: eine Kraft startet erst dann (Stefan, 31.12.2026, 01:01). Liefert den Satz
    /// dazu, sonst nil. Gilt an jeder Stelle, an der man starten kann, nicht nur auf der großen Taste. Die Leitung plant selbst.
    func tooEarly(_ site: String?, now: Date = Date()) -> String? {
        let name = (site ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard lens == .worker, !name.isEmpty, unplannedOK?.lowercased() != name else { return nil }
        let today = Fmt.dayKey(now), day = Calendar.current.startOfDay(for: now)
        var first: Date?
        for e in schedule where e.date == today && e.place(sites).lowercased() == name {
            guard let a = ShiftCard.minutes(e.startTime) else { return nil }
            let begin = day.addingTimeInterval(Double(a) * 60)
            if begin.timeIntervalSince(now) > 600 { first = min(first ?? begin, begin); continue }
            // Schon dran: läuft bis zum geplanten Ende (über Mitternacht bis morgen).
            guard let b = ShiftCard.minutes(e.endTime) else { return nil }
            let end = day.addingTimeInterval(Double(b > a ? b : b + 1440) * 60)
            if end > now { return nil }
        }
        guard let first else { return nil }
        return T("Die Schicht beginnt um %@ Uhr. Starten geht ab %@ Uhr.", Fmt.time(first), Fmt.time(first.addingTimeInterval(-600)))
    }

    func site(forEntry entry: ScheduleEntry) -> JobSite? {
        let name = (entry.label ?? entry.title ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard !name.isEmpty else { return nil }
        return sites.first { $0.name.lowercased() == name }
    }
}

extension ScheduleEntry {
    /// Ist gerade dran: heute, Beginn erreicht, Ende noch nicht. Über Mitternacht zählt bis Tagesende.
    func isNow(_ now: Date = Date()) -> Bool {
        guard date == Fmt.dayKey(now), let a = startTime, !a.isEmpty else { return false }
        let t = Fmt.time(now)
        guard a <= t else { return false }
        guard let b = endTime, !b.isEmpty, b > a else { return true }
        return t < b
    }
}
