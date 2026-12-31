import SwiftUI

// MARK: - Fenster in der Mitte (Stefan, 31.12.2026, 22:16: „nativ je nach Gerät mittig darstellen … keine blauen Buttons mehr")
// Wie die Hinweise des Systems: der Hintergrund wird dunkler, die Karte federt in der Mitte auf, zwei gleich breite Tasten darunter.
// Auf dem iPad und am Mac bleibt sie so schmal wie dort üblich. Android zeigt an derselben Stelle ein Material-Fenster (`CenterDialog`).

private struct ClosePopupKey: EnvironmentKey { static let defaultValue: () -> Void = {} }
extension EnvironmentValues {
    /// Schließt das Fenster in der Mitte, weich ausgeblendet.
    var closePopup: () -> Void { get { self[ClosePopupKey.self] } set { self[ClosePopupKey.self] = newValue } }
}

extension View {
    func centerPopup<Item: Identifiable, C: View>(item: Binding<Item?>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping (Item) -> C) -> some View {
        modifier(CenterPopup(item: item, onDismiss: onDismiss, inner: content))
    }
    func centerPopup<C: View>(isPresented: Binding<Bool>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping () -> C) -> some View {
        modifier(CenterPopup(item: Binding<PopupOn?>(get: { isPresented.wrappedValue ? PopupOn() : nil }, set: { isPresented.wrappedValue = $0 != nil }), onDismiss: onDismiss) { _ in content() })
    }
}
private struct PopupOn: Identifiable { let id = 0 }

private struct CenterPopup<Item: Identifiable, C: View>: ViewModifier {
    @Binding var item: Item?
    let onDismiss: (() -> Void)?
    @ViewBuilder let inner: (Item) -> C
    /// Trägt die Fläche über allem. Sie kommt und geht ohne die Bewegung des Systems, die Karte bewegt sich selbst.
    @State private var stage: Item?

    func body(content: Content) -> some View {
        content
            .onChange(of: item?.id, initial: true) { _, id in if id != nil { quiet { stage = item } } else if stage != nil { quiet { stage = nil } } }
            .fullScreenCover(item: $stage, onDismiss: { if item != nil { item = nil }; onDismiss?() }) { it in
                PopupStage(close: { item = nil }) { inner(it) }.presentationBackground(.clear)
            }
    }
    private func quiet(_ go: () -> Void) {
        var t = Transaction(); t.disablesAnimations = true
        withTransaction(t, go)
    }
}

private struct PopupStage<C: View>: View {
    let close: () -> Void
    @ViewBuilder let inner: () -> C
    @State private var open = false
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        ZStack {
            Color.black.opacity(open ? 0.34 : 0).ignoresSafeArea().contentShape(Rectangle()).onTapGesture(perform: leave).accessibilityHidden(true)
            ViewThatFits(in: .vertical) { card; ScrollView { card.padding(.vertical, 12) }.scrollBounceBehavior(.basedOnSize) }
                .scaleEffect(open || calm ? 1 : 1.12).opacity(open ? 1 : 0)
        }
        .environment(\.closePopup, leave)
        .onAppear { withAnimation(calm ? .easeOut(duration: 0.18) : .spring(response: 0.36, dampingFraction: 0.8)) { open = true } }
    }

    private var card: some View {
        inner()
            .padding(20).frame(maxWidth: 342)
            .background { RoundedRectangle(cornerRadius: 38, style: .continuous).fill(Palette.popup) }
            .modifier(GlassSurface(shape: RoundedRectangle(cornerRadius: 38, style: .continuous)))
            .shadow(color: .black.opacity(0.18), radius: 34, y: 14)
            .padding(.horizontal, 24).frame(maxWidth: .infinity)
            .accessibilityElement(children: .contain).accessibilityAddTraits(.isModal).accessibilityAction(.escape, leave)
    }

    private func leave() {
        withAnimation(.easeOut(duration: 0.2)) { open = false }
        Task { @MainActor in try? await Task.sleep(for: .milliseconds(210)); close() }
    }
}

/// Zwei gleich breite Tasten nebeneinander wie im Hinweis des Systems: links ruhig zurück, rechts die Handlung in ihrer Farbe.
struct PopupKeys: View {
    enum Tone { case stop, go }
    let title: String
    let tone: Tone
    var busy = false
    let go: () -> Void
    @Environment(\.closePopup) private var close

    var body: some View {
        HStack(spacing: 10) {
            Button { Haptics.tap(); close() } label: { label(T("Abbrechen"), Palette.ink, Palette.popupKey) }
            Button(action: go) {
                if busy { ProgressView().tint(.white).frame(maxWidth: .infinity, minHeight: 50).background(ground, in: Capsule()) } else { label(title, .white, ground) }
            }
            .disabled(busy)
        }
        .buttonStyle(PressStyle())
    }
    private var ground: Color { tone == .stop ? Palette.stop : Palette.go }
    private func label(_ t: String, _ ink: Color, _ ground: Color) -> some View {
        Text(t).font(.pt(17, .semibold)).foregroundStyle(ink).lineLimit(1).minimumScaleFactor(0.75).padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 50).background(ground, in: Capsule()).contentShape(Capsule())
    }
}
