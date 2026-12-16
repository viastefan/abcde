import SwiftUI
import UIKit

// MARK: - Aven-Iris, lebendig

/// Die große Iris in Aven, zugleich das Logo (Stefan, 16.12.2026): die weich verformte Iris aus
/// Festag, schwarz und grau, nie orange. Dieselbe Formel wie `scripts/gen-aven.py` (App-Icon,
/// Startbild) und `Iris.tsx`. Die Punkte wandern ruhig zwischen Kugel, Ring, Spirale und
/// Welle. Beim Denken kreisen sie als Ring, beim Antworten schwingt die Kugel. Ein Tipp
/// lässt sie auseinanderspringen. `progress` steuert das Zusammensetzen beim Hochziehen.
struct AvenIris: View {
    enum Mood { case idle, thinking, speaking }

    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var size: CGFloat = 120
    /// Ohne Wirkung: Zahl und Stärke der Punkte folgen der Größe (`grain`). Aufrufe dürfen sie weiter nennen.
    var count: Int = 460
    var mood: Mood = .idle
    /// Formwechsel im Ruhezustand.
    var morphs = false
    /// 0…1 von außen gesteuert (Hochziehen), sonst läuft das Zusammensetzen von selbst.
    var progress: Double? = nil
    /// Zeichenfläche im Verhältnis zur Größe. Bei riesigen Kugeln klein halten, sonst wird das Bild unnötig groß.
    var room: CGFloat = 2.4
    /// Startbild: beginnt genau so, wie das Standbild des Systems steht, und dreht sich dann los.
    var launch = false
    /// Startbild fertig: ab hier löst sich die Iris ruhig auf und gibt die App frei.
    var leaveAt: Double? = nil
    /// Lautstärke der Stimme (0…1): beim Sprechen schwingt die Iris mit ihr statt von selbst.
    var level: Double? = nil

    @State private var start = Date.timeIntervalSinceReferenceDate
    @State private var burstAt: Double = -100
    @State private var moodAt: Double = -100
    @State private var lastMood: Mood = .idle

    private static let golden: Double = .pi * (3 - 5.0.squareRoot())

    private enum Form { case sphere, ring, helix, wave }
    private static let cycle: [Form] = [.sphere, .ring, .sphere, .helix, .sphere, .wave]

    /// Zeitpunkt, an dem App-Icon und Startbild die Iris anhalten (T in gen-aven.py).
    private static let still = 13.2
    /// Punktzahl, Stärke und ab welcher Tiefe gezeichnet wird: klein weniger, dafür kräftigere Punkte.
    private static func grain(_ size: CGFloat) -> (count: Int, dot: Double, cut: Double) {
        if size < 24 { return (110, 3.3, 0.46) }
        if size < 34 { return (170, 2.7, 0.44) }
        if size < 60 { return (230, 2.15, 0.4) }
        if size < 120 { return (340, 1.7, 0) }
        return (460, 1.4, 0)
    }

    private static func frac(_ v: Double) -> Double { v - v.rounded(.down) }
    private static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }
    private static func ease(_ v: Double) -> Double { let k = clamp(v); return k * k * (3 - 2 * k) }

    /// Ort eines Punktes in der jeweiligen Form, Einheitsgröße.
    private static func point(_ form: Form, _ i: Int, _ n: Int, _ t: Double, amp: Double = 1) -> SIMD3<Double> {
        let d = Double(i)
        let part = d / Double(max(1, n - 1))
        switch form {
        case .sphere:
            let y = 1 - part * 2
            let r = max(0, 1 - y * y).squareRoot()
            let a = golden * d
            let x = cos(a) * r
            let z = sin(a) * r
            let lobe = 0.22 * sin(x * 1.7 + t * 0.42) * cos(y * 1.4 - t * 0.33) + 0.15 * sin(z * 2.3 + y * 0.8 + t * 0.5 + 1.1)
            let swell = 1 + (lobe + 0.09 * sin(x * 2.3 + t * 0.55) * sin(y * 2.9 - t * 0.45)) * amp + 0.025 * sin(t)
            return SIMD3(x, y, z) * swell
        case .ring:
            let u = 2 * Double.pi * frac(d * 0.6180339887)
            let v = 2 * Double.pi * frac(d * 0.7548776662)
            let tube = 0.24 + 0.05 * sin(u * 3 + t * 1.4)
            let r = 0.82 + tube * cos(v)
            return SIMD3(r * cos(u), tube * sin(v), r * sin(u))
        case .helix:
            let s = part * 2 - 1
            let side = i.isMultiple(of: 2) ? 0.0 : Double.pi
            let a = s * 2 * Double.pi * 1.25 + side + t * 0.5
            let wobble = 0.5 + 0.07 * sin(d * 2.399)
            return SIMD3(wobble * cos(a), s * 1.02, wobble * sin(a))
        case .wave:
            let r = part.squareRoot()
            let a = golden * d
            return SIMD3(r * 1.1 * cos(a), 0.2 * sin(r * 7 - t * 2.1), r * 1.1 * sin(a))
        }
    }

    private struct Frame {
        var from: Form = .sphere
        var to: Form = .sphere
        var blend: Double = 0
        var think: Double = 0
        var speak: Double = 0
        var burst: Double = 0
    }

    private func frame(at t: Double) -> Frame {
        var f = Frame()
        if morphs && !reduceMotion {
            let length = 6.0
            let run = max(0, t - start - 2.5) / length
            let index = Int(run)
            f.from = Self.cycle[index % Self.cycle.count]
            f.to = Self.cycle[(index + 1) % Self.cycle.count]
            // Die letzten zwei Sekunden jedes Abschnitts gehören dem Formwechsel.
            f.blend = Self.clamp(((run - Double(index)) * length - (length - 2)) / 2)
        }
        let k = Self.ease((t - moodAt) / 0.7)
        f.think = (mood == .thinking ? k : 0) + (lastMood == .thinking && mood != .thinking ? 1 - k : 0)
        f.speak = (mood == .speaking ? k : 0) + (lastMood == .speaking && mood != .speaking ? 1 - k : 0)
        let since = t - burstAt
        if since >= 0 && since < 2 { f.burst = exp(-2.6 * since) * sin(since * 7) }
        return f
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 60, paused: reduceMotion && progress == nil)) { context in
            let t = context.date.timeIntervalSinceReferenceDate
            Canvas { g, canvas in draw(&g, canvas, t) }
        }
        .frame(width: size * room, height: size * room)
        .frame(width: size, height: size)
        .contentShape(Circle())
        .onTapGesture {
            burstAt = Date.timeIntervalSinceReferenceDate
            Haptics.firm()
        }
        .onAppear { start = Date.timeIntervalSinceReferenceDate }
        .onChange(of: mood) { old, _ in
            lastMood = old
            moodAt = Date.timeIntervalSinceReferenceDate
        }
        .accessibilityHidden(true)
    }

    private func draw(_ g: inout GraphicsContext, _ canvas: CGSize, _ now: Double) {
        let f = frame(at: now)
        let since = max(0, now - start)
        // Das Startbild läuft genau dort weiter, wo das Standbild steht.
        let t = launch ? Self.still + since : now
        // Laden: kräftiger verformt, fließt weich und dreht nur langsam (Werte wie in gen-aven.py).
        let run = since < 0.5 ? since * since : since - 0.25
        let flow = Self.still + 2.6 * run
        let grain = Self.grain(launch ? 148 : size)
        let radius = Double(size) * 0.43
        let cx = Double(canvas.width) / 2
        let cy = Double(canvas.height) / 2
        let spin = launch ? Self.still * 0.22 + 0.5 * run : t * 0.22 + f.think * 1.2 * sin(t * 0.9)
        let cyaw = cos(spin), syaw = sin(spin)
        let gone = leaveAt.map { Self.clamp((now - $0) / 0.45) } ?? 0
        let pitch = 0.34 + 0.12 * sin(t * 0.21) + f.think * 0.35
        let cp = cos(pitch), sp = sin(pitch)
        let focal = radius * 5.2
        let dark = scheme == .dark
        let syllable = level.map { 0.12 + 1.1 * $0 } ?? 0.35 + 0.65 * abs(sin(t * 2.7)) * (0.6 + 0.4 * sin(t * 1.3))
        // Kräftig genug auf dem tiefen Schwarzblau und auf Weiß (Stefan, 16.12.2026). Gleiche Werte in gen-aven.py.
        var near: SIMD3<Double> = dark ? SIMD3(0.97, 0.98, 1) : SIMD3(0.07, 0.075, 0.09)
        var far: SIMD3<Double> = dark ? SIMD3(0.55, 0.6, 0.72) : SIMD3(0.5, 0.52, 0.57)
        if launch {
            // Das Standbild hat einen Ton für hell und dunkel („start" in gen-aven.py). Daraus wird es im Hellen
            // deutlich, aber nicht schwarz (Stefan, 16.12.2026), im Dunkeln hell.
            let k = Self.ease(since / 0.6)
            let nearStart = SIMD3(0.36, 0.4, 0.5), farStart = SIMD3(0.58, 0.62, 0.71)
            near = nearStart + ((dark ? near : SIMD3(0.26, 0.29, 0.37)) - nearStart) * k
            far = farStart + ((dark ? far : SIMD3(0.52, 0.56, 0.65)) - farStart) * k
        }
        // Nur wer in „Mehr" selbst eine Farbe wählt, sieht sie in wenigen Punkten.
        let own: SIMD3<Double>? = launch || Accent.hexIsPlain(Accent.hex) ? nil : Accent.vector(dark: dark)
        let count = grain.count

        for i in 0..<count {
            // Versetzt, damit die Form wie ein Schwarm umzieht statt auf einmal.
            let lag = Double((i * 37) % 23) / 22
            let k = Self.ease(f.blend * 1.6 - lag * 0.6)
            var p = launch ? Self.point(.sphere, i, count, flow, amp: 1.6) : Self.point(f.from, i, count, t)
            if k > 0 { p += (Self.point(f.to, i, count, t) - p) * k }
            if f.think > 0 {
                // Dieselbe Form, nur lebhafter und im Drehen: kein Ring, kein Zeichen.
                let q = Self.point(.sphere, i, count, t * 2.6)
                let a = t * 1.9
                let turned = SIMD3(q.x * cos(a) - q.z * sin(a), q.y, q.x * sin(a) + q.z * cos(a))
                p += (turned - p) * f.think
            }
            if f.speak > 0 {
                let ball = Self.point(.sphere, i, count, t)
                let voice = 1 + syllable * (0.15 * sin(ball.y * 6.2 + t * 9) + 0.06 * sin(ball.x * 4 - t * 5.5))
                p += (ball * voice - p) * f.speak
            }
            // Am Ende löst sie sich ruhig auf, ohne auseinanderzuspringen.
            if gone > 0 { p *= 1 + 0.35 * gone * gone * (0.6 + 0.8 * lag) }
            if f.burst != 0 { p *= 1 + f.burst * (0.55 + 0.7 * lag) }

            let x = (p.x * cyaw - p.z * syaw) * radius
            let zr = (p.x * syaw + p.z * cyaw) * radius
            let yr = p.y * radius
            let y = yr * cp - zr * sp
            let z = yr * sp + zr * cp
            let scale = focal / (focal - z)
            let front = Self.clamp((z / radius + 1) / 2)
            if front < grain.cut { continue }
            var px = x * scale
            var py = y * scale
            var opacity = min(1, 0.42 + 0.58 * front * front + (grain.cut > 0 ? 0.2 : 0))

            if gone > 0 { opacity *= 1 - Self.ease(gone * (1.1 + 0.5 * lag)) }

            // Zusammensetzen: Schwarm mit Drall, von selbst oder mit dem Finger.
            let raw: Double
            if let progress { raw = Self.clamp(progress * 1.35 - lag * 0.35) }
            else if reduceMotion { raw = 1 }
            else { raw = Self.clamp((since - lag * 0.6) / 1.4) }
            if raw < 1 {
                let e = 1 - pow(1 - raw, 3)
                let away = 1.8 + Double((i * 53) % 17) / 6
                let turn = (1 - e) * 1.5
                let ox = px * away + (Double((i * 29) % 41) - 20) * 1.1
                let oy = py * away + (Double((i * 17) % 41) - 20) * 1.1
                let rx = ox * cos(turn) - oy * sin(turn)
                let ry = ox * sin(turn) + oy * cos(turn)
                px = rx + (px - rx) * e
                py = ry + (py - ry) * e
                opacity *= 0.2 + 0.8 * e
            }

            var tone = far + (near - far) * front
            if let own, i % 7 == 0 { tone += (own - tone) * 0.85 }
            let dia = radius / 46 * (0.8 + 0.75 * front) * scale * grain.dot
            let rect = CGRect(x: cx + px - dia / 2, y: cy + py - dia / 2, width: dia, height: dia)
            g.fill(Path(ellipseIn: rect), with: .color(Color(red: tone.x, green: tone.y, blue: tone.z).opacity(opacity)))
        }
    }
}

// MARK: - 3D-Zeichen aus Punkten

/// Ein 3D-Zeichen („i3d-…"), das sich aus farbigen Punkten zusammensetzt und dann in das
/// echte Bild übergeht. Danach kreisen nur noch wenige Punkte darum. Tippen spielt neu ab.
struct DotIcon: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let name: String
    var size: CGFloat = 140
    /// Kreisende Punkte, nachdem das Bild steht.
    var ambient = true
    /// Nur die sichtbare Seite spielt ab (Seiten zum Wischen).
    var active = true
    /// Wort, das die Punkte zuerst schreiben (nur ganz am Anfang der Einführung).
    var intro: String? = nil
    /// Bleibt aus Punkten und atmet leise, genau wie in der Einführung am Desktop.
    var keepDots = false
    /// In Avens Farbe statt in den Farben des Bildes: so sehen alle leeren Seiten aus (Stefan, 16.12.2026).
    var mono = false
    @Environment(\.colorScheme) private var scheme

    @State private var start = Date.timeIntervalSinceReferenceDate
    @State private var settled = false
    @State private var run = 0

    private static let total = 2.3

    fileprivate struct Dot { let x: Double; let y: Double; let color: Color; let seed: Int; let lum: Double }

    @MainActor fileprivate enum Sampler {
        static var cache: [String: [Dot]] = [:]
        static let grid = 46

        static var words: [String: [CGPoint]] = [:]

        /// Wort als Punkte, Koordinaten um die Mitte.
        static func word(_ text: String, width: CGFloat) -> [CGPoint] {
            let key = text + "|\(Int(width))"
            if let hit = words[key] { return hit }
            let h = 90
            let w = Int(width)
            var px = [UInt8](repeating: 0, count: w * h * 4)
            var points: CGFloat = 66
            var line = NSAttributedString()
            repeat {
                line = NSAttributedString(string: text, attributes: [.font: UIFont.systemFont(ofSize: points, weight: .heavy), .foregroundColor: UIColor.black])
                points -= 2
            } while line.size().width > width - 16 && points > 20
            px.withUnsafeMutableBytes { buf in
                guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return }
                ctx.translateBy(x: 0, y: CGFloat(h)); ctx.scaleBy(x: 1, y: -1)
                UIGraphicsPushContext(ctx)
                let s = line.size()
                line.draw(at: CGPoint(x: (width - s.width) / 2, y: (CGFloat(h) - s.height) / 2))
                UIGraphicsPopContext()
            }
            var out: [CGPoint] = []
            for y in stride(from: 1, to: h, by: 3) {
                for x in stride(from: 1, to: w, by: 3) where px[(y * w + x) * 4 + 3] > 130 {
                    out.append(CGPoint(x: CGFloat(x) - width / 2, y: CGFloat(y) - CGFloat(h) / 2))
                }
            }
            words[key] = out
            return out
        }

        /// Bild klein zeichnen und jeden deckenden Bildpunkt als farbigen Punkt merken.
        static func dots(_ name: String) -> [Dot] {
            if let hit = cache[name] { return hit }
            guard let image = UIImage(named: name)?.cgImage else { return [] }
            let n = grid
            var px = [UInt8](repeating: 0, count: n * n * 4)
            let w = Double(image.width), h = Double(image.height)
            let fit = Double(n) / max(w, h)
            let box = CGRect(x: (Double(n) - w * fit) / 2, y: (Double(n) - h * fit) / 2, width: w * fit, height: h * fit)
            let ok: Bool = px.withUnsafeMutableBytes { buf in
                guard let ctx = CGContext(data: buf.baseAddress, width: n, height: n, bitsPerComponent: 8, bytesPerRow: n * 4,
                                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                ctx.interpolationQuality = .high
                ctx.draw(image, in: box)
                return true
            }
            guard ok else { return [] }
            var out: [Dot] = []
            for row in 0..<n {
                for col in 0..<n {
                    let o = (row * n + col) * 4
                    let a = Double(px[o + 3]) / 255
                    guard a > 0.35 else { continue }
                    let r = min(1, Double(px[o]) / 255 / a)
                    let g = min(1, Double(px[o + 1]) / 255 / a)
                    let b = min(1, Double(px[o + 2]) / 255 / a)
                    let x = (Double(col) + 0.5) / Double(n) - 0.5
                    let y = (Double(row) + 0.5) / Double(n) - 0.5
                    out.append(Dot(x: x, y: y, color: Color(red: r, green: g, blue: b), seed: row * 131 + col * 37, lum: 0.3 * r + 0.59 * g + 0.11 * b))
                }
            }
            cache[name] = out
            return out
        }
    }

    var body: some View {
        let dots = Sampler.dots(name)
        TimelineView(.animation(minimumInterval: 1 / 60, paused: reduceMotion || !active || (settled && !ambient && !keepDots))) { context in
            let t = context.date.timeIntervalSinceReferenceDate
            let age: Double = (reduceMotion || (settled && !ambient)) ? 10 : t - start
            let solid: Double = keepDots && !reduceMotion ? 0 : min(1, max(0, (age - hold - 1.45) / 0.6))
            ZStack {
                Canvas { g, canvas in draw(&g, canvas, dots, age, solid) }
                    .frame(width: canvasWidth, height: size * 2)
                Image(name).resizable().scaledToFit()
                    .frame(width: size, height: size)
                    .opacity(solid)
                    .offset(y: ambient && !reduceMotion ? sin(max(0, age - 2) * 1.3) * Double(size) * 0.018 : 0)
            }
        }
        .frame(width: size, height: size)
        .contentShape(Rectangle())
        .modifier(ReplayTap(on: ambient) { Haptics.tap(); replay() })
        .task(id: run) {
            settled = false
            try? await Task.sleep(nanoseconds: UInt64((Self.total + hold) * 1_000_000_000))
            if !Task.isCancelled { settled = true }
        }
        .onAppear { start = Date.timeIntervalSinceReferenceDate }
        .onChange(of: active) { _, on in if on { replay() } }
        .accessibilityHidden(true)
    }

    private static let wordWidth: CGFloat = 300
    private var canvasWidth: CGFloat { intro == nil ? size * 2 : max(size * 2, Self.wordWidth + 20) }
    /// So lange steht das Wort, bevor daraus das Zeichen wird.
    private var hold: Double { intro == nil || reduceMotion ? 0 : 2.1 }

    /// Hell und Dunkel des Bildes bleiben, die Farbe ist Avens Tinte.
    private func tone(_ d: Dot) -> Color {
        guard mono else { return d.color }
        return scheme == .dark
            ? Color(red: 0.42 + 0.53 * d.lum, green: 0.47 + 0.48 * d.lum, blue: 0.6 + 0.38 * d.lum)
            : Color(red: 0.08 + 0.6 * d.lum, green: 0.09 + 0.6 * d.lum, blue: 0.13 + 0.61 * d.lum)
    }

    private func replay() {
        start = Date.timeIntervalSinceReferenceDate
        run += 1
    }

    private func draw(_ g: inout GraphicsContext, _ canvas: CGSize, _ dots: [Dot], _ age: Double, _ solid: Double) {
        let s = Double(size)
        let cx = Double(canvas.width) / 2
        let cy = Double(canvas.height) / 2
        if solid < 1, let intro, !reduceMotion {
            drawWord(&g, dots, Sampler.word(intro, width: Self.wordWidth), age, solid, cx, cy)
        } else if solid < 1 {
            let dia = s / Double(Sampler.grid) * 0.92
            for d in dots {
                let a = Double((d.seed &* 7919) % 1000) / 1000
                let b = Double((d.seed &* 104_729) % 1000) / 1000
                let raw = min(1, max(0, (age - a * 0.45) / 1.0))
                // Weich hinein, am Ende ein Hauch darüber hinaus und zurück.
                let q = raw - 1
                let e = 1 + 2.1 * q * q * q + 1.1 * q * q
                let angle = b * 2 * Double.pi + (1 - raw) * 2.2
                let far = s * (0.55 + 0.4 * a)
                let sx = cos(angle) * far
                let sy = sin(angle) * far
                let x = sx + (d.x * s - sx) * e
                let y = sy + (d.y * s - sy) * e + (keepDots ? sin(age * 1.6 + a * 6.28) * 0.006 * s * raw : 0)
                let w = dia * (0.45 + 0.55 * raw)
                let alpha = min(1, 0.15 + raw) * (1 - solid)
                g.fill(Path(ellipseIn: CGRect(x: cx + x - w / 2, y: cy + y - w / 2, width: w, height: w)), with: .color(tone(d).opacity(alpha)))
            }
        }
        guard ambient, solid > 0, !reduceMotion, !dots.isEmpty else { return }
        for i in 0..<26 {
            let d = Double(i)
            let speed = 0.25 + Double(i % 5) * 0.07
            let a = d * 2.399 + age * speed
            let r = s * (0.58 + 0.07 * Double(i % 4) + 0.02 * sin(age * 1.4 + d))
            let depth = 0.5 + 0.5 * sin(a)
            let w = s * (0.011 + 0.011 * depth)
            let x = cx + cos(a) * r
            let y = cy + sin(a) * r * 0.72
            let tone: Color = i % 4 == 0 ? Palette.live : Palette.ink
            g.fill(Path(ellipseIn: CGRect(x: x - w / 2, y: y - w / 2, width: w, height: w)), with: .color(tone.opacity(solid * (0.12 + 0.4 * depth))))
        }
    }
}

extension DotIcon {
    /// Erst schreibt der Schwarm das Wort in Tinte, dann wandert jeder Punkt in das Zeichen
    /// und nimmt dessen Farbe an. Zeiten und Kurven wie `DotsIcon.tsx` am Desktop.
    private func drawWord(_ g: inout GraphicsContext, _ dots: [Dot], _ word: [CGPoint], _ age: Double, _ solid: Double, _ cx: Double, _ cy: Double) {
        guard !word.isEmpty else { return }
        let s = Double(size)
        let dia = s / Double(Sampler.grid) * 0.92
        func part(_ t: Double, _ d: Double) -> Double { let k = min(1, max(0, (t - d * 0.45) / 0.85)); return 1 - pow(1 - k, 3) }
        for (n, d) in dots.enumerated() {
            let a = Double((d.seed &* 7919) % 1000) / 1000
            let turn = Double(n) * 2.399963
            let far = s * (0.18 + Double((n * 7919) % 100) / 100 * 0.22)
            let lit = part(age, a)
            let k = part(age - hold, a)
            let w = word[(n * 7919) % word.count]
            let fx = cos(turn) * far + (Double(w.x) - cos(turn) * far) * lit
            let fy = sin(turn) * far + (Double(w.y) - sin(turn) * far) * lit
            let x = fx + (d.x * s - fx) * k
            let y = fy + (d.y * s - fy) * k + sin(age * 1.6 + a * 6.28) * 0.006 * s * k
            let size = max(2.4 * (1 - k), dia * max(k, 0.7))
            let rect = CGRect(x: cx + x - size / 2, y: cy + y - size / 2, width: size, height: size)
            let alpha = (0.35 + 0.65 * max(k, lit)) * (1 - solid)
            if k < 1 { g.fill(Path(ellipseIn: rect), with: .color(Palette.ink.opacity(alpha * (1 - k)))) }
            if k > 0 { g.fill(Path(ellipseIn: rect), with: .color(d.color.opacity(alpha * k))) }
        }
    }
}

/// Tippen nur, wo es das Zeichen allein gibt (in Listen gehört der Tipp der Zeile).
private struct ReplayTap: ViewModifier {
    let on: Bool
    let action: () -> Void
    func body(content: Content) -> some View {
        if on { content.onTapGesture(perform: action) } else { content.allowsHitTesting(false) }
    }
}
