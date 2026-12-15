import SwiftUI

struct EndCeremony: Equatable, Identifiable {
    let id = UUID()
    var satz: String
    var duration: String
    var place: String?
    var done = false
}

/// Schichtende wie im Web: die Iris prüft kurz (Zeit, Standort, Protokoll), dann Siegel,
/// „Schicht beendet" und ein anerkennender Satz. Kurz gehalten (~3 s), Tipp schließt.
struct ShiftEndOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: EndCeremony
    @State private var step = 0
    @State private var finished = false
    @State private var checkTrim: CGFloat = 0
    @State private var minTimePassed = false

    private var steps: [String] { [T("Zeiten werden geprüft"), T("Standort wird abgeglichen"), T("Protokoll wird gesichert")] }

    var body: some View {
        ZStack {
            // Wie mobil im Web: nur Glas über der ganzen App, kein eigener Container.
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.35)).ignoresSafeArea()
            VStack(spacing: 26) {
                ZStack {
                    IrisOrb(size: 120, speaking: !finished).opacity(finished ? 0 : 1).scaleEffect(finished ? 0.6 : 1)
                    if finished {
                        DotBurst(color: Palette.live).frame(width: 220, height: 220)
                        Circle().fill(Palette.ink).frame(width: 92, height: 92)
                            .overlay { CheckShape().trim(from: 0, to: checkTrim).stroke(Palette.startGlyph, style: StrokeStyle(lineWidth: 6.5, lineCap: .round, lineJoin: .round)).frame(width: 38, height: 29) }
                            .shadow(color: .black.opacity(0.18), radius: 18, y: 10)
                            .transition(.scale(scale: 0.4).combined(with: .opacity))
                    }
                }
                .frame(height: 200)

                if finished {
                    VStack(spacing: 10) {
                        Text(T("Schicht beendet")).font(.system(size: 34, weight: .heavy)).tracking(-0.9).foregroundStyle(Palette.ink)
                        Text(ceremony.satz).font(.system(size: 18, weight: .semibold)).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                        Text(ceremony.place.map { T("%@ gearbeitet, %@.", ceremony.duration, $0) } ?? T("%@ gearbeitet.", ceremony.duration))
                            .font(.system(size: 18, weight: .heavy)).foregroundStyle(Palette.ink).padding(.top, 4)
                        Label(T("Fälschungssicher im Protokoll gesichert"), systemImage: "lock.fill")
                            .font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                            .padding(.top, 10)
                    }
                    .multilineTextAlignment(.center)
                    .transition(.opacity.combined(with: .move(edge: .bottom)))
                } else {
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(Array(steps.enumerated()), id: \.offset) { i, text in
                            if i <= step {
                                HStack(spacing: 10) {
                                    Image(systemName: i < step ? "checkmark.circle.fill" : "circle.dotted")
                                        .foregroundStyle(i < step ? Palette.live : Palette.faint)
                                        .symbolEffect(.pulse, isActive: i == step)
                                    Text(text).font(Typo.strong).foregroundStyle(i < step ? Palette.ink : Palette.soft)
                                }
                                .transition(.opacity.combined(with: .move(edge: .bottom)))
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, 32)
        }
        .contentShape(Rectangle())
        .onTapGesture { if finished { close() } }
        .sensoryFeedback(.success, trigger: finished)
        .task { await run() }
        .onChange(of: ceremony.done) { _, _ in Task { await tryFinish() } }
    }

    private func close() { withAnimation(.schifta) { state.endCeremony = nil } }

    private func run() async {
        for i in 1...2 {
            try? await Task.sleep(nanoseconds: 650_000_000)
            withAnimation(.schifta) { step = i }
        }
        try? await Task.sleep(nanoseconds: 650_000_000)
        minTimePassed = true
        await tryFinish()
    }

    private func tryFinish() async {
        guard minTimePassed, ceremony.done, !finished else { return }
        withAnimation(.schifta) { step = 3; finished = true }
        withAnimation(.easeOut(duration: 0.5).delay(0.15)) { checkTrim = 1 }
        try? await Task.sleep(nanoseconds: 3_600_000_000)
        if state.endCeremony?.id == ceremony.id { close() }
    }
}

private struct CheckShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.midY + 2))
        p.addLine(to: CGPoint(x: r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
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
