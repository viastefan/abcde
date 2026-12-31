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
                // Bestellungen und Geräte an einem Ort (Stefan, 30.12.2026, 21:12/21:13: „zu groß, einiges zusammenführen").
                Row(icon: "i3d-putzmittel", title: T("Material"), destination: AnyView(HubTabs(key: "material", tabs: [
                    (T("Bestellungen"), AnyView(MaterialNativeView())), (T("Vorhanden"), AnyView(StockView())), (T("Geräte"), AnyView(DevicesNativeView()))]))),
                Row(icon: "i3d-formular", title: T("Formulare"), destination: AnyView(FormsNativeView())),
                Row(icon: "i3d-unfall", title: T("Unfall melden"), destination: AnyView(IncidentsNativeView())),
            ]),
            (T("Team und Zeit"), [
                Row(icon: "i3d-freigabe", title: T("Zeiten"), destination: AnyView(HubTabs(key: "zeiten", tabs: [
                    (T("Freigeben"), AnyView(ApprovalsView())), (T("Stunden"), AnyView(TimesheetView()))]))),
                Row(icon: "i3d-krank", title: T("Abwesenheiten"), destination: AnyView(AbsencesView())),
                Row(icon: "i3d-geld", title: T("Lohn"), destination: AnyView(HubTabs(key: "lohn", tabs: [
                    (T("Löhne"), AnyView(PayrollAdminView())), (T("Verdienst"), AnyView(EarningsView())),
                    (T("Lohndaten"), AnyView(StaffView())), (T("Geschützt"), AnyView(ProtectionView()))]))),
                Row(icon: "i3d-schluessel", title: T("Schlüssel"), destination: AnyView(KeysView())),
                Row(icon: "i3d-wunsch", title: T("Wissen"), destination: AnyView(LearnNativeView())),
                Row(icon: "i3d-pokal", title: T("Fortschritt"), destination: AnyView(RewardsView())),
            ]),
            (T("Verwaltung"), [
                Row(icon: "i3d-uhr", title: T("Protokoll"), destination: AnyView(ProtocolView())),
                Row(icon: "i3d-vertrag", title: T("Verträge"), destination: AnyView(ContractsNativeView())),
                Row(icon: "i3d-rechnung", title: T("Rechnungen"), destination: AnyView(InvoicesNativeView())),
                Row(icon: "i3d-dokumente", title: T("Dokumente"), destination: AnyView(DocumentsNativeView())),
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


/// Mehrere Bereiche an einem Ort: oben eine Reihe zum Umschalten, darunter der gewählte Bereich. Die letzte Wahl bleibt.
struct HubTabs: View {
    let key: String
    let tabs: [(String, AnyView)]
    @State private var at = 0

    var body: some View {
        tabs[min(at, tabs.count - 1)].1
            .id(at)
            .safeAreaInset(edge: .top, spacing: 0) {
                // Ein Umschalter in einer Fläche, gleich breite Teile: klar anders als Filter-Marken weiter unten.
                HStack(spacing: 4) {
                    ForEach(Array(tabs.enumerated()), id: \.offset) { i, t in
                        Button { Haptics.select(); withAnimation(.schifta) { at = i }; UserDefaults.standard.set(i, forKey: "hub-" + key) } label: {
                            Text(t.0).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.8).foregroundStyle(at == i ? Palette.ink : Palette.soft)
                                .frame(maxWidth: .infinity, minHeight: 38)
                                .background { if at == i { Capsule().fill(Palette.surface) } }
                                .contentShape(Capsule())
                        }
                        .buttonStyle(.plain).accessibilityAddTraits(at == i ? .isSelected : [])
                    }
                }
                .padding(4).background(Palette.ink.opacity(0.06), in: Capsule())
                .padding(.horizontal, Metrics.pagePadding).padding(.vertical, 8)
                .background(Palette.paper.opacity(0.94))
            }
            .onAppear { at = min(tabs.count - 1, max(0, UserDefaults.standard.integer(forKey: "hub-" + key))) }
    }
}
