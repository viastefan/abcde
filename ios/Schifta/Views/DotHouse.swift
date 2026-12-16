import SwiftUI

/// Das Zeichen für „Dein erstes Objekt" (Stefan, 16.12.2026): Avens Kugel baut ein kleines
/// Haus. Dieselben Punkte sammeln sich, wachsen von unten nach oben zum Gebäude, die
/// Fenster gehen nacheinander an, dann wird wieder die Kugel daraus. Es schwebt allein,
/// ohne Punkte im Hintergrund. Ein Tipp baut neu.
struct DotHouse: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var size: CGFloat = 88

    @State private var start = Date.timeIntervalSinceReferenceDate

    private enum Part { case wall, window, door }
    private struct Dot {
        let at: SIMD3<Double>
        let normal: SIMD3<Double>
        let part: Part
        /// Wann dieses Fenster angeht, in Sekunden nach dem Bauen.
        let lit: Double
    }

    /// Ein richtiges Hochhaus: gut doppelt so hoch wie breit, vier Stockwerke mit Fenstern über dem Eingang.
    private static let height = 2.18
    private static let loop = 11.0
    private static let dots: [Dot] = build()

    private static func build() -> [Dot] {
        let wide = 0.98, deep = 0.74, gap = 0.082
        let rows = Int((height / gap).rounded())
        var out: [Dot] = []

        func face(_ length: Double, door: Bool, shift: Int, normal: SIMD3<Double>, place: (Double, Double) -> SIMD3<Double>) {
            let cols = Int((length / gap).rounded())
            let panes = (cols - 1) / 4
            let edge = Int((Double(cols - (panes * 4 - 2)) / 2).rounded())
            for j in 0...rows {
                for i in 0...cols {
                    let up = rows - j
                    let q = i - edge
                    let inRow = j >= 2 && j < rows - 5 && (j - 2) % 5 < 3
                    let inPane = q >= 0 && q < panes * 4 && q % 4 < 3
                    var part = Part.wall
                    var lit = 0.0
                    if inRow && inPane {
                        part = .window
                        let id = (j - 2) / 5 * 7 + q / 4 * 3 + shift
                        lit = Double((id * 37) % 13) * 0.22
                    } else if door && up < 4 && abs(Double(i) - Double(cols) / 2) <= 1.5 {
                        part = .door
                    }
                    let u = Double(i) / Double(cols) - 0.5
                    let v = (Double(j) / Double(rows) - 0.5) * height
                    out.append(Dot(at: place(u, v), normal: normal, part: part, lit: lit))
                }
            }
        }

        face(wide, door: true, shift: 0, normal: SIMD3(0, 0, 1)) { u, v in SIMD3(u * wide, v, deep / 2) }
        face(deep, door: false, shift: 2, normal: SIMD3(1, 0, 0)) { u, v in SIMD3(wide / 2, v, u * deep) }
        face(deep, door: false, shift: 4, normal: SIMD3(-1, 0, 0)) { u, v in SIMD3(-wide / 2, v, u * deep) }
        let a = Int((wide / gap).rounded()), b = Int((deep / gap).rounded())
        for i in 0...a {
            for j in 0...b {
                let x = (Double(i) / Double(a) - 0.5) * wide
                let z = (Double(j) / Double(b) - 0.5) * deep
                out.append(Dot(at: SIMD3(x, -height / 2, z), normal: SIMD3(0, -1, 0), part: .wall, lit: 0))
            }
        }
        return out
    }

    private static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }
    private static func ease(_ v: Double) -> Double { let k = clamp(v); return k * k * (3 - 2 * k) }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 60, paused: reduceMotion)) { context in
            let t = reduceMotion ? 7.5 : max(0, context.date.timeIntervalSinceReferenceDate - start)
            let lift = sin(t * 1.5)
            ZStack {
                Ellipse().fill(Color.black.opacity(scheme == .dark ? 0.5 : 0.13))
                    .frame(width: size * (0.62 - 0.05 * lift), height: size * 0.09)
                    .blur(radius: 4).offset(y: size * 0.64)
                Canvas { g, canvas in draw(&g, canvas, t, lift) }
                    .frame(width: size * 1.7, height: size * 1.7)
            }
        }
        .frame(width: size, height: size * 1.3)
        .contentShape(Rectangle())
        .onTapGesture { Haptics.tap(); start = Date.timeIntervalSinceReferenceDate }
        .onAppear { start = Date.timeIntervalSinceReferenceDate }
        .accessibilityHidden(true)
    }

    private func draw(_ g: inout GraphicsContext, _ canvas: CGSize, _ t: Double, _ lift: Double) {
        let s = Double(size), radius = s * 0.44
        let cx = Double(canvas.width) / 2
        let cy = Double(canvas.height) / 2 + lift * s * 0.03
        let c = t.truncatingRemainder(dividingBy: Self.loop)
        let yaw = 0.62 * sin(t * 0.55 + 0.9), pitch = 0.27 + 0.05 * sin(t * 0.8)
        let cw = cos(yaw), sw = sin(yaw), cp = cos(pitch), sp = sin(pitch)
        let dark = scheme == .dark
        let ink: SIMD3<Double> = dark ? SIMD3(0.96, 0.93, 0.89) : SIMD3(0.13, 0.12, 0.11)
        let off: SIMD3<Double> = dark ? SIMD3(0.35, 0.33, 0.3) : SIMD3(0.81, 0.78, 0.74)
        // Licht in den Fenstern: warmes Gelb, kein Orange. Die Tür bleibt grau.
        let warm: SIMD3<Double> = dark ? SIMD3(0.95, 0.78, 0.25) : SIMD3(0.95, 0.75, 0.16)
        let n = Self.dots.count
        let lightsOut = 1 - Self.ease((c - 9.2) / 0.4)

        for i in 0..<n {
            let d = Self.dots[i]
            let di = Double(i)
            let seed = (di * 0.6180339887).truncatingRemainder(dividingBy: 1)
            let up = d.at.y / Self.height + 0.5
            // Von unten nach oben bauen, von oben nach unten wieder lösen.
            let grow = Self.ease((c - 1.1 - (1 - up) - seed * 0.35) / 0.9)
            let melt = Self.ease((c - 9.4 - up * 0.5 - seed * 0.3) / 0.8)
            let k = grow * (1 - melt)

            // Avens Kugel, weich verformt.
            let by = 1 - (di + 0.5) / Double(n) * 2
            let br = (1 - by * by).squareRoot()
            let ba = 2.399963 * di + t * 0.5
            let bx = cos(ba) * br, bz = sin(ba) * br
            let lobe = 0.16 * sin(bx * 1.9 + t) * cos(by * 2.2 - t * 0.8)
            let swell = 0.7 * (1 + lobe + 0.05 * sin(t * 2))
            let ball = SIMD3(bx, by, bz) * swell

            var p = ball + (d.at - ball) * k
            let arc = 1 + sin(Double.pi * k) * 0.22
            p.x *= arc
            p.z *= arc

            let x = p.x * cw + p.z * sw
            let z1 = p.z * cw - p.x * sw
            let y = p.y * cp + z1 * sp
            let z = z1 * cp - p.y * sp
            let nz1 = d.normal.z * cw - d.normal.x * sw
            let facing = nz1 * cp - d.normal.y * sp
            let front = Self.clamp((z / 0.7 + 1) / 2)
            let scale = 5 / (5 - z)

            let on = d.part == .window ? Self.ease((c - 3.1 - d.lit) / 0.5) * lightsOut : 0
            let light = d.part == .window ? 0.95 : 0.55 + 0.45 * Self.clamp(facing)
            let houseAlpha = Self.clamp(facing * 3.2) * light
            let ballAlpha = 0.18 + 0.75 * front * front
            let born = t < 1 ? Self.ease((t - seed * 0.4) / 0.6) : 1
            let alpha = (ballAlpha * (1 - k) + houseAlpha * k) * born
            guard alpha > 0.02 else { continue }

            let target: SIMD3<Double>
            switch d.part {
            case .wall: target = ink
            case .window: target = off + (warm - off) * on
            case .door: target = off
            }
            let base = i % 3 == 0 ? off : ink
            let tone = base + (target - base) * k

            let grain = k > 0.5 ? 1 : 0.8 + 0.5 * front
            let dia = s * 0.0265 * scale * (1 + 0.12 * on) * (0.55 + 0.45 * k) * grain
            let away = radius * scale * (1 + (1 - born) * 0.3)
            let rect = CGRect(x: cx + x * away - dia / 2, y: cy + y * away - dia / 2, width: dia, height: dia)
            g.fill(Path(ellipseIn: rect), with: .color(Color(red: tone.x, green: tone.y, blue: tone.z).opacity(alpha)))
        }
    }
}
