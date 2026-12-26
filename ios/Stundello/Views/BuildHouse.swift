import SwiftUI

/// Das Gebäude setzt sich zusammen (Stefan, 26.12.2026, 23:47): Stein für Stein von unten nach oben. Erkennt Nello beim Tippen eine andere
/// Art von Objekt, fliegt das alte auseinander und das passende baut sich neu auf. `loose`: Nello liest gerade, die Teile schweben.
struct BuildHouse: View {
    let image: String
    var size: CGFloat = 170
    var loose = false
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = ""
    @State private var built = false
    @State private var solid = false
    @State private var breath = false
    private static let cols = 6, rows = 7

    var body: some View {
        ZStack {
            if !solid || loose {
                ForEach(0..<(Self.rows * Self.cols), id: \.self) { i in stone(i % Self.cols, i / Self.cols) }
            }
            // Am Schluss das ganze Bild, damit keine Fuge bleibt.
            Image(shown.isEmpty ? image : shown).resizable().scaledToFit().frame(width: size, height: size).opacity(solid && !loose ? 1 : 0)
        }
        .frame(width: size, height: size)
        .task(id: image) { await change() }
        .onChange(of: loose) { _, on in
            guard !still else { return }
            withAnimation(on ? .easeInOut(duration: 1.1).repeatForever(autoreverses: true) : .spring(response: 0.5, dampingFraction: 0.6)) { breath = on }
            if !on { Haptics.firm() }
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }

    private func stone(_ c: Int, _ r: Int) -> some View {
        let w = size / CGFloat(Self.cols), h = size / CGFloat(Self.rows)
        let low = Self.rows - 1 - r, mid = CGFloat(c) - CGFloat(Self.cols - 1) / 2, up = CGFloat(r) - CGFloat(Self.rows - 1) / 2
        let far = CGSize(width: mid * w * 1.1 + CGFloat((r * 7 + c * 3) % 5 - 2) * 9, height: -size * 0.32 - CGFloat((c * 5 + r) % 4) * 14)
        let gap = CGSize(width: mid * 6, height: up * 6)
        return Image(shown.isEmpty ? image : shown).resizable().scaledToFit().frame(width: size, height: size)
            .mask(alignment: .topLeading) { Rectangle().frame(width: w + 0.6, height: h + 0.6).offset(x: CGFloat(c) * w, y: CGFloat(r) * h) }
            .rotationEffect(.degrees(built ? 0 : Double((c * 3 + r * 5) % 7 - 3) * 7), anchor: UnitPoint(x: (CGFloat(c) + 0.5) / CGFloat(Self.cols), y: (CGFloat(r) + 0.5) / CGFloat(Self.rows)))
            .offset(built ? (breath ? gap : .zero) : far)
            .opacity(built ? 1 : 0)
            .animation(still ? nil : built ? .spring(response: 0.5, dampingFraction: 0.72).delay(Double(low) * 0.075 + Double(c) * 0.018) : .easeIn(duration: 0.2).delay(Double(r) * 0.018), value: built)
    }

    private func change() async {
        if still { shown = image; built = true; solid = true; return }
        if !shown.isEmpty, shown != image {
            solid = false; built = false
            Haptics.tap()
            try? await Task.sleep(for: .milliseconds(330))
        }
        guard !Task.isCancelled else { return }
        shown = image
        try? await Task.sleep(for: .milliseconds(30))
        built = true
        for k in 0..<4 { try? await Task.sleep(for: .milliseconds(150)); if Task.isCancelled { return }; Haptics.tick(0.25 + 0.08 * CGFloat(k)) }
        try? await Task.sleep(for: .milliseconds(620))
        guard !Task.isCancelled else { return }
        solid = true
    }
}
