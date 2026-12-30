import SwiftUI

/// Kartenstapel: die oberste Karte wischt man nach rechts oder links, die nächsten rücken nach. Drei sind zu sehen.
/// Die Aktion löst erst aus, wenn die Karte weit genug gezogen oder kräftig geworfen wurde, sonst federt sie zurück.
struct SwipeDeck<Item: Identifiable, Face: View>: View {
    let items: [Item]
    let right: String
    let left: String
    let onRight: (Item) -> Void
    /// Links öffnet nur etwas: die Karte bleibt im Stapel.
    let onLeft: (Item) -> Void
    /// Rechts fragt erst nach: die Karte federt zurück und bleibt, bis die Antwort da ist.
    var asksRight = false
    @ViewBuilder let card: (Item) -> Face
    @State private var drag: CGSize = .zero
    @State private var armed = false
    @State private var flying = false
    /// Bricht das System die Geste ab, kommt kein `onEnded`: dann federt die Karte hierüber zurück.
    @GestureState private var held = false
    private let reach: CGFloat = 120

    init(items: [Item], right: String, left: String, asksRight: Bool = false, onRight: @escaping (Item) -> Void, onLeft: @escaping (Item) -> Void, @ViewBuilder card: @escaping (Item) -> Face) {
        self.items = items; self.right = right; self.left = left; self.asksRight = asksRight; self.onRight = onRight; self.onLeft = onLeft; self.card = card
    }

    var body: some View {
        let shown = Array(items.prefix(3).enumerated())
        ZStack(alignment: .top) {
            ForEach(shown.reversed(), id: \.element.id) { i, item in
                let pull = min(1, abs(drag.width) / 220), depth = i == 0 ? 0 : max(0, Double(i) - pull)
                card(item)
                    .overlay(alignment: drag.width > 0 ? .topLeading : .topTrailing) { if i == 0 { mark } }
                    // Die Karten dahinter sind etwas dunkler, im Dunkeln etwas heller: so bleibt der Stapel zu erkennen.
                    .overlay { RoundedRectangle(cornerRadius: 32, style: .continuous).fill(Color(light: 0x141414, dark: 0xFFFFFF).opacity(0.045 * depth)).allowsHitTesting(false) }
                    .scaleEffect(1 - 0.05 * depth, anchor: .bottom)
                    .offset(y: 13 * depth)
                    .offset(x: i == 0 ? drag.width : 0, y: i == 0 ? drag.height * 0.25 : 0)
                    .rotationEffect(.degrees(i == 0 ? Double(drag.width) / 24 : 0), anchor: .bottom)
                    .opacity(depth > 2 ? 0 : 1)
                    .shadow(color: .black.opacity(i == 0 ? 0.08 * pull : 0), radius: 22, y: 10)
                    .allowsHitTesting(i == 0 && !flying)
                    .accessibilityHidden(i != 0)
                    .accessibilityAction(named: Text(right)) { onRight(item) }
                    .accessibilityAction(named: Text(left)) { onLeft(item) }
                    .simultaneousGesture(i == 0 ? swipe(item) : nil)
                    .transition(.asymmetric(insertion: .opacity, removal: .identity))
            }
        }
        .padding(.bottom, 26)
        .onChange(of: held) { _, now in
            guard !now else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) {
                guard !held, !flying, drag != .zero else { return }
                armed = false
                withAnimation(.spring(response: 0.42, dampingFraction: 0.72)) { drag = .zero }
            }
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: armed) { _, now in now }
    }

    /// Was beim Loslassen passiert, steht schon während des Ziehens auf der Karte.
    private var mark: some View {
        let on = min(1, Double(abs(drag.width) / reach))
        return Text(drag.width > 0 ? right : left).font(.pt(17, .heavy)).foregroundStyle(Color(hex: 0x141414))
            .padding(.horizontal, 18).frame(height: 44).background(.white, in: Capsule())
            .scaleEffect(0.85 + 0.15 * on).opacity(on).padding(18)
    }

    private func swipe(_ item: Item) -> some Gesture {
        DragGesture(minimumDistance: 18)
            .updating($held) { _, on, _ in on = true }
            .onChanged { v in
                // Senkrecht scrollt die Seite.
                guard abs(v.translation.width) > abs(v.translation.height) * 0.8 || drag != .zero else { return }
                drag = v.translation
                armed = abs(v.translation.width) > reach
            }
            .onEnded { v in
                let far = abs(v.translation.width) > reach || (abs(v.predictedEndTranslation.width) > 360 && abs(v.translation.width) > 50)
                armed = false
                guard far, drag != .zero else { withAnimation(.spring(response: 0.42, dampingFraction: 0.72)) { drag = .zero }; return }
                if v.translation.width < 0 {
                    withAnimation(.spring(response: 0.42, dampingFraction: 0.72)) { drag = .zero }
                    onLeft(item)
                } else if asksRight {
                    withAnimation(.spring(response: 0.42, dampingFraction: 0.72)) { drag = .zero }
                    onRight(item)
                } else {
                    flying = true
                    withAnimation(.easeOut(duration: 0.22)) { drag.width = 620 }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
                        onRight(item)
                        var t = Transaction(); t.disablesAnimations = true
                        withTransaction(t) { drag = .zero; flying = false }
                    }
                }
            }
    }
}
