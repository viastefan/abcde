import SwiftUI

/// Gruppenbild im Chat (Stefan, 16.12.2026, 14:45 Uhr), klein wie ein Profilbild:
/// allein steht das eigene Gesicht groß da, bis vier rücken eng zusammen und drehen sich ruhig,
/// ab fünf strömen die Gesichter aus der Mitte nach außen, angeordnet wie die Kugel der Website.
struct TeamSwarm: View {
    let people: [ChatMate]
    var size: CGFloat = 60
    @Environment(\.accessibilityReduceMotion) private var calm

    private var faces: [ChatMate] { Array(people.prefix(12)) }

    var body: some View {
        Group {
            if faces.count <= 1 {
                Avatar(name: faces.first?.name ?? faces.first?.email ?? "", size: size, email: faces.first?.email)
            } else {
                TimelineView(.animation(minimumInterval: 1 / 30, paused: calm)) { ctx in
                    let t = calm ? 0 : ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 86_400)
                    ZStack {
                        ForEach(Array(faces.enumerated()), id: \.offset) { i, m in
                            let s = faces.count < 5 ? close(i, t) : flow(i, t)
                            Avatar(name: m.name ?? m.email, size: s.base, email: m.email)
                                .overlay(Circle().strokeBorder(Palette.surface, lineWidth: 1.5))
                                .scaleEffect(s.scale).opacity(s.alpha)
                                .offset(x: s.x, y: s.y).zIndex(s.z)
                        }
                    }
                    .frame(width: size, height: size)
                }
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    private struct Spot { var x: CGFloat; var y: CGFloat; var base: CGFloat; var scale: CGFloat; var alpha: Double; var z: Double }

    /// Zwei bis vier: dicht nebeneinander, der Kreis dreht sich langsam.
    private func close(_ i: Int, _ t: Double) -> Spot {
        let n = Double(faces.count)
        let d: CGFloat = size * (faces.count == 2 ? 0.6 : faces.count == 3 ? 0.53 : 0.48)
        let reach: Double = Double(size - d) / 2
        let a: Double = Double(i) / n * 2 * .pi - .pi * 0.75 + t * 0.22
        return Spot(x: CGFloat(cos(a) * reach), y: CGFloat(sin(a) * reach), base: d, scale: 1, alpha: 1, z: n - Double(i))
    }

    /// Ab fünf: jedes Gesicht wächst in der Mitte auf, wandert nach außen und löst sich am Rand auf.
    private func flow(_ i: Int, _ t: Double) -> Spot {
        let n = Double(faces.count)
        let way: Double = (t / (n * 1.5) + Double(i) / n).truncatingRemainder(dividingBy: 1)
        let a: Double = Double(i) * 2.399963 + t * 0.12
        let d: CGFloat = size * 0.46
        let reach: Double = Double(size) * 0.4 * way.squareRoot()
        let grow: Double = min(1, way / 0.16)
        let fade: Double = min(1, (1 - way) / 0.2)
        let soft: Double = grow * grow * (3 - 2 * grow)
        let scale: Double = soft * (1.12 - 0.5 * way) * (0.5 + 0.5 * fade)
        return Spot(x: CGFloat(cos(a) * reach), y: CGFloat(sin(a) * reach), base: d, scale: CGFloat(max(0.01, scale)), alpha: min(1, soft * 1.4) * fade, z: 1 - way)
    }
}
