import SwiftUI

/// Erster Bildschirm: Anmelden oder die Demo ansehen. Datenschutz und
/// Impressum sind schon hier erreichbar.
/// Der erste Bildschirm (Stefan, 26.12.2026, 20:08, Vorbild Cursor): ganz klein das S über „Anmelden", unten eine Taste „Fortfahren".
/// Die Demo und die Rechtstexte bleiben erreichbar, treten aber zurück.
struct WelcomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var showLogin = false
    @State private var showDemoChoice = false
    @State private var demoLoading = false

    /// 0 = noch unter dem Startbild, 1 = das S, 2 = die zwei Zeilen, 3 = die Tasten.
    @State private var stage = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        GeometryReader { geo in
            VStack(alignment: .leading, spacing: 0) {
                Color.clear.frame(height: geo.size.height * 0.36)
                // Das S liegt grau im Grund, ein Licht wandert darüber (Stefan, 26.12.2026, 12:42: „Logo eingebettet, eher grau").
                SunkIcon(name: "logo", size: 38, sweep: true).frame(width: 30, alignment: .leading)
                    .opacity(stage >= 1 ? 1 : 0).scaleEffect(stage >= 1 ? 1 : 0.86, anchor: .leading)
                VStack(alignment: .leading, spacing: 2) {
                    line(T("Anmelden"), Palette.ink, 0)
                    line(T("Schichten, die einfach laufen."), Palette.soft, 1)
                }
                .padding(.top, 16)
                .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                Spacer(minLength: 24)
                VStack(spacing: 6) {
                    Button { Haptics.tap(); showLogin = true } label: {
                        Text(T("Fortfahren")).font(.pt(17, .semibold)).foregroundStyle(Color(hex: 0x141414)).frame(maxWidth: .infinity, minHeight: 50)
                            .background(.white, in: Capsule()).overlay { Capsule().strokeBorder(Palette.edge, lineWidth: 0.8) }
                            .contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle())
                    Button { Haptics.tap(); showDemoChoice = true } label: {
                        Group { if demoLoading { ProgressView().tint(Palette.ink) } else { Text(T("Demo ansehen")).font(.pt(15, .medium)).foregroundStyle(Palette.soft) } }
                            .frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).disabled(demoLoading)
                    LegalNote().padding(.top, 10)
                }
                .opacity(stage >= 3 ? 1 : 0).offset(y: stage >= 3 ? 0 : 24)
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 10)
        }
        // Nur ein Hauch Licht in den Markenfarben hinter der ruhigen Fläche.
        .background(alignment: .top) {
            WelcomeFilm()
                .frame(height: UIScreen.main.bounds.height * 0.68)
                .opacity(stage > 0 ? 0.42 : 0)
                .animation(.easeOut(duration: 1.4), value: stage > 0)
                .ignoresSafeArea()
        }
        .background(Palette.paper.ignoresSafeArea())
        .task { await perform() }
        .sheet(isPresented: $showLogin) {
            LoginView()
                .schiftaSheet(veil: 0.46)
        }
        .confirmationDialog(T("Demo ansehen"), isPresented: $showDemoChoice, titleVisibility: .visible) {
            Button(T("Als Leitung")) { startDemo(asWorker: false) }
            Button(T("Als Putzfee")) { startDemo(asWorker: true) }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("Eine Beispiel-Firma mit Beispiel-Daten. Du brauchst dafür kein Konto."))
        }
    }

    private func line(_ text: String, _ tone: Color, _ i: Int) -> some View {
        Text(text).font(.pt(28, .medium)).tracking(-0.7).foregroundStyle(tone).lineLimit(1).minimumScaleFactor(0.75)
            .blur(radius: stage >= 2 || calm ? 0 : 10)
            .opacity(stage >= 2 ? 1 : 0)
            .offset(y: stage >= 2 || calm ? 0 : 16)
            .animation(calm ? nil : .spring(response: 0.7, dampingFraction: 0.86).delay(Double(i) * 0.14), value: stage >= 2)
    }

    private func perform() async {
        guard stage == 0 else { return }
        if calm { stage = 3; return }
        // Nur einen Wimpernschlag, dann steht alles (Stefan, 27.12.2026: „zu langsam").
        try? await Task.sleep(nanoseconds: 150_000_000)
        withAnimation(.spring(response: 0.6, dampingFraction: 0.8)) { stage = 1 }
        Haptics.tick(0.4)
        try? await Task.sleep(nanoseconds: 140_000_000)
        stage = 2
        try? await Task.sleep(nanoseconds: 160_000_000)
        withAnimation(.spring(response: 0.6, dampingFraction: 0.88)) { stage = 3 }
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

/// Rechtliches als kleiner Absatz statt als Linkreihe (Stefan, 27.12.2026, 00:38: „kleiner Mini-Text, vier Zeilen, linksbündig,
/// seriös"): leise geschrieben, nur die drei Verweise stehen in Tinte.
struct LegalNote: View {
    private var text: AttributedString {
        let raw = T("Mit der Anmeldung gelten unsere [AGB](agb). Wie wir mit deinen Daten umgehen, steht im [Datenschutz](datenschutz), wer dahintersteht, im [Impressum](impressum). Stundello ist ein Produkt von Forma SI.")
        guard var a = try? AttributedString(markdown: raw) else { return AttributedString(raw) }
        let goals = ["agb": AppConfig.termsURL, "datenschutz": AppConfig.privacyURL, "impressum": AppConfig.imprintURL]
        for run in a.runs {
            guard let l = run.link else { continue }
            a[run.range].link = goals[l.absoluteString]
            a[run.range].font = .pt(14, .semibold)
        }
        return a
    }

    /// Auf der mittigen Anmeldeseite steht auch dieser Satz mittig (31.12.2026).
    var centered = false

    var body: some View {
        Text(text).font(.pt(14, .regular)).lineSpacing(3).foregroundStyle(Palette.faint).tint(Palette.ink)
            .multilineTextAlignment(centered ? .center : .leading).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: 318, alignment: centered ? .center : .leading)
            .frame(maxWidth: .infinity, alignment: centered ? .center : .leading)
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
        Light(x: 0.14, y: 0.10, r: 0.86, dx: 0.30, dy: 0.16, period: 14, color: 0xAFC3E2, alpha: 0.46),
        Light(x: 0.92, y: 0.22, r: 0.80, dx: -0.36, dy: 0.20, period: 17, color: 0xF1E7D6, alpha: 0.70),
        Light(x: 0.40, y: 0.62, r: 0.74, dx: 0.28, dy: -0.22, period: 19, color: 0x9CCBFA, alpha: 0.22),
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
