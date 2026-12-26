import SwiftUI

/// Ein großes Zeichen, in die Fläche eingelassen statt daraufgelegt (Stefan, 26.12.2026, 12:46: „Icons 3D eingebettet in den Hintergrund").
/// Drei Lagen: unten eine helle Kante, darauf der Ton, darin ein Schatten von oben. Der Grund scheint dadurch vertieft.
/// `sweep` lässt ein ruhiges Licht darüber wandern, für die großen Zeichen der Einrichtung. Mit „Bewegung reduzieren" steht alles.
struct SunkIcon: View {
    enum Look { case tone(Color), soft(Color), grey, onDark }
    /// Name aus den großen Zeichen, z. B. „pokal" für `gross-pokal`; „logo" ist das S von Stundello.
    let name: String
    var size: CGFloat = 72
    var look: Look = .grey
    var sweep = false
    /// Seiten zum Wischen: erst aufgehen, wenn die Seite dran ist.
    var active = true
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = false
    @State private var lit = false

    private var art: some View { Image(name == "logo" ? "StundelloS" : "gross-" + name).renderingMode(.template).resizable().scaledToFit() }
    private var depth: CGFloat { max(1, size / 60) }

    private var fill: AnyShapeStyle {
        switch look {
        case .tone(let c): return AnyShapeStyle(LinearGradient(colors: [c.opacity(0.5), c.opacity(0.95)], startPoint: .topLeading, endPoint: .bottomTrailing))
        // Wie in die Karte geprägt: nur ein Hauch der Farbe (Stefan, 26.12.2026, 20:17: „dezenter, mehr embedded, nicht so prominent").
        case .soft(let c): return AnyShapeStyle(LinearGradient(colors: [c.opacity(scheme == .dark ? 0.20 : 0.13), c.opacity(scheme == .dark ? 0.36 : 0.27)], startPoint: .topLeading, endPoint: .bottomTrailing))
        case .grey: return AnyShapeStyle(LinearGradient(colors: [Color(light: 0xD6D9DD, dark: 0x1A2438), Color(light: 0xE6E8EB, dark: 0x2A3650)], startPoint: .top, endPoint: .bottom))
        case .onDark: return AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x0A132A).opacity(0.30), Color(hex: 0x0A132A).opacity(0.10)], startPoint: .top, endPoint: .bottom))
        }
    }
    private var rim: Color {
        if case .onDark = look { return .white.opacity(0.30) }
        return .white.opacity(scheme == .dark ? 0.13 : 1)
    }
    private var shade: Double {
        switch look { case .tone: return scheme == .dark ? 0.4 : 0.22; case .soft: return scheme == .dark ? 0.34 : 0.10; case .grey: return scheme == .dark ? 0.6 : 0.2; case .onDark: return 0.3 }
    }

    var body: some View {
        let on = shown || still
        ZStack {
            art.foregroundStyle(rim).offset(y: depth)
            art.foregroundStyle(fill)
            // Schatten nur innerhalb der Form: dunkel, wo die eigene, nach unten geschobene Form nicht hinreicht.
            Rectangle().fill(.black.opacity(shade))
                .overlay { art.foregroundStyle(.black).offset(x: depth * 0.4, y: depth * 1.5).blur(radius: depth * 0.8).blendMode(.destinationOut) }
                .compositingGroup().mask { art }
            if sweep, !still {
                GeometryReader { g in
                    LinearGradient(colors: [.white.opacity(0), .white.opacity(scheme == .dark ? 0.28 : 0.95), .white.opacity(0)], startPoint: .leading, endPoint: .trailing)
                        .frame(width: g.size.width * 0.5, height: g.size.height * 1.8).rotationEffect(.degrees(22))
                        .position(x: g.size.width * (lit ? 1.5 : -0.5), y: g.size.height / 2)
                }
                .mask { art }
            }
        }
        .frame(width: size, height: size)
        .scaleEffect(on ? 1 : 0.86).opacity(on ? 1 : 0)
        .animation(.spring(response: 0.6, dampingFraction: 0.78), value: on)
        .onAppear { if active { go() } }
        .onChange(of: active) { _, now in if now { go() } }
        .allowsHitTesting(false).accessibilityHidden(true)
    }

    private func go() {
        shown = true
        guard sweep, !still, !lit else { return }
        withAnimation(.easeInOut(duration: 2.4).delay(0.5).repeatForever(autoreverses: false)) { lit = true }
    }
}

/// Zwei Kacheln nebeneinander, die erste oder die zweite breiter.
struct UnevenPair: Layout {
    var wide: CGFloat = 0.56
    var height: CGFloat = 104
    var gap: CGFloat = 10
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { CGSize(width: proposal.width ?? 320, height: height) }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard let a = subviews.first else { return }
        guard subviews.count > 1 else { a.place(at: bounds.origin, proposal: .init(width: bounds.width, height: height)); return }
        let w = ((bounds.width - gap) * wide).rounded()
        a.place(at: bounds.origin, proposal: .init(width: w, height: height))
        subviews[1].place(at: CGPoint(x: bounds.minX + w + gap, y: bounds.minY), proposal: .init(width: bounds.width - gap - w, height: height))
    }
}

extension View {
    /// Ein großes Zeichen oben rechts, das zu 20 % über den Rand hinausragt und dort abgeschnitten ist (Stefan, 26.12.2026, 22:19:
    /// „oben rechts zu 20 % immer rausskaliert, abgeschnitten"). Überall dasselbe Verhältnis.
    func cutMark<M: View>(_ width: CGFloat, height: CGFloat? = nil, radius: CGFloat, @ViewBuilder _ mark: () -> M) -> some View {
        overlay(alignment: .topTrailing) { mark().offset(x: width * 0.2, y: -(height ?? width) * 0.2) }
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
    }
}

/// Kopf einer Seite: schlicht weiße Karte, links was zählt, rechts das Zeichen in hellem Grau (Stefan, 26.12.2026, 22:12).
struct GlowHead<Content: View>: View {
    let icon: String
    var tone: Color? = nil
    /// Früheres Maß der angeschnittenen Zeichen; das geprägte Zeichen ist kleiner und liegt ganz in der Karte.
    var iconSize: CGFloat = 132
    @ViewBuilder let content: Content
    var body: some View {
        content
            .foregroundStyle(Palette.ink)
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                SunkGround(tone: tone).cutMark(iconSize * 0.86, radius: Metrics.cardRadius) { SunkIcon(name: icon, size: iconSize * 0.86) }
            }
    }
}

/// Kachel mit großem, in seiner Farbe eingelassenem Zeichen oben rechts und dem Wort unten links (Schnellzugriff, Profil).
struct SunkTile: View {
    let title: String
    /// Name ohne „i3d-".
    let icon: String
    let tone: Color
    /// Eine zweite Zeile, wenn es etwas zu melden gibt.
    var sub: String? = nil
    let run: () -> Void
    var body: some View {
        Button { Haptics.tap(); run() } label: {
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.pt(17, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink)
                if let sub { Text(sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
            }
            .lineLimit(1).minimumScaleFactor(0.85)
                .padding(.horizontal, 15).padding(.bottom, 13)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                .background {
                    // Weiß und ohne Farbe, das Zeichen in hellem Grau (Stefan, 26.12.2026, 22:14: „gar nicht färben").
                    Color.clear.cutMark(66, radius: 24) { SunkIcon(name: icon, size: 66) }
                }
                .cardGround(24)
                .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}
