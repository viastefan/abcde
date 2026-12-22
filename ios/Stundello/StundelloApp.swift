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
                .id(icons3D) // anderer Zeichen-Stil: alles einmal neu zeichnen
                .environmentObject(state)
                .environmentObject(language)
        }
    }
}
