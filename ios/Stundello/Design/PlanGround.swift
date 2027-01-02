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

// MARK: - Dezenter Tarif-Look an kleinen Stellen

/// Ein Hauch vom Tarif auf einer Fläche (Stefan, 02.01.2027: „bei Pro oder Ultra einen dezenten, am Preis orientierten Look an minimalen
/// Stellen", „Ultra: Karte oben bei Mehr färben"). Free: nichts. Plus: ein zarter blauer Schein aus der oberen rechten Ecke und eine
/// hauchfeine Lichtkante. Ultra: derselbe Schein kräftiger, und die Lichtkante wandert ganz langsam um die Karte.
/// Immer auf den Grund einer Karte legen, nie über ihren Inhalt: Schrift und Gesichter behalten ihre Farbe.
private struct PlanSheen: ViewModifier {
    let tarif: String?
    let radius: CGFloat
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.colorScheme) private var scheme
    @State private var turned = false

    func body(content: Content) -> some View {
        if PlanGround.paid(tarif) {
            let ultra = tarif == "ultra", dark = scheme == .dark
            let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
            let tone = Color(hex: 0x1F7AF0), sky = Color(hex: 0x7AC3FF)
            content
                .overlay {
                    shape.fill(LinearGradient(colors: [sky.opacity(ultra ? (dark ? 0.18 : 0.24) : (dark ? 0.07 : 0.10)), tone.opacity(0)], startPoint: .topTrailing, endPoint: UnitPoint(x: 0.2, y: 0.95)))
                        .allowsHitTesting(false)
                }
                .overlay {
                    shape.strokeBorder(AngularGradient(colors: [tone.opacity(0), sky.opacity(ultra ? 0.9 : 0.5), tone.opacity(ultra ? 0.5 : 0.22), tone.opacity(0), tone.opacity(0)],
                                                       center: .center, angle: .degrees(turned ? 330 : -30)), lineWidth: 1.2)
                        .allowsHitTesting(false)
                }
                .onAppear {
                    guard ultra, !still, !turned else { return }
                    withAnimation(.linear(duration: 18).repeatForever(autoreverses: false)) { turned = true }
                }
        } else {
            content
        }
    }
}

extension View {
    /// Dezenter Tarif-Look für den Grund einer Karte. Free bleibt, wie es ist.
    func planSheen(_ tarif: String?, radius: CGFloat = Metrics.cardRadius) -> some View { modifier(PlanSheen(tarif: tarif, radius: radius)) }
}

/// Kleines Zeichen des Tarifs neben einem Wort: eine Raute, bei Ultra gefüllt im Verlauf, bei Plus im Blau, bei Free als leise Linie.
/// Kein Funkeln, kein Stern (Regel vom 16.12.2026).
struct PlanGem: View {
    let tarif: String?
    var size: CGFloat = 16
    var body: some View {
        let paid = PlanGround.paid(tarif)
        Image(systemName: paid ? "diamond.fill" : "diamond").font(.mark(size, .medium))
            .foregroundStyle(tarif == "ultra" ? AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x7AC3FF), Color(hex: 0x1F7AF0), Color(hex: 0x2443B4)], startPoint: .topLeading, endPoint: .bottomTrailing))
                             : paid ? AnyShapeStyle(Palette.startKey) : AnyShapeStyle(Palette.faint))
            .accessibilityHidden(true)
    }
}

// MARK: - Nello je Tarif

/// Nello im Tarif-Blatt, je Tarif anders (Stefan, 02.01.2027: „im Tarif-Blatt Nello bei Pro und Ultra anders und krass animiert").
/// Free: er steht da, atmet, blinzelt und winkt. Plus: neben ihm schwebt die Seide, hört zu, denkt und antwortet; darunter wechselt,
/// was ein Satz jetzt kann. Ultra: die Seide erstellt, und die Woche schreibt sich Tag für Tag von selbst; ist sie voll, freut er sich.
/// Die Figur ist `NelloFigure`, die Seide `AvenIris` (NelloOrb), das Licht `NelloGlow`: nichts davon ist neu erfunden.
struct PlanNello: View {
    /// "free" | "team" | "ultra"
    let tarif: String
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var step = 0
    @State private var cheer = 0

    private static let days = 5
    private var paid: Bool { PlanGround.paid(tarif) }
    private var ultra: Bool { tarif == "ultra" }
    private var words: [String] { [T("In einem Satz"), T("Mit Nello sprechen"), T("Ersatz")] }

    private var mood: AvenIris.Mood {
        if ultra { return .creating }
        switch step % 3 {
        case 0: return .listening
        case 1: return .thinking
        default: return .speaking
        }
    }

    /// Montag bis Freitag, ein Buchstabe, in der Sprache der App.
    private var dayNames: [String] {
        var cal = Calendar(identifier: .gregorian)
        cal.locale = Locale(identifier: L10n.shared.localeIdentifier)
        let all = cal.veryShortStandaloneWeekdaySymbols
        guard all.count == 7 else { return ["M", "D", "M", "D", "F"] }
        return (1...Self.days).map { all[$0] }
    }

    private var label: String {
        ultra ? T("Nello plant die Woche von selbst.") : paid ? T("Nello hört zu und erledigt es.") : T("Nello")
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            Palette.surface
            if paid { NelloGlow(busy: !still) }
            HStack(alignment: .bottom, spacing: 8) {
                NelloFigure(size: paid ? 112 : 128, cheer: cheer, waves: true)
                if paid {
                    VStack(alignment: .trailing, spacing: 12) {
                        AvenIris(size: ultra ? 76 : 66, mood: mood)
                        if ultra { week } else { bubble }
                    }
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.bottom, 18)
                }
            }
            .padding(.leading, paid ? 10 : 0).padding(.trailing, paid ? 18 : 0)
            .frame(maxWidth: .infinity, alignment: paid ? .leading : .center)
        }
        .frame(maxWidth: .infinity).frame(height: 176)
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .task(id: tarif) { await run() }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityAddTraits(.isImage)
    }

    /// Plus: was ein Satz jetzt kann, im Wechsel.
    private var bubble: some View {
        Text(words[step % words.count]).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, 14).frame(height: 36).background(Palette.fill, in: Capsule())
            .id(step % words.count).transition(.opacity)
    }

    /// Ultra: fünf Tage, die sich nacheinander füllen.
    private var week: some View {
        let names = dayNames
        return HStack(spacing: 4) {
            ForEach(0..<Self.days, id: \.self) { i in
                let on = i < step
                VStack(spacing: 2) {
                    Text(names[i]).font(.pt(14, .semibold)).lineLimit(1)
                    Image(systemName: "checkmark").font(.mark(10, .heavy)).opacity(on ? 1 : 0)
                }
                .foregroundStyle(on ? Color.white : Palette.soft)
                .frame(maxWidth: 34).frame(height: 44)
                .background(on ? Palette.startKey : Palette.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .scaleEffect(on ? 1 : 0.94)
            }
        }
    }

    @MainActor private func run() async {
        step = 0
        // Ohne Bewegung steht das fertige Bild da: bei Ultra die volle Woche.
        guard paid, !still else { if ultra { step = Self.days }; return }
        while !Task.isCancelled {
            try? await Task.sleep(for: .milliseconds(ultra ? 640 : 1800))
            if Task.isCancelled { return }
            if ultra {
                if step >= Self.days {
                    cheer += 1
                    try? await Task.sleep(for: .milliseconds(2600))
                    if Task.isCancelled { return }
                    withAnimation(.easeOut(duration: 0.35)) { step = 0 }
                } else {
                    withAnimation(.spring(response: 0.36, dampingFraction: 0.68)) { step += 1 }
                }
            } else {
                withAnimation(.easeInOut(duration: 0.3)) { step += 1 }
                if step % 3 == 0 { cheer += 1 }
            }
        }
    }
}
