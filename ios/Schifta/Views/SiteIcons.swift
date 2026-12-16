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
    /// Objekte, die bewusst kein Bild haben.
    @Published var bare: Set<String> = []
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
        let off = Set(records.filter { $0.imageOff == true }.map { $0.name.lowercased() })
        if off != bare { bare = off }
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
    /// Kleines Objekt-Zeichen unten rechts am Bild.
    var mark = false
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
        .task(id: "\(name)|\(photo?.absoluteString ?? "")|\(coordinate?.latitude ?? 0)|\(coordinate?.longitude ?? 0)|\(store.bare.contains(name.lowercased()))") {
            guard !store.bare.contains(name.lowercased()) else { auto = nil; return }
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
            .overlay(alignment: .bottomTrailing) { if mark { SiteBadge(name: name, size: size * 0.4, onColor: onColor).offset(x: size * 0.1, y: size * 0.1) } }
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
                        Image(systemName: k.symbol).font(.mark(20, .bold)).foregroundStyle(.white)
                            .frame(width: 48, height: 48)
                            .background(Color(hex: k.color), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 19, style: .continuous).stroke(on ? Palette.ink : .clear, lineWidth: 2.5).padding(-4))
                            .scaleEffect(on ? 1.06 : 1)
                        Text(T(k.title)).font(.pt(14, .semibold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.7)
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
                            .overlay { if on { Image(systemName: "checkmark").font(.mark(13, .heavy)).foregroundStyle(.white) } }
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

/// Plus-Blatt (Stefan, 15.12.2026): oben das Eingabefeld für Aven, darunter die wichtigste
/// Aktion der Seite breit, dann die übrigen als gleich große Kacheln mit großem 3D-Zeichen.
/// Die Tastatur legt sich über die Kacheln und schiebt nichts nach oben.
struct CreateHubSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    let order: [CreateKind]
    let pick: (CreateKind) -> Void
    @State private var question = ""
    @FocusState private var typing: Bool

    private static let wide: CGFloat = 84
    private static let tall: CGFloat = 116
    private static let gap: CGFloat = 10

    /// Eine breite Kachel oben, der Rest zu dritt, wenn es aufgeht, sonst zu zweit.
    private static func columns(_ rest: Int) -> Int { rest.isMultiple(of: 3) ? 3 : 2 }

    /// Höhe passend zum Inhalt, ohne Scrollen und ohne leeren Rest.
    static func height(for count: Int) -> CGFloat {
        let rest = max(0, count - 1)
        let cols = columns(rest)
        let rows = CGFloat((rest + cols - 1) / cols)
        return 38 + 62 + 16 + wide + rows * (tall + gap) + 14
    }

    private func meta(_ k: CreateKind) -> (image: String, title: String, tone: UInt32) {
        switch k {
        case .task: return ("i3d-aufgaben", T("Aufgaben"), 0x4F8A6B)
        case .plan: return ("i3d-kalender", T("Planen"), 0x4C74A8)
        case .site: return ("i3d-home", T("Objekt"), 0x3F8C8C)
        case .invite: return ("i3d-team", T("Einladen"), 0x7A64A8)
        case .absence: return ("i3d-sanduhr", T("Abwesend"), 0xB08A3C)
        case .material: return ("i3d-putzmittel", T("Material"), 0x8A7360)
        case .message: return ("i3d-chat", T("Nachricht"), 0xC2581F)
        case .ai: return ("i3d-zauber", T("Aven"), 0x1A1916)
        }
    }

    private var trimmed: String { question.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(spacing: 16) {
            field
            VStack(spacing: Self.gap) {
                if let first = order.first { wideTile(first) }
                let rest = Array(order.dropFirst())
                let cols = Self.columns(rest.count)
                ForEach(Array(stride(from: 0, to: rest.count, by: cols)), id: \.self) { i in
                    HStack(spacing: Self.gap) {
                        ForEach(rest[i..<min(i + cols, rest.count)]) { tile($0) }
                    }
                }
            }
        }
        .padding(.top, 38)
        .padding(.horizontal, Metrics.pagePadding)
        // Oben verankert, Tastatur ignoriert: sonst rutschen Feld und Kacheln aus dem Blatt.
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .pageBackground()
        .onDisappear { typing = false }
    }

    private var field: some View {
        HStack(spacing: 12) {
            // Tipp auf die Iris öffnet Aven mit dem Verlauf, ohne eigenen Pfeil.
            Button { question = ""; ask() } label: {
                AvenIris(size: 38, count: 240, mood: trimmed.isEmpty ? .idle : .speaking, morphs: false).allowsHitTesting(false)
                    .frame(width: 44, height: 44).contentShape(Circle())
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Aven öffnen"))
            TextField(T("Frag Aven …"), text: $question)
                .font(.pt(18, .semibold)).foregroundStyle(Palette.ink)
                .submitLabel(.send).focused($typing).onSubmit(ask)
                .frame(maxHeight: .infinity)
            // Senden erscheint erst, wenn etwas dasteht.
            if !trimmed.isEmpty {
                Button(action: ask) {
                    Image(systemName: "arrow.up").font(.mark(16, .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(width: 44, height: 44).background(Palette.ink, in: Circle())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(T("Senden"))
                .transition(.scale(scale: 0.5).combined(with: .opacity))
            }
        }
        .padding(.leading, 11).padding(.trailing, 9)
        .frame(height: 62)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .contentShape(Rectangle())
        .onTapGesture { typing = true }
        .animation(.snappy(duration: 0.22), value: trimmed.isEmpty)
    }

    private func wideTile(_ k: CreateKind) -> some View {
        let m = meta(k)
        return Button { tap(k) } label: {
            HStack(spacing: 15) {
                Image(m.image).resizable().scaledToFit().frame(width: 54, height: 54)
                VStack(alignment: .leading, spacing: 1) {
                    Text(m.title).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                    Text(hint(k)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
                // In der Farbe der Kachel, im Dunkeln etwas heller.
                Image(systemName: "plus").font(.mark(16, .heavy)).foregroundStyle(.white)
                    .frame(width: 40, height: 40)
                    .background(Color(hex: m.tone).mix(with: .white, by: scheme == .dark ? 0.14 : 0), in: Circle())
            }
            .padding(.leading, 16).padding(.trailing, 18)
            .frame(maxWidth: .infinity).frame(height: Self.wide)
            .background(Color(hex: m.tone).opacity(0.16), in: RoundedRectangle(cornerRadius: 32, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }

    private func hint(_ k: CreateKind) -> String {
        switch k {
        case .task: return T("Für dich oder jemanden im Team")
        case .plan: return T("Wer, wann und wo")
        case .site: return T("Adresse und Fotos")
        case .invite: return T("Per Link oder E-Mail")
        case .absence: return T("Urlaub oder krank")
        case .material: return T("Was am Objekt fehlt")
        case .message: return T("Direkt ins Team")
        case .ai: return T("Fragen und anlegen lassen")
        }
    }

    /// Alle Kacheln gleich: Zeichen oben, Wort darunter, überall dieselbe Schriftgröße.
    private func tile(_ k: CreateKind) -> some View {
        let m = meta(k)
        return Button { tap(k) } label: {
            VStack(spacing: 8) {
                Image(m.image).resizable().scaledToFit().frame(width: 54, height: 54)
                Text(m.title).font(.pt(16, .bold)).tracking(-0.2).foregroundStyle(Palette.ink)
                    .lineLimit(1).minimumScaleFactor(0.8)
            }
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity).frame(height: Self.tall)
            .background(Color(hex: m.tone).opacity(0.15), in: RoundedRectangle(cornerRadius: 32, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }

    /// Mit Text geht die Frage gleich mit, ohne Text öffnet sich Aven leer.
    private func ask() {
        state.avenDraft = trimmed.isEmpty ? nil : trimmed
        tap(.ai)
    }

    private func tap(_ k: CreateKind) {
        Haptics.tap()
        typing = false
        pick(k); dismiss()
    }
}
