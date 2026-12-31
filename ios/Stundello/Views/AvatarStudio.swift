import PhotosUI
import SwiftUI

// Avatar statt Foto (Stefan, 26.12.2026, 13:52): selbst gestalten, würfeln oder aus dem eigenen Foto bauen lassen. Gezeichnet wird auf
// unserem Server (`GET api/avatar`, Stil „Jonna" von DiceBear, frei nutzbar), gespeichert über `PATCH api/profile { avatarMake }`.
// Danach ist der Avatar ein normales Profilbild und überall zu sehen, wo sonst das Foto steht.

typealias AvatarMake = [String: String]

enum AvatarArt {
    static func url(_ m: AvatarMake, size: Int = 512, sheet: String? = nil) -> URL {
        var c = URLComponents(url: AppConfig.baseURL.appendingPathComponent("api/avatar"), resolvingAgainstBaseURL: false)!
        // Feste Reihenfolge und nur, was vom Anfang abweicht: gleiche Wahl, gleiche Adresse, also gleich aus dem Speicher.
        c.queryItems = m.filter { $0.key != sheet && AvatarLists.start[$0.key] != $0.value }.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
            + [URLQueryItem(name: sheet == nil ? "size" : "sheet", value: sheet ?? "\(size)")]
        return c.url!
    }

    /// Ein zufälliger, stimmiger Avatar: Extras bleiben selten, das Gesicht freundlich.
    static func random() -> AvatarMake {
        var m = AvatarLists.start
        for (k, v) in AvatarLists.parts { m[k] = v.randomElement() }
        for (k, v) in AvatarLists.colors { m[k] = v.randomElement() }
        m["hairColor"] = AvatarLists.colors["hairColor"]?.prefix(12).randomElement()
        m["background"] = AvatarLists.colors["background"]?.prefix(8).randomElement()
        m["mouth"] = AvatarLists.parts["mouth"]?.prefix(8).randomElement()
        m["eyes"] = AvatarLists.parts["eyes"]?.prefix(6).randomElement()
        m["brows"] = ["soft", "lifted", "raised", "none"].randomElement()
        let long = ["bob", "bobPart", "fringe", "long", "wavy", "halfUp", "ponytail", "braid", "twinBraids", "lowBun", "topKnot", "spaceBuns", "curly", "curlyBob", "puffs", "boxBraids", "capLong", "beanieLong", "bucketHatBob", "sunHat", "headscarf"]
        m["beard"] = long.contains(m["hair"] ?? "") || Int.random(in: 0..<3) > 0 ? "none" : AvatarLists.parts["beard"]?.randomElement()
        m["glasses"] = Int.random(in: 0..<3) == 0 ? ["panto", "square", "browline", "catEye"].randomElement() : "none"
        m["details"] = Int.random(in: 0..<4) == 0 ? ["freckles", "dimples", "blush"].randomElement() : "none"
        m["earrings"] = Int.random(in: 0..<4) == 0 ? "stud" : "none"
        m["hearing"] = "none"
        return m
    }

    static func color(_ hex: String) -> Color { Color(hex: UInt32(hex, radix: 16) ?? 0xE1E9FE) }
}

/// Das große Bild. Beim Ändern bleibt das alte stehen, bis das neue da ist: kein Flackern, kein Ladekreis.
struct AvatarFace: View {
    let make: AvatarMake
    var size = 512
    @State private var image: UIImage?
    var body: some View {
        let url = AvatarArt.url(make, size: size)
        ZStack {
            AvatarArt.color(make["background"] ?? "e1e9fe")
            if let img = PictureStore.now(url, side: size) ?? image { Image(uiImage: img).resizable().scaledToFill() }
        }
        .task(id: url) {
            if let img = await PictureStore.load(url, side: size), !Task.isCancelled { withAnimation(.easeOut(duration: 0.16)) { image = img } }
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Dein Bild

/// Ein Blatt für das eigene Bild: Foto, eigener Avatar, Avatar aus dem Foto oder nur die Anfangsbuchstaben.
struct FaceSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    private enum Pick { case photo, twin }
    @State private var picking: Pick = .photo
    @State private var choosing = false
    @State private var item: PhotosPickerItem?
    @State private var cropping: EditableImage?
    @State private var studio: Studio?
    @State private var ideas = (0..<9).map { _ in AvatarArt.random() }
    @State private var busy = false
    @State private var error: String?
    private struct Studio: Identifiable { let id = UUID(); let make: AvatarMake }
    @State private var group = ""
    private var isLead: Bool { state.me?.role == "lead" }
    private var hasPicture: Bool { !(state.me?.avatarUrl ?? "").isEmpty }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(T("Dein Bild")).sheetTitle()
                HStack(spacing: 18) {
                    Avatar(name: state.me?.name ?? "", size: 104, email: state.me?.email, opens: false, live: false)
                        .overlay { if busy { Circle().fill(.black.opacity(0.4)); ProgressView().tint(.white) } }
                    VStack(alignment: .leading, spacing: 8) {
                        key(T("Foto wählen"), "photo.on.rectangle") { picking = .photo; choosing = true }
                        // Ohne eigenes Bild steht die Figur zur Rolle da.
                        if hasPicture { key(T("Bild entfernen"), "arrow.uturn.backward") { Task { if await save(["avatar": NSNull()]) { forget() } } } }
                    }
                }
                // Gleich unter dem Bild, nicht ganz unten hinter allen Vorschlägen: dort hat ihn niemand gesehen.
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                VStack(spacing: 10) {
                    way("zauber", PageTone.ai, T("Avatar aus deinem Foto"), T("Haare, Haut und Kleidung werden erkannt. Das Foto bleibt auf deinem Handy.")) { picking = .twin; choosing = true }
                    way("einstellungen", PageTone.points, T("Selbst gestalten"), T("Frisur, Brille, Arbeitskleidung und mehr")) { Task { studio = Studio(make: await mine()) } }
                }
                figures
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text(T("Vorschläge")).sectionHead()
                        Spacer()
                        Button { Haptics.select(); withAnimation(.schifta) { ideas = ideas.map { _ in AvatarArt.random() } } } label: {
                            Label(T("Neue"), systemImage: "shuffle").font(.pt(15, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(height: 38).background(Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 3), spacing: 12) {
                        ForEach(ideas.indices, id: \.self) { i in
                            Button { Haptics.tap(); studio = Studio(make: ideas[i]) } label: {
                                AvatarFace(make: ideas[i], size: 256).aspectRatio(1, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                            }
                            .buttonStyle(PressStyle()).accessibilityLabel(T("Vorschlag %d", i + 1))
                        }
                    }
                }
            }
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
        }
        .scrollIndicators(.hidden).pageBackground()
        .photosPicker(isPresented: $choosing, selection: $item, matching: .images)
        .onChange(of: item) { _, new in if let new { Task { await take(new) } } }
        .sheet(item: $cropping) { e in
            AvatarEditorSheet(image: e.image) { out in Task { await upload(out) } }.presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(item: $studio) { s in
            // Das fertige Bild steht schon hier und geht gleich mit (A6).
            AvatarStudio(make: s.make) { m in await take(make: m) }.presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    /// Figuren als Profilbild (Stefan, 31.12.2026, 02:39): Gruppen in einer Reihe, darunter die Figuren frei ohne Kachel.
    private var figures: some View {
        let groups = Figures.groups(lead: isLead)
        let shown = groups.first { $0.id == group } ?? groups[0]
        return VStack(alignment: .leading, spacing: 12) {
            Text(T("Figuren")).sectionHead()
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(groups) { g in
                        let on = g.id == shown.id
                        Button { Haptics.select(); withAnimation(.schifta) { group = g.id } } label: {
                            Text(g.title).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                                .padding(.horizontal, 15).frame(height: 38).background(on ? Palette.picked : Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 4), spacing: 12) {
                ForEach(shown.names, id: \.self) { name in
                    Button { Haptics.tap(); Task { await take(figure: name) } } label: {
                        Image(name).resizable().interpolation(.high).scaledToFit().aspectRatio(1, contentMode: .fit)
                            .opacity(taking == name ? 0.4 : 1)
                            .overlay { if taking == name { ProgressView() } }
                            // Das Bild oben ist hier schon aus dem Blick: ein Haken sagt, welche Figur es jetzt ist.
                            .overlay(alignment: .topTrailing) { if chosen == name, taking == nil { Image(systemName: "checkmark").font(.mark(15, .heavy)).foregroundStyle(Palette.calm).transition(.opacity) } }
                    }
                    .buttonStyle(PressStyle()).disabled(busy).accessibilityLabel(T("Figur")).accessibilityAddTraits(chosen == name ? .isSelected : [])
                }
            }
        }
    }

    /// Welche Figur gerade gespeichert wird und welche es ist.
    @State private var taking: String?
    @State private var chosen: String? = Figures.chosen
    private func take(figure name: String) async {
        guard let url = Figures.picture(name) else { error = T("Das hat nicht geklappt"); return }
        taking = name
        // Gemerkt wird sie erst, wenn der Server sie hat.
        if await save(["avatar": url], picture: AgreementSheet.picture(url)) { Figures.chosen = name; withAnimation(.schifta) { chosen = name } }
        taking = nil
    }

    private func key(_ title: String, _ symbol: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Label(title, systemImage: symbol).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).background(Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }
    private func way(_ icon: String, _ tone: Color, _ title: String, _ sub: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 14) {
                GlowIcon(name: icon, tone: tone, size: 50)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                    Text(sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 4)
                RowArrow()
            }
            .padding(14).cardGround(26).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }

    /// Der zuletzt gestaltete Avatar, sonst ein frischer.
    private func mine() async -> AvatarMake {
        struct R: Decodable { struct Me: Decodable { var avatarMake: AvatarMake? }; var me: Me? }
        let r: R? = try? await state.api.get("api/profile")
        return r?.me?.avatarMake ?? AvatarArt.random()
    }

    /// Aus „Selbst gestalten": nil heißt gespeichert, sonst der Satz für dort. Hier steht er dann nicht noch einmal.
    private func take(make m: AvatarMake) async -> String? {
        if await save(["avatarMake": m], picture: PictureStore.now(AvatarArt.url(m, size: 512), side: 512)) { forget(); return nil }
        let text = error ?? T("Das hat nicht geklappt")
        error = nil
        return text
    }

    private func take(_ picked: PhotosPickerItem) async {
        defer { item = nil }
        guard let data = try? await picked.loadTransferable(type: Data.self), let img = UIImage(data: data)?.thumb(1800) else { error = T("Das Foto konnte nicht gelesen werden."); return }
        error = nil
        if picking == .photo { cropping = EditableImage(image: img); return }
        busy = true
        let found = await AvatarFromPhoto.read(img)
        busy = false
        if let found { studio = Studio(make: found) } else { error = T("Auf dem Foto ist kein Gesicht zu erkennen. Nimm eins von vorn, gut beleuchtet.") }
    }

    private func upload(_ img: UIImage) async {
        guard let data = img.jpegData(compressionQuality: 0.95), let url = PhotoEncoder.dataURL(from: data, maxSide: 1600, quality: 0.9) else { error = T("Das Foto konnte nicht gelesen werden."); return }
        if await save(["avatar": url], picture: img) { forget() }
    }

    /// Ein anderes Bild als eine Figur: der Haken an der Figur gilt nicht mehr.
    private func forget() { Figures.chosen = nil; withAnimation(.schifta) { chosen = nil } }

    /// `picture`: das Bild, das gerade gespeichert wird. Es steht damit sofort überall da, ohne auf die Ablage zu warten (A6).
    @discardableResult private func save(_ body: [String: Any], picture: UIImage? = nil) async -> Bool {
        busy = true; error = nil
        defer { busy = false }
        do {
            let r: ProfileResponse = try await state.api.request("PATCH", "api/profile", body: body)
            let fresh = r.me?.avatarUrl
            if let picture, let url = absoluteURL(fresh) { PictureStore.keep(picture, for: url) }
            if var me = state.me { state.savedFace = (mail: me.email, url: fresh, at: Date()); me.avatarUrl = fresh; state.me = me }
            Haptics.notify(.success)
            await state.refreshCompany()
            return true
        } catch {
            let text = state.handle(error)
            self.error = text.isEmpty ? nil : text
            Haptics.notify(.error)
            return false
        }
    }
}

// MARK: - Selbst gestalten

struct AvatarStudio: View {
    @Environment(\.dismiss) private var dismiss
    @State var make: AvatarMake
    /// Gibt den Satz zurück, wenn es nicht geklappt hat; sonst nil.
    let done: (AvatarMake) async -> String?
    @State private var error: String?
    @State private var past: [AvatarMake] = []
    @State private var tab: Tab = .hair
    @State private var busy = false

    private enum Tab: String, CaseIterable { case hair, face, eyes, mouth, clothes, extras
        var title: String {
            switch self {
            case .hair: return T("Haare"); case .face: return T("Gesicht"); case .eyes: return T("Augen")
            case .mouth: return T("Mund und Bart"); case .clothes: return T("Kleidung"); case .extras: return T("Extras")
            }
        }
        /// Farben zuerst, darunter die Kacheln.
        var rows: [(String, String, Bool)] {
            switch self {
            case .hair: return [("hairColor", T("Haarfarbe"), true), ("hair", T("Frisur"), false), ("headwear", T("Farbe der Mütze"), true)]
            case .face: return [("skin", T("Hautton"), true), ("head", T("Form"), false), ("nose", T("Nase"), false), ("details", T("Besonderes"), false)]
            case .eyes: return [("eyes", T("Augen"), false), ("brows", T("Augenbrauen"), false), ("glasses", T("Brille"), false), ("glassesColor", T("Farbe der Brille"), true)]
            case .mouth: return [("mouth", T("Mund"), false), ("beard", T("Bart"), false)]
            case .clothes: return [("clothesColor", T("Farbe"), true), ("clothes", T("Kleidung"), false), ("accent", T("Zweite Farbe"), true), ("bust", T("Schultern"), false)]
            case .extras: return [("background", T("Hintergrund"), true), ("earrings", T("Ohrringe"), false), ("hearing", T("Hörgerät"), false)]
            }
        }
    }
    private static let hats: Set<String> = ["headband", "headscarf", "headwrap", "turban", "cap", "capLong", "beanie", "beanieLong", "beret", "bucketHat", "bucketHatBob", "sunHat"]

    /// Farben für etwas, das man gerade nicht trägt, stehen nicht da.
    private var rows: [(String, String, Bool)] {
        tab.rows.filter { r in
            if r.0 == "headwear" { return Self.hats.contains(make["hair"] ?? "") }
            if r.0 == "glassesColor" { return make["glasses"] != "none" }
            return true
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            // Das Bild bleibt stehen, darunter wird gewählt.
            AvatarFace(make: make).frame(width: 236, height: 236)
                .frame(maxWidth: .infinity).background { AvatarArt.color(make["background"] ?? "e1e9fe") }
                .clipShape(RoundedRectangle(cornerRadius: 34, style: .continuous))
                .overlay(alignment: .bottomTrailing) {
                    HStack(spacing: 8) {
                        if !past.isEmpty { disc("arrow.uturn.backward", T("Zurück")) { withAnimation(.schifta) { make = past.removeLast() } } }
                        disc("shuffle", T("Würfeln")) { set(AvatarArt.random()) }
                    }
                    .padding(12)
                }
                .padding(.horizontal, 20).padding(.top, 14)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) { ForEach(Tab.allCases, id: \.self) { t in PickChip(t.title, on: tab == t) { tab = t } } }.padding(.horizontal, 20)
            }
            .padding(.vertical, 14)
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    ForEach(rows, id: \.0) { r in
                        VStack(alignment: .leading, spacing: 10) {
                            Text(r.1).sectionHead()
                            if r.2 { colors(r.0) } else { AvatarTiles(part: r.0, make: make) { v in var m = make; m[r.0] = v; set(m) } }
                        }
                    }
                }
                .padding(.horizontal, 20).padding(.bottom, 20)
            }
            .scrollIndicators(.hidden).id(tab).transition(.opacity)
            if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 20).padding(.top, 8) }
            BigButton(title: T("Übernehmen"), busy: busy) {
                guard !busy else { return }
                busy = true; error = nil
                // Ging es nicht, bleibt das Gestaltete stehen, statt mit dem Fenster zu verschwinden.
                Task { error = await done(make); busy = false; if error == nil { dismiss() } }
            }
            .padding(.horizontal, 20).padding(.top, 10).padding(.bottom, 12)
        }
        .pageBackground()
    }

    private func set(_ m: AvatarMake) {
        guard m != make else { return }
        past.append(make); if past.count > 40 { past.removeFirst() }
        withAnimation(.schifta) { make = m }
    }

    private func disc(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); go() } label: {
            Image(systemName: symbol).font(.mark(16, .bold)).foregroundStyle(Color(hex: 0x141414)).frame(width: 46, height: 46).background(.white, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func colors(_ part: String) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 8), spacing: 10) {
            ForEach(AvatarLists.colors[part] ?? [], id: \.self) { hex in
                let on = make[part] == hex
                Button { Haptics.select(); var m = make; m[part] = hex; set(m) } label: {
                    Circle().fill(AvatarArt.color(hex)).overlay { Circle().strokeBorder(Palette.ink.opacity(0.10), lineWidth: 1) }
                        .padding(on ? 4 : 0).overlay { if on { Circle().strokeBorder(Palette.ink, lineWidth: 2.5) } }
                        .frame(maxWidth: 40).aspectRatio(1, contentMode: .fit).contentShape(Circle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Farbe")).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }
}

/// Alle Möglichkeiten eines Merkmals, jede am eigenen Gesicht. Der Server schickt sie als ein Bild, hier wird es in Kacheln geschnitten.
private struct AvatarTiles: View {
    let part: String
    let make: AvatarMake
    let pick: (String) -> Void
    @State private var tiles: [UIImage] = []

    var body: some View {
        let list = AvatarLists.parts[part] ?? [], url = AvatarArt.url(make, sheet: part)
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
            ForEach(Array(list.enumerated()), id: \.element) { i, v in
                let on = make[part] == v
                Button { Haptics.select(); pick(v) } label: {
                    ZStack {
                        AvatarArt.color(make["background"] ?? "e1e9fe")
                        if tiles.indices.contains(i) { Image(uiImage: tiles[i]).resizable().scaledToFill() }
                    }
                    .aspectRatio(1, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: on ? 16 : 20, style: .continuous))
                    .padding(on ? 4 : 0)
                    .overlay { if on { RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Palette.calm, lineWidth: 3) } }
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Möglichkeit %d", i + 1)).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .task(id: url) {
            guard let img = await PictureStore.load(url, side: 4000), !Task.isCancelled, let cg = img.cgImage else { return }
            let cell = cg.width / 4
            tiles = list.indices.compactMap { i in cg.cropping(to: CGRect(x: i % 4 * cell, y: i / 4 * cell, width: cell, height: cell)).map { UIImage(cgImage: $0) } }
        }
    }
}
