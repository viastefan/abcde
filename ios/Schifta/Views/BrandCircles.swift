import SwiftUI

/// Die echten Logos der KIs, die sich verbinden lassen, als überlappende Kreise
/// mit „+" am Ende (Stefan, 15.12.2026). Sie rollen beim Erscheinen nacheinander
/// herein. Die Kreise bleiben auch im Dunkeln weiß, so wie die Logos gedacht sind.
struct BrandCircles: View {
    var size: CGFloat = 54
    /// Farbe der Karte darunter, trennt die Kreise voneinander.
    var ground: Color = Palette.surface
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = false

    private static let brands = ["claude", "openai", "gemini", "meta", "cursor"]

    var body: some View {
        HStack(spacing: -size * 0.24) {
            ForEach(Array(Self.brands.enumerated()), id: \.offset) { i, id in
                circle(i) {
                    Circle().fill(.white)
                        .overlay { Image("brand-\(id)").resizable().scaledToFit().frame(width: size * 0.5, height: size * 0.5) }
                }
            }
            circle(Self.brands.count) {
                Circle().fill(Palette.ink)
                    .overlay { Image(systemName: "plus").font(.system(size: size * 0.36, weight: .heavy)).foregroundStyle(Palette.startGlyph) }
            }
        }
        .onAppear { shown = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(T("Claude, ChatGPT, Gemini, Muse und mehr"))
    }

    private func circle<C: View>(_ i: Int, @ViewBuilder _ content: () -> C) -> some View {
        content()
            .frame(width: size, height: size)
            .padding(3)
            .background(ground, in: Circle())
            .rotationEffect(.degrees(shown || still ? 0 : -120))
            .offset(x: shown || still ? 0 : -size * 0.5 * CGFloat(i))
            .opacity(shown || still ? 1 : 0)
            .animation(.spring(response: 0.55, dampingFraction: 0.72).delay(Double(i) * 0.07), value: shown)
            .zIndex(Double(-i))
    }
}
