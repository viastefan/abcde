import SwiftUI

/// Nello: die Kugel aus flüssigem Glas (`NelloOrb.swift`), überall in der App. Der Name stammt aus der Zeit der Punktkugel (bis
/// 26.12.2026). Beim Denken drehen sich zwei Lichtarme, beim Sprechen laufen Wellen nach außen, ein Tipp lässt sie einmal pulsen.
struct AvenIris: View {
    enum Mood { case idle, thinking, speaking, listening, searching, creating
        var orb: OrbMode {
            switch self {
            case .idle: .idle
            case .thinking: .thinking
            case .speaking: .speaking
            case .listening: .listening
            case .searching: .searching
            case .creating: .creating
            }
        }
    }

    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    var size: CGFloat = 120
    /// Aus der Zeit der Punkte, ohne Wirkung.
    var count: Int = 0
    var mood: Mood = .idle
    var morphs = false
    /// 0…1 von außen gesteuert (Hochziehen): die Kugel wächst mit dem Finger.
    var progress: Double? = nil
    var room: CGFloat = 1
    /// Lautstärke der Stimme (0…1): beim Sprechen schwingt sie mit ihr statt von selbst.
    var level: Double? = nil
    /// Zeitpunkt (`Date.timeIntervalSinceReferenceDate`), ab dem der gezeichnete Haken erscheint: dann macht die Kugel Platz,
    /// ein Haken steht nie in einem Kreis.
    var checkAt: Double? = nil
    var checkSize: CGFloat = 0
    @State private var kicks = 0
    @State private var on = false
    @State private var shown = false

    var body: some View {
        let p = progress.map { min(1, max(0, $0)) } ?? 1, gone = checkAt != nil
        ZStack {
            // Ruhiger Verlauf, bis die Kugel gezeichnet ist.
            Circle().fill(RadialGradient(colors: [Color(hex: 0x7FA6FF), Color(hex: 0x2756E6), Color(hex: 0x0B1530)], center: UnitPoint(x: 0.34, y: 0.28), startRadius: 0, endRadius: size * 0.72)).opacity(on ? 0 : 1)
            OrbView(mode: mood.orb, level: level, still: still, dark: scheme == .dark, size: size, kicks: kicks) { withAnimation(.easeOut(duration: 0.25)) { on = true } }
        }
        .frame(width: size, height: size)
        .scaleEffect((shown || still ? 1 : 0.7) * (0.3 + 0.7 * p) * (gone ? 0.4 : 1))
        .opacity((shown || still ? 1 : 0) * min(1, p * 1.6) * (gone ? 0 : 1))
        .animation(.spring(response: 0.5, dampingFraction: 0.75), value: shown)
        .animation(.easeIn(duration: 0.28), value: gone)
        .contentShape(Circle())
        .onTapGesture { kicks += 1; Haptics.firm() }
        .onAppear { shown = true }
        .accessibilityHidden(true)
    }
}
