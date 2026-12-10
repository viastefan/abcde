import SwiftUI

/// Wurzel: Welcome → (Sitzung prüfen) → Anmeldung oder App.
/// Fehler der API erscheinen als ruhiger Hinweis mit der echten Server-Meldung.
struct RootView: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        ZStack {
            SchiftaTheme.paper.ignoresSafeArea()
            switch state.phase {
            case .welcome:
                WelcomeView()
            case .login:
                LoginView()
            case .main:
                MainTabView()
            }
        }
        .animation(.easeInOut(duration: 0.35), value: state.phase)
        .alert(
            "Hinweis",
            isPresented: Binding(
                get: { state.errorMessage != nil },
                set: { if !$0 { state.errorMessage = nil } }
            )
        ) {
            Button("OK") { state.errorMessage = nil }
        } message: {
            Text(state.errorMessage ?? "")
        }
    }
}
