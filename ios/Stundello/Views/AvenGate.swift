import SwiftUI

/// Aven per kräftigem Hochwischen (Stefan, 15.12.2026): über „Suchen" auf jeder Seite
/// oder am Ende des Dashboards weiterziehen. Die Iris setzt sich dabei unter dem Finger
/// zusammen, die Haptik steigt an, ab der Schwelle öffnet das Loslassen Aven.
@MainActor
final class AvenGate: ObservableObject {
    static let shared = AvenGate()
    @Published private(set) var pull: Double = 0
    @Published var open = false
    /// Aus der Suche mitgebracht (Stefan, 30.12.2026, 03:24 und 16:20: Suche und Nello in einem Feld): Nello öffnet sich und
    /// antwortet gleich auf diesen Satz.
    var first: String?
    func ask(_ text: String) { first = text; open = true }
    /// Ein Beispielsatz von einer Seite: er steht im Feld bereit, geschickt wird erst mit dem Tipp des Nutzers.
    var draft: String?
    func suggest(_ text: String) { draft = text; open = true }
    private var lastStep = 0

    var armed: Bool { pull >= 1 }

    func drag(_ value: Double) {
        guard !open else { return }
        let v = max(0, min(1.25, value))
        let was = armed
        if v != pull { pull = v }
        if armed != was {
            if armed { Haptics.firm() } else { Haptics.tick(0.4) }
        }
        let step = Int(v * 7)
        if step > lastStep, !armed { Haptics.tick(CGFloat(v)) }
        lastStep = step
    }

    func release() {
        let go = armed
        lastStep = 0
        if go {
            open = true
            Haptics.notify(.success)
        }
        withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) { pull = 0 }
    }
}

/// Liegt über der App: zeigt die Iris beim Ziehen und öffnet Aven als ganze Seite.
struct AvenPullHost: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var gate = AvenGate.shared

    var body: some View {
        let p = min(1, gate.pull)
        ZStack(alignment: .bottom) {
            if gate.pull > 0.02 {
                LinearGradient(colors: [Palette.paper.opacity(0), Palette.paper.opacity(0.94), Palette.paper], startPoint: .top, endPoint: .bottom)
                    .frame(height: 460)
                    .opacity(p)
                    .ignoresSafeArea()
                VStack(spacing: 26) {
                    AvenIris(size: 130, mood: gate.armed ? .speaking : .idle, morphs: false, progress: p)
                        .scaleEffect(0.6 + 0.4 * p + (gate.armed ? 0.08 : 0))
                        .animation(.spring(response: 0.3, dampingFraction: 0.5), value: gate.armed)
                    Text(gate.armed ? T("Loslassen für Nello") : T("Weiter hochziehen"))
                        .font(.pt(20, .heavy)).tracking(-0.4)
                        .foregroundStyle(gate.armed ? Palette.ink : Palette.soft)
                        .contentTransition(.opacity)
                        .opacity(p)
                }
                .padding(.bottom, 60 + 60 * p)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        .allowsHitTesting(false)
        // Ganze Seite statt Fenster, auf jeder Hauptseite gleich (Stefan, 15.12.2026, 21:56 Uhr).
        .fullScreenCover(isPresented: $gate.open) {
            AvenAskSheet().environmentObject(state).preferredColorScheme(state.theme.scheme)
        }
    }
}

/// Am Ende einer Seite kräftig weiterziehen. Nur, wenn die Bewegung schon unten beginnt,
/// damit normales Scrollen Aven nie aus Versehen öffnet.
private struct AvenPullScroll: ViewModifier {
    let enabled: Bool
    @State private var startRaw: CGFloat?

    private func raw(_ g: ScrollGeometry) -> CGFloat {
        g.contentOffset.y + g.containerSize.height - max(g.contentSize.height, g.containerSize.height) - g.contentInsets.bottom
    }

    func body(content: Content) -> some View {
        content
            .onScrollGeometryChange(for: CGFloat.self, of: { raw($0) }) { _, value in
                guard enabled, let start = startRaw else { return }
                AvenGate.shared.drag(Double((value - start - 24) / 105))
            }
            .onScrollPhaseChange { _, phase, context in
                guard enabled else { return }
                if phase == .interacting {
                    let now = raw(context.geometry)
                    startRaw = now > -100 ? now : nil
                } else if startRaw != nil, phase != .tracking {
                    startRaw = nil
                    AvenGate.shared.release()
                }
            }
    }
}

extension View {
    func avenPullAtEnd(_ enabled: Bool = true) -> some View { modifier(AvenPullScroll(enabled: enabled)) }

    /// Hochwischen direkt auf einem Element (die „Suchen"-Pille).
    func avenSwipeUp() -> some View {
        simultaneousGesture(
            DragGesture(minimumDistance: 10, coordinateSpace: .global)
                .onChanged { v in AvenGate.shared.drag(Double(-v.translation.height - 12) / 170) }
                .onEnded { _ in AvenGate.shared.release() }
        )
    }
}


/// Auf den Seiten steht, dass es auch per Sprechen oder mit einem Satz geht (Stefan, 30.12.2026, 22:05: „immer angezeigt werden,
/// dass man das machen soll"). Ein Tipp öffnet Nello, der Beispielsatz steht schon im Feld.
struct NelloHint: View {
    let say: String
    var body: some View {
        Button { Haptics.tap(); AvenGate.shared.suggest(say) } label: {
            HStack(spacing: 12) {
                AvenIris(size: 30, mood: .idle, morphs: false).frame(width: 34, height: 34)
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Sag es Nello")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text("„" + say + "“").font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 8)
                Image(systemName: "mic.fill").font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 38, height: 38).background(Palette.ink.opacity(0.06), in: Circle())
            }
            .padding(.leading, 14).padding(.trailing, 10).padding(.vertical, 10)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}

/// Ruhige Taste mit Nellos Kugel für Wege, bei denen Nello mithilft: statt einer blauen Taste auf leeren Seiten
/// (Stefan, 31.12.2026, 03:49: „hier auch Logik mit Nello drin statt blauem Button").
struct NelloKey: View {
    let title: String
    var symbol = "chevron.right"
    let go: () -> Void

    var body: some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 12) {
                AvenIris(size: 30, mood: .idle, morphs: false).frame(width: 34, height: 34)
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 8)
                Image(systemName: symbol).font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 38, height: 38).background(Palette.ink.opacity(0.06), in: Circle())
            }
            .padding(.leading, 14).padding(.trailing, 10).padding(.vertical, 10)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}
