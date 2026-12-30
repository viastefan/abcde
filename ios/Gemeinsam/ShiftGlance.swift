import Foundation

/// Was das Widget auf dem Home-Bildschirm zeigt (Stefan, 30.12.2026, 03:52: „natürlich braucht Stundello auch ein Widget"). Die App
/// schreibt es, die Erweiterung liest es, über die gemeinsame Ablage der App-Gruppe. Die Gruppe steht in allen Entitlements, auch im
/// Testbau: ohne sie kam im Widget nie etwas an (M7, 30.12.2026). Die Texte kommen fertig übersetzt aus der App. Je Konto anderer Inhalt.
struct ShiftGlance: Codable, Equatable {
    enum Phase: String, Codable { case none, soon, running, paused }
    enum Kind: String, Codable { case worker, lead, client }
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
    /// Kraft, Leitung oder Auftraggeber. Fehlt bei altem Stand: Kraft.
    var kind: Kind? = nil
    /// Leitung: wie viele im Einsatz sind, bis zu drei Initialen und die Zeile zu offenen Freigaben.
    var count: Int? = nil
    var faces: [String]? = nil
    var approvals: String? = nil
    /// Leitung: „Stand 14:05", weil das Widget selbst nichts nachlädt.
    var stamp: String? = nil
    /// soon: „Heute" und „Morgen" gelten nur bis Mitternacht, darum rechnet das Widget den Tag selbst.
    var today: String? = nil
    var tomorrow: String? = nil
    var date: String? = nil
    /// soon: Ende des Einsatzes. Danach ist der Stand alt.
    var until: Date? = nil
    var stale: String? = nil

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
