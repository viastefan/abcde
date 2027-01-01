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
    /// Feste Farbe aus Hex (z. B. die Kupfer-Fläche der Schicht-Karte).
    init(hex: UInt32) {
        self.init(uiColor: UIColor(hex: hex))
    }

    /// Wie `init(light:dark:)`, im hellen Modus aber mit eigenem Wert für Blätter (Sheets): iOS meldet dort die
    /// angehobene Ebene. So dreht sich auf jedem Blatt das Verhältnis um (Stefan, 26.12.2026, 06:49: „hier sollte es
    /// umgekehrt sein"): Grund weiß, Karten mit einem Stich Sand. Auf Seiten bleibt es Sand mit weißen Karten.
    init(light: UInt32, lightSheet: UInt32, dark: UInt32, darkSheet: UInt32? = nil) {
        self.init(uiColor: UIColor { traits in
            let up = traits.userInterfaceLevel == .elevated
            if traits.userInterfaceStyle == .dark { return UIColor(hex: up ? (darkSheet ?? dark) : dark) }
            return UIColor(hex: up ? lightSheet : light)
        })
    }

    /// Farbe mit hellem und dunklem Wert; folgt dem Modus von selbst.
    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light)
        })
    }
}

/// Die eine Farbquelle der App, hell und dunkel.
/// Thema „Frisches Mint" (Stefan, 25.12.2026, überall gleich, auch Website): Akzent 0E9F6E, Schrift und dunkle Tasten 1B1D1C,
/// Dunkelmodus 0E100F, helle Fläche EEF0EF, Karten weiß. Der Grund ist ein Hauch Mint, damit weiße Karten darauf stehen.
/// Dunkel warme Kohle. Knöpfe schwarz, Blau nur für Links.
enum Palette {
    /// Grund jeder Seite. Heller Modus noch heller und ruhiger (Stefan, 25.12.2026: „cleaner, heller, wie bei Claude"):
    /// fast weißer Grund, weiße Karten mit Haarlinie. 13:52 Uhr: „eher weniger Grün, nur wo es nötig ist und gut aussieht":
    /// Neues Markensystem der Website (Stefan, 26.12.2026): Schrift und Dunkelmodus Marine, Karten sandhell auf weißem Grund,
    /// Haupttasten Hellblau mit weißer Schrift. Kein Grün mehr, auch nicht angehaucht.
    // Dunkel: ganz tiefes Schwarzblau, dieselben Werte wie im Web (`.dark` in globals.css) und auf Android (Stefan, 16.12.2026).
    /// 26.12.2026, 06:43 (Stefan: „Lightmode noch mehr wie bei Claude, aber das Sandige reinbringen"): der Grund ist ein
    /// ganz helles Sandgrau, die Karten darauf sind weiß. So sieht man jede Karte, ohne dass der Sand stark wird.
    // Dunkel (Stefan, 26.12.2026, 06:55: „komplett dunkler, Blätter aber heller, damit man sie sieht"): fast schwarzes
    // Marine als Grund, Blätter eine Stufe heller.
    /// Seit 26.12.2026, 23:09 (Stefan: „darkmode neu dunkler, auch embedded entsprechend“): dunkel ist neutral statt Marine. Grund fast
    /// schwarz, Karten Anthrazit, Blätter eine Stufe heller, eingelassene Zeichen dunkler als ihre Karte.
    /// 26.12.2026, 11:16 (Stefan: „unseren Lightmode komplett überarbeiten, wie bei Cursor 1:1"): aus dem Vorbild gemessen.
    /// Neutraler Grund F7F7F7, weiße Karten mit Haarlinie EDEDED, Schrift 141414, Nebentext 6F6F6F. Kein Sand, kein Creme mehr.
    static let paper = Color(light: 0xF7F7F7, lightSheet: 0xFFFFFF, dark: 0x050607, darkSheet: 0x121417)
    /// Der Grund der Seiten auch in einem Fenster, für die Anmeldung.
    static let page = Color(light: 0xF7F7F7, lightSheet: 0xF7F7F7, dark: 0x050607, darkSheet: 0x121417)
    /// Helles Mint des Neustart-Schilds (erst Limette, die war zu giftig), die zweite Akzentfarbe der Website (`--akz2`, Stefan 25.12.2026). Sparsam: Schilder wie „Ultra", sonst nirgends.
    static let lime = Color(hex: 0x1F7AF0)
    /// Schrift auf Limette.
    static let limeInk = Color(hex: 0xFFFFFF)
    /// Karten und Blasen.
    static let surface = Color(light: 0xFFFFFF, lightSheet: 0xF5F5F5, dark: 0x131518, darkSheet: 0x1C1F23)
    /// Liegt auf einer Karte: gewählte Schiene, Kachel in der Karte.
    static let lift = Color(light: 0xFFFFFF, lightSheet: 0xFFFFFF, dark: 0x22252A, darkSheet: 0x2C3036)
    /// Ruhige Zweitfläche: Felder, Kapseln, Nebentasten.
    static let fill = Color(light: 0xF2F2F2, lightSheet: 0xF0F0F0, dark: 0x1C1F23, darkSheet: 0x262A2F)
    /// Text und die eine Haupttaste (hell: dunkle Fläche, dunkel: helle Fläche).
    static let ink = Color(light: 0x141414, dark: 0xF4F5F6)
    // Dezenteres, helleres Grau (Stefan, 15.12.2026).
    static let soft = Color(light: 0x666666, dark: 0xB4B7BD)
    static let faint = Color(light: 0x8A8A8A, dark: 0x8B8F96)
    /// Stundello-Blau; im Dunkeln die Kornblume, damit Text lesbar bleibt.
    static let primary = Color(light: 0x141414, dark: 0xF4F5F6)
    /// Kornblume als Fläche.
    static let field = Color(light: 0xF2F2F2, lightSheet: 0xF0F0F0, dark: 0x181B1F, darkSheet: 0x24282D)
    /// Leise blaue Tönung (eigene Chat-Blase, gewählte Kapsel).
    static var fieldSoft: Color { Color(light: Accent.now.bubbleLight, dark: Accent.now.bubbleDark) }
    /// Die Farbe der App, wählbar in „Mehr" (Accent.swift): läuft, im Einsatz, erledigt.
    static var live: Color { plain ? calm : Accent.now.live }
    /// Nicht gewählte Zeichen der Leiste unten: ruhiges Grau.
    static let tabMark = Color(light: 0x83888F, dark: 0x8E939B)
    /// Gewählt, gezählt, erledigt, Fortschritt: festes Hellblau mit weißer Schrift, nie das dunkle Grau (Stefan, 26.12.2026, 23:02).
    /// Auch die Haupttasten: das alte Dunkelblau gibt es nicht mehr (23:06: „keine blauen solche Buttons mehr").
    static var calm: Color { plain ? Color(light: 0x1F7AF0, dark: 0x3D8BF2) : Accent.now.live }
    /// Gewählte Kapsel, gewählter Tag, gewähltes Gesicht: nur noch eine leise Tönung mit dunkler Schrift statt der vollen Farbfläche
    /// (Stefan, 30.12.2026, 16:08: „in App Farben blau weniger machen … weniger Farbe"). Die volle Farbe bleibt der einen Haupttaste,
    /// Zählern und Erledigt-Marken.
    static var picked: Color { calm.opacity(0.16) }
    static var pickedInk: Color { ink }
    /// Erledigt, bestätigt, frei: das Hellblau der App, kräftig genug für Schrift. Ersetzt das alte Dunkelblau (Stefan, 26.12.2026, 23:47).
    static let good = Color(light: 0x2F83DA, dark: 0x7DB9F7)
    /// Links und winzige Punkte: dunkles Grau (seit 26.12.2026, 22:51); Orange gibt es nicht mehr (Stefan, 16.12.2026), nie an Zeichen oder Flächen.
    static var link: Color { Accent.hex == Accent.linkBlue ? Color(light: 0x3C4149, dark: 0xD5D8DC) : live }
    /// Eingeschaltete Schalter: im Dunkeln etwas grauer, sonst verschwindet der weiße Knopf.
    static var switchOn: Color { plain ? calm : live }
    /// Haupttasten: Hellblau der Website mit weißer Schrift (26.12.2026). Wer selbst eine Farbe wählt, bekommt sie auch auf den Tasten.
    /// 01.01.2027, 14:08 (Stefan: „so nirgendwo diese blauen Buttons"): die Haupttaste ist ein ruhiges, kräftigeres Grau mit Schrift in Tinte.
    /// Blau bleibt für Zähler, Haken, Schalter und Senden; Starten ist grün, Beenden rot.
    static var action: Color { plain ? Color(light: 0xE2E4E8, lightSheet: 0xE2E4E8, dark: 0x33383F, darkSheet: 0x3B4148) : live }
    /// Senden-Taste in Eingabefeldern (Stefan, 26.12.2026: „Absende-Button ganz einfärben, wenn etwas eingegeben"):
    /// leer bleibt sie still, mit Text wird sie voll in der kräftigen Farbe der App gefüllt.
    static var send: Color { plain ? calm : live }
    static var sendGlyph: Color { Color(light: 0xFFFFFF, dark: 0xFFFFFF) }
    /// Haupttasten als weiße Kapsel wie „Demo ansehen" auf dem ersten Bildschirm (Stefan, 26.12.2026, 06:26:
    /// „Buttons eher weiß machen"): hell weiß, nur eine hauchfeine Kante statt eines weichen Schattens (26.12.2026, 08:01), dunkel die angehobene Fläche. Die Schrift
    /// darauf ist die Schriftfarbe. Das Hellblau #1F7AF0 bleibt für Zeichen, Kreise, Schalter und die Senden-Taste.
    /// 26.12.2026, 08:41 (Stefan: „alles vereinheitlichen, Buttons"): eine Haupttaste in der ganzen App, gefüllt im Hellblau mit
    /// weißer Schrift. Weiß war auf weißen Karten und Blättern nicht zu sehen.
    static var key: AnyShapeStyle { AnyShapeStyle(action) }
    static var keyGlyph: Color { plain ? ink : startGlyph }
    /// Kleine Taste neben Text in einer Karte (Stefan, 26.12.2026, 08:45: „immer grau dezent wie bei Claude"): leise
    /// graue Kapsel mit Schrift in Tinte. Gefüllt ist nur die eine große Haupttaste.
    static var smallKey: AnyShapeStyle { AnyShapeStyle(ink.opacity(0.06)) }
    static var smallKeyGlyph: Color { ink }
    /// Keine eigene Farbe gewählt: Tasten und Kreise bleiben neutral.
    static var isPlain: Bool { plain }
    private static var plain: Bool { Accent.hexIsPlain(Accent.hex) }
    /// Schicht ohne Objekt: fast schwarz statt orange (Stefan, 16.12.2026). Objekte behalten ihre eigene Farbe.
    static var noSite: Color { plain ? Color(hex: 0x4A4F57) : Color(hex: Accent.now.light) }
    /// „Keine Schicht geplant": hell weiß, dunkel dunkel.
    static let quietCard = Color(light: 0xFAFAFA, dark: 0x0D0F11)
    /// Große Karten mit weißer Schrift.
    static var hero: LinearGradient { Accent.now.gradient }
    /// Wartet, ungelesen: Blau. Gelb gibt es nur noch als Licht in den Fenstern der Objekte (Stefan, 16.12.2026).
    static var sun: Color { link }
    /// Dezente Tönungen für Karten (15.12.2026, mehr Farbe): Kupfer-Creme für Schicht und Live,
    /// Sand-Gelb für Aufgaben, kühles Stein-Blau für Team und Plan, Salbei für Erledigtes.
    static var tintCopper: Color { Color(light: Accent.now.tintLight, dark: Accent.now.tintDark) }
    static let tintSand = Color(light: 0xFAFAFA, dark: 0x0D0F11)
    static let tintStone = Color(light: 0xF2F2F2, dark: 0x121417)
    static let tintSage = Color(light: 0xF2F2F2, dark: 0x121417)
    /// Löschen und Fehler.
    static let danger = Color(light: 0xC62020, dark: 0xF28B82)
    /// „Beenden" ist immer rot, volle Fläche mit weißer Schrift (Stefan, 31.12.2026, 18:28). Nur für das Ende einer Schicht.
    static let stop = Color(light: 0xE0342A, dark: 0xD23B30)
    /// Schicht starten im Fenster in der Mitte: grün wie Start und Anruf auf dem iPhone, Gegenstück zum roten Beenden.
    static let go = Color(light: 0x1E9E55, dark: 0x23A45B)
    /// Karte in der Mitte und die ruhige Taste darauf.
    static let popup = Color(light: 0xFFFFFF, dark: 0x1C1F23), popupKey = Color(light: 0xEDEEF0, dark: 0x2C3036)
    /// Start-Taste: hell Stundello-Blau (nie schwarz), dunkel hell.
    static let startKey = Color(hex: 0x1F7AF0)
    static let startGlyph = Color(hex: 0xFFFFFF)
}

extension Palette {
    /// Haarlinie um weiße Karten auf dem hellen Grund, aus dem Vorbild gemessen. Im Dunkeln und in Fenstern gibt es sie nicht.
    static let edge = Color(uiColor: UIColor { t in
        t.userInterfaceStyle == .dark || t.userInterfaceLevel == .elevated ? .clear : UIColor(hex: 0xF0F0F0)
    })
    /// Lichtkante der Glas-Fenster.
    static let glassEdge = Color(uiColor: UIColor { t in UIColor.white.withAlphaComponent(t.userInterfaceStyle == .dark ? 0.12 : 0.95) })
}

/// Farben der Schnellzugriff-Zeichen (Stefan, 26.12.2026, 11:15, wie im Vorbild): ein farbiger Strich je Kachel, gedeckt.
/// Sonst nirgends: die übrigen Zeichen bleiben in Tinte.
enum Spark {
    static let orange = Color(light: 0xD9622B, dark: 0xE08A5E), amber = Color(light: 0xC58A2B, dark: 0xD9AE66)
    static let blue = Color(light: 0x1F7AF0, dark: 0x7DB9F7), pink = Color(light: 0xCB3E8B, dark: 0xDC7FB0)
    static let violet = Color(light: 0x7A63D1, dark: 0xA594E3), teal = Color(light: 0x2C8C99, dark: 0x6BB8C2), slate = Color(light: 0x1F7AF0, dark: 0x7DB9F7)
}

extension View {
    /// Weiße Karte mit Haarlinie: der eine Kartengrund der App.
    func cardGround(_ radius: CGFloat = Metrics.cardRadius) -> some View {
        background {
            RoundedRectangle(cornerRadius: radius, style: .continuous).fill(Palette.surface)
                .overlay { RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
        }
    }
    /// Titel in einem Fenster. Steht auf derselben linken Kante wie der Text darunter, nie eingerückt (Stefan, 28.12.2026, 13:33).
    func sheetTitle() -> some View {
        font(.pt(25, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).accessibilityAddTraits(.isHeader)
    }
    /// Überschrift über einem Abschnitt: klein, grau, ruhig.
    func sectionHead() -> some View {
        font(Typo.heading).tracking(-0.2).foregroundStyle(Palette.soft).accessibilityAddTraits(.isHeader)
    }
}

/// Schrift: Systemschrift, nie dünn, nie unter 14 Punkt, folgt der
/// Textgröße des Geräts (Dynamic Type).
enum Typo {
    // Alle Stufen laufen über `.pt`, damit sie dieselben leichteren Stärken bekommen wie der Rest (25.12.2026).
    /// 34: Begrüßung.
    static var largeTitle: Font { .pt(34, .heavy) }
    /// 22: Überschrift einer Seite oder Karte.
    static var title: Font { .pt(22, .heavy) }
    /// 20: Titel in einer Karte.
    static var section: Font { .pt(20, .bold) }
    /// 17: Überschrift über einem Abschnitt, klein, grau, nicht fett (Stefan, 26.12.2026, 11:15 und 12:14, wie bei Cursor). Immer über `.sectionHead()`.
    static var heading: Font { .pt(17, .medium) }
    /// 17: Text.
    static var body: Font { .pt(17, .medium) }
    /// 17: betonter Text, Tasten.
    static var strong: Font { .pt(17, .semibold) }
    /// 15: Nebenzeile (kleinste Stufe).
    static var small: Font { .pt(15, .medium) }
    /// Einstellungen: überall ein Punkt größer (Stefan, 15.12.2026), 18 und 16.
    static var row: Font { .pt(18, .medium) }
    static var rowStrong: Font { .pt(18, .semibold) }
    static var rowSmall: Font { .pt(16, .medium) }
}

/// Feste Größen, die trotzdem der Textgröße des Geräts folgen (Stefan, 15.12.2026:
/// „so wie am Handy eingestellt"). Kleine Schrift wächst bis 1,6-fach, große bis
/// 1,3-fach, Zeichen in runden Tasten nur bis 1,25-fach, damit nichts überläuft.
extension Font {
    private static func grown(_ size: CGFloat, _ most: CGFloat) -> CGFloat {
        min(UIFontMetrics.default.scaledValue(for: size), size * most)
    }
    static func pt(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        let step = even(size)
        // Überall 0,6 kleiner, damit Überschriften ruhiger stehen (Stefan, 01.01.2027, 14:16); die kleinste Stufe bleibt bei 14.
        return Font(UIFont.systemFont(ofSize: grown(max(14, step - 0.6), step >= 26 ? 1.3 : 1.6), weight: tone(step, weight)))
    }
    /// Eine Schriftskala für die ganze App (Stefan, 26.12.2026, 08:09: „riesiges Problem mit der Font-Vereinheitlichung").
    /// Vorher gab es 27 Größen und 51 Mischungen. Jetzt landet jede Angabe auf einer dieser Stufen:
    /// 14 Nebenzeile, 15 Eintrag, 17 Text und Taste, 20 Abschnitt, 21 Kartentitel, 25 Seitentitel, 29 Begrüßung (Stefan, 26.12.2026, 11:56: „alle Überschriften oben dezent kleiner"). Ab 37 nur große Zahlen.
    private static func even(_ size: CGFloat) -> CGFloat {
        switch size {
        case ..<14.9: return 14
        case ..<16.9: return 15
        case ..<18.9: return 17
        case ..<21.9: return 20
        case ..<25.9: return 21
        case ..<30.9: return 25
        case ..<36.9: return 29
        default: return size
        }
    }
    /// Nur drei Stärken: Überschriften (ab 20) kräftig, Einträge und Tasten halbfett, Fließtext ruhig.
    private static func tone(_ size: CGFloat, _ weight: Font.Weight) -> UIFont.Weight {
        switch weight {
        case .ultraLight, .thin, .light, .regular, .medium: return calm(.medium)
        default: return calm(size >= 20 ? .heavy : .semibold)
        }
    }
    /// Feste Größe ohne Mitwachsen, aber mit denselben Stärken wie `.pt` (Stefan, 25.12.2026, 18:12: „dieses Font weight
    /// auf alle Titel in der App"): für Stellen, die vorher die nackte Systemschrift nahmen (Uhr, Kürzel im Bild, kleine Marken).
    static func fixed(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        Font(UIFont.systemFont(ofSize: size, weight: calm(weight)))
    }
    /// Stärke eines Titels als UIKit-Wert, für die Titel der Navigationsleiste.
    static func titleWeight(_ weight: Font.Weight) -> UIFont.Weight { calm(weight) }
    /// Zeichen (Stefan, 25.12.2026: „ein wenig kleiner, wie bei Claude, aber minimal dicker, überall"):
    /// rund 7 % kleiner, die dünnen Stufen einen Hauch kräftiger. Kräftige Stufen bleiben, wie sie sind.
    static func mark(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        Font(UIFont.systemFont(ofSize: grown(size * 0.93, 1.25), weight: sturdy(weight)))
    }
    private static func sturdy(_ weight: Font.Weight) -> UIFont.Weight {
        switch weight {
        case .ultraLight, .thin, .light: return .regular
        case .regular: return UIFont.Weight(rawValue: 0.14)
        case .medium: return UIFont.Weight(rawValue: 0.27)
        // Zeichen behalten ihre Stärke, auch wenn die Schrift leichter wird.
        case .semibold: return UIFont.Weight(rawValue: 0.19)
        case .bold: return UIFont.Weight(rawValue: 0.24)
        case .heavy: return UIFont.Weight(rawValue: 0.30)
        case .black: return UIFont.Weight(rawValue: 0.36)
        default: return calm(weight)
        }
    }
    /// Stefan, 22.12.2026: „minimalst dünner, seriöser". Die kräftigen Stufen stehen einen Hauch leichter,
    /// zwischen den festen Stufen des Systems (heavy 0,56 · bold 0,40 · semibold 0,30). Medium und leichter bleiben.
    /// 25.12.2026 (Stefan: „Font weight dünner, aber nicht zu dünn, an der Website orientieren, trotzdem nativ"):
    /// eine weitere Stufe leichter, wie die Website (Überschriften 600 bis 650, Text 500). Weiter die Systemschrift.
    /// heavy steht jetzt etwa bei bold, bold bei semibold, semibold knapp über medium, medium zwischen regular und medium.
    /// 26.12.2026, 07:57 (Stefan: „überall minimal dünner, also die fetten Header"): noch ein Hauch leichter, Header am meisten.
    /// 26.12.2026, 10:24 (Stefan: „Header auf das gleiche wie hier", mit Bild): ausgemessen, Strichstärke zu Höhe. Sein iPhone hat
    /// „Fetter Text" an, das legt auf jede Schrift noch etwa 0,17 drauf. Mit 0,21 stehen die Titel dort genau wie im Vorbild (0,20),
    /// ohne die Einstellung ruhig bei medium. Einträge und Text folgen, damit der Abstand zu den Titeln bleibt.
    private static func calm(_ weight: Font.Weight) -> UIFont.Weight {
        switch weight {
        case .black: return UIFont.Weight(rawValue: 0.30)
        // 26.12.2026, 11:17 (Stefan: „exakt so dick wie bei Cursor"): Strich zu Höhe im Vorbild 0,20 bei Titeln und 0,17 bei Einträgen,
        // beides mit „Fetter Text". Titel also einen Hauch kräftiger, Einträge und Text leichter, so stehen die Titel wieder klar vorn.
        case .heavy: return UIFont.Weight(rawValue: 0.25)
        case .bold: return UIFont.Weight(rawValue: 0.20)
        case .semibold: return UIFont.Weight(rawValue: 0.12)
        case .medium: return UIFont.Weight(rawValue: 0.06)
        case .light: return .light
        case .thin: return .thin
        case .ultraLight: return .ultraLight
        default: return .regular
        }
    }
}

enum Metrics {
    /// Große Fenster von unten lassen oben Luft, der Griff bleibt gut erreichbar (Stefan, 15.12.2026).
    static let tall: Set<PresentationDetent> = [.fraction(0.88)]
    static let cardRadius: CGFloat = 26
    static let fieldRadius: CGFloat = 24
    /// Fenster von unten: so rund wie das Gerät selbst (Stefan, 16.12.2026).
    static let sheetRadius: CGFloat = 54
    /// Streifen für den Griff oben im Fenster.
    /// Etwas mehr Luft unter dem Griff, in jedem Blatt (Stefan, 30.12.2026, 03:51: „Drag-Handler-Header minimal größer").
    static let gripSpace: CGFloat = 36
    static let pagePadding: CGFloat = 20
    /// Abstand zwischen den Abschnitten auf „Heute", überall derselbe (Stefan, 15.12.2026).
    static let sectionGap: CGFloat = 40
    /// Abstand von der Abschnitts-Überschrift zum Inhalt.
    static let headingGap: CGFloat = 12
}

/// Bewegung wie im Web: `cubic-bezier(.32,.72,0,1)`.
extension Animation {
    static let schifta = Animation.timingCurve(0.32, 0.72, 0, 1, duration: 0.42)
    /// Wechsel zwischen zwei Ansichten: nur weich überblenden, nichts rutscht.
    static let soft = Animation.easeInOut(duration: 0.24)
}

/// Umschalter oben, Seiten darunter (Plan: Liste/Kalender, Team: Team/Chat): Beide bleiben
/// stehen und blenden weich ineinander (Stefan, 16.12.2026: „zu wackelig"). Die zweite Seite
/// entsteht erst beim ersten Öffnen. Titel, Leiste und Umschalter gehören an den Rahmen außen.
struct SoftSwitch<A: View, B: View>: View {
    let second: Bool
    @ViewBuilder let a: () -> A
    @ViewBuilder let b: () -> B
    @State private var seenA = false
    @State private var seenB = false

    var body: some View {
        ZStack(alignment: .top) {
            if seenA || !second { a().environment(\.pageShown, !second).opacity(second ? 0 : 1).allowsHitTesting(!second).accessibilityHidden(second) }
            if seenB || second { b().environment(\.pageShown, second).opacity(second ? 1 : 0).allowsHitTesting(second).accessibilityHidden(!second) }
        }
        .animation(.soft, value: second)
        .onAppear { if second { seenB = true } else { seenA = true } }
        .onChange(of: second) { _, now in if now { seenB = true } else { seenA = true } }
    }
}
