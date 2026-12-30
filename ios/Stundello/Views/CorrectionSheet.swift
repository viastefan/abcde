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

    private static func clock(_ s: String) -> Date {
        let p = s.split(separator: ":").compactMap { Int($0) }
        return Calendar.current.date(bySettingHour: p.first ?? 8, minute: p.count > 1 ? p[1] : 0, second: 0, of: Date()) ?? Date()
    }
    private static func text(_ d: Date) -> String {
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
    private var timeOK: Bool { gross > 0 && gross <= 960 && pause < gross }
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
                    Text(timeOK ? worked + " " + T("Std.") : gross > 960 ? T("Höchstens 16 Stunden") : T("Zeit prüfen"))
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
