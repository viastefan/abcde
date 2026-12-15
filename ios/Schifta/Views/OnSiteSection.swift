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
    struct Options: Decodable { var services: LossyList<ServiceOption>?; var rhythms: [String]?; var cloths: LossyList<Cloth>?; var supplies: LossyList<Supply>? }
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

/// Reinigungsart, Tuchfarben, Putzmittel und Geräte eines Objekts. Das Team liest,
/// die Leitung legt fest. Steht am Objekt und im Einsatz (Stefan, 15.12.2026).
struct OnSiteSection: View {
    @EnvironmentObject private var state: AppState
    let site: String
    @State private var data: OnSiteResponse?
    @State private var devices: [DeviceRow] = []
    @State private var panel: Panel?
    @State private var supply: OnSiteResponse.Supply?

    private enum Panel: String, Identifiable { case services, cloths, supplies; var id: String { rawValue } }

    private var canEdit: Bool { data?.canEdit == true }
    private var services: [OnSiteResponse.Service] { data?.onsite.services?.items ?? [] }
    private var supplies: [OnSiteResponse.Supply] { data?.onsite.supplies?.items ?? [] }
    private var cloths: [OnSiteResponse.Cloth] { data?.options?.cloths?.items ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            if data != nil, canEdit || !services.isEmpty || !supplies.isEmpty {
                block(T("Reinigungsart"), services.isEmpty ? T("Festlegen") : T("Ändern"), .services) {
                    if services.isEmpty { empty(canEdit ? T("Noch offen. Dein Team sieht hier, was an diesem Objekt gemacht wird.") : T("Noch nicht festgelegt.")) }
                    ForEach(services, id: \.id) { s in
                        if let o = data?.options?.services?.items.first(where: { $0.id == s.id }) {
                            row(title: o.name, text: s.rhythm ?? o.text) { Image("i3d-\(o.icon)").resizable().scaledToFit().frame(width: 38, height: 38) }
                        }
                    }
                }
                block(T("Tücher und Wischbezüge"), T("Ändern"), .cloths) {
                    ForEach(cloths) { c in row(title: c.name, text: data?.onsite.cloths?[c.id] ?? "") { ClothView(color: c.id) } }
                }
                block(T("Putzmittel"), T("Hinzufügen"), .supplies) {
                    if supplies.isEmpty { empty(T("Noch keins hinterlegt.")) }
                    ForEach(supplies, id: \.key) { s in
                        Button { Haptics.tap(); supply = s } label: {
                            row(title: s.name, text: s.use ?? "", trailing: s.cloth) { BottleView(supply: s) }
                        }.buttonStyle(PressStyle())
                    }
                }
            }
            if !devices.isEmpty {
                block(T("Geräte"), nil, nil) {
                    ForEach(devices) { d in
                        NavigationLink { WebAreaView(title: T("Geräte"), section: "devices", device: d.id) } label: {
                            row(title: d.name ?? "", text: d.line) { DeviceArt(kind: d.kind, photo: d.photoUrl) }
                        }.buttonStyle(PressStyle())
                    }
                }
            }
        }
        .task(id: site) { await load() }
        .sheet(item: $supply) { s in SupplySheet(supply: s, canEdit: canEdit) { remove(s) }.presentationDetents([.medium, .large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
        .sheet(item: $panel) { p in
            Group {
                switch p {
                case .services: ServiceSheet(options: data?.options, value: services) { await put(["services": $0]) }
                case .cloths: ClothSheet(cloths: cloths, value: data?.onsite.cloths ?? [:]) { await put(["cloths": $0]) }
                case .supplies: SupplyPickSheet(templates: (data?.options?.supplies?.items ?? []).filter { t in !supplies.contains { $0.name == t.name } }) { new in await put(["supplies": (supplies + [new]).map(\.body)]) }
                }
            }
            .presentationDetents(Metrics.tall).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
    }

    private func block<C: View>(_ title: String, _ action: String?, _ target: Panel?, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(title).font(.system(size: 21, weight: .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                if canEdit, let action, let target {
                    Button { Haptics.tap(); panel = target } label: {
                        Text(action).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(minHeight: 36).background(Palette.fill, in: Capsule())
                    }.buttonStyle(PressStyle())
                }
            }
            content()
        }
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
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func load() async {
        if let o: OnSiteResponse = try? await state.api.get("api/onsite", query: ["site": site]) { withAnimation(.schifta) { data = o } }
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
        } catch { state.handle(error); return false }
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
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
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
            Text("\(number)").font(.system(size: 18, weight: .heavy)).foregroundStyle(.white).frame(width: 40, height: 40)
                .background(LinearGradient(colors: [Color(hex: 0xE08A52), Color(hex: 0xC2581F)], startPoint: .topLeading, endPoint: .bottomTrailing), in: Circle())
            Text(text).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .padding(14).background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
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
            Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Text(T("Speichern")) } }
                .font(.system(size: 18, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                .frame(maxWidth: .infinity, minHeight: 58).background(Palette.ink, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(!enabled || busy).opacity(enabled ? 1 : 0.35)
        .padding(.horizontal, Metrics.pagePadding).padding(.vertical, 10).background(Palette.paper)
    }
}

/// Reinigungsarten zum Antippen, darunter wie oft.
struct ServicePick: View {
    let options: OnSiteResponse.Options?
    @Binding var value: [OnSiteResponse.Service]
    var body: some View {
        VStack(spacing: 8) {
            ForEach(options?.services?.items ?? []) { o in
                let i = value.firstIndex { $0.id == o.id }
                VStack(alignment: .leading, spacing: 10) {
                    Button {
                        Haptics.select()
                        withAnimation(.schifta) { if let i { value.remove(at: i) } else { value.append(.init(id: o.id)) } }
                    } label: {
                        HStack(spacing: 14) {
                            Image("i3d-\(o.icon)").resizable().scaledToFit().frame(width: 40, height: 40)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(o.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(o.text).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading)
                            }
                            Spacer(minLength: 0)
                            Image(systemName: i == nil ? "circle" : "checkmark.circle.fill").font(.system(size: 24, weight: .semibold)).foregroundStyle(i == nil ? Palette.faint : Palette.live)
                        }.contentShape(Rectangle())
                    }.buttonStyle(.plain)
                    if let i {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(options?.rhythms ?? [], id: \.self) { r in
                                    let on = value[i].rhythm == r
                                    Button { Haptics.select(); value[i].rhythm = on ? nil : r } label: {
                                        Text(r).font(Typo.small.weight(.semibold)).foregroundStyle(on ? Palette.startGlyph : Palette.ink).padding(.horizontal, 13).frame(height: 34).background(on ? Palette.ink : Palette.fill, in: Capsule())
                                    }.buttonStyle(PressStyle())
                                }
                            }
                        }
                    }
                }
                .padding(14).background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
        }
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
    @State var value: [String: String]
    let save: ([String: String]) async -> Bool
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Welche Farbe wofür?")).font(Typo.title).foregroundStyle(Palette.ink)
                ForEach(cloths) { c in
                    HStack(spacing: 14) { ClothView(color: c.id); TextField(c.name, text: Binding(get: { value[c.id] ?? "" }, set: { value[c.id] = $0 })).fieldStyle() }
                }
            }.padding(Metrics.pagePadding).padding(.top, 16)
        }
        .pageBackground().scrollDismissesKeyboard(.interactively).safeAreaInset(edge: .bottom, spacing: 0) { SaveBar { await save(value) } }
    }
}

/// Neues Putzmittel: übliche Mittel antippen oder selbst eintragen.
private struct SupplyPickSheet: View {
    let templates: [OnSiteResponse.Supply]
    let save: (OnSiteResponse.Supply) async -> Bool
    @State private var s = OnSiteResponse.Supply(name: "")
    @State private var how = ""
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Neues Putzmittel")).font(Typo.title).foregroundStyle(Palette.ink)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(templates, id: \.name) { t in
                            let on = s.name == t.name
                            Button { Haptics.select(); withAnimation(.schifta) { s = t; s.id = nil; how = (t.how ?? []).joined(separator: "\n") } } label: {
                                Text(t.name).font(Typo.strong).foregroundStyle(on ? Palette.startGlyph : Palette.ink).padding(.horizontal, 16).frame(height: 42).background(on ? Palette.ink : Palette.fill, in: Capsule())
                            }.buttonStyle(PressStyle())
                        }
                    }
                }.padding(.horizontal, -Metrics.pagePadding).contentMargins(.horizontal, Metrics.pagePadding, for: .scrollContent)
                TextField(T("Name"), text: $s.name).fieldStyle()
                TextField(T("Wofür nimmt man es?"), text: opt(\.use)).fieldStyle()
                HStack(spacing: 8) {
                    ForEach(["rot", "gelb", "blau", "gruen"], id: \.self) { c in
                        Button { Haptics.select(); s.cloth = s.cloth == c ? nil : c } label: {
                            ClothView(color: c, size: 36).frame(maxWidth: .infinity, minHeight: 66)
                                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                                .overlay { if s.cloth == c { RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Palette.ink, lineWidth: 2.5) } }
                        }.buttonStyle(PressStyle())
                    }
                }
                TextField(T("Anleitung, ein Schritt pro Zeile"), text: $how, axis: .vertical).lineLimit(4...9).fieldStyle()
                TextField(T("Warnung"), text: opt(\.caution), axis: .vertical).fieldStyle()
                TextField(T("Wo steht es?"), text: opt(\.place)).fieldStyle()
            }.padding(Metrics.pagePadding).padding(.top, 16)
        }
        .pageBackground().scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            SaveBar(enabled: !s.name.trimmingCharacters(in: .whitespaces).isEmpty) {
                var out = s
                out.how = how.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
                return await save(out)
            }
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
        AsyncImage(url: absoluteURL(photo?.hasPrefix("data:") == true ? nil : photo) ?? absoluteURL("/geraete/\(file).png")) { $0.image?.resizable().scaledToFit() }
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous)).accessibilityHidden(true)
    }
}

/// Ein Bereich der Web-App als eigene Seite, z. B. Geräte, Wissen, Rundgang.
struct WebAreaView: View {
    let title: String
    let section: String
    var device: String? = nil
    var body: some View {
        WebSectionView(section: section, tab: nil, device: device).ignoresSafeArea(edges: .bottom).background(Palette.paper)
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    }
}
