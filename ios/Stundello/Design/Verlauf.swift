import SwiftUI

/// Der Verlauf der Marke (Stefan, 17.12.2026): dunkel voll, hell fast weiß mit zarten Rändern.
/// Dieselben Werte wie auf der Website (`src/app/styles/verlauf.css`).
struct Verlauf: View {
    struct Light { let x, y, w, h: CGFloat; let color: UInt32; let alpha: Double }
    struct Tones { let ground: [(UInt32, CGFloat)]; let lights: [Light] }

    /// Immer die dunkle Fassung, zum Beispiel beim Start.
    var alwaysDark = false
    /// Dunkler Schleier, damit weiße Schrift überall gut lesbar bleibt (0 = keiner).
    var veil: Double = 0
    @Environment(\.colorScheme) private var scheme

    private static let falloff: [(CGFloat, Double)] = [(0, 1), (0.2, 0.9), (0.4, 0.62), (0.6, 0.32), (0.8, 0.1), (1, 0)]

    var body: some View {
        let dark = alwaysDark || scheme == .dark
        let tones = dark ? Self.night : Self.day
        Canvas { context, size in
            let all = Path(CGRect(origin: .zero, size: size))
            let ground = Gradient(stops: tones.ground.map { Gradient.Stop(color: Color(hex: $0.0), location: $0.1) })
            context.fill(all, with: .linearGradient(ground, startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
            for light in tones.lights {
                var layer = context
                layer.translateBy(x: light.x * size.width, y: light.y * size.height)
                layer.scaleBy(x: light.w * size.width / 100, y: light.h * size.height / 100)
                let glow = Gradient(stops: Self.falloff.map { Gradient.Stop(color: Color(hex: light.color).opacity(light.alpha * $0.1), location: $0.0) })
                layer.fill(Path(ellipseIn: CGRect(x: -100, y: -100, width: 200, height: 200)),
                           with: .radialGradient(glow, center: .zero, startRadius: 0, endRadius: 100))
            }
            if dark && veil > 0 { context.fill(all, with: .color(Color(hex: 0x060330).opacity(veil))) }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    static let night = Verlauf.Tones(
        ground: [(0x050034, 0), (0x050129, 0.2), (0x010045, 0.4), (0x1D1676, 0.6), (0xFF8B75, 0.8), (0xFF8864, 1)],
        lights: [
            Light(x: 0.92, y: 0.55, w: 0.47, h: 0.51, color: 0x89C1FC, alpha: 0.781),
            Light(x: 0.03, y: 0.75, w: 0.35, h: 0.29, color: 0x004DB0, alpha: 0.701),
            Light(x: 0.55, y: 0.76, w: 0.41, h: 0.42, color: 0x00CDD3, alpha: 0.692),
            Light(x: 0.36, y: 0.62, w: 0.27, h: 0.4, color: 0x519EC4, alpha: 0.674),
            Light(x: 0.86, y: 0.27, w: 1.1, h: 0.64, color: 0x1400BB, alpha: 0.507),
            Light(x: 1.02, y: 0.85, w: 0.23, h: 0.32, color: 0x3DB6D0, alpha: 0.536),
            Light(x: -0.13, y: 0.96, w: 0.42, h: 0.34, color: 0x26CFD4, alpha: 0.924),
        ])
    static let day = Verlauf.Tones(
        ground: [(0xFEFEFE, 0), (0xFEFEFE, 0.5), (0xFDFDFD, 1)],
        lights: [
            Light(x: 1.15, y: 1.15, w: 0.71, h: 0.73, color: 0xFFA778, alpha: 0.893),
            Light(x: -0.02, y: 0.41, w: 0.23, h: 0.38, color: 0x8AC3CC, alpha: 0.618),
            Light(x: 0.35, y: 1.05, w: 0.25, h: 0.3, color: 0x207FA6, alpha: 0.098),
            Light(x: -0.15, y: 0.06, w: 0.48, h: 0.53, color: 0x0051E1, alpha: 0.192),
            Light(x: 0.92, y: 0.99, w: 0.19, h: 0.22, color: 0xFE5D19, alpha: 0.173),
        ])
}
