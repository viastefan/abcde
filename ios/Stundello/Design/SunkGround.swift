import SwiftUI

/// Weiße Fläche, in die Seite eingelassen statt daraufgelegt (Stefan, 26.12.2026, 20:55: „statt gefärbter Boxen weiß, embedded, überall,
/// auch der Profil-Container oben"). Oben ein weicher Schatten nach innen, unten eine Lichtkante, dazu nur ein Hauch der Farbe des Themas.
/// Schrift darauf ist immer `Palette.ink`, nie weiß. Ersetzt die Farbverläufe der großen Kopfkarten.
struct SunkGround: View {
    var tone: Color? = nil
    var radius: CGFloat = Metrics.cardRadius
    var body: some View { SunkFill(tone: tone, shape: RoundedRectangle(cornerRadius: radius, style: .continuous)) }
}

/// Dasselbe für andere Umrisse, z. B. die Tageskarte auf „Heute".
struct SunkFill<S: InsettableShape>: View {
    var tone: Color? = nil
    let shape: S
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let dark = scheme == .dark
        shape
            .fill(Color(light: 0xFCFCFD, dark: 0x0C1424)
                .shadow(.inner(color: .black.opacity(dark ? 0.55 : 0.13), radius: dark ? 7 : 5, x: 0, y: 3))
                .shadow(.inner(color: .white.opacity(dark ? 0.06 : 1), radius: 1, x: 0, y: -1.5)))
            .overlay { shape.fill(RadialGradient(colors: [(tone ?? PageTone.slate).opacity(dark ? 0.20 : 0.10), (tone ?? PageTone.slate).opacity(0)], center: UnitPoint(x: 0.96, y: 0.1), startRadius: 0, endRadius: 240)) }
            .overlay { shape.strokeBorder(LinearGradient(colors: [Color.black.opacity(dark ? 0.4 : 0.09), Color.black.opacity(dark ? 0.1 : 0.025)], startPoint: .top, endPoint: .bottom), lineWidth: 0.8) }
            .accessibilityHidden(true)
    }
}

extension Palette {
    /// Kleine Taste oder Marke auf einer eingelassenen Fläche.
    static var wellKey: Color { ink.opacity(0.07) }
}
