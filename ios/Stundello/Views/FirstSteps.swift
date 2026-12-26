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

    /// Ziel per Zustand statt NavigationLink im Scroll-Streifen: tippt zuverlässig (Stefan, 15.12.2026).
    @State private var target: String?
    @State private var correcting = false

    private var entries: [(String, String, String)] {
        // Rundgang steht vorn, er ist das Wichtigste vor Ort (Stefan, 15.12.2026).
        var list: [(String, String, String)] = [
            ("rundgang", "i3d-rundgang", T("Rundgang")),
            ("nachtrag", "i3d-sanduhr", T("Nachtragen")), ("abwesenheit", "i3d-kalender", T("Abwesenheit")),
            ("material", "i3d-putzmittel", T("Material")), ("aufgaben", "i3d-aufgaben", T("Aufgaben")),
            ("formulare", "i3d-formular", T("Formulare")), ("unfall", "i3d-unfall", T("Unfall melden")), ("beanstandung", "i3d-beanstandung", T("Beanstandung")), ("punkte", "i3d-pokal", T("Punkte")), ("dokumente", "i3d-dokumente", T("Dokumente")),
        ]
        if isLead {
            list += [("vertraege", "i3d-vertrag", T("Verträge")), ("rechnungen", "i3d-rechnung", T("Rechnungen")),
                     ("loehne", "i3d-uhr", T("Löhne")), ("kontrolle", "i3d-kontrolle", T("Kontrolle"))]
        }
        // Ohne Objekt gibt es noch nichts abzugehen, zu kontrollieren oder zu belohnen.
        return state.sites.isEmpty ? list.filter { !["rundgang", "nachtrag", "punkte", "kontrolle", "loehne"].contains($0.0) } : list
    }

    /// Je Kachel ein gedeckter Farbton für den Strich, wie im Vorbild.
    private static let tones: [String: Color] = [
        "rundgang": Spark.orange, "nachtrag": Spark.amber, "abwesenheit": Spark.blue, "material": Spark.teal, "aufgaben": Spark.pink,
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
                                Button { Haptics.tap(); if e.0 == "nachtrag" { correcting = true } else { target = e.0 } } label: {
                                    RowLabel(symbol: "", title: e.2, showsChevron: true, image: e.1).padding(.horizontal, 12)
                                }
                                .buttonStyle(PressStyle())
                            }
                        }
                    }
                } else {
                // Ohne weißen Kasten drumherum: die Kacheln stehen frei auf dem Grund (Stefan, 26.12.2026, 07:48).
                    VStack(spacing: 0) {
                        // Kacheln in zwei Spalten statt Zeilen mit Pfeil (Stefan, 26.12.2026, 07:46: „moderner und ohne Pfeil").
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                            ForEach(rows, id: \.0) { e in
                                Button { Haptics.tap(); if e.0 == "nachtrag" { correcting = true } else { target = e.0 } } label: {
                                    // Wie im Vorbild (Stefan, 26.12.2026, 11:15): oben ein kleines farbiges Strichzeichen, darunter das Wort.
                                    VStack(alignment: .leading, spacing: 0) {
                                        Image(e.1).renderingMode(.template).resizable().scaledToFit().frame(width: 23, height: 23)
                                            .foregroundStyle(Self.tones[e.0] ?? Spark.slate)
                                        Spacer(minLength: 8)
                                        Text(e.2).font(.pt(17, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                                    }
                                    .padding(.horizontal, 14).padding(.top, 15).padding(.bottom, 13)
                                    .frame(maxWidth: .infinity, minHeight: 86, alignment: .leading)
                                    .cardGround(22)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(PressStyle())
                            }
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
                            Button { Haptics.tap(); if e.0 == "nachtrag" { correcting = true } else { target = e.0 } } label: {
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
        .sheet(isPresented: $correcting) { CorrectionSheet().presentationDetents(Metrics.tall).schiftaSheet() }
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
