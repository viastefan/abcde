import SwiftUI

/// WELCOME SCREEN nach der Referenz-Regel (uiadrian): minimal — nur Logo
/// und Name, zentriert, 1–3 Sekunden. Danach prüft die App die Sitzung.
struct WelcomeView: View {
    @EnvironmentObject private var state: AppState
    @State private var shown = false

    var body: some View {
        VStack(spacing: 22) {
            LogoRing()
                .frame(width: 128, height: 128)
            Text(AppConfig.brandName)
                .schiftaTitle()
                .foregroundStyle(SchiftaTheme.ink)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(SchiftaTheme.paper)
        .opacity(shown ? 1 : 0)
        .task {
            withAnimation(.easeOut(duration: 0.5)) { shown = true }
            try? await Task.sleep(nanoseconds: 1_600_000_000)
            await state.bootstrap()
        }
    }
}
