import PhotosUI
import SwiftUI
import Vision

// MARK: - Geräte als 3D-Bild (Stefan, 31.12.2026, 21:55: „So auch Geräte in der app darstellen dann mit Bild Scan erkennt das auch automatisch")
// Die Bilder sind eigene Entwürfe (scripts/neu/geraete.py) und liegen in der App: sie stehen sofort da, auch ohne Netz.
// Im Web steht dieselbe Zuordnung in `lib/device-guides.ts` (`deviceArt`).

enum DeviceLook {
    /// Arten zur Auswahl, jede hat ihr Bild.
    static let kinds = ["Akku-Sauger", "Staubsauger", "Nass-/Trockensauger", "Scheuersaugmaschine", "Einscheibenmaschine", "Kehrmaschine", "Saugroboter", "Hochdruckreiniger", "Dampfreiniger", "Reinigungswagen", "Leiter", "Fahrzeug", "Sonstiges"]

    private static let rules: [(String, String)] = [
        ("robot", "saugroboter"), ("akku[- ]?(stiel)?[- ]?(staub)?sauger|stielsauger|handsauger|dyson v ?\\d", "akkusauger"),
        ("scheuer|reinigungsmaschine|bodenmaschine", "scheuersaugmaschine"), ("einscheib|bohner|polier", "einscheibenmaschine"),
        ("nass|wassersauger", "nasssauger"), ("kehr", "kehrmaschine"), ("hochdruck", "hochdruckreiniger"), ("dampf", "dampfreiniger"),
        ("leiter|tritt", "leiter"), ("fahrzeug|transporter|kastenwagen|\\bauto\\b|\\bvan\\b|\\bbus\\b", "fahrzeug"), ("wagen", "reinigungswagen"), ("saug", "staubsauger"),
    ]
    private static func hit(_ text: String) -> String? { rules.first { text.range(of: $0.0, options: .regularExpression) != nil }?.1 }

    /// Name des Bildes. Die Art zählt zuerst, der Name verfeinert: „Akku-Stielsauger" mit der Art „Staubsauger" bekommt den Akku-Sauger.
    static func art(_ kind: String?, _ name: String? = nil) -> String {
        let k = hit((kind ?? "").lowercased()), n = hit((name ?? "").lowercased())
        if k == "staubsauger", let n, ["akkusauger", "nasssauger", "saugroboter"].contains(n) { return n }
        return k ?? n ?? "sonstiges"
    }
    static func known(_ kind: String?, _ name: String? = nil) -> Bool { art(kind, name) != "sonstiges" }
}

/// Bild eines Geräts: das 3D-Bild seiner Art. Kennt die App die Art nicht, das Foto, sonst der Eimer.
struct DeviceArt: View {
    let kind: String?
    var name: String? = nil
    var photo: String? = nil

    private var photoURL: URL? { DeviceLook.known(kind, name) || photo?.hasPrefix("data:") == true ? nil : absoluteURL(photo) }

    var body: some View {
        Group {
            if let photoURL { SitePicture(url: photoURL) { Palette.fill }.clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous)) }
            else { Image("geraet3d-" + DeviceLook.art(kind, name)).resizable().interpolation(.high).scaledToFit() }
        }
        .accessibilityHidden(true)
    }
}

/// Wo es steht und wer es hat: ruhige Zeile unter dem Gerät, wie auf der Website.
struct DeviceChip: View {
    let title: String
    let sub: String
    var site: String? = nil
    var late = false

    var body: some View {
        HStack(spacing: 12) {
            if let site { SitePhotoBadge(name: site, size: 38) }
            VStack(alignment: .leading, spacing: 1) {
                // Gerätenamen dürfen umbrechen, Objektnamen (mit Bild) bleiben in einer Zeile. Nichts wird abgeschnitten.
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(site == nil ? 2 : 1).minimumScaleFactor(0.75).fixedSize(horizontal: false, vertical: true)
                if !sub.isEmpty { Text(sub).font(Typo.small).foregroundStyle(late ? Palette.danger : Palette.soft).lineLimit(1).minimumScaleFactor(0.8) }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 12).padding(.vertical, 10).frame(minHeight: 58)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// Große Fläche eines Geräts. Gibt es ein eigenes Foto, steht es klein in der Ecke; ein Tipp tauscht beide.
struct DeviceStage: View {
    let device: DeviceItem
    @State private var real = false

    private var photo: URL? { device.photoUrl?.hasPrefix("data:") == true ? nil : absoluteURL(device.photoUrl) }
    private var known: Bool { DeviceLook.known(device.kind, device.name) }
    /// Ausgeliehen zählt, wo es gerade ist und wer es hat, sonst sein Platz.
    private var chip: (String, String, Bool)? {
        if let l = device.loan {
            let who = l.byName?.split(separator: " ").first.map(String.init) ?? ""
            return (l.siteName, [who, T("bis %@", Fmt.date(fromDayKey: String(l.until.prefix(10))).map { Fmt.dayMonth($0) } ?? l.until)].filter { !$0.isEmpty }.joined(separator: ", "), l.until < Fmt.dayKey(Date()))
        }
        // Art und Marke stehen gleich darunter, hier reicht der Ort.
        return device.siteName.map { ($0, "", false) }
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                if real || !known, let photo {
                    SitePicture(url: photo) { Palette.fill }.frame(maxWidth: .infinity, maxHeight: .infinity).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous)).transition(.opacity)
                } else {
                    DeviceArt(kind: device.kind, name: device.name).padding(.vertical, 14).transition(.scale(scale: 0.92).combined(with: .opacity))
                }
            }
            .frame(maxWidth: .infinity).frame(height: 268)
            .overlay(alignment: .topTrailing) {
                if known, let photo {
                    Button { Haptics.tap(); withAnimation(.schifta) { real.toggle() } } label: {
                        Group { if real { DeviceArt(kind: device.kind, name: device.name).padding(5).background(Palette.surface) } else { SitePicture(url: photo) { Palette.fill } } }
                            .frame(width: 58, height: 58).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Palette.surface, lineWidth: 3))
                            .shadow(color: .black.opacity(0.12), radius: 8, y: 3)
                    }
                    .buttonStyle(PressStyle()).padding(6).accessibilityLabel(real ? T("3D-Bild zeigen") : T("Dein Foto zeigen"))
                }
            }
            if let c = chip { DeviceChip(title: c.0, sub: c.1, site: c.0, late: c.2) }
        }
        .padding(12).frame(maxWidth: .infinity).cardGround(32)
    }
}

// MARK: Scannen

/// Erkennt ein Gerät auf dem Foto direkt auf dem iPhone: kostenlos, ohne Netz, in jedem Tarif. Nello liest danach genauer (`api/devices/ai`).
enum DeviceEye {
    struct Seen { var kind: String?; var brand: String? }

    private static let brands = ["Kärcher", "Numatic", "Nilfisk", "Taski", "Hako", "Tennant", "Columbus", "Wetrok", "Cleanfix", "Dyson", "Bosch", "Makita", "Festool", "Miele", "Vorwerk", "Sebo", "Stihl", "Vileda", "Zarges", "Hymer", "Krause", "iRobot", "Roborock", "Ecovacs", "Mercedes", "Volkswagen", "Ford", "Renault", "Citroën", "Peugeot"]
    /// Begriffe der Bilderkennung von Apple zu unseren Arten.
    private static let signs: [(String, String, Float)] = [("vacuum", "Staubsauger", 0.12), ("ladder", "Leiter", 0.2), ("minivan", "Fahrzeug", 0.3), ("van", "Fahrzeug", 0.35), ("truck", "Fahrzeug", 0.35), ("automobile", "Fahrzeug", 0.4), ("car", "Fahrzeug", 0.45)]

    static func look(_ image: UIImage) async -> Seen {
        guard let cg = image.cgImage else { return Seen() }
        let turn = CGImagePropertyOrientation(image.imageOrientation)
        return await Task.detached(priority: .userInitiated) {
            let what = VNClassifyImageRequest(), words = VNRecognizeTextRequest()
            words.recognitionLevel = .accurate; words.usesLanguageCorrection = false
            let hand = VNImageRequestHandler(cgImage: cg, orientation: turn)
            // Jede Frage für sich: scheitert die eine, zählt die andere trotzdem.
            try? hand.perform([words]); try? hand.perform([what])
            let text = (words.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ")
            let plain = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil)
            var seen = Seen()
            seen.brand = brands.first { plain.range(of: "\\b" + $0.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil) + "\\b", options: .regularExpression) != nil }
            let labels = (what.results ?? []).filter { $0.confidence > 0.1 }
            seen.kind = signs.first { s in labels.contains { l in l.confidence >= s.2 && l.identifier.lowercased().split(whereSeparator: { !$0.isLetter }).contains { $0.hasPrefix(s.0) } } }?.1
            // Steht die Art auf dem Typenschild, gilt sie.
            if let k = DeviceLook.kinds.first(where: { $0 != "Sonstiges" && $0 != "Leiter" && $0 != "Fahrzeug" && plain.lowercased().contains($0.lowercased()) }) { seen.kind = k }
            return seen
        }.value
    }
}

private extension CGImagePropertyOrientation {
    init(_ o: UIImage.Orientation) {
        switch o {
        case .up: self = .up
        case .down: self = .down
        case .left: self = .left
        case .right: self = .right
        case .upMirrored: self = .upMirrored
        case .downMirrored: self = .downMirrored
        case .leftMirrored: self = .leftMirrored
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}

/// Oben im Fenster „Neues Gerät": fotografieren, die Linie läuft über das Bild, dann steht das erkannte Gerät als 3D-Bild da und das Foto klein in der Ecke.
struct DeviceScanCard: View {
    @Binding var image: UIImage?
    let kind: String
    let name: String
    /// Foto eines Geräts, das es schon gibt.
    var saved: String? = nil
    let reading: Bool
    @State private var camera = false
    @State private var choosing = false
    @State private var item: PhotosPickerItem?
    @State private var sweep = false
    @Environment(\.accessibilityReduceMotion) private var calm

    private var known: Bool { DeviceLook.known(kind, name) }
    private var showsPhoto: Bool { image != nil && (reading || !known) }

    var body: some View {
        VStack(spacing: 10) {
            ZStack {
                if showsPhoto, let image {
                    Color.clear.overlay { Image(uiImage: image).resizable().scaledToFill() }
                        .overlay { if reading { scan } }
                        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous)).transition(.opacity)
                } else {
                    DeviceArt(kind: kind, name: name, photo: image == nil ? saved : nil).padding(.vertical, 8).id(DeviceLook.art(kind, name))
                        .transition(.scale(scale: 0.86).combined(with: .opacity))
                }
            }
            .frame(maxWidth: .infinity).frame(height: 214)
            .overlay(alignment: .topTrailing) {
                if let image, !showsPhoto {
                    Image(uiImage: image).resizable().scaledToFill().frame(width: 58, height: 58).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .shadow(color: .black.opacity(0.12), radius: 8, y: 3).transition(.scale.combined(with: .opacity)).accessibilityLabel(T("Dein Foto"))
                }
            }
            Menu {
                Button { camera = true } label: { Label(T("Foto aufnehmen"), systemImage: "camera") }
                Button { choosing = true } label: { Label(T("Aus Fotos wählen"), systemImage: "photo.on.rectangle") }
                if image != nil { Button(role: .destructive) { withAnimation(.schifta) { image = nil } } label: { Label(T("Bild entfernen"), systemImage: "trash") } }
            } label: {
                HStack(spacing: 10) {
                    Image(systemName: "viewfinder").font(.mark(16, .bold))
                    Text(reading ? T("Wird erkannt") : image == nil && saved == nil ? T("Gerät scannen") : T("Neu scannen")).font(Typo.strong)
                }
                .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
            }
            .buttonStyle(.plain).disabled(reading)
        }
        .padding(12).frame(maxWidth: .infinity).background(Palette.surface, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
        .animation(.schifta, value: reading).animation(.schifta, value: DeviceLook.art(kind, name))
        .photosPicker(isPresented: $choosing, selection: $item, matching: .images)
        .onChange(of: item) { _, i in
            guard let i else { return }
            Task {
                if let d = try? await i.loadTransferable(type: Data.self), let ui = UIImage(data: d) { withAnimation(.schifta) { image = ui } }
                item = nil
            }
        }
        .fullScreenCover(isPresented: $camera) { CameraView { ui, _ in if let ui { withAnimation(.schifta) { image = ui } } }.ignoresSafeArea() }
    }

    /// Eine helle Linie läuft über das Foto, solange gelesen wird.
    private var scan: some View {
        GeometryReader { g in
            LinearGradient(stops: [.init(color: Spark.blue.opacity(0), location: 0), .init(color: Spark.blue.opacity(0.22), location: 0.96), .init(color: Spark.blue.opacity(0.75), location: 0.965), .init(color: Spark.blue.opacity(0.75), location: 1)], startPoint: .top, endPoint: .bottom)
                .frame(height: 84).offset(y: calm ? g.size.height / 2 - 84 : sweep ? g.size.height - 40 : -84)
                .onAppear { guard !calm else { return }; withAnimation(.easeInOut(duration: 1.25).repeatForever(autoreverses: true)) { sweep = true } }
                .onDisappear { sweep = false }
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}
