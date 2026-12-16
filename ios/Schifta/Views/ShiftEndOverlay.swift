import SwiftUI

struct EndCeremony: Equatable, Identifiable {
    let id = UUID()
    var satz: String
    var duration: String
    var place: String?
    var done = false
    var seal: ProtocolSeal? = nil
}

/// Schichtende (neu Stefan, 15.12.2026): nur Glas über der App. Die Iris kreist, während der
/// Server sichert, dann fließen ihre Punkte in den Haken. Darunter „Schicht beendet" Buchstabe
/// für Buchstabe, der Satz, Objekt und Zeit und der echte Protokoll-Eintrag mit Prüfsumme.
/// Gleich wie `ShiftEndOverlay.tsx` und `DotSeal.tsx` im Web.
struct ShiftEndOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: EndCeremony
    @State private var step = 0
    @State private var finished = false
    @State private var landed = false
    @State private var shown = 0
    @State private var minTimePassed = false

    /// Farbe des Objekt-Typs (gewählt oder die des Icons); ohne Objekt die ruhige Hauptfarbe.
    private var sealColor: Color {
        if let p = ceremony.place, !p.isEmpty { return SiteIconStore.shared.color(for: p) }
        return Palette.primary
    }

    private var steps: [String] { [T("Zeiten werden geprüft"), T("Standort wird abgeglichen"), T("Protokoll wird gesichert")] }

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                // Beim Sichern die Aven-Iris, die sich fließend verformt; zum Schluss ein neuer Haken
                // in der Farbe des Objekt-Typs (Stefan, 16.12.2026).
                ZStack {
                    AvenIris(size: 112, progress: 1, room: 2.4, launch: true)
                        .opacity(finished ? 0 : 1)
                        .scaleEffect(finished ? 0.55 : 1)
                        .animation(.easeIn(duration: 0.28), value: finished)
                        .allowsHitTesting(false)
                    if finished { SealCheck(color: sealColor, size: 250) }
                }
                .frame(width: 250, height: 250)
                ZStack(alignment: .top) {
                    if !finished {
                        Text(steps[min(step, steps.count - 1)]).font(.pt(19, .bold)).foregroundStyle(Palette.soft)
                            .id(step).transition(.opacity.combined(with: .offset(y: 8)))
                    }
                    if landed { result }
                }
                .frame(minHeight: 60, alignment: .top)
                .padding(.top, 6)
                Spacer(minLength: 0)
                if landed {
                    Button { close() } label: {
                        Text(T("Feierabend")).font(.pt(18, .heavy)).foregroundStyle(Palette.startGlyph)
                            .frame(maxWidth: .infinity, minHeight: 58).background(Palette.action, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    .modifier(Rise(on: shown > 3))
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 12)
        }
        .contentShape(Rectangle())
        .onTapGesture { if landed { close() } }
        .task { await run() }
        .onChange(of: ceremony.done) { _, _ in Task { await tryFinish() } }
    }

    private var result: some View {
        VStack(spacing: 0) {
            LetterRise(text: T("Schicht beendet"), size: 38)
            Text(ceremony.satz).font(.pt(18, .semibold)).foregroundStyle(Palette.soft)
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8).padding(.horizontal, 10)
                .modifier(Rise(on: shown > 0))
            HStack(spacing: 14) {
                if let p = ceremony.place, !p.isEmpty { SitePhotoBadge(name: p, size: 46) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(ceremony.place ?? T("Schicht")).font(.pt(18, .bold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                    Text(T("gearbeitet")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                Text(ceremony.duration).font(.pt(22, .heavy)).tracking(-0.5).monospacedDigit().foregroundStyle(Palette.ink)
                    .lineLimit(1).fixedSize()
            }
            .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 14)
            .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            .padding(.top, 24)
            .modifier(Rise(on: shown > 1))
            proof.padding(.top, 10).modifier(Rise(on: shown > 2))
        }
    }

    private var proof: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "checkmark.shield.fill").font(.mark(30, .semibold)).foregroundStyle(Palette.ink).frame(width: 46)
            VStack(alignment: .leading, spacing: 3) {
                Text(T("Im Protokoll gesichert")).font(.pt(17, .bold)).foregroundStyle(Palette.ink)
                Text(T("Zeiten, Pausen und Ort sind festgeschrieben. Jede spätere Änderung bleibt sichtbar."))
                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if let s = ceremony.seal {
                    HStack(spacing: 12) {
                        Text(T("Eintrag %d", s.no)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
                        Text(grouped(s.checksum)).font(.system(size: 14, weight: .semibold, design: .monospaced)).foregroundStyle(Palette.ink)
                    }
                    .lineLimit(1).minimumScaleFactor(0.8).padding(.top, 5)
                    .accessibilityLabel(T("Prüfsumme") + " " + s.checksum)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 18)
        .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
    }

    private func grouped(_ s: String) -> String {
        let c = Array(s.uppercased())
        return stride(from: 0, to: c.count, by: 4).map { String(c[$0..<min($0 + 4, c.count)]) }.joined(separator: " ")
    }

    private func close() { withAnimation(.schifta) { state.endCeremony = nil } }

    private func run() async {
        for i in 1...2 {
            try? await Task.sleep(nanoseconds: 560_000_000)
            withAnimation(.schifta) { step = i }
            Haptics.select()
        }
        try? await Task.sleep(nanoseconds: 560_000_000)
        minTimePassed = true
        await tryFinish()
    }

    private func tryFinish() async {
        guard minTimePassed, ceremony.done, !finished else { return }
        withAnimation(.easeOut(duration: 0.3)) { finished = true }
        // Spürbar mitlaufen, während die Punkte den Haken ziehen.
        for i in 0..<7 {
            Haptics.tick(0.35 + 0.09 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 130_000_000)
        }
        Haptics.notify(.success)
        landed = true
        try? await Task.sleep(nanoseconds: 520_000_000)
        for i in 1...4 {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.82)) { shown = i }
            try? await Task.sleep(nanoseconds: 130_000_000)
        }
        try? await Task.sleep(nanoseconds: 8_000_000_000)
        if state.endCeremony?.id == ceremony.id { close() }
    }
}

struct TaskCeremony: Equatable, Identifiable {
    let id = UUID()
    var title: String
    var site: String?
    var areas: Int
    /// nil, solange gespeichert wird; danach, wie viele Leitungen Bescheid bekommen haben.
    var told: Int?
}

/// Aufgabe erledigt (Stefan, 15.12.2026, 22:00 Uhr): derselbe Bildschirm wie beim Schichtende,
/// die Iris wird zum Haken, nur viel schneller und ohne Taste. Rund zwei Sekunden, Tipp schließt sofort.
struct TaskDoneOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: TaskCeremony
    @State private var finished = false
    @State private var landed = false
    @State private var shown = 0

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                DotSeal(size: 220, done: finished, speed: 2.4)
                ZStack(alignment: .top) {
                    if landed { result }
                }
                .frame(minHeight: 190, alignment: .top)
            }
            .padding(.horizontal, Metrics.pagePadding)
        }
        .contentShape(Rectangle())
        .onTapGesture { if landed { close() } }
        .task { if ceremony.told != nil { await finish() } }
        .onChange(of: ceremony.told) { _, t in if t != nil { Task { await finish() } } }
    }

    private var result: some View {
        VStack(spacing: 0) {
            LetterRise(text: T("Aufgabe erledigt"), size: 36)
            Text((ceremony.told ?? 0) > 0 ? T("Gespeichert und an die Leitung weitergegeben.") : T("Alles ist gespeichert."))
                .font(.pt(17, .semibold)).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                .padding(.top, 6).modifier(Rise(on: shown > 0))
            HStack(spacing: 14) {
                if let p = ceremony.site, !p.isEmpty { SitePhotoBadge(name: p, size: 46) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(ceremony.title).font(.pt(17, .bold)).foregroundStyle(Palette.ink).lineLimit(2)
                    if let p = ceremony.site, !p.isEmpty { Text(p).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                Text(verbatim: "\(ceremony.areas)/\(ceremony.areas)").font(.pt(20, .heavy)).monospacedDigit().foregroundStyle(Palette.live).fixedSize()
            }
            .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 14)
            .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            .padding(.top, 20).modifier(Rise(on: shown > 1))
        }
    }

    private func close() { withAnimation(.easeOut(duration: 0.22)) { if state.taskCeremony?.id == ceremony.id { state.taskCeremony = nil } } }

    private func finish() async {
        guard !finished else { return }
        finished = true
        for i in 0..<4 {
            Haptics.tick(0.4 + 0.14 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 70_000_000)
        }
        Haptics.notify(.success)
        landed = true
        for i in 1...2 {
            try? await Task.sleep(nanoseconds: 80_000_000)
            withAnimation(.spring(response: 0.32, dampingFraction: 0.84)) { shown = i }
        }
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        close()
    }
}

/// Weich von unten einblenden.
private struct Rise: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View { content.opacity(on ? 1 : 0).offset(y: on ? 0 : 16) }
}

/// Überschrift, deren Buchstaben nacheinander scharf werden.
private struct LetterRise: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let text: String
    let size: CGFloat
    @State private var on = false

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(text.enumerated()), id: \.offset) { i, c in
                Text(String(c)).font(.system(size: size, weight: .heavy)).foregroundStyle(Palette.ink)
                    .opacity(on ? 1 : 0).blur(radius: on || reduceMotion ? 0 : 7).offset(y: on || reduceMotion ? 0 : 18)
                    .animation(.spring(response: 0.46, dampingFraction: 0.78).delay(Double(i) * 0.026), value: on)
            }
        }
        .kerning(-1.2)
        .lineLimit(1).minimumScaleFactor(0.7)
        .accessibilityElement(children: .ignore).accessibilityLabel(text)
        .onAppear { on = true }
    }
}

/// Iris wird zum Haken: Kugel aus Punkten, die entlang der Linie in einen kräftigen, runden
/// Haken fließt. Runde Enden, runde Ecke, kein Ring darum (Stefan, 15.12.2026).
struct DotSeal: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var size: CGFloat = 230
    var done: Bool
    /// Tempo: 1 wie beim Schichtende, größer ist schneller.
    var speed: Double = 1
    @State private var start = Date.timeIntervalSinceReferenceDate
    @State private var doneAt: Double?

    private static let count = 620
    private static let golden: Double = .pi * (3 - 5.0.squareRoot())
    /// Haken in Einheiten des Radius, dazu je Punkt sein Platz auf der Linie (0…1).
    private static let dots: [(x: Double, y: Double, u: Double)] = checkDots()
    private static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 60, paused: reduceMotion)) { ctx in
            let now = ctx.date.timeIntervalSinceReferenceDate
            Canvas { g, canvas in draw(&g, canvas, now) }
        }
        .frame(width: size, height: size)
        .onAppear { start = Date.timeIntervalSinceReferenceDate; if done { doneAt = start } }
        .onChange(of: done) { _, d in if d { doneAt = Date.timeIntervalSinceReferenceDate } }
        .accessibilityHidden(true)
    }

    /// Linien in gleichem Abstand um die Mittellinie: so bleiben Enden und Ecke rund.
    private static func checkDots() -> [(x: Double, y: Double, u: Double)] {
        typealias P = (x: Double, y: Double)
        let a: P = (-0.62, 0.04), b: P = (-0.19, 0.47), c: P = (0.66, -0.48)
        let gap = 0.058
        let l1 = hypot(b.x - a.x, b.y - a.y), l2 = hypot(c.x - b.x, c.y - b.y)
        func near(_ p: P) -> (d: Double, u: Double) {
            func seg(_ s: P, _ e: P, _ l: Double) -> (Double, Double) {
                let k = clamp(((p.x - s.x) * (e.x - s.x) + (p.y - s.y) * (e.y - s.y)) / (l * l))
                return (hypot(p.x - s.x - (e.x - s.x) * k, p.y - s.y - (e.y - s.y) * k), k * l)
            }
            let m = seg(a, b, l1), n = seg(b, c, l2)
            return m.0 < n.0 ? (m.0, m.1 / (l1 + l2)) : (n.0, (l1 + n.1) / (l1 + l2))
        }
        func even(_ line: [P], closed: Bool) -> [P] {
            let pts = closed ? line + [line[0]] : line
            var at = [0.0]
            for i in 1..<pts.count { at.append(at[i - 1] + hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)) }
            let total = at[at.count - 1], n = max(1, Int((total / gap).rounded()))
            var out: [P] = [], i = 1
            for k in 0..<(closed ? n : n + 1) {
                let s = total * Double(k) / Double(n)
                while i < at.count - 1, at[i] < s { i += 1 }
                let q = at[i] > at[i - 1] ? (s - at[i - 1]) / (at[i] - at[i - 1]) : 0
                out.append((pts[i - 1].x + (pts[i].x - pts[i - 1].x) * q, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * q))
            }
            return out
        }
        let w1 = atan2(b.y - a.y, b.x - a.x), w2 = atan2(c.y - b.y, c.x - b.x), h = Double.pi / 2
        var all = even([a, b, c], closed: false)
        for r in 1...3 {
            let d = gap * Double(r)
            func side(_ s: P, _ e: P, _ w: Double) -> [P] { (0...60).map { let k = Double($0) / 60; return (s.x + (e.x - s.x) * k + cos(w) * d, s.y + (e.y - s.y) * k + sin(w) * d) } }
            func arc(_ p: P, _ from: Double, _ to: Double) -> [P] { (0...40).map { let w = from + (to - from) * Double($0) / 40; return (p.x + cos(w) * d, p.y + sin(w) * d) } }
            let way = side(a, b, w1 + h) + arc(b, w1 + h, w2 + h) + side(b, c, w2 + h) + arc(c, w2 + h, w2 - h)
                + side(c, b, w2 - h) + arc(b, w2 - h, w1 - h) + side(b, a, w1 - h) + arc(a, w1 - h, w1 - h - .pi)
            all += even(way.filter { near($0).d > d - 0.0005 }, closed: true)
        }
        return all.map { ($0.x, $0.y, near($0).u) }
    }

    private func draw(_ g: inout GraphicsContext, _ canvas: CGSize, _ now: Double) {
        let t = (now - start) * speed
        let after: Double = doneAt.map { reduceMotion ? 9 : (now - $0) * speed } ?? -1
        let radius = Double(size) * 0.36
        let cx = Double(canvas.width) / 2, cy = Double(canvas.height) / 2
        let pulse = 1 + 0.07 * sin(.pi * Self.clamp((after - 1.25) / 0.45)) + (after > 1.8 ? 0.008 * sin(t * 1.7) : 0)
        let spin = t * 2.1
        let unit = Double(size) / 230
        for i in 0..<Self.count {
            let d = Double(i)
            let y = 1 - d / Double(Self.count - 1) * 2
            let r = max(0, 1 - y * y).squareRoot()
            let turn = Self.golden * d + spin
            let z = sin(turn) * r
            let front = (z + 1) / 2
            let born = reduceMotion ? 1 : Self.clamp((t - Double(i % 23) * 0.012) / 0.5)
            let bx = cos(turn) * r * 0.82 * (2 - born)
            let by = (y * 0.95 - z * 0.3) * 0.82 * (2 - born)

            let spot = Self.dots[i % Self.dots.count]
            let tx = spot.x, ty = spot.y, wait = 0.06 + spot.u * 0.6
            let raw = Self.clamp((after - wait) / 0.75)
            let k = 1 - pow(1 - raw, 3)
            let swirl = sin(.pi * raw) * 0.55
            let mx = bx + (tx - bx) * k, my = by + (ty - by) * k
            let x = (mx * cos(swirl) - my * sin(swirl)) * radius * pulse
            let yy = (mx * sin(swirl) + my * cos(swirl)) * radius * pulse
            let ball = (1.3 + 1.5 * front) * unit, goal = 4.0 * unit
            let dia = ball * (1 - k) + goal * k
            let rect = CGRect(x: cx + x - dia / 2, y: cy + yy - dia / 2, width: dia, height: dia)
            let path = Path(ellipseIn: rect)
            if k < 1 { g.fill(path, with: .color(Palette.ink.opacity((0.16 + 0.74 * front) * (1 - k) * born))) }
            if k > 0 { g.fill(path, with: .color(Palette.live.opacity(k))) }
        }
        let s = (after - 1.2) / 0.9
        guard s > 0, s < 1, !reduceMotion else { return }
        // Ein paar Punkte lösen sich vom Haken und verglühen.
        for i in 0..<26 {
            let p = Self.dots[(i * 37) % Self.dots.count]
            let w = atan2(p.y, p.x) + Double(i % 5 - 2) * 0.14
            let go = (1 - pow(1 - s, 3)) * (0.3 + Double(i % 4) * 0.1)
            let dia = (3.2 + Double(i % 3) * 1.2) * (1 - s * 0.5)
            let rect = CGRect(x: cx + (p.x + cos(w) * go) * radius - dia / 2, y: cy + (p.y + sin(w) * go) * radius - dia / 2, width: dia, height: dia)
            g.fill(Path(ellipseIn: rect), with: .color((i % 4 == 0 ? Palette.ink : Palette.live).opacity((1 - s) * 0.9)))
        }
    }
}

/// Punkte, die beim Haken nach außen fliegen und leise verglühen (wie die Iris-Punkte).
struct DotBurst: View {
    var color: Color
    @State private var start = Date()

    var body: some View {
        TimelineView(.animation) { ctx in
            Canvas { g, size in
                let t = ctx.date.timeIntervalSince(start)
                let c = CGPoint(x: size.width / 2, y: size.height / 2)
                let n = 28
                for i in 0..<n {
                    let a = Double(i) / Double(n) * .pi * 2 + Double(i % 3) * 0.08
                    let delay = Double(i % 5) * 0.04
                    let p = min(1, max(0, (t - delay) / 1.1))
                    let e = 1 - pow(1 - p, 3)
                    let r = 50 + e * (40 + Double(i % 4) * 9)
                    let alpha = p < 1 ? (1 - p * 0.85) : max(0, 0.15 - (t - 1.1) * 0.1)
                    let d = 3.2 + Double(i % 3) * 1.3
                    let x = c.x + cos(a + t * 0.25) * r, y = c.y + sin(a + t * 0.25) * r
                    g.fill(Path(ellipseIn: CGRect(x: x - d / 2, y: y - d / 2, width: d, height: d)),
                           with: .color((i % 4 == 0 ? Palette.ink : color).opacity(alpha)))
                }
            }
        }
        .onAppear { start = Date() }
        .allowsHitTesting(false)
    }
}


private struct CheckShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.55))
        p.addLine(to: CGPoint(x: r.minX + r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
    }
}

/// Haken zum Schluss: Eine Scheibe in der Objekt-Farbe springt auf, zwei Wellen laufen nach außen,
/// dann zeichnet sich der Haken in einem Zug. Ruhig, rund, ohne Orange.
struct SealCheck: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var color: Color
    var size: CGFloat = 250
    @State private var pop = false
    @State private var draw: CGFloat = 0
    @State private var ripple = false

    var body: some View {
        let disc = size * 0.52
        ZStack {
            ForEach(0..<2, id: \.self) { i in
                Circle().stroke(color.opacity(0.4), lineWidth: 2.5)
                    .frame(width: disc, height: disc)
                    .scaleEffect(ripple ? 1.7 + CGFloat(i) * 0.45 : 1)
                    .opacity(ripple ? 0 : 0.9)
                    .animation(.easeOut(duration: 1.25).delay(0.12 + Double(i) * 0.2), value: ripple)
            }
            Circle()
                .fill(LinearGradient(colors: [color.opacity(0.78), color], startPoint: .topLeading, endPoint: .bottomTrailing))
                .overlay(Circle().strokeBorder(Color.white.opacity(0.28), lineWidth: 1.5))
                .frame(width: disc, height: disc)
                .shadow(color: color.opacity(0.42), radius: 26, y: 12)
                .scaleEffect(pop ? 1 : 0.15)
                .opacity(pop ? 1 : 0)
            CheckShape()
                .trim(from: 0, to: draw)
                .stroke(Color.white, style: StrokeStyle(lineWidth: size * 0.05, lineCap: .round, lineJoin: .round))
                .frame(width: disc * 0.42, height: disc * 0.31)
                .shadow(color: .black.opacity(0.18), radius: 3, y: 2)
            DotBurst(color: color).frame(width: size, height: size)
        }
        .frame(width: size, height: size)
        .onAppear {
            if reduceMotion { pop = true; draw = 1; return }
            withAnimation(.spring(response: 0.5, dampingFraction: 0.58)) { pop = true }
            withAnimation(.easeInOut(duration: 0.5).delay(0.22)) { draw = 1 }
            ripple = true
        }
        .accessibilityHidden(true)
    }
}
