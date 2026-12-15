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

    private var isCurrentMonth: Bool {
        Calendar.current.isDate(month, equalTo: Date(), toGranularity: .month)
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
                HStack(spacing: 8) {
                    Button {
                        shiftMonth(-1)
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(Typo.section)
                            .foregroundStyle(Palette.ink)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel(T("Monat davor"))
                    Text(Fmt.month(month))
                        .font(Typo.title)
                        .foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity)
                    Button {
                        shiftMonth(1)
                    } label: {
                        Image(systemName: "chevron.right")
                            .font(Typo.section)
                            .foregroundStyle(Palette.ink)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel(T("Monat danach"))
                    .opacity(isCurrentMonth ? 0 : 1)
                    .disabled(isCurrentMonth)
                    .accessibilityHidden(isCurrentMonth)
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
                            ShiftRowCard(shift: shift, showDay: true)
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
        .navigationTitle(T("Stundenzettel"))
        .navigationBarTitleDisplayMode(.inline)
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

    private func shiftMonth(_ delta: Int) {
        guard let next = Calendar.current.date(byAdding: .month, value: delta, to: month) else { return }
        if next > Date() { return }
        withAnimation(.schifta) { month = TimesheetView.startOfMonth(next) }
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
