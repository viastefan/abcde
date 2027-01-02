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
                // Eine Reihe statt zwei (Stefan, 31.12.2026, 03:50: „zweimal Tabs geht nicht"): Team, eigene Zeiten und Protokolle stehen
                // neben „Freigeben", der Stundenzettel zeigt dann keinen eigenen Umschalter mehr.
                Row(icon: "i3d-freigabe", title: T("Zeiten"), destination: AnyView(HubTabs(key: "zeiten4", tabs: [
                    (T("Freigeben"), AnyView(ApprovalsView())), (T("Team"), AnyView(TimesheetView(fixed: .team))),
                    (T("Meine"), AnyView(TimesheetView(fixed: .mine))), (T("Protokolle"), AnyView(TimesheetView(fixed: .logs)))]))),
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
                SegmentBar(titles: tabs.map { $0.0 }, at: Binding(get: { at }, set: { i in at = i; UserDefaults.standard.set(i, forKey: "hub-" + key) }))
                    .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 10)
                    // Derselbe weiche Glas-Grund wie über Plan und Team: Inhalt darunter bleibt zu erkennen, steht aber nicht im Schalter.
                    .background { HeadTabsGlass() }
            }
            .onAppear { at = min(tabs.count - 1, max(0, UserDefaults.standard.integer(forKey: "hub-" + key))) }
    }
}

/// Der eine Umschalter der App (Stefan, 31.12.2026, 03:50): niedrig, als Liquid Glass, gleich breite Teile. Nie zwei davon
/// untereinander; was eine zweite Reihe wäre, kommt als weiterer Teil in diese.
/// Seit 31.12.2026, 11:18 ist es der echte Umschalter von iOS, derselbe wie bei WhatsApp („konnte man ziehen, wurde geil animiert, ein
/// bisschen größer; jetzt sind sie grau, das darf nirgendwo grau sein"): weiße Scheibe, die beim Schieben zu Liquid Glass wird, sich
/// abhebt und größer wird. Nachgebaut sah Glas auf Glas grau aus.
struct SegmentBar: View {
    let titles: [String]
    @Binding var at: Int
    static let height: CGFloat = 32

    var body: some View {
        NativeSegments(titles: titles, at: $at)
            .frame(height: Self.height)
            .frame(maxWidth: .infinity)
            // Echtes Liquid Glass unter dem Umschalter (Stefan, 02.01.2027: „Tabs immer noch nicht Liquid Glass"). Vor iOS 26 der
            // hauchzarte kühle Grund.
            .background {
                if #available(iOS 26.0, *) { Color.clear.glassEffect(.regular, in: .capsule) }
                else { Capsule().fill(Color(light: 0xE9EDF4, dark: 0x1D2025)) }
            }
    }
}

private struct NativeSegments: UIViewRepresentable {
    let titles: [String]
    @Binding var at: Int

    func makeCoordinator() -> Hand { Hand(self) }

    /// Nach jedem Umbruch blendet iOS seinen Grund neu ein, deshalb wird er dort wieder weggenommen.
    final class Bare: UISegmentedControl {
        override func layoutSubviews() {
            super.layoutSubviews()
            for v in subviews where type(of: v) == UIImageView.self { v.alpha = 0 }
        }
    }

    func makeUIView(context: Context) -> UISegmentedControl {
        let c = Bare(items: titles)
        c.selectedSegmentIndex = min(max(at, 0), max(0, titles.count - 1))
        // Weiß im Hellen, helles Grau auf dunklem Grund im Dunkeln. Der Grund darunter bleibt hauchzart.
        c.selectedSegmentTintColor = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 0.30, alpha: 1) : .white }
        c.backgroundColor = .clear
        let font = UIFont.systemFont(ofSize: 14, weight: .semibold)
        c.setTitleTextAttributes([.font: font, .foregroundColor: UIColor(Palette.soft)], for: .normal)
        c.setTitleTextAttributes([.font: font, .foregroundColor: UIColor(Palette.ink)], for: .selected)
        c.apportionsSegmentWidthsByContent = false
        c.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        c.addTarget(context.coordinator, action: #selector(Hand.changed(_:)), for: .valueChanged)
        for i in titles.indices { shrink(c, i) }
        return c
    }

    func updateUIView(_ c: UISegmentedControl, context: Context) {
        context.coordinator.parent = self
        if c.numberOfSegments != titles.count {
            c.removeAllSegments()
            for (i, t) in titles.enumerated() { c.insertSegment(withTitle: t, at: i, animated: false) }
        } else {
            for (i, t) in titles.enumerated() where c.titleForSegment(at: i) != t { c.setTitle(t, forSegmentAt: i) }
        }
        for i in titles.indices { shrink(c, i) }
        let want = min(max(at, 0), max(0, titles.count - 1))
        if c.selectedSegmentIndex != want { c.selectedSegmentIndex = want }
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UISegmentedControl, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? 320, height: SegmentBar.height)
    }

    /// Lange Wörter (Polnisch, Russisch) werden kleiner statt abgeschnitten.
    private func shrink(_ c: UISegmentedControl, _ i: Int) {
        // Der graue Grund von iOS sind schlichte Bilder hinter den Teilen; Schrift und Glas-Scheibe liegen in eigenen Klassen.
        for v in c.subviews where type(of: v) == UIImageView.self { v.alpha = 0 }
        for v in c.subviews { for l in v.subviews { if let l = l as? UILabel { l.adjustsFontSizeToFitWidth = true; l.minimumScaleFactor = 0.78 } } }
    }

    final class Hand: NSObject {
        var parent: NativeSegments
        init(_ p: NativeSegments) { parent = p }
        @MainActor @objc func changed(_ c: UISegmentedControl) { Haptics.select(); parent.at = c.selectedSegmentIndex }
    }
}
