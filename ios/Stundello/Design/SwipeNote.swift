import SwiftUI

/// Nachricht auf „Heute" wischen (Stefan, 26.12.2026, 19:00): nach rechts immer das Gute (antworten, freigeben, genehmigen,
/// ansehen), nach links weg. Was beim Loslassen passiert, steht schon beim Ziehen auf der Fläche hinter der Karte.
/// Senkrecht scrollt die Seite weiter. Dieselben zwei Wege gibt es für VoiceOver als Aktionen.
struct SwipeNote<Card: View>: View {
    let good: String
    let goodSymbol: String
    let away: String
    /// Bleibt die Karte nach dem Wischen stehen (weil nur etwas aufgeht), federt sie zurück statt hinauszufliegen.
    let staysOnGood: Bool
    let onGood: () -> Void
    let onAway: () -> Void
    @ViewBuilder let card: () -> Card
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var x: CGFloat = 0
    @State private var armed = false
    @State private var flying = false
    @State private var dragged = false
    @GestureState private var held = false
    private let reach: CGFloat = 96

    var body: some View {
        card()
            // Ein Wisch ist kein Tipp: solange gezogen wird, löst die Karte darunter nichts aus.
            .allowsHitTesting(!dragged && !flying)
            .offset(x: x)
            .background { behind }
            .contentShape(Rectangle())
            .simultaneousGesture(swipe)
            .onChange(of: held) { _, now in
                guard !now else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) { if !held, !flying, x != 0 { back() } }
            }
            .sensoryFeedback(.impact(weight: .medium), trigger: armed) { _, now in now }
            .accessibilityAction(named: Text(good)) { onGood() }
            .accessibilityAction(named: Text(away)) { onAway() }
    }

    @ViewBuilder private var behind: some View {
        if x != 0 {
            let right = x > 0, on = min(1, abs(x) / reach)
            HStack(spacing: 8) {
                if !right { Spacer(minLength: 0) }
                Image(systemName: right ? goodSymbol : "trash.fill").font(.mark(16, .bold)).symbolEffect(.bounce, value: armed)
                Text(right ? good : away).font(.pt(15, .semibold)).lineLimit(1).fixedSize()
                if right { Spacer(minLength: 0) }
            }
            .foregroundStyle(right ? Palette.startGlyph : .white)
            .opacity(on).scaleEffect(armed ? 1 : 0.92, anchor: right ? .leading : .trailing)
            .padding(.horizontal, 20).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background((right ? Palette.action : Color(hex: 0xC62020)).opacity(armed ? 1 : 0.55 + 0.3 * on), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .animation(.easeOut(duration: 0.16), value: armed)
        }
    }

    private func back() {
        armed = false
        withAnimation(.spring(response: 0.4, dampingFraction: 0.78)) { x = 0 }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { dragged = false }
    }

    private var swipe: some Gesture {
        DragGesture(minimumDistance: 18)
            .updating($held) { _, on, _ in on = true }
            .onChanged { v in
                // Vom linken Rand öffnet sich das Menü, senkrecht scrollt die Seite.
                guard !flying, v.startLocation.x > 8, dragged || abs(v.translation.width) > abs(v.translation.height) * 1.4 else { return }
                dragged = true
                x = v.translation.width
                armed = abs(x) > reach
            }
            .onEnded { v in
                guard dragged, !flying else { return }
                let w = v.translation.width
                let far = abs(w) > reach || (abs(v.predictedEndTranslation.width) > 320 && abs(w) > 44 && (v.predictedEndTranslation.width > 0) == (w > 0))
                guard far else { back(); return }
                let right = w > 0
                if right, staysOnGood { back(); onGood(); return }
                flying = true
                withAnimation(calm ? nil : .easeOut(duration: 0.2)) { x = right ? 640 : -640 }
                DispatchQueue.main.asyncAfter(deadline: .now() + (calm ? 0 : 0.18)) {
                    if right { onGood() } else { onAway() }
                    var t = Transaction(); t.disablesAnimations = true
                    withTransaction(t) { x = 0; armed = false; flying = false; dragged = false }
                }
            }
    }
}
