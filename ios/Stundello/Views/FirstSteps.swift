import SwiftUI

// MARK: - Schnellzugriff (wie im mobilen Web)

/// Leiste mit 3D-Zeichen: Nachtragen, Abwesenheit, Material, Aufgaben, Formulare …
struct QuickAccessStrip: View {
    let isLead: Bool
    /// Als graue Liste wie die Zeilen darunter (Mehr-Reiter), statt als Leiste (Stefan, 23.12.2026).
    var asList = false
    /// In „Mehr" untereinander als Zeilen, auf „Heute" als Kacheln (Stefan, 26.12.2026, 08:38).
    var rowsBelow = false
    /// In der Liste weglassen, was dort ohnehin als eigene Zeile steht.
    var skip: Set<String> = []
    @EnvironmentObject private var state: AppState
    /// Punkte stehen nur da, wenn die Leitung sie eingeschaltet hat (RewardsView.swift).
    @ObservedObject private var rewards = RewardsGate.shared

    /// Ziel per Zustand statt NavigationLink im Scroll-Streifen: tippt zuverlässig (Stefan, 15.12.2026).
    @State private var target: String?
    @State private var correcting = false
    @State private var scanning = false
    private func open(_ key: String) { if key == "nachtrag" { correcting = true } else if key == "schild" { scanning = true } else if key == "plan" { state.openPlan() } else { target = key } }

    private var entries: [(String, String, String)] {
        // Vorn, was am häufigsten gebraucht wird: Material, Melden, Nachtragen, Plan, Abwesenheit (Stefan, 30.12.2026, 04:12).
        var list: [(String, String, String)] = [
            ("material", "i3d-putzmittel", T("Material")), ("beanstandung", "i3d-beanstandung", T("Melden")),
            ("nachtrag", "i3d-sanduhr", T("Nachtragen")), ("plan", "i3d-kalender", T("Plan")), ("abwesenheit", "i3d-krank", T("Abwesenheit")),
            ("rundgang", "i3d-rundgang", T("Rundgang")), ("schild", "i3d-schild", T("Raum scannen")), ("aufgaben", "i3d-aufgaben", T("Aufgaben")),
            ("formulare", "i3d-formular", T("Formulare")), ("unfall", "i3d-unfall", T("Unfall melden")), ("punkte", "i3d-pokal", T("Punkte")), ("dokumente", "i3d-dokumente", T("Dokumente")),
        ]
        if isLead {
            list += [("vertraege", "i3d-vertrag", T("Verträge")), ("rechnungen", "i3d-rechnung", T("Rechnungen")),
                     ("loehne", "i3d-uhr", T("Löhne")), ("kontrolle", "i3d-kontrolle", T("Kontrolle"))]
        }
        if !rewards.shows(state) { list.removeAll { $0.0 == "punkte" } }
        // Ohne Objekt gibt es noch nichts abzugehen, zu kontrollieren oder zu belohnen.
        return state.sites.isEmpty ? list.filter { !["rundgang", "schild", "nachtrag", "punkte", "kontrolle", "loehne"].contains($0.0) } : list
    }

    /// Je Kachel ein gedeckter Farbton für den Strich, wie im Vorbild.
    private static let tones: [String: Color] = [
        "rundgang": Spark.orange, "schild": Spark.blue, "nachtrag": Spark.amber, "abwesenheit": Spark.blue, "material": Spark.teal, "aufgaben": Spark.pink, "plan": Spark.blue,
        "formulare": Spark.violet, "unfall": Spark.orange, "beanstandung": Spark.amber, "punkte": Spark.pink, "dokumente": Spark.slate,
        "vertraege": Spark.violet, "rechnungen": Spark.blue, "loehne": Spark.teal, "kontrolle": Spark.slate,
    ]

    var body: some View {
        Group {
            if asList {
                // Nicht mehr alle auf einmal (Stefan, 25.12.2026, 18:06: „Schnellzugriffe sind zu viel"): die ersten fünf,
                // der Rest klappt mit „Alle anzeigen" auf. Nichts ist weg.
                let rows = entries.filter { !skip.contains($0.0) }
                if rowsBelow {
                    Card(padding: 8) {
                        VStack(spacing: 0) {
                            ForEach(rows, id: \.0) { e in
                                Button { Haptics.tap(); open(e.0) } label: {
                                    RowLabel(symbol: "", title: e.2, showsChevron: true, image: e.1).padding(.horizontal, 12)
                                }
                                .buttonStyle(PressStyle())
                            }
                        }
                    }
                } else {
                // Ohne weißen Kasten drumherum: die Kacheln stehen frei auf dem Grund (Stefan, 26.12.2026, 07:48).
                    VStack(spacing: 0) {
                        // Versetzte Kacheln (Stefan, 26.12.2026, 12:40: „noch neuartiger"): mal ist die linke breiter, mal die rechte. Das Zeichen
                        // liegt groß in seiner Farbe eingelassen oben rechts und läuft über den Rand, das Wort steht unten links.
                        // Drei gleich große Kacheln je Reihe, alle auf einen Blick (Stefan, 01.01.2027, 14:24: „diese ganzen Container … besser machen").
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                            ForEach(rows, id: \.0) { tile($0).frame(height: 84) }
                        }
                        // Alle stehen sofort da, ohne „Alle anzeigen" (07:53).
                    }
                }
            } else {
                // Ruhige Kapseln statt großer Zeichen (Stefan, 23.12.2026: „die Icons sind zu groß"): kleines Zeichen,
                // Wort daneben, grauer Grund wie „Woanders starten".
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(entries, id: \.0) { e in
                            Button { Haptics.tap(); open(e.0) } label: {
                                HStack(spacing: 8) {
                                    Image(e.1).resizable().scaledToFit().frame(width: 22, height: 22)
                                    Text(e.2).font(.pt(15, .bold)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                                }
                                .padding(.leading, 14).padding(.trailing, 16).frame(height: 46)
                                .background(Palette.surface, in: Capsule())
                                .contentShape(Capsule())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .padding(.horizontal, Metrics.pagePadding)
                }
                .padding(.horizontal, -Metrics.pagePadding)
            }
        }
        .navigationDestination(item: $target) { key in destination(key) }
        .fullScreenCover(isPresented: $scanning) { SignScanner().environmentObject(state) }
        .sheet(isPresented: $correcting) { CorrectionSheet().fittedSheet() }
    }

    private func tile(_ e: (String, String, String)) -> some View {
        SunkTile(title: e.2, icon: String(e.1.dropFirst(4)), tone: Self.tones[e.0] ?? Spark.slate, small: true) { open(e.0) }
    }

    @ViewBuilder
    private func destination(_ key: String) -> some View {
        switch key {
        case "abwesenheit": AbsencesView()
        case "material": MaterialNativeView()
        case "aufgaben": TasksView(embedded: true)
        case "formulare": FormsNativeView()
        case "unfall": IncidentsNativeView()
        case "beanstandung": ComplaintsNativeView()
        case "punkte": RewardsView()
        case "dokumente": DocumentsNativeView()
        case "vertraege": ContractsNativeView()
        case "rechnungen": InvoicesNativeView()
        case "loehne": PayrollAdminView()
        case "kontrolle": InspectionsNativeView()
        default: WalkNativeView()
        }
    }
}
