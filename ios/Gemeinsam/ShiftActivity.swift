import ActivityKit
import Foundation

/// Die Live-Anzeige zur Schicht auf dem Sperrbildschirm und in der Dynamic Island (Stefan, 26.12.2026, 11:18). Gehört der App und
/// der Erweiterung: die App startet und ändert sie, die Erweiterung zeichnet sie. Die Texte kommen fertig übersetzt aus der App.
struct ShiftActivity: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        enum Phase: String, Codable { case soon, running, paused }
        var phase: Phase
        /// soon: Beginn der Schicht. running: ab wann die reine Arbeitszeit zählt (Pausen schon abgezogen).
        var at: Date
        /// Pause: die angehaltene Arbeitszeit als Text.
        var frozen: String?
    }
    struct Words: Codable, Hashable { var soon: String; var now: String; var running: String; var paused: String; var start: String }

    /// Einsatz im Plan, sonst leer.
    var entry: String
    var site: String
    /// „08:00 – 12:00"
    var hours: String
    var words: Words

    /// Zehn Minuten vorher erscheint sie.
    static let lead: TimeInterval = 600

    /// Tipp auf „Starten": öffnet die App, und die startet genau dieses Objekt.
    var startURL: URL {
        var c = URLComponents()
        c.scheme = "stundello"; c.host = "schicht"; c.path = "/starten"
        c.queryItems = [URLQueryItem(name: "objekt", value: site)]
        return c.url ?? URL(string: "stundello://schicht")!
    }
}
