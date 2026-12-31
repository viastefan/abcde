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
        .init(id: "praxis", symbol: "cross.case.fill", color: 0x1F7AF0, title: "Praxis"),
        .init(id: "klinik", symbol: "cross.fill", color: 0x1F7AF0, title: "Klinik"),
        .init(id: "buero", symbol: "building.2.fill", color: 0x1F7AF0, title: "Büro"),
        .init(id: "fitness", symbol: "dumbbell.fill", color: 0x1F7AF0, title: "Fitness"),
        .init(id: "schule", symbol: "graduationcap.fill", color: 0x5B5BD6, title: "Schule"),
        .init(id: "kita", symbol: "figure.and.child.holdinghands", color: 0xE25C9B, title: "Kita"),
        .init(id: "hotel", symbol: "bed.double.fill", color: 0x8E5CE6, title: "Hotel"),
        .init(id: "gastro", symbol: "fork.knife", color: 0xD69A1E, title: "Gastro"),
        .init(id: "laden", symbol: "bag.fill", color: 0x18A3A3, title: "Laden"),
        .init(id: "lager", symbol: "shippingbox.fill", color: 0x5F6F86, title: "Lager"),
        .init(id: "wohnen", symbol: "house.fill", color: 0x2FA36B, title: "Wohnen"),
        .init(id: "treppenhaus", symbol: "stairs", color: 0x6B7280, title: "Treppenhaus"),
        .init(id: "bank", symbol: "banknote.fill", color: 0x3C8D5A, title: "Bank"),
        .init(id: "auto", symbol: "car.fill", color: 0x1F7AF0, title: "Autohaus"),
        .init(id: "werkstatt", symbol: "wrench.and.screwdriver.fill", color: 0x4A5568, title: "Werkstatt"),
        .init(id: "kirche", symbol: "building.columns.fill", color: 0x8A7A64, title: "Öffentlich"),
        .init(id: "sonst", symbol: "tag.fill", color: 0x1F7AF0, title: "Sonstiges"),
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
    /// Objekte, die bewusst kein Bild haben.
    @Published var bare: Set<String> = []
    private var loadedAt: Date?
    /// Einmal geladen: erst dann ist klar, welches Objekt ein Bild hat.
    @Published private(set) var ready = false

    /// Auswahl im Objekt-Editor: ruhige, klare Farben.
    static let palette: [UInt32] = [0x1F7AF0, 0xD9B56C, 0x18A3A3, 0x2FA36B, 0x8E5CE6, 0xE25C9B, 0xD69A1E, 0xE0483A, 0x5B5BD6, 0x7C8896]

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
        let off = Set(records.filter { $0.imageOff == true }.map { $0.name.lowercased() })
        if off != bare { bare = off }
    }

    static func parse(_ s: String?) -> UInt32? {
        guard let s, s.hasPrefix("#"), s.count == 7 else { return nil }
        guard let v = UInt32(s.dropFirst(), radix: 16) else { return nil }
        // Früher gespeichertes Dunkelblau erscheint im Hellblau der App.
        let r = Int(v >> 16), g = Int((v >> 8) & 255), b = Int(v & 255)
        // Auch das bisherige Hellblau (#4B9BF0) erscheint im neuen Blau der Marke (Stefan, 31.12.2026, 05:41).
        if v == 0x4B_9B_F0 { return 0x1F7AF0 }
        return b - r > 30 && max(r, g) < 0x72 && b < 0xB4 ? 0x1F7AF0 : v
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
            ready = true
        } else if !ready { ready = true }
    }
}

/// Das Objekt-Zeichen in der Farbe des Objekts auf ruhigem Grund, keine farbige Kachel (Stefan, 26.12.2026, 22:16).
struct SiteBadge: View {
    let name: String
    var size: CGFloat = 36
    /// Auf farbiger Fläche oder auf einem Foto: feiner weißer Rand, damit sich die Kachel abhebt.
    var onColor: Bool = false
    @ObservedObject private var store = SiteIconStore.shared

    var body: some View {
        ToneTile(size: size, mark: store.color(for: name), ground: onColor ? .white : Palette.fill) { Image(systemName: store.kind(for: name).symbol).font(.fixed(size * 0.46, .bold)) }
            .overlay { if onColor { RoundedRectangle(cornerRadius: size * 0.32, style: .continuous).strokeBorder(.white.opacity(0.55), lineWidth: max(1, size * 0.03)) } }
    }
}

/// Echtes Bild vom Objekt statt Icon (Stefan, 15.12.2026): hochgeladenes Foto, sonst
/// Straßenansicht/Satellit wie unter „Objekte". Bis es da ist, steht das Icon dort.
struct SitePhotoBadge: View {
    @EnvironmentObject private var state: AppState
    let name: String
    var size: CGFloat = 46
    var onColor: Bool = false
    /// Kleines Objekt-Zeichen unten rechts am Bild.
    var mark = false
    @ObservedObject private var store = SiteIconStore.shared
    @State private var auto: UIImage?
    @State private var settled = false
    private var bare: Bool { store.bare.contains(name.lowercased()) }

    private var photo: URL? { absoluteURL(store.photos[name.lowercased()]) }
    private var coordinate: CLLocationCoordinate2D? {
        guard let s = state.sites.first(where: { $0.name.lowercased() == name.lowercased() }),
              let lat = s.lat, let lng = s.lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }

    var body: some View {
        Group {
            if let photo {
                framedView(SitePicture(url: photo) { icon })
            } else if let img = auto ?? PlaceImageCache.shared.images[name.lowercased() + "#badge"], !bare {
                framed(Image(uiImage: img)).transition(.opacity)
            } else if bare || coordinate == nil || settled {
                icon
            } else {
                // Gleich kommt ein Bild vom Ort: bis dahin ruhiges Grau statt eines Zeichens, das wieder verschwindet.
                framedView(onColor ? Color.white.opacity(0.25) : Palette.fill)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
        // Eigener Zustand je Objekt: zeigt die Karte ein anderes Objekt, bleibt kein Bild des vorigen stehen.
        .id(name.lowercased())
        .task(id: "\(name)|\(photo?.absoluteString ?? "")|\(coordinate?.latitude ?? 0)|\(coordinate?.longitude ?? 0)|\(store.bare.contains(name.lowercased()))") {
            guard !store.bare.contains(name.lowercased()) else { auto = nil; return }
            guard photo == nil, let c = coordinate else { return }
            // Eigener Schlüssel: das kleine Bild darf das große der Objekt-Seite nicht ersetzen.
            let img = await PlaceImageCache.shared.image(for: name.lowercased() + "#badge", coordinate: c, size: CGSize(width: 200, height: 200))
            guard !Task.isCancelled else { return }
            withAnimation(.schifta) { auto = img; settled = true }
        }
    }

    private var icon: some View { SiteBadge(name: name, size: size, onColor: onColor) }

    private func framed(_ image: Image) -> some View { framedView(image.resizable().scaledToFill()) }

    private func framedView<V: View>(_ content: V) -> some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.32, style: .continuous)
        return content
            .frame(width: size, height: size)
            .clipShape(shape)
            .overlay(shape.strokeBorder(.white.opacity(onColor ? 0.9 : 0.22), lineWidth: onColor ? 2 : 1))
            .overlay(alignment: .bottomTrailing) { if mark { SiteBadge(name: name, size: size * 0.4, onColor: onColor).offset(x: size * 0.1, y: size * 0.1) } }
    }
}

/// Auswahl im Objekt-Editor.
struct SiteIconPicker: View {
    @Binding var selection: String
    private let cols = [GridItem(.adaptive(minimum: 74), spacing: 6)]

    var body: some View {
        LazyVGrid(columns: cols, spacing: 12) {
            ForEach(SiteIconKind.all) { k in
                let on = selection == k.id
                Button { withAnimation(.schifta) { selection = k.id } } label: {
                    VStack(spacing: 5) {
                        ToneTile(size: 52, mark: Color(hex: k.color)) { Image(systemName: k.symbol).font(.mark(22, .bold)) }
                            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(on ? Palette.ink : .clear, lineWidth: 2.5).padding(-4))
                            .scaleEffect(on ? 1.06 : 1)
                        Text(T(k.title)).font(.pt(14, .semibold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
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
                    let on = selection == hex, nr = (SiteIconStore.palette.firstIndex(of: hex) ?? 0) + 1
                    Button { withAnimation(.schifta) { selection = hex } } label: {
                        Circle().fill(LinearGradient(colors: [Color(hex: hex).mix(with: .white, by: 0.34), Color(hex: hex), Color(hex: hex).mix(with: Color(hex: 0x1C5FA8), by: 0.22)], startPoint: .topLeading, endPoint: .bottomTrailing)).frame(width: 36, height: 36)
                            .overlay(Circle().stroke(Palette.ink, lineWidth: on ? 2.5 : 0).padding(-4))
                            .overlay { if on { Image(systemName: "checkmark").font(.mark(13, .heavy)).foregroundStyle(.white) } }
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Farbe") + " \(nr)").accessibilityAddTraits(on ? .isSelected : [])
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
