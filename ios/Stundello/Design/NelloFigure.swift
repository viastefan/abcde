import SwiftUI

/// Nello als Figur (Stefan, 31.12.2026, 02:09): das weiche S mit zwei Augen. Steht dort, wo sonst viel Text stünde, und lebt:
/// atmet, blinzelt, winkt ab und zu und zeigt den Daumen, wenn etwas geklappt hat. Im Gespräch bleibt die Kugel (`AvenIris`) Nellos Zeichen.
/// Die Bilder `nello-*` sind deckungsgleich zugeschnitten (Quelle: fünf Aufnahmen von Stefan), deshalb darf man sie übereinanderlegen.
struct NelloFigure: View {
    enum Pose: String, CaseIterable {
        case stand = "nello-steht"
        case wave = "nello-winkt"
        case thumb = "nello-daumen"
    }

    var size: CGFloat = 140
    /// Zählt hoch, wenn etwas geklappt hat: Nello hüpft und zeigt den Daumen.
    var cheer: Int = 0
    /// Winkt von selbst ab und zu.
    var waves = true

    @State private var pose: Pose = .stand
    @State private var shut = false
    @State private var hop = false
    @State private var tilt: Double = 0
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: calm)) { time in
            let seconds = time.date.timeIntervalSinceReferenceDate
            let breath: CGFloat = calm ? 0 : CGFloat(sin(seconds * 2.1))
            figure(breath)
        }
        .frame(width: size, height: size * 1.05)
        .contentShape(Rectangle())
        .onTapGesture { Haptics.tap(); react() }
        .accessibilityElement()
        .accessibilityLabel(T("Nello"))
        .accessibilityAddTraits(.isImage)
        .onChange(of: cheer) { _, _ in react() }
        .task(id: calm) { await live() }
    }

    private func figure(_ breath: CGFloat) -> some View {
        let wide: CGFloat = 1 + 0.010 * breath
        let tall: CGFloat = 1 - 0.012 * breath
        let ground: CGFloat = hop ? 0.40 : 0.54 + 0.012 * breath
        return ZStack(alignment: .bottom) {
            Ellipse().fill(Color.black.opacity(hop ? 0.07 : 0.12))
                .frame(width: size * ground, height: size * 0.06)
                .blur(radius: 6)
            ZStack {
                ForEach(Pose.allCases, id: \.self) { one in
                    Image(one.rawValue).resizable().interpolation(.high).scaledToFit().opacity(pose == one ? 1 : 0)
                }
                Image("nello-blinzelt").resizable().interpolation(.high).scaledToFit().opacity(shut ? 1 : 0)
            }
            .frame(width: size, height: size)
            .scaleEffect(x: wide, y: tall, anchor: .bottom)
            .rotationEffect(.degrees(tilt), anchor: .bottom)
            .offset(y: hop ? -size * 0.13 : 0)
            .padding(.bottom, size * 0.02)
        }
    }

    /// Blinzeln und Winken, solange die Figur zu sehen ist.
    @MainActor private func live() async {
        guard !calm else { return }
        var round = 0
        while !Task.isCancelled {
            try? await Task.sleep(for: .milliseconds(Int.random(in: 2300...4200)))
            if Task.isCancelled { return }
            round += 1
            shut = true
            try? await Task.sleep(for: .milliseconds(120))
            shut = false
            if waves, round % 3 == 0, pose == .stand, !hop { await wave() }
        }
    }

    @MainActor private func wave() async {
        withAnimation(.easeInOut(duration: 0.14)) { pose = .wave }
        for lean in [3.0, -2.0, 3.0, -1.5, 0.0] {
            withAnimation(.easeInOut(duration: 0.26)) { tilt = lean }
            try? await Task.sleep(for: .milliseconds(260))
        }
        try? await Task.sleep(for: .milliseconds(420))
        if pose == .wave { withAnimation(.easeInOut(duration: 0.18)) { pose = .stand } }
    }

    /// Daumen hoch mit einem kleinen Hüpfer.
    private func react() {
        if calm {
            pose = .thumb
        } else {
            withAnimation(.easeInOut(duration: 0.12)) { pose = .thumb; tilt = 0 }
            withAnimation(.spring(response: 0.24, dampingFraction: 0.58)) { hop = true }
        }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(230))
            withAnimation(.spring(response: 0.4, dampingFraction: 0.56)) { hop = false }
            try? await Task.sleep(for: .milliseconds(1400))
            if pose == .thumb, !hop { withAnimation(.easeInOut(duration: 0.18)) { pose = .stand } }
        }
    }
}
