import SwiftUI

@main
struct SchiftaApp: App {
    @StateObject private var state = AppState()
    @StateObject private var language = L10n.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(state)
                .environmentObject(language)
        }
    }
}
