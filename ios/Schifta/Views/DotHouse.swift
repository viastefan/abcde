import SwiftUI

/// Was Avens Punkte bauen können: vier Gebäude im Wechsel und der Kalender.
enum DotForm: CaseIterable {
    case tower, home, shop, school, calendar, tasks, key, chat
    var isBuilding: Bool { [.tower, .home, .shop, .school].contains(self) }
}

/// Das Zeichen für „Dein erstes Objekt" (Stefan, 16.12.2026): Avens Kugel baut ein Gebäude.
/// Dieselben Punkte sammeln sich, wachsen von unten nach oben, die Fenster gehen nacheinander
/// an, dann wird wieder die Kugel daraus und das nächste Gebäude entsteht: Hochhaus,
/// Einfamilienhaus, Laden, Schule. Es schwebt allein. Ein Tipp baut gleich das nächste.
struct DotHouse: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var size: CGFloat = 88
    var forms: [DotForm] = [.tower, .home, .shop, .school]
    /// In Listen genügen 30 Bilder je Sekunde, das schont den Akku.
    var calm = false

    @State private var first = 0
    /// Jedes Öffnen fängt mit dem nächsten Gebäude an.
    @MainActor private static var turn = 0
    @State private var start = Date.timeIntervalSinceReferenceDate

    private enum Part { case wall, window, door }
    private struct Dot {
        let at: SIMD3<Double>
        let normal: SIMD3<Double>
        let part: Part
        /// Wann dieses Fenster angeht, in Sekunden nach dem Bauen.
        let lit: Double
    }

    private struct Shape { let dots: [Dot]; let height: Double }
    private static let gap = 0.082
    private static let loop = 11.0

    /// Alle Formen haben gleich viele Punkte, damit die Kugel beim Wechsel nicht springt.
    private static let shapes: [DotForm: Shape] = {
        let raw = DotForm.allCases.map { ($0, make($0)) }
        let most = raw.map { $0.1.dots.count }.max() ?? 1
        var out: [DotForm: Shape] = [:]
        for (form, shape) in raw {
            let n = shape.dots.count
            out[form] = Shape(dots: (0..<most).map { shape.dots[$0 % n] }, height: shape.height)
        }
        return out
    }()

    private static func make(_ form: DotForm) -> Shape {
        var out: [Dot] = []
        switch form {
        case .tower:
            // Gut doppelt so hoch wie breit, vier Stockwerke über dem Eingang.
            box(&out, x: 0, wide: 0.98, deep: 0.74, top: -1.09, bottom: 1.09)
            return Shape(dots: out, height: 2.18)
        case .home:
            box(&out, x: 0, wide: 1.36, deep: 0.94, top: -0.15, bottom: 0.75, lid: false)
            roof(&out, wide: 1.36, deep: 0.94, ridge: -0.85, eaves: -0.15)
            return Shape(dots: out, height: 1.6)
        case .shop:
            box(&out, x: 0, wide: 1.8, deep: 0.98, top: -0.46, bottom: 0.46)
            return Shape(dots: out, height: 0.92)
        case .school:
            box(&out, x: -0.32, wide: 1.15, deep: 0.8, top: -0.17, bottom: 0.82, door: false, right: false)
            box(&out, x: 0.58, wide: 0.66, deep: 0.8, top: -0.82, bottom: 0.82, cutLeftBelow: -0.17)
            return Shape(dots: out, height: 1.64)
        case .calendar:
            page(&out)
            return Shape(dots: out, height: 1.62)
        case .tasks:
            checklist(&out)
            return Shape(dots: out, height: 1.3)
        case .key:
            keyShape(&out)
            return Shape(dots: out, height: 1.9)
        case .chat:
            bubble(&out)
            return Shape(dots: out, height: 1.5)
        }
    }

    /// Ein Quader aus Punkten: Fenster in Reihen, unten die Tür. Nach unten wächst y.
    private static func box(_ out: inout [Dot], x cx: Double, wide: Double, deep: Double, top: Double, bottom: Double,
                            door: Bool = true, lid: Bool = true, right: Bool = true, cutLeftBelow: Double? = nil) {
        let height = bottom - top
        let rows = Int((height / gap).rounded())
        let floors = max(0, (rows - 5) / 5)
        let from = out.count
        // Kanten leicht rund, oben und an den vier Ecken (Stefan, 16.12.2026).
        defer {
            let r = min(0.15, wide * 0.16), hw = wide / 2 - r, hd = deep / 2 - r
            for i in from..<out.count {
                let d = out[i]
                let x = d.at.x - cx
                let core = SIMD3<Double>(min(hw, max(-hw, x)), lid ? max(top + r, d.at.y) : d.at.y, min(hd, max(-hd, d.at.z)))
                let v = SIMD3<Double>(x, d.at.y, d.at.z) - core
                let len = (v.x * v.x + v.y * v.y + v.z * v.z).squareRoot()
                guard len > r else { continue }
                let n = v / len
                let p = core + n * r
                out[i] = Dot(at: SIMD3(p.x + cx, p.y, p.z), normal: n, part: d.part, lit: d.lit)
            }
        }

        func face(_ length: Double, door: Bool, shift: Int, normal: SIMD3<Double>, keep: (Double) -> Bool = { _ in true }, place: (Double, Double) -> SIMD3<Double>) {
            let cols = Int((length / gap).rounded())
            let panes = (cols - 1) / 4
            let edge = Int((Double(cols - (panes * 4 - 2)) / 2).rounded())
            for j in 0...rows {
                let y = top + Double(j) / Double(rows) * height
                guard keep(y) else { continue }
                for i in 0...cols {
                    let up = rows - j
                    let q = i - edge
                    let inRow = j >= 2 && (j - 2) / 5 < floors && (j - 2) % 5 < 3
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
                    out.append(Dot(at: place(Double(i) / Double(cols) - 0.5, y), normal: normal, part: part, lit: lit))
                }
            }
        }

        face(wide, door: door, shift: 0, normal: SIMD3(0, 0, 1)) { u, y in SIMD3(cx + u * wide, y, deep / 2) }
        if right { face(deep, door: false, shift: 2, normal: SIMD3(1, 0, 0)) { u, y in SIMD3(cx + wide / 2, y, u * deep) } }
        face(deep, door: false, shift: 4, normal: SIMD3(-1, 0, 0), keep: { y in cutLeftBelow.map { y < $0 } ?? true }) { u, y in SIMD3(cx - wide / 2, y, u * deep) }
        guard lid else { return }
        let a = Int((wide / gap).rounded()), b = Int((deep / gap).rounded())
        for i in 0...a {
            for j in 0...b {
                let x: Double = cx + (Double(i) / Double(a) - 0.5) * wide
                let z: Double = (Double(j) / Double(b) - 0.5) * deep
                out.append(Dot(at: SIMD3<Double>(x, top, z), normal: SIMD3<Double>(0, -1, 0), part: .wall, lit: 0))
            }
        }
    }

    /// Satteldach: zwei schräge Flächen und die beiden Giebel.
    private static func roof(_ out: inout [Dot], wide: Double, deep: Double, ridge: Double, eaves: Double) {
        let over = 0.06, rise = eaves - ridge, half = deep / 2 + over
        let slope = (rise * rise + half * half).squareRoot()
        let cols = Int(((wide + 2 * over) / gap).rounded()), rows = Int((slope / gap).rounded())
        for side in [1.0, -1.0] {
            let ny: Double = -half / slope, nz: Double = side * rise / slope
            let normal = SIMD3<Double>(0, ny, nz)
            for j in 0...rows {
                let v = Double(j) / Double(rows)
                for i in 0...cols {
                    let x: Double = (Double(i) / Double(cols) - 0.5) * (wide + 2 * over)
                    let y: Double = ridge + v * rise, z: Double = side * v * half
                    out.append(Dot(at: SIMD3<Double>(x, y, z), normal: normal, part: .wall, lit: 0))
                }
            }
        }
        for side in [1.0, -1.0] {
            for j in 1...rows {
                let v = Double(j) / Double(rows)
                let n = max(1, Int((v * deep / gap).rounded()))
                for i in 0...n {
                    let y: Double = ridge + v * rise, z: Double = (Double(i) / Double(n) - 0.5) * v * deep
                    out.append(Dot(at: SIMD3<Double>(side * wide / 2, y, z), normal: SIMD3<Double>(side, 0, 0), part: .wall, lit: 0))
                }
            }
        }
    }

    /// Kalenderblatt: dunkler Kopf mit zwei Ringen, darunter die Tage. Sie gehen der Reihe nach gelb an.
    private static func page(_ out: inout [Dot]) {
        let step = 0.07, wide = 1.54, top = -0.62, deep = 0.16
        let cols = 22, rows = 20
        for j in 0...rows {
            for i in 0...cols {
                let x: Double = (Double(i) / Double(cols) - 0.5) * wide
                let at = SIMD3<Double>(x, top + Double(j) * step, deep / 2)
                var part = Part.door
                var lit = 0.0
                let q = i - 2, r = j - 7
                if j < 5 || i == 0 || i == cols || j == rows { part = .wall }
                else if q >= 0, q < 20, q % 4 < 3, r >= 0, r < 12, r % 4 < 3 {
                    let day = r / 4 * 5 + q / 4
                    part = .window
                    lit = Double(day) * 0.2
                }
                out.append(Dot(at: at, normal: SIMD3(0, 0, 1), part: part, lit: lit))
                // Kanten, damit das Blatt Dicke hat.
                if i == 0 || i == cols {
                    for z in [0.0, -deep / 2] { out.append(Dot(at: SIMD3(at.x, at.y, z), normal: SIMD3(i == 0 ? -1 : 1, 0, 0), part: .wall, lit: 0)) }
                }
                if j == 0 {
                    for z in [0.0, -deep / 2] { out.append(Dot(at: SIMD3(at.x, at.y, z), normal: SIMD3(0, -1, 0), part: .wall, lit: 0)) }
                }
            }
        }
        for x in [-0.42, 0.42] {
            for j in 0..<4 {
                for i in 0..<3 {
                    let px: Double = x + Double(i - 1) * step, py: Double = top - 0.22 + Double(j) * step
                    out.append(Dot(at: SIMD3<Double>(px, py, deep / 2), normal: SIMD3(0, 0, 1), part: .wall, lit: 0))
                }
            }
        }
    }

    /// Aufgabenliste: oben ein gefüllter Kreis mit Haken, der gelb aufleuchtet, unten ein leerer Ring, daneben je ein Balken.
    private static func checklist(_ out: inout [Dot]) {
        let z = 0.06, step = 0.07
        func ring(_ cx: Double, _ cy: Double, _ r: Double) {
            let n = max(8, Int((2 * Double.pi * r / step).rounded()))
            for k in 0..<n {
                let a = Double(k) / Double(n) * 2 * Double.pi
                out.append(Dot(at: SIMD3(cx + cos(a) * r, cy + sin(a) * r, z), normal: SIMD3(0, 0, 1), part: .wall, lit: 0))
            }
        }
        func bar(_ x0: Double, _ x1: Double, _ cy: Double) {
            let cols = Int(((x1 - x0) / step).rounded())
            for j in 0..<2 {
                for i in 0...cols {
                    let x: Double = x0 + Double(i) / Double(cols) * (x1 - x0)
                    let y: Double = cy + (Double(j) - 0.5) * step
                    out.append(Dot(at: SIMD3(x, y, z), normal: SIMD3(0, 0, 1), part: .wall, lit: 0))
                }
            }
        }
        let cx = -0.62, rowA = -0.4, rowB = 0.4
        // Zeile 1: gefüllter Kreis, Haken in Licht.
        for r in [0.3, 0.23, 0.16, 0.09] { ring(cx, rowA, r) }
        out.append(Dot(at: SIMD3(cx, rowA, z), normal: SIMD3(0, 0, 1), part: .wall, lit: 0))
        let pts: [(Double, Double)] = [(-0.14, 0.0), (-0.04, 0.1), (0.15, -0.1)]
        var idx = 0
        for s in 0..<(pts.count - 1) {
            let a = pts[s], b = pts[s + 1]
            let len = ((b.0 - a.0) * (b.0 - a.0) + (b.1 - a.1) * (b.1 - a.1)).squareRoot()
            let m = max(2, Int((len / 0.04).rounded()))
            for k in 0...m {
                let u = Double(k) / Double(m)
                let px: Double = cx + a.0 + (b.0 - a.0) * u, py: Double = rowA + a.1 + (b.1 - a.1) * u
                for off in [0.0, 0.035] {
                    out.append(Dot(at: SIMD3(px, py + off, z + 0.03), normal: SIMD3(0, 0, 1), part: .window, lit: Double(idx) * 0.05))
                }
                idx += 1
            }
        }
        // Zeile 2: leerer Ring.
        ring(cx, rowB, 0.3)
        ring(cx, rowB, 0.23)
        bar(-0.2, 0.78, rowA)
        bar(-0.2, 0.78, rowB)
    }

    /// Flaches Zeichen mit etwas Dicke: `keep` sagt, wo Punkte liegen, `lamp` welche blau angehen (Sekunden, nil = nie).
    private static func plate(_ out: inout [Dot], x: ClosedRange<Double>, y: ClosedRange<Double>, deep: Double = 0.16,
                              keep: (Double, Double) -> Bool, lamp: (Double, Double) -> Double?) {
        let step = 0.07
        let cols = Int(((x.upperBound - x.lowerBound) / step).rounded()), rows = Int(((y.upperBound - y.lowerBound) / step).rounded())
        for j in 0...rows {
            for i in 0...cols {
                let px = x.lowerBound + Double(i) * step, py = y.lowerBound + Double(j) * step
                guard keep(px, py) else { continue }
                let lit = lamp(px, py)
                out.append(Dot(at: SIMD3(px, py, deep / 2), normal: SIMD3(0, 0, 1), part: lit == nil ? .wall : .window, lit: lit ?? 0))
                // Am Rand noch zwei Lagen nach hinten, damit es Dicke hat.
                for (dx, dy) in [(-1.0, 0.0), (1.0, 0.0), (0.0, -1.0), (0.0, 1.0)] where !keep(px + dx * step, py + dy * step) {
                    for z in [0.0, -deep / 2] { out.append(Dot(at: SIMD3(px, py, z), normal: SIMD3(dx, dy, 0), part: .wall, lit: 0)) }
                }
            }
        }
    }

    /// Schlüssel: runder Kopf mit Loch, Schaft, zwei Zähne. Um das Loch läuft das Licht einmal herum, dann gehen die Zähne an.
    private static func keyShape(_ out: inout [Dot]) {
        let cy = -0.5
        plate(&out, x: -0.56...0.56, y: -1.0...0.96, keep: { x, y in
            let r = (x * x + (y - cy) * (y - cy)).squareRoot()
            if r <= 0.46 { return r >= 0.17 }
            if abs(x) <= 0.11, y > cy, y <= 0.95 { return true }
            return x > 0 && x <= 0.4 && ((y >= 0.38 && y <= 0.54) || (y >= 0.7 && y <= 0.86))
        }, lamp: { x, y in
            let r = (x * x + (y - cy) * (y - cy)).squareRoot()
            if r <= 0.27 { return (atan2(y - cy, x) / (2 * Double.pi) + 0.5) * 1.6 }
            return x > 0.14 && y > 0.3 ? (y > 0.6 ? 2.2 : 1.9) : nil
        })
    }

    /// Sprechblase: drei Punkte gehen nacheinander blau an, als würde gerade jemand schreiben.
    private static func bubble(_ out: inout [Dot]) {
        plate(&out, x: -0.84...0.84, y: -0.7...0.77, keep: { x, y in
            let hw = 0.5, hh = 0.21, r = 0.34
            let dx = max(0, abs(x) - hw), dy = max(0, abs(y + 0.15) - hh)
            if (dx * dx + dy * dy).squareRoot() <= r { return true }
            return y > 0.3 && y < 0.74 && x > -0.5 && x < -0.5 + (0.74 - y) * 0.95
        }, lamp: { x, y in
            for (k, cx) in [-0.42, 0.0, 0.42].enumerated() where ((x - cx) * (x - cx) + (y + 0.14) * (y + 0.14)).squareRoot() <= 0.13 { return Double(k) * 0.45 }
            return nil
        })
    }

    private static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }
    private static func ease(_ v: Double) -> Double { let k = clamp(v); return k * k * (3 - 2 * k) }

    var body: some View {
        TimelineView(.animation(minimumInterval: calm ? 1 / 30 : 1 / 60, paused: reduceMotion)) { context in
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
        .onTapGesture { Haptics.tap(); begin() }
        .onAppear { begin() }
        .accessibilityHidden(true)
    }

    private func begin() {
        first = Self.turn
        Self.turn += 1
        start = Date.timeIntervalSinceReferenceDate
    }

    private func draw(_ g: inout GraphicsContext, _ canvas: CGSize, _ t: Double, _ lift: Double) {
        let s = Double(size), radius = s * 0.44
        let cx = Double(canvas.width) / 2
        let cy = Double(canvas.height) / 2 + lift * s * 0.03
        let c = t.truncatingRemainder(dividingBy: Self.loop)
        let yaw = 0.62 * sin(t * 0.55 + 0.9), pitch = 0.27 + 0.05 * sin(t * 0.8)
        let cw = cos(yaw), sw = sin(yaw), cp = cos(pitch), sp = sin(pitch)
        let dark = scheme == .dark
        let ink: SIMD3<Double> = dark ? SIMD3(0.95, 0.96, 1) : SIMD3(0.09, 0.095, 0.115)
        let off: SIMD3<Double> = dark ? SIMD3(0.3, 0.35, 0.47) : SIMD3(0.76, 0.78, 0.83)
        let round = reduceMotion ? 0 : Int(t / Self.loop)
        guard let shape = Self.shapes[forms[(first + round) % max(1, forms.count)]] else { return }
        // Gelb gibt es nur hier: Licht in den Fenstern der Gebäude. Kalender und Listen leuchten blau (Stefan, 16.12.2026).
        let form = forms[(first + round) % max(1, forms.count)]
        let warm: SIMD3<Double> = form.isBuilding
            ? (dark ? SIMD3(0.98, 0.82, 0.32) : SIMD3(0.95, 0.75, 0.16))
            : (dark ? SIMD3(0.42, 0.66, 1) : SIMD3(0.04, 0.38, 0.91))
        let n = shape.dots.count
        let lightsOut = 1 - Self.ease((c - 9.2) / 0.4)

        for i in 0..<n {
            let d = shape.dots[i]
            let di = Double(i)
            let seed = (di * 0.6180339887).truncatingRemainder(dividingBy: 1)
            let up = d.at.y / shape.height + 0.5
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

/// Kopf einer Seite: links was ansteht, rechts das Zeichen aus Avens Punkten.
struct DotHead: View {
    let form: DotForm
    let title: String
    let text: String
    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                Text(text).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            DotHouse(size: 78, forms: [form]).padding(.trailing, 8)
        }
        .padding(.leading, 22).padding(.trailing, 14).padding(.vertical, 12)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}
