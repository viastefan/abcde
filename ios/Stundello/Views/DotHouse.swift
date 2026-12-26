import SwiftUI

/// Welche Figur steht: Gebäude, Kalender, Aufgabenliste, Schlüssel oder Sprechblase.
enum DotForm: CaseIterable {
    case tower, home, shop, school, calendar, tasks, key, chat
    var image: String {
        switch self {
        case .tower, .home, .shop, .school: return "figur-haus"
        case .calendar: return "figur-kalender"
        case .tasks: return "figur-aufgaben"
        case .key: return "figur-schluessel"
        case .chat: return "figur-chat"
        }
    }
}

/// Die Figur in 3D auf ihrem Podest, wie das Haus beim Rundgang (Stefan, 26.12.2026, 09:57; vorher aus Punkten).
/// Fertig gerechnete Bilder für hell und dunkel aus `scripts/figuren`, darum sofort da und ohne Last für den Akku.
struct DotHouse: View {
    @Environment(\.accessibilityReduceMotion) private var still
    var size: CGFloat = 88
    var forms: [DotForm] = [.tower]
    var calm = false
    @State private var shown = false

    var body: some View {
        let on = shown || still || calm
        Image((forms.first ?? .tower).image).resizable().scaledToFit()
            .frame(width: size * 1.4, height: size * 1.4)
            .scaleEffect(on ? 1 : 0.9, anchor: .bottom)
            .opacity(on ? 1 : 0)
            .animation(.spring(response: 0.55, dampingFraction: 0.8), value: on)
            .onAppear { shown = true }
            .accessibilityHidden(true)
    }
}
