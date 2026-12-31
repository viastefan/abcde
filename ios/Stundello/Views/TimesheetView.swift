import QuickLook
import SwiftUI

/// Stundenzettel: ein Monat, die Summe, jede Schicht, und das PDF zum
/// Öffnen und Teilen. Schichten: `GET /api/shifts`,
/// PDF: `GET /api/export/pdf?kind=times&from=…&to=…`, Lohn: `GET /api/wages?scope=mine`.
struct TimesheetView: View {
    @EnvironmentObject private var state: AppState
    @State private var month: Date = TimesheetView.startOfMonth(Date())
    @State private var loadingPDF = false
    @State private var showExport = false
    @State private var pdfURL: URL?
    @State private var sharing: ShareFile?
    @State private var wages: [WageLine] = []
    /// Die Schichten des gezeigten Monats mit Stundenlohn und Betrag (`GET /api/timesheet`).
    @State private var priced: [DayRow] = []
    @State private var pricedMonth: Date?
    /// Die Leitung sieht zuerst ihr Team, daneben die eigenen Zeiten. Dazu für alle: die Protokolle je Schicht
    /// (Stefan, 31.12.2026, 02:39: „unter Filter Protokolle").
    enum Part: Hashable { case team, mine, logs }
    /// In der Verwaltung gibt der Umschalter darüber den Teil vor; dann steht hier keiner (nie zwei Reihen).
    var fixed: Part? = nil
    @State private var chosen: Part = .team
    private var part: Part { fixed ?? chosen }
    private var mine: Bool { part != .team }
    private var shownPart: Binding<Part> {
        Binding(get: { state.lens == .admin || part == .logs ? part : .mine }, set: { chosen = $0 })
    }

    private static func startOfMonth(_ date: Date) -> Date {
        let calendar = Calendar.current
        return calendar.date(from: calendar.dateComponents([.year, .month], from: date)) ?? date
    }

    private var monthShifts: [Shift] {
        state.shifts
            .filter { shift in
                guard shift.isDone, let start = shift.startDate else { return false }
                return Calendar.current.isDate(start, equalTo: month, toGranularity: .month)
            }
            .sorted { $0.startAt > $1.startAt }
    }

    private var totalMs: Double { monthShifts.reduce(0) { $0 + $1.netMs() } }

    private var visibleWages: [WageLine] {
        // Der gezeigte Monat steht schon oben mit Betrag und Stand, unten also nicht noch einmal.
        wages.filter { $0.amount != nil && $0.status != "ohne-vertrag" && !(earned != nil && $0.month == monthKey) }
    }

    private var monthKey: String { String(Fmt.dayKey(month).prefix(7)) }

    private struct Earned { var gross: Double; var rate: Double?; var paidMinutes: Int; var status: String? }
    /// Stunden mal Stundenlohn. Ist der Monat schon freigegeben, gilt der Betrag der Abrechnung (mit Zuschlägen).
    /// Ohne hinterlegten Stundenlohn: nichts.
    private var earned: Earned? {
        guard pricedMonth == month else { return nil }
        let line = wages.first { $0.month == monthKey && $0.status != "ohne-vertrag" }
        if let line, line.status == "freigegeben" || line.status == "ausgezahlt", let a = line.amount, a > 0 {
            return Earned(gross: a, rate: nil, paidMinutes: 0, status: line.status)
        }
        let rows = priced.filter { $0.status == "done" && ($0.wage ?? 0) > 0 }
        guard !rows.isEmpty else { return nil }
        let rates = Set(rows.compactMap(\.rate))
        return Earned(gross: rows.reduce(0) { $0 + ($1.wage ?? 0) }, rate: rates.count == 1 ? rates.first : nil,
                      paidMinutes: rows.reduce(0) { $0 + $1.minutes + ($1.goodwill?.minutes ?? 0) }, status: line?.status)
    }

    var body: some View {
        ScrollView {
            // Komplett neu (Stefan, 26.12.2026, 12:51: „übersichtlich machen"): vorher standen Tag, Monat, Summe, zwei Tasten und alle Schichten
            // übereinander. Jetzt wählt die Leitung oben Team oder die eigenen Zeiten; der Monat blättert im Kopf und zeigt jeden Tag als Balken.
            VStack(alignment: .leading, spacing: 20) {
                if fixed == nil {
                    let parts: [Part] = state.lens == .admin ? [.team, .mine, .logs] : [.mine, .logs]
                    let names = parts.map { $0 == .team ? T("Team") : $0 == .logs ? T("Protokolle") : (state.lens == .admin ? T("Meine Zeiten") : T("Zeiten")) }
                    SegmentBar(titles: names, at: Binding(get: { parts.firstIndex(of: shownPart.wrappedValue) ?? 0 }, set: { chosen = parts[min($0, parts.count - 1)] }))
                }
                if part == .logs {
                    ShiftProtocols()
                } else if state.lens == .admin, !mine {
                    DayWagesCard()
                    // Die Zeiten des Teams ließen sich nur über die eigenen Zeiten laden, hier gehört es hin.
                    QuietButton(title: T("Stundenzettel laden"), systemImage: "arrow.down.doc") { showExport = true }
                } else {
                    monthHead
                    if monthShifts.isEmpty { empty } else { ForEach(weeks) { week($0) } }
                    if !visibleWages.isEmpty { pay }
                }
                // Der Stundenzettel selbst steckt schon in der Taste oben.
                if part == .logs { EmptyView() }
                else if state.lens == .admin, !mine { PdfTiles(kinds: ["times", "plan", "history", "all"]).padding(.top, 14) }
                else { PdfTiles(kinds: state.lens == .admin ? ["plan", "history", "all"] : ["plan", "history", "pay", "all"], title: T("Weitere PDFs")).padding(.top, 14) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Stundenzettel"))
        .quickLookPreview($pdfURL)
        .sheet(item: $sharing) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .sheet(isPresented: $showExport) {
            TimesheetExportSheet(team: state.lens == .admin && !mine).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .refreshable {
            await state.refreshShifts()
            await loadWages()
            await loadPriced()
        }
        .task(id: month) { await loadPriced() }
        .task {
            await state.refreshShifts()
            await loadWages()
        }
    }

    // MARK: Monat

    private func turn(_ n: Int) {
        guard let next = Calendar.current.date(byAdding: .month, value: n, to: month), next <= Self.startOfMonth(Date()), next >= (months.first ?? next) else { return }
        Haptics.select()
        withAnimation(.schifta) { month = next }
    }

    private var monthHead: some View {
        let latest = Calendar.current.isDate(month, equalTo: Date(), toGranularity: .month), oldest = months.first.map { month <= $0 } ?? false
        let minutes = Int((totalMs / 60_000).rounded())
        return VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 4) {
                Text(Fmt.month(month)).font(.pt(17, .semibold)).contentTransition(.opacity)
                Spacer(minLength: 0)
                arrow("chevron.left", T("Voriger Monat"), off: oldest) { turn(-1) }
                arrow("chevron.right", T("Nächster Monat"), off: latest) { turn(1) }
            }
            VStack(alignment: .leading, spacing: 0) {
                Text("\(Text(verbatim: String(format: "%d:%02d", minutes / 60, minutes % 60)).font(.fixed(46, .heavy)).tracking(-1.4))\(Text(verbatim: " " + T("Std.")).font(.fixed(20, .semibold)))")
                    .contentTransition(.numericText(value: Double(minutes)))
                if let e = earned { money(e, shown: minutes) }
                Text(monthShifts.count == 1 ? T("1 Schicht, Pausen abgezogen") : T("%d Schichten, Pausen abgezogen", monthShifts.count)).font(.pt(15, .medium)).opacity(0.85)
            }
            dots
            Menu {
                Button { openPDF() } label: { Label(T("Nur diesen Monat als PDF"), systemImage: "doc") }
                Button { openPDF(share: true) } label: { Label(T("Diesen Monat teilen"), systemImage: "square.and.arrow.up") }
                Button { showExport = true } label: { Label(T("Zeitraum selbst wählen"), systemImage: "calendar") }
            } label: {
                HStack(spacing: 8) {
                    if loadingPDF { ProgressView().tint(Palette.startGlyph) } else { Image(systemName: "arrow.down.doc").font(.mark(15, .semibold)) }
                    Text(T("PDF laden")).font(.pt(17, .semibold))
                }
                .foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.calm, in: Capsule())
            }
            .disabled(loadingPDF)
        }
        .foregroundStyle(Palette.ink)
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(tone: PageTone.hours, radius: 28) }
    }

    /// „× 14,00 € = 175,00 € brutto" liest sich als Fortsetzung der großen Stundenzahl. Weicht die bezahlte Zeit ab,
    /// stehen die bezahlten Stunden davor.
    private func money(_ e: Earned, shown: Int) -> some View {
        let gross = T("%@ brutto", Fmt.euro(e.gross))
        let hours = abs(e.paidMinutes - shown) > 1 ? String(format: "%d:%02d", e.paidMinutes / 60, e.paidMinutes % 60) + " " + T("Std.") + " " : ""
        let top = max(e.gross, wages.compactMap(\.amount).max() ?? 0)
        return VStack(alignment: .leading, spacing: 0) {
            Text(e.rate.map { "\(hours)× \(Fmt.euro($0)) = \(gross)" } ?? gross)
                .font(.pt(20, .heavy)).tracking(-0.4).lineLimit(1).minimumScaleFactor(0.75)
            NetAbout(net: PayGuess.net(e.gross, monthly: top))
            if let s = e.status { Text(wageStatus(s)).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
        }
        .padding(.vertical, 6)
    }

    private func arrow(_ symbol: String, _ label: String, off: Bool, _ run: @escaping () -> Void) -> some View {
        Button(action: run) { Image(systemName: symbol).font(.mark(14, .bold)).frame(width: 38, height: 38).background(Palette.wellKey, in: Circle()).contentShape(Circle()) }
            .buttonStyle(PressStyle()).disabled(off).opacity(off ? 0.35 : 1).accessibilityLabel(label)
    }

    /// Jeder Tag des Monats als Spalte aus Punkten (`DotDays`).
    private var dots: some View {
        var by = [Int: Double]()
        for s in monthShifts { if let d = s.startDate { by[Calendar.current.component(.day, from: d), default: 0] += s.netMs() / 3_600_000 } }
        return DotDays(month: month, hours: by)
    }

    // MARK: Wochen

    private struct Week: Identifiable { let id: Int; let title: String; let shifts: [Shift] }
    private var weeks: [Week] {
        var cal = Calendar(identifier: .iso8601)
        cal.timeZone = Calendar.current.timeZone
        let groups = Dictionary(grouping: monthShifts) { $0.startDate.map { cal.component(.weekOfYear, from: $0) } ?? 0 }
        return groups.map { (n, list) -> (Date, Week) in
            let newest = list.compactMap(\.startDate).max() ?? Date()
            return (newest, Week(id: n, title: cal.isDate(newest, equalTo: Date(), toGranularity: .weekOfYear) ? T("Diese Woche") : T("Woche %d", n), shifts: list))
        }
        .sorted { $0.0 > $1.0 }.map(\.1)
    }

    private func week(_ w: Week) -> some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            HStack {
                Text(w.title).sectionHead()
                Spacer(minLength: 8)
                Text(Fmt.duration(ms: w.shifts.reduce(0) { $0 + $1.netMs() })).font(Typo.heading).foregroundStyle(Palette.faint)
            }
            VStack(spacing: 0) { ForEach(w.shifts) { ShiftLogRow(shift: $0) } }
                .padding(.vertical, 6).cardGround(26).environment(\.onCard, true)
        }
        .padding(.top, 6)
    }

    private var empty: some View {
        HStack(spacing: 16) {
            SunkIcon(name: "uhr", size: 46)
            VStack(alignment: .leading, spacing: 1) {
                Text(T("Keine Zeiten in diesem Monat")).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(T("Sobald du eine Schicht beendest, steht sie hier.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(18).cardGround(26)
    }

    private var pay: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            SectionTitle(text: T("Lohn")).padding(.horizontal, 4)
            VStack(spacing: 0) {
                ForEach(visibleWages) { line in
                    HStack(spacing: 14) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(monthTitle(line.month)).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(wageStatus(line.status)).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        Spacer(minLength: 8)
                        Text(T("%@ brutto", Fmt.euro(line.amount ?? 0))).font(Typo.strong).foregroundStyle(Palette.ink)
                    }
                    .lineLimit(1).padding(.horizontal, 18).padding(.vertical, 10)
                }
            }
            .padding(.vertical, 4).cardGround(26)
        }
        .padding(.top, 14)
    }

    /// Die letzten zwölf Monate, der jetzige rechts.
    private var months: [Date] {
        let now = TimesheetView.startOfMonth(Date())
        return (0..<12).reversed().compactMap { Calendar.current.date(byAdding: .month, value: -$0, to: now) }
    }

    private func monthTitle(_ key: String) -> String {
        guard let date = Fmt.date(fromDayKey: key + "-01") else { return key }
        return Fmt.month(date)
    }

    private func wageStatus(_ status: String?) -> String {
        switch status {
        case "freigegeben": return T("Freigegeben")
        case "ausgezahlt": return T("Ausgezahlt")
        default: return T("Noch nicht freigegeben")
        }
    }

    private func loadWages() async {
        // Ohne Firma antwortet die Route mit einem Fehler; dann bleibt der Abschnitt weg.
        if let res: WagesResponse = try? await state.api.get("api/wages", query: ["scope": "mine"]) {
            wages = res.lines?.items ?? []
        }
    }

    private func loadPriced() async {
        let asked = month
        let last = Calendar.current.date(byAdding: DateComponents(month: 1, day: -1), to: asked) ?? asked
        // Ohne Firma oder ohne Netz bleibt nur die Stundenzahl stehen.
        let r: DayRowsResponse? = try? await state.api.get("api/timesheet", query: ["from": Fmt.dayKey(asked), "to": Fmt.dayKey(last), "mine": "1"])
        guard asked == month else { return }
        priced = r?.rows?.items ?? []
        pricedMonth = asked
    }

    private func openPDF(share: Bool = false) {
        guard !loadingPDF else { return }
        loadingPDF = true
        let calendar = Calendar.current
        let from = Fmt.dayKey(month)
        let lastDay = calendar.date(byAdding: DateComponents(month: 1, day: -1), to: month) ?? month
        let to = Fmt.dayKey(lastDay)
        Task {
            do {
                let url = try await state.api.download(
                    "GET", "api/export/pdf",
                    query: ["kind": "times", "from": from, "to": to],
                    fallbackName: "stundenzettel-\(from)-bis-\(to).pdf"
                )
                if share { sharing = ShareFile(url: url) } else { pdfURL = url }
            } catch {
                state.notice = state.handle(error)
            }
            loadingPDF = false
        }
    }
}
