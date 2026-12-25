import SwiftUI

@main
struct StundelloApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @StateObject private var state = AppState()
    @StateObject private var language = L10n.shared

    @AppStorage(IconStyle.key) private var icons3D = false

    var body: some Scene {
        WindowGroup {
            RootView()
                // Einen Hauch enger gesetzt, wie die Website (dort −0,01 em im Text). Überschriften mit eigener Laufweite behalten sie (25.12.2026).
                .tracking(-0.15)
                .id(icons3D) // anderer Zeichen-Stil: alles einmal neu zeichnen
                .environmentObject(state)
                .environmentObject(language)
        }
    }
}
