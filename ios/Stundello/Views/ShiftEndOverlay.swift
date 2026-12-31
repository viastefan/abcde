import SwiftUI

struct EndCeremony: Equatable, Identifiable {
    let id = UUID()
    var satz: String
    var duration: String
    var place: String?
    var done = false
    /// Ohne Netz beendet: liegt auf dem iPhone und geht raus, sobald es geht.
    var offline = false
    var seal: ProtocolSeal? = nil
    /// Verdienst dieser Schicht, sobald der Server ihn aus dem vereinbarten Stundenlohn gerechnet hat.
    var wage: Double? = nil
}

/// Schichtende (neu Stefan, 15.12.2026): nur Glas über der App. Die Iris kreist, während der
/// Server sichert, dann fließen ihre Punkte in den Haken. Darunter „Schicht beendet" Buchstabe
/// für Buchstabe, der Satz, Objekt und Zeit und der echte Protokoll-Eintrag mit Prüfsumme.
/// Gleich wie `ShiftEndOverlay.tsx` im Web.
struct ShiftEndOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: EndCeremony
    @State private var step = 0
    @State private var finished = false
    @State private var checkAt: Double?
    @State private var landed = false
    @State private var shown = 0
    @State private var minTimePassed = false

    private var steps: [String] { [T("Zeiten werden geprüft"), T("Standort wird abgeglichen"), T("Protokoll wird gesichert")] }

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            // Genau in der Mitte des Bildschirms (Stefan, 26.12.2026, 23:01), die Taste hängt unten fest. Beim Sichern dreht sich Nellos
            // weiße Kugel, dann zerfließt sie zum Haken: dasselbe Glas, kein Kreis drumherum.
            VStack(spacing: 22) {
                SealMark(size: 104, checkAt: checkAt)
                ZStack {
                    if !finished {
                        Text(steps[min(step, steps.count - 1)]).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                            .id(step).transition(.opacity.combined(with: .offset(y: 8)))
                    }
                    if landed { result }
                }
                .frame(minHeight: 28)
            }
            .animation(.spring(response: 0.6, dampingFraction: 0.86), value: landed)
            .animation(.spring(response: 0.6, dampingFraction: 0.82), value: ceremony.wage)
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, landed ? 40 : 0)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        }
        .overlay(alignment: .bottom) {
            if landed {
                Button { close() } label: {
                    Text(T("Feierabend")).font(.pt(17, .semibold)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                }
                .buttonStyle(PressStyle())
                .modifier(Rise(on: shown > 3))
                .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 12)
            }
        }
        .contentShape(Rectangle())
        .onTapGesture { if landed { close() } }
        .task { await run() }
        .onChange(of: ceremony.done) { _, _ in Task { await tryFinish() } }
    }

    private var result: some View {
        VStack(spacing: 0) {
            LetterRise(text: T("Schicht beendet"), size: 31)
            Text(ceremony.satz).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .padding(.top, 8).padding(.horizontal, 10)
                .modifier(Rise(on: shown > 0))
            if let w = ceremony.wage { Earned(amount: w).padding(.top, 22).transition(.opacity.combined(with: .scale(scale: 0.9))) }
            HStack(spacing: 14) {
                if let p = ceremony.place, !p.isEmpty { SitePhotoBadge(name: p, size: 46) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(ceremony.place ?? T("Schicht")).font(.pt(18, .bold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.92)
                    Text(T("gearbeitet")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                Text(ceremony.duration).font(.pt(20, .semibold)).tracking(-0.4).foregroundStyle(Palette.ink)
                    .lineLimit(1).fixedSize()
            }
            .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 14)
            .cardGround(30)
            .padding(.top, 24)
            .modifier(Rise(on: shown > 1))
            proof.padding(.top, 10).modifier(Rise(on: shown > 2))
        }
    }

    private var proof: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: ceremony.offline ? "iphone" : "checkmark.shield.fill").font(.mark(26, .semibold)).foregroundStyle(Palette.calm).frame(width: 46)
            VStack(alignment: .leading, spacing: 3) {
                Text(ceremony.offline ? T("Auf dem iPhone gesichert") : T("Im Protokoll gesichert")).font(.pt(17, .bold)).foregroundStyle(Palette.ink)
                Text(ceremony.offline ? T("Geht raus, sobald du wieder Netz hast.") : T("Zeiten, Pausen und Ort sind festgeschrieben. Jede spätere Änderung bleibt sichtbar."))
                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if let s = ceremony.seal {
                    HStack(spacing: 12) {
                        Text(T("Eintrag %d", s.no)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
                        Text(grouped(s.checksum)).font(.system(size: 14, weight: .semibold, design: .monospaced)).foregroundStyle(Palette.ink)
                    }
                    .lineLimit(1).minimumScaleFactor(0.92).padding(.top, 5)
                    .accessibilityLabel(T("Prüfsumme") + " " + s.checksum)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 18)
        .cardGround(30)
    }

    private func grouped(_ s: String) -> String {
        let c = Array(s.uppercased())
        return stride(from: 0, to: c.count, by: 4).map { String(c[$0..<min($0 + 4, c.count)]) }.joined(separator: " ")
    }

    private func close() { withAnimation(.schifta) { state.endCeremony = nil } }

    private func run() async {
        for i in 1...2 {
            try? await Task.sleep(nanoseconds: 430_000_000)
            withAnimation(.schifta) { step = i }
            Haptics.select()
        }
        try? await Task.sleep(nanoseconds: 430_000_000)
        minTimePassed = true
        await tryFinish()
    }

    private func tryFinish() async {
        guard minTimePassed, ceremony.done, !finished else { return }
        withAnimation(.easeOut(duration: 0.3)) { finished = true }
        checkAt = Date.timeIntervalSinceReferenceDate
        // Spürbar mitlaufen, während die Punkte den Haken ziehen; zum Schluss zeichnet sich der Haken über ihnen.
        for i in 0..<6 {
            Haptics.tick(0.35 + 0.1 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 100_000_000)
        }
        Haptics.notify(.success)
        landed = true
        try? await Task.sleep(nanoseconds: 260_000_000)
        for i in 1...4 {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.86)) { shown = i }
            try? await Task.sleep(nanoseconds: 110_000_000)
        }
        // Mit Verdienst bleibt etwas mehr Zeit zum Hinschauen.
        try? await Task.sleep(nanoseconds: ceremony.wage == nil ? 8_000_000_000 : 12_000_000_000)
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
/// das S wird zum Haken, nur viel schneller und ohne Taste. Rund zwei Sekunden, Tipp schließt sofort.
struct TaskDoneOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: TaskCeremony
    @State private var finished = false
    @State private var checkAt: Double?
    @State private var landed = false
    @State private var shown = 0

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 22) {
                SealMark(size: 104, checkAt: checkAt)
                if landed { result }
            }
            .animation(.spring(response: 0.5, dampingFraction: 0.86), value: landed)
            .padding(.horizontal, Metrics.pagePadding)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        }
        .contentShape(Rectangle())
        .onTapGesture { if landed { close() } }
        .task { if ceremony.told != nil { await finish() } }
        .onChange(of: ceremony.told) { _, t in if t != nil { Task { await finish() } } }
    }

    private var result: some View {
        VStack(spacing: 0) {
            LetterRise(text: (ceremony.told ?? 0) > 0 ? T("Abgegeben") : T("Aufgabe erledigt"), size: 30)
            Text((ceremony.told ?? 0) > 0 ? T("Bei der Leitung angekommen, sie nimmt sie jetzt ab.") : T("Alles ist gespeichert."))
                .font(.pt(17, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                .padding(.top, 6).modifier(Rise(on: shown > 0))
            HStack(spacing: 14) {
                if let p = ceremony.site, !p.isEmpty { SitePhotoBadge(name: p, size: 46) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(ceremony.title).font(.pt(17, .bold)).foregroundStyle(Palette.ink).lineLimit(2)
                    if let p = ceremony.site, !p.isEmpty { Text(p).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                Text(verbatim: "\(ceremony.areas)/\(ceremony.areas)").font(.pt(20, .heavy)).foregroundStyle(Palette.live).fixedSize()
            }
            .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 14)
            .cardGround(30)
            .padding(.top, 20).modifier(Rise(on: shown > 1))
        }
    }

    private func close() { withAnimation(.easeOut(duration: 0.22)) { if state.taskCeremony?.id == ceremony.id { state.taskCeremony = nil } } }

    private func finish() async {
        guard !finished else { return }
        finished = true
        checkAt = Date.timeIntervalSinceReferenceDate
        for i in 0..<5 {
            Haptics.tick(0.4 + 0.12 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 110_000_000)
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

/// Nellos Kugel fließt zum Haken, der sich dann weiß in die Fläche prägt wie auf der Tageskarte (Stefan, 26.12.2026, 23:43).
struct SealMark: View {
    var size: CGFloat = 104
    let checkAt: Double?
    @State private var sunk = false
    var body: some View {
        ZStack {
            AvenIris(size: size, mood: .thinking, checkAt: checkAt).opacity(sunk ? 0 : 1).scaleEffect(sunk ? 1.12 : 1)
            if sunk { SunkIcon(name: "sf:checkmark", size: size * 0.98).transition(.scale(scale: 0.86).combined(with: .opacity)) }
        }
        .frame(width: size, height: size).allowsHitTesting(false)
        .task(id: checkAt) {
            guard checkAt != nil else { return }
            try? await Task.sleep(for: .milliseconds(640))
            withAnimation(.spring(response: 0.5, dampingFraction: 0.7)) { sunk = true }
        }
    }
}

/// Was die Schicht gebracht hat: der Betrag zählt von null hoch, dazu ein Lichtstreif, der einmal darüberzieht.
private struct Earned: View {
    let amount: Double
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var now = 0.0
    @State private var lit = false
    var body: some View {
        VStack(spacing: 2) {
            CountUp(value: now).font(.pt(46, .bold)).tracking(-1.8).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                .overlay {
                    GeometryReader { g in
                        LinearGradient(colors: [.clear, Palette.calm.opacity(0.75), .clear], startPoint: .leading, endPoint: .trailing)
                            .frame(width: g.size.width * 0.5).offset(x: lit ? g.size.width * 1.1 : -g.size.width * 0.6)
                    }
                    .mask { CountUp(value: now).font(.pt(46, .bold)).tracking(-1.8).lineLimit(1).minimumScaleFactor(0.7) }
                    .allowsHitTesting(false)
                }
            Text(T("brutto verdient")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(Fmt.euro(amount) + " " + T("brutto verdient"))
        .task {
            guard !still else { now = amount; return }
            withAnimation(.timingCurve(0.16, 0.84, 0.3, 1, duration: 1.5)) { now = amount }
            for k in 0..<7 { try? await Task.sleep(for: .milliseconds(120 + k * 28)); Haptics.tick(0.25 + 0.06 * CGFloat(k)) }
            withAnimation(.easeInOut(duration: 0.9)) { lit = true }
        }
    }
}

/// Ein Betrag, der beim Animieren jeden Zwischenwert zeigt.
struct CountUp: View, Animatable {
    var value: Double
    var animatableData: Double { get { value } set { value = newValue } }
    var body: some View { Text(Fmt.euro(value)).monospacedDigit() }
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
                Text(String(c)).font(.fixed(size, .semibold)).foregroundStyle(Palette.ink)
                    .opacity(on ? 1 : 0).blur(radius: on || reduceMotion ? 0 : 7).offset(y: on || reduceMotion ? 0 : 18)
                    .animation(.spring(response: 0.46, dampingFraction: 0.78).delay(Double(i) * 0.026), value: on)
            }
        }
        .kerning(-0.8)
        .lineLimit(1).minimumScaleFactor(0.92)
        .accessibilityElement(children: .ignore).accessibilityLabel(text)
        .onAppear { on = true }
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

/// Der eine große Haken der App: Nellos weiße Kugel erscheint und zerfließt zum Haken aus demselben Glas.
struct SealCheck: View {
    var size: CGFloat = 200
    @State private var at: Double?
    var body: some View {
        SealMark(size: size * 0.56, checkAt: at)
            .frame(width: size, height: size)
            .task { try? await Task.sleep(for: .milliseconds(380)); at = Date.timeIntervalSinceReferenceDate }
    }
}
