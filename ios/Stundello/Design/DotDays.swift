import SwiftUI

/// Der Monat als Punkte-Diagramm (Stefan, 26.12.2026, 22:30: „sowas in der Art von be ui, dot histogram"): je Tag eine Spalte, jeder Punkt
/// steht für ein Stück Arbeitszeit. Antippen wählt einen Tag, seitlich ziehen einen Zeitraum; darunter steht, wie viele Stunden das sind.
struct DotDays: View {
    let month: Date
    /// Stunden je Tag des Monats, 1 bis 31.
    let hours: [Int: Double]
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var picked: ClosedRange<Int>?
    @State private var anchor: Int?
    @State private var born = Date()
    @State private var settled = false

    private static let tall: CGFloat = 104
    private var days: Int { Calendar.current.range(of: .day, in: .month, for: month)?.count ?? 30 }
    private var top: Double { max(2, hours.values.max() ?? 0) }
    /// So fein wie möglich, aber höchstens zehn Punkte übereinander.
    private var step: Double { [0.25, 0.5, 1, 2].first { (top / $0).rounded(.up) <= 10 } ?? 3 }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            GeometryReader { g in
                TimelineView(.animation(paused: settled || still)) { tl in
                    Canvas { ctx, size in draw(ctx, size, still || settled ? 9 : tl.date.timeIntervalSince(born)) }
                }
                .contentShape(Rectangle())
                .onTapGesture { p in
                    let d = day(p.x, g.size.width)
                    Haptics.select()
                    withAnimation(.snappy(duration: 0.25)) { picked = picked == d...d ? nil : d...d }
                }
                .gesture(
                    DragGesture(minimumDistance: 8)
                        .onChanged { v in
                            let a = anchor ?? day(v.startLocation.x, g.size.width), b = day(v.location.x, g.size.width), next = min(a, b)...max(a, b)
                            anchor = a
                            if next != picked { Haptics.select(); picked = next }
                        }
                        .onEnded { _ in anchor = nil }
                )
            }
            .frame(height: Self.tall)
            .accessibilityHidden(true)
            foot
        }
        .task(id: month) {
            picked = nil; born = Date(); settled = false
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            if !Task.isCancelled { settled = true }
        }
    }

    @ViewBuilder private var foot: some View {
        HStack(spacing: 8) {
            if let p = picked {
                let min = Int((p.reduce(0.0) { $0 + (hours[$1] ?? 0) } * 60).rounded())
                Text(p.count == 1 ? name(p.lowerBound) : name(p.lowerBound) + " – " + name(p.upperBound)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 0)
                Text(verbatim: String(format: "%d:%02d ", min / 60, min % 60) + T("Std.")).fontWeight(.semibold).foregroundStyle(Palette.ink).monospacedDigit().contentTransition(.numericText(value: Double(min)))
                Button { Haptics.tap(); withAnimation(.snappy(duration: 0.25)) { picked = nil } } label: {
                    Image(systemName: "xmark").font(.mark(11, .bold)).foregroundStyle(Palette.soft).frame(width: 24, height: 24).background(Palette.wellKey, in: Circle()).padding(10).contentShape(Circle()).padding(-10)
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Auswahl aufheben"))
            } else {
                Circle().fill(Palette.action).frame(width: 7, height: 7)
                Text(step < 1 ? T("%d Minuten", Int(step * 60)) : step == 1 ? T("1 Stunde") : T("%d Stunden", Int(step))).foregroundStyle(Palette.soft)
                Spacer(minLength: 0)
            }
        }
        .font(.pt(14, .medium)).frame(height: 24)
    }

    private func name(_ d: Int) -> String { Calendar.current.date(byAdding: .day, value: d - 1, to: month).map { Fmt.dayShort($0) } ?? "\(d)." }
    private func day(_ x: CGFloat, _ w: CGFloat) -> Int { min(days, max(1, Int(x / (w / CGFloat(days))) + 1)) }

    private func draw(_ ctx: GraphicsContext, _ size: CGSize, _ age: Double) {
        let pitch = size.width / CGFloat(days), dot = pitch * 0.74
        for d in 1...days {
            let h = hours[d] ?? 0, n = h > 0 ? max(1, Int((h / step).rounded())) : 1, on = picked?.contains(d) ?? true
            let tone = h <= 0 ? Palette.ink.opacity(on && picked != nil ? 0.16 : 0.07) : on ? Palette.action : Palette.ink.opacity(0.16)
            for r in 0..<n {
                // Die Punkte fallen nacheinander an ihren Platz, unten zuerst.
                let k = min(1, max(0, (age - Double(d) * 0.012 - Double(r) * 0.05) / 0.5)), e = 1 - pow(1 - k, 3)
                guard h <= 0 || e > 0 else { continue }
                let rise = h > 0 ? CGFloat(1 - e) * -26 : 0
                let box = CGRect(x: pitch * CGFloat(d - 1) + (pitch - dot) / 2, y: size.height - dot - CGFloat(r) * pitch + rise, width: dot, height: dot)
                ctx.fill(Path(ellipseIn: box), with: .color(tone.opacity(h > 0 ? e : 1)))
            }
        }
    }
}
