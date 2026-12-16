import SwiftUI

/// „Heute", solange es noch kein Objekt gibt (Stefan, 16.12.2026): keine Schicht zum Starten,
/// sondern ein einziger Schritt. Das Haus setzt sich aus Punkten zusammen.
struct FirstSiteCard: View {
    @EnvironmentObject private var state: AppState
    private var isLead: Bool { state.lens == .admin }

    var body: some View {
        VStack(spacing: 0) {
            DotIcon(name: "i3d-objekte", size: 132, ambient: true)
                .padding(.top, 14)
            Text(isLead ? T("Dein erstes Objekt.") : T("Noch kein Objekt."))
                .font(.pt(30, .heavy)).tracking(-0.9).foregroundStyle(Palette.ink).multilineTextAlignment(.center)
                .padding(.top, 22)
            Text(isLead ? T("Danach planst und startest du hier Schichten.") : T("Sobald deine Leitung eins anlegt, startest du hier."))
                .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true).frame(maxWidth: 270).padding(.top, 6)
            if isLead {
                Button { Haptics.firm(); state.noteTarget = .site } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "plus").font(.mark(18, .heavy))
                        Text(T("Objekt hinzufügen")).font(.pt(19, .heavy))
                    }
                    .foregroundStyle(Palette.startGlyph)
                    .frame(maxWidth: .infinity, minHeight: 62).background(Palette.action, in: Capsule())
                }
                .buttonStyle(PressStyle()).padding(.top, 26)
            }
        }
        .padding(22).frame(maxWidth: .infinity)
        .background(Palette.paper, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}
