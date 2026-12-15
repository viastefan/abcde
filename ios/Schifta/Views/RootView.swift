import SwiftUI

/// Wurzel: Start, Anmeldung oder die App. Sprache und Darstellung gelten sofort.
struct RootView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("schifta.onboarded") private var onboardedEmails = ""

    private var key: String { (state.me?.email ?? "").lowercased() }
    private var seenOnboarding: Bool { key.isEmpty || onboardedEmails.split(separator: ",").contains(Substring(key)) }
    private func markOnboarded() { if !key.isEmpty { onboardedEmails += (onboardedEmails.isEmpty ? "" : ",") + key } }

    var body: some View {
        Group {
            switch state.phase {
            case .launching:
                LaunchView()
                    .transition(.asymmetric(insertion: .opacity, removal: .opacity.combined(with: .scale(scale: 1.25))))
            case .signedOut:
                WelcomeView()
            case .signedIn:
                MainTabView()
                    .transition(.opacity.combined(with: .scale(scale: 0.97)))
                    .fullScreenCover(isPresented: Binding(get: { !seenOnboarding }, set: { _ in })) {
                        OnboardingView { markOnboarded() }
                            .environmentObject(state)
                            .preferredColorScheme(state.theme.scheme)
                    }
            }
        }
        .overlay { if let c = state.endCeremony { ShiftEndOverlay(ceremony: c).id(c.id).transition(.opacity).zIndex(10) } }
        .overlay { if let n = state.joinNews, state.phase == .signedIn, seenOnboarding { JoinOverlay(item: n).id(n.id).transition(.opacity).zIndex(9) } }
        .id(language.code)
        .environment(\.locale, Locale(identifier: language.localeIdentifier))
        .tint(Palette.primary)
        .preferredColorScheme(state.theme.scheme)
        .notice($state.notice)
        .animation(.easeInOut(duration: 0.55), value: state.phase)
        .modifier(ReminderSync())
        .task { await state.bootstrap() }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active, state.phase == .signedIn {
                Task { await state.refreshAll() }
            }
        }
    }
}

/// Ruhiger Start: nur das Zeichen, bis die Sitzung geprüft ist.
struct LaunchView: View {
    @State private var shown = false

    var body: some View {
        // Nur die Iris, exakt mittig: ruhig einfliegen, atmen, dann weich in die App.
        IrisOrb(size: 64, assemble: false, speaking: false)
            .scaleEffect(shown ? 1 : 0.85)
            .opacity(shown ? 1 : 0)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .pageBackground()
            .ignoresSafeArea()
            .onAppear { withAnimation(.easeOut(duration: 0.6)) { shown = true } }
            .accessibilityLabel(AppConfig.brandName)
    }
}
