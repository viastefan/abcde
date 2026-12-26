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
/// Gleich wie `ShiftEndOverlay.tsx` im Web.
struct ShiftEndOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: EndCeremony
    @State private var step = 0
    @State private var finished = false
    @State private var sealed = false
    @State private var checkAt: Double?
    @State private var landed = false
    @State private var shown = 0
    @State private var minTimePassed = false

    private var steps: [String] { [T("Zeiten werden geprüft"), T("Standort wird abgeglichen"), T("Protokoll wird gesichert")] }

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                // Beim Sichern malt sich das S; zum Schluss ein neuer Haken
                // in der Farbe des Objekt-Typs (Stefan, 16.12.2026).
                ZStack {
                    // Die Iris kreist beim Sichern, dann fließen ihre Punkte in den Haken (Stefan, 18.12.2026).
                    AvenIris(size: 150, mood: .thinking, checkAt: checkAt, checkSize: 250)
                        .opacity(sealed ? 0 : 1)
                        .animation(.easeOut(duration: 0.4), value: sealed)
                        .allowsHitTesting(false)
                    if sealed { SealCheck(size: 250) }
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
                        Text(T("Feierabend")).font(.pt(18, .heavy)).foregroundStyle(Palette.keyGlyph)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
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
                    Text(ceremony.place ?? T("Schicht")).font(.pt(18, .bold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.92)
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
                    .lineLimit(1).minimumScaleFactor(0.92).padding(.top, 5)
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
        sealed = true
        Haptics.notify(.success)
        landed = true
        try? await Task.sleep(nanoseconds: 260_000_000)
        for i in 1...4 {
            withAnimation(.spring(response: 0.5, dampingFraction: 0.86)) { shown = i }
            try? await Task.sleep(nanoseconds: 110_000_000)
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
/// das S wird zum Haken, nur viel schneller und ohne Taste. Rund zwei Sekunden, Tipp schließt sofort.
struct TaskDoneOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: TaskCeremony
    @State private var finished = false
    @State private var sealed = false
    @State private var checkAt: Double?
    @State private var landed = false
    @State private var shown = 0

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                ZStack {
                    AvenIris(size: 130, mood: .thinking, checkAt: checkAt, checkSize: 220)
                        .opacity(sealed ? 0 : 1)
                        .animation(.easeOut(duration: 0.3), value: sealed)
                        .allowsHitTesting(false)
                    if sealed { SealCheck(size: 220) }
                }
                .frame(width: 220, height: 220)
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
            LetterRise(text: (ceremony.told ?? 0) > 0 ? T("Abgegeben") : T("Aufgabe erledigt"), size: 36)
            Text((ceremony.told ?? 0) > 0 ? T("Bei der Leitung angekommen, sie nimmt sie jetzt ab.") : T("Alles ist gespeichert."))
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
        checkAt = Date.timeIntervalSinceReferenceDate
        for i in 0..<5 {
            Haptics.tick(0.4 + 0.12 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 110_000_000)
        }
        sealed = true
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
                Text(String(c)).font(.fixed(size, .heavy)).foregroundStyle(Palette.ink)
                    .opacity(on ? 1 : 0).blur(radius: on || reduceMotion ? 0 : 7).offset(y: on || reduceMotion ? 0 : 18)
                    .animation(.spring(response: 0.46, dampingFraction: 0.78).delay(Double(i) * 0.026), value: on)
            }
        }
        .kerning(-1.2)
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

/// Haken zum Schluss (Stefan, 17.12.2026, 21:44 Uhr): nur der Haken im Markenverlauf, kein Kreis, keine Welle.
/// Er zeichnet sich in einem weichen Zug, federt dabei leicht auf und bekommt einen zarten Schein.
struct SealCheck: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var size: CGFloat = 250
    @State private var draw: CGFloat = 0
    @State private var rise = false
    @State private var glow = false

    private var gradient: LinearGradient {
        LinearGradient(colors: [Color(hex: 0x06163A), Color(hex: 0x064588), Color(hex: 0x587490)], startPoint: .topLeading, endPoint: .bottomTrailing)
    }

    var body: some View {
        let w = size * 0.44, h = size * 0.33
        ZStack {
            CheckShape()
                .trim(from: 0, to: draw)
                .stroke(gradient, style: StrokeStyle(lineWidth: size * 0.075, lineCap: .round, lineJoin: .round))
                .frame(width: w, height: h)
                .shadow(color: Color(hex: 0x38495B).opacity(glow ? 0.34 : 0), radius: size * 0.09, y: size * 0.035)
                .scaleEffect(rise ? 1 : 0.86)
                .opacity(rise ? 1 : 0)
        }
        .frame(width: size, height: size)
        .onAppear {
            if reduceMotion { draw = 1; rise = true; glow = true; return }
            withAnimation(.easeOut(duration: 0.28)) { rise = true }
            withAnimation(.timingCurve(0.45, 0, 0.2, 1, duration: 0.7).delay(0.06)) { draw = 1 }
            withAnimation(.easeOut(duration: 0.9).delay(0.35)) { glow = true }
        }
        .accessibilityHidden(true)
    }
}
