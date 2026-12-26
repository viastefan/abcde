import SwiftUI

// MARK: - Schnellzugriff (wie im mobilen Web)

/// Leiste mit 3D-Zeichen: Nachtragen, Abwesenheit, Material, Aufgaben, Formulare …
struct QuickAccessStrip: View {
    let isLead: Bool
    /// Als graue Liste wie die Zeilen darunter (Mehr-Reiter), statt als Leiste (Stefan, 23.12.2026).
    var asList = false
    @State private var showAll = false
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
            ("formulare", "i3d-formular", T("Formulare")), ("unfall", "i3d-krank", T("Unfall melden")), ("beanstandung", "i3d-beanstandung", T("Beanstandungen")), ("punkte", "i3d-pokal", T("Punkte")), ("dokumente", "i3d-dokumente", T("Dokumente")),
        ]
        if isLead {
            list += [("vertraege", "i3d-vertrag", T("Verträge")), ("rechnungen", "i3d-rechnung", T("Rechnungen")),
                     ("loehne", "i3d-uhr", T("Löhne")), ("kontrolle", "i3d-kontrolle", T("Kontrolle"))]
        }
        // Ohne Objekt gibt es noch nichts abzugehen, zu kontrollieren oder zu belohnen.
        return state.sites.isEmpty ? list.filter { !["rundgang", "nachtrag", "punkte", "kontrolle", "loehne"].contains($0.0) } : list
    }

    var body: some View {
        Group {
            if asList {
                // Nicht mehr alle auf einmal (Stefan, 25.12.2026, 18:06: „Schnellzugriffe sind zu viel"): die ersten fünf,
                // der Rest klappt mit „Alle anzeigen" auf. Nichts ist weg.
                let rows = entries.filter { !skip.contains($0.0) }
                // Ohne weißen Kasten drumherum: die Kacheln stehen frei auf dem Grund (Stefan, 26.12.2026, 07:48).
                    VStack(spacing: 0) {
                        // Kacheln in zwei Spalten statt Zeilen mit Pfeil (Stefan, 26.12.2026, 07:46: „moderner und ohne Pfeil").
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                            ForEach(showAll || rows.count <= 6 ? rows : Array(rows.prefix(6)), id: \.0) { e in
                                Button { Haptics.tap(); if e.0 == "nachtrag" { correcting = true } else { target = e.0 } } label: {
                                    HStack(spacing: 10) {
                                        Image(e.1).resizable().scaledToFit().frame(width: 22, height: 22)
                                        Text(e.2).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                                        Spacer(minLength: 0)
                                    }
                                    .padding(.horizontal, 14).frame(minHeight: 50)
                                    .background(Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(PressStyle())
                            }
                        }
                        if rows.count > 6 {
                            Button { Haptics.tap(); withAnimation(.schifta) { showAll.toggle() } } label: {
                                // Mittige, ruhige Kapsel statt einer losen Textzeile (Stefan, 26.12.2026, 06:51).
                                HStack(spacing: 6) {
                                    Text(showAll ? T("Weniger anzeigen") : T("Alle anzeigen")).font(.pt(13, .semibold)).foregroundStyle(Palette.soft)
                                    Image(systemName: showAll ? "chevron.up" : "chevron.down").font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.soft)
                                }
                                .padding(.horizontal, 14).frame(height: 32)
                                .background(Palette.surface, in: Capsule())
                                .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8).padding(.bottom, 8).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle())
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
                        Text(T("Erste Schritte")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                        Spacer(minLength: 0)
                        Button { withAnimation(.schifta) { off = true } } label: {
                            Image(systemName: "xmark").font(.mark(12, .heavy)).foregroundStyle(Palette.soft)
                                .frame(width: 32, height: 32).background(Palette.fill, in: Circle())
                        }.buttonStyle(PressStyle())
                    }
                    step("site", "i3d-objekte", T("Erstes Objekt"), siteDone, T("Anlegen"))
                    step("person", "i3d-team", T("Ersten Mitarbeiter einladen"), personDone, T("Einladen"))
                    HStack(spacing: 12) {
                        Zeichen(name: "i3d-dokumente", size: 38).opacity(importDone ? 0.5 : 1)
                        Text(T("Daten importieren")).font(.pt(16, .semibold)).foregroundStyle(importDone ? Palette.faint : Palette.ink)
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
            ImportFlow().presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private var doneMark: some View {
        Image(systemName: "checkmark").font(.mark(14, .heavy)).foregroundStyle(Palette.live)
            .frame(width: 32, height: 32).background(Palette.live.opacity(0.15), in: Circle())
    }

    private func pill(_ t: String) -> some View {
        Text(t).font(.pt(14.5, .heavy)).foregroundStyle(Palette.keyGlyph)
            .padding(.horizontal, 16).frame(height: 38).background(Palette.key, in: Capsule())
    }

    @ViewBuilder
    private func step(_ key: String, _ image: String, _ title: String, _ done: Bool, _ cta: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Zeichen(name: image, size: 38).opacity(done ? 0.5 : 1)
                Text(title).font(.pt(16, .semibold)).foregroundStyle(done ? Palette.faint : Palette.ink)
                    .strikethrough(done, color: Palette.faint)
                Spacer(minLength: 0)
                if done { doneMark }
                else if open != key {
                    Button {
                        // Objekte legt man mit Aven an: sprechen, tippen oder Foto.
                        if key == "site" { Haptics.tap(); state.noteTarget = .siteAven; return }
                        withAnimation(.schifta) { open = key; a = ""; b = ""; error = nil }
                    } label: { pill(cta) }.buttonStyle(PressStyle())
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
                            Text(T("Abbrechen")).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 46).background(Palette.fill, in: Capsule())
                        }.buttonStyle(PressStyle())
                        Button { submit(key) } label: {
                            Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Speichern")) } }
                                .font(.pt(15, .heavy)).foregroundStyle(Palette.keyGlyph)
                                .frame(maxWidth: .infinity, minHeight: 46).background(Palette.key, in: Capsule())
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
