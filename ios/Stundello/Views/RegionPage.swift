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

    @State private var countries: [Country] = []
    @State private var pick: Pick?

    private var country: Country? { countries.first { $0.id == pick?.country } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(T("Wo arbeitet ihr?")).font(.pt(29, .heavy)).tracking(-0.9).foregroundStyle(Palette.ink)
                    Text(T("Danach richten sich Feiertage, Pausen und Regeln.")).font(.pt(19, .medium)).tracking(-0.2).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: 10) {
                    ForEach(countries) { c in
                        let on = c.id == pick?.country
                        Button { Haptics.select(); withAnimation(.schifta) { if !on { pick = Pick(country: c.id, state: "") } } } label: {
                            VStack(spacing: 12) {
                                FlagView(country: c.id)
                                Text(c.name).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                            }
                            .frame(maxWidth: .infinity).padding(.vertical, 18).padding(.horizontal, 4)
                            .cardGround(26)
                            .overlay { if on { RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(Palette.action, lineWidth: 2.5) } }
                        }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                if let country {
                    Text(country.stateWord).font(Typo.section).foregroundStyle(Palette.ink)
                    // Jeder Name so breit, wie er ist: „Mecklenburg-Vorpommern" steht ganz da.
                    WrapRow(spacing: 8) {
                        ForEach(country.states) { s in
                            let on = s.id == pick?.state
                            Button { choose(Pick(country: country.id, state: s.id)) } label: {
                                Text(s.name).font(.pt(16, .semibold)).lineLimit(1).fixedSize()
                                    .foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                                    .padding(.horizontal, 16).frame(minHeight: 44)
                                    .background { if on { Capsule().fill(Palette.action) } else { Capsule().fill(Palette.surface).overlay { Capsule().strokeBorder(Palette.edge, lineWidth: 0.8) } } }
                                    .contentShape(Capsule())
                            }
                            .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
            }
            .padding(Metrics.pagePadding).padding(.top, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .task {
            if let l: Lists = try? await state.api.get("api/wissen") { countries = l.countries ?? [] }
            if let n: Now = try? await state.api.get("api/region"), pick == nil {
                withAnimation(.schifta) { pick = n.chosen == true ? n.region : (n.suggestion ?? n.region) }
                if n.chosen != true, let p = pick { save(p) }
            }
        }
    }

    private func choose(_ p: Pick) { Haptics.select(); withAnimation(.schifta) { pick = p }; save(p) }
    private func save(_ p: Pick) {
        guard !p.state.isEmpty else { return }
        Task { let _: Saved? = try? await state.api.request("PATCH", "api/region", body: ["country": p.country, "state": p.state]) }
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
