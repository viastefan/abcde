import SwiftUI

/// Das Schifta-Logo: ein handgezeichnet wirkender Ring voller Punkte.
/// Native Nachbildung derselben Konstruktion wie im Web
/// (`src/lib/logodots.ts` ist die Quelle der Wahrheit für die Geometrie):
/// organische Harmonische (k = 2…7, ±~4 %) + feine Wackler (k = 13…43),
/// offener Strich, der ~24° über den Schluss hinausläuft und am Ende
/// leicht nach außen driftet; 50 Punkte, die per Konstruktion im Ring
/// bleiben (Abstand + Radius ≤ 42 Einheiten, Tintenkante ≥ 43,9).
/// Deterministischer Zufall (Mulberry32, fester Seed) — kein Flackern
/// zwischen zwei Darstellungen.
struct LogoRing: View {
    var lineColor: Color = SchiftaTheme.ink
    var dotColor: Color = SchiftaTheme.ink

    var body: some View {
        GeometryReader { geo in
            let scale = min(geo.size.width, geo.size.height) / 100
            ZStack {
                // Punkte im Ring
                ForEach(Self.dots.indices, id: \.self) { i in
                    let d = Self.dots[i]
                    Circle()
                        .fill(dotColor)
                        .frame(width: d.r * 2 * scale, height: d.r * 2 * scale)
                        .position(x: d.cx * scale, y: d.cy * scale)
                }
                // Handgezogene Ringlinie (offen, mit Enden-Drift)
                Self.ringPath(scale: scale)
                    .stroke(lineColor, style: StrokeStyle(lineWidth: 3.0 * scale, lineCap: .round, lineJoin: .round))
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .aspectRatio(1, contentMode: .fit)
    }

    // MARK: Geometrie (Einheiten wie im Web: 100er-Raster, Mitte 50/50)

    private struct Dot { let cx: Double; let cy: Double; let r: Double }

    /// Formradius R(θ) ohne Enden-Drift — Harmonische wie in logodots.ts.
    private static func formRadius(_ theta: Double) -> Double {
        // (k, Amplitude, Phase) — organische Grundform, ±~4 % von 47
        let organic: [(Double, Double, Double)] = [
            (2, 1.55, 0.7), (3, -1.15, 2.1), (4, 0.85, 4.0),
            (5, -0.62, 1.2), (6, 0.44, 5.1), (7, -0.30, 3.3),
        ]
        var r = 47.0
        for (k, amp, phase) in organic {
            r += amp * cos(k * theta + phase)
        }
        // Feine hochfrequente Wackler (Hand-Zittern)
        var seed = Mulberry32(seed: 7)
        for k in stride(from: 13.0, through: 43.0, by: 3.0) {
            let amp = 0.16 * seed.next()
            let phase = 6.2832 * seed.next()
            r += amp * cos(k * theta + phase)
        }
        return r
    }

    private static func ringPath(scale: CGFloat) -> Path {
        var path = Path()
        let start = -Double.pi / 2
        let overshoot = 24.0 * Double.pi / 180        // Strich läuft 24° über den Schluss hinaus
        let total = 2 * Double.pi + overshoot
        let steps = 180
        for i in 0...steps {
            let t = Double(i) / Double(steps)
            let theta = start + t * total
            var r = formRadius(theta)
            // Enden-Drift: auf den letzten ~35° bis zu 1,3 Einheiten nach außen
            let tail = (t * total - (total - 35 * Double.pi / 180)) / (35 * Double.pi / 180)
            if tail > 0 { r += 1.3 * min(1, tail) }
            let x = 50 + r * cos(theta)
            let y = 50 + r * sin(theta)
            let point = CGPoint(x: x * scale, y: y * scale)
            if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        return path
    }

    private static let dots: [Dot] = {
        var rng = Mulberry32(seed: 20261209)
        var out: [Dot] = []
        while out.count < 50 {
            let angle = rng.next() * 2 * Double.pi
            let dist = sqrt(rng.next()) * 38.0
            let r = 1.1 + rng.next() * 1.3
            // Enthalten-Regel aus dem Web-Beweis: Abstand + Radius ≤ 42
            guard dist + r <= 42 else { continue }
            out.append(Dot(cx: 50 + dist * cos(angle), cy: 50 + dist * sin(angle), r: r))
        }
        return out
    }()
}

/// Mulberry32 — kleiner, deterministischer PRNG (wie `src/lib/logodots.ts`).
private struct Mulberry32 {
    private var a: UInt32
    init(seed: UInt32) { a = seed }
    mutating func next() -> Double {
        a = a &+ 0x6D2B79F5
        var t = a
        t = (t ^ (t >> 15)) &* (t | 1)
        t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
        return Double((t ^ (t >> 14)) & 0xFFFF_FFFF) / 4_294_967_296.0
    }
}
