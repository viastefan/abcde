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
    @State private var wages: [WageLine] = []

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
        wages.filter { $0.amount != nil && $0.status != "ohne-vertrag" }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                if state.lens == .admin { DayWagesCard() }
                // Monate als Reihe: kein zweiter Pfeil auf der Seite (Stefan, 15.12.2026).
                ScrollViewReader { proxy in
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(months, id: \.self) { m in
                                let on = Calendar.current.isDate(m, equalTo: month, toGranularity: .month)
                                Button { Haptics.select(); withAnimation(.schifta) { month = m } } label: {
                                    Text(Fmt.month(m)).font(Typo.strong).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                                        .padding(.horizontal, 18).frame(height: 46).background(on ? Palette.ink : Palette.surface, in: Capsule())
                                }
                                .buttonStyle(PressStyle()).id(m).accessibilityAddTraits(on ? .isSelected : [])
                            }
                        }
                        .padding(.horizontal, Metrics.pagePadding)
                    }
                    .padding(.horizontal, -Metrics.pagePadding)
                    .onAppear { proxy.scrollTo(month, anchor: .trailing) }
                }

                Card(padding: 24) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(Fmt.duration(ms: totalMs))
                            .font(Typo.largeTitle)
                            .foregroundStyle(Palette.ink)
                        Text(monthShifts.count == 1 ? T("1 Schicht, ohne Pausen gerechnet") : T("%d Schichten, ohne Pausen gerechnet", monthShifts.count))
                            .font(Typo.body)
                            .foregroundStyle(Palette.soft)
                    }
                }

                PrimaryButton(title: T("Stundenzettel laden"), isLoading: false) { showExport = true }
                Button { openPDF() } label: {
                    HStack(spacing: 8) {
                        if loadingPDF { ProgressView() }
                        Text(T("Nur diesen Monat als PDF")).font(Typo.strong).foregroundStyle(Palette.ink)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                }

                if monthShifts.isEmpty {
                    EmptyState(symbol: "clock", title: T("Keine Zeiten in diesem Monat"))
                } else {
                    VStack(spacing: 12) {
                        ForEach(monthShifts) { shift in
                            ShiftLogRow(shift: shift)
                        }
                    }
                }

                PdfTiles(kinds: state.lens == .admin ? ["times", "plan", "history", "all"] : ["times", "plan", "history", "pay", "all"]).padding(.top, 14)

                if !visibleWages.isEmpty {
                    VStack(spacing: 12) {
                        SectionTitle(text: T("Lohn"))
                        ForEach(visibleWages) { line in
                            Card(padding: 18) {
                                HStack(alignment: .firstTextBaseline, spacing: 12) {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(monthTitle(line.month))
                                            .font(Typo.strong)
                                            .foregroundStyle(Palette.ink)
                                        Text(wageStatus(line.status))
                                            .font(Typo.small)
                                            .foregroundStyle(Palette.soft)
                                    }
                                    Spacer(minLength: 8)
                                    Text(T("%@ brutto", Fmt.euro(line.amount ?? 0)))
                                        .font(Typo.strong)
                                        .foregroundStyle(Palette.ink)
                                }
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Stundenzettel"))
        .quickLookPreview($pdfURL)
        .sheet(isPresented: $showExport) {
            TimesheetExportSheet().presentationDetents(Metrics.tall).presentationDragIndicator(.visible).presentationCornerRadius(36)
        }
        .refreshable {
            await state.refreshShifts()
            await loadWages()
        }
        .task {
            await state.refreshShifts()
            await loadWages()
        }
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

    private func openPDF() {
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
                pdfURL = url
            } catch {
                state.notice = state.handle(error)
            }
            loadingPDF = false
        }
    }
}
