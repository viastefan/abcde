import SwiftUI
import UIKit

/// Die Farbe der App (Stefan, 16.12.2026: „statt Orange zum Beispiel Weiß, und alles passt sich an").
/// Eine Wahl, zwei Werte: Hell wird sie so weit abgedunkelt, Dunkel so weit aufgehellt, dass Text
/// darauf und daneben lesbar bleibt. Ohne Farbton (Schwarz, Weiß, Grau) gilt die Schriftfarbe.
enum Accent {
    static let linkBlue: UInt32 = 0x0A60E8
    /// Der alte Standard (Kupfer). Wer ihn gespeichert hat, bekommt den neuen.
    private static let oldCopper: UInt32 = 0xC2581F
    static let key = "schifta.akzent"

    struct Choice: Identifiable { let hex: UInt32; let name: String; var id: UInt32 { hex } }
    static var choices: [Choice] {
        [Choice(hex: linkBlue, name: T("Stundello Graublau")), Choice(hex: 0xFFFFFF, name: T("Ruhig, ohne Farbe")),
         Choice(hex: 0x1F6FEB, name: T("Blau")), Choice(hex: 0x0E8A8A, name: T("Türkis")),
         Choice(hex: 0x2B8A4B, name: T("Grün")), Choice(hex: 0x7A4DE0, name: T("Violett")),
         Choice(hex: 0xD13B7F, name: T("Pink")), Choice(hex: 0xC93636, name: T("Rot"))]
    }

    struct Tones: Equatable {
        let light: UInt32, dark: UInt32
        /// Verlauf großer Karten mit weißer Schrift, in beiden Darstellungen gleich.
        let top: UInt32, bottom: UInt32
        /// Leise Töne für Karten und die eigene Chat-Blase.
        let tintLight: UInt32, tintDark: UInt32, bubbleLight: UInt32, bubbleDark: UInt32
        var live: Color { Color(light: light, dark: dark) }
        /// Standard: der Markenverlauf von Marine über Graublau nach Hellblau (Stefan, 26.12.2026, 07:10: „weitere blaue
        /// Container in diesem Gradient"). Eigene Farbwahl: wie bisher zwei Töne.
        var gradient: LinearGradient {
            if top == 0x6F8BA8 {
                return LinearGradient(stops: [.init(color: Color(hex: 0x0A132A), location: 0), .init(color: Color(hex: 0x2C4A6E), location: 0.5),
                                              .init(color: Color(hex: 0x5D7A98), location: 0.82), .init(color: Color(hex: 0x7AC3FF), location: 1.15)],
                                      startPoint: .topLeading, endPoint: .bottomTrailing)
            }
            return LinearGradient(colors: [Color(hex: top), Color(hex: bottom)], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }

    static private(set) var hex: UInt32 = stored
    static private(set) var now: Tones = tones(stored)
    private static var stored: UInt32 { (UserDefaults.standard.object(forKey: key) as? Int).flatMap { UInt32(exactly: $0) } .map { $0 == oldCopper ? linkBlue : $0 } ?? linkBlue }

    static func use(_ new: UInt32) {
        hex = new
        now = tones(new)
        UserDefaults.standard.set(Int(new), forKey: key)
    }

    /// Beim Standard und Schwarz/Weiß bleiben Tasten schwarz.
    static func hexIsPlain(_ c: UInt32) -> Bool { c == linkBlue || tones(c).dark == 0xEEF0F6 }

    static func tones(_ c: UInt32) -> Tones {
        if c == linkBlue {
            // Standard (Stefan, 16.12.2026: „weg vom Orange"): Tasten in Navy, Markenblau für alles, was läuft (17.12.2026).
            return Tones(light: 0x5D7A98, dark: 0x9DB4CC, top: 0x6F8BA8, bottom: 0x5D7A98, tintLight: 0xFBF8F3, tintDark: 0x0C1731, bubbleLight: 0xE4ECF5, bubbleDark: 0x22314F)
        }
        let p = rgb(c)
        if (p.max() ?? 0) - (p.min() ?? 0) < 0.09 {
            return Tones(light: 0x0A132A, dark: 0xEEF0F6, top: 0x24304F, bottom: 0x0A132A, tintLight: 0xFBF8F3, tintDark: 0x0C1731, bubbleLight: 0xF4EEE3, bubbleDark: 0x16223F)
        }
        let light = until(c, 0x000000) { contrast($0, 0xFFFFFF) >= 4.6 }
        let dark = until(c, 0xFFFFFF) { contrast($0, 0x03060F) >= 6.5 }
        return Tones(light: light, dark: dark, top: light, bottom: mix(light, 0x000000, 0.28),
                     tintLight: mix(light, 0xFFFFFF, 0.88), tintDark: mix(dark, 0x03060F, 0.9),
                     bubbleLight: mix(light, 0xFFFFFF, 0.82), bubbleDark: mix(dark, 0x03060F, 0.78))
    }

    private static func until(_ c: UInt32, _ to: UInt32, _ ok: (UInt32) -> Bool) -> UInt32 {
        for i in 0...20 { let m = mix(c, to, Double(i) / 20); if ok(m) { return m } }
        return to
    }
    /// Für gezeichnete Punkte (Iris).
    static func vector(dark: Bool) -> SIMD3<Double> {
        let p = rgb(dark ? now.dark : now.light)
        return SIMD3(p[0], p[1], p[2])
    }

    private static func rgb(_ c: UInt32) -> [Double] { [Double((c >> 16) & 0xFF) / 255, Double((c >> 8) & 0xFF) / 255, Double(c & 0xFF) / 255] }
    static func mix(_ a: UInt32, _ b: UInt32, _ t: Double) -> UInt32 {
        let x = rgb(a), y = rgb(b)
        var out: UInt32 = 0
        for i in 0..<3 { out = (out << 8) | UInt32((((x[i] + (y[i] - x[i]) * t)) * 255).rounded()) }
        return out
    }
    private static func contrast(_ a: UInt32, _ b: UInt32) -> Double {
        func lum(_ c: UInt32) -> Double {
            let l = rgb(c).map { $0 <= 0.03928 ? $0 / 12.92 : pow(($0 + 0.055) / 1.055, 2.4) }
            return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
        }
        let x = lum(a), y = lum(b)
        return (max(x, y) + 0.05) / (min(x, y) + 0.05)
    }
}

/// Farbe wählen: oben eine kleine Vorschau, darunter die Farben, dann „Übernehmen".
/// Erst dann baut sich die App neu auf, sonst spränge sie bei jedem Tipp.
struct AccentSheet: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage(Accent.key) private var saved = Int(Accent.linkBlue)
    @State private var pick = Accent.hex
    @State private var own = Color(hex: Accent.hex)

    private var tones: Accent.Tones { Accent.tones(pick) }
    private var isOwn: Bool { !Accent.choices.contains { $0.hex == pick } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(T("Farbe der App")).font(.pt(30, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                preview
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 4), spacing: 18) {
                    ForEach(Accent.choices) { c in swatch(c) }
                }
                HStack(spacing: 14) {
                    Text(T("Eigene Farbe")).font(Typo.row).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    if isOwn { Image(systemName: "checkmark").font(.mark(16, .heavy)).foregroundStyle(tones.live) }
                    ColorPicker(T("Eigene Farbe"), selection: $own, supportsOpacity: false).labelsHidden()
                }
                .padding(.horizontal, 20).frame(minHeight: 62)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                Button {
                    Haptics.notify(.success)
                    dismiss()
                    let new = pick
                    // Erst das Fenster schließen, dann die App in der neuen Farbe aufbauen.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { Accent.use(new); saved = Int(new) }
                } label: {
                    Text(T("Übernehmen")).font(.pt(19, .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Accent.hexIsPlain(pick) ? Palette.action : tones.live, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
        }
        .background(Palette.paper)
        .animation(.schifta, value: pick)
        .onChange(of: own) { _, c in
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            UIColor(c).getRed(&r, green: &g, blue: &b, alpha: &a)
            func byte(_ v: CGFloat) -> UInt32 { UInt32((min(1, max(0, v)) * 255).rounded()) }
            pick = byte(r) << 16 | byte(g) << 8 | byte(b)
        }
    }

    private var preview: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 10) {
                Circle().fill(tones.live).frame(width: 12, height: 12)
                Text(T("Schicht läuft")).font(Typo.strong).foregroundStyle(tones.live)
                Spacer(minLength: 8)
                Text("3:42").font(.pt(26, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
            }
            Capsule().fill(Palette.fill).frame(height: 10)
                .overlay(alignment: .leading) { GeometryReader { g in Capsule().fill(tones.live).frame(width: g.size.width * 0.62) } }
            HStack(spacing: 12) {
                Image(systemName: "checkmark").font(.mark(13, .heavy)).foregroundStyle(Palette.startGlyph).frame(width: 28, height: 28).background(tones.live, in: Circle())
                Text(T("Aufgabe erledigt")).font(Typo.body).foregroundStyle(Palette.ink)
            }
        }
        .padding(22)
        .background(Color(light: tones.tintLight, dark: tones.tintDark), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .accessibilityHidden(true)
    }

    private func swatch(_ c: Accent.Choice) -> some View {
        let t = Accent.tones(c.hex), on = pick == c.hex
        return Button { Haptics.select(); pick = c.hex } label: {
            VStack(spacing: 8) {
                Circle().fill(t.live).frame(width: 56, height: 56)
                    .overlay { if on { Image(systemName: "checkmark").font(.mark(19, .heavy)).foregroundStyle(Palette.startGlyph) } }
                Text(c.name).font(.pt(14, on ? .bold : .medium)).foregroundStyle(on ? Palette.ink : Palette.soft)
                    .multilineTextAlignment(.center).lineLimit(2).frame(maxHeight: .infinity, alignment: .top)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(PressStyle()).accessibilityLabel(c.name).accessibilityAddTraits(on ? .isSelected : [])
    }
}
