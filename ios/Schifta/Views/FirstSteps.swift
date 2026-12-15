import SwiftUI

// MARK: - Schnellzugriff (wie im mobilen Web)

/// Leiste mit 3D-Zeichen: Nachtragen, Abwesenheit, Material, Aufgaben, Formulare …
struct QuickAccessStrip: View {
    let isLead: Bool

    private func web(_ title: String, section: String) -> some View {
        WebSectionView(section: section, tab: nil).ignoresSafeArea(edges: .bottom).background(Palette.paper)
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                item("i3d-sanduhr", T("Nachtragen")) { web(T("Nachtragen"), section: "nachtrag") }
                item("i3d-kalender", T("Abwesenheit")) { AbsencesView() }
                item("i3d-preise", T("Material")) { MaterialNativeView() }
                item("i3d-aufgaben", T("Aufgaben")) { TasksView(embedded: true) }
                item("i3d-vertrag", T("Formulare")) { web(T("Formulare"), section: "forms") }
                item("i3d-pokal", T("Punkte")) { RewardsView() }
                item("i3d-dokumente", T("Dokumente")) { DocumentsNativeView() }
                if isLead {
                    item("i3d-vertrag", T("Verträge")) { ContractsNativeView() }
                    item("i3d-preise", T("Rechnungen")) { InvoicesNativeView() }
                    item("i3d-uhr", T("Löhne")) { PayrollAdminView() }
                    item("i3d-kontrolle", T("Kontrolle")) { InspectionsNativeView() }
                    item("i3d-rundgang", T("Rundgang")) { web(T("Begehung"), section: "walk") }
                }
            }
            .padding(.horizontal, Metrics.pagePadding - 8)
        }
        .padding(.horizontal, -Metrics.pagePadding)
    }

    /// 3D-Zeichen ohne Fläche: dezent grau mit einem Hauch Orange.
    private func item<D: View>(_ image: String, _ title: String, @ViewBuilder destination: @escaping () -> D) -> some View {
        NavigationLink { destination() } label: {
            VStack(spacing: 5) {
                Image(image).resizable().scaledToFit().frame(width: 50, height: 50)
                    .saturation(0.55).brightness(0.14).colorMultiply(Color(hex: 0xFFD2AE))
                Text(title).font(.system(size: 13, weight: .semibold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(width: 80).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

// MARK: - Erste Schritte (nur Leitung, solange die Firma leer ist)

struct FirstStepsCard: View {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.firstSteps.off") private var off = false
    @State private var imports: Int?
    @State private var members = 0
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
                        Image("i3d-dokumente").resizable().scaledToFit().frame(width: 36, height: 36).opacity(importDone ? 0.5 : 1)
                        Text(T("Daten übernehmen")).font(.system(size: 16, weight: .semibold)).foregroundStyle(importDone ? Palette.faint : Palette.ink)
                            .strikethrough(importDone, color: Palette.faint)
                        Spacer(minLength: 0)
                        if importDone { doneMark } else {
                            NavigationLink {
                                WebSectionView(section: nil, tab: "admin").ignoresSafeArea(edges: .bottom).background(Palette.paper)
                                    .navigationTitle(T("Daten übernehmen")).navigationBarTitleDisplayMode(.inline)
                            } label: { pill(T("Starten")) }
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
                Image(image).resizable().scaledToFit().frame(width: 36, height: 36).opacity(done ? 0.5 : 1)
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
