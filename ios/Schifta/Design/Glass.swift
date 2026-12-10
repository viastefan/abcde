import SwiftUI

/// LIQUID GLASS — Ziel-Qualität aller Apps (Nutzer-Vorgabe 10. Dez. 2026).
///
/// Ehrliche API-Lage (Stand Dezember 2026):
/// - Das echte iOS-26-Liquid-Glass braucht die neuen SwiftUI-APIs aus
///   iOS 26: `glassEffect(_:in:)`, `GlassEffectContainer`,
///   `.buttonStyle(.glass)` / `.buttonStyle(.glassProminent)` sowie die
///   automatisch gläserne Tab-Bar des Systems.
/// - Diese App hat Deployment-Target iOS 18. Darum läuft jede Glas-Fläche
///   über die zwei Helfer unten: Auf iOS 26 greift die echte Glass-API,
///   auf iOS 18–25 fällt sie auf `.ultraThinMaterial` + Haarlinie + weichen
///   Schatten zurück — gleiche Form, gleiche Radien, kein harter Bruch.
/// - In Xcode 26 (iOS-26-SDK) kompilieren die `#available(iOS 26.0, *)`-
///   Zweige direkt. Mit einem älteren SDK würden sie nicht gefunden —
///   dann im Projekt das Deployment-Target auf 26.0 heben und die
///   Fallback-Zweige löschen (Festag fährt bereits Target 26.0).

/// Glas-Container in Schifta-Form (Karten-Radius 28, Haarlinie, weicher Schatten).
struct SchiftaGlass: ViewModifier {
    var cornerRadius: CGFloat = SchiftaTheme.radiusCard

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content
                .glassEffect(.regular, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
        } else {
            content
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .strokeBorder(SchiftaTheme.line, lineWidth: 1)
                )
                .shadow(color: SchiftaTheme.shadowCard, radius: 25, x: 0, y: 9)
        }
    }
}

/// Glas-Knopf: iOS 26 `.glass` / `.glassProminent`, darunter `.bordered` / `.borderedProminent`.
struct SchiftaGlassButton: ViewModifier {
    var prominent: Bool = false

    func body(content: Content) -> some View {
        Group {
            if #available(iOS 26.0, *) {
                if prominent {
                    content.buttonStyle(.glassProminent)
                } else {
                    content.buttonStyle(.glass)
                }
            } else {
                if prominent {
                    content.buttonStyle(.borderedProminent)
                } else {
                    content.buttonStyle(.bordered)
                }
            }
        }
        .tint(SchiftaTheme.ink)
    }
}

extension View {
    func schiftaGlass(cornerRadius: CGFloat = SchiftaTheme.radiusCard) -> some View {
        modifier(SchiftaGlass(cornerRadius: cornerRadius))
    }

    func schiftaGlassButton(prominent: Bool = false) -> some View {
        modifier(SchiftaGlassButton(prominent: prominent))
    }
}
