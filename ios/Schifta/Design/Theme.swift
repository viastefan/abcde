import SwiftUI

/// SCHIFTA MASTERBRAND — die eine Token-Quelle der nativen App.
/// Spiegelt 1:1 die Web-Tokens (`src/app/globals.css`, `@theme`):
/// einfach Weiß, Fast-Schwarz, Grau nur als feine Struktur, keine Verläufe,
/// keine Farbflächen. Primär-Knöpfe Schwarz. Farbe sitzt nur in Icons,
/// Punkten, Chips und Status — der Grund bleibt Weiß.
/// Zeilenhöhen verbindlich MODERN = ENG (Stefan-Regel): Überschriften
/// 1,0–1,2 — nie der luftige Standard.
enum SchiftaTheme {
    // MARK: Farben (Web: --color-*)
    static let paper = Color.white                                  // Grund überall
    static let ink = Color(red: 0x11 / 255, green: 0x11 / 255, blue: 0x11 / 255)   // Text + Primär
    static let soft = Color(red: 0x73 / 255, green: 0x73 / 255, blue: 0x73 / 255)  // Sekundärtext
    static let faint = Color(red: 0xA3 / 255, green: 0xA3 / 255, blue: 0xA3 / 255) // leiseste Stufe
    static let line = Color(red: 0xE5 / 255, green: 0xE5 / 255, blue: 0xE5 / 255)  // Karten-Ringe
    static let divider = Color(red: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF5 / 255)
    static let fill = Color(red: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF5 / 255)  // Sekundärflächen
    static let accent = Color(red: 0x0A / 255, green: 0x84 / 255, blue: 0xFF / 255) // EIN Akzent, nur funktional
    static let live = Color(red: 0x1E / 255, green: 0x9E / 255, blue: 0x5A / 255)   // Status: läuft/erledigt
    static let pause = Color(red: 0xD9 / 255, green: 0x77 / 255, blue: 0x06 / 255)  // Status: Pause
    static let danger = Color(red: 0xDC / 255, green: 0x26 / 255, blue: 0x26 / 255) // dringend/Fehler
    static let warn = Color(red: 0xB4 / 255, green: 0x53 / 255, blue: 0x09 / 255)   // zu verbessern

    // MARK: Radien (Web: --radius-*)
    static let radiusCard: CGFloat = 28
    static let radiusSheet: CGFloat = 24
    static let radiusComposer: CGFloat = 26

    // MARK: Schatten (nur Elevation — niemals an Schrift)
    static let shadowCard = Color.black.opacity(0.07)
    static let shadowPop = Color.black.opacity(0.14)
}

/// Typo-Stufen der Web-App (globals.css `--text-*`) als SwiftUI-Helfer.
/// `lineFactor` ist der Zeilenhöhen-Faktor; SwiftUI bekommt daraus den
/// zusätzlichen Zeilenabstand in Punkten (enge, moderne Höhen).
struct SchiftaType: ViewModifier {
    let size: CGFloat
    let weight: Font.Weight
    let lineFactor: CGFloat

    func body(content: Content) -> some View {
        content
            .font(.system(size: size, weight: weight))
            .lineSpacing(size * (lineFactor - 1))
            .tracking(-size * 0.011)
    }
}

extension View {
    /// 52 pt / 1,00 — die große Kennzahl (Timer, Zeiten).
    func schiftaHero() -> some View { modifier(SchiftaType(size: 52, weight: .bold, lineFactor: 1.0)) }
    /// 34 pt / 1,08 — Begrüßung.
    func schiftaTitle() -> some View { modifier(SchiftaType(size: 34, weight: .bold, lineFactor: 1.08)) }
    /// 26 pt / 1,12 — Screen-Überschrift.
    func schiftaHeadline() -> some View { modifier(SchiftaType(size: 26, weight: .bold, lineFactor: 1.12)) }
    /// 20 pt / 1,20 — Abschnitts-Überschrift.
    func schiftaSection() -> some View { modifier(SchiftaType(size: 20, weight: .semibold, lineFactor: 1.2)) }
    /// 16 pt / 1,35 — Fließtext.
    func schiftaBody() -> some View { modifier(SchiftaType(size: 16, weight: .regular, lineFactor: 1.35)) }
    /// 13 pt / 1,25 — Nebeninfo (sparsam; die App vermeidet Klein-Texte unter Überschriften).
    func schiftaCaption() -> some View { modifier(SchiftaType(size: 13, weight: .regular, lineFactor: 1.25)) }
}

/// Bereichs-Farben + SF-Symbole — Spiegel von `src/lib/taskicons.tsx`.
/// Jedes der 18 kuratierten Bereichs-Icons trägt seine gedeckte Farbe;
/// die nativen Symbole sind die SF-Symbol-Entsprechung der Web-Strich-Icons.
enum AreaCatalog {
    struct Def {
        let key: String
        let label: String
        let color: Color
        let symbol: String
    }

    static let all: [Def] = [
        Def(key: "klo",         label: "Klo",           color: hex(0x0F766E), symbol: "toilet"),
        Def(key: "waschbecken", label: "Waschbecken",   color: hex(0x0284C7), symbol: "drop"),
        Def(key: "dusche",      label: "Dusche / Bad",  color: hex(0x2563EB), symbol: "shower"),
        Def(key: "spiegel",     label: "Spiegel",       color: hex(0x7763B4), symbol: "rectangle.portrait"),
        Def(key: "fenster",     label: "Fenster",       color: hex(0x0891B2), symbol: "square.split.2x1"),
        Def(key: "kueche",      label: "Küche",         color: hex(0xCC5E1A), symbol: "fork.knife"),
        Def(key: "boden",       label: "Boden",         color: hex(0xA97B2F), symbol: "paintbrush.pointed"),
        Def(key: "muell",       label: "Müll",          color: hex(0x64748B), symbol: "trash"),
        Def(key: "bett",        label: "Bett",          color: hex(0x5F6DC0), symbol: "bed.double"),
        Def(key: "treppe",      label: "Treppe / Flur", color: hex(0x96684C), symbol: "stairs"),
        Def(key: "buero",       label: "Büro",          color: hex(0x3E6DA3), symbol: "briefcase"),
        Def(key: "auto",        label: "Auto",          color: hex(0xB0402C), symbol: "car"),
        Def(key: "garten",      label: "Garten",        color: hex(0x5B8C4E), symbol: "leaf"),
        Def(key: "werkzeug",    label: "Werkzeug",      color: hex(0x607080), symbol: "wrench.and.screwdriver"),
        Def(key: "paket",       label: "Paket",         color: hex(0xB84A72), symbol: "shippingbox"),
        Def(key: "einkauf",     label: "Einkauf",       color: hex(0x7D9B3A), symbol: "cart"),
        Def(key: "staub",       label: "Staub",         color: hex(0xC1931B), symbol: "sparkles"),
        Def(key: "standard",    label: "Standard",      color: hex(0x737373), symbol: "checkmark.circle"),
    ]

    static func def(for key: String) -> Def {
        all.first { $0.key == key } ?? all[all.count - 1]
    }

    private static func hex(_ v: Int) -> Color {
        Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}
