import Foundation

/// Zentrale App-Konfiguration.
/// Die native App spricht dieselbe API wie die Web-App (Next.js-Routen
/// unter `src/app/api/`): ein Backend, zwei Oberflächen.
enum AppConfig {
    /// Navigation: false = schwebende Tab-Leiste unten mit „Mehr“ (seit 15.12.2026),
    /// true = Seitenmenü mit Hamburger (der frühere Stand, bleibt zum Zurückschalten).
    static let useSidebar = false

    /// Live-Stand der Web-App. Mit www: stundello.de leitet dorthin weiter und verlöre dabei die Anmeldung.
    static let baseURL = URL(string: "https://www.stundello.de")!

    /// Hier lief die App früher (bis 16. und bis 17.12.2026); `APIClient` nimmt die Anmeldung einmal mit.
    static let oldBaseURLs = ["https://www.schifta.de", "https://cleum.vercel.app"].compactMap { URL(string: $0) }

    /// Produktname, im Web zentral in `src/lib/brand.ts`.
    static let brandName = "Stundello"

    /// Rechtliches: in der App und schon vor der Anmeldung erreichbar.
    static let privacyURL = URL(string: "https://www.stundello.de/datenschutz")!
    static let termsURL = URL(string: "https://www.stundello.de/agb")!
    static let imprintURL = URL(string: "https://www.stundello.de/impressum")!

    /// Bau für TestFlight und App Store. Nur er trägt die Berechtigung „Mit Apple anmelden“ (`Stundello-Store.entitlements`):
    /// Mit einem kostenlosen Apple-Konto ließe sich die App sonst nicht mehr auf das eigene iPhone bauen.
    static var isStoreBuild: Bool {
        #if DEBUG
        return false
        #else
        return true
        #endif
    }

    /// Kontakt laut Impressum der Web-App (Support und Meldungen aus dem Chat).
    static let supportEmail = "dirnbergerstefan8@gmail.com"

    /// „1.0 (1)“ aus dem Bundle.
    static var versionLabel: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return "\(version) (\(build))"
    }
}
