import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit

/// Kunstvoller QR-Code (Stefan, 29.12.2026, 10:06: „kunstvolle QR-Codes statt der normalen"): runde Punkte, weiche Ecken an den
/// drei Augen, das Zeichen in der Mitte. Die höchste Fehlerkorrektur (H) trägt die freie Mitte.
struct QRArt: View {
    let text: String
    var ink: Color = Color(hex: 0x14171C)
    /// Das Zeichen in der Mitte. Aus für sehr kleine Codes.
    var logo = true

    var body: some View {
        let grid = QRArt.grid(text)
        Canvas { ctx, size in
            guard let grid else { return }
            let n = grid.count
            let m = min(size.width, size.height) / CGFloat(n)
            let hole = logo ? QRArt.hole(n) : 0..<0
            for y in 0..<n {
                for x in 0..<n where grid[y][x] {
                    if QRArt.inEye(x, y, n) || (hole.contains(x) && hole.contains(y)) { continue }
                    let dot = CGRect(x: CGFloat(x) * m, y: CGFloat(y) * m, width: m, height: m).insetBy(dx: m * 0.06, dy: m * 0.06)
                    ctx.fill(Path(ellipseIn: dot), with: .color(ink))
                }
            }
            // Die drei Augen: ein Ring mit weichen Ecken, darin ein weiches Quadrat.
            for (ex, ey) in [(0, 0), (n - 7, 0), (0, n - 7)] {
                let eye = CGRect(x: CGFloat(ex) * m, y: CGFloat(ey) * m, width: m * 7, height: m * 7)
                ctx.stroke(Path(roundedRect: eye.insetBy(dx: m / 2, dy: m / 2), cornerRadius: m * 2, style: .continuous), with: .color(ink), lineWidth: m)
                ctx.fill(Path(roundedRect: eye.insetBy(dx: m * 2, dy: m * 2), cornerRadius: m, style: .continuous), with: .color(ink))
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .overlay {
            if logo, let grid {
                GeometryReader { g in
                    let side = min(g.size.width, g.size.height) * CGFloat(QRArt.hole(grid.count).count) / CGFloat(grid.count)
                    // Auf der weißen Fläche immer das blaue Zeichen, auch im Dunkeln.
                    LogoMark(height: side * 0.6).environment(\.colorScheme, .light)
                        .frame(width: side, height: side)
                        .position(x: g.size.width / 2, y: g.size.height / 2)
                }
            }
        }
        .accessibilityHidden(true)
    }

    nonisolated private static func inEye(_ x: Int, _ y: Int, _ n: Int) -> Bool {
        (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7)
    }

    /// Die freie Mitte: knapp ein Viertel der Breite, ungerade, damit sie genau in der Mitte sitzt.
    nonisolated private static func hole(_ n: Int) -> Range<Int> {
        let k = max(5, Int((Double(n) * 0.23).rounded())) | 1
        let from = (n - k) / 2
        return from..<(from + k)
    }

    @MainActor private static var known: [String: [[Bool]]] = [:]

    /// Die Felder des Codes als Raster (true = dunkel), ohne den weißen Rand.
    @MainActor static func grid(_ text: String) -> [[Bool]]? {
        if let hit = known[text] { return hit }
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        f.correctionLevel = "H"
        guard let out = f.outputImage, let cg = CIContext().createCGImage(out, from: out.extent) else { return nil }
        let w = cg.width, h = cg.height
        guard w > 0, h > 0, w <= 400 else { return nil }
        var px = [UInt8](repeating: 255, count: w * h * 4)
        guard let bitmap = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(),
                                     bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        bitmap.interpolationQuality = .none
        bitmap.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        var rows: [[Bool]] = (0..<h).map { y in (0..<w).map { x in px[(y * w + x) * 4] < 128 } }
        while let first = rows.first, !first.contains(true) { rows.removeFirst() }
        while let last = rows.last, !last.contains(true) { rows.removeLast() }
        guard !rows.isEmpty else { return nil }
        let left = rows.compactMap { $0.firstIndex(of: true) }.min() ?? 0
        let right = rows.compactMap { $0.lastIndex(of: true) }.max() ?? (w - 1)
        guard right >= left else { return nil }
        rows = rows.map { Array($0[left...right]) }
        // Ein QR-Code ist immer quadratisch und mindestens 21 Felder breit.
        guard rows.count == rows[0].count, rows.count >= 21 else { return nil }
        known[text] = rows
        return rows
    }
}
