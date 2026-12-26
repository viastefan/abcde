import SwiftUI

/// Erster Bildschirm: Anmelden oder die Demo ansehen. Datenschutz und
/// Impressum sind schon hier erreichbar.
struct WelcomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var showLogin = false
    @State private var showDemoChoice = false
    @State private var demoLoading = false

    /// 0 = noch unter dem Startbild, 1 = das S malt sich, 2 = der Satz kommt, 3 = die Knöpfe.
    @State private var stage = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.colorScheme) private var scheme

    private var words: [String] { T("Schichten, die einfach laufen.").split(separator: " ").map(String.init) }

    var body: some View {
        GeometryReader { geo in
            let mark = min(geo.size.width * 0.5, geo.size.height * 0.3)
            VStack(spacing: 0) {
                // Das S malt sich groß in einem Zug (Stefan, 17.12.2026), darunter der Satz.
                Color.clear
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .overlay {
                        if stage > 0 {
                            // Das Glas-Zeichen aus dem Ladebild, mit dem Licht, das hindurchläuft (Stefan, 26.12.2026, 06:26).
                            GlowingMark(dark: scheme == .dark, calm: calm, height: mark)
                                .shadow(color: Color(hex: 0x263A50).opacity(scheme == .dark ? 0 : 0.16), radius: 30, y: 20)
                                .transition(.opacity.combined(with: .scale(scale: 0.94)))
                        }
                    }
                sentence
                VStack(spacing: 14) {
                    PrimaryButton(title: T("Anmelden"), solid: true) { showLogin = true }
                    QuietButton(title: T("Demo ansehen"), isLoading: demoLoading) { showDemoChoice = true }
                    HStack(spacing: 24) {
                        Link(T("Datenschutz"), destination: AppConfig.privacyURL).frame(minHeight: 44)
                        Link(T("Impressum"), destination: AppConfig.imprintURL).frame(minHeight: 44)
                    }
                    .font(Typo.small)
                    .foregroundStyle(Palette.soft)
                }
                .padding(.top, 30)
                .opacity(stage >= 3 ? 1 : 0).offset(y: stage >= 3 ? 0 : 44)
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.bottom, 6)
        }
        // Oben ein ruhiger Film aus Licht in den Markenfarben, der nach unten in den Grund verblasst (Stefan, 19.12.2026).
        .background(alignment: .top) {
            WelcomeFilm()
                .frame(height: UIScreen.main.bounds.height * 0.68)
                .opacity(stage > 0 ? 1 : 0)
                .animation(.easeOut(duration: 1.4), value: stage > 0)
                .ignoresSafeArea()
        }
        .background(Palette.paper.ignoresSafeArea())
        .task { await perform() }
        .sheet(isPresented: $showLogin) {
            LoginView()
                .schiftaSheet()
        }
        .confirmationDialog(T("Demo ansehen"), isPresented: $showDemoChoice, titleVisibility: .visible) {
            Button(T("Als Leitung")) { startDemo(asWorker: false) }
            Button(T("Als Putzfee")) { startDemo(asWorker: true) }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("Eine Beispiel-Firma mit Beispiel-Daten. Du brauchst dafür kein Konto."))
        }
    }

    /// Ein Satz, Wort für Wort aus der Unschärfe. Der Platz steht von Anfang an fest.
    private var sentence: some View {
        WrapRow(spacing: 11, rows: -4) {
            ForEach(Array(words.enumerated()), id: \.offset) { i, w in
                Text(w).font(.pt(46, .heavy)).tracking(-1.6).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                    .blur(radius: stage >= 2 ? 0 : 14)
                    .opacity(stage >= 2 ? 1 : 0)
                    .offset(y: stage >= 2 ? 0 : 34)
                    .animation(calm ? nil : .spring(response: 0.7, dampingFraction: 0.82).delay(Double(i) * 0.13), value: stage >= 2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(T("Schichten, die einfach laufen."))
        .accessibilityAddTraits(.isHeader)
    }

    private func perform() async {
        guard stage == 0 else { return }
        if calm { stage = 3; return }
        // Kurz warten, bis sich das Startbild geöffnet hat.
        try? await Task.sleep(nanoseconds: 750_000_000)
        stage = 1
        for i in 0..<9 {
            Haptics.tick(0.26 + 0.07 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 120_000_000)
        }
        Haptics.firm()
        stage = 2
        for _ in words {
            try? await Task.sleep(nanoseconds: 130_000_000)
            Haptics.tick(0.3)
        }
        withAnimation(.spring(response: 0.6, dampingFraction: 0.86)) { stage = 3 }
    }

    private func startDemo(asWorker: Bool) {
        guard !demoLoading else { return }
        demoLoading = true
        Task {
            do {
                try await state.signInDemo(asWorker: asWorker)
            } catch {
                state.notice = error.localizedDescription
            }
            demoLoading = false
        }
    }
}

/// Der Film hinter dem S: vier weiche Lichter in Navy, Markenblau, Cyan und Eisblau, die langsam
/// hin und her wandern, wie ein ruhiger Atem. Kein Video (nichts zu laden, läuft sofort und endlos),
/// nach unten blasst er in den Grund aus, damit die Überschrift frei steht. Wer Bewegung reduziert
/// hat, sieht ein Standbild.
private struct WelcomeFilm: View {
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.colorScheme) private var scheme

    private struct Light { let x, y, r, dx, dy: CGFloat; let period: Double; let color: UInt32; let alpha: Double }
    // Das ganz helle Blau des Hellmodus, weit ausgebreitet (Stefan, 19.12.2026, 20:49 Uhr): kein Pfirsich, kein schweres Navy.
    private static let lights: [Light] = [
        // 26.12.2026: Graublau und Sand, ruhig und hell; kein kräftiges Blau mehr.
        Light(x: 0.14, y: 0.10, r: 0.86, dx: 0.30, dy: 0.16, period: 14, color: 0xB7C8DA, alpha: 0.46),
        Light(x: 0.92, y: 0.22, r: 0.80, dx: -0.36, dy: 0.20, period: 17, color: 0xF1E7D6, alpha: 0.70),
        Light(x: 0.40, y: 0.62, r: 0.74, dx: 0.28, dy: -0.22, period: 19, color: 0x9DB4CC, alpha: 0.22),
        Light(x: 0.82, y: 0.70, r: 0.70, dx: -0.30, dy: -0.16, period: 13, color: 0xE0E7EE, alpha: 0.70),
    ]

    var body: some View {
        let dim = scheme == .dark ? 0.7 : 1.0
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: calm)) { time in
            let t = calm ? 0 : time.date.timeIntervalSinceReferenceDate
            Canvas { context, size in
                for l in Self.lights {
                    // 0 … 1 … 0 ohne Sprung: jedes Licht wandert in seinem eigenen Tempo hin und zurück.
                    let k = CGFloat(0.5 - 0.5 * cos(t * .pi / l.period))
                    let c = CGPoint(x: (l.x + l.dx * k) * size.width, y: (l.y + l.dy * k) * size.height)
                    let r = l.r * size.width
                    let tone = Color(hex: l.color)
                    let a = l.alpha * dim
                    let glow = Gradient(stops: [
                        .init(color: tone.opacity(a), location: 0),
                        .init(color: tone.opacity(a * 0.55), location: 0.45),
                        .init(color: tone.opacity(0), location: 1),
                    ])
                    context.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)),
                                 with: .radialGradient(glow, center: c, startRadius: 0, endRadius: r))
                }
            }
        }
        .mask(LinearGradient(stops: [
            .init(color: .black, location: 0),
            .init(color: .black, location: 0.38),
            .init(color: .black.opacity(0.55), location: 0.68),
            .init(color: .clear, location: 1),
        ], startPoint: .top, endPoint: .bottom))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
