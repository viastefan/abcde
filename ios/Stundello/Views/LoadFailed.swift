import SwiftUI

/// Wenn etwas nicht geladen werden konnte: sagen, dass es am Laden liegt, und noch einmal versuchen.
/// Nie „Noch keine Rechnungen" zeigen, nur weil das Netz weg war.
struct LoadFailed: View {
    let again: () -> Void
    var body: some View {
        VStack(spacing: 0) {
            Image(systemName: "wifi.slash").font(.mark(44, .bold)).foregroundStyle(Palette.faint).accessibilityHidden(true)
            Text(T("Das hat nicht geklappt")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center).padding(.top, 20)
            Text(T("Keine Verbindung. Bitte prüfe dein Netz.")).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center).padding(.top, 8)
            Button { Haptics.tap(); again() } label: {
                Text(T("Noch einmal")).font(Typo.strong).foregroundStyle(Palette.startGlyph)
                    .padding(.horizontal, 30).frame(minHeight: 54).background(Palette.action, in: Capsule())
            }
            .buttonStyle(PressStyle()).padding(.top, 24)
        }
        .frame(maxWidth: .infinity)
    }
}
