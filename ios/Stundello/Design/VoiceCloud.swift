import SwiftUI

/// Die Wolke hinter Nello beim Sprechen (Stefan, 26.12.2026, 14:30, Anregung: orb-ui.com, MIT): eine Kugel aus ziehendem Licht, die mit
/// der Stimme größer und heller wird. Davor stehen immer Nellos eigene Punkte, sie bleibt an ihnen zu erkennen.
/// Zuhören ist hellblau, Nachdenken violett, Antworten türkis, Pause grau.
struct VoiceCloud: View {
    enum Mood { case listen, think, speak, rest }
    var size: CGFloat = 220
    var mood: Mood = .listen
    /// Lautstärke 0…1.
    var level: Double = 0
    @Environment(\.accessibilityReduceMotion) private var still

    private var tones: (deep: Color, mid: Color, light: Color) {
        switch mood {
        case .listen: return (Color(hex: 0x1F4E8F), Color(hex: 0x4F8FE8), Color(hex: 0xBFE0FF))
        case .think: return (Color(hex: 0x3B2F86), Color(hex: 0x7A63D1), Color(hex: 0xDCD2FF))
        case .speak: return (Color(hex: 0x14566B), Color(hex: 0x2FA3B5), Color(hex: 0xC4F3F1))
        case .rest: return (Color(hex: 0x28446F), Color(hex: 0x3F6FAE), Color(hex: 0xBECFE8))
        }
    }

    var body: some View {
        let tone = tones, push = min(1, max(0, level))
        TimelineView(.animation(minimumInterval: 1 / 30, paused: still)) { tl in
            let t = still ? 0 : tl.date.timeIntervalSinceReferenceDate * (mood == .think ? 1.5 : 1)
            ZStack {
                Circle().fill(LinearGradient(colors: [tone.mid, tone.deep], startPoint: .top, endPoint: .bottom))
                // Vier weiche Wolken auf eigenen Bahnen: nie zweimal dasselbe Bild.
                ForEach(0..<4, id: \.self) { i in
                    let k = Double(i), a = t * (0.32 + 0.09 * k) + k * 1.7
                    Ellipse().fill(i.isMultiple(of: 2) ? tone.light : tone.mid.mix(with: .white, by: 0.35))
                        .frame(width: size * (0.62 + 0.10 * sin(a * 0.7)), height: size * (0.40 + 0.08 * cos(a * 0.9)))
                        .rotationEffect(.radians(a * 0.5))
                        .offset(x: size * 0.27 * cos(a), y: size * 0.24 * sin(a * 1.2 + k))
                        .opacity(0.50 + 0.35 * push)
                }
                .blur(radius: size * 0.11)
                // Licht von oben links: aus der Fläche wird eine Kugel.
                Circle().fill(RadialGradient(colors: [.white.opacity(0.55), .white.opacity(0)], center: UnitPoint(x: 0.32, y: 0.2), startRadius: 0, endRadius: size * 0.42))
                Circle().fill(RadialGradient(colors: [.clear, tone.deep.opacity(0.42)], center: .center, startRadius: size * 0.30, endRadius: size * 0.5))
            }
            .frame(width: size, height: size).clipShape(Circle())
        }
        .background {
            Circle().fill(tone.mid.opacity(0.30 + 0.30 * push)).blur(radius: size * 0.14).scaleEffect(0.98 + 0.26 * push)
        }
        .scaleEffect(0.92 + 0.10 * push)
        .animation(.easeOut(duration: 0.14), value: push)
        .animation(.easeInOut(duration: 0.5), value: mood)
        .accessibilityHidden(true)
    }
}
