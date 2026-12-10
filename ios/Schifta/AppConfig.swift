import Foundation

/// Zentrale App-Konfiguration.
/// Die native App spricht dieselbe API wie die Web-App (Next.js-Routen
/// unter `src/app/api/`) — ein Backend, zwei Oberflächen.
enum AppConfig {
    /// Live-Stand der Web-App. Nach dem Domain-Kauf (schifta.de) hier umstellen.
    static let baseURL = URL(string: "https://abcde-festag.vercel.app")!

    /// Produktname — im Web zentral in `src/lib/brand.ts` („Schifta").
    static let brandName = "Schifta"
    static let tagline = "Zeiterfassung ohne Zettelwirtschaft."
}
