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
            await apply(state)
            await glance(state)
        }
    }

    /// Stand fürs Widget, je nach Konto: Kraft die laufende Schicht oder der nächste Einsatz, Leitung wer im Einsatz ist und was zur
    /// Freigabe wartet, Auftraggeber der nächste Termin am eigenen Objekt.
    private static func glance(_ state: AppState) async {
        // Beim Start ist noch nichts bekannt: den alten Stand stehen lassen.
        guard state.phase != .launching else { return }
        var g: ShiftGlance?
        if state.phase == .signedIn {
            switch state.lens {
            case .worker:
                // Beim Öffnen sind Plan und Schichten einen Moment leer.
                if state.schedule.isEmpty, state.shifts.isEmpty { try? await Task.sleep(nanoseconds: 4_000_000_000) }
                guard !Task.isCancelled else { return }
                g = workerGlance(state)
            case .admin:
                guard let lead = await leadGlance(state) else { return }
                g = lead
            case .client:
                guard let client = await clientGlance(state) else { return }
                g = client
            }
        }
        guard !Task.isCancelled else { return }
        if ShiftGlance.write(g) { WidgetCenter.shared.reloadAllTimelines() }
    }

    private static func blank(_ kind: ShiftGlance.Kind, title: String, empty: String) -> ShiftGlance {
        ShiftGlance(phase: .none, site: "", hours: "", day: "", at: nil, frozen: nil, title: title, start: T("Schicht starten"), empty: empty, kind: kind,
                    stale: T("App einmal öffnen"))
    }

    private static func dayName(_ at: Date) -> String {
        let cal = Calendar.current
        return cal.isDateInToday(at) ? T("Heute") : cal.isDateInTomorrow(at) ? T("Morgen") : Fmt.dayShort(at)
    }

    private static func coming(_ kind: ShiftGlance.Kind, title: String, site: String, hours: String, at: Date, until: Date) -> ShiftGlance {
        var g = blank(kind, title: title, empty: T("Nichts geplant"))
        g.phase = .soon
        g.site = site.isEmpty ? T("Schicht") : site
        g.hours = hours
        g.day = dayName(at)
        g.at = at
        g.today = T("Heute")
        g.tomorrow = T("Morgen")
        g.date = Fmt.dayShort(at)
        g.until = until
        return g
    }

    private static func workerGlance(_ state: AppState) -> ShiftGlance {
        if let shift = state.activeShift {
            let now = Date(), net = shift.netMs(now: now)
            var g = blank(.worker, title: shift.isPaused ? T("Pause") : T("Schicht läuft"), empty: T("Nichts geplant"))
            g.phase = shift.isPaused ? .paused : .running
            g.site = (shift.label ?? "").isEmpty ? T("Schicht") : (shift.label ?? "")
            g.at = shift.isPaused ? nil : now.addingTimeInterval(-net / 1000)
            g.frozen = shift.isPaused ? Fmt.duration(ms: net) : nil
            return g
        }
        guard let (e, at) = next(state) else { return blank(.worker, title: T("Nächste Schicht"), empty: T("Nichts geplant")) }
        let site = (e.label ?? e.title ?? "").trimmingCharacters(in: .whitespaces)
        return coming(.worker, title: T("Nächste Schicht"), site: site, hours: e.timeRange, at: at, until: end(e.endTime, after: at))
    }

    /// Ende des Einsatzes aus „HH:mm"; über Mitternacht zählt der Folgetag.
    private static func end(_ time: String?, after begin: Date) -> Date {
        guard let m = ShiftCard.minutes(time) else { return begin.addingTimeInterval(4 * 3600) }
        let at = Calendar.current.startOfDay(for: begin).addingTimeInterval(Double(m) * 60)
        return at > begin ? at : at.addingTimeInterval(86_400)
    }

    private static func leadGlance(_ state: AppState) async -> ShiftGlance? {
        await state.refreshWorking()
        struct Times: Decodable { var times: LossyList<ApprovalsView.Row>? }
        let times: Times? = try? await state.api.get("api/admin/times")
        guard !Task.isCancelled else { return nil }
        var g = blank(.lead, title: T("Im Einsatz"), empty: T("Niemand im Einsatz"))
        let members = state.company?.members?.items ?? []
        let working = state.working.values.sorted { ($0.since ?? "") < ($1.since ?? "") }
        g.count = working.count
        g.faces = working.prefix(3).map { w in
            let name = members.first { $0.email.lowercased() == w.email.lowercased() }?.displayName ?? w.email
            return name.split(whereSeparator: { " @.".contains($0) }).prefix(2).compactMap(\.first).map(String.init).joined().uppercased()
        }
        let open = (times?.times?.items ?? []).filter { $0.approval == nil && $0.endAt != nil && $0.own != true }.count
        g.approvals = open == 0 ? nil : open == 1 ? T("1 Freigabe offen") : T("%d Freigaben offen", open)
        g.stamp = T("Stand %@", Fmt.time(Date()))
        return g
    }

    /// Termine an den eigenen Objekten: `GET /api/sites` liefert Auftraggebern `next`, ohne Namen der Kräfte.
    private static func clientGlance(_ state: AppState) async -> ShiftGlance? {
        struct Visit: Decodable { var site: String; var date: String; var startTime: String?; var endTime: String? }
        struct Answer: Decodable { var next: [Visit]? }
        guard let res: Answer = try? await state.api.get("api/sites"), !Task.isCancelled else { return nil }
        let now = Date()
        let visit = (res.next ?? []).compactMap { v -> (Visit, Date, Date)? in
            guard let day = Fmt.date(fromDayKey: v.date), let m = ShiftCard.minutes(v.startTime) else { return nil }
            let at = Calendar.current.startOfDay(for: day).addingTimeInterval(Double(m) * 60)
            let until = end(v.endTime, after: at)
            return until > now ? (v, at, until) : nil
        }
        .min { $0.1 < $1.1 }
        guard let (v, at, until) = visit else { return blank(.client, title: T("Nächster Termin"), empty: T("Kein Termin geplant")) }
        return coming(.client, title: T("Nächster Termin"), site: v.site, hours: [v.startTime, v.endTime].compactMap { $0 }.joined(separator: " – "), at: at, until: until)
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
    private static var asked: String?
    static func open(_ url: URL, _ state: AppState) {
        if let s = SignCode(url.absoluteString) { state.sign = s; return }
        guard url.scheme == "stundello", url.host == "schicht" else { return }
        state.selectedTab = 0
        // Vom Widget: die App fragt „Schicht starten?", gestartet wird erst mit dem Tipp dort.
        if url.path == "/los" {
            asked = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "objekt" }?.value ?? ""
            resume(state)
            return
        }
        guard url.path == "/starten" else { return }
        wanted = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "objekt" }?.value ?? ""
        resume(state)
    }
    /// War die App noch nicht so weit, startet die Schicht, sobald Anmeldung und Objekte da sind.
    static func resume(_ state: AppState) {
        if let site = asked, state.phase == .signedIn, !state.sites.isEmpty {
            asked = nil
            if state.activeShift == nil, let known = state.sites.first(where: { $0.name.lowercased() == site.lowercased() }) { state.startHere(known.name) }
        }
        guard let site = wanted, state.phase == .signedIn, !state.sites.isEmpty else { return }
        wanted = nil
        guard state.activeShift == nil else { return }
        // Nur ein Objekt, das es wirklich gibt: der Name kommt von außen.
        guard let known = state.sites.first(where: { $0.name.lowercased() == site.lowercased() }) else { return }
        Task { await state.startShift(label: known.name) }
    }
}
