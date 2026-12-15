import SwiftUI

/// Die Iris-Kugel (Aven) nativ: Fibonacci-Netz, das ruhig rotiert und atmet.
/// Übersetzung der Web-Version (`src/components/Iris.tsx`, Zustand „idle“,
/// Ton „grau“): feine Punkte, vorne kräftig, hinten blass, leichte Wellen.
struct IrisOrb: View {
    var size: CGFloat = 150
    /// [vorne, hinten] als RGB 0…1.
    @Environment(\.colorScheme) private var scheme
    private var front: (Double, Double, Double) { scheme == .dark ? (0.96, 0.93, 0.89) : (0.16, 0.15, 0.13) }
    private var back: (Double, Double, Double) { scheme == .dark ? (0.41, 0.38, 0.34) : (0.72, 0.69, 0.64) }
    /// Beim Erscheinen fließen die Punkte aus einem weiten Schwarm zur Kugel zusammen.
    var assemble = true
    /// Die Kugel „spricht": Stimmbänder-Wellen und weiches Dehnen, wie beim Sprechen von Aven.
    var speaking = false

    @State private var start: Double = Date.timeIntervalSinceReferenceDate

    private static var lattices: [Int: [(Double, Double, Double)]] = [:]
    private static func lattice(_ n: Int) -> [(Double, Double, Double)] {
        if let hit = lattices[n] { return hit }
        let golden = Double.pi * (3 - 5.0.squareRoot())
        var out: [(Double, Double, Double)] = []
        for k in 0..<n {
            let y = 1 - (Double(k) / Double(max(1, n - 1))) * 2
            let r = max(0, 1 - y * y).squareRoot()
            let th = golden * Double(k)
            out.append((cos(th) * r, y, sin(th) * r))
        }
        lattices[n] = out
        return out
    }

    var body: some View {
        TimelineView(.animation) { timeline in
            Canvas { gc, canvasSize in
                let t = timeline.date.timeIntervalSinceReferenceDate
                // Kleine Kugeln brauchen weniger Punkte — bleibt flüssig, auch beim Start.
                let count = size < 90 ? 240 : 520
                let pts = Self.lattice(count)
                let cx = canvasSize.width / 2
                let cy = canvasSize.height / 2
                let sz = Double(size)
                let radius = sz * 0.46 * 0.94
                // Ruhige Dauerdrehung, leichtes Atmen.
                let yaw = t * 0.16 * 0.55 * 1.5 * 1.6
                let pitch = 0.32
                let cyaw = cos(yaw), syaw = sin(yaw)
                let cp = cos(pitch), sp = sin(pitch)
                let breath = 0.025 * sin(t * 1.0)
                let swell = 0.7 + 0.12 * 2.2
                // Sprechpegel: kurze Silben mit Pausen dazwischen.
                let env = speaking ? min(1, max(0, 0.18 + 0.9 * abs(sin(t * 2.6)) * (0.55 + 0.45 * sin(t * 1.3 + 0.8)) + 0.25 * sin(t * 7.1))) : 0
                let stretch = 1 + env * 0.09 * sin(t * 6.4)
                let focal = radius * 5.6
                let near = radius * 0.75
                let unit = max(0.62, radius / 44)
                for (i, p) in pts.enumerated() {
                    let wave = 0.1 * sin(p.0 * 2.3 + t * 0.55) * sin(p.1 * 2.9 - t * 0.45 + 1.3) * sin(p.2 * 2.1 + t * 0.65 + 0.5)
                    let ripple = 0.018 * sin(p.0 * 5.1 - t * 0.8 + p.1 * 3.7)
                    let vocal = env * (0.17 * sin(p.1 * 6.2 + t * 9.0) + 0.07 * sin(p.0 * 4.0 - t * 5.5)) * (1 - p.1 * p.1 * 0.6)
                    let r = radius * (1 + (wave + ripple) * swell + breath + vocal)
                    let x = (p.0 * cyaw - p.2 * syaw) * r * stretch
                    let zr = (p.0 * syaw + p.2 * cyaw) * r
                    let yr = p.1 * r
                    let y = (yr * cp - zr * sp) / stretch
                    let z = yr * sp + zr * cp
                    let scale = focal / (focal - z)
                    let fr = min(1, max(0, (z / radius + 1) / 2))
                    let blur = min(1, max(0, abs(z - near) / (radius * 1.5)))
                    let d = unit * (0.55 + 0.38 * fr) * scale + blur * blur * unit * 0.5
                    var alpha = ((0.14 + 0.86 * fr * fr) * (1 - blur * 0.3)) / (1 + blur * blur * 0.9) * 0.78
                    alpha = min(1, alpha * 1.15 + 0.05)
                    let dia = d * 1.3 + 0.3
                    let col = Color(
                        red: back.0 + (front.0 - back.0) * fr,
                        green: back.1 + (front.1 - back.1) * fr,
                        blue: back.2 + (front.2 - back.2) * fr
                    ).opacity(alpha)
                    var px = cx + x * scale
                    var py = cy + y * scale
                    var op = 1.0
                    if assemble {
                        // Schwarm → Kugel: gestaffelt, mit leichtem Drall, dann sanft eingerastet.
                        let delay = Double((i * 37) % 23) * 0.028
                        let k = min(1, max(0, (t - start - delay) / 1.45))
                        let e = 1 - pow(1 - k, 3)
                        if e < 1 {
                            let spread = 1.7 + Double((i * 53) % 17) / 6.0
                            let jx = Double((i * 29) % 41) - 20
                            let jy = Double((i * 17) % 41) - 20
                            var ox = (px - cx) * spread + jx * 0.9
                            var oy = (py - cy) * spread + jy * 0.9
                            let a = (1 - e) * 1.1
                            let rx = ox * cos(a) - oy * sin(a)
                            let ry = ox * sin(a) + oy * cos(a)
                            ox = rx; oy = ry
                            px = cx + ox + ((px - cx) - ox) * e
                            py = cy + oy + ((py - cy) - oy) * e
                            op = 0.25 + 0.75 * e
                        }
                    }
                    gc.fill(Path(ellipseIn: CGRect(x: px - dia / 2, y: py - dia / 2, width: dia, height: dia)), with: .color(col.opacity(op)))
                }
            }
        }
        .frame(width: size * 2.4, height: size * 2.4)
        .frame(width: size, height: size)
        .onAppear { start = Date.timeIntervalSinceReferenceDate }
        .accessibilityHidden(true)
    }
}
