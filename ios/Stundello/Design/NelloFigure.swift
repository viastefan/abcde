import SwiftUI

/// Nello als Figur (Stefan, 31.12.2026, 02:09): das weiche S mit zwei Augen. Steht dort, wo sonst viel Text stünde, und lebt:
/// atmet, blinzelt, winkt. Im Gespräch bleibt die Kugel (`AvenIris`) Nellos Zeichen.
/// Seit 01.01.2027, 14:03 mit Gefühlen: er freut sich, zwinkert, staunt, schaut sich um und tanzt, beim Antippen jedes Mal anders.
/// Ausgeschaltet (`off`) ist er traurig und versteckt sich halb hinter der Kante darunter.
/// Die Bilder `nello-*` sind deckungsgleich zugeschnitten; `nello-gesicht` deckt die Augen ab, die Blicke darüber sind gezeichnet.
struct NelloFigure: View {
    enum Pose: String, CaseIterable {
        case stand = "nello-steht"
        case wave = "nello-winkt"
        case thumb = "nello-daumen"
    }
    enum Look: Equatable { case plain, shut, happy, wink, wow, sad, left, right }
    private enum Act: CaseIterable { case wink, thumb, wave, wow, dance, happy }

    var size: CGFloat = 140
    /// Zählt hoch, wenn etwas geklappt hat: Nello hüpft und freut sich.
    var cheer: Int = 0
    /// Winkt von selbst ab und zu.
    var waves = true
    /// Ausgeschaltet: traurig, halb versteckt.
    var off = false

    @State private var pose: Pose = .stand
    @State private var look: Look = .plain
    @State private var hop: CGFloat = 0
    @State private var tilt: Double = 0
    /// Wie tief er sich gerade duckt (0 steht ganz da, 1 ist weg).
    @State private var duck: CGFloat = 0
    @State private var bag: [Act] = []
    @State private var turn = 0
    @Environment(\.accessibilityReduceMotion) private var calm

    private static let half: CGFloat = 0.47

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: calm)) { time in
            let seconds = time.date.timeIntervalSinceReferenceDate
            let breath: CGFloat = calm ? 0 : CGFloat(sin(seconds * (off ? 1.3 : 2.1)))
            figure(breath)
        }
        .frame(width: size * 1.1, height: size * 1.05 * (off ? 1 - Self.half : 1), alignment: .top)
        // Unter der Kante ist nichts mehr zu sehen; oben und an den Seiten bleibt Platz zum Hüpfen.
        .mask { Rectangle().padding(.top, -size).padding(.horizontal, -size).padding(.bottom, off ? 0 : -size) }
        .contentShape(Rectangle())
        .onTapGesture { Haptics.tap(); tapped() }
        .accessibilityElement()
        .accessibilityLabel(off ? T("Nello ist aus") : T("Nello"))
        .accessibilityAddTraits(.isImage)
        .onChange(of: cheer) { _, _ in if !off { play(Bool.random() ? .thumb : .happy) } }
        .onChange(of: off) { _, now in mood(now) }
        .onAppear { if off { look = .sad; tilt = -5 } }
        .task(id: [calm, off]) { await live() }
    }

    private func figure(_ breath: CGFloat) -> some View {
        let wide: CGFloat = 1 + 0.010 * breath
        let tall: CGFloat = 1 - 0.012 * breath
        let ground: CGFloat = 0.54 + 0.012 * breath - hop * 1.1
        return ZStack(alignment: .bottom) {
            Ellipse().fill(Color.black.opacity(off ? 0 : hop > 0.04 ? 0.07 : 0.12))
                .frame(width: size * ground, height: size * 0.06)
                .blur(radius: 6)
            ZStack {
                ForEach(Pose.allCases, id: \.self) { one in
                    Image(one.rawValue).resizable().interpolation(.high).scaledToFit().opacity(pose == one ? 1 : 0)
                }
                if look != .plain {
                    Image("nello-gesicht").resizable().interpolation(.high).scaledToFit()
                    NelloEyes(look: look).frame(width: size, height: size)
                }
            }
            .frame(width: size, height: size)
            .saturation(off ? 0.25 : 1).brightness(off ? -0.05 : 0)
            .scaleEffect(x: wide, y: tall, anchor: .bottom)
            .rotationEffect(.degrees(tilt), anchor: .bottom)
            .offset(y: -size * hop + size * duck)
            .padding(.bottom, size * 0.02)
        }
        .frame(width: size * 1.1, height: size * 1.05, alignment: .bottom)
    }

    /// Von selbst: blinzeln, dazwischen winken, zwinkern oder sich umsehen. Ausgeschaltet lugt er nur ab und zu hervor.
    @MainActor private func live() async {
        guard !calm else { return }
        if !off, waves { try? await Task.sleep(for: .milliseconds(700)); if Task.isCancelled { return }; await wave() }
        var round = 0
        while !Task.isCancelled {
            try? await Task.sleep(for: .milliseconds(Int.random(in: 2100...3800)))
            if Task.isCancelled { return }
            round += 1
            let mine = turn
            if off {
                withAnimation(.easeInOut(duration: 0.5)) { duck = round % 2 == 0 ? 0.10 : 0 }
                continue
            }
            guard pose == .stand, look == .plain, hop == 0 else { continue }
            look = .shut
            try? await Task.sleep(for: .milliseconds(120))
            guard mine == turn else { continue }
            look = .plain
            guard waves, round % 2 == 0 else { continue }
            switch round % 8 {
            case 2: await glance()
            case 4: await wave()
            case 6: look = .wink; try? await Task.sleep(for: .milliseconds(700)); if mine == turn { look = .plain }
            default: withAnimation(.easeInOut(duration: 0.3)) { look = .happy; tilt = 4 }
                try? await Task.sleep(for: .milliseconds(1100)); if mine == turn { withAnimation(.easeInOut(duration: 0.3)) { look = .plain; tilt = 0 } }
            }
        }
    }

    @MainActor private func glance() async {
        let mine = turn
        for (l, t) in [(Look.left, -2.0), (.right, 2.0), (.plain, 0.0)] {
            guard mine == turn else { return }
            look = l
            withAnimation(.easeInOut(duration: 0.3)) { tilt = t }
            try? await Task.sleep(for: .milliseconds(620))
        }
    }

    @MainActor private func wave() async {
        let mine = turn
        withAnimation(.easeInOut(duration: 0.14)) { pose = .wave; look = .happy }
        for lean in [3.0, -2.0, 3.0, -1.5, 0.0] {
            guard mine == turn else { return }
            withAnimation(.easeInOut(duration: 0.26)) { tilt = lean }
            try? await Task.sleep(for: .milliseconds(260))
        }
        try? await Task.sleep(for: .milliseconds(420))
        if mine == turn { rest() }
    }

    private func rest() { withAnimation(.easeInOut(duration: 0.18)) { pose = .stand; look = .plain; tilt = 0 } }

    private func tapped() {
        if off {
            // Er erschrickt, duckt sich ganz weg und lugt langsam wieder hervor.
            withAnimation(.easeIn(duration: 0.18)) { duck = 0.5 }
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(900))
                withAnimation(.easeOut(duration: 0.9)) { duck = 0 }
            }
            return
        }
        // Jedes Gefühl kommt einmal dran, bevor sich eines wiederholt.
        if bag.isEmpty { bag = Act.allCases.shuffled() }
        play(bag.removeLast())
    }

    private func play(_ act: Act) {
        turn += 1
        let mine = turn
        func jump(_ h: CGFloat) {
            guard !calm else { return }
            withAnimation(.spring(response: 0.24, dampingFraction: 0.58)) { hop = h }
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(230))
                withAnimation(.spring(response: 0.4, dampingFraction: 0.56)) { hop = 0 }
            }
        }
        Task { @MainActor in
            withAnimation(.easeInOut(duration: 0.12)) { pose = .stand; tilt = 0 }
            switch act {
            case .thumb: pose = .thumb; look = .happy; jump(0.13); try? await Task.sleep(for: .milliseconds(1500))
            case .wink: look = .wink; withAnimation(.spring(response: 0.3, dampingFraction: 0.6)) { tilt = calm ? 0 : 7 }; try? await Task.sleep(for: .milliseconds(1000))
            case .wow: look = .wow; jump(0.18); try? await Task.sleep(for: .milliseconds(1200))
            case .happy: look = .happy; jump(0.10); try? await Task.sleep(for: .milliseconds(380)); if mine == turn { jump(0.07) }; try? await Task.sleep(for: .milliseconds(900))
            case .wave: await wave(); return
            case .dance:
                look = .happy
                if calm { try? await Task.sleep(for: .milliseconds(1000)) }
                else { for (i, lean) in [9.0, -9.0, 9.0, -9.0, 0.0].enumerated() {
                    guard mine == turn else { return }
                    pose = i % 2 == 0 ? .wave : .stand
                    withAnimation(.spring(response: 0.26, dampingFraction: 0.62)) { tilt = lean; hop = i % 2 == 0 ? 0.05 : 0 }
                    try? await Task.sleep(for: .milliseconds(240))
                }; withAnimation(.easeOut(duration: 0.2)) { hop = 0 } }
            }
            if mine == turn { rest() }
        }
    }

    private func mood(_ off: Bool) {
        turn += 1
        withAnimation(.spring(response: 0.5, dampingFraction: 0.75)) {
            pose = .stand; hop = 0; duck = 0
            look = off ? .sad : .plain; tilt = off ? -5 : 0
        }
        if !off { play(.happy) }
    }
}

/// Die gezeichneten Blicke, genau auf der Stelle der genähten Augen.
private struct NelloEyes: View {
    let look: NelloFigure.Look

    var body: some View {
        Canvas { c, s in
            let w = s.width, ink = GraphicsContext.Shading.color(Color(hex: 0x17181A))
            let eyes: [CGFloat] = [0.373, 0.492]
            let y: CGFloat = 0.327
            func bar(_ x: CGFloat, _ y: CGFloat, _ bw: CGFloat, _ bh: CGFloat, turn: Double = 0) {
                var g = c
                g.translateBy(x: x * w, y: y * w); g.rotate(by: .degrees(turn))
                let r = CGRect(x: -bw * w / 2, y: -bh * w / 2, width: bw * w, height: bh * w)
                g.fill(Path(roundedRect: r, cornerRadius: min(r.width, r.height) * 0.36), with: ink)
            }
            /// Lachendes Auge: ein Bogen nach oben.
            func arc(_ x: CGFloat) {
                var p = Path()
                p.move(to: CGPoint(x: (x - 0.036) * w, y: (y + 0.020) * w))
                p.addQuadCurve(to: CGPoint(x: (x + 0.036) * w, y: (y + 0.020) * w), control: CGPoint(x: x * w, y: (y - 0.052) * w))
                c.stroke(p, with: ink, style: StrokeStyle(lineWidth: 0.027 * w, lineCap: .round))
            }
            switch look {
            case .plain: break
            case .shut: for x in eyes { bar(x, y + 0.006, 0.062, 0.018) }
            case .happy: for x in eyes { arc(x) }
            case .wink: bar(eyes[0], y, 0.048, 0.124); arc(eyes[1])
            case .wow: for x in eyes { c.fill(Path(ellipseIn: CGRect(x: (x - 0.037) * w, y: (y - 0.064) * w, width: 0.074 * w, height: 0.128 * w)), with: ink)
                c.fill(Path(ellipseIn: CGRect(x: (x - 0.004) * w, y: (y - 0.044) * w, width: 0.022 * w, height: 0.030 * w)), with: .color(.white.opacity(0.92))) }
            case .left, .right: for x in eyes { bar(x + (look == .left ? -0.020 : 0.020), y, 0.046, 0.118) }
            case .sad:
                // Kleinere Augen, der Blick nach unten, die Brauen innen hoch.
                for (i, x) in eyes.enumerated() { bar(x, y + 0.026, 0.044, 0.078); bar(x + (i == 0 ? -0.006 : 0.006), y - 0.046, 0.066, 0.016, turn: i == 0 ? -24 : 24) }
            }
        }
        .allowsHitTesting(false)
    }
}

#if DEBUG
/// Ein einzelner Blick, für den Prüfstand.
struct NelloFace: View {
    let look: NelloFigure.Look
    var body: some View { ZStack { Image("nello-steht").resizable().scaledToFit(); Image("nello-gesicht").resizable().scaledToFit(); NelloEyes(look: look) }.frame(width: 76, height: 76) }
}
#endif
