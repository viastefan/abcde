import SwiftUI

/// Ein Weg von einer leeren Seite aus: was man hier tun kann und was der Tipp öffnet.
struct NelloWay: Identifiable {
    let title: String
    let go: () -> Void
    var id: String { title }
    init(_ title: String, go: @escaping () -> Void) { self.title = title; self.go = go }
}

/// Leere Seite nur mit Nello (Stefan, 31.12.2026, 22:55: „alle Icons raus … nur Orbit und Text daneben, und bei Klick gelangt man in die Ansicht
/// dafür"; 23:04: „überall nur noch Nello"). Kein Zeichen, kein Kasten.
/// Ein Weg: groß neben der Kugel, darüber klein, was fehlt. Mehrere Wege: ein Rad um die Kugel (`WayWheel`). Kein Weg: Titel und ein Satz.
struct NelloEmpty: View {
    let title: String
    var text: String? = nil
    var ways: [NelloWay] = []

    var body: some View {
        Group {
            if ways.count > 1 { WayWheel(title: title, ways: ways) }
            else {
                HStack(spacing: 16) {
                    AvenIris(size: 62, mood: .idle).frame(width: 62, height: 62)
                        .allowsHitTesting(false).contentShape(Rectangle())
                        .onTapGesture { if let w = ways.first { Haptics.tap(); w.go() } }
                    if let w = ways.first {
                        Button { Haptics.tap(); w.go() } label: {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(title).font(.pt(16, .medium)).foregroundStyle(Palette.soft)
                                Text(w.title).font(.pt(29, .heavy)).tracking(-1).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    } else {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(title).font(.pt(24, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                            if let text, !text.isEmpty { Text(text).font(Typo.body).foregroundStyle(Palette.soft) }
                        }
                        .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .multilineTextAlignment(.leading)
            }
        }
        .frame(maxWidth: .infinity)
    }
}

/// Die Wege als Rad um Nello (Stefan, 31.12.2026, 23:03: „das Scrollen bewegen, die Auswahl aber immer mittig, eine Kurve nach außen bei der
/// Auswahl und verblassend nach oben und unten"). Die Mitte steht neben der Kugel am weitesten außen, die Nachbarn laufen auf einem Bogen um sie
/// herum und verblassen. Ab drei Wegen dreht es endlos. Ein Tipp öffnet den Weg; steht er noch nicht in der Mitte, rollt er erst dorthin.
private struct WayWheel: View {
    let title: String
    let ways: [NelloWay]
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var at = 0
    /// Wo das Rad vor dem Tipp stand.
    @State private var stood = 0
    @State private var ready = false
    @State private var turning = false

    private let row: CGFloat = 60
    private var count: Int { ways.count }
    private var endless: Bool { count > 2 }
    private var ids: [Int] { Array(0..<(endless ? count * 60 : count)) }
    private var start: Int { endless ? count * 30 : 0 }
    /// Nur so viele Nachbarn, dass nie derselbe Weg zweimal zu sehen ist.
    private var height: CGFloat { row * (count > 4 ? 5.2 : 3.5) }

    private func word(_ i: Int) -> some View {
        Text(ways[i % count].title).font(.pt(30, .heavy)).tracking(-1).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
    }

    var body: some View {
        VStack(spacing: 18) {
            // Unsichtbar so breit wie der längste Weg: Kugel und Wort stehen zusammen mittig auf der Seite.
            VStack(alignment: .leading) { ForEach(0..<count, id: \.self) { word($0) } }
                .padding(.leading, 82).hidden().frame(height: height)
                .overlay {
                    ZStack(alignment: .leading) {
                        if ready {
                            BigWheel(ids: ids, at: $at, rowHeight: row, height: height, bow: 46, tilt: 5, lead: 82, tap: open, say: { ways[$0 % count].title }) { word($0) }
                                .transition(.opacity)
                        }
                        AvenIris(size: 62, mood: turning ? .searching : .idle).frame(width: 62, height: 62)
                            .allowsHitTesting(false).contentShape(Rectangle()).onTapGesture { open(at) }
                    }
                }
            Text(title).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
        }
        .onAppear(perform: roll)
        .onChange(of: at) { _, now in
            stood = now; turning = true
            Task { try? await Task.sleep(for: .milliseconds(700)); if at == now { turning = false } }
        }
        .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton)
        .accessibilityAction { open(at) }
    }

    /// Beim Öffnen rollt das Rad einmal in seine Mitte: so sieht man, dass es sich drehen lässt.
    private func roll() {
        guard !ready else { return }
        at = still ? start : start + (endless ? 2 : 1); stood = at
        withAnimation(.easeOut(duration: 0.3)) { ready = true }
        guard !still else { return }
        Task { try? await Task.sleep(for: .milliseconds(480)); at = start }
    }

    private func open(_ i: Int) {
        let far = stood != i
        Haptics.tap()
        Task { if far { try? await Task.sleep(for: .milliseconds(360)) }; ways[i % count].go() }
    }
}
