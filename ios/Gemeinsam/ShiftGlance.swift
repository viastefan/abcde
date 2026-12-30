import Foundation

/// Was das Widget auf dem Home-Bildschirm zeigt (Stefan, 30.12.2026, 03:52: „natürlich braucht Stundello auch ein Widget"). Die App
/// schreibt es, die Erweiterung liest es, über die gemeinsame Ablage der App-Gruppe. Ohne App-Gruppe (Testbau ohne bezahltes
/// Apple-Konto) bleibt die Ablage leer, dann zeigt das Widget das S und „Schicht starten". Die Texte kommen fertig übersetzt aus der App.
struct ShiftGlance: Codable, Equatable {
    enum Phase: String, Codable { case none, soon, running, paused }
    var phase: Phase
    var site: String
    /// „08:00 – 12:00", bei laufender Schicht leer.
    var hours: String
    /// „Heute", „Morgen" oder „Mi., 31. Dez."
    var day: String
    /// soon: Beginn. running: ab wann die reine Arbeitszeit zählt.
    var at: Date?
    /// Pause: die angehaltene Arbeitszeit als Text.
    var frozen: String?
    var title: String
    var start: String
    var empty: String

    static let group = "group.de.stundello.app"
    private static let key = "glance"
    static func read() -> ShiftGlance? {
        guard let d = UserDefaults(suiteName: group)?.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(ShiftGlance.self, from: d)
    }
    /// true, wenn sich etwas geändert hat.
    @discardableResult static func write(_ g: ShiftGlance?) -> Bool {
        guard let box = UserDefaults(suiteName: group) else { return false }
        let new = g.flatMap { try? JSONEncoder().encode($0) }
        if box.data(forKey: key) == new { return false }
        if let new { box.set(new, forKey: key) } else { box.removeObject(forKey: key) }
        return true
    }
}
