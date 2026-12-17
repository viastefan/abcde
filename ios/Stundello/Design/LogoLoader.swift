import SwiftUI

/// Das S von Stundello, das sich in einem Zug malt (Stefan, 17.12.2026, 13:41 Uhr). Auf hellem Grund blau, auf
/// dunklem flach weiß (Bild `StundelloS`). Dieselben Werte wie auf der Website (`src/lib/brand-s.ts`).
/// Die Iris steht nur noch für Aven.
struct LogoMark: View {
    var height: CGFloat = 40
    /// Sichtbar ist der Zug von `from` bis `to` (0 bis 1).
    var from: CGFloat = 0
    var to: CGFloat = 1
    /// Lichtstreif, der darüberläuft (0 = links draußen, 1 = rechts draußen).
    var shine: CGFloat = 0

    private var width: CGFloat { height * LogoSpine.size.width / LogoSpine.size.height }

    var body: some View {
        Image("StundelloS").resizable()
            .overlay {
                LinearGradient(colors: [.white.opacity(0), .white.opacity(0.65), .white.opacity(0)], startPoint: .leading, endPoint: .trailing)
                    .frame(width: width * 0.6, height: height * 1.3)
                    .rotationEffect(.degrees(16))
                    .offset(x: width * (shine * 2.6 - 1.3))
                    .mask { Image("StundelloS").resizable().frame(width: width, height: height) }
            }
            .frame(width: width, height: height)
            .mask {
                if from <= 0 && to >= 1 {
                    Rectangle().padding(-4)
                } else {
                    ZStack {
                        ForEach(0..<LogoSpine.parts.count, id: \.self) { i in
                            let part = LogoSpine.parts[i]
                            let start = max(from, part.from)
                            LogoSpine().trim(from: start, to: max(start, min(to, 1)))
                                .stroke(.black, style: StrokeStyle(lineWidth: height * 0.44, lineCap: .butt))
                                .mask { LogoArea(points: part.area) }
                        }
                    }
                }
            }
            .accessibilityHidden(true)
    }
}

/// Die Laufrichtung des S.
struct LogoSpine: Shape {
    static let size = CGSize(width: 757.7, height: 1000)
    /// Drei Teile, damit sich die Bögen nicht gegenseitig vorzeitig aufdecken.
    static let parts: [(from: CGFloat, area: [CGPoint])] = [
        (0, [(-400, -400), (1200, -400), (1200, 290), (568, 370), (381, 394), (350, 576), (-400, 800)].map { CGPoint(x: $0.0, y: $0.1) }),
        (0.46, [(1200, 260), (560, 362), (369, 392), (338, 566), (460, 1500), (1200, 1500)].map { CGPoint(x: $0.0, y: $0.1) }),
        (0.66, [(352, 560), (-400, 730), (-400, 1500), (500, 1500)].map { CGPoint(x: $0.0, y: $0.1) }),
    ]

    func path(in rect: CGRect) -> Path {
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + x / Self.size.width * rect.width, y: rect.minY + y / Self.size.height * rect.height)
        }
        var path = Path()
        path.move(to: p(800, 95))
        path.addCurve(to: p(350, 250), control1: p(640, 130), control2: p(470, 190))
        path.addCurve(to: p(215, 420), control1: p(235, 305), control2: p(185, 365))
        path.addCurve(to: p(400, 490), control1: p(250, 480), control2: p(330, 470))
        path.addCurve(to: p(575, 650), control1: p(500, 515), control2: p(585, 560))
        path.addCurve(to: p(230, 860), control1: p(560, 750), control2: p(380, 810))
        path.addCurve(to: p(-170, 860), control1: p(110, 900), control2: p(-30, 890))
        return path
    }
}

private struct LogoArea: Shape {
    let points: [CGPoint]

    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.addLines(points.map { CGPoint(x: rect.minX + $0.x / LogoSpine.size.width * rect.width, y: rect.minY + $0.y / LogoSpine.size.height * rect.height) })
        path.closeSubpath()
        return path
    }
}

/// Laden: malt sich, ein Licht läuft darüber, zieht weiter, beginnt neu. `once`: malt sich einmal als reine Linie
/// und bleibt stehen.
struct LogoLoader: View {
    var height: CGFloat = 56
    var once = false
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var began = Date()

    var body: some View {
        TimelineView(.animation(paused: calm)) { context in
            let time = context.date.timeIntervalSince(began)
            if calm {
                LogoMark(height: height)
            } else if once {
                // Nur die Linie, von rechts oben nach unten: ruhig los, dann zügig hinunter. Kein Licht, kein Wachsen (Stefan, 17.12.2026, 16:02 Uhr).
                LogoMark(height: height, to: Self.run(time / 0.85))
            } else {
                let t = time.truncatingRemainder(dividingBy: 2.5)
                LogoMark(height: height, from: pow(Self.part(t, 1.6, 2.4), 2.2), to: Self.ease(t / 1.05), shine: Self.part(t, 0.9, 1.65))
                    .scaleEffect(0.95 + 0.05 * Self.ease(t / 1.05) + 0.03 * Self.bump(t, 0.85, 1.3))
            }
        }
        .frame(height: height)
        .accessibilityLabel(T("Lädt"))
    }

    private static func part(_ t: Double, _ a: Double, _ b: Double) -> CGFloat { CGFloat(min(1, max(0, (t - a) / (b - a)))) }
    private static func bump(_ t: Double, _ a: Double, _ b: Double) -> CGFloat { sin(part(t, a, b) * .pi) }
    /// Langsam los, schnell ins Ziel, die letzten Hundertstel weich.
    private static func run(_ t: Double) -> CGFloat {
        let x = min(1, max(0, t))
        return CGFloat(0.86 * pow(x, 2.6) + 0.14 * x)
    }
    /// Zügig los, weich ins Ziel.
    private static func ease(_ t: Double) -> CGFloat {
        let x = min(1, max(0, t))
        return CGFloat(x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2)
    }
}
