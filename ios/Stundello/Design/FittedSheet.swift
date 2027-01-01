import SwiftUI

// MARK: - Fenster so hoch wie ihr Inhalt (Stefan, 01.01.2027, 12:08: „Du skalierst Pop-ups allgemein immer viel zu hoch")

extension View {
    /// Wie `schiftaSheet()`, dazu stellt sich die Höhe nach dem Inhalt ein. Höchstens 88 % des Bildschirms, darüber wird gescrollt.
    func fittedSheet(veil: Double = 0.84) -> some View { schiftaSheet(veil: veil).modifier(SheetFit()) }
}

private struct SheetFit: ViewModifier {
    /// Was die Liste im Fenster braucht und wie viel Platz sie gerade bekommt.
    private struct Room: Equatable { var content: CGFloat = 0; var insets: CGFloat = 0; var box: CGFloat = 0 }
    @State private var room = Room()
    @State private var outer: CGFloat = 0
    @State private var height: CGFloat?
    /// Mit Tastatur schiebt das System das Fenster selbst hoch, dann wird nichts neu gemessen.
    @State private var typing = false

    private var limit: CGFloat { UIScreen.main.bounds.height * 0.88 }

    func body(content: Content) -> some View {
        content
            .onScrollGeometryChange(for: Room.self) { g in
                Room(content: g.contentSize.height.rounded(), insets: (g.contentInsets.top + g.contentInsets.bottom).rounded(), box: g.bounds.height.rounded())
            } action: { _, new in room = new; fit() }
            .onGeometryChange(for: CGFloat.self) { $0.size.height.rounded() } action: { outer = $0; fit() }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in typing = true }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardDidHideNotification)) { _ in typing = false; fit() }
            .presentationDetents(height.map { $0 < limit - 8 ? [.height($0)] : Metrics.tall } ?? Metrics.tall)
    }

    private func fit() {
        guard !typing, outer > 0, room.box > 0, room.content > 0 else { return }
        // Was neben der Liste steht (Griff, Kopf), bleibt gleich; nur die Liste bekommt genau ihre Höhe.
        let wanted = min(limit, max(200, room.content + room.insets + outer - room.box))
        guard abs(wanted - (height ?? limit)) > 3 else { return }
        height = wanted
    }
}

/// „Später" unter der Haupttaste: leise, mit 24 Punkt Luft bis zur Schrift (Stefan, 01.01.2027, 12:10: „24 Abstand").
struct LaterKey: View {
    var title = T("Später")
    let go: () -> Void
    var body: some View {
        Button { Haptics.select(); go() } label: {
            Text(title).font(.pt(17, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).padding(.top, 13)
    }
}
