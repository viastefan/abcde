import SwiftUI

/// Platzhalter-Karten, solange Daten laden: nie eine leere Seite.
struct SkeletonCards: View {
    var count = 3
    var height: CGFloat = 110
    @State private var on = false

    var body: some View {
        VStack(spacing: 14) {
            ForEach(0..<count, id: \.self) { _ in
                RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    .fill(Palette.surface)
                    .frame(height: height)
                    .overlay(alignment: .topLeading) {
                        VStack(alignment: .leading, spacing: 10) {
                            Capsule().fill(Palette.fill).frame(width: 140, height: 14)
                            Capsule().fill(Palette.fill).frame(width: 90, height: 10)
                        }
                        .padding(20)
                    }
            }
        }
        .opacity(on ? 0.55 : 1)
        .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true)) { on = true } }
        .accessibilityHidden(true)
    }
}
