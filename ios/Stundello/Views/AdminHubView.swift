import SwiftUI

// MARK: - Verwaltung (nur Leitung)

/// Alle Bereiche der Leitung aus der Web-App an einem Ort (Stefan, 15.12.2026):
/// alles nativ. Je Zeile nur der Name, kein zweiter Satz
/// (Stefan, 16.12.2026): wer hier ist, weiß, was „Rechnungen“ sind.
struct AdminHubView: View {
    private struct Row: Identifiable {
        let id = UUID()
        let icon: String
        let title: String
        let destination: AnyView
    }

    private var groups: [(String, [Row])] {
        [
            (T("Betrieb"), [
                Row(icon: "i3d-team", title: T("Team live"), destination: AnyView(LiveView(embedded: true))),
                Row(icon: "i3d-aufgaben", title: T("Aufgaben"), destination: AnyView(TasksView(embedded: true))),
                Row(icon: "i3d-kalender", title: T("Plan"), destination: AnyView(PlanView(embedded: true))),
                Row(icon: "i3d-glocke", title: T("Ausfall und Planung"), destination: AnyView(PlanningView())),
                Row(icon: "i3d-rundgang", title: T("Rundgang"), destination: AnyView(WalkNativeView())),
                Row(icon: "i3d-kontrolle", title: T("Kontrollen"), destination: AnyView(InspectionsNativeView())),
                Row(icon: "i3d-bewertung", title: T("Bewertungen"), destination: AnyView(RatingsNativeView())),
                Row(icon: "i3d-beanstandung", title: T("Beanstandungen"), destination: AnyView(ComplaintsNativeView())),
                Row(icon: "i3d-putzmittel", title: T("Material"), destination: AnyView(MaterialNativeView())),
                Row(icon: "i3d-formular", title: T("Formulare"), destination: AnyView(FormsNativeView())),
                Row(icon: "i3d-unfall", title: T("Unfall melden"), destination: AnyView(IncidentsNativeView())),
            ]),
            (T("Team und Zeit"), [
                Row(icon: "i3d-freigabe", title: T("Zeiten freigeben"), destination: AnyView(ApprovalsView())),
                Row(icon: "i3d-sanduhr", title: T("Stunden"), destination: AnyView(TimesheetView())),
                Row(icon: "i3d-krank", title: T("Abwesenheiten"), destination: AnyView(AbsencesView())),
                Row(icon: "i3d-geld", title: T("Löhne"), destination: AnyView(PayrollAdminView())),
                Row(icon: "i3d-kontrolle", title: T("Versicherung und Lohndaten"), destination: AnyView(StaffView())),
                Row(icon: "i3d-vertrag", title: T("Lohn und Zeiten geschützt"), destination: AnyView(ProtectionView())),
                Row(icon: "i3d-preise", title: T("Verdienst"), destination: AnyView(EarningsView())),
                Row(icon: "i3d-schluessel", title: T("Schlüssel"), destination: AnyView(KeysView())),
                Row(icon: "i3d-wunsch", title: T("Wissen"), destination: AnyView(LearnNativeView())),
                Row(icon: "i3d-pokal", title: T("Fortschritt"), destination: AnyView(RewardsView())),
            ]),
            (T("Verwaltung"), [
                Row(icon: "i3d-uhr", title: T("Protokoll"), destination: AnyView(ProtocolView())),
                Row(icon: "i3d-vertrag", title: T("Verträge"), destination: AnyView(ContractsNativeView())),
                Row(icon: "i3d-rechnung", title: T("Rechnungen"), destination: AnyView(InvoicesNativeView())),
                Row(icon: "i3d-dokumente", title: T("Dokumente"), destination: AnyView(DocumentsNativeView())),
                Row(icon: "i3d-wischmop", title: T("Geräte"), destination: AnyView(DevicesNativeView())),
                Row(icon: "brands", title: T("KI verbinden"), destination: AnyView(ConnectorsNativeView())),
                Row(icon: "i3d-einstellungen", title: T("Firma"), destination: AnyView(CompanyNativeView())),
            ]),
        ]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(group.0).sectionHead()
                        // Zeichen, Schrift und Höhe wie die Zeilen in „Mehr" (Stefan, 26.12.2026, 10:52).
                        Card(rows: true) {
                            VStack(spacing: 0) {
                                ForEach(group.1) { row in
                                    NavigationLink { row.destination } label: {
                                        if row.icon == "brands" {
                                            HStack(spacing: 10) {
                                                BrandTrio().scaleEffect(27 / 38).frame(width: 27, height: 27)
                                                Text(row.title).font(Typo.row).foregroundStyle(Palette.ink)
                                                Spacer(minLength: 8)
                                                RowArrow()
                                            }
                                            .padding(.vertical, 12).padding(.horizontal, 12).contentShape(Rectangle())
                                        } else {
                                            RowLabel(symbol: "", title: row.title, showsChevron: true, image: row.icon).padding(.horizontal, 12)
                                        }
                                    }
                                    .buttonStyle(PressStyle())
                                }
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Verwaltung"))
    }
}
