import SwiftUI
import UIKit

/// Jeder Verweis ins Internet fragt erst nach (Stefan, 30.12.2026, 02:57: „egal wo ich draufklicke und in den Browser geleitet werde, muss
/// ein Sicherheitshinweis mit Weiterleitung stehen"). Gilt für AGB, Datenschutz, Impressum, Hilfe und jeden anderen Link der App.
/// Telefon, Mail, Karten-App und die Einstellungen öffnen wie bisher ohne Frage.
enum LeaveApp {
    /// `hostOnly`: nur den Namen der Seite zeigen (Bezahlseiten haben lange, nichtssagende Adressen).
    @MainActor static func ask(_ url: URL, hostOnly: Bool = false) {
        let host = (url.host ?? "").replacingOccurrences(of: "www.", with: "")
        let path = hostOnly || url.path == "/" ? "" : url.path
        let alert = UIAlertController(title: T("Du verlässt Stundello"),
                                      message: T("Die Seite öffnet sich im Browser:") + "\n" + host + path,
                                      preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: T("Abbrechen"), style: .cancel))
        let go = UIAlertAction(title: T("Weiter"), style: .default) { _ in UIApplication.shared.open(url) }
        alert.addAction(go)
        alert.preferredAction = go
        top()?.present(alert, animated: true)
    }

    /// Das oberste Fenster, auch über einem offenen Blatt.
    @MainActor static func top() -> UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
            ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var at = scene?.windows.first { $0.isKeyWindow }?.rootViewController
        while let next = at?.presentedViewController, !next.isBeingDismissed { at = next }
        return at
    }
}

extension View {
    /// Fängt alle `Link` und `openURL` der App ab.
    func asksBeforeLeaving() -> some View {
        environment(\.openURL, OpenURLAction { url in
            guard let s = url.scheme?.lowercased(), s == "http" || s == "https" else { return .systemAction }
            Task { @MainActor in LeaveApp.ask(url) }
            return .handled
        })
    }
}
