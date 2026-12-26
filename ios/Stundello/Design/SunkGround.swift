import SwiftUI

/// Grund der großen Kopfkarten: schlicht weiß mit der feinen Kante aller Karten. Kein Schatten, kein Verlauf, nichts eingelassen
/// (Stefan, 26.12.2026, 22:12: „nicht embedded, einfach weiß, ohne Schatten"). Schrift darauf ist immer `Palette.ink`.
/// `tone` bleibt für die Aufrufer stehen, färbt aber nichts mehr.
struct SunkGround: View {
    var tone: Color? = nil
    var radius: CGFloat = Metrics.cardRadius
    var body: some View { SunkFill(tone: tone, shape: RoundedRectangle(cornerRadius: radius, style: .continuous)) }
}

/// Dasselbe für andere Umrisse, z. B. die Tageskarte auf „Heute".
struct SunkFill<S: InsettableShape>: View {
    var tone: Color? = nil
    let shape: S
    var body: some View {
        shape.fill(Palette.surface).overlay { shape.strokeBorder(Palette.edge, lineWidth: 0.8) }.accessibilityHidden(true)
    }
}

extension Palette {
    /// Kleine Taste oder Marke auf einer Kopfkarte.
    static var wellKey: Color { ink.opacity(0.06) }
}
