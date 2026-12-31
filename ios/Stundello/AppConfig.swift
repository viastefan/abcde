import Foundation

/// Zentrale App-Konfiguration.
/// Die native App spricht dieselbe API wie die Web-App (Next.js-Routen
/// unter `src/app/api/`): ein Backend, zwei Oberflächen.
enum AppConfig {
    /// Navigation: false = schwebende Tab-Leiste unten mit „Mehr“ (seit 15.12.2026),
    /// true = Seitenmenü mit Hamburger (der frühere Stand, bleibt zum Zurückschalten).
    static let useSidebar = false

    /// Der Marktplatz ist aus der App heraus (Stefan, 31.12.2026, 03:33: „Marktplatz gehört raus, aber speichern").
    /// Alle Seiten, Texte und der Server bleiben, wie sie sind. Zum Wiedereinschalten diesen einen Wert auf true stellen.
    static let marketInApp = false

    /// Tarif aus der App heraus buchen (Stefan, 31.12.2026, 05:00): die Inhaberin wählt in der App, bezahlt wird im Browser über Stripe.
    /// In Bauten für den App Store bleibt das aus, bis Apples Bedingungen für Verweise zum Kauf im Web unterschrieben sind
    /// (ios/STORE.md, Abschnitt Tarif). Beim Bauen und Testen aus Xcode ist es an.
    static var planBooking: Bool { !isStoreBuild }

    /// Kunstvolle QR-Codes (runde Punkte, Zeichen in der Mitte) statt der eckigen. Liest eine Kamera sie einmal schlecht: hier auf false.
    static let qrArt = true

    /// Live-Stand der Web-App. Seit 28.12.2026 liegt sie unter stundello.com, www.stundello.de leitet dorthin weiter. Eine Weiterleitung
    /// verliert die Anmeldung (das Cookie gehört zur alten Adresse), darum immer die Adresse, die selbst antwortet.
    static let baseURL: URL = {
        #if DEBUG
        // Klick-Prüfung (ios/StundelloKlick): die App spricht mit dem Prüf-Server auf demselben Rechner.
        if let s = ProcessInfo.processInfo.environment["STUNDELLO_SERVER"], let u = URL(string: s) { return u }
        #endif
        return URL(string: "https://stundello.com")!
    }()

    /// Hier lief die App früher (bis 16., bis 17. und bis 28.12.2026); `APIClient` nimmt die Anmeldung einmal mit.
    static let oldBaseURLs = ["https://www.stundello.de", "https://www.schifta.de", "https://cleum.vercel.app"].compactMap { URL(string: $0) }

    /// Produktname, im Web zentral in `src/lib/brand.ts`.
    static let brandName = "Stundello"

    /// Rechtliches: in der App und schon vor der Anmeldung erreichbar.
    static let privacyURL = URL(string: "https://stundello.com/datenschutz")!
    static let termsURL = URL(string: "https://stundello.com/agb")!
    static let imprintURL = URL(string: "https://stundello.com/impressum")!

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
    static let supportEmail = "info@stundello.com"

    /// „1.0 (1)“ aus dem Bundle.
    static var versionLabel: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return "\(version) (\(build))"
    }
}
