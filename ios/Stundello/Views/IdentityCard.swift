import CoreImage.CIFilterBuiltins
import SwiftUI

/// Archiv des eigenen Kontos: Kontonummer, Abrufcode, an und aus (`api/archiv`). Mit Nummer und Code lassen sich Stundenzettel und Unterlagen
/// auch ohne Anmeldung als PDF laden, immer auf dem neuesten Stand (Stefan, 26.12.2026, 23:50).
struct ArchiveState: Decodable, Equatable { var number: String; var on: Bool; var code: String?; var url: String?; var lastAt: String?; var opens: Int? }

/// Die eigene Karte wie ein echter Ausweis: vorn Bild, Name, Firma, Tarif und Kontonummer, hinten QR und Code. Ein Tipp dreht sie um.
/// Himmelblaues Licht zieht langsam über die Fläche, bei Ultra kräftiger.
struct IdentityCard: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.accessibilityReduceMotion) private var still
    let name: String
    let role: String
    let company: String
    let tarif: String?
    let onFace: () -> Void
    @State private var archive: ArchiveState?
    @State private var turned = false
    @State private var busy = false
    @State private var asking = false
    @State private var copied = false
    @State private var pull = CGSize.zero

    private static let shape = RoundedRectangle(cornerRadius: 30, style: .continuous)
    @AppStorage("karte-farbe") private var lookName = ""
    /// Ohne eigene Wahl bekommt jede Person ihre Farbwelt aus dem Namen: so sieht nicht jede Karte gleich aus.
    private var look: CardLook { CardLook(rawValue: lookName) ?? CardLook.from(name) }
    private var ultra: Bool { tarif == "ultra" }

    var body: some View {
        ZStack {
            front.opacity(turned ? 0 : 1).accessibilityHidden(turned)
            back.rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0)).opacity(turned ? 1 : 0).accessibilityHidden(!turned)
        }
        .frame(maxWidth: .infinity).frame(height: 232)
        .rotation3DEffect(.degrees(turned ? 180 : 0), axis: (x: 0, y: 1, z: 0), perspective: 0.45)
        // Mit dem Finger kippt sie leicht mit, wie eine Karte in der Hand.
        .rotation3DEffect(.degrees(Double(pull.width) / 14), axis: (x: 0, y: 1, z: 0), perspective: 0.5)
        .simultaneousGesture(DragGesture(minimumDistance: 14)
            .onChanged { v in guard !still, abs(v.translation.width) > abs(v.translation.height) else { return }; pull = CGSize(width: max(-120, min(120, v.translation.width)), height: 0) }
            .onEnded { v in
                let flip = abs(v.translation.width) > 90 && abs(v.translation.width) > abs(v.translation.height)
                withAnimation(.spring(response: 0.6, dampingFraction: 0.72)) { pull = .zero; if flip { turned.toggle() } }
                if flip { Haptics.firm() }
            })
        .task { if let a: ArchiveState = try? await state.api.get("api/archiv") { withAnimation(.schifta) { archive = a } } }
        .alert(T("Neuer Code?"), isPresented: $asking) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Neuer Code")) { act("new") }
        } message: { Text(T("Der bisherige Code und QR öffnen dein Archiv dann nicht mehr.")) }
    }

    private func flip() {
        Haptics.firm()
        withAnimation(still ? .easeInOut(duration: 0.2) : .spring(response: 0.7, dampingFraction: 0.78)) { turned.toggle() }
    }

    private func act(_ action: String) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                let a: ArchiveState = try await state.api.request("POST", "api/archiv", body: ["action": action])
                Haptics.notify(.success)
                withAnimation(.spring(response: 0.5, dampingFraction: 0.8)) { archive = a }
            } catch { state.notice = state.handle(error) }
        }
    }

    // MARK: Vorn

    private var front: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 16) {
                Button { Haptics.tap(); onFace() } label: {
                    Avatar(name: name, size: 92, email: state.me?.email, live: false)
                        .overlay { Circle().strokeBorder(.white.opacity(0.9), lineWidth: 3) }
                        .shadow(color: Color(hex: 0x4B9BF0).opacity(0.18), radius: 12, y: 6)
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Profilfoto ändern"))
                Spacer(minLength: 0)
                if let tarif { TarifTag(tarif: tarif) }
            }
            Spacer(minLength: 10)
            HStack(alignment: .bottom, spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(name).font(.pt(25, .bold)).tracking(-0.8).foregroundStyle(Palette.ink).minimumScaleFactor(0.65)
                    Text([role, company].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).minimumScaleFactor(0.8)
                    Text(archive?.number ?? "000 000 000").font(.system(size: 15, weight: .semibold, design: .monospaced)).foregroundStyle(Palette.ink.opacity(0.62))
                        .redacted(reason: archive == nil ? .placeholder : []).padding(.top, 7).accessibilityLabel(T("Kontonummer") + " " + (archive?.number ?? ""))
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                // Die Mini-Taste zum Archiv: ein Tipp dreht die Karte um.
                Button { flip() } label: {
                    Image(systemName: "qrcode").font(.mark(24, .medium)).foregroundStyle(Palette.ink)
                        .frame(width: 50, height: 50).background(Color(light: 0xFFFFFF, dark: 0x3A3F47).opacity(0.6), in: RoundedRectangle(cornerRadius: 17, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Archiv-Code zeigen"))
            }
        }
        .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { SkyLight(strong: ultra || look != .himmel, look: look) }
        .clipShape(Self.shape).overlay { edge }
    }

    // MARK: Hinten

    private var back: some View {
        HStack(alignment: .center, spacing: 18) {
            ZStack {
                RoundedRectangle(cornerRadius: 24, style: .continuous).fill(.white)
                if let u = archive?.url, let img = Self.qr(u) {
                    Image(uiImage: img).interpolation(.none).resizable().scaledToFit().padding(13).transition(.opacity.combined(with: .scale(scale: 0.9)))
                } else {
                    Image(systemName: "lock.fill").font(.mark(30, .medium)).foregroundStyle(Color(hex: 0xB6BCC5))
                }
            }
            .frame(width: 146, height: 146)
            .accessibilityElement(children: .ignore).accessibilityLabel(archive?.on == true ? T("QR-Code zum Archiv") : T("Archiv ist aus"))
            VStack(alignment: .leading, spacing: 0) {
                Text(T("Archiv")).font(.pt(20, .bold)).tracking(-0.5).foregroundStyle(Palette.ink)
                if let a = archive, a.on, let code = a.code {
                    Text(a.number).font(.system(size: 15, weight: .semibold, design: .monospaced)).foregroundStyle(Palette.ink).padding(.top, 5)
                    Text(code.count > 10 ? String(code.prefix(9)) + "\n" + String(code.dropFirst(10)) : code).font(.system(size: 15, weight: .semibold, design: .monospaced)).foregroundStyle(Palette.soft).lineLimit(2).padding(.top, 2).textSelection(.enabled)
                    Spacer(minLength: 8)
                    HStack(spacing: 8) {
                        small(copied ? "checkmark" : "doc.on.doc", T("Kopieren")) {
                            UIPasteboard.general.setItems([[UIPasteboard.typeAutomatic: a.number + "\n" + code]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(180)])
                            Haptics.notify(.success)
                            withAnimation(.schifta) { copied = true }
                            Task { try? await Task.sleep(for: .seconds(1.6)); withAnimation(.schifta) { copied = false } }
                        }
                        if let u = a.url.flatMap(URL.init(string:)) { ShareLink(item: u) { face("square.and.arrow.up") }.buttonStyle(PressStyle()).accessibilityLabel(T("Teilen")) }
                        Menu {
                            Button { asking = true } label: { Label(T("Neuer Code"), systemImage: "arrow.triangle.2.circlepath") }
                            Button(role: .destructive) { act("off") } label: { Label(T("Abruf ausschalten"), systemImage: "lock") }
                        } label: { face("ellipsis") }.accessibilityLabel(T("Mehr"))
                    }
                } else {
                    Text(T("Stundenzettel und Unterlagen als PDF laden, ganz ohne Anmeldung.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).padding(.top, 4)
                    Spacer(minLength: 8)
                    Button { act("on") } label: {
                        Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Text(T("Einschalten")).font(.pt(15, .semibold)) } }
                            .foregroundStyle(Palette.startGlyph).padding(.horizontal, 18).frame(height: 40).background(Palette.calm, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(archive == nil || busy)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: 158, alignment: .topLeading)
        }
        .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { SkyLight(strong: ultra || look != .himmel, look: look) }
        .clipShape(Self.shape).overlay { edge }
        .overlay(alignment: .topTrailing) {
            Button { flip() } label: { Image(systemName: "arrow.uturn.backward").font(.mark(15, .semibold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).contentShape(Rectangle()) }
                .buttonStyle(PressStyle()).padding(6).accessibilityLabel(T("Karte umdrehen"))
        }
    }

    private var edge: some View { Self.shape.strokeBorder(LinearGradient(colors: [.white.opacity(0.95), Palette.ink.opacity(0.05)], startPoint: .top, endPoint: .bottom), lineWidth: 1) }

    private func face(_ symbol: String) -> some View {
        Image(systemName: symbol).font(.mark(15, .semibold)).foregroundStyle(Palette.ink).frame(width: 40, height: 40).background(Color(light: 0xFFFFFF, dark: 0x3A3F47).opacity(0.6), in: Circle()).contentShape(Circle()).contentTransition(.symbolEffect(.replace))
    }
    private func small(_ symbol: String, _ title: String, _ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: { face(symbol) }.buttonStyle(PressStyle()).accessibilityLabel(title)
    }

    private static func qr(_ text: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8); f.correctionLevel = "M"
        guard let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 8, y: 8)), let cg = CIContext().createCGImage(out, from: out.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// Himmelblaues Licht auf Weiß mit einem Hauch Sand, das langsam wandert: der Grund der Karte und von allem, was zu Ultra gehört.
struct SkyLight: View {
    var strong = true
    /// Farbwelt der Karte (Stefan, 30.12.2026, 05:09: „krasse Gradienten mit anderen Farben, kann man auswählen"). nil = Himmel.
    var look: CardLook? = nil
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 24, paused: still)) { c in
            let t = c.date.timeIntervalSinceReferenceDate, k = Float(0.5 + 0.5 * sin(t * 0.42)), j = Float(0.5 + 0.5 * cos(t * 0.31))
            let dark = scheme == .dark, f = strong ? 1.0 : 0.55
            let base: Color = dark ? Color(hex: 0x15181C) : .white, w = look ?? .himmel, sky = Color(hex: w.hues.0), deep = Color(hex: w.hues.1), sand = Color(hex: w.hues.2)
            let a: Color = base.mix(with: sky, by: (dark ? 0.30 : 0.34) * f)
            let b: Color = base.mix(with: deep, by: (dark ? 0.42 : 0.52) * f)
            let d: Color = base.mix(with: sand, by: (dark ? 0.10 : 0.34) * f)
            let e: Color = base.mix(with: sky, by: 0.12 * f), g: Color = base.mix(with: sky, by: 0.22 * f)
            let p1 = SIMD2<Float>(0.45 + 0.14 * k, 0), p2 = SIMD2<Float>(0, 0.42 + 0.16 * j), p3 = SIMD2<Float>(0.4 + 0.22 * j, 0.4 + 0.2 * k)
            let p4 = SIMD2<Float>(1, 0.36 + 0.22 * k), p5 = SIMD2<Float>(0.42 + 0.2 * k, 1)
            MeshGradient(width: 3, height: 3, points: [SIMD2<Float>(0, 0), p1, SIMD2<Float>(1, 0), p2, p3, p4, SIMD2<Float>(0, 1), p5, SIMD2<Float>(1, 1)],
                         colors: [base, a, b, base, e, a, base, d, g])
        }
        .accessibilityHidden(true)
    }
}


/// Die Farbwelten der Karte. Jede hat drei Töne: hell, kräftig, warm.
enum CardLook: String, CaseIterable, Identifiable {
    case himmel, lagune, flieder, koralle, wiese, abend
    var id: String { rawValue }
    var hues: (UInt32, UInt32, UInt32) {
        switch self {
        case .himmel: return (0x7DC1FC, 0x4B9BF0, 0xF1DBAE)
        case .lagune: return (0x6FE0D2, 0x2BB7C4, 0xBFE8A8)
        case .flieder: return (0xC3A8FF, 0x8B6CF2, 0xFFC2DD)
        case .koralle: return (0xFFB199, 0xFF7A6B, 0xFFE0A3)
        case .wiese: return (0xA8E6A1, 0x4FBF7A, 0xF3E9A6)
        case .abend: return (0xFFA8C8, 0xF0689B, 0xA9B8FF)
        }
    }
    var title: String {
        switch self {
        case .himmel: return T("Himmel"); case .lagune: return T("Lagune"); case .flieder: return T("Flieder")
        case .koralle: return T("Koralle"); case .wiese: return T("Wiese"); case .abend: return T("Abend")
        }
    }
    static func from(_ name: String) -> CardLook {
        let n = name.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF }
        return allCases[n % allCases.count]
    }
}

/// Sechs Farbpunkte unter der Karte: ein Tipp, und die Karte wechselt ihre Farbwelt.
struct CardLookRow: View {
    @EnvironmentObject private var state: AppState
    let name: String
    @AppStorage("karte-farbe") private var lookName = ""
    private var chosen: CardLook { CardLook(rawValue: lookName) ?? CardLook.from(name) }
    var body: some View {
        HStack(spacing: 0) {
            ForEach(CardLook.allCases) { l in
                Button { Haptics.tap(); withAnimation(.schifta) { lookName = l.rawValue }; save(l) } label: {
                    Circle().fill(LinearGradient(colors: [Color(hex: l.hues.0), Color(hex: l.hues.1), Color(hex: l.hues.2)], startPoint: .topLeading, endPoint: .bottomTrailing))
                        .frame(width: 30, height: 30)
                        .overlay { Circle().strokeBorder(Palette.ink.opacity(chosen == l ? 0.85 : 0), lineWidth: 2).padding(-4) }
                        .frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(l.title).accessibilityAddTraits(chosen == l ? .isSelected : [])
            }
        }
    }

    /// Am Server speichern, damit die anderen dieselbe Farbe sehen.
    private func save(_ look: CardLook) {
        Task {
            do { _ = try await state.api.raw("PATCH", "api/profile", body: ["cardLook": look.rawValue]) }
            catch { state.notice = state.handle(error) }
        }
    }
}
