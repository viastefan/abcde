import SwiftUI

/// „Nachricht" im Plus-Menü gewählt: die Chat-Liste zeigt das Blatt „Neue Nachricht" (ChatView.swift).
@MainActor final class ChatDoor: ObservableObject {
    static let shared = ChatDoor()
    @Published var composing = false
}

extension AppState {
    /// Chat öffnen: bei der Leitung steckt er jetzt in „Team" (Stefan, 15.12.2026).
    /// `compose`: „Nachricht" aus dem Plus-Menü. Stand man schon im Chat, passierte dabei bisher nichts (Stefan, 02.01.2027:
    /// „Nachrichten-Symbol geht nicht"): jetzt fragt ein Blatt, an wen, und öffnet genau dieses Gespräch.
    func openChat(compose: Bool = false) {
        // Auftraggeber haben keinen Chat-Reiter: das Gespräch mit der Leitung öffnet sich als Blatt.
        if lens == .client {
            writeLead()
        } else if lens == .admin {
            UserDefaults.standard.set(1, forKey: "schifta.team.mode")
            selectedTab = 1
            if compose { ChatDoor.shared.composing = true }
        } else {
            selectedTab = 3
            if compose { ChatDoor.shared.composing = true }
        }
    }
}
