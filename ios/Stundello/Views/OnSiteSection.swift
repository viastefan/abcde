import SwiftUI

// MARK: - Vor Ort am Objekt: `GET/PUT /api/onsite`

struct OnSiteResponse: Decodable {
    struct Service: Decodable, Equatable { var id: String; var rhythm: String? }
    struct Supply: Decodable, Identifiable, Equatable {
        var id: String?
        var name: String
        var use: String?
        var how: [String]?
        var ph: String?
        var cloth: String?
        var caution: String?
        var place: String?
        var photoUrl: String?
        var key: String { id ?? name }
        var body: [String: Any] {
            var b: [String: Any] = ["name": name, "use": use ?? "", "how": how ?? []]
            if let id { b["id"] = id }
            if let ph { b["ph"] = ph }
            if let cloth { b["cloth"] = cloth }
            if let caution { b["caution"] = caution }
            if let place { b["place"] = place }
            return b
        }
    }
    struct Data: Decodable { var services: LossyList<Service>?; var supplies: LossyList<Supply>?; var cloths: [String: String]? }
    struct ServiceOption: Decodable, Identifiable { var id: String; var name: String; var text: String; var icon: String }
    struct Cloth: Decodable, Identifiable { var id: String; var name: String; var hex: String }
    struct Options: Decodable { var services: LossyList<ServiceOption>?; var rhythms: [String]?; var cloths: LossyList<Cloth>?; var moreCloths: LossyList<Cloth>?; var supplies: LossyList<Supply>? }
    var onsite: Data
    var canEdit: Bool?
    var options: Options?
}

/// Das gefaltete Tuch in seiner Farbe.
struct ClothView: View {
    let color: String
    var size: CGFloat = 42
    static func tint(_ id: String?) -> Color {
        switch id {
        case "rot": return Color(hex: 0xD9413A)
        case "gelb": return Color(hex: 0xEFB52A)
        case "blau": return Color(hex: 0x3478E5)
        case "gruen": return Color(hex: 0x35A35F)
        case "lila": return Color(hex: 0x8E5CE6)
        case "orange": return Color(hex: 0xF08A24)
        case "pink": return Color(hex: 0xE25C9B)
        case "tuerkis": return Color(hex: 0x18A3A3)
        case "braun": return Color(hex: 0x8A6240)
        case "grau": return Color(hex: 0x8A929C)
        case "weiss": return Color(hex: 0xE9EBEE)
        case "schwarz": return Color(hex: 0x2A2D33)
        default: return Color(hex: 0xB7ACA2)
        }
    }
    var body: some View {
        let c = Self.tint(color)
        RoundedRectangle(cornerRadius: size * 0.26, style: .continuous).fill(c.gradient)
            .overlay { VStack(spacing: size * 0.27) { ForEach(0..<2, id: \.self) { _ in Rectangle().fill(.black.opacity(0.14)).frame(height: 1.5) } } }
            .clipShape(RoundedRectangle(cornerRadius: size * 0.26, style: .continuous))
            .frame(width: size, height: size).rotationEffect(.degrees(-5))
            .shadow(color: c.opacity(0.35), radius: 5, y: 3).accessibilityHidden(true)
    }
}

struct BottleView: View {
    let supply: OnSiteResponse.Supply
    var scale: CGFloat = 1
    var body: some View {
        let c = ClothView.tint(supply.cloth)
        if let url = absoluteURL(supply.photoUrl) {
            AsyncImage(url: url) { $0.image?.resizable().scaledToFill() }.frame(width: 44 * scale, height: 50 * scale).clipShape(RoundedRectangle(cornerRadius: 12 * scale, style: .continuous))
        } else {
            VStack(spacing: 0) {
                HStack(spacing: 0) { Capsule().fill(Color(hex: 0x4A423C)).frame(width: 15 * scale, height: 7 * scale); Spacer(minLength: 0) }.frame(width: 24 * scale)
                Rectangle().fill(Color(hex: 0xE2D8CC)).frame(width: 11 * scale, height: 8 * scale)
                RoundedRectangle(cornerRadius: 9 * scale, style: .continuous).fill(c.gradient).frame(width: 28 * scale, height: 36 * scale)
                    .overlay { RoundedRectangle(cornerRadius: 3 * scale).fill(.white.opacity(0.85)).frame(width: 18 * scale, height: 14 * scale) }
            }
            .frame(width: 44 * scale, height: 51 * scale).accessibilityHidden(true)
        }
    }
}

/// Die Tuchfarbe aus dem Live-Bild; die acht weiteren Farben hat das Vier-Farben-System nicht.
extension ScanColor {
    var clothId: String? { ["Rot": "rot", "Gelb": "gelb", "Blau": "blau", "Grün": "gruen", "Lila": "lila", "Orange": "orange", "Pink": "pink", "Türkis": "tuerkis", "Braun": "braun", "Grau": "grau", "Weiß": "weiss", "Schwarz": "schwarz"][name] }
    /// Ein Tuch im Bild, keine Flasche.
    var isCloth: Bool { thing == "Tuch" || thing == "Schwamm" || thing == "Wischmopp" }
}

/// Reinigungsart, Tuchfarben, Putzmittel und Geräte eines Objekts. Das Team liest,
/// die Leitung legt fest. Steht am Objekt und im Einsatz (Stefan, 15.12.2026).
struct OnSiteSection: View {
    @EnvironmentObject private var state: AppState
    let site: String
    /// Im Einsatz: nur, was festgelegt ist, ohne „Festlegen" und „Ändern".
    var quiet = false
    @State private var data: OnSiteResponse?
    @State private var devices: [DeviceRow] = []
    @State private var panel: Panel?
    @State private var supply: OnSiteResponse.Supply?

    /// Gescanntes für das Blatt „Neu dazu".
    @State private var found: ScanFound?
    @State private var camera = false
    struct ScanFound: Equatable { var image: UIImage?; var color: ScanColor? }

    private enum Panel: String, Identifiable { case services, cloths, supplies; var id: String { rawValue } }

    private var canEdit: Bool { data?.canEdit == true && !quiet }
    private var services: [OnSiteResponse.Service] { data?.onsite.services?.items ?? [] }
    private var supplies: [OnSiteResponse.Supply] { data?.onsite.supplies?.items ?? [] }
    /// Die vier festen Farben, dazu jede weitere, für die eine Aufgabe eingetragen ist (Lila, Orange …).
    private var cloths: [OnSiteResponse.Cloth] {
        (data?.options?.cloths?.items ?? []) + more.filter { !(data?.onsite.cloths?[$0.id] ?? "").isEmpty }
    }
    private var more: [OnSiteResponse.Cloth] { data?.options?.moreCloths?.items ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            if data != nil, canEdit || !services.isEmpty || !supplies.isEmpty {
                if canEdit || !services.isEmpty { block(T("Reinigungsart"), services.isEmpty ? nil : T("Ändern"), .services) {
                    if services.isEmpty {
                        starter(["wischmop", "zauber", "aufgaben"], T("Was wird hier gemacht?"), T("Reinigungsart festlegen"), .services)
                    } else {
                        // Große Kacheln mit Bild, Name und Rhythmus: auf einen Blick, was hier gemacht wird (Stefan, 26.12.2026, 10:56).
                        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                            ForEach(services, id: \.id) { s in
                                if let o = data?.options?.services?.items.first(where: { $0.id == s.id }) { serviceTile(o, s.rhythm) }
                            }
                        }
                    }
                } }
                // Mittel und Tücher gehören zusammen und stehen alle da, nichts versteckt sich rechts am Rand (Stefan, 31.12.2026, 11:11).
                shelf
            }
            if !devices.isEmpty {
                block(T("Geräte"), nil, nil) {
                    ForEach(devices) { d in
                        NavigationLink { DeviceDetailView(id: d.id) } label: {
                            row(title: d.name ?? "", text: d.line) { DeviceArt(kind: d.kind, photo: d.photoUrl) }
                        }.buttonStyle(PressStyle())
                    }
                }
            }
        }
        .task(id: site) { await load() }
        .fullScreenCover(isPresented: $camera) {
            LiveScanView { image, color in
                camera = false
                guard image != nil || color != nil else { return }
                found = ScanFound(image: image, color: color)
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { panel = .supplies }
            }
        }
        .sheet(item: $supply) { s in SupplySheet(supply: s, canEdit: canEdit) { remove(s) }.presentationDetents([.medium, .large]).schiftaSheet() }
        .sheet(item: $panel, onDismiss: { found = nil }) { p in
            Group {
                switch p {
                case .services: ServiceSheet(options: data?.options, value: services) { await put(["services": $0]) }
                case .cloths: ClothSheet(cloths: data?.options?.cloths?.items ?? [], more: more, value: data?.onsite.cloths ?? [:]) { await put(["cloths": $0]) }
                case .supplies:
                    SupplyPickSheet(templates: (data?.options?.supplies?.items ?? []).filter { t in !supplies.contains { $0.name == t.name } },
                                    cloths: (data?.options?.cloths?.items ?? []) + more, value: data?.onsite.cloths ?? [:], found: found,
                                    saveCloth: { id, text in var v = data?.onsite.cloths ?? [:]; v[id] = text; return await put(["cloths": v]) }) { new in await put(["supplies": (supplies + [new]).map(\.body)]) }
                }
            }
            .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private func block<C: View>(_ title: String, _ action: String?, _ target: Panel?, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(title).sectionHead()
                Spacer(minLength: 8)
                if canEdit, let action, let target {
                    Button { Haptics.tap(); panel = target } label: {
                        Text(action).font(.pt(15, .bold)).foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(minHeight: 36).background(Palette.fill, in: Capsule())
                    }.buttonStyle(PressStyle())
                }
            }
            content()
        }
    }
    /// Noch nichts festgelegt: ein Satz, ein Bild, eine Taste. Das Team ohne Rechte sieht nur den Satz.
    private func starter(_ icons: [String], _ title: String, _ action: String, _ target: Panel) -> some View {
        Button { Haptics.tap(); panel = target } label: {
            HStack(spacing: 14) {
                HStack(spacing: -16) {
                    ForEach(icons, id: \.self) { Image("i3d-\($0)").resizable().scaledToFit().frame(width: 50, height: 50) }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(canEdit ? title : T("Noch nicht festgelegt.")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                    if canEdit { Text(action).font(.pt(15, .semibold)).foregroundStyle(Palette.link) }
                }
                .lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16).padding(.vertical, 14).frame(maxWidth: .infinity, alignment: .leading)
            .cardGround(26).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(!canEdit)
    }
    private func serviceTile(_ o: OnSiteResponse.ServiceOption, _ rhythm: String?) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Image("i3d-\(o.icon)").resizable().scaledToFit().frame(width: 58, height: 58)
            VStack(alignment: .leading, spacing: 2) {
                Text(o.name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Text(rhythm ?? T("Nach Bedarf")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26)
        .accessibilityElement(children: .combine)
    }
    /// Das Regal: erst die Mittel, dann die Tücher, alle gleich groß. Ein Tipp öffnet Anleitung oder Farben.
    private var shelf: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Text(T("Putzmittel und Tücher")).sectionHead()
                Spacer(minLength: 8)
                if canEdit {
                    Button { Haptics.tap(); found = nil; panel = .supplies } label: {
                        Image(systemName: "plus").font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 36, height: 36).background(Palette.fill, in: Circle()).frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Hinzufügen"))
                }
            }
            if canEdit {
                Button { Haptics.tap(); camera = true } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "camera.fill").font(.mark(17, .semibold)).foregroundStyle(Palette.ink).frame(width: 26)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Mit Foto erfassen")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            Text(T("Flasche oder Tuch ins Bild halten")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        }
                        .lineLimit(1).minimumScaleFactor(0.85)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 18).frame(maxWidth: .infinity, minHeight: 64).background(Palette.picked, in: RoundedRectangle(cornerRadius: 24, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10, alignment: .top), GridItem(.flexible(), spacing: 10, alignment: .top)], spacing: 10) {
                ForEach(supplies, id: \.key) { s in
                    Button { Haptics.tap(); supply = s } label: {
                        shelfTile(s.name, s.use ?? "") { BottleView(supply: s, scale: 1.1) } corner: { if let c = s.cloth { ClothView(color: c, size: 24) } }
                    }
                    .buttonStyle(PressStyle())
                }
                ForEach(cloths) { c in
                    Button { Haptics.tap(); panel = .cloths } label: {
                        shelfTile(T("Tuch %@", c.name), data?.onsite.cloths?[c.id] ?? "") { ClothView(color: c.id, size: 46).padding(.vertical, 5) } corner: { EmptyView() }
                    }
                    .buttonStyle(PressStyle()).disabled(!canEdit)
                }
            }
        }
    }
    private func shelfTile<P: View, C: View>(_ name: String, _ use: String, @ViewBuilder _ picture: () -> P, @ViewBuilder corner: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) { picture(); Spacer(minLength: 0); corner() }
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Text(use).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(4).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            }
        }
        // Der Satz steht ganz da; beide Kacheln einer Reihe sind gleich hoch.
        .padding(16).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        // Wie jede andere Karte der Seite: weiß, gleiche Ecke. Die Farbe trägt das Tuch selbst (Stefan, 31.12.2026, 00:03: „jeder Container gleich").
        .cardGround(26).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
    private func empty(_ t: String) -> some View { Text(t).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
    private func row<I: View>(title: String, text: String, trailing: String? = nil, @ViewBuilder icon: () -> I) -> some View {
        HStack(spacing: 14) {
            icon().frame(width: 46, height: 50)
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(text).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 0)
            if let trailing { ClothView(color: trailing, size: 28) }
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .cardGround(26)
    }

    private func load() async {
        let key = "vorort-" + site.lowercased()
        if data == nil { data = state.api.cached(OnSiteResponse.self, key: key) }
        if let o: OnSiteResponse = try? await state.api.get("api/onsite", query: ["site": site], cacheKey: key) { withAnimation(.schifta) { data = o } }
        let d: DevicesResponse? = try? await state.api.get("api/devices")
        devices = (d?.devices?.items ?? []).filter { ($0.loan?.siteName ?? $0.siteName ?? "").caseInsensitiveCompare(site) == .orderedSame }
    }
    private func put(_ part: [String: Any]) async -> Bool {
        struct R: Decodable { var onsite: OnSiteResponse.Data }
        var body = part
        body["site"] = site
        do {
            let r: R = try await state.api.request("PUT", "api/onsite", body: body)
            Haptics.notify(.success)
            withAnimation(.schifta) { data?.onsite = r.onsite }
            return true
        } catch { state.notice = state.handle(error); return false }
    }
    private func remove(_ s: OnSiteResponse.Supply) {
        Task { if await put(["supplies": supplies.filter { $0.key != s.key }.map(\.body)]) { supply = nil } }
    }
}

// MARK: - Blätter

/// Ein Putzmittel: wofür, welches Tuch, Schritt für Schritt.
private struct SupplySheet: View {
    let supply: OnSiteResponse.Supply
    let canEdit: Bool
    let remove: () -> Void
    private var kind: String? {
        switch supply.ph { case "sauer": return T("Sauer, gegen Kalk"); case "alkalisch": return T("Alkalisch, gegen Fett"); case "neutral": return T("Neutral"); default: return nil }
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .center, spacing: 16) {
                    BottleView(supply: supply, scale: 1.6)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(supply.name).font(Typo.title).foregroundStyle(Palette.ink)
                        Text(supply.use ?? "").font(Typo.body).foregroundStyle(Palette.soft)
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    if let c = supply.cloth { HStack(spacing: 12) { ClothView(color: c, size: 30); Text(T("Dieses Tuch nehmen")).font(Typo.strong).foregroundStyle(Palette.ink) } }
                    if let line = [kind, supply.place].compactMap({ $0 }).joined(separator: ", ").nilIfEmpty { Text(line).font(Typo.body).foregroundStyle(Palette.soft) }
                }
                ForEach(Array((supply.how ?? []).enumerated()), id: \.offset) { i, s in StepRow(number: i + 1, text: s) }
                if let c = supply.caution, !c.isEmpty {
                    Text(c).font(Typo.strong).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).padding(18)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                }
                if canEdit { Button(T("Entfernen"), role: .destructive, action: remove).font(Typo.strong).frame(minHeight: 44) }
            }
            .padding(Metrics.pagePadding).padding(.top, 16)
        }
        .pageBackground()
    }
}

struct StepRow: View {
    let number: Int
    let text: String
    var body: some View {
        HStack(spacing: 16) {
            Text("\(number)").font(.pt(18, .heavy)).foregroundStyle(.white).frame(width: 40, height: 40)
                .background(Palette.calm, in: Circle())
            Text(text).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .padding(14).cardGround(26)
    }
}

private struct SaveBar: View {
    @Environment(\.dismiss) private var dismiss
    var enabled = true
    let save: () async -> Bool
    @State private var busy = false
    var body: some View {
        Button {
            busy = true
            Task { if await save() { dismiss() }; busy = false }
        } label: {
            Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Speichern")) } }
                .font(.pt(18, .heavy)).foregroundStyle(Palette.keyGlyph)
                .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(!enabled || busy).opacity(enabled ? 1 : 0.35)
        .padding(.horizontal, Metrics.pagePadding).padding(.vertical, 10).sheetGround()
    }
}

/// Reinigungsarten untereinander (Stefan, 26.12.2026, 22:55: „untereinander, keine abgeschnittenen Texte, höchstens zweizeilig"): Zeichen,
/// voller Name, darunter der Satz. Ein Tipp wählt, rechts erscheint der Haken. Wie oft, steht dann als kleines Menü in derselben Zeile.
struct ServicePick: View {
    let options: OnSiteResponse.Options?
    @Binding var value: [OnSiteResponse.Service]
    /// In einer aufgeklappten Zeile: ohne eigene Kästen.
    var plain = false
    var body: some View {
        VStack(spacing: plain ? 4 : 10) {
            ForEach(options?.services?.items ?? []) { o in row(o) }
        }
        .padding(.horizontal, plain ? -10 : 0)
    }
    private func row(_ o: OnSiteResponse.ServiceOption) -> some View {
        let i = value.firstIndex { $0.id == o.id }
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 14) {
                GlowIcon(name: o.icon, size: 34)
                VStack(alignment: .leading, spacing: 2) {
                    Text(o.name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                    Text(o.text).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                }
                .lineLimit(2).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 6)
                Image(systemName: "checkmark").font(.mark(17, .bold)).foregroundStyle(Palette.ink).opacity(i == nil ? 0 : 1).scaleEffect(i == nil ? 0.4 : 1)
            }
            if let i {
                Menu {
                    ForEach(options?.rhythms ?? [], id: \.self) { r in
                        Button { Haptics.select(); if value.indices.contains(i) { value[i].rhythm = value[i].rhythm == r ? nil : r } } label: {
                            if value[i].rhythm == r { Label(r, systemImage: "checkmark") } else { Text(r) }
                        }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Text(value[i].rhythm ?? T("Wie oft?")).font(.pt(15, .semibold)).lineLimit(1)
                        Image(systemName: "chevron.down").font(.mark(10, .heavy)).foregroundStyle(Palette.soft)
                    }
                    .foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(height: 36).background(Palette.lift, in: Capsule())
                }
                .padding(.leading, 48).transition(.opacity)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
        .background {
            let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
            if plain { shape.fill(Palette.fill).opacity(i == nil ? 0 : 1) } else { shape.fill(i == nil ? Palette.surface : Palette.fill) }
        }
        .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .onTapGesture {
            Haptics.select()
            withAnimation(.schifta) { if let i { value.remove(at: i) } else { value.append(.init(id: o.id)) } }
        }
        .accessibilityElement(children: .combine).accessibilityAddTraits(i == nil ? .isButton : [.isButton, .isSelected])
    }
    static func payload(_ v: [OnSiteResponse.Service]) -> [[String: Any]] { v.map { s in s.rhythm.map { ["id": s.id, "rhythm": $0] } ?? ["id": s.id] } }
}

private struct ServiceSheet: View {
    let options: OnSiteResponse.Options?
    @State var value: [OnSiteResponse.Service]
    let save: ([[String: Any]]) async -> Bool
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(T("Was macht ihr hier?")).font(Typo.title).foregroundStyle(Palette.ink)
                ServicePick(options: options, value: $value)
            }.padding(Metrics.pagePadding).padding(.top, 16)
        }
        .pageBackground().safeAreaInset(edge: .bottom, spacing: 0) { SaveBar(enabled: !value.isEmpty) { await save(ServicePick.payload(value)) } }
    }
}

private struct ClothSheet: View {
    let cloths: [OnSiteResponse.Cloth]
    /// Weitere Farben zur Wahl (vom Server; ein älterer Server kennt sie nicht, dann fehlt die Reihe).
    var more: [OnSiteResponse.Cloth] = []
    @State var value: [String: String]
    @State private var added: [String] = []
    let save: ([String: String]) async -> Bool

    private var shown: [OnSiteResponse.Cloth] { cloths + more.filter { added.contains($0.id) || !(value[$0.id] ?? "").isEmpty } }
    private var free: [OnSiteResponse.Cloth] { more.filter { c in !shown.contains { $0.id == c.id } } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Welche Farbe wofür?")).font(Typo.title).foregroundStyle(Palette.ink)
                ForEach(shown) { c in
                    HStack(spacing: 14) { ClothView(color: c.id); TextField(c.name, text: Binding(get: { value[c.id] ?? "" }, set: { value[c.id] = $0 })).fieldStyle() }
                }
                // Eigene Farben dazu, etwa ein lila Tuch (Stefan, 30.12.2026, 19:46). Ein Tipp fügt die Farbe an, der Text dazu sagt, wofür.
                if !free.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(T("Weitere Farbe")).sectionHead().padding(.top, 8)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 14) {
                                ForEach(free) { c in
                                    Button { Haptics.select(); withAnimation(.schifta) { added.append(c.id) } } label: {
                                        VStack(spacing: 8) {
                                            ClothView(color: c.id, size: 38)
                                            Text(c.name).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                                        }
                                        .frame(minWidth: 56, minHeight: 72).contentShape(Rectangle())
                                    }
                                    .buttonStyle(PressStyle())
                                }
                            }
                            .padding(.horizontal, 4).padding(.vertical, 6)
                        }
                        .scrollClipDisabled()
                    }
                }
            }.padding(Metrics.pagePadding).padding(.top, 16)
        }
        .pageBackground().scrollDismissesKeyboard(.interactively).safeAreaInset(edge: .bottom, spacing: 0) { SaveBar { await save(value) } }
    }
}

/// Neues Putzmittel: übliche Mittel antippen oder selbst eintragen.
private struct SupplyPickSheet: View {
    let templates: [OnSiteResponse.Supply]
    var cloths: [OnSiteResponse.Cloth] = []
    /// Wofür die Tücher heute schon da sind.
    var value: [String: String] = [:]
    var found: OnSiteSection.ScanFound? = nil
    var saveCloth: (String, String) async -> Bool = { _, _ in false }
    let save: (OnSiteResponse.Supply) async -> Bool
    /// 0 Mittel, 1 Tuch.
    @State private var kind = 0
    @State private var cloth: String?
    @State private var purpose = ""
    @State private var started = false
    @State private var s = OnSiteResponse.Supply(name: "")
    @State private var how = ""
    // Nello erkennt das Mittel (Stefan, 30.12.2026, 18:28): Foto der Flasche oder der Name, daraus Art, Tuchfarbe, Schritte, Warnung.
    @EnvironmentObject private var state: AppState
    @State private var camera = false
    @State private var reading = false
    @State private var told: String?
    @State private var failed: String?
    private struct Guess: Decodable { struct G: Decodable { var name: String?; var use: String?; var how: [String]?; var ph: String?; var cloth: String?; var caution: String? }; var guess: G? }

    private func take(_ g: Guess.G?) {
        guard let g else { failed = T("Dazu kenne ich nichts Passendes. Trag es bitte von Hand ein."); return }
        withAnimation(.schifta) {
            if let v = g.name, !v.isEmpty { s.name = v }
            if let v = g.use, !v.isEmpty { s.use = v }
            if let v = g.how, !v.isEmpty { how = v.joined(separator: "\n") }
            if let v = g.ph { s.ph = v }
            if let v = g.cloth { s.cloth = v }
            if let v = g.caution, !v.isEmpty { s.caution = v }
            failed = nil
            told = T("Von Nello vorgeschlagen. Bitte mit der Flasche vergleichen.")
        }
        Haptics.notify(.success)
    }
    private func ask(_ body: [String: Any]) {
        guard !reading else { return }
        reading = true; failed = nil; told = nil
        Task {
            do { let r: Guess = try await state.api.request("POST", "api/ai/supply", body: body); take(r.guess) }
            catch { failed = state.handle(error) }
            reading = false
        }
    }
    private func read(_ image: UIImage) {
        let side = max(image.size.width, image.size.height), k = min(1, 1280 / max(1, side))
        let size = CGSize(width: image.size.width * k, height: image.size.height * k)
        let small = UIGraphicsImageRenderer(size: size).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let data = small.jpegData(compressionQuality: 0.6) else { return }
        ask(["image": ["mediaType": "image/jpeg", "data": data.base64EncodedString()]])
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Neu dazu")).font(Typo.title).foregroundStyle(Palette.ink)
                if !cloths.isEmpty { SegmentBar(titles: [T("Putzmittel"), T("Tuch")], at: $kind).padding(.bottom, 4) }
                Button { Haptics.tap(); camera = true } label: {
                    HStack(spacing: 12) {
                        AvenIris(size: 36, mood: reading ? .thinking : .idle).frame(width: 36, height: 36)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(reading ? T("Nello liest das Etikett") : kind == 1 ? T("Tuch scannen") : T("Flasche scannen")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(kind == 1 ? T("Die Farbe wird gleich erkannt.") : T("Nello trägt Name, Tuchfarbe und Hinweise ein.")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).fixedSize(horizontal: false, vertical: true).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "camera.fill").font(.mark(15, .bold)).foregroundStyle(Palette.smallKeyGlyph).frame(width: 38, height: 38).background(Palette.smallKey, in: Circle())
                    }
                    .padding(.leading, 16).padding(.trailing, 12).padding(.vertical, 11).background(Palette.picked, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle()).disabled(reading)
                if let failed {
                    Text(failed).font(Typo.body).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true).padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                } else if let told {
                    Text(told).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 6)
                }
                if kind == 1 { clothForm } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(templates, id: \.name) { t in
                            let on = s.name == t.name
                            Button { Haptics.select(); withAnimation(.schifta) { s = t; s.id = nil; how = (t.how ?? []).joined(separator: "\n") } } label: {
                                Text(t.name).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink).padding(.horizontal, 16).frame(height: 42).background(on ? Palette.picked : Palette.fill, in: Capsule())
                            }.buttonStyle(PressStyle())
                        }
                    }
                }.padding(.horizontal, -Metrics.pagePadding).contentMargins(.horizontal, Metrics.pagePadding, for: .scrollContent)
                TextField(T("Name"), text: $s.name).fieldStyle()
                // Name getippt, Rest noch leer: Nello ergänzt aus dem Namen, ohne Foto.
                if s.name.trimmingCharacters(in: .whitespaces).count >= 3, (s.use ?? "").isEmpty, how.isEmpty {
                    Button { Haptics.tap(); ask(["text": s.name]) } label: {
                        Text(T("Nello ergänzt den Rest")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 42).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(reading).transition(.opacity)
                }
                TextField(T("Wofür nimmt man es?"), text: opt(\.use), axis: .vertical).lineLimit(2...8).fieldStyle()
                HStack(spacing: 8) {
                    ForEach(["rot", "gelb", "blau", "gruen"], id: \.self) { c in
                        Button { Haptics.select(); s.cloth = s.cloth == c ? nil : c } label: {
                            ClothView(color: c, size: 36).frame(maxWidth: .infinity, minHeight: 66)
                                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                                .overlay { if s.cloth == c { RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Palette.ink, lineWidth: 2.5) } }
                        }.buttonStyle(PressStyle()).accessibilityLabel(T(["rot": "Rot", "gelb": "Gelb", "blau": "Blau"][c] ?? "Grün")).accessibilityAddTraits(s.cloth == c ? .isSelected : [])
                    }
                }
                TextField(T("Anleitung, ein Schritt pro Zeile"), text: $how, axis: .vertical).lineLimit(1...9).fieldStyle()
                TextField(T("Warnung"), text: opt(\.caution), axis: .vertical).lineLimit(2...8).fieldStyle()
                TextField(T("Wo steht es?"), text: opt(\.place)).fieldStyle()
                }
            }.padding(Metrics.pagePadding).padding(.top, 16)
        }
        .pageBackground().scrollDismissesKeyboard(.interactively)
        .onAppear { if !started { started = true; if let f = found { take(f.image, f.color) } } }
        // Live-Scan statt nur Foto: die Farbe steht schon im Bild; passt sie zu einer Tuchfarbe, ist sie gleich gewählt.
        .fullScreenCover(isPresented: $camera) {
            LiveScanView { image, found in
                camera = false
                take(image, found)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            SaveBar(enabled: kind == 1 ? cloth != nil && !purpose.trimmingCharacters(in: .whitespaces).isEmpty : !s.name.trimmingCharacters(in: .whitespaces).isEmpty) {
                if kind == 1 { return await saveCloth(cloth ?? "", purpose.trimmingCharacters(in: .whitespacesAndNewlines)) }
                var out = s
                out.how = how.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
                return await save(out)
            }
        }
    }
    /// Ein Tuch im Bild wird gleich zum Tuch, sonst liest Nello das Etikett.
    private func take(_ image: UIImage?, _ color: ScanColor?) {
        if let color, color.isCloth, !cloths.isEmpty { kind = 1; if let id = color.clothId { choose(id) }; return }
        if kind == 1 { if let id = color?.clothId { choose(id) }; return }
        if let c = color?.cloth { s.cloth = c }
        if let image { read(image) }
    }
    private func choose(_ id: String) { withAnimation(.schifta) { cloth = id; purpose = value[id] ?? "" } }

    /// Farbe antippen, dazu ein Satz, wofür.
    private var clothForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
                ForEach(cloths) { c in
                    let on = cloth == c.id
                    Button { Haptics.select(); choose(c.id) } label: {
                        VStack(spacing: 8) {
                            ClothView(color: c.id, size: 34)
                            Text(c.name).font(.pt(14, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        .frame(maxWidth: .infinity, minHeight: 84).background(on ? Palette.picked : Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            if cloth != nil { TextField(T("Wofür ist dieses Tuch?"), text: $purpose, axis: .vertical).lineLimit(1...4).fieldStyle().transition(.opacity) }
        }
    }

    private func opt(_ k: WritableKeyPath<OnSiteResponse.Supply, String?>) -> Binding<String> { Binding(get: { s[keyPath: k] ?? "" }, set: { s[keyPath: k] = $0 }) }
}

private extension String { var nilIfEmpty: String? { isEmpty ? nil : self } }

// MARK: - Geräte

/// Foto oder Zeichnung der Geräteart (Dateien unter /geraete auf dem Server).
struct DeviceArt: View {
    let kind: String?
    var photo: String? = nil
    private var file: String {
        let k = (kind ?? "").lowercased()
        if k == "reinigungsmaschine" { return "scheuersaugmaschine" }
        if k.contains("bohner") || k.contains("einscheib") { return "einscheibenmaschine" }
        return ["staubsauger", "scheuersaugmaschine", "hochdruckreiniger", "dampfreiniger", "leiter", "fahrzeug"].first { k.contains($0) } ?? "sonstiges"
    }
    var body: some View {
        AsyncImage(url: absoluteURL(photo?.hasPrefix("data:") == true ? nil : photo) ?? absoluteURL("/geraete/\(file).png?v=2")) { $0.image?.resizable().scaledToFit() }
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous)).accessibilityHidden(true)
    }
}
