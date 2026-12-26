import PhotosUI
import SwiftUI
import UIKit

// MARK: - Bild des Objekts (Stefan, 16.12.2026)

/// Was als Bild gilt, solange das Fenster offen ist.
enum SiteCoverPick: Equatable {
    /// Aven ordnet zu: erst das Bild vom Ort (bleibt immer aktuell), sonst ein passendes zur Branche.
    case aven(SiteCoverFind?)
    /// Selbst gewählt oder zugeschnitten.
    case own(UIImage)
    /// Schon gespeichert.
    case saved(String)
    /// Bewusst ohne Bild: dann steht das Zeichen groß da.
    case off

    var hasImage: Bool {
        switch self {
        case .aven(let f): return f != nil
        case .own, .saved: return true
        case .off: return false
        }
    }
}

enum SiteCoverFind: Equatable {
    case place(UIImage)
    case stock(String)
}

@MainActor
enum SiteCoverFinder {
    /// Beispielbilder je Branche (public/photos). Dieselbe Liste in `lib/sites.ts` (STOCK_IMAGES).
    static func stock(_ kind: String) -> [String] {
        switch kind {
        case "praxis", "klinik": return ["praxis-raum-1"]
        case "schule", "kita": return ["schule-raum-1"]
        case "fitness": return ["gym-schifta", "studio-putzfee", "handy-arbeit"]
        case "hotel": return ["hotel-reinigung-1", "hotel-reinigung-2"]
        case "gastro": return ["restaurant-reinigung-1", "restaurant-reinigung-2", "gastro-kueche"]
        case "treppenhaus": return ["reinigung-treppenhaus"]
        case "wohnen": return ["boden-reinigung-1", "boden-reinigung-2", "objekt-bad"]
        case "buero", "bank": return ["buero-raum-1", "glas-reinigung-2", "team-buero"]
        case "laden": return ["fenster-reinigung-1"]
        case "lager": return ["reinigungswagen-1"]
        default: return []
        }
    }
    static let noPeople: Set<String> = ["praxis-raum-1", "schule-raum-1", "gastro-kueche", "objekt-bad", "buero-raum-1"]
    static let anyStock = ["glas-reinigung-2", "fenster-reinigung-1", "boden-saugen-1"]

    static func stockURL(_ name: String) -> URL? { absoluteURL("/photos/\(name).jpg") }

    /// Alles, was Aven anbieten kann. `asked`: ausdrücklich gewünscht, dann auch ohne klare Branche.
    static func find(address: String, kind: String, asked: Bool) async -> [SiteCoverFind] {
        var out: [SiteCoverFind] = []
        let a = address.trimmingCharacters(in: .whitespacesAndNewlines)
        if a.count > 5, a.contains(where: \.isNumber) {
            let key = "#form|" + a.lowercased()
            if let c = await PlaceImageCache.shared.locate(key, address: a),
               let img = await PlaceImageCache.shared.image(for: key, coordinate: c, size: CGSize(width: 800, height: 520)) {
                out.append(.place(img))
            }
        }
        // Nur echte Räume ohne Menschen (Stefan, 22.12.2026), wie `STOCK_NO_PEOPLE` in lib/sites.ts.
        out += stock(kind).filter { SiteCoverFinder.noPeople.contains($0) }.map { .stock($0) }
        return out
    }
}

/// Breites Bild über dem Formular. Ein Tipp zeigt alles, was man damit tun kann.
struct SiteCover: View {
    @EnvironmentObject private var state: AppState
    @Binding var pick: SiteCoverPick
    let kind: SiteIconKind
    let color: UInt32
    let address: String
    /// Zeichen und Farbe öffnen.
    let look: () -> Void

    @State private var finds: [SiteCoverFind] = []
    @State private var at = 0
    @State private var searching = false
    @State private var camera = false
    @State private var choosing = false
    @State private var item: PhotosPickerItem?
    @State private var crop: Crop?

    private struct Crop: Identifiable { let id = UUID(); let image: UIImage }
    private static let shape = RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
    /// Seitenverhältnis von Vorschau und Zuschnitt.
    static let ratio: CGFloat = 1.75

    private var fromAven: Bool { if case .aven(let f) = pick { return f != nil } else { return false } }
    /// Das Bild vom Ort kommt live von Apple und wird nicht gespeichert, also auch nicht zugeschnitten.
    private var canCrop: Bool {
        if case .aven(.some(.place)) = pick { return false }
        return pick.hasImage
    }

    var body: some View {
        Menu {
            Button { Task { await search(next: fromAven) } } label: {
                Text(fromAven ? T("Anderes Bild von Nello") : T("Nello sucht ein Bild"))
            }
            Button { camera = true } label: { Label(T("Foto aufnehmen"), systemImage: "camera") }
            Button { choosing = true } label: { Label(T("Aus Fotos wählen"), systemImage: "photo.on.rectangle") }
            if canCrop { Button { openCrop() } label: { Label(T("Zuschneiden"), systemImage: "crop") } }
            Button { look() } label: { Label(T("Zeichen und Farbe"), systemImage: "paintpalette") }
            if pick.hasImage {
                Button(role: .destructive) { Haptics.tap(); withAnimation(.schifta) { pick = .off } } label: { Label(T("Bild entfernen"), systemImage: "trash") }
            }
        } label: { face }
        .menuOrder(.fixed)
        .buttonStyle(.plain)
        .accessibilityLabel(T("Bild des Objekts"))
        .photosPicker(isPresented: $choosing, selection: $item, matching: .images)
        .onChange(of: item) { _, i in
            guard let i else { return }
            Task {
                if let d = try? await i.loadTransferable(type: Data.self), let ui = UIImage(data: d) { crop = Crop(image: ui) }
                item = nil
            }
        }
        .fullScreenCover(isPresented: $camera) {
            CameraView { image, _ in
                guard let image else { return }
                // Erst die Kamera schließen lassen, dann zuschneiden.
                Task { try? await Task.sleep(nanoseconds: 600_000_000); crop = Crop(image: image) }
            }
            .ignoresSafeArea()
        }
        .fullScreenCover(item: $crop) { c in
            CoverCrop(image: c.image, ratio: Self.ratio) { done in withAnimation(.schifta) { pick = .own(done) } }
        }
        // Adresse oder Branche ändern sich: Aven sucht neu, außer man hat selbst entschieden.
        .task(id: address + "|" + kind.id) {
            guard case .aven = pick else { return }
            try? await Task.sleep(nanoseconds: 1_100_000_000)
            guard !Task.isCancelled, case .aven = pick else { return }
            await search(next: false, quiet: true)
        }
    }

    private var face: some View {
        Color.clear.aspectRatio(Self.ratio, contentMode: .fit)
            .overlay { picture }
            .overlay { if searching { thinking } }
            .clipShape(Self.shape)
            .overlay(alignment: .bottomLeading) { caption }
            .overlay(alignment: .bottomTrailing) {
                Image(systemName: pick.hasImage ? "pencil" : "photo.badge.plus").font(.mark(16, .bold))
                    .foregroundStyle(pick.hasImage ? Color.white : Palette.ink)
                    .frame(width: 44, height: 44).background(pick.hasImage ? Color.black.opacity(0.42) : Palette.fill, in: Circle()).padding(12)
            }
            .contentShape(Self.shape)
    }

    @ViewBuilder private var picture: some View {
        switch pick {
        case .own(let ui): Image(uiImage: ui).resizable().scaledToFill().transition(.opacity)
        case .aven(.some(.place(let ui))): Image(uiImage: ui).resizable().scaledToFill().transition(.opacity)
        case .aven(.some(.stock(let n))): remote(SiteCoverFinder.stockURL(n))
        case .saved(let u): remote(absoluteURL(u))
        case .off, .aven(.none): placeholder.transition(.opacity)
        }
    }

    /// Noch kein Bild: ruhiges Grau und das Zeichen für Objekte, wie auf „Heute".
    /// Zeichen und Farbe des Objekts stehen klein neben dem Namen.
    private var placeholder: some View {
        ZStack {
            Palette.surface
            DotHouse(size: 96).allowsHitTesting(false)
        }
    }

    private func remote(_ url: URL?) -> some View {
        AsyncImage(url: url, transaction: Transaction(animation: .schifta)) { ph in
            if let img = ph.image { img.resizable().scaledToFill() } else { Palette.surface }
        }
        .id(url)
        .transition(.opacity)
    }

    private var thinking: some View {
        ZStack {
            Rectangle().fill(.ultraThinMaterial)
            AvenIris(size: 84, count: 320, mood: .thinking, room: 1.6).allowsHitTesting(false)
        }
        .transition(.opacity)
    }

    @ViewBuilder private var caption: some View {
        if !searching, case .aven(.some(let f)) = pick {
            Text(isPlace(f) ? T("Bild vom Ort") : T("Beispielbild")).font(.pt(14, .bold))
            .foregroundStyle(.white).padding(.horizontal, 13).frame(height: 34)
            .background(.black.opacity(0.42), in: Capsule()).padding(16)
            .transition(.opacity)
        }
    }
    private func isPlace(_ f: SiteCoverFind) -> Bool { if case .place = f { return true } else { return false } }

    private func search(next: Bool, quiet: Bool = false) async {
        if next, finds.count > 1 {
            at = (at + 1) % finds.count
            Haptics.tap()
            withAnimation(.schifta) { pick = .aven(finds[at]) }
            return
        }
        withAnimation(.schifta) { searching = true }
        if !quiet { Haptics.firm() }
        let began = Date()
        let found = await SiteCoverFinder.find(address: address, kind: kind.id, asked: !quiet)
        // Kurz stehen lassen, sonst blitzt es nur.
        let rest = 0.7 - Date().timeIntervalSince(began)
        if rest > 0, !found.isEmpty { try? await Task.sleep(nanoseconds: UInt64(rest * 1_000_000_000)) }
        // Abgebrochen (weitergetippt) oder inzwischen selbst gewählt: nichts überschreiben.
        var mine = !quiet
        if quiet, case .aven = pick { mine = true }
        if !Task.isCancelled, mine {
            finds = found
            at = 0
            withAnimation(.schifta) { pick = .aven(found.first) }
            if !found.isEmpty { Haptics.notify(.success) }
        }
        withAnimation(.schifta) { searching = false }
    }

    private func openCrop() {
        switch pick {
        case .own(let ui): crop = Crop(image: ui)
        case .saved(let u): load(absoluteURL(u))
        case .aven(.some(.stock(let n))): load(SiteCoverFinder.stockURL(n))
        default: break
        }
    }
    private func load(_ url: URL?) {
        guard let url else { return }
        Task {
            if let (d, _) = try? await URLSession.shared.data(from: url), let ui = UIImage(data: d) { crop = Crop(image: ui) }
            else { state.notice = T("Das Bild konnte nicht geladen werden.") }
        }
    }
}

/// Groß und ohne Foto: der Verlauf der Objektfarbe, das Zeichen tief darin eingelassen.
struct BigSiteIcon: View {
    let symbol: String
    let color: UInt32
    var size: CGFloat = 84
    var body: some View {
        let c = Color(hex: color), glyph = Image(systemName: symbol).font(.fixed(size, .bold))
        ZStack {
            LinearGradient(colors: [c.mix(with: .white, by: 0.30), c, c.mix(with: Color(hex: 0x0A132A), by: 0.42)], startPoint: .topLeading, endPoint: .bottomTrailing)
            RadialGradient(colors: [.white.opacity(0.32), .white.opacity(0)], center: UnitPoint(x: 0.2, y: 0.06), startRadius: 0, endRadius: size * 2)
            glyph.foregroundStyle(.white.opacity(0.32)).offset(y: max(1, size * 0.025))
            glyph.foregroundStyle(c.mix(with: Color(hex: 0x0A132A), by: 0.6).opacity(0.6)).offset(y: -max(0.8, size * 0.016))
            glyph.foregroundStyle(LinearGradient(colors: [.white.opacity(0.84), .white], startPoint: .top, endPoint: .bottom))
        }
    }
}

// MARK: - Zuschneiden

/// Bild mit zwei Fingern größer ziehen und verschieben, der Rahmen bleibt stehen.
struct CoverCrop: View {
    @Environment(\.dismiss) private var dismiss
    let ratio: CGFloat
    let done: (UIImage) -> Void
    @State private var image: UIImage
    @State private var zoom: CGFloat = 1
    @State private var shift: CGSize = .zero
    @State private var zoomFrom: CGFloat = 1
    @State private var shiftFrom: CGSize = .zero

    init(image: UIImage, ratio: CGFloat, done: @escaping (UIImage) -> Void) {
        self.ratio = ratio
        self.done = done
        _image = State(initialValue: Self.upright(image))
    }

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width - 24
            let frame = CGSize(width: w, height: w / ratio)
            let base = max(frame.width / image.size.width, frame.height / image.size.height)
            ZStack {
                Color.black.ignoresSafeArea()
                ZStack {
                    Image(uiImage: image).resizable()
                        .frame(width: image.size.width * base * zoom, height: image.size.height * base * zoom)
                        .offset(shift)
                }
                .frame(width: frame.width, height: frame.height)
                .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                .contentShape(Rectangle())
                .gesture(move(frame, base).simultaneously(with: pinch(frame, base)))
                .onTapGesture(count: 2) {
                    Haptics.tap()
                    withAnimation(.schifta) { zoom = zoom > 1.05 ? 1 : 2; shift = .zero }
                    zoomFrom = zoom; shiftFrom = .zero
                }
                VStack {
                    HStack {
                        round("xmark", T("Abbrechen")) { dismiss() }
                        Spacer()
                        round("rotate.right", T("Drehen")) { turn() }
                    }
                    Spacer()
                    Button { done(render(frame, base)); Haptics.notify(.success); dismiss() } label: {
                        Text(T("Übernehmen")).font(.pt(18, .heavy)).foregroundStyle(.black)
                            .frame(maxWidth: .infinity, minHeight: 48).background(.white, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
                .padding(.horizontal, 20).padding(.vertical, 12)
            }
        }
        .background(Color.black.ignoresSafeArea())
        .preferredColorScheme(.dark)
    }

    private func round(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Image(systemName: symbol).font(.mark(18, .bold)).foregroundStyle(.white)
                .frame(width: 52, height: 52).background(.white.opacity(0.16), in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func move(_ frame: CGSize, _ base: CGFloat) -> some Gesture {
        DragGesture()
            .onChanged { g in
                shift = held(CGSize(width: shiftFrom.width + g.translation.width, height: shiftFrom.height + g.translation.height), frame, base)
            }
            .onEnded { _ in shiftFrom = shift }
    }
    private func pinch(_ frame: CGSize, _ base: CGFloat) -> some Gesture {
        MagnifyGesture()
            .onChanged { g in
                zoom = min(6, max(1, zoomFrom * g.magnification))
                shift = held(shift, frame, base)
            }
            .onEnded { _ in zoomFrom = zoom; shiftFrom = shift }
    }
    /// Nie über den Rand des Bildes hinaus.
    private func held(_ s: CGSize, _ frame: CGSize, _ base: CGFloat) -> CGSize {
        let mx = max(0, (image.size.width * base * zoom - frame.width) / 2)
        let my = max(0, (image.size.height * base * zoom - frame.height) / 2)
        return CGSize(width: min(mx, max(-mx, s.width)), height: min(my, max(-my, s.height)))
    }

    private func turn() {
        Haptics.tap()
        let size = CGSize(width: image.size.height, height: image.size.width)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let old = image
        let turned = UIGraphicsImageRenderer(size: size, format: format).image { c in
            c.cgContext.translateBy(x: size.width / 2, y: size.height / 2)
            c.cgContext.rotate(by: .pi / 2)
            old.draw(in: CGRect(x: -old.size.width / 2, y: -old.size.height / 2, width: old.size.width, height: old.size.height))
        }
        withAnimation(.schifta) { image = turned; zoom = 1; shift = .zero }
        zoomFrom = 1; shiftFrom = .zero
    }

    private func render(_ frame: CGSize, _ base: CGFloat) -> UIImage {
        let scale = base * zoom
        let outWidth = min(1600, max(800, frame.width / scale))
        let k = outWidth / frame.width
        let size = CGSize(width: outWidth, height: outWidth / ratio)
        let drawn = CGSize(width: image.size.width * scale * k, height: image.size.height * scale * k)
        let origin = CGPoint(x: (size.width - drawn.width) / 2 + shift.width * k, y: (size.height - drawn.height) / 2 + shift.height * k)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: origin, size: drawn)) }
    }

    /// Aufrecht und handlich, damit Ziehen und Rechnen flüssig bleiben.
    private static func upright(_ ui: UIImage) -> UIImage {
        let px = CGSize(width: max(1, ui.size.width * ui.scale), height: max(1, ui.size.height * ui.scale))
        let k = min(1, 2400 / max(px.width, px.height))
        let size = CGSize(width: px.width * k, height: px.height * k)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in ui.draw(in: CGRect(origin: .zero, size: size)) }
    }
}

// MARK: - Zeichen und Farbe

struct SiteLookSheet: View {
    @Environment(\.dismiss) private var dismiss
    let symbol: String
    @Binding var icon: String
    @Binding var color: UInt32

    var body: some View {
        FormSheet(title: T("Zeichen und Farbe"), button: T("Fertig"), ready: true, busy: false, go: { dismiss() }) {
            BigSiteIcon(symbol: symbol, color: color, size: 64)
                .frame(width: 136, height: 136)
                .clipShape(RoundedRectangle(cornerRadius: 42, style: .continuous))
                .frame(maxWidth: .infinity)
            SiteColorPicker(selection: $color)
            SiteIconPicker(selection: $icon)
        }
    }
}
