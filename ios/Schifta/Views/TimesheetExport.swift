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
    @State private var who = "me"          // "me" | "all" | E-Mail
    @State private var members: [CalMember] = []
    @State private var busy = false
    @State private var fileURL: URL?
    @State private var error: String?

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
        Text(t).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
    }

    private func chip(_ t: String, _ on: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(Typo.strong).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(on ? Palette.action : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    Text(T("Stundenzettel laden")).font(Typo.largeTitle).foregroundStyle(Palette.ink)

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

                    if isLead {
                        VStack(alignment: .leading, spacing: 10) {
                            lab(T("Für wen"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    chip(T("Ich"), who == "me") { who = "me" }
                                    chip(T("Ganzes Team"), who == "all") { who = "all"; format = "csv" }
                                    ForEach(members) { m in
                                        chip(m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName, who == m.email.lowercased()) { who = m.email.lowercased() }
                                    }
                                }
                            }
                            if who == "all" { Text(T("Das ganze Team gibt es als Tabelle (CSV), eine Person auch als PDF.")).font(Typo.small).foregroundStyle(Palette.soft) }
                        }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        lab(T("Format"))
                        HStack(spacing: 8) {
                            if who != "all" { chip("PDF", format == "pdf") { format = "pdf" } }
                            chip(T("Tabelle (CSV)"), format == "csv") { format = "csv" }
                        }
                    }

                    if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }

                    Button { download() } label: {
                        Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Label(T("Herunterladen"), systemImage: "arrow.down.circle.fill") } }
                            .font(.pt(19, .heavy)).foregroundStyle(Palette.startGlyph)
                            .frame(maxWidth: .infinity, minHeight: 58).background(Palette.action, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            }
            .pageBackground()
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { dismiss() } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            .quickLookPreview($fileURL)
            .task {
                guard isLead else { return }
                if let res: CalResponse = try? await state.api.get("api/admin/calendar") { members = res.members ?? [] }
            }
        }
    }

    private func download() {
        busy = true; error = nil
        let (a, b) = bounds()
        let f = Fmt.dayKey(a), t = Fmt.dayKey(b)
        var query = ["format": format, "from": f, "to": t]
        if isLead && who != "me" { query["who"] = who }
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
                        Text(item.0).font(Typo.strong).foregroundStyle(item.1 ? Palette.startGlyph : Palette.ink)
                            .padding(.horizontal, 16).padding(.vertical, 10)
                            .background(item.1 ? Palette.action : Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }
}
