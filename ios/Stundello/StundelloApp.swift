import SwiftUI

@main
struct StundelloApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @StateObject private var state = AppState()
    @StateObject private var language = L10n.shared

    @AppStorage(IconStyle.key) private var icons3D = false

    init() {
        // Titel der Navigationsleiste in derselben Stärke wie alle Titel der App (Stefan, 25.12.2026, 18:12).
        let bar = UINavigationBar.appearance()
        bar.titleTextAttributes = [.font: UIFont.systemFont(ofSize: 17, weight: Font.titleWeight(.semibold))]
        bar.largeTitleTextAttributes = [.font: UIFont.systemFont(ofSize: 29, weight: Font.titleWeight(.heavy))]
    }

    var body: some Scene {
        WindowGroup {
            #if DEBUG
            if Szenen.ausStart == 0 { WelcomeView().environmentObject(state).environmentObject(language).tint(Palette.primary).preferredColorScheme(Szenen.schalter("-dunkel") ? .dark : .light) } else if let nr = Szenen.ausStart { SzenenBuehne(nr: nr) } else { root }
            #else
            root
            #endif
        }
    }

    private var root: some View {
        RootView()
            // Einen Hauch enger gesetzt, wie die Website (dort −0,01 em im Text). Überschriften mit eigener Laufweite behalten sie (25.12.2026).
            .tracking(-0.15)
            .id(icons3D) // anderer Zeichen-Stil: alles einmal neu zeichnen
            .environmentObject(state)
            .environmentObject(language)
            .asksBeforeLeaving()
    }
}
