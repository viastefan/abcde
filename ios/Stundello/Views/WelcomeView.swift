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
                            LogoLoader(height: mark, once: true)
                                .shadow(color: Color(hex: 0x0A3FB0).opacity(0.18), radius: 34, y: 22)
                        }
                    }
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
        .background(Verlauf(veil: 0.4))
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
