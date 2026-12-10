import SwiftUI

@main
struct SchiftaApp: App {
    @StateObject private var state = AppState()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(state)
                .tint(SchiftaTheme.ink)
        }
    }
}
