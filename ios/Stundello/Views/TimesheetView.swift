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
                    // Der Stundensatz je Person, so wie er im Vertrag steht, mit dem Weg dorthin.
                    RatesCard()
                    // Die Zeiten des Teams ließen sich nur über die eigenen Zeiten laden, hier gehört es hin.
                    QuietButton(title: T("Stundenzettel laden"), systemImage: "arrow.down.doc") { showExport = true }
                } else {
                    monthHead
                    // Stunden mal Stundenlohn je Woche, als Punkte (Stefan, 02.01.2027: „Stundenlohn mit rein, als Grafik").
                    if !wageWeeks.isEmpty { wageCard }
                    if monthShifts.isEmpty { empty } else { ForEach(weeks) { week($0) } }
                    // Wann der Lohn kommt: jeder Monat mit Stand und Farbe. Ersetzt die schlichte Liste „Lohn" darunter.
                    PayMonthsCard(skipAmountOf: earned != nil ? monthKey : nil).padding(.top, 14)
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
        // Die Pille unten ist hier Nellos Eingabefeld (Agent C, NelloDesk, 02.01.2027): der Satz füllt „Zeit nachtragen" vor.
        .nelloInput(T("Sag Nello, wann du gearbeitet hast"), topic: "nachtrag") { _ in NelloDesk.shared.correcting = true }
        .quickLookPreview($pdfURL)
        .sheet(item: $sharing) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .sheet(isPresented: $showExport) {
            TimesheetExportSheet(team: state.lens == .admin && !mine).fittedSheet()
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
                arrow("chevron.backward", T("Voriger Monat"), off: oldest) { turn(-1) }
                arrow("chevron.forward", T("Nächster Monat"), off: latest) { turn(1) }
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
                    if loadingPDF { ProgressView().tint(Palette.keyGlyph) } else { Image(systemName: "arrow.down.doc").font(.mark(15, .semibold)) }
                    Text(T("PDF laden")).font(.pt(17, .semibold))
                }
                .foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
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

    // MARK: Lohn als Grafik

    private struct WageWeek: Identifiable { let id: Int; var wage: Double; var open: Double; var minutes: Int }
    /// Die bezahlten Schichten des Monats nach Kalenderwoche: Betrag, und wie viel davon noch auf die Freigabe wartet.
    private var wageWeeks: [WageWeek] {
        guard pricedMonth == month else { return [] }
        var cal = Calendar(identifier: .iso8601)
        cal.timeZone = Calendar.current.timeZone
        var out: [Int: WageWeek] = [:]
        for r in priced where r.status == "done" && (r.wage ?? 0) > 0 {
            guard let d = ISODate.parse(r.startAt) else { continue }
            let n = cal.component(.weekOfYear, from: d)
            var w = out[n] ?? WageWeek(id: n, wage: 0, open: 0, minutes: 0)
            w.wage += r.wage ?? 0
            if r.locked != true { w.open += r.wage ?? 0 }
            w.minutes += r.minutes + (r.goodwill?.minutes ?? 0)
            out[n] = w
        }
        // Über den Jahreswechsel steht die Woche 52 oder 53 vor der Woche 1.
        let first = Calendar.current.component(.month, from: month) == 1
        return out.values.sorted { a, b in
            let x = first && a.id > 50 ? a.id - 60 : a.id, y = first && b.id > 50 ? b.id - 60 : b.id
            return x < y
        }
    }

    /// Jede Woche eine Spalte aus Punkten: so hoch wie ihr Lohn, hell, was noch nicht freigegeben ist. Darunter der Stundenlohn mit dem
    /// Weg zum Vertrag, in dem er steht.
    private var wageCard: some View {
        let weeks = wageWeeks, open = weeks.reduce(0) { $0 + $1.open }
        let rates = Set(priced.filter { $0.status == "done" }.compactMap(\.rate))
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(T("Lohn je Woche")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                Text(T("Stunden × Stundenlohn")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
            }
            DotColumns(columns: weeks.map { w in
                DotColumns.Column(id: "\(w.id)", label: T("KW %d", w.id), value: w.wage, open: w.open, tone: Palette.calm, top: "\(Int(w.wage.rounded())) €")
            }, most: 6, dot: 12)
            if open > 0 {
                HStack(spacing: 14) {
                    HStack(spacing: 6) { Circle().fill(Palette.calm).frame(width: 10, height: 10); Text(T("freigegeben")).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                    HStack(spacing: 6) { Circle().fill(Palette.calm.opacity(0.32)).frame(width: 10, height: 10); Text(T("wartet auf Freigabe")).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                    Spacer(minLength: 0)
                }
                .lineLimit(1).minimumScaleFactor(0.8)
            }
            NavigationLink { ProtectionView() } label: {
                HStack(spacing: 8) {
                    if rates.count == 1, let r = rates.first {
                        Text(T("%@ je Stunde", Fmt.euro(r))).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        Text(T("laut Vertrag")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    } else {
                        Text(T("Stundenlohn laut Vertrag")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                    }
                    Spacer(minLength: 0)
                    Text(T("Vertrag")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                }
                .lineLimit(1).minimumScaleFactor(0.8).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
    }

    /// Die letzten zwölf Monate, der jetzige rechts.
    private var months: [Date] {
        let now = TimesheetView.startOfMonth(Date())
        return (0..<12).reversed().compactMap { Calendar.current.date(byAdding: .month, value: -$0, to: now) }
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
