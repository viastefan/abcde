import SwiftUI

/// Die echten Logos der KIs, die sich verbinden lassen, als überlappende Kreise
/// mit „+" am Ende (Stefan, 15.12.2026). Sie rollen beim Erscheinen nacheinander
/// herein. Im Dunkeln sind die Kreise dunkel und liegen in der Karte, die schwarzen Logos werden hell
/// (Stefan, 27.12.2026, 14:27: „eingebettet und dunkel"), gleich auf Android.
struct BrandCircles: View {
    var size: CGFloat = 54
    /// Farbe der Karte darunter, trennt die Kreise voneinander.
    var ground: Color = Palette.surface
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = false

    /// Gleich große Kreise, die sich wie Profilbilder überlappen, jeder mit einem Rand in der Farbe der Karte (Stefan, 26.12.2026, 11:08
    /// „aneinander gereiht" und 12:13 „alle anreihen").
    private static let plate = Color(light: 0xF0F0F0, dark: 0x22252A)
    private static let brands = ["claude", "openai", "gemini", "meta", "cursor"]
    /// Diese Logos sind schwarz und nehmen deshalb die Schriftfarbe an.
    private static let black: Set<String> = ["openai", "cursor"]

    var body: some View {
        HStack(spacing: -size * 0.24) {
            ForEach(Array(Self.brands.enumerated()), id: \.offset) { i, id in
                circle(i) {
                    Circle().fill(Self.plate)
                        .overlay {
                            Image("brand-\(id)").renderingMode(Self.black.contains(id) ? .template : .original).resizable().scaledToFit()
                                .foregroundStyle(Palette.ink).frame(width: size * 0.5, height: size * 0.5)
                        }
                }
            }
            circle(Self.brands.count) {
                Circle().fill(Self.plate)
                    .overlay { Image(systemName: "plus").font(.fixed(size * 0.24, .heavy)).foregroundStyle(Palette.ink) }
            }
        }
        .onAppear { shown = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(T("Claude, ChatGPT, Gemini, Muse und mehr"))
    }

    private func circle<C: View>(_ i: Int, @ViewBuilder _ content: () -> C) -> some View {
        content()
            .padding(2.5).background(ground, in: Circle())
            .frame(maxWidth: size).aspectRatio(1, contentMode: .fit)
            .rotationEffect(.degrees(shown || still ? 0 : -120))
            .offset(x: shown || still ? 0 : -size * 0.5 * CGFloat(i))
            .opacity(shown || still ? 1 : 0)
            .animation(.spring(response: 0.55, dampingFraction: 0.72).delay(Double(i) * 0.07), value: shown)
            .zIndex(Double(i))
    }
}

/// Claude, ChatGPT und Gemini als ein Zeichen, so groß wie die 3D-Zeichen in Listen. Gleich auf Android.
struct BrandTrio: View {
    var size: CGFloat = 38

    var body: some View {
        ZStack {
            mark("claude").frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            mark("openai").frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            mark("gemini").frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func mark(_ id: String) -> some View {
        let side = size * 0.45
        if id == "openai" {
            Image("brand-openai").renderingMode(.template).resizable().scaledToFit().foregroundStyle(Palette.ink).frame(width: side, height: side)
        } else {
            Image("brand-\(id)").resizable().scaledToFit().frame(width: side, height: side)
        }
    }
}
