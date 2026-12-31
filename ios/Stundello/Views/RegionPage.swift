import SwiftUI

// MARK: - Land und Region: `GET/PATCH /api/region`, Liste aus `GET /api/wissen`

/// Erster Einstieg der Leitung: Deutschland, Österreich oder Schweiz, dann das
/// Bundesland oder der Kanton. Danach richten sich Feiertage, Pausen und Regeln.
struct RegionPage: View {
    @EnvironmentObject private var state: AppState
    struct Place: Decodable, Identifiable { var id: String; var name: String }
    struct Country: Decodable, Identifiable { var id: String; var name: String; var stateWord: String; var states: [Place] }
    private struct Pick: Decodable, Equatable { var country: String; var state: String }
    private struct Lists: Decodable { var countries: [Country]? }
    private struct Now: Decodable { var region: Pick?; var suggestion: Pick?; var chosen: Bool? }
    private struct Saved: Decodable {}

    @State private var lands: [RegionLand] = []
    @State private var country = ""
    @State private var region = ""
    /// Erst nach dem Laden zählt eine Änderung als Wahl.
    @State private var live = false
    @State private var saving: Task<Void, Never>?
    @State private var trouble: String?
    /// Nur für den Prüfstand: mit der Wahl des Landes beginnen.
    var choosing = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                SetupHead(strong: T("Wo arbeitet ihr?"), soft: T("Danach richten sich Feiertage, Pausen und Regeln."))
                // Ohne Netz stand hier nur die Überschrift, und eine Wahl, die nicht ankam, fiel niemandem auf (31.12.2026).
                // Über dem Rad: darunter verschwand der Hinweis in der Einrichtung hinter „Weiter".
                if let trouble { ErrorBox(text: trouble, key: T("Noch einmal")) { again() }.transition(.opacity) }
                if !lands.isEmpty, !country.isEmpty { RegionWheel(lands: lands, country: $country, region: $region, choosing: choosing).transition(.opacity) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 28).padding(.bottom, 20)
        }
        .scrollBounceBehavior(.basedOnSize)
        .task { await load() }
        .onChange(of: country + "-" + region) { _, _ in if live { save(after: 0.9) } }
        .onDisappear { saving = nil }
    }

    private func again() {
        trouble = nil
        if lands.isEmpty { Task { await load() } } else { save(after: 0) }
    }

    private func load() async {
        guard lands.isEmpty else { return }
        async let lists: Lists? = try? await state.api.get("api/wissen")
        async let now: Now? = try? await state.api.get("api/region")
        let (l, n) = await (lists, now)
        guard let known = l, n != nil else {
            if !Task.isCancelled { withAnimation(.schifta) { trouble = T("Keine Verbindung. Bitte prüfe dein Netz.") } }
            return
        }
        let p = n?.chosen == true ? n?.region : (n?.suggestion ?? n?.region)
        withAnimation(.schifta) {
            country = p?.country ?? "DE"; region = p?.state ?? ""
            lands = (known.countries ?? []).map { c in RegionLand(id: c.id, name: c.name, word: c.stateWord, states: c.states.map { .init(id: $0.id, name: $0.name) }) }
        }
        if n?.chosen != true, !region.isEmpty { save(after: 0) }
        live = true
    }

    /// Das Rad läuft über viele Länder: gespeichert wird erst, wenn es kurz steht.
    private func save(after wait: Double) {
        let c = country, r = region
        guard !c.isEmpty, !r.isEmpty else { return }
        saving?.cancel()
        saving = Task {
            if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
            guard !Task.isCancelled else { return }
            do {
                let _: Saved = try await state.api.request("PATCH", "api/region", body: ["country": c, "state": r])
                if trouble != nil { withAnimation(.schifta) { trouble = nil } }
            } catch is CancellationError {
            } catch { withAnimation(.schifta) { trouble = T("Deine Wahl ist noch nicht gespeichert.") } }
        }
    }
}

/// Flagge als ruhiges flaches Rechteck, ohne Glanz und ohne Kugel (Stefan, 26.12.2026, 12:46: „nicht so kindisch").
struct FlagView: View {
    let country: String
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 9, style: .continuous)
        Group {
            switch country {
            case "DE": VStack(spacing: 0) { Color(hex: 0x1F1F1F); Color(hex: 0xC8202F); Color(hex: 0xF2C230) }
            case "AT": VStack(spacing: 0) { Color(hex: 0xC8313D); Color(hex: 0xFAFAFA); Color(hex: 0xC8313D) }
            default:
                Color(hex: 0xC8313D).overlay { ZStack { RoundedRectangle(cornerRadius: 1).fill(Color(hex: 0xFAFAFA)).frame(width: 21, height: 6.5); RoundedRectangle(cornerRadius: 1).fill(Color(hex: 0xFAFAFA)).frame(width: 6.5, height: 21) } }
            }
        }
        .frame(width: 52, height: 36).clipShape(shape)
        .overlay { shape.strokeBorder(.black.opacity(0.08), lineWidth: 1) }
        .accessibilityHidden(true)
    }
}
