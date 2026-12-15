import SwiftUI

/// Erster Bildschirm: Anmelden oder die Demo ansehen. Datenschutz und
/// Impressum sind schon hier erreichbar.
struct WelcomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var showLogin = false
    @State private var showDemoChoice = false
    @State private var demoLoading = false

    /// „Zeiten und Schichten\nfür dein Team." — feste Umbruchstelle statt Zufall.
    private var tagline: String {
        T("Zeiten und Schichten für dein Team.").replacingOccurrences(of: " für ", with: "\nfür ")
    }

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 24)
            // Echte Aven-Iris, animiert (Stefan, 15.12.2026): feine Punkte, ruhige Drehung.
            IrisOrb(size: 168)
            // Überschrift „fett + grau im selben Satz" wie im Web, sauber umbrochen:
            // „Schifta." / „Zeiten und Schichten" / „für dein Team."
            (Text(AppConfig.brandName + ".\n").foregroundStyle(Palette.ink)
                + Text(tagline).foregroundStyle(Palette.soft))
                .font(.system(size: 30, weight: .heavy))
                .tracking(-0.6)
                .lineSpacing(2)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 26)
            Spacer(minLength: 24)
            VStack(spacing: 14) {
                PrimaryButton(title: T("Anmelden")) { showLogin = true }
                QuietButton(title: T("Demo ansehen"), isLoading: demoLoading) { showDemoChoice = true }
                HStack(spacing: 24) {
                    Link(T("Datenschutz"), destination: AppConfig.privacyURL)
                    Link(T("Impressum"), destination: AppConfig.imprintURL)
                }
                .font(Typo.small)
                .foregroundStyle(Palette.soft)
                .padding(.top, 6)
            }
        }
        .padding(.horizontal, Metrics.pagePadding)
        .padding(.bottom, 20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .pageBackground()
        .preferredColorScheme(.light)
        .sheet(isPresented: $showLogin) {
            LoginView()
                .preferredColorScheme(.light)
                .presentationDragIndicator(.visible)
                .presentationCornerRadius(40)
        }
        .confirmationDialog(T("Demo ansehen"), isPresented: $showDemoChoice, titleVisibility: .visible) {
            Button(T("Als Leitung")) { startDemo(asWorker: false) }
            Button(T("Als Mitarbeiter")) { startDemo(asWorker: true) }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("Eine Beispiel-Firma mit Beispiel-Daten. Du brauchst dafür kein Konto."))
        }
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
