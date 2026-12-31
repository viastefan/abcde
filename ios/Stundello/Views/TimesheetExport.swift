import QuickLook
import SwiftUI

/// Stundenzettel herunterladen: Zeitraum frei wählen (oder Schnellauswahl), PDF oder CSV.
/// Mitarbeit: die eigenen Zeiten. Leitung: eine Person oder das ganze Team (Team nur CSV).
/// Server: `GET /api/export?format=pdf|csv&from=&to=&who=` (who nur für die Leitung, nur eigene Firma).
struct TimesheetExportSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss

    private enum Range: String, CaseIterable { case week, month, lastMonth, year, custom
        var title: String {
            switch self {
            case .week: return T("Diese Woche")
            case .month: return T("Dieser Monat")
            case .lastMonth: return T("Letzter Monat")
            case .year: return T("Dieses Jahr")
            case .custom: return T("Eigener Zeitraum")
            }
        }
    }

    @State private var range: Range = .month
    @State private var from = Date()
    @State private var to = Date()
    @State private var format = "pdf"
    @State private var who: String         // "me" | "all" | E-Mail
    @State private var members: [CalMember] = []
    @State private var busy = false
    /// 1 = Montag. Leer = alle Tage.
    @State private var days: Set<Int> = []
    @State private var byTime = false
    @State private var start = Calendar.current.date(bySettingHour: 6, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var end = Calendar.current.date(bySettingHour: 14, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var places: Set<String> = []
    @State private var hits: Hits?
    private struct Hits: Decodable { var count: Int; var ms: Double }
    @State private var fileURL: URL?
    @State private var error: String?

    /// `team`: aus der Team-Ansicht geöffnet, dann steht „Ganzes Team" schon gewählt da.
    init(team: Bool = false) { _who = State(initialValue: team ? "all" : "me") }

    private var isLead: Bool { state.lens == .admin }
    private var cal: Calendar { var c = Calendar(identifier: .gregorian); c.firstWeekday = 2; return c }

    private func bounds() -> (Date, Date) {
        let now = Date()
        switch range {
        case .week:
            let wd = (cal.component(.weekday, from: now) + 5) % 7
            let mon = cal.date(byAdding: .day, value: -wd, to: cal.startOfDay(for: now)) ?? now
            return (mon, now)
        case .month:
            return (cal.date(from: cal.dateComponents([.year, .month], from: now)) ?? now, now)
        case .lastMonth:
            let start = cal.date(from: cal.dateComponents([.year, .month], from: now)) ?? now
            let prev = cal.date(byAdding: .month, value: -1, to: start) ?? start
            return (prev, cal.date(byAdding: .day, value: -1, to: start) ?? start)
        case .year:
            return (cal.date(from: cal.dateComponents([.year], from: now)) ?? now, now)
        case .custom:
            return (min(from, to), max(from, to))
        }
    }

    private func lab(_ t: String) -> some View {
        Text(t).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
    }

    private func chip(_ t: String, _ on: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(on ? Palette.picked : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    Text(T("Stundenzettel laden")).sheetTitle()

                    VStack(alignment: .leading, spacing: 10) {
                        lab(T("Zeitraum"))
                        FlowChips(items: Range.allCases.map { ($0.title, $0 == range) }) { i in range = Range.allCases[i] }
                        if range == .custom {
                            DatePicker(T("Von"), selection: $from, in: ...Date(), displayedComponents: .date)
                            DatePicker(T("Bis"), selection: $to, in: ...Date(), displayedComponents: .date)
                        } else {
                            let b = bounds()
                            Text("\(Fmt.date(b.0)) – \(Fmt.date(b.1))").font(Typo.body).foregroundStyle(Palette.soft)
                        }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        lab(T("Nur an diesen Tagen"))
                        HStack(spacing: 6) {
                            ForEach(1...7, id: \.self) { d in dayKey(d) }
                        }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        Toggle(isOn: $byTime) { Text(T("Nur zu bestimmten Uhrzeiten")).font(Typo.strong).foregroundStyle(Palette.ink) }.tint(Palette.switchOn)
                        if byTime {
                            DatePicker(T("Beginn ab"), selection: $start, displayedComponents: .hourAndMinute)
                            DatePicker(T("Beginn bis"), selection: $end, displayedComponents: .hourAndMinute)
                        }
                    }

                    if state.sites.count > 1 {
                        VStack(alignment: .leading, spacing: 10) {
                            lab(T("Objekte"))
                            WrapRow(spacing: 8) {
                                chip(T("Alle"), places.isEmpty) { places = [] }
                                ForEach(state.sites) { s in
                                    chip(s.name, places.contains(s.name)) { if places.contains(s.name) { places.remove(s.name) } else { places.insert(s.name) } }
                                }
                            }
                        }
                    }

                    if isLead {
                        VStack(alignment: .leading, spacing: 10) {
                            lab(T("Für wen"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    chip(T("Ich"), who == "me") { who = "me" }
                                    chip(T("Ganzes Team"), who == "all") { who = "all" }
                                    ForEach(members.filter { $0.email.lowercased() != (state.me?.email ?? "").lowercased() }) { m in
                                        chip(m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName, who == m.email.lowercased()) { who = m.email.lowercased() }
                                    }
                                }
                            }
                        }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        lab(T("Format"))
                        HStack(spacing: 8) {
                            chip("PDF", format == "pdf") { format = "pdf" }
                            chip(T("Tabelle (CSV)"), format == "csv") { format = "csv" }
                        }
                    }

                    if let hits {
                        Text(hits.count == 0 ? T("Dafür gibt es keine Zeiten.") : hits.count == 1 ? T("1 Schicht, %@", Fmt.duration(ms: hits.ms)) : T("%1$d Schichten, %2$@", hits.count, Fmt.duration(ms: hits.ms)))
                            .font(Typo.strong).foregroundStyle(hits.count == 0 ? Palette.soft : Palette.ink).contentTransition(.numericText())
                    }
                    if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }

                    Button { download() } label: {
                        Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Label(T("Herunterladen"), systemImage: "arrow.down.circle.fill") } }
                            .font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || hits?.count == 0).opacity(hits?.count == 0 ? 0.4 : 1)
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            }
            .pageBackground()
            .toolbar { HeadItem(.topBarTrailing) { Button { dismiss() } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            .quickLookPreview($fileURL)
            .task(id: filter) {
                // Gleich zeigen, was im Zettel stehen wird.
                try? await Task.sleep(nanoseconds: 250_000_000)
                guard !Task.isCancelled else { return }
                let h: Hits? = try? await state.api.get("api/export", query: filter.merging(["count": "1"]) { $1 })
                if !Task.isCancelled { withAnimation(.schifta) { hits = h } }
            }
            .task {
                guard isLead else { return }
                if let res: CalResponse = try? await state.api.get("api/admin/calendar") { members = res.members ?? [] }
            }
        }
    }

    private func dayKey(_ d: Int) -> some View {
        let on = days.contains(d)
        // 4. Januar 2021 war ein Montag.
        let name = cal.date(from: DateComponents(year: 2021, month: 1, day: 3 + d)).map { Fmt.weekdayShort($0) } ?? ""
        return Button { Haptics.select(); if on { days.remove(d) } else { days.insert(d) } } label: {
            Text(name).font(.pt(15, .heavy)).foregroundStyle(on ? Palette.pickedInk : Palette.ink).lineLimit(1).minimumScaleFactor(0.92)
                .frame(maxWidth: .infinity, minHeight: 46).background(on ? Palette.picked : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    /// Alles Gewählte, für Zählen und Laden gleich.
    private var filter: [String: String] {
        let (a, b) = bounds()
        var q = ["from": Fmt.dayKey(a), "to": Fmt.dayKey(b)]
        if !days.isEmpty, days.count < 7 { q["days"] = days.sorted().map(String.init).joined(separator: ",") }
        if byTime { q["fromTime"] = hm(start); q["toTime"] = hm(end) }
        if !places.isEmpty { q["site"] = places.sorted().joined(separator: "\n") }
        if isLead && who != "me" { q["who"] = who }
        return q
    }
    private func hm(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.hour, .minute], from: d)
        return String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
    }

    private func download() {
        busy = true; error = nil
        let (a, b) = bounds()
        let f = Fmt.dayKey(a), t = Fmt.dayKey(b)
        let query = filter.merging(["format": format]) { $1 }
        Task {
            do {
                fileURL = try await state.api.download("GET", "api/export", query: query, fallbackName: "zeiten-\(f)-bis-\(t).\(format)")
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

/// Umbrechende Auswahl-Chips.
struct FlowChips: View {
    let items: [(String, Bool)]
    let action: (Int) -> Void
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                    Button { action(i) } label: {
                        Text(item.0).font(Typo.strong).foregroundStyle(item.1 ? Palette.pickedInk : Palette.ink)
                            .padding(.horizontal, 16).padding(.vertical, 10)
                            .background(item.1 ? Palette.picked : Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }
}
