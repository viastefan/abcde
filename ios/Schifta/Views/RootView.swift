import SwiftUI

/// Wurzel: Start, Anmeldung oder die App. Sprache und Darstellung gelten sofort.
struct RootView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Group {
            switch state.phase {
            case .launching:
                LaunchView()
            case .signedOut:
                WelcomeView()
            case .signedIn:
                MainTabView()
            }
        }
        .id(language.code)
        .environment(\.locale, Locale(identifier: language.localeIdentifier))
        .tint(Palette.primary)
        .preferredColorScheme(state.theme.scheme)
        .notice($state.notice)
        .animation(.schifta, value: state.phase)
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
    var body: some View {
        Image("BrandMark")
            .resizable()
            .scaledToFit()
            .frame(width: 96, height: 96)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .pageBackground()
            .accessibilityLabel(AppConfig.brandName)
    }
}
