import SwiftUI
import UIKit

// MARK: - Aven-Iris, lebendig

/// Die Iris ist Aven und nur Aven (Stefan, 17.12.2026): die weich verformte Iris aus
/// Festag, Navy und Eisblau, weniger und ruhigere Punkte. Logo und Laden sind das S. Dieselbe Formel wie `scripts/gen-aven.py` (App-Icon,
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
    /// Zeitpunkt (`Date.timeIntervalSinceReferenceDate`), ab dem die Punkte in einen Haken fließen (Bestätigungen).
    var checkAt: Double? = nil
    /// Größe des Hakens, dem sie folgen (gleich der des gezeichneten Hakens darüber).
    var checkSize: CGFloat = 250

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
        if size < 24 { return (84, 3.5, 0.46) }
        if size < 34 { return (124, 2.9, 0.44) }
        if size < 60 { return (168, 2.3, 0.4) }
        if size < 120 { return (240, 1.75, 0) }
        return (320, 1.4, 0)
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
        var near: SIMD3<Double> = dark ? SIMD3(0.95, 0.955, 0.97) : SIMD3(0.09, 0.115, 0.19)
        var far: SIMD3<Double> = dark ? SIMD3(0.42, 0.455, 0.53) : SIMD3(0.70, 0.695, 0.68)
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

            if let checkAt {
                let e = Self.ease(Self.clamp((now - checkAt) / 0.8 * 1.6 - lag * 0.6))
                if e > 0 {
                    let s = Double(checkSize)
                    let w = s * 0.44, h = s * 0.33
                    let a = SIMD2(-0.5 * w, 0.05 * h), b = SIMD2(-0.14 * w, 0.5 * h), c = SIMD2(0.5 * w, -0.5 * h)
                    let l1 = ((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)).squareRoot()
                    let l2 = ((c.x - b.x) * (c.x - b.x) + (c.y - b.y) * (c.y - b.y)).squareRoot()
                    let along = Double(i) / Double(max(1, count - 1)) * (l1 + l2)
                    let from = along < l1 ? a : b, to = along < l1 ? b : c
                    let len = along < l1 ? l1 : l2
                    let u = (along < l1 ? along : along - l1) / len
                    let dx = (to.x - from.x) / len, dy = (to.y - from.y) / len
                    let side = (Double((i * 47) % 19) / 18 - 0.5) * s * 0.06
                    let tx = from.x + (to.x - from.x) * u - dy * side
                    let ty = from.y + (to.y - from.y) * u + dx * side
                    px += (tx - px) * e
                    py += (ty - py) * e
                    opacity += (1 - opacity) * e
                }
            }

            var tone = far + (near - far) * front
            if let own, i % 7 == 0 { tone += (own - tone) * 0.85 }
            let dia = radius / 46 * (0.8 + 0.75 * front) * scale * grain.dot
            let rect = CGRect(x: cx + px - dia / 2, y: cy + py - dia / 2, width: dia, height: dia)
            g.fill(Path(ellipseIn: rect), with: .color(Color(red: tone.x, green: tone.y, blue: tone.z).opacity(opacity)))
        }
    }
}
