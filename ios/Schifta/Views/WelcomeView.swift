import SwiftUI

/// Erster Bildschirm: Anmelden oder die Demo ansehen. Datenschutz und
/// Impressum sind schon hier erreichbar.
struct WelcomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var showLogin = false
    @State private var showDemoChoice = false
    @State private var demoLoading = false

    /// 0 = noch unter dem Startbild, 1 = Aven setzt sich zusammen, 2 = der Satz kommt, 3 = die Knöpfe.
    @State private var stage = 0
    @State private var begin = Date()
    @State private var talking = false
    @Environment(\.accessibilityReduceMotion) private var calm

    private var words: [String] { T("Schichten, die einfach laufen.").split(separator: " ").map(String.init) }

    var body: some View {
        GeometryReader { geo in
            let size = min(geo.size.width * 1.34, geo.size.height * 0.74)
            VStack(spacing: 0) {
                // Aven, riesig, über die Ränder hinaus (Stefan, 16.12.2026). Antippen lässt ihn aufspringen.
                Color.clear
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .overlay { if stage > 0 { iris(size).offset(y: -geo.size.height * 0.03) } }
                sentence
                VStack(spacing: 14) {
                    PrimaryButton(title: T("Anmelden")) { showLogin = true }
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
        .background(Palette.paper.ignoresSafeArea())
        .preferredColorScheme(.light)
        .task { await perform() }
        .sheet(isPresented: $showLogin) {
            LoginView()
                .preferredColorScheme(.light)
                .schiftaSheet()
        }
        .confirmationDialog(T("Demo ansehen"), isPresented: $showDemoChoice, titleVisibility: .visible) {
            Button(T("Als Leitung")) { startDemo(asWorker: false) }
            Button(T("Als Mitarbeiter")) { startDemo(asWorker: true) }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("Eine Beispiel-Firma mit Beispiel-Daten. Du brauchst dafür kein Konto."))
        }
    }

    private func iris(_ size: CGFloat) -> some View {
        TimelineView(.animation(paused: calm)) { c in
            AvenIris(size: size, count: 860, mood: talking ? .speaking : .idle,
                     progress: calm ? 1 : min(1, max(0.02, c.date.timeIntervalSince(begin) / 1.5)), room: 1.2)
        }
        .frame(width: size, height: size)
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
        begin = Date()
        stage = 1
        for i in 0..<9 {
            Haptics.tick(0.26 + 0.07 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 120_000_000)
        }
        Haptics.firm()
        talking = true
        stage = 2
        for _ in words {
            try? await Task.sleep(nanoseconds: 130_000_000)
            Haptics.tick(0.3)
        }
        withAnimation(.spring(response: 0.6, dampingFraction: 0.86)) { stage = 3 }
        try? await Task.sleep(nanoseconds: 900_000_000)
        talking = false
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
