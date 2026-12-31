import CoreImage.CIFilterBuiltins
import SwiftUI

/// Archiv des eigenen Kontos: Kontonummer, Abrufcode, an und aus (`api/archiv`). Mit Nummer und Code lassen sich Stundenzettel und Unterlagen
/// auch ohne Anmeldung als PDF laden, immer auf dem neuesten Stand (Stefan, 26.12.2026, 23:50).
struct ArchiveState: Decodable, Equatable { var number: String; var on: Bool; var code: String?; var url: String?; var lastAt: String?; var opens: Int? }

/// Die eigene Karte wie ein echter Ausweis: vorn Bild, Name, Firma, Tarif und Kontonummer, hinten QR und Code. Ein Tipp dreht sie um.
/// Sie trägt die Farbe des Tarifs: Free grau, Plus blau, Ultra lebendig (Stefan, 31.12.2026, 11:15: „je nach Tarif färben").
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
    /// Schrift und Tasten auf der Farbe des Tarifs.
    private var ink: Color { PlanGround.ink(tarif) }
    private var soft: Color { PlanGround.soft(tarif) }
    private var paid: Bool { PlanGround.paid(tarif) }
    private var keyGround: Color { paid ? .white.opacity(0.22) : Color(light: 0xFFFFFF, dark: 0x3A3F47).opacity(0.7) }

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
                if flip { Haptics.firm(); if turned, archive == nil { Task { await fetch(loud: true) } } }
            })
        .task { await fetch() }
        .alert(T("Neuer Code?"), isPresented: $asking) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Neuer Code")) { act("new") }
        } message: { Text(T("Der bisherige Code und QR öffnen dein Archiv dann nicht mehr.")) }
    }

    private func flip() {
        Haptics.firm()
        withAnimation(still ? .easeInOut(duration: 0.2) : .spring(response: 0.7, dampingFraction: 0.78)) { turned.toggle() }
        // Kam der Stand vorhin nicht an, jetzt noch einmal: „Einschalten" bliebe sonst grau, ohne zu sagen warum.
        if turned, archive == nil { Task { await fetch(loud: true) } }
    }

    private func fetch(loud: Bool = false) async {
        do {
            let a: ArchiveState = try await state.api.get("api/archiv")
            withAnimation(.schifta) { archive = a }
        } catch {
            if loud { let text = state.handle(error); if !text.isEmpty { state.notice = text } }
        }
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
                    Avatar(name: name, size: 92, email: state.me?.email, opens: false, live: false)
                        .shadow(color: Color(hex: 0x1F7AF0).opacity(0.18), radius: 12, y: 6)
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Profilfoto ändern"))
                Spacer(minLength: 0)
                if let tarif { TarifTag(tarif: tarif, onCard: true) }
            }
            Spacer(minLength: 10)
            HStack(alignment: .bottom, spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(name).font(.pt(25, .bold)).tracking(-0.8).foregroundStyle(ink).minimumScaleFactor(0.65)
                    Text([role, company].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).foregroundStyle(soft).minimumScaleFactor(0.8)
                    Text(archive?.number ?? "000 000 000").font(.system(size: 15, weight: .semibold, design: .monospaced)).foregroundStyle(ink.opacity(0.75))
                        .redacted(reason: archive == nil ? .placeholder : []).padding(.top, 7).accessibilityLabel(T("Kontonummer") + " " + (archive?.number ?? ""))
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                // Die Mini-Taste zum Archiv: ein Tipp dreht die Karte um.
                Button { flip() } label: {
                    Image(systemName: "qrcode").font(.mark(24, .medium)).foregroundStyle(ink)
                        .frame(width: 50, height: 50).background(keyGround, in: RoundedRectangle(cornerRadius: 17, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Archiv-Code zeigen"))
            }
        }
        .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { PlanGround(tarif: tarif) }
        .clipShape(Self.shape).overlay { edge }
    }

    // MARK: Hinten

    private var back: some View {
        HStack(alignment: .center, spacing: 18) {
            ZStack {
                RoundedRectangle(cornerRadius: 24, style: .continuous).fill(.white)
                if let u = archive?.url, AppConfig.qrArt, QRArt.grid(u) != nil {
                    QRArt(text: u).padding(12).transition(.opacity.combined(with: .scale(scale: 0.9)))
                } else if let u = archive?.url, let img = Self.qr(u) {
                    Image(uiImage: img).interpolation(.none).resizable().scaledToFit().padding(13).transition(.opacity.combined(with: .scale(scale: 0.9)))
                } else {
                    Image(systemName: "lock.fill").font(.mark(30, .medium)).foregroundStyle(Color(hex: 0xB6BCC5))
                }
            }
            .frame(width: 146, height: 146)
            .accessibilityElement(children: .ignore).accessibilityLabel(archive?.on == true ? T("QR-Code zum Archiv") : T("Archiv ist aus"))
            VStack(alignment: .leading, spacing: 0) {
                Text(T("Archiv")).font(.pt(20, .bold)).tracking(-0.5).foregroundStyle(ink)
                if let a = archive, a.on, let code = a.code {
                    Text(a.number).font(.system(size: 15, weight: .semibold, design: .monospaced)).foregroundStyle(ink).padding(.top, 5)
                    Text(code.count > 10 ? String(code.prefix(9)) + "\n" + String(code.dropFirst(10)) : code).font(.system(size: 15, weight: .semibold, design: .monospaced)).foregroundStyle(soft).lineLimit(2).padding(.top, 2)
                        .contextMenu { Button { UIPasteboard.general.string = code; Haptics.notify(.success) } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") } }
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
                    Text(T("Stundenzettel und Unterlagen als PDF laden, ganz ohne Anmeldung.")).font(.pt(15, .medium)).foregroundStyle(soft).fixedSize(horizontal: false, vertical: true).padding(.top, 4)
                    Spacer(minLength: 8)
                    Button { act("on") } label: {
                        Group { if busy { ProgressView().tint(paid ? Color(hex: 0x1557B0) : Palette.startGlyph) } else { Text(T("Einschalten")).font(.pt(15, .semibold)) } }
                            .foregroundStyle(paid ? Color(hex: 0x1557B0) : Palette.startGlyph).padding(.horizontal, 18).frame(height: 40).background(paid ? Color.white : Palette.calm, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(archive == nil || busy)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: 158, alignment: .topLeading)
        }
        .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { PlanGround(tarif: tarif) }
        .clipShape(Self.shape).overlay { edge }
        .overlay(alignment: .topTrailing) {
            Button { flip() } label: { Image(systemName: "arrow.uturn.backward").font(.mark(15, .semibold)).foregroundStyle(ink).frame(width: 44, height: 44).contentShape(Rectangle()) }
                .buttonStyle(PressStyle()).padding(6).accessibilityLabel(T("Karte umdrehen"))
        }
    }

    private var edge: some View { Self.shape.strokeBorder(LinearGradient(colors: [.white.opacity(paid ? 0.28 : 0.95), Palette.ink.opacity(paid ? 0 : 0.05)], startPoint: .top, endPoint: .bottom), lineWidth: 1) }

    private func face(_ symbol: String) -> some View {
        Image(systemName: symbol).font(.mark(15, .semibold)).foregroundStyle(ink).frame(width: 40, height: 40).background(keyGround, in: Circle()).contentShape(Circle()).contentTransition(.symbolEffect(.replace))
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
        // Mit gewählter Farbwelt: Wellen wie die ruhigen Flächen der Website (Stefan, 30.12.2026, 20:03). Ohne: das wandernde Licht.
        if let look { WaveGround(look: look, strong: strong) } else { mesh }
    }

    private var mesh: some View {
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
        case .himmel: return (0x7DC1FC, 0x1F7AF0, 0xF1DBAE)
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

/// Weiche, gefüllte Wellen in den drei Tönen der Farbwelt. Jede Farbwelt hat ihre eigene Wellenform; sie wandern langsam.
/// Flächen, keine Linien.
struct WaveGround: View {
    let look: CardLook
    var strong = true
    /// Für die kleinen Vorschauen: steht still.
    var moving = true
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 24, paused: still || !moving)) { c in
            let t = moving && !still ? c.date.timeIntervalSinceReferenceDate : 0
            Canvas { ctx, size in draw(&ctx, size, t) }
        }
        .accessibilityHidden(true)
    }

    private func draw(_ ctx: inout GraphicsContext, _ size: CGSize, _ t: Double) {
        let dark = scheme == .dark, f = strong ? 1.0 : 0.6
        let base: Color = dark ? Color(hex: 0x15181C) : .white
        let sky = Color(hex: look.hues.0), deep = Color(hex: look.hues.1), sand = Color(hex: look.hues.2)
        let w = size.width, h = size.height
        ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .linearGradient(
            Gradient(colors: [base.mix(with: sky, by: (dark ? 0.16 : 0.20) * f), base.mix(with: sand, by: (dark ? 0.08 : 0.26) * f)]),
            startPoint: .zero, endPoint: CGPoint(x: w, y: h)))
        let tones: [Color] = [
            base.mix(with: sky, by: (dark ? 0.26 : 0.34) * f), base.mix(with: deep, by: (dark ? 0.30 : 0.36) * f),
            base.mix(with: sand, by: (dark ? 0.14 : 0.40) * f), base.mix(with: deep, by: (dark ? 0.42 : 0.52) * f),
        ]
        let form = look.form
        for i in 0..<4 {
            let n = Double(i)
            var path = Path()
            if form.arcs {
                // Bögen aus einer Ecke, die leise atmen.
                let r = (form.level + n * form.step) * Double(max(w, h)) * (1 + 0.025 * sin(t * 0.5 + n))
                path.addEllipse(in: CGRect(x: w - r, y: h - r * 0.9, width: r * 2, height: r * 1.8))
                ctx.fill(path, with: .color(tones[3 - i].opacity(0.55)))
                continue
            }
            let level = form.level + n * form.step, amp = form.amp * (1 - n * 0.12), phase = n * form.shift + t * form.speed * (i % 2 == 0 ? 1 : -0.7)
            path.move(to: CGPoint(x: 0, y: h))
            var x = 0.0
            while x <= Double(w) + 4 {
                let u = x / Double(max(w, 1))
                let y = Double(h) * (level + form.tilt * (u - 0.5)) + Double(h) * amp * (sin(u * .pi * 2 * form.freq + phase) + 0.35 * sin(u * .pi * 2 * form.freq * 2.3 + phase * 1.6))
                path.addLine(to: CGPoint(x: x, y: y))
                x += 4
            }
            path.addLine(to: CGPoint(x: w, y: h))
            path.closeSubpath()
            ctx.fill(path, with: .color(tones[i].opacity(0.82)))
        }
    }
}

/// Eine Wellenform: wie hoch, wie weit, wie schräg.
struct WaveForm {
    var level = 0.34, step = 0.17, amp = 0.07, freq = 1.0, tilt = 0.0, shift = 1.3, speed = 0.22
    var arcs = false
}

extension CardLook {
    /// Jede Farbwelt hat ihre eigene Wellenform.
    var form: WaveForm {
        switch self {
        case .himmel: return WaveForm()
        case .lagune: return WaveForm(level: 0.42, step: 0.14, amp: 0.035, freq: 2.2, shift: 0.9, speed: 0.3)
        case .flieder: return WaveForm(level: 0.30, step: 0.16, arcs: true)
        case .koralle: return WaveForm(level: 0.36, step: 0.16, amp: 0.12, freq: 0.6, shift: 2.1, speed: 0.16)
        case .wiese: return WaveForm(level: 0.46, step: 0.13, amp: 0.06, freq: 1.5, shift: 2.6, speed: 0.2)
        case .abend: return WaveForm(level: 0.30, step: 0.18, amp: 0.05, freq: 0.9, tilt: 0.42, shift: 1.1, speed: 0.24)
        }
    }
}

/// Sechs kleine Karten unter der Karte, jede mit ihren Wellen: ein Tipp, und die Karte wechselt (statt der Farbpunkte,
/// Stefan, 30.12.2026, 20:03).
struct CardLookRow: View {
    @EnvironmentObject private var state: AppState
    let name: String
    @AppStorage("karte-farbe") private var lookName = ""
    private var chosen: CardLook { CardLook(rawValue: lookName) ?? CardLook.from(name) }
    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                ForEach(CardLook.allCases) { l in
                    Button { Haptics.tap(); withAnimation(.schifta) { lookName = l.rawValue }; save(l) } label: {
                        WaveGround(look: l, moving: false)
                            .frame(height: 44).frame(maxWidth: .infinity)
                            .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                            .scaleEffect(chosen == l ? 1 : 0.84).opacity(chosen == l ? 1 : 0.62)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(l.title).accessibilityAddTraits(chosen == l ? .isSelected : [])
                }
            }
            Text(chosen.title).font(Typo.small).foregroundStyle(Palette.soft).frame(maxWidth: .infinity).contentTransition(.opacity)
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
