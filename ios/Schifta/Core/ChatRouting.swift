import Foundation

extension AppState {
    /// Chat öffnen: bei der Leitung steckt er jetzt in „Team" (Stefan, 15.12.2026).
    func openChat() {
        if lens == .admin {
            UserDefaults.standard.set(1, forKey: "schifta.team.mode")
            selectedTab = 1
        } else {
            selectedTab = 3
        }
    }
}
