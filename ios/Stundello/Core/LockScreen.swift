import WidgetKit
import ActivityKit
import SwiftUI

/// Hält die Live-Anzeige am Stand der App: zehn Minuten vor der nächsten Schicht erscheint der Countdown von selbst auf dem
/// Sperrbildschirm (ab iOS 26 plant das System ihn, auch wenn die App zu ist), beim Start wird er zur laufenden Zeit, am Ende geht er weg.
@MainActor
enum LockScreen {
    private static var job: Task<Void, Never>?

    static func sync(_ state: AppState) {
        job?.cancel()
        job = Task {
            try? await Task.sleep(nanoseconds: 700_000_000)
            guard !Task.isCancelled else { return }
            glance(state)
            await apply(state)
        }
    }

    /// Stand fürs Widget auf dem Home-Bildschirm: laufende Schicht, sonst der nächste Einsatz, sonst leer.
    private static func glance(_ state: AppState) {
        var g: ShiftGlance?
        let words = (title: T("Nächste Schicht"), start: T("Schicht starten"), empty: T("Nichts geplant"))
        if state.phase == .signedIn, state.lens != .client {
            if let shift = state.activeShift {
                let now = Date(), net = shift.netMs(now: now)
                g = ShiftGlance(phase: shift.isPaused ? .paused : .running, site: (shift.label ?? "").isEmpty ? T("Schicht") : (shift.label ?? ""), hours: "", day: "",
                                at: shift.isPaused ? nil : now.addingTimeInterval(-net / 1000), frozen: shift.isPaused ? Fmt.duration(ms: net) : nil,
                                title: shift.isPaused ? T("Pause") : T("Schicht läuft"), start: words.start, empty: words.empty)
            } else if let (e, at) = next(state) {
                let cal = Calendar.current
                let day = cal.isDateInToday(at) ? T("Heute") : cal.isDateInTomorrow(at) ? T("Morgen") : Fmt.dayShort(at)
                let site = (e.label ?? e.title ?? "").trimmingCharacters(in: .whitespaces)
                g = ShiftGlance(phase: .soon, site: site.isEmpty ? T("Schicht") : site, hours: e.timeRange, day: day, at: at, frozen: nil, title: words.title, start: words.start, empty: words.empty)
            } else {
                g = ShiftGlance(phase: .none, site: "", hours: "", day: "", at: nil, frozen: nil, title: words.title, start: words.start, empty: words.empty)
            }
        }
        if ShiftGlance.write(g) { WidgetCenter.shared.reloadAllTimelines() }
    }

    private static func apply(_ state: AppState) async {
        let allowed = ActivityAuthorizationInfo().areActivitiesEnabled && state.phase == .signedIn && state.lens != .client && (Reminders.shared.prefs.lock ?? true)
        guard allowed else { await clear(); return }
        // Beim Öffnen sind Plan und Schichten einen Moment leer. Dann nichts wegnehmen, was auf dem Sperrbildschirm noch stimmt.
        if state.schedule.isEmpty, state.shifts.isEmpty {
            try? await Task.sleep(nanoseconds: 8_000_000_000)
            guard !Task.isCancelled else { return }
        }

        if let shift = state.activeShift {
            let now = Date(), net = shift.netMs(now: now)
            let s = shift.isPaused
                ? ShiftActivity.ContentState(phase: .paused, at: now, frozen: Fmt.duration(ms: net))
                : ShiftActivity.ContentState(phase: .running, at: now.addingTimeInterval(-net / 1000), frozen: nil)
            let site = (shift.label ?? "").isEmpty ? T("Schicht") : (shift.label ?? "")
            // Dieselbe Anzeige läuft weiter, wenn sie schon zu diesem Objekt gehört. Alles andere geht weg.
            var kept: Activity<ShiftActivity>?
            for a in Activity<ShiftActivity>.activities {
                if kept == nil, a.activityState == .active || a.activityState == .stale, a.attributes.site.lowercased() == site.lowercased() { kept = a }
                else { await a.end(nil, dismissalPolicy: .immediate) }
            }
            let content = ActivityContent(state: s, staleDate: nil)
            if let kept {
                // Kleine Rundungen lösen keine Änderung aus.
                let old = kept.content.state
                if old.phase != s.phase || abs(old.at.timeIntervalSince(s.at)) > 2 { await kept.update(content) }
            } else {
                _ = try? Activity.request(attributes: attributes(entry: "", site: site, hours: ""), content: content)
            }
            return
        }

        guard let (e, begin) = next(state) else { await clear(); return }
        let site = (e.label ?? e.title ?? "").trimmingCharacters(in: .whitespaces)
        var there = false
        for a in Activity<ShiftActivity>.activities {
            let same = a.attributes.entry == e.id && a.attributes.site == site && a.attributes.hours == e.timeRange && a.content.state.phase == .soon && a.activityState != .ended && a.activityState != .dismissed
            if same, !there { there = true } else { await a.end(nil, dismissalPolicy: .immediate) }
        }
        guard !there else { return }
        let content = ActivityContent(state: ShiftActivity.ContentState(phase: .soon, at: begin, frozen: nil), staleDate: begin)
        let attr = attributes(entry: e.id, site: site.isEmpty ? T("Schicht") : site, hours: e.timeRange)
        let show = begin.addingTimeInterval(-ShiftActivity.lead)
        if show <= Date() {
            _ = try? Activity.request(attributes: attr, content: content)
        } else if #available(iOS 26.0, *) {
            let alert = AlertConfiguration(title: "\(T("Schicht beginnt in %d Minuten", 10))", body: "\(attr.site)", sound: .default)
            _ = try? Activity.request(attributes: attr, content: content, pushType: nil, style: .standard, alertConfiguration: alert, start: show)
        }
    }

    /// Der nächste eigene Einsatz, der in den kommenden sieben Tagen noch nicht begonnen hat.
    private static func next(_ state: AppState) -> (ScheduleEntry, Date)? {
        let now = Date()
        return state.schedule.compactMap { e -> (ScheduleEntry, Date)? in
            guard let day = Fmt.date(fromDayKey: e.date), let m = ShiftCard.minutes(e.startTime) else { return nil }
            let at = Calendar.current.startOfDay(for: day).addingTimeInterval(Double(m) * 60)
            return at > now && at < now.addingTimeInterval(7 * 86_400) ? (e, at) : nil
        }
        .min { $0.1 < $1.1 }
    }

    private static func attributes(entry: String, site: String, hours: String) -> ShiftActivity {
        ShiftActivity(entry: entry, site: site, hours: hours,
                      words: .init(soon: T("Schicht beginnt in"), now: T("Schicht beginnt jetzt"), running: T("Schicht läuft"), paused: T("Pause"), start: T("Schicht starten")))
    }

    private static func clear() async { for a in Activity<ShiftActivity>.activities { await a.end(nil, dismissalPolicy: .immediate) } }

    // MARK: „Starten" vom Sperrbildschirm

    private static var wanted: String?
    static func open(_ url: URL, _ state: AppState) {
        if let s = SignCode(url.absoluteString) { state.sign = s; return }
        guard url.scheme == "stundello", url.host == "schicht" else { return }
        state.selectedTab = 0
        guard url.path == "/starten" else { return }
        wanted = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "objekt" }?.value ?? ""
        resume(state)
    }
    /// War die App noch nicht so weit, startet die Schicht, sobald Anmeldung und Objekte da sind.
    static func resume(_ state: AppState) {
        guard let site = wanted, state.phase == .signedIn, !state.sites.isEmpty else { return }
        wanted = nil
        guard state.activeShift == nil else { return }
        // Nur ein Objekt, das es wirklich gibt: der Name kommt von außen.
        guard let known = state.sites.first(where: { $0.name.lowercased() == site.lowercased() }) else { return }
        Task { await state.startShift(label: known.name) }
    }
}
