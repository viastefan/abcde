import SwiftUI

// Farbe als Verlauf (Stefan, 26.12.2026, 13:14: „die Gradient-Box oben immer in der Farbe des Zeichens, auch die Zeichen selbst mit Verlauf
// statt flacher 2D-Farbe"). Alle farbigen Flächen der App kommen aus dieser Datei: die großen Karten oben, die Zeichen der Objekte und
// die kleinen Kacheln in Listen. Ohne `tone` ist es der Markenverlauf.

/// Farbton einer Seite, derselbe wie auf ihrer Kachel im Schnellzugriff.
enum PageTone {
    static let messages = Color(hex: 0x3F7EE7), money = Color(hex: 0x2C8C99), points = Color(hex: 0xCB3E8B), keys = Color(hex: 0xC58A2B)
    static let ai = Color(hex: 0x7A63D1), ideas = Color(hex: 0xD9622B), hours = Color(hex: 0x3F7EE7), contracts = Color(hex: 0x7A63D1), live = Color(hex: 0x2FA36B), slate = Color(hex: 0x5D7A98)
}

private let nightInk = Color(hex: 0x0A132A)

/// Der Verlauf der großen Karten: das Licht wandert ganz langsam, mit „Bewegung reduzieren" steht es.
struct DoneGlow: View {
    var tone: Color? = nil
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var on = false
    var body: some View {
        let light = tone.map { $0.mix(with: .white, by: 0.42) } ?? Color(hex: 0x7AC3FF)
        ZStack {
            LinearGradient(stops: tone.map { c in [.init(color: c.mix(with: nightInk, by: 0.80), location: 0), .init(color: c.mix(with: nightInk, by: 0.42), location: 0.5), .init(color: c.mix(with: nightInk, by: 0.06), location: 1)] }
                           ?? [.init(color: nightInk, location: 0), .init(color: Color(hex: 0x2C4A6E), location: 0.5), .init(color: Color(hex: 0x5D7A98), location: 1)],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
            GeometryReader { g in
                RadialGradient(colors: [light.opacity(0.5), light.opacity(0)], center: .center, startRadius: 0, endRadius: g.size.width * 0.42)
                    .frame(width: g.size.width * 0.84, height: g.size.width * 0.84)
                    .position(x: g.size.width * (on ? 0.95 : 0.45), y: g.size.height * (on ? 0.9 : 1.15))
            }
        }
        .onAppear {
            guard !still else { return }
            withAnimation(.easeInOut(duration: 7).repeatForever(autoreverses: true)) { on = true }
        }
        .accessibilityHidden(true)
    }
}

/// Derselbe Verlauf in der Farbe, die das Objekt trägt.
struct SiteGlow: View {
    let name: String?
    @ObservedObject private var store = SiteIconStore.shared
    var body: some View { DoneGlow(tone: (name ?? "").isEmpty ? nil : store.color(for: name ?? "")) }
}

/// Fläche eines Zeichens: von hell nach tief in einer Farbe, oben links ein weiches Licht, am Rand eine feine Kante.
struct ToneTile<Glyph: View>: View {
    let tone: Color
    var size: CGFloat = 44
    @ViewBuilder let glyph: Glyph
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.32, style: .continuous)
        ZStack {
            shape.fill(LinearGradient(colors: [tone.mix(with: .white, by: 0.30), tone, tone.mix(with: nightInk, by: 0.38)], startPoint: .topLeading, endPoint: .bottomTrailing))
            shape.fill(RadialGradient(colors: [.white.opacity(0.34), .white.opacity(0)], center: UnitPoint(x: 0.22, y: 0.1), startRadius: 0, endRadius: size * 0.75))
            shape.strokeBorder(LinearGradient(colors: [.white.opacity(0.42), .white.opacity(0.04)], startPoint: .top, endPoint: .bottom), lineWidth: max(0.7, size * 0.014))
            // Das Zeichen liegt in der Fläche: unten eine helle Kante, innen ein Schatten von oben.
            glyph.foregroundStyle(.white.opacity(0.30)).offset(y: max(0.7, size * 0.018))
            glyph.foregroundStyle(tone.mix(with: nightInk, by: 0.55).opacity(0.55)).offset(y: -max(0.5, size * 0.010))
            glyph.foregroundStyle(LinearGradient(colors: [.white.opacity(0.86), .white], startPoint: .top, endPoint: .bottom))
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// Zeichen aus dem Satz der App auf einer solchen Fläche, für Listen.
struct GlowIcon: View {
    /// Name ohne „i3d-", z. B. „chat".
    let name: String
    var tone: Color = PageTone.slate
    var size: CGFloat = 44
    var body: some View {
        ToneTile(tone: tone, size: size) { Image("gross-" + name).renderingMode(.template).resizable().scaledToFit().frame(width: size * 0.50, height: size * 0.50) }
    }
}

/// „Live" ist überall dasselbe Grün (Stefan, 26.12.2026, 13:15: „immer Apple-Grün, leicht pulsierend mit minimalem Hintergrund").
extension Palette { static let on = Color(light: 0x34C759, dark: 0x30D158) }

/// Der Live-Punkt: grün, dahinter ein ganz zarter Schein, der langsam atmet.
struct LiveDot: View {
    var size: CGFloat = 9
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var on = false
    var body: some View {
        Circle().fill(Palette.on).frame(width: size, height: size)
            .background {
                Circle().fill(Palette.on.opacity(0.32)).scaleEffect(on ? 2.1 : 1.15).opacity(on ? 0 : 1)
            }
            .onAppear { guard !still else { return }; withAnimation(.easeOut(duration: 1.9).repeatForever(autoreverses: false)) { on = true } }
            .accessibilityHidden(true)
    }
}

/// Weicher grüner Schein hinter einem Gesicht, solange die Person arbeitet. Kein Ring, keine Linie (Stefan, 26.12.2026, 12:52).
struct LiveHalo: View {
    var size: CGFloat
    var tone: Color = Palette.on
    var delay: Double = 0
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var on = false
    var body: some View {
        Circle().fill(RadialGradient(colors: [tone.opacity(0.62), tone.opacity(0.22), tone.opacity(0)], center: .center, startRadius: size * 0.34, endRadius: size * 0.86))
            .frame(width: size * 1.72, height: size * 1.72)
            .scaleEffect(on ? 1.06 : 0.92).opacity(on ? 1 : 0.62)
            .frame(width: size, height: size)
            .onAppear { guard !still else { return }; withAnimation(.easeInOut(duration: 2.2).delay(delay).repeatForever(autoreverses: true)) { on = true } }
            .allowsHitTesting(false).accessibilityHidden(true)
    }
}
