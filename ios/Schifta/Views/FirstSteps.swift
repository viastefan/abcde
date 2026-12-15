import SwiftUI

// MARK: - Schnellzugriff (wie im mobilen Web)

/// Leiste mit 3D-Zeichen: Nachtragen, Abwesenheit, Material, Aufgaben, Formulare …
struct QuickAccessStrip: View {
    let isLead: Bool

    private func web(_ title: String, section: String) -> some View {
        WebSectionView(section: section, tab: nil).ignoresSafeArea(edges: .bottom).background(Palette.paper)
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    }

    /// Ziel per Zustand statt NavigationLink im Scroll-Streifen: tippt zuverlässig (Stefan, 15.12.2026).
    @State private var target: String?

    private var entries: [(String, String, String)] {
        var list: [(String, String, String)] = [
            ("nachtrag", "i3d-sanduhr", T("Nachtragen")), ("abwesenheit", "i3d-kalender", T("Abwesenheit")),
            ("material", "i3d-preise", T("Material")), ("aufgaben", "i3d-aufgaben", T("Aufgaben")),
            ("formulare", "i3d-freigabe", T("Formulare")), ("punkte", "i3d-pokal", T("Punkte")), ("dokumente", "i3d-dokumente", T("Dokumente")),
        ]
        if isLead {
            list += [("vertraege", "i3d-vertrag", T("Verträge")), ("rechnungen", "i3d-rechnung", T("Rechnungen")),
                     ("loehne", "i3d-uhr", T("Löhne")), ("kontrolle", "i3d-kontrolle", T("Kontrolle")), ("rundgang", "i3d-rundgang", T("Rundgang"))]
        }
        return list
    }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(entries, id: \.0) { e in
                    Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); target = e.0 } label: {
                        VStack(spacing: 6) {
                            Image(e.1).resizable().scaledToFit()
                                .frame(width: 46 * Icon3DSize.scale(e.1), height: 46 * Icon3DSize.scale(e.1))
                                .frame(width: 46, height: 46)
                            Text(e.2).font(.system(size: 12.5, weight: .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        .frame(width: 76).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, Metrics.pagePadding - 8)
        }
        .padding(.horizontal, -Metrics.pagePadding)
        .navigationDestination(item: $target) { key in destination(key) }
    }

    @ViewBuilder
    private func destination(_ key: String) -> some View {
        switch key {
        case "nachtrag": web(T("Nachtragen"), section: "nachtrag")
        case "abwesenheit": AbsencesView()
        case "material": MaterialNativeView()
        case "aufgaben": TasksView(embedded: true)
        case "formulare": web(T("Formulare"), section: "forms")
        case "punkte": RewardsView()
        case "dokumente": DocumentsNativeView()
        case "vertraege": ContractsNativeView()
        case "rechnungen": InvoicesNativeView()
        case "loehne": PayrollAdminView()
        case "kontrolle": InspectionsNativeView()
        default: web(T("Begehung"), section: "walk")
        }
    }
}

// MARK: - Gleiche Größe für alle 3D-Zeichen

/// Die 3D-Zeichen füllen ihr Bild unterschiedlich stark aus (Pokal und Dokumente fast
/// randvoll, Formulare und Kalender mit viel Luft). Damit alle im Schnellzugriff gleich
/// groß wirken wie Aufgaben und Formulare (Stefan, 15.12.2026), wird jedes Zeichen
/// nach seiner sichtbaren Fläche skaliert. Werte aus den @3x-Bildern gemessen:
/// Ziel = gleiche Fläche (0,74 des Rahmens), keine Seite größer als 0,80 des Rahmens.
enum Icon3DSize {
    private static let table: [String: CGFloat] = [
        "i3d-aufgaben": 0.96,
        "i3d-chat": 0.86,
        "i3d-dokumente": 0.88,
        "i3d-einstellungen": 0.85,
        "i3d-freigabe": 1.04,
        "i3d-geraet": 0.93,
        "i3d-glocke": 0.91,
        "i3d-home": 0.88,
        "i3d-kalender": 1.13,
        "i3d-kontrolle": 0.91,
        "i3d-objekte": 0.90,
        "i3d-pokal": 0.88,
        "i3d-preise": 0.91,
        "i3d-rechnung": 0.91,
        "i3d-rundgang": 0.91,
        "i3d-sanduhr": 0.89,
        "i3d-team": 1.11,
        "i3d-uhr": 0.96,
        "i3d-vertrag": 0.91,
        "i3d-zauber": 0.91
    ]

    /// Faktor für den Bildrahmen; unbekannte Zeichen bleiben bei 1.
    static func scale(_ name: String) -> CGFloat { table[name] ?? 1 }
}

// MARK: - Erste Schritte (nur Leitung, solange die Firma leer ist)

struct FirstStepsCard: View {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.firstSteps.off") private var off = false
    @State private var imports: Int?
    @State private var members = 0
    @State private var importing = false
    @State private var open: String?
    @State private var a = ""
    @State private var b = ""
    @State private var busy = false
    @State private var error: String?

    private struct Ignore: Decodable {}
    private struct Batches: Decodable { struct B: Decodable { var undoneAt: String? }; var batches: [B]? }

    private var siteDone: Bool { !state.sites.isEmpty }
    private var personDone: Bool { members > 0 }
    private var importDone: Bool { (imports ?? 0) > 0 }
    private var allDone: Bool { siteDone && personDone && importDone }

    var body: some View {
        Group {
            if !off && imports != nil && !allDone {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(T("Erste Schritte")).font(.system(size: 22, weight: .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                        Spacer(minLength: 0)
                        Button { withAnimation(.schifta) { off = true } } label: {
                            Image(systemName: "xmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(Palette.soft)
                                .frame(width: 32, height: 32).background(Palette.fill, in: Circle())
                        }.buttonStyle(PressStyle())
                    }
                    step("site", "i3d-objekte", T("Erstes Objekt"), siteDone, T("Anlegen"))
                    step("person", "i3d-team", T("Ersten Mitarbeiter einladen"), personDone, T("Einladen"))
                    HStack(spacing: 12) {
                        DotIcon(name: "i3d-dokumente", size: 36, ambient: false).opacity(importDone ? 0.5 : 1)
                        Text(T("Daten übernehmen")).font(.system(size: 16, weight: .semibold)).foregroundStyle(importDone ? Palette.faint : Palette.ink)
                            .strikethrough(importDone, color: Palette.faint)
                        Spacer(minLength: 0)
                        if importDone { doneMark } else {
                            Button { importing = true } label: { pill(T("Starten")) }.buttonStyle(PressStyle())
                        }
                    }
                    .frame(minHeight: 52)
                }
                .padding(20)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                .transition(.opacity.combined(with: .scale(scale: 0.97)))
            }
        }
        .task { await load() }
        .sheet(isPresented: $importing, onDismiss: { Task { await load() } }) {
            ImportFlow().presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
    }

    private var doneMark: some View {
        Image(systemName: "checkmark").font(.system(size: 14, weight: .heavy)).foregroundStyle(Palette.live)
            .frame(width: 32, height: 32).background(Palette.live.opacity(0.15), in: Circle())
    }

    private func pill(_ t: String) -> some View {
        Text(t).font(.system(size: 14.5, weight: .heavy)).foregroundStyle(Palette.startGlyph)
            .padding(.horizontal, 16).frame(height: 38).background(Palette.ink, in: Capsule())
    }

    @ViewBuilder
    private func step(_ key: String, _ image: String, _ title: String, _ done: Bool, _ cta: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                DotIcon(name: image, size: 36, ambient: false).opacity(done ? 0.5 : 1)
                Text(title).font(.system(size: 16, weight: .semibold)).foregroundStyle(done ? Palette.faint : Palette.ink)
                    .strikethrough(done, color: Palette.faint)
                Spacer(minLength: 0)
                if done { doneMark }
                else if open != key {
                    Button { withAnimation(.schifta) { open = key; a = ""; b = ""; error = nil } } label: { pill(cta) }.buttonStyle(PressStyle())
                }
            }
            .frame(minHeight: 52)
            if open == key && !done {
                VStack(spacing: 8) {
                    TextField(key == "site" ? T("Name, z. B. Praxis Dr. Sommer") : T("Name"), text: $a).fieldStyle()
                    TextField(key == "site" ? T("Adresse (optional)") : T("E-Mail"), text: $b)
                        .keyboardType(key == "person" ? .emailAddress : .default).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                    if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                    HStack(spacing: 10) {
                        Button { withAnimation(.schifta) { open = nil } } label: {
                            Text(T("Abbrechen")).font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 46).background(Palette.fill, in: Capsule())
                        }.buttonStyle(PressStyle())
                        Button { submit(key) } label: {
                            Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Text(T("Speichern")) } }
                                .font(.system(size: 15, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                                .frame(maxWidth: .infinity, minHeight: 46).background(Palette.ink, in: Capsule())
                        }.buttonStyle(PressStyle()).disabled(busy || a.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }

    private func submit(_ key: String) {
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                if key == "site" {
                    var body: [String: Any] = ["name": a.trimmingCharacters(in: .whitespaces)]
                    if !b.trimmingCharacters(in: .whitespaces).isEmpty { body["address"] = b.trimmingCharacters(in: .whitespaces) }
                    let _: Ignore = try await state.api.request("POST", "api/sites", body: body)
                } else {
                    let _: Ignore = try await state.api.request("POST", "api/admin/members", body: ["name": a.trimmingCharacters(in: .whitespaces), "email": b.trimmingCharacters(in: .whitespaces)])
                }
                withAnimation(.schifta) { open = nil }
                await state.refreshAll()
                await load()
            } catch { self.error = T("Das hat nicht geklappt. Bitte noch einmal.") }
        }
    }

    private func load() async {
        if let r: Batches = try? await state.api.get("api/admin/import") {
            imports = (r.batches ?? []).filter { $0.undoneAt == nil }.count
        } else { imports = 0 }
        if let c: CompanyResponse = try? await state.api.get("api/company") {
            let me = state.me?.email.lowercased()
            members = (c.members?.items ?? []).filter { $0.email.lowercased() != me }.count
        }
    }
}
