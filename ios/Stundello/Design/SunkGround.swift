import SwiftUI

/// Grund der großen Kopfkarten: schlicht weiß mit der feinen Kante aller Karten. Kein Schatten, kein Verlauf, nichts eingelassen
/// (Stefan, 26.12.2026, 22:12: „nicht embedded, einfach weiß, ohne Schatten"). Schrift darauf ist immer `Palette.ink`.
/// `tone` bleibt für die Aufrufer stehen, färbt aber nichts mehr.
struct SunkGround: View {
    var tone: Color? = nil
    var radius: CGFloat = Metrics.cardRadius
    var body: some View { SunkFill(tone: tone, shape: RoundedRectangle(cornerRadius: radius, style: .continuous)) }
}

/// Dasselbe für andere Umrisse, z. B. die Tageskarte auf „Heute".
struct SunkFill<S: InsettableShape>: View {
    var tone: Color? = nil
    let shape: S
    var body: some View {
        shape.fill(Palette.surface).overlay { shape.strokeBorder(Palette.edge, lineWidth: 0.8) }.accessibilityHidden(true)
    }
}

extension Palette {
    /// Kleine Taste oder Marke auf einer Kopfkarte.
    static var wellKey: Color { ink.opacity(0.06) }
}

/// Die Tageskarten auf „Heute" haben alle denselben Bau wie „5:28 Std. gearbeitet" (Stefan, 27.12.2026, 12:09: „was wirklich zu unserem
/// Clean Design von oben passt"): eine leise Zeile, die große Zahl mit ihrem Wort, oben rechts das geprägte Zeichen, darunter graue Flächen
/// mit gleich gebauten Zeilen.
struct DayCard<Content: View>: View {
    let line: String
    let number: String
    let word: String
    /// Name aus den großen Zeichen, z. B. „team".
    let icon: String
    var action: (() -> Void)? = nil
    @ViewBuilder let content: Content

    private var head: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(line).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).contentTransition(.opacity)
            // Zahl und Wort sind ein Satz auf einer Grundlinie.
            (Text(number).font(.fixed(40, .heavy)).tracking(-1).foregroundStyle(Palette.ink)
             + Text(verbatim: " ").font(.fixed(20, .semibold))
             + Text(word).font(.fixed(20, .semibold)).foregroundStyle(Palette.soft))
                .lineLimit(1).minimumScaleFactor(0.8).contentTransition(.numericText())
        }
        .padding(.leading, 6).padding(.trailing, 74)
        .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Group { if let action { Button { Haptics.tap(); action() } label: { head }.buttonStyle(PressStyle()) } else { head } }.padding(.bottom, 8)
            content
        }
        .padding(.horizontal, 14).padding(.top, 20).padding(.bottom, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround().cutMark(112, radius: Metrics.cardRadius) { SunkIcon(name: icon, size: 112) } }
        .environment(\.onCard, true)
    }
}

extension View {
    /// Graue Fläche für Zeilen in einer Tageskarte, ohne Rand.
    func dayWell() -> some View { background(Palette.wellKey, in: RoundedRectangle(cornerRadius: 22, style: .continuous)) }
}

/// Sagt klar, dass etwas noch eine Beta-Version ist (Stefan, 27.12.2026, 12:09).
struct BetaTag: View {
    var body: some View {
        Text(T("Beta-Version")).font(.pt(14, .semibold)).tracking(-0.1).foregroundStyle(Palette.link).lineLimit(1).fixedSize()
            .padding(.horizontal, 11).frame(height: 26).background(Palette.calm.opacity(0.16), in: Capsule())
    }
}
