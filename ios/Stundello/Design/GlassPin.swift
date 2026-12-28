import MapKit
import SwiftUI

/// Kartennadel aus flüssigem Glas (Stefan, 26.12.2026, 23:37: „Mach den Pin Liquid Glas"): ein klarer Tropfen, durch den die Karte
/// schimmert, darin ein hellblauer Kern. Statt des Kerns kann auch ein Profilbild darin sitzen. Dieselbe Nadel auf allen Karten der App.
struct GlassPin<Core: View>: View {
    /// Klein gehalten, damit die Straße darunter lesbar bleibt (Stefan, 28.12.2026, 10:01: „Pin zu groß").
    var size: CGFloat = 30
    /// Beim Erscheinen aufsetzen. Ohne steht sie gleich da, etwa wenn sie eine andere ablöst.
    var drop = true
    @ViewBuilder let core: Core
    @State private var landed = false

    var body: some View {
        core
            .frame(width: size, height: size)
            .frame(height: size * PinDrop.ratio, alignment: .top)
            .modifier(GlassSurface(shape: PinDrop(), tint: Palette.calm.opacity(0.10)))
            .overlay(PinDrop().stroke(LinearGradient(colors: [.white.opacity(0.95), .white.opacity(0.35)], startPoint: .top, endPoint: .bottom), lineWidth: 1))
            .shadow(color: .black.opacity(0.16), radius: size * 0.2, y: size * 0.1)
            .scaleEffect(landed || !drop ? 1 : 0.6, anchor: .bottom).opacity(landed || !drop ? 1 : 0)
            .onAppear { withAnimation(.spring(response: 0.5, dampingFraction: 0.68)) { landed = true } }
            .allowsHitTesting(false)
    }
}

extension GlassPin where Core == PinCore {
    init(size: CGFloat = 30) { self.init(size: size) { PinCore(size: size * 0.44) } }
}

/// Der Kern: eine kleine hellblaue Perle mit weichem Licht von oben.
struct PinCore: View {
    let size: CGFloat
    var body: some View {
        Circle().fill(LinearGradient(colors: [Color(hex: 0x7DBCFA), Color(hex: 0x4B9BF0)], startPoint: .top, endPoint: .bottom))
            .overlay(Circle().fill(RadialGradient(colors: [.white.opacity(0.55), .white.opacity(0)], center: UnitPoint(x: 0.36, y: 0.24), startRadius: 0, endRadius: size * 0.55)))
            .frame(width: size, height: size)
    }
}

/// Runder Kopf, der unten weich in eine kleine Spitze läuft.
struct PinDrop: Shape {
    static let ratio: CGFloat = 1.2
    func path(in rect: CGRect) -> Path {
        let r = rect.width / 2, c = CGPoint(x: rect.midX, y: rect.minY + r), tip = rect.maxY
        let a = CGFloat.pi * 0.31, x = r * cos(a), y = r * sin(a)
        var p = Path()
        p.move(to: CGPoint(x: c.x - x, y: c.y + y))
        p.addArc(center: c, radius: r, startAngle: .radians(.pi - a), endAngle: .radians(a), clockwise: false)
        // Entlang der Rundung hinaus und mit einer kleinen Rundung an der Spitze zurück.
        let k = r * 0.34, soft = r * 0.10
        p.addQuadCurve(to: CGPoint(x: c.x + soft, y: tip - soft * 0.7), control: CGPoint(x: c.x + x - k * sin(a), y: c.y + y + k * cos(a)))
        p.addQuadCurve(to: CGPoint(x: c.x - soft, y: tip - soft * 0.7), control: CGPoint(x: c.x, y: tip + soft * 0.3))
        p.addQuadCurve(to: CGPoint(x: c.x - x, y: c.y + y), control: CGPoint(x: c.x - x + k * sin(a), y: c.y + y + k * cos(a)))
        p.closeSubpath()
        return p
    }
}
