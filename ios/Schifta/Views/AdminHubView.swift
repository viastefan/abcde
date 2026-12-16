import SwiftUI

// MARK: - Verwaltung (nur Leitung)

/// Alle Bereiche der Leitung aus der Web-App an einem Ort (Stefan, 15.12.2026):
/// was nativ da ist, öffnet nativ, der Rest eingebettet. Je Zeile nur der Name, kein zweiter Satz
/// (Stefan, 16.12.2026): wer hier ist, weiß, was „Rechnungen“ sind.
struct AdminHubView: View {
    private struct Row: Identifiable {
        let id = UUID()
        let icon: String
        let title: String
        let destination: AnyView
    }

    private func web(_ title: String, section: String? = nil, tab: String? = nil, view: String? = nil) -> AnyView {
        AnyView(WebSectionView(section: section, tab: tab, view: view).ignoresSafeArea(edges: .bottom).background(Palette.paper).pageTitle(title))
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
                Row(icon: "i3d-putzmittel", title: T("Material"), destination: AnyView(MaterialNativeView())),
                Row(icon: "i3d-freigabe", title: T("Formulare"), destination: web(T("Formulare"), section: "forms")),
            ]),
            (T("Team und Zeit"), [
                Row(icon: "i3d-freigabe", title: T("Zeiten freigeben"), destination: AnyView(ApprovalsView())),
                Row(icon: "i3d-sanduhr", title: T("Stunden"), destination: AnyView(TimesheetView())),
                Row(icon: "i3d-krank", title: T("Abwesenheiten"), destination: AnyView(AbsencesView())),
                Row(icon: "i3d-geld", title: T("Löhne"), destination: AnyView(PayrollAdminView())),
                Row(icon: "i3d-vertrag", title: T("Lohn und Zeiten geschützt"), destination: AnyView(ProtectionView())),
                Row(icon: "i3d-preise", title: T("Verdienst"), destination: AnyView(EarningsView())),
                Row(icon: "i3d-schluessel", title: T("Schlüssel"), destination: AnyView(KeysView())),
                Row(icon: "i3d-wunsch", title: T("Wissen"), destination: web(T("Wissen"), section: "learn")),
                Row(icon: "i3d-pokal", title: T("Fortschritt"), destination: AnyView(RewardsView())),
            ]),
            (T("Verwaltung"), [
                Row(icon: "i3d-uhr", title: T("Protokoll"), destination: AnyView(ProtocolView())),
                Row(icon: "i3d-vertrag", title: T("Verträge"), destination: AnyView(ContractsNativeView())),
                Row(icon: "i3d-rechnung", title: T("Rechnungen"), destination: AnyView(InvoicesNativeView())),
                Row(icon: "i3d-dokumente", title: T("Dokumente"), destination: AnyView(DocumentsNativeView())),
                Row(icon: "i3d-wischmop", title: T("Geräte"), destination: web(T("Geräte"), section: "devices")),
                Row(icon: "i3d-chat", title: T("KI verbinden"), destination: AnyView(ConnectorsNativeView())),
                Row(icon: "i3d-einstellungen", title: T("Admin und System"), destination: web(T("Admin und System"), tab: "admin", view: "firma")),
            ]),
        ]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(group.0).font(Typo.section).foregroundStyle(Palette.ink)
                        Card(padding: 8) {
                            VStack(spacing: 0) {
                                ForEach(group.1) { row in
                                    NavigationLink { row.destination } label: {
                                        HStack(spacing: 14) {
                                            Image(row.icon).resizable().scaledToFit().frame(width: 38, height: 38)
                                            Text(row.title).font(Typo.strong).foregroundStyle(Palette.ink)
                                            Spacer(minLength: 0)
                                            Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                                        }
                                        .padding(.horizontal, 12).frame(minHeight: 58)
                                        .contentShape(Rectangle())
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
