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
/// Die gewählte Scheibe ist selbst Glas und lässt sich schieben (Stefan, 31.12.2026, 05:20: „nur Liquid Glass und Schieben geil mit
/// Effekt"): sie folgt dem Finger, wird dabei etwas größer und federt beim Loslassen auf den nächsten Teil.
struct SegmentBar: View {
    let titles: [String]
    @Binding var at: Int
    /// Wo der Finger gerade liegt, solange er schiebt.
    @GestureState private var hold: CGFloat?
    /// Der Teil unter dem Finger, für den Klick beim Überfahren.
    @State private var under: Int?
    @Environment(\.accessibilityReduceMotion) private var calm

    private static let inset: CGFloat = 3
    private static let height: CGFloat = 36

    var body: some View {
        GeometryReader { g in
            let n = max(1, titles.count)
            let w = max(1, (g.size.width - Self.inset * 2) / CGFloat(n))
            let rest = Self.inset + CGFloat(min(max(at, 0), n - 1)) * w
            let x = hold.map { min(max($0 - w / 2, Self.inset), g.size.width - Self.inset - w) } ?? rest
            ZStack(alignment: .leading) {
                SegmentThumb()
                    .frame(width: w, height: Self.height - Self.inset * 2)
                    .scaleEffect(x: hold == nil || calm ? 1 : 1.06, y: hold == nil || calm ? 1 : 1.1)
                    .offset(x: x)
                    .animation(calm ? nil : hold == nil ? .spring(response: 0.36, dampingFraction: 0.66) : .interactiveSpring(response: 0.16, dampingFraction: 0.82), value: x)
                    .animation(calm ? nil : .spring(response: 0.3, dampingFraction: 0.6), value: hold == nil)
                HStack(spacing: 0) {
                    ForEach(Array(titles.enumerated()), id: \.offset) { i, title in
                        Text(title).font(.pt(14, .semibold)).lineLimit(1).minimumScaleFactor(0.78)
                            .foregroundStyle((under ?? at) == i ? Palette.ink : Palette.soft)
                            .padding(.horizontal, 4).frame(width: w, height: Self.height)
                            .accessibilityAddTraits(at == i ? [.isButton, .isSelected] : .isButton)
                            .accessibilityAction { at = i }
                    }
                }
                .padding(.horizontal, Self.inset)
                .animation(.easeOut(duration: 0.15), value: under)
            }
            .contentShape(Capsule())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .updating($hold) { v, s, _ in s = v.location.x }
                    .onChanged { v in
                        let i = part(v.location.x, w, n)
                        if i != under { if under != nil { Haptics.select() }; under = i }
                    }
                    .onEnded { v in
                        let i = part(v.location.x, w, n)
                        under = nil
                        if i != at { Haptics.select() }
                        withAnimation(calm ? nil : .spring(response: 0.36, dampingFraction: 0.66)) { at = i }
                    }
            )
        }
        .frame(height: Self.height)
        .modifier(GlassSurface(shape: Capsule()))
        .shadow(color: .black.opacity(0.05), radius: 8, y: 3)
    }

    private func part(_ x: CGFloat, _ w: CGFloat, _ n: Int) -> Int { min(max(Int((x - Self.inset) / w), 0), n - 1) }
}

/// Die Scheibe hinter dem gewählten Teil: Liquid Glass, das auf den Finger antwortet. Vor iOS 26 helles Material mit feiner Kante.
private struct SegmentThumb: View {
    var body: some View {
        if #available(iOS 26.0, *) {
            Color.clear.glassEffect(.regular.interactive(), in: .capsule)
                .shadow(color: .black.opacity(0.08), radius: 4, y: 1)
        } else {
            Capsule().fill(.regularMaterial)
                .overlay { Capsule().fill(Palette.surface.opacity(0.7)) }
                .overlay { Capsule().strokeBorder(Palette.glassEdge, lineWidth: 1) }
                .shadow(color: .black.opacity(0.08), radius: 4, y: 1)
        }
    }
}
