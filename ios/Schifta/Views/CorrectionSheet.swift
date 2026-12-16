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
    private struct Listing: Decodable { var suggestions: LossyList<Gap>? }
    private struct Answer: Decodable { var outcome: String? }

    @State private var gaps: [Gap] = []
    @State private var day = Calendar.current.date(byAdding: .day, value: -1, to: Date()) ?? Date()
    @State private var from = CorrectionSheet.clock("08:00")
    @State private var to = CorrectionSheet.clock("12:00")
    @State private var pause = 0
    @State private var site = ""
    @State private var reason = ""
    @State private var open = ""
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
    private var ready: Bool { !reason.trimmingCharacters(in: .whitespaces).isEmpty && CorrectionSheet.text(from) != CorrectionSheet.text(to) }

    var body: some View {
        FormSheet(title: T("Nachtragen"), button: T("Einreichen"), ready: ready, busy: busy, error: error, go: send) {
            if !gaps.isEmpty {
                WrapRow(spacing: 9) {
                    ForEach(gaps) { g in
                        PickChip([Fmt.date(fromDayKey: g.date).map(name) ?? g.date, g.startTime, g.label ?? ""].filter { !$0.isEmpty }.joined(separator: " "), on: false) { take(g) }
                    }
                }
            }
            FormCard {
                FormRow(id: "day", symbol: "i3d-kalender", title: T("Tag"), value: name(day), open: $open) {
                    DatePicker("", selection: $day, in: ...Date(), displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn)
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
                FormRow(id: "why", symbol: "i3d-chat", title: T("Grund"), value: reason.isEmpty ? T("Wählen") : reason, missing: reason.isEmpty, open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        WrapRow(spacing: 8) { ForEach(reasons, id: \.self) { r in PickChip(r, on: reason == r) { reason = r } } }
                        TextField(T("Eigener Grund"), text: $reason, axis: .vertical).lineLimit(1...3).fieldStyle()
                    }
                }
            }
        }
        .task {
            if let r: Listing = try? await state.api.get("api/corrections") { withAnimation(.schifta) { gaps = Array((r.suggestions?.items ?? []).prefix(4)) } }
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
