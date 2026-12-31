import SwiftUI

/// Vergessene Zeit nachtragen (`GET/POST /api/corrections`). Vorher führte „Nachtragen" in eine
/// Web-Ansicht, die es nicht gab. Was im Plan steht und keine Zeit hat, steht oben zum Antippen.
struct CorrectionSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss

    private struct Gap: Decodable, Identifiable, Equatable {
        var date: String; var startTime: String; var endTime: String?; var label: String?
        var id: String { date + startTime + (label ?? "") }
    }
    /// Schon eingereicht: damit man sieht, was daraus geworden ist.
    private struct Sent: Decodable, Identifiable, Equatable {
        var id: String; var date: String; var startTime: String; var endTime: String; var label: String?; var status: String?; var userEmail: String?
        /// Hinweis der Leitung, vor allem beim Ablehnen.
        var decisionNote: String?
    }
    private struct Listing: Decodable { var suggestions: LossyList<Gap>?; var corrections: LossyList<Sent>? }
    private struct Answer: Decodable { var outcome: String? }

    @State private var gaps: [Gap] = []
    @State private var sent: [Sent] = []
    @State private var day = Calendar.current.date(byAdding: .day, value: -1, to: Date()) ?? Date()
    @State private var from = CorrectionSheet.clock("08:00")
    @State private var to = CorrectionSheet.clock("12:00")
    @State private var pause = 0
    @State private var site = ""
    @State private var reason = ""
    @State private var open = ""
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?

    static func clock(_ s: String) -> Date {
        let p = s.split(separator: ":").compactMap { Int($0) }
        return Calendar.current.date(bySettingHour: p.first ?? 8, minute: p.count > 1 ? p[1] : 0, second: 0, of: Date()) ?? Date()
    }
    static func text(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.hour, .minute], from: d)
        return String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
    }
    private func name(_ d: Date) -> String {
        Calendar.current.isDateInToday(d) ? T("Heute") : Calendar.current.isDateInYesterday(d) ? T("Gestern") : Fmt.dayShort(d)
    }
    private var reasons: [String] { [T("Starten vergessen"), T("Beenden vergessen"), T("Akku leer"), T("Kein Netz"), T("Eingesprungen")] }
    /// Minuten zwischen Anfang und Ende; liegt das Ende früher, geht es über Mitternacht.
    private var gross: Int {
        let a = Calendar.current.dateComponents([.hour, .minute], from: from), b = Calendar.current.dateComponents([.hour, .minute], from: to)
        let d = ((b.hour ?? 0) * 60 + (b.minute ?? 0)) - ((a.hour ?? 0) * 60 + (a.minute ?? 0))
        return d < 0 ? d + 1440 : d
    }
    /// Dieselbe Grenze wie auf dem Server: höchstens 16 Stunden, die Pause kürzer als die Zeit.
    private var timeOK: Bool { gross > 0 && gross <= 960 && pause < gross && !ahead }
    /// Heute, aber erst später: diese Zeit ist noch nicht gearbeitet, der Server lehnt sie ab.
    private var ahead: Bool {
        let cal = Calendar.current, t = cal.dateComponents([.hour, .minute], from: from)
        guard let begin = cal.date(bySettingHour: t.hour ?? 0, minute: t.minute ?? 0, second: 0, of: day) else { return false }
        return begin.addingTimeInterval(Double(gross) * 60) > Date().addingTimeInterval(60)
    }
    private var worked: String { let m = max(0, gross - pause); return String(format: "%d:%02d", m / 60, m % 60) }
    private var ready: Bool { !reason.trimmingCharacters(in: .whitespaces).isEmpty && timeOK }
    private func back(_ n: Int) -> Date { Calendar.current.date(byAdding: .day, value: -n, to: Date()) ?? Date() }

    var body: some View {
        FormSheet(title: T("Nachtragen"), button: T("Einreichen"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            NelloFill(topic: "nachtrag", hint: T("Gestern von 8 bis 12 in der Praxis, ich hab das Starten vergessen"), live: $hearing, known: {
                // Was im Blatt schon steht, fragt Nello nicht noch einmal.
                var k: [String: Any] = [:]
                if !site.isEmpty { k["siteName"] = site }
                if !reason.trimmingCharacters(in: .whitespaces).isEmpty { k["reason"] = reason }
                return k
            }) { f in
                if let d = f.words("date").flatMap({ Fmt.date(fromDayKey: $0) }) { day = d }
                if let t = f.words("startTime") { from = CorrectionSheet.clock(t) }
                if let t = f.words("endTime") { to = CorrectionSheet.clock(t) }
                if let n = f.number("breakMinutes") { pause = n }
                if let n = f.words("siteName"), state.sites.contains(where: { $0.name == n }) { site = n }
                if let r = f.words("reason") { reason = r }
            }
            if !gaps.isEmpty {
                WrapRow(spacing: 9) {
                    ForEach(gaps) { g in
                        PickChip([Fmt.date(fromDayKey: g.date).map(name) ?? g.date, g.startTime, g.label ?? ""].filter { !$0.isEmpty }.joined(separator: " "), on: false) { take(g) }
                    }
                }
            }
            FormCard {
                FormRow(id: "day", symbol: "i3d-kalender", title: T("Tag"), value: name(day), open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        WrapRow(spacing: 8) {
                            ForEach(0..<3, id: \.self) { n in
                                PickChip(n == 0 ? T("Heute") : n == 1 ? T("Gestern") : T("Vorgestern"), on: Calendar.current.isDate(day, inSameDayAs: back(n))) { day = back(n) }
                            }
                        }
                        // Feste Höhe und keine Mitbewegung: der Kalender rechnete beim Aufklappen in jedem Bild neu und ruckelte.
                        DatePicker("", selection: $day, in: ...Date(), displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn)
                            .frame(maxWidth: .infinity).frame(height: 340, alignment: .top)
                            .transaction { $0.animation = nil }
                    }
                }
                FormRow(id: "time", symbol: "i3d-uhr", title: T("Uhrzeit"), value: CorrectionSheet.text(from) + "–" + CorrectionSheet.text(to), open: $open) {
                    HStack(spacing: 12) {
                        DatePicker("", selection: $from, displayedComponents: .hourAndMinute).labelsHidden()
                        Text(T("bis")).font(Typo.body).foregroundStyle(Palette.soft)
                        DatePicker("", selection: $to, displayedComponents: .hourAndMinute).labelsHidden()
                    }
                }
                FormRow(id: "pause", symbol: "i3d-sanduhr", title: T("Pause"), value: pause == 0 ? T("Ohne") : "\(pause) min", open: $open) {
                    WrapRow(spacing: 8) { ForEach([0, 15, 30, 45, 60], id: \.self) { p in PickChip(p == 0 ? T("Ohne") : "\(p) min", on: pause == p) { pause = p } } }
                }
                if !state.sites.isEmpty {
                    FormRow(id: "site", symbol: "i3d-objekte", title: T("Objekt"), value: site.isEmpty ? T("Ohne") : site, open: $open) {
                        WrapRow(spacing: 8) {
                            PickChip(T("Ohne"), on: site.isEmpty) { site = "" }
                            ForEach(state.sites) { s in PickChip(title: s.name, on: site == s.name, go: { site = s.name }) { SitePhotoBadge(name: s.name, size: 28).padding(.leading, -8) } }
                        }
                    }
                }
                HStack {
                    Text(T("Arbeitszeit")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Text(timeOK ? worked + " " + T("Std.") : gross > 960 ? T("Höchstens 16 Stunden") : ahead ? T("Liegt in der Zukunft") : T("Zeit prüfen"))
                        .font(Typo.strong).foregroundStyle(timeOK ? Palette.ink : Palette.danger)
                }
                .padding(.horizontal, 22).frame(minHeight: 56)
                FormRow(id: "why", symbol: "i3d-chat", title: T("Grund"), value: reason, missing: reason.isEmpty, open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        WrapRow(spacing: 8) { ForEach(reasons, id: \.self) { r in PickChip(r, on: reason == r) { reason = r } } }
                        TextField(T("Eigener Grund"), text: $reason, axis: .vertical).lineLimit(2...8).fieldStyle()
                    }
                }
            }
            if !sent.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    Text(T("Deine Nachträge")).sectionHead()
                    FormCard {
                        ForEach(sent) { c in
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text((Fmt.date(fromDayKey: c.date).map(name) ?? c.date) + ", " + c.startTime + "–" + c.endTime).font(Typo.strong).foregroundStyle(Palette.ink)
                                    if let l = c.label, !l.isEmpty { Text(l).font(Typo.small).foregroundStyle(Palette.soft) }
                                    if c.status == "abgelehnt", let n = c.decisionNote, !n.isEmpty { Text("„" + n + "“").font(Typo.small).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
                                }
                                Spacer(minLength: 8)
                                Text(c.status == "freigegeben" ? T("Freigegeben") : c.status == "abgelehnt" ? T("Abgelehnt") : T("Wartet"))
                                    .font(.pt(15, .semibold)).foregroundStyle(c.status == "abgelehnt" ? Palette.danger : Palette.soft)
                            }
                            .padding(.horizontal, 22).padding(.vertical, 12)
                        }
                    }
                }
            }
        }
        .task {
            guard let r: Listing = try? await state.api.get("api/corrections") else { return }
            let me = (state.me?.email ?? "").lowercased()
            gaps = Array((r.suggestions?.items ?? []).prefix(4))
            sent = Array((r.corrections?.items ?? []).filter { ($0.userEmail ?? "").lowercased() == me }.sorted { $0.date > $1.date }.prefix(5))
        }
    }

    private func take(_ g: Gap) {
        if let d = Fmt.date(fromDayKey: g.date) { day = d }
        from = CorrectionSheet.clock(g.startTime)
        if let e = g.endTime, !e.isEmpty { to = CorrectionSheet.clock(e) }
        site = state.sites.first { $0.name.caseInsensitiveCompare(g.label ?? "") == .orderedSame }?.name ?? ""
        open = "why"
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var body: [String: Any] = ["date": Fmt.dayKey(day), "startTime": CorrectionSheet.text(from), "endTime": CorrectionSheet.text(to), "breakMinutes": pause, "reason": reason.trimmingCharacters(in: .whitespaces)]
        if !site.isEmpty { body["label"] = site }
        let send = body
        Task {
            defer { busy = false }
            do {
                let a: Answer = try await state.api.request("POST", "api/corrections", body: send)
                Haptics.notify(.success)
                await state.refreshShifts()
                dismiss()
                state.notice = a.outcome == "freigegeben" ? T("Passt zum Plan, steht im Stundenzettel.") : T("Liegt jetzt bei der Leitung.")
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Eine zurückgeschickte Zeit korrigieren (Prüfung 31.12.2026, 15.6): oben, was die Leitung geschrieben hat, darunter Anfang, Ende und
/// Pause zum Ändern, dazu ein Satz. Danach liegt die Schicht wieder bei der Leitung (`PATCH /api/shifts`, `fixTime`).
struct TimeFixSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let shift: Shift
    private struct Ok: Decodable {}

    @State private var from: Date
    @State private var to: Date
    @State private var pause: Int
    @State private var site: String
    @State private var reason = ""
    @State private var open = "time"
    @State private var busy = false
    @State private var error: String?

    init(shift: Shift) {
        self.shift = shift
        _from = State(initialValue: shift.startDate ?? Date())
        _to = State(initialValue: shift.endDate ?? Date())
        _pause = State(initialValue: TimeFixSheet.minutes(shift.breakMs()))
        _site = State(initialValue: shift.label ?? "")
    }

    private static func minutes(_ ms: Double) -> Int { Int((ms / 60_000).rounded()) }
    private static func floor(_ d: Date) -> Date { Date(timeIntervalSince1970: (d.timeIntervalSince1970 / 60).rounded(.down) * 60) }
    private func at(_ clock: Date, on day: Date) -> Date {
        let t = Calendar.current.dateComponents([.hour, .minute], from: clock)
        return Calendar.current.date(bySettingHour: t.hour ?? 0, minute: t.minute ?? 0, second: 0, of: day) ?? day
    }

    /// Der Tag des Beginns steht fest. Liegt das Ende vor dem Anfang, war es am nächsten Tag.
    private var begin: Date { at(from, on: shift.startDate ?? Date()) }
    private var end: Date {
        let e = at(to, on: begin)
        return e > begin ? e : Calendar.current.date(byAdding: .day, value: 1, to: e) ?? e
    }
    private var gross: Int { Int(end.timeIntervalSince(begin) / 60) }
    /// Fahrzeit zieht der Server wie bisher ab, soweit sie in der neuen Zeit liegt.
    private var drive: Int {
        TimeFixSheet.minutes((shift.drives?.items ?? []).reduce(0.0) { sum, d in
            guard let a = ISODate.parse(d.startAt) else { return sum }
            let b = ISODate.parse(d.endAt) ?? end
            return sum + max(0, min(b, end).timeIntervalSince(max(a, begin)) * 1000)
        })
    }
    private var net: Int { max(0, gross - pause - drive) }
    private var ahead: Bool { end > Date().addingTimeInterval(60) }
    private var timeOK: Bool { gross > 0 && gross <= 960 && pause < gross && !ahead }
    private var changed: Bool {
        guard let a = shift.startDate, let b = shift.endDate else { return true }
        return begin != TimeFixSheet.floor(a) || end != TimeFixSheet.floor(b) || pause != TimeFixSheet.minutes(shift.breakMs()) || site != (shift.label ?? "")
    }
    private var ready: Bool { reason.trimmingCharacters(in: .whitespaces).count >= 3 && timeOK }
    private var pauses: [Int] { Array(Set([0, 15, 30, 45, 60, TimeFixSheet.minutes(shift.breakMs())])).sorted() }
    private var reasons: [String] { [T("Beenden vergessen"), T("Starten vergessen"), T("Akku leer"), T("Kein Netz")] }
    private var place: String { [(shift.label ?? "").isEmpty ? T("Ohne Objekt") : shift.label ?? "", shift.startDate.map { Fmt.dayShort($0) } ?? ""].filter { !$0.isEmpty }.joined(separator: ", ") }

    var body: some View {
        // Nichts geändert heißt: die Zeit stimmt so. Auch das ist eine Antwort.
        FormSheet(title: T("Zeit korrigieren"), button: changed ? T("Einreichen") : T("Stimmt so"), ready: ready, busy: busy, error: error, go: send) {
            VStack(alignment: .leading, spacing: 10) {
                Text(place).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                if let c = shift.approval?.comment, !c.isEmpty {
                    Text("„" + c + "“").font(.pt(15, .semibold)).foregroundStyle(TagTone.yellow.ink).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            FormCard {
                FormRow(id: "time", symbol: "i3d-uhr", title: T("Uhrzeit"), value: CorrectionSheet.text(from) + "–" + CorrectionSheet.text(to), open: $open) {
                    HStack(spacing: 12) {
                        DatePicker("", selection: $from, displayedComponents: .hourAndMinute).labelsHidden().accessibilityLabel(T("Anfang"))
                        Text(T("bis")).font(Typo.body).foregroundStyle(Palette.soft)
                        DatePicker("", selection: $to, displayedComponents: .hourAndMinute).labelsHidden().accessibilityLabel(T("Ende"))
                    }
                }
                FormRow(id: "pause", symbol: "i3d-sanduhr", title: T("Pause"), value: pause == 0 ? T("Ohne") : "\(pause) min", open: $open) {
                    WrapRow(spacing: 8) { ForEach(pauses, id: \.self) { p in PickChip(p == 0 ? T("Ohne") : "\(p) min", on: pause == p) { pause = p } } }
                }
                if !state.sites.isEmpty {
                    FormRow(id: "site", symbol: "i3d-objekte", title: T("Objekt"), value: site.isEmpty ? T("Ohne") : site, open: $open) {
                        WrapRow(spacing: 8) {
                            ForEach(state.sites) { s in PickChip(title: s.name, on: site == s.name, go: { site = s.name }) { SitePhotoBadge(name: s.name, size: 28).padding(.leading, -8) } }
                        }
                    }
                }
                HStack {
                    Text(T("Arbeitszeit")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Text(timeOK ? Money.hours(net) : gross > 960 ? T("Höchstens 16 Stunden") : ahead ? T("Liegt in der Zukunft") : T("Zeit prüfen"))
                        .font(Typo.strong).foregroundStyle(timeOK ? Palette.ink : Palette.danger).contentTransition(.numericText())
                }
                .padding(.horizontal, 22).frame(minHeight: 56)
            }
            VStack(alignment: .leading, spacing: 10) {
                WrapRow(spacing: 8) { ForEach(reasons, id: \.self) { r in PickChip(r, on: reason == r) { reason = r } } }
                TextField(T("Was war los?"), text: $reason, axis: .vertical).lineLimit(2...8).fieldStyle()
            }
        }
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["id": shift.id, "action": "fixTime", "startAt": ISODate.string(begin), "endAt": ISODate.string(end),
                                   "breakMinutes": pause, "label": site, "reason": reason.trimmingCharacters(in: .whitespacesAndNewlines)]
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("PATCH", "api/shifts", body: body)
                Haptics.notify(.success)
                await state.refreshShifts()
                dismiss()
                state.notice = T("Liegt jetzt bei der Leitung.")
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
