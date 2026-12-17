import SwiftUI

/// Ein Zeichen des Satzes („i3d-…", Quelle `scripts/zeichen`), das beim Erscheinen weich aufgeht.
/// Ersetzt seit 17.12.2026 alle Punkte-Zeichen. Punkte gibt es nur noch bei Aven (`AvenIris`).
struct Zeichen: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let name: String
    var size: CGFloat = 96
    /// Seiten zum Wischen: erst aufgehen, wenn die Seite dran ist.
    var active = true
    @State private var shown = false

    var body: some View {
        let on = shown || reduceMotion
        Image(name).resizable().scaledToFit()
            .frame(width: size, height: size)
            .scaleEffect(on ? 1 : 0.88)
            .offset(y: on ? 0 : 8)
            .opacity(on ? 1 : 0)
            .animation(.spring(response: 0.55, dampingFraction: 0.82), value: on)
            .onAppear { if active { shown = true } }
            .onChange(of: active) { _, now in if now { shown = true } }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

/// Kopf einer Seite: links was ansteht, rechts das Zeichen.
struct PageHead: View {
    let icon: String
    /// Statt des Zeichens bauen Avens Punkte die Form, leise im Grund.
    var form: DotForm? = nil
    let title: String
    let text: String
    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                Text(text).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            if let form { DotHouse(size: 72, forms: [form]).padding(.trailing, 8) } else { Zeichen(name: icon, size: 76).padding(.trailing, 8) }
        }
        .padding(.leading, 22).padding(.trailing, 14).padding(.vertical, 16)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}
