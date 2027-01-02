import SwiftUI

/// Nello: die blaue Seide von der Website (`NelloOrb.swift`), überall in der App und in jeder Größe frei gefaltet (02.01.2027). Der Name
/// stammt aus der Zeit der Punktkugel (bis 26.12.2026). Denken faltet schneller, Zuhören schlägt Wellen, ein Tipp lässt sie einmal pulsen.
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
    /// Ab diesem Zeitpunkt zerfließt die Kugel zum Haken (NelloOrb.swift, `morph`); ein Haken steht nie in einem Kreis.
    var checkAt: Double? = nil
    @State private var kicks = 0
    @State private var on = false
    @State private var shown = false

    var body: some View {
        let p = progress.map { min(1, max(0, $0)) } ?? 1
        ZStack {
            // Ruhiger Verlauf, bis die Kugel gezeichnet ist.
            Circle().fill(RadialGradient(colors: [Color(hex: 0x1F7AF0), Color(hex: 0x1F7AF0).opacity(0)], center: .center, startRadius: size * 0.1, endRadius: size * 0.5)).opacity(on ? 0 : 1)
            OrbView(mode: mood.orb, level: level, still: still, dark: scheme == .dark, size: size, kicks: kicks, done: checkAt != nil) { withAnimation(.easeOut(duration: 0.25)) { on = true } }
        }
        .frame(width: size, height: size)
        .scaleEffect((shown || still ? 1 : 0.7) * (0.3 + 0.7 * p))
        .opacity((shown || still ? 1 : 0) * min(1, p * 1.6))
        .animation(.spring(response: 0.5, dampingFraction: 0.75), value: shown)
        .contentShape(Circle())
        .onTapGesture { kicks += 1; Haptics.firm() }
        .onAppear { shown = true }
        .accessibilityHidden(true)
    }
}
