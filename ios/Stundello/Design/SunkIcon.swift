import SwiftUI

/// Weiß in die Fläche geprägt, wie das Logo beim Laden (Stefan, 26.12.2026, 22:23: „weiß, eingebettet, überall so, nie farbig"): unten eine
/// helle Kante, darauf fast Weiß, darin ein weicher Schatten von oben. Für jede Form, auch für den großen Haken der Tageskarte.
struct Pressed<Art: View>: View {
    var depth: CGFloat = 1.6
    @ViewBuilder let art: Art
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let dark = scheme == .dark
        ZStack {
            art.foregroundStyle(.white.opacity(dark ? 0.12 : 1)).offset(y: depth * 0.8)
            art.foregroundStyle(LinearGradient(colors: [Color(light: 0xF1F1F2, dark: 0x0A0B0D), Color(light: 0xFCFCFC, dark: 0x17191D)], startPoint: .top, endPoint: .bottom))
            // Schatten nur innerhalb der Form: dunkel, wo die eigene, nach unten geschobene Form nicht hinreicht.
            Rectangle().fill(.black.opacity(dark ? 0.55 : 0.26))
                .overlay { art.foregroundStyle(.black).offset(x: depth * 0.35, y: depth * 1.3).blur(radius: depth * 0.95).blendMode(.destinationOut) }
                .compositingGroup().mask { art }
        }
    }
}

/// Ein großes Zeichen, weiß in die Fläche geprägt (`Pressed`). Nie farbig. `sweep` lässt ein ruhiges Licht darüber wandern, für die großen
/// Zeichen der Einrichtung. Mit „Bewegung reduzieren" steht alles.
struct SunkIcon: View {
    /// Name aus den großen Zeichen, z. B. „pokal" für `gross-pokal`; „logo" ist das S von Stundello, „sf:tray" ein Zeichen des Systems.
    let name: String
    var size: CGFloat = 72
    var sweep = false
    /// Seiten zum Wischen: erst aufgehen, wenn die Seite dran ist.
    var active = true
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = false
    @State private var lit = false

    @ViewBuilder private var art: some View {
        if name.hasPrefix("sf:") { Image(systemName: String(name.dropFirst(3))).resizable().fontWeight(.semibold).scaledToFit() }
        else { Image(name == "logo" ? "StundelloS" : "gross-" + name).renderingMode(.template).resizable().scaledToFit() }
    }

    var body: some View {
        let on = shown || still
        ZStack {
            Pressed(depth: max(1, size / 46)) { art }
            if sweep, !still {
                GeometryReader { g in
                    let light = scheme == .dark ? Color.white.opacity(0.28) : Color.black.opacity(0.09)
                    LinearGradient(colors: [light.opacity(0), light, light.opacity(0)], startPoint: .leading, endPoint: .trailing)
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

/// Leere Seite: das Zeichen groß und weiß geprägt, darunter Titel und Satz dicht beieinander (Stefan, 26.12.2026, 22:24).
struct EmptyHead: View {
    let icon: String
    let title: String
    var text: String? = nil
    var body: some View {
        VStack(spacing: 0) {
            SunkIcon(name: icon, size: 148).padding(.bottom, 24)
            Text(title).font(.pt(28, .bold)).tracking(-0.7).foregroundStyle(Palette.ink)
            if let text { Text(text).font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: 300).padding(.top, 4) }
        }
        .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity)
        .midScreen()
    }
}

/// Zwei Kacheln nebeneinander, die erste oder die zweite breiter.
struct UnevenPair: Layout {
    var wide: CGFloat = 0.56
    /// Alle Kacheln gleich hoch (Stefan, 26.12.2026, 23:05).
    var height: CGFloat = 122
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
    /// Ein großes Zeichen oben rechts, das zu einem Viertel über den Rand hinausragt und dort abgeschnitten ist (Stefan,
    /// 26.12.2026, 22:58: „wieder größer und ein Viertel oben raus"). Überall dasselbe Verhältnis.
    func cutMark<M: View>(_ width: CGFloat, height: CGFloat? = nil, radius: CGFloat, @ViewBuilder _ mark: () -> M) -> some View {
        overlay(alignment: .topTrailing) { mark().offset(x: width * 0.25, y: -(height ?? width) * 0.25) }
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
                    // Seit 22:58 wieder groß und zu einem Viertel oben rechts draußen. Es endet immer über der Schrift.
                    GeometryReader { g in
                        let size = min(108, max(64, (g.size.height - (sub == nil ? 40 : 58)) / 0.75))
                        Color.clear.cutMark(size, radius: 24) { SunkIcon(name: icon, size: size) }
                    }
                }
                .cardGround(24)
                .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}
