import SwiftUI
import UIKit

/// Haptik an einer Stelle (Stefan, 15.12.2026): kleine Tipps bei Tasten, Auswahl beim
/// Wechsel, Erfolg/Warnung bei Ergebnissen. In „Mehr" abschaltbar.
@MainActor
enum Haptics {
    static let key = "schifta.haptik"
    static var enabled: Bool { UserDefaults.standard.object(forKey: key) as? Bool ?? true }

    private static let soft = UIImpactFeedbackGenerator(style: .soft)
    private static let light = UIImpactFeedbackGenerator(style: .light)
    private static let rigid = UIImpactFeedbackGenerator(style: .rigid)
    private static let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private static let selection = UISelectionFeedbackGenerator()
    private static let result = UINotificationFeedbackGenerator()

    /// Finger auf einer Taste.
    static func press() { if enabled { light.impactOccurred(intensity: 0.85); light.prepare() } }
    static func tap() { if enabled { light.impactOccurred() } }
    static func firm() { if enabled { rigid.impactOccurred(intensity: 1) } }
    /// Kräftiger Doppelschlag mit Nachklang: Aven geht auf, man ist im Gespräch.
    static func enter() {
        guard enabled else { return }
        heavy.impactOccurred(intensity: 1)
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 90_000_000)
            rigid.impactOccurred(intensity: 1)
            try? await Task.sleep(nanoseconds: 130_000_000)
            result.notificationOccurred(.success)
        }
    }
    /// Schicht läuft: zwei ansteigende Schläge, dann der Erfolgston der Hand. Der wichtigste Moment der App
    /// fühlt sich damit anders an als jede andere Taste (Stefan, 24.12.2026: jeder Klick soll sich gut anfühlen).
    static func start() {
        guard enabled else { return }
        soft.impactOccurred(intensity: 0.7)
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 80_000_000)
            rigid.impactOccurred(intensity: 1)
            try? await Task.sleep(nanoseconds: 140_000_000)
            result.notificationOccurred(.success)
        }
    }
    /// Etwas geht raus (Nachricht, Meldung): kurzer, weicher Schub.
    static func sent() {
        guard enabled else { return }
        light.impactOccurred(intensity: 0.6)
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 60_000_000)
            soft.impactOccurred(intensity: 0.9)
        }
    }
    /// Ansteigend beim Ziehen, 0…1.
    static func tick(_ strength: CGFloat) { if enabled { soft.impactOccurred(intensity: max(0.25, min(1, strength))) } }
    static func select() { if enabled { selection.selectionChanged() } }
    static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) { if enabled { result.notificationOccurred(type) } }
}
