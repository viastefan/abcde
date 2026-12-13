import SwiftUI
import UIKit

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

extension Color {
    /// Farbe mit hellem und dunklem Wert; folgt dem Modus von selbst.
    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light)
        })
    }
}

/// Die eine Farbquelle der App, hell und dunkel.
/// Regeln: warme Neutraltöne (hell Papier und Sand, dunkel warme Kohle, nie
/// blaugrau), Primär-Blau, Kornblume, Live-Azur, Gelb nur als kleiner Akzent.
/// Kein Grün, kein Orange.
enum Palette {
    /// Grund jeder Seite.
    static let paper = Color(light: 0xF4F3EE, dark: 0x141311)
    /// Karten und Blasen.
    static let surface = Color(light: 0xFCFBF8, dark: 0x1F1D1A)
    /// Ruhige Zweitfläche: Felder, Kapseln, Nebentasten.
    static let fill = Color(light: 0xEBE8DD, dark: 0x2A2723)
    /// Text und die eine Haupttaste (hell: dunkle Fläche, dunkel: helle Fläche).
    static let ink = Color(light: 0x171410, dark: 0xF2F0EB)
    static let soft = Color(light: 0x4E4C45, dark: 0xB8B4AA)
    static let faint = Color(light: 0x7A776B, dark: 0x9A968B)
    /// Schifta-Blau; im Dunkeln die Kornblume, damit Text lesbar bleibt.
    static let primary = Color(light: 0x2545D3, dark: 0x8AAFF6)
    /// Kornblume als Fläche.
    static let field = Color(light: 0x8AAFF6, dark: 0x8AAFF6)
    /// Leise blaue Tönung (eigene Chat-Blase, gewählte Kapsel).
    static let fieldSoft = Color(light: 0xDCE5F6, dark: 0x263352)
    /// Live-Azur: läuft, im Einsatz, erledigt.
    static let live = Color(light: 0x1A8CFF, dark: 0x5EB0FF)
    /// Gelb, nur klein: wartet, ungelesen.
    static let sun = Color(light: 0xE9B90F, dark: 0xF2C230)
    /// Löschen und Fehler.
    static let danger = Color(light: 0xC62020, dark: 0xF28B82)
    /// Start-Taste: hell Schifta-Blau (nie schwarz), dunkel hell.
    static let startKey = Color(light: 0x2545D3, dark: 0xF2F0EB)
    static let startGlyph = Color(light: 0xFFFFFF, dark: 0x171410)
}

/// Schrift: Systemschrift, nie dünn, nie unter 14 Punkt, folgt der
/// Textgröße des Geräts (Dynamic Type).
enum Typo {
    /// 34: Begrüßung.
    static let largeTitle = Font.system(.largeTitle, design: .default, weight: .heavy)
    /// 22: Überschrift einer Seite oder Karte.
    static let title = Font.system(.title2, design: .default, weight: .heavy)
    /// 20: Abschnitt.
    static let section = Font.system(.title3, design: .default, weight: .bold)
    /// 17: Text.
    static let body = Font.system(.body, design: .default, weight: .medium)
    /// 17: betonter Text, Tasten.
    static let strong = Font.system(.body, design: .default, weight: .semibold)
    /// 15: Nebenzeile (kleinste Stufe).
    static let small = Font.system(.subheadline, design: .default, weight: .medium)
}

enum Metrics {
    static let cardRadius: CGFloat = 28
    static let fieldRadius: CGFloat = 18
    static let pagePadding: CGFloat = 20
}

/// Bewegung wie im Web: `cubic-bezier(.32,.72,0,1)`.
extension Animation {
    static let schifta = Animation.timingCurve(0.32, 0.72, 0, 1, duration: 0.42)
}
