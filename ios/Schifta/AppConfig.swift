import Foundation

/// Zentrale App-Konfiguration.
/// Die native App spricht dieselbe API wie die Web-App (Next.js-Routen
/// unter `src/app/api/`): ein Backend, zwei Oberflächen.
enum AppConfig {
    /// Navigation: false = schwebende Tab-Leiste unten mit „Mehr“ (seit 15.12.2026),
    /// true = Seitenmenü mit Hamburger (der frühere Stand, bleibt zum Zurückschalten).
    static let useSidebar = false

    /// Live-Stand der Web-App.
    static let baseURL = URL(string: "https://cleum.vercel.app")!

    /// Produktname, im Web zentral in `src/lib/brand.ts`.
    static let brandName = "Schifta"

    /// Rechtliches: in der App und schon vor der Anmeldung erreichbar.
    static let privacyURL = URL(string: "https://cleum.vercel.app/datenschutz")!
    static let imprintURL = URL(string: "https://cleum.vercel.app/impressum")!

    /// Kontakt laut Impressum der Web-App (Support und Meldungen aus dem Chat).
    static let supportEmail = "stefandirnberger@viawen.com"

    /// „1.0 (1)“ aus dem Bundle.
    static var versionLabel: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return "\(version) (\(build))"
    }
}
