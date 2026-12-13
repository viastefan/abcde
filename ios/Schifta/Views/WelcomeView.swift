import SwiftUI

/// Erster Bildschirm: Anmelden oder die Demo ansehen. Datenschutz und
/// Impressum sind schon hier erreichbar.
struct WelcomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var showLogin = false
    @State private var showDemoChoice = false
    @State private var demoLoading = false

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 24)
            Image("BrandMark")
                .resizable()
                .scaledToFit()
                .frame(width: 112, height: 112)
                .accessibilityHidden(true)
            Text(AppConfig.brandName)
                .font(Typo.largeTitle)
                .foregroundStyle(Palette.ink)
                .padding(.top, 24)
            Text(T("Zeiten und Schichten für dein Team."))
                .font(Typo.body)
                .foregroundStyle(Palette.soft)
                .multilineTextAlignment(.center)
                .padding(.top, 8)
            Spacer(minLength: 24)
            VStack(spacing: 14) {
                PrimaryButton(title: T("Anmelden")) { showLogin = true }
                Button {
                    showDemoChoice = true
                } label: {
                    HStack(spacing: 10) {
                        if demoLoading { ProgressView().tint(Palette.ink) }
                        Text(T("Demo ansehen"))
                            .font(Typo.strong)
                            .foregroundStyle(Palette.ink)
                    }
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .disabled(demoLoading)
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
        .sheet(isPresented: $showLogin) {
            LoginView()
                .presentationDragIndicator(.visible)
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
