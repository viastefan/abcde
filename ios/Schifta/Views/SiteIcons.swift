import SwiftUI
import CoreLocation

/// Eigenes Zeichen je Objekt (Stefan, 15.12.2026): Bei 20 Objekten erkennt man
/// sie sofort am Icon und an der Farbe — in Aufgaben, Plan, Heute und Objekte.
/// Gespeichert als Schlüssel in `api/sites` (`icon`), sonst aus dem Namen erraten.
struct SiteIconKind: Identifiable, Equatable {
    let id: String
    let symbol: String
    let color: UInt32
    let title: String

    static let all: [SiteIconKind] = [
        .init(id: "praxis", symbol: "cross.case.fill", color: 0xE0483A, title: "Praxis"),
        .init(id: "klinik", symbol: "cross.fill", color: 0xC2364F, title: "Klinik"),
        .init(id: "buero", symbol: "building.2.fill", color: 0x2F7DE1, title: "Büro"),
        .init(id: "fitness", symbol: "dumbbell.fill", color: 0xEE7A2B, title: "Fitness"),
        .init(id: "schule", symbol: "graduationcap.fill", color: 0x5B5BD6, title: "Schule"),
        .init(id: "kita", symbol: "figure.and.child.holdinghands", color: 0xE25C9B, title: "Kita"),
        .init(id: "hotel", symbol: "bed.double.fill", color: 0x8E5CE6, title: "Hotel"),
        .init(id: "gastro", symbol: "fork.knife", color: 0xD69A1E, title: "Gastro"),
        .init(id: "laden", symbol: "bag.fill", color: 0x18A3A3, title: "Laden"),
        .init(id: "lager", symbol: "shippingbox.fill", color: 0x9A6B3F, title: "Lager"),
        .init(id: "wohnen", symbol: "house.fill", color: 0x2FA36B, title: "Wohnen"),
        .init(id: "treppenhaus", symbol: "stairs", color: 0x6B7280, title: "Treppenhaus"),
        .init(id: "bank", symbol: "banknote.fill", color: 0x3C8D5A, title: "Bank"),
        .init(id: "auto", symbol: "car.fill", color: 0x3A4A5C, title: "Autohaus"),
        .init(id: "werkstatt", symbol: "wrench.and.screwdriver.fill", color: 0x7A5A2E, title: "Werkstatt"),
        .init(id: "kirche", symbol: "building.columns.fill", color: 0x8A7A64, title: "Öffentlich"),
        .init(id: "sonst", symbol: "sparkles", color: 0xC2581F, title: "Sonstiges"),
    ]

    static func by(_ id: String?) -> SiteIconKind? { all.first { $0.id == id } }

    /// Aus dem Objektnamen erraten, wenn niemand ein Zeichen gewählt hat.
    static func guess(_ name: String) -> SiteIconKind {
        let n = name.lowercased()
        let rules: [(String, [String])] = [
            ("praxis", ["praxis", "arzt", "dr.", "zahn", "physio", "therap"]),
            ("klinik", ["klinik", "krankenhaus", "pflege", "senioren"]),
            ("fitness", ["fitness", "gym", "injoy", "sport", "studio", "mcfit"]),
            ("schule", ["schule", "uni", "akademie", "gymnasium"]),
            ("kita", ["kita", "kindergarten", "krippe", "hort"]),
            ("hotel", ["hotel", "pension", "gästehaus", "hostel"]),
            ("gastro", ["restaurant", "café", "cafe", "gasthof", "bistro", "bar ", "bäckerei", "kantine"]),
            ("laden", ["laden", "shop", "markt", "boutique", "store", "apotheke"]),
            ("lager", ["lager", "halle", "logistik", "cargo"]),
            ("treppenhaus", ["treppenhaus", "stiege"]),
            ("wohnen", ["wohnung", "haus", "villa", "wohnanlage", "whg"]),
            ("bank", ["bank", "sparkasse", "versicherung"]),
            ("auto", ["auto", "kfz"]),
            ("werkstatt", ["werkstatt", "handwerk"]),
            ("kirche", ["kirche", "rathaus", "amt", "gemeinde"]),
            ("buero", ["büro", "buero", "office", "kanzlei", "agentur", "gmbh"]),
        ]
        for (id, words) in rules where words.contains(where: { n.contains($0) }) { return by(id)! }
        // Unbekannt: Farbe stabil aus dem Namen, damit sich Objekte trotzdem unterscheiden.
        let palette: [UInt32] = [0x2F7DE1, 0x8E5CE6, 0x18A3A3, 0xE25C9B, 0xD69A1E, 0x2FA36B, 0x5B5BD6]
        let h = n.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF }
        return .init(id: "sonst", symbol: "building.2.fill", color: palette[h % palette.count], title: "Objekt")
    }
}

@MainActor
final class SiteIconStore: ObservableObject {
    static let shared = SiteIconStore()
    @Published var icons: [String: String] = [:]
    @Published var colors: [String: UInt32] = [:]
    /// Hochgeladene Objekt-Fotos (Adresse je Objektname).
    @Published var photos: [String: String] = [:]
    private var loadedAt: Date?

    /// Auswahl im Objekt-Editor: ruhige, klare Farben.
    static let palette: [UInt32] = [0xE0763A, 0x2F7DE1, 0x18A3A3, 0x2FA36B, 0x8E5CE6, 0xE25C9B, 0xD69A1E, 0xE0483A, 0x5B5BD6, 0x3A4A5C]

    func kind(for name: String) -> SiteIconKind {
        SiteIconKind.by(icons[name.lowercased()]) ?? SiteIconKind.guess(name)
    }

    /// Farbe des Objekts: gewählt, sonst die des Icons.
    func colorHex(for name: String) -> UInt32 { colors[name.lowercased()] ?? kind(for: name).color }
    func color(for name: String) -> Color { Color(hex: colorHex(for: name)) }

    func set(_ name: String, _ id: String) { icons[name.lowercased()] = id }
    func setColor(_ name: String, _ hex: UInt32) { colors[name.lowercased()] = hex }

    func setPhotos(_ records: [SiteRecord]) {
        var map: [String: String] = [:]
        for s in records { if let u = s.imageUrl, !u.isEmpty { map[s.name.lowercased()] = u } }
        if map != photos { photos = map }
    }

    static func parse(_ s: String?) -> UInt32? {
        guard let s, s.hasPrefix("#"), s.count == 7 else { return nil }
        return UInt32(s.dropFirst(), radix: 16)
    }
    static func hexString(_ v: UInt32) -> String { String(format: "#%06X", v) }

    func load(_ state: AppState, force: Bool = false) async {
        if !force, let t = loadedAt, Date().timeIntervalSince(t) < 60 { return }
        if let r: SitesResponse = try? await state.api.get("api/sites") {
            var map: [String: String] = [:]
            var cols: [String: UInt32] = [:]
            for s in r.sites?.items ?? [] {
                if let i = s.icon, !i.isEmpty { map[s.name.lowercased()] = i }
                if let c = SiteIconStore.parse(s.color) { cols[s.name.lowercased()] = c }
            }
            icons = map
            colors = cols
            setPhotos(r.sites?.items ?? [])
            loadedAt = Date()
        }
    }
}

/// Das Objekt-Zeichen: farbige, leicht plastische Kachel mit weißem Symbol.
struct SiteBadge: View {
    let name: String
    var size: CGFloat = 36
    /// Auf farbiger Fläche (Heute-Karte): weiße Kachel, Symbol in Objektfarbe — steht frei.
    var onColor: Bool = false
    @ObservedObject private var store = SiteIconStore.shared

    var body: some View {
        let k = store.kind(for: name)
        let c = store.color(for: name)
        Image(systemName: k.symbol)
            .font(.system(size: size * 0.46, weight: .bold))
            .foregroundStyle(onColor ? c : .white)
            .frame(width: size, height: size)
            .background(
                onColor
                    ? AnyShapeStyle(Color.white)
                    : AnyShapeStyle(LinearGradient(colors: [c.opacity(0.82), c], startPoint: .topLeading, endPoint: .bottomTrailing)),
                in: RoundedRectangle(cornerRadius: size * 0.32, style: .continuous)
            )
            .overlay(RoundedRectangle(cornerRadius: size * 0.32, style: .continuous).stroke(.white.opacity(0.22), lineWidth: 1))
            .shadow(color: c.opacity(0.28), radius: size * 0.12, y: size * 0.06)
            .accessibilityHidden(true)
    }
}

/// Echtes Bild vom Objekt statt Icon (Stefan, 15.12.2026): hochgeladenes Foto, sonst
/// Straßenansicht/Satellit wie unter „Objekte". Bis es da ist, steht das Icon dort.
struct SitePhotoBadge: View {
    @EnvironmentObject private var state: AppState
    let name: String
    var size: CGFloat = 46
    var onColor: Bool = false
    @ObservedObject private var store = SiteIconStore.shared
    @State private var auto: UIImage?

    private var photo: URL? { absoluteURL(store.photos[name.lowercased()]) }
    private var coordinate: CLLocationCoordinate2D? {
        guard let s = state.sites.first(where: { $0.name.lowercased() == name.lowercased() }),
              let lat = s.lat, let lng = s.lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }

    var body: some View {
        Group {
            if let photo {
                AsyncImage(url: photo) { phase in
                    if let img = phase.image { framed(img) } else { icon }
                }
            } else if let auto {
                framed(Image(uiImage: auto)).transition(.opacity)
            } else {
                icon
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
        .task(id: "\(name)|\(photo?.absoluteString ?? "")|\(coordinate?.latitude ?? 0)|\(coordinate?.longitude ?? 0)") {
            guard photo == nil, let c = coordinate else { return }
            // Eigener Schlüssel: das kleine Bild darf das große der Objekt-Seite nicht ersetzen.
            let img = await PlaceImageCache.shared.image(for: name.lowercased() + "#badge", coordinate: c, size: CGSize(width: 200, height: 200))
            guard !Task.isCancelled else { return }
            withAnimation(.schifta) { auto = img }
        }
    }

    private var icon: some View { SiteBadge(name: name, size: size, onColor: onColor) }

    private func framed(_ image: Image) -> some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.32, style: .continuous)
        return image.resizable().scaledToFill()
            .frame(width: size, height: size)
            .clipShape(shape)
            .overlay(shape.strokeBorder(.white.opacity(onColor ? 0.9 : 0.22), lineWidth: onColor ? 2 : 1))
    }
}

/// Auswahl im Objekt-Editor.
struct SiteIconPicker: View {
    @Binding var selection: String
    private let cols = [GridItem(.adaptive(minimum: 64), spacing: 10)]

    var body: some View {
        LazyVGrid(columns: cols, spacing: 12) {
            ForEach(SiteIconKind.all) { k in
                let on = selection == k.id
                Button { withAnimation(.schifta) { selection = k.id } } label: {
                    VStack(spacing: 5) {
                        Image(systemName: k.symbol).font(.system(size: 20, weight: .bold)).foregroundStyle(.white)
                            .frame(width: 48, height: 48)
                            .background(Color(hex: k.color), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(on ? Palette.ink : .clear, lineWidth: 2.5).padding(-4))
                            .scaleEffect(on ? 1.06 : 1)
                        Text(T(k.title)).font(.system(size: 11.5, weight: .semibold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1)
                    }
                }
                .buttonStyle(PressStyle())
            }
        }
    }
}

struct SiteColorPicker: View {
    @Binding var selection: UInt32
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 12) {
                ForEach(SiteIconStore.palette, id: \.self) { hex in
                    let on = selection == hex
                    Button { withAnimation(.schifta) { selection = hex } } label: {
                        Circle().fill(Color(hex: hex)).frame(width: 34, height: 34)
                            .overlay(Circle().stroke(Palette.ink, lineWidth: on ? 2.5 : 0).padding(-4))
                            .overlay { if on { Image(systemName: "checkmark").font(.system(size: 13, weight: .heavy)).foregroundStyle(.white) } }
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.vertical, 6).padding(.horizontal, 4)
        }
        .scrollClipDisabled()
    }
}

// MARK: - Modulares „+" (Drag-Handle-Sheet je nach Seite)

enum CreateKind: String, Identifiable {
    case task, plan, site, invite, absence, material, message, ai
    var id: String { rawValue }
}

/// Plus-Sheet wie mobil (Stefan, 15.12.2026): oben „Aven fragen", darunter
/// farbige Icons je Aktion. Reihenfolge je nach Seite.
struct CreateHubSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let order: [CreateKind]
    let pick: (CreateKind) -> Void

    private func meta(_ k: CreateKind) -> (String, String, UInt32) {
        switch k {
        case .task: return ("checklist", T("Aufgaben"), 0xE0763A)
        case .plan: return ("calendar.badge.plus", T("Planen"), 0x2F7DE1)
        case .site: return ("building.2.fill", T("Objekt"), 0x18A3A3)
        case .invite: return ("person.badge.plus", T("Einladen"), 0x2FA36B)
        case .absence: return ("airplane", T("Abwesend"), 0x8E5CE6)
        case .material: return ("shippingbox.fill", T("Material"), 0x9A6B3F)
        case .message: return ("bubble.left.and.bubble.right.fill", T("Nachricht"), 0xE25C9B)
        case .ai: return ("sparkles", T("Aven"), 0x1A1916)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Button { tap(.ai) } label: {
                HStack(spacing: 12) {
                    IrisOrb(size: 30, assemble: false, speaking: false)
                    Text(T("Aven fragen – planen, finden, anlegen …")).font(.system(size: 16, weight: .semibold)).foregroundStyle(Palette.soft).lineLimit(1)
                    Spacer(minLength: 0)
                    Image(systemName: "arrow.up").font(.system(size: 14, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(width: 32, height: 32).background(Palette.ink, in: Circle())
                }
                .padding(.leading, 12).padding(.trailing, 8).frame(height: 56)
                .background(Palette.surface, in: Capsule())
                .overlay(Capsule().stroke(Palette.ink.opacity(0.08), lineWidth: 1))
            }
            .buttonStyle(PressStyle())
            .padding(.top, 28)

            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 18) {
                ForEach(order) { k in
                    let m = meta(k)
                    Button { tap(k) } label: {
                        VStack(spacing: 8) {
                            Image(systemName: m.0).font(.system(size: 22, weight: .semibold)).foregroundStyle(.white)
                                .frame(width: 58, height: 58)
                                .background(LinearGradient(colors: [Color(hex: m.2).opacity(0.8), Color(hex: m.2)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 19, style: .continuous))
                                .shadow(color: Color(hex: m.2).opacity(0.28), radius: 8, y: 4)
                            Text(m.1).font(.system(size: 12.5, weight: .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                        }
                    }
                    .buttonStyle(PressStyle())
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Metrics.pagePadding)
        .pageBackground()
    }

    private func tap(_ k: CreateKind) {
        Haptics.tap()
        pick(k); dismiss()
    }
}
