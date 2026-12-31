import SwiftUI

// Die Farben der Tarife, überall dieselben (Stefan, 31.12.2026, 10:50 bis 11:15): Free grau, Plus in unserem Blau,
// Ultra lebendig wie auf der Website. Karte, Schild, Tarif-Blatt und Firma lesen alle von hier.

/// Der bewegte Grund von Ultra. „Bewegung reduzieren" zeigt ein stehendes Bild.
struct UltraGround: View {
    @Environment(\.accessibilityReduceMotion) private var still
    /// Für kleine Schilder genügt weniger.
    var rate: Double = 30
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / rate, paused: still)) { c in
            // Alle zehn Minuten beginnt die Uhr von vorn: so bleibt die Rechnung im Schatten der Grafikkarte genau.
            let t = still ? Float(16) : Float(c.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 604.8)) + 14
            Rectangle().fill(Color(hex: 0x2443B4))
                .visualEffect { content, g in content.colorEffect(ShaderLibrary.ultraGrund(.float2(g.size), .float(t))) }
        }
        .accessibilityHidden(true)
    }
}

/// Grund eines Tarifs.
struct PlanGround: View {
    let tarif: String?
    var body: some View {
        switch tarif {
        case "ultra": UltraGround()
        case "team": Rectangle().fill(Palette.startKey)
        default: LinearGradient(colors: [Color(light: 0xF0F1F3, dark: 0x2A2D32), Color(light: 0xE1E3E7, dark: 0x1D2024)], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
    /// Auf Plus und Ultra steht Weiß, auf Free Tinte.
    static func paid(_ tarif: String?) -> Bool { tarif == "team" || tarif == "ultra" }
    static func ink(_ tarif: String?) -> Color { paid(tarif) ? .white : Palette.ink }
    static func soft(_ tarif: String?) -> Color { paid(tarif) ? .white.opacity(0.82) : Palette.soft }
}

/// Preise je Tarif, gerechnet wie auf dem Server (`lib/tarif.ts`, dort stehen die gültigen Zahlen). Für die eigene Teamgröße nimmt das
/// Tarif-Blatt den Preis vom Server; nur beim Schieben des Reglers rechnet die App selbst.
enum PlanPrice {
    static let steps = 26
    static func each(_ id: String) -> Double { id == "ultra" ? 69 : 48 }
    static func eachLater(_ id: String) -> Double { id == "ultra" ? 52 : 36 }
    static func least(_ id: String) -> Double { id == "ultra" ? 699 : 148 }
    static func month(_ id: String, _ people: Int) -> Double {
        let n = max(0, people), full = min(n, steps - 1), rest = max(0, n - (steps - 1))
        return max(least(id), Double(full) * each(id) + Double(rest) * eachLater(id))
    }
    /// Jährlich: zwölf Monate nutzen, zehn bezahlen.
    static func year(_ month: Double) -> Double { month * 10 }
    static func euro(_ v: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal; f.locale = Locale(identifier: "de_DE")
        let whole = abs(v - v.rounded()) < 0.005
        f.minimumFractionDigits = whole ? 0 : 2; f.maximumFractionDigits = whole ? 0 : 2
        return (f.string(from: NSNumber(value: v)) ?? "\(Int(v))") + " €"
    }
}
