import SwiftUI

/// Aven erklärt den Import ohne viele Worte (Stefan, 16.12.2026): links liegt, was man hat
/// (Screenshot, Liste, Sprache, Papier), es fliegt in Aven hinein, rechts kommt es sortiert
/// heraus: Team, Objekte, Plan. Läuft ruhig in einer Schleife.
struct AvenImportArt: View {
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var start = Date()

    private static let loop = 8.0
    private static let inputs = ["photo.fill", "tablecells.fill", "mic.fill", "doc.text.fill"]
    // Ein sauberer Bogen links und rechts der Kugel (Stefan, 30.12.2026, 15:56: „kann man geiler darstellen"): nichts überlappt,
    // und rechts warten von Anfang an drei leere Plätze, damit das Bild nie einseitig hängt.
    private static let seatsIn: [CGPoint] = [CGPoint(x: -93, y: -78), CGPoint(x: -121, y: -27), CGPoint(x: -121, y: 27), CGPoint(x: -93, y: 78)]
    private static let outputs = ["i3d-team", "i3d-objekte", "i3d-kalender"]
    private static let seatsOut: [CGPoint] = [CGPoint(x: 100, y: -76), CGPoint(x: 128, y: 0), CGPoint(x: 100, y: 76)]

    private func ease(_ v: Double) -> Double { let k = min(1, max(0, v)); return k * k * (3 - 2 * k) }
    /// 0 zeigen, 1 lesen, 2 fertig.
    private func step(_ t: Double) -> Int { t < 2.4 ? 0 : t < 4 ? 1 : 2 }

    var body: some View {
        TimelineView(.animation(paused: calm)) { c in
            let t = calm ? 6 : max(0, c.date.timeIntervalSince(start)).truncatingRemainder(dividingBy: Self.loop)
            VStack(spacing: 14) {
                ZStack {
                    ForEach(0..<3, id: \.self) { i in
                        RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Palette.wellKey).frame(width: 62, height: 62)
                            .offset(x: Self.seatsOut[i].x, y: Self.seatsOut[i].y)
                    }
                    ForEach(0..<4, id: \.self) { i in source(i, t) }
                    AvenIris(size: 104, mood: step(t) == 1 ? .thinking : .idle).allowsHitTesting(false)
                    ForEach(0..<3, id: \.self) { i in result(i, t) }
                }
                .frame(maxWidth: .infinity).frame(height: 230)
                caption(step(t))
            }
        }
        .onAppear { start = Date() }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(T("Zeig oder erzähl mir, was du hast. Ich sortiere es, du prüfst nur kurz."))
    }

    private func caption(_ s: Int) -> some View {
        let lines = [T("Zeig oder erzähl mir, was du hast."), T("Ich lese und sortiere alles."), T("Du prüfst kurz, fertig.")]
        return ZStack {
            Text(lines[s]).id(s).transition(.opacity)
                .font(.pt(22, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity).frame(height: 56)
        .animation(.easeInOut(duration: 0.35), value: s)
    }

    private func source(_ i: Int, _ t: Double) -> some View {
        let seat = Self.seatsIn[i]
        let go = ease((t - 0.9 - Double(i) * 0.32) / 0.95)
        let back = ease((t - 7.3 - Double(i) * 0.08) / 0.5)
        let away = back > 0 ? 0 : go
        let hover = sin(t * 1.6 + Double(i) * 1.7) * 3 * (1 - away)
        return Image(systemName: Self.inputs[i]).font(.mark(20, .bold)).foregroundStyle(Palette.ink)
            .frame(width: 50, height: 50)
            .background(Palette.wellKey, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .scaleEffect(back > 0 ? 0.8 + 0.2 * back : 1 - 0.75 * away)
            .opacity(back > 0 ? back : 1 - ease((away - 0.6) / 0.4))
            .offset(x: seat.x * (1 - away), y: seat.y * (1 - away) - sin(away * .pi) * 16 + hover)
    }

    private func result(_ i: Int, _ t: Double) -> some View {
        let seat = Self.seatsOut[i]
        let out = ease((t - 3.5 - Double(i) * 0.3) / 0.8)
        let leave = ease((t - 7.2) / 0.5)
        let hover = sin(t * 1.5 + Double(i) * 2) * 3 * out
        let tick = ease((t - 4.2 - Double(i) * 0.3) / 0.35)
        return Image(Self.outputs[i]).resizable().scaledToFit().frame(width: 42, height: 42)
            .frame(width: 62, height: 62)
            .cardGround(22)
            .overlay(alignment: .topTrailing) {
                Image(systemName: "checkmark").font(.mark(10, .heavy)).foregroundStyle(Palette.startGlyph)
                    .frame(width: 22, height: 22).background(Palette.calm, in: Circle()).offset(x: 6, y: -6).scaleEffect(tick)
            }
            .scaleEffect(0.25 + 0.75 * out)
            .opacity(ease(out / 0.5) * (1 - leave))
            .offset(x: seat.x * out, y: seat.y * out - sin(out * .pi) * 14 + hover)
    }
}
