import Foundation
import SwiftUI

/// Sprache der App: Deutsch ist die Quelle, dazu Englisch, Polnisch, Russisch, Arabisch, Albanisch.
/// Die deutschen Texte sind zugleich die Schlüssel; die Übersetzungen liegen
/// in `<sprache>.lproj/Localizable.strings`. Fehlt eine Übersetzung, steht der
/// deutsche Text da. Die Wahl in den Einstellungen gilt sofort, ohne Neustart.
final class L10n: ObservableObject {
    static let shared = L10n()

    static let supported: [(code: String, name: String)] = [
        ("de", "Deutsch"),
        ("en", "English"),
        ("pl", "Polski"),
        ("ru", "Русский"),
        // Arabisch und Albanisch (Stefan, 30.12.2026, 17:36), nur in der App.
        ("ar", "العربية"),
        ("sq", "Shqip"),
    ]

    /// Arabisch liest von rechts nach links: die ganze App dreht die Leserichtung.
    var rightToLeft: Bool { code == "ar" }

    private static let storageKey = "schifta.sprache"

    @Published private(set) var code: String
    private var bundle: Bundle

    private init() {
        let codes = L10n.supported.map { $0.code }
        var initial = "de"
        if let saved = UserDefaults.standard.string(forKey: L10n.storageKey), codes.contains(saved) {
            initial = saved
        } else {
            for preferred in Locale.preferredLanguages {
                let short = String(preferred.prefix(2)).lowercased()
                if codes.contains(short) {
                    initial = short
                    break
                }
            }
        }
        code = initial
        bundle = L10n.bundle(for: initial)
    }

    private static func bundle(for code: String) -> Bundle {
        if let path = Bundle.main.path(forResource: code, ofType: "lproj"), let found = Bundle(path: path) {
            return found
        }
        return Bundle.main
    }

    /// „de_DE“, „en_GB“ … für Datum und Zeit (immer 24 Stunden).
    var localeIdentifier: String {
        switch code {
        case "en": return "en_GB"
        case "pl": return "pl_PL"
        case "ru": return "ru_RU"
        // Mit den gewohnten Ziffern 0–9, damit Uhrzeiten und Beträge überall gleich aussehen.
        case "ar": return "ar_AE@numbers=latn"
        case "sq": return "sq_AL"
        default: return "de_DE"
        }
    }

    func set(_ newCode: String) {
        guard L10n.supported.contains(where: { $0.code == newCode }), newCode != code else { return }
        bundle = L10n.bundle(for: newCode)
        UserDefaults.standard.set(newCode, forKey: L10n.storageKey)
        code = newCode
    }

    func string(_ key: String) -> String {
        if code == "de" { return key }
        return bundle.localizedString(forKey: key, value: key, table: "Localizable")
    }
}

/// Übersetzen: `T("Heute")`, mit Platzhaltern `T("Noch %d offen", 3)`.
func T(_ key: String) -> String {
    L10n.shared.string(key)
}

func T(_ key: String, _ args: CVarArg...) -> String {
    String(format: L10n.shared.string(key), locale: Locale(identifier: L10n.shared.localeIdentifier), arguments: args)
}
