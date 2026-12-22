import SwiftUI

/// Zeichen-Stil (Stefan, 22.12.2026): Standard sind die ruhigen Linien-Zeichen (`i3d-*`). Wer mag, stellt unter
/// „Darstellung“ auf die 3D-Zeichen um (`g3d-*`, dieselben Namen). Web: `lib/icon-style.ts`, Android: `IconStyle.kt`.
enum IconStyle {
    static let key = "iconStyle3D"
    static var is3D: Bool { UserDefaults.standard.bool(forKey: key) }
    static func resolve(_ name: String) -> String {
        is3D && name.hasPrefix("i3d-") ? "g3d-" + name.dropFirst(4) : name
    }
}

extension Image {
    /// Jedes `Image("i3d-…")` der App läuft hier durch und bekommt den gewählten Stil. Andere Namen bleiben, wie sie sind.
    init(_ name: String) {
        self.init(IconStyle.resolve(name), bundle: nil)
    }
}
