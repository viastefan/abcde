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
                (Text(T("Wo arbeitet ihr?")).foregroundStyle(Palette.ink) + Text(" ") + Text(T("Danach richten sich Feiertage, Pausen und Regeln.")).foregroundStyle(Palette.soft))
                    .font(.system(size: 30, weight: .heavy)).tracking(-0.8)
                HStack(spacing: 10) {
                    ForEach(countries) { c in
                        let on = c.id == pick?.country
                        Button { Haptics.select(); withAnimation(.schifta) { if !on { pick = Pick(country: c.id, state: "") } } } label: {
                            VStack(spacing: 12) {
                                FlagView(country: c.id)
                                Text(c.name).font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                            }
                            .frame(maxWidth: .infinity).padding(.vertical, 18).padding(.horizontal, 4)
                            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                            .overlay { if on { RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Palette.ink, lineWidth: 2.5) } }
                        }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                if let country {
                    Text(country.stateWord).font(Typo.section).foregroundStyle(Palette.ink)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 8)], spacing: 8) {
                        ForEach(country.states) { s in
                            let on = s.id == pick?.state
                            Button { choose(Pick(country: country.id, state: s.id)) } label: {
                                Text(s.name).font(.system(size: 16, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                                    .foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                                    .frame(maxWidth: .infinity, minHeight: 46).padding(.horizontal, 10)
                                    .background(on ? Palette.ink : Palette.surface, in: Capsule())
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

struct FlagView: View {
    let country: String
    var body: some View {
        Group {
            switch country {
            case "DE": VStack(spacing: 0) { Color(hex: 0x1A1A1A); Color(hex: 0xD5001C); Color(hex: 0xFFCC00) }
            case "AT": VStack(spacing: 0) { Color(hex: 0xD8232F); Color.white; Color(hex: 0xD8232F) }
            default:
                Color(hex: 0xDA291C).overlay { ZStack { Rectangle().fill(.white).frame(width: 32, height: 10); Rectangle().fill(.white).frame(width: 10, height: 32) } }
            }
        }
        .frame(width: 54, height: 54).clipShape(Circle())
        .overlay { Circle().fill(RadialGradient(colors: [.white.opacity(0.45), .clear], center: UnitPoint(x: 0.32, y: 0.24), startRadius: 0, endRadius: 26)) }
        .shadow(color: .black.opacity(0.2), radius: 8, y: 5).accessibilityHidden(true)
    }
}
