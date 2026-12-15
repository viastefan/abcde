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

    private var steps: [String] { [T("Zeiten werden geprüft"), T("Standort wird abgeglichen"), T("Protokoll wird gesichert")] }

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                DotSeal(size: 250, done: finished)
                ZStack(alignment: .top) {
                    if !finished {
                        Text(steps[min(step, steps.count - 1)]).font(.system(size: 19, weight: .bold)).foregroundStyle(Palette.soft)
                            .id(step).transition(.opacity.combined(with: .offset(y: 8)))
                    }
                    if landed { result }
                }
                .frame(minHeight: 60, alignment: .top)
                .padding(.top, 6)
                Spacer(minLength: 0)
                if landed {
                    Button { close() } label: {
                        Text(T("Feierabend")).font(.system(size: 18, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                            .frame(maxWidth: .infinity, minHeight: 58).background(Palette.ink, in: Capsule())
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
            Text(ceremony.satz).font(.system(size: 18, weight: .semibold)).foregroundStyle(Palette.soft)
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8).padding(.horizontal, 10)
                .modifier(Rise(on: shown > 0))
            HStack(spacing: 14) {
                if let p = ceremony.place, !p.isEmpty { SitePhotoBadge(name: p, size: 46) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(ceremony.place ?? T("Schicht")).font(.system(size: 18, weight: .bold)).foregroundStyle(Palette.ink).lineLimit(2)
                    Text(T("gearbeitet")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 8)
                Text(ceremony.duration).font(.system(size: 22, weight: .heavy)).tracking(-0.5).monospacedDigit().foregroundStyle(Palette.ink)
                    .lineLimit(1).fixedSize()
            }
            .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 14)
            .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            .padding(.top, 24)
            .modifier(Rise(on: shown > 1))
            proof.padding(.top, 10).modifier(Rise(on: shown > 2))
        }
    }

    private var proof: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "checkmark.shield.fill").font(.system(size: 30, weight: .semibold)).foregroundStyle(Palette.ink).frame(width: 46)
            VStack(alignment: .leading, spacing: 3) {
                Text(T("Im Protokoll gesichert")).font(.system(size: 17, weight: .bold)).foregroundStyle(Palette.ink)
                Text(T("Zeiten, Pausen und Ort sind festgeschrieben. Jede spätere Änderung bleibt sichtbar."))
                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if let s = ceremony.seal {
                    HStack(spacing: 12) {
                        Text(T("Eintrag %d", s.no)).font(.system(size: 14, weight: .semibold)).foregroundStyle(Palette.soft)
                        Text(grouped(s.checksum)).font(.system(size: 14, weight: .semibold, design: .monospaced)).foregroundStyle(Palette.ink)
                    }
                    .lineLimit(1).minimumScaleFactor(0.8).padding(.top, 5)
                    .accessibilityLabel(T("Prüfsumme") + " " + s.checksum)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 18)
        .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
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

/// Iris wird zum Haken: Kugel aus Punkten, die entlang der Linie in einen kräftigen Haken
/// fließt, der Rest legt sich als Ring darum.
struct DotSeal: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var size: CGFloat = 230
    var done: Bool
    @State private var start = Date.timeIntervalSinceReferenceDate
    @State private var doneAt: Double?

    private static let count = 620
    private static let golden: Double = .pi * (3 - 5.0.squareRoot())
    private static let a = CGPoint(x: -0.44, y: 0.03), b = CGPoint(x: -0.13, y: 0.35), c = CGPoint(x: 0.48, y: -0.33)
    private static let lanes = 5, perLane = 27, ring = 84
    private static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }
    private static func frac(_ v: Double) -> Double { v - v.rounded(.down) }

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

    /// Punkt im Haken: u entlang der Linie, v quer dazu.
    private static func mark(_ u: Double, _ v: Double) -> (Double, Double) {
        let l1 = hypot(Double(b.x - a.x), Double(b.y - a.y)), l2 = hypot(Double(c.x - b.x), Double(c.y - b.y))
        let cut = l1 / (l1 + l2)
        let p = u < cut ? a : b, q = u < cut ? b : c
        let k = u < cut ? u / cut : (u - cut) / (1 - cut)
        let len = u < cut ? l1 : l2
        let dx = Double(q.x - p.x), dy = Double(q.y - p.y)
        return (Double(p.x) + dx * k - dy / len * v * 0.2, Double(p.y) + dy * k + dx / len * v * 0.2)
    }

    private func draw(_ g: inout GraphicsContext, _ canvas: CGSize, _ now: Double) {
        let t = now - start
        let after: Double = doneAt.map { reduceMotion ? 9 : now - $0 } ?? -1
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

            let isCheck = i % 10 < 6
            var tx = 0.0, ty = 0.0, wait = 0.0
            if isCheck {
                let n = (i * 7) % (Self.lanes * Self.perLane)
                let u = (Double(n / Self.lanes) + 0.5) / Double(Self.perLane)
                let v = Double(n % Self.lanes) / Double(Self.lanes - 1) - 0.5
                (tx, ty) = Self.mark(u, v)
                wait = 0.08 + u * 0.6
            } else {
                let w = Double((i * 5) % Self.ring) / Double(Self.ring) * 2 * .pi + t * 0.12
                tx = cos(w); ty = sin(w)
                wait = Self.frac(d * 0.381966) * 0.5
            }
            let raw = Self.clamp((after - wait) / 0.75)
            let k = 1 - pow(1 - raw, 3)
            let swirl = sin(.pi * raw) * 0.55
            let mx = bx + (tx - bx) * k, my = by + (ty - by) * k
            let x = (mx * cos(swirl) - my * sin(swirl)) * radius * pulse
            let yy = (mx * sin(swirl) + my * cos(swirl)) * radius * pulse
            let ball = (1.3 + 1.5 * front) * unit, goal = (isCheck ? 3.7 : 2.3) * unit
            let dia = ball * (1 - k) + goal * k
            let rect = CGRect(x: cx + x - dia / 2, y: cy + yy - dia / 2, width: dia, height: dia)
            let path = Path(ellipseIn: rect)
            if k < 1 { g.fill(path, with: .color(Palette.ink.opacity((0.16 + 0.74 * front) * (1 - k) * born))) }
            if k > 0 { g.fill(path, with: .color((isCheck ? Palette.live : Palette.ink).opacity((isCheck ? 1 : 0.42) * k))) }
        }
        let s = (after - 1.2) / 0.9
        guard s > 0, s < 1, !reduceMotion else { return }
        for i in 0..<32 {
            let w = Double(i) / 32 * 2 * .pi + Double(i % 3) * 0.07
            let rr = radius * (1.08 + (1 - pow(1 - s, 3)) * (0.18 + Double(i % 4) * 0.05))
            let dia = (3.2 + Double(i % 3) * 1.2) * (1 - s * 0.5)
            let rect = CGRect(x: cx + cos(w) * rr - dia / 2, y: cy + sin(w) * rr - dia / 2, width: dia, height: dia)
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
