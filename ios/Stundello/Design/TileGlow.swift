import SwiftUI

/// Geputzte Fliesen im Markenverlauf (Stefan, 26.12.2026, 12:12: „weißen Rand weg, im Hintergrund Fliesen, geil und neuartig").
/// Jede Fliese glänzt ein wenig anders, links laufen sie weich aus, und ein Lichtstreif wandert langsam darüber wie nach dem Wischen.
/// Die Fliesen selbst werden nur einmal gezeichnet, bewegt wird allein die Maske des Lichts. Mit „Bewegung reduzieren" steht es.
struct TileGlow: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var on = false
    var side: CGFloat = 30

    var body: some View {
        ZStack {
            LinearGradient(stops: [.init(color: Color(hex: 0x0A132A), location: 0), .init(color: Color(hex: 0x2C4A6E), location: 0.5),
                                   .init(color: Color(hex: 0x5D7A98), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
            // Nur noch ein Hauch (Stefan, 26.12.2026, 13:52: „viel viel dezenter").
            tiles(0.3)
            GeometryReader { g in
                tiles(0.55)
                    .mask {
                        LinearGradient(colors: [.clear, .white, .clear], startPoint: .leading, endPoint: .trailing)
                            .frame(width: g.size.width * 0.5, height: g.size.height * 2.4)
                            .rotationEffect(.degrees(24))
                            .position(x: g.size.width * (on ? 1.15 : 0.35), y: g.size.height / 2)
                    }
            }
        }
        .onAppear {
            guard !still else { return }
            withAnimation(.easeInOut(duration: 6).repeatForever(autoreverses: true)) { on = true }
        }
        .accessibilityHidden(true)
    }

    private func tiles(_ power: Double) -> some View {
        Canvas { ctx, size in
            let gap: CGFloat = 2.5, step = side + gap
            let cols = Int(size.width / step) + 2, rows = Int(size.height / step) + 2
            // Rechts beginnt das Raster bündig, damit oben rechts keine schmalen Reste stehen.
            let x0 = size.width - CGFloat(cols - 1) * step + gap / 2
            for r in 0..<rows {
                for c in 0..<cols {
                    let rect = CGRect(x: x0 + CGFloat(c) * step, y: CGFloat(r) * step - side * 0.35, width: side, height: side)
                    let fade = max(0, min(1, (rect.midX / max(1, size.width) - 0.18) / 0.62))
                    guard fade > 0 else { continue }
                    let v = abs(sin(Double(c * 37 + r * 91) * 12.9898) * 43758.5453)
                    let glaze = 0.035 + (v - v.rounded(.down)) * 0.075
                    let tile = Path(roundedRect: rect, cornerRadius: 6, style: .continuous)
                    ctx.fill(tile, with: .linearGradient(Gradient(colors: [.white.opacity(glaze * power * fade * 1.5), .white.opacity(glaze * power * fade * 0.5)]),
                                                         startPoint: rect.origin, endPoint: CGPoint(x: rect.maxX, y: rect.maxY)))
                    ctx.stroke(tile, with: .linearGradient(Gradient(colors: [.white.opacity(0.13 * power * fade), .white.opacity(0)]),
                                                           startPoint: rect.origin, endPoint: CGPoint(x: rect.midX, y: rect.maxY)), lineWidth: 0.8)
                }
            }
        }
    }
}
