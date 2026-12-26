import SwiftUI
import UIKit
import Vision

/// Liest aus einem Foto ab, wie der Avatar aussehen soll: Hautton, Haarfarbe, Haarlänge, Bart, Farbe der Kleidung. Alles passiert auf dem
/// Gerät, das Foto wird nicht verschickt und nicht gespeichert. Erkannt werden nur Farben und Flächen, keine Person.
enum AvatarFromPhoto {
    private struct RGB { var r: Double; var g: Double; var b: Double
        var light: Double { 0.299 * r + 0.587 * g + 0.114 * b }
        func far(_ o: RGB) -> Double { let m = (r + o.r) / 2, dr = r - o.r, dg = g - o.g, db = b - o.b
            return ((2 + m / 256) * dr * dr + 4 * dg * dg + (2 + (255 - m) / 256) * db * db).squareRoot() }
    }
    private static func rgb(_ hex: String) -> RGB { let v = Int(hex, radix: 16) ?? 0; return RGB(r: Double(v >> 16 & 255), g: Double(v >> 8 & 255), b: Double(v & 255)) }
    private static func near(_ c: RGB, _ list: String) -> String { (AvatarLists.colors[list] ?? []).min { rgb($0).far(c) < rgb($1).far(c) } ?? AvatarLists.start[list]! }

    static func read(_ image: UIImage) async -> AvatarMake? { await Task.detached(priority: .userInitiated) { work(image) }.value }

    private static func work(_ image: UIImage) -> AvatarMake? {
        // Klein und aufrecht zeichnen: reicht für Farben und geht schnell.
        let k = min(1, 720 / max(image.size.width, image.size.height))
        let w = Int(image.size.width * k), h = Int(image.size.height * k)
        guard w > 40, h > 40 else { return nil }
        var px = [UInt8](repeating: 0, count: w * h * 4)
        guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        let drawn: CGImage? = px.withUnsafeMutableBytes { buf in
            guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
            UIGraphicsPushContext(ctx)
            ctx.translateBy(x: 0, y: CGFloat(h)); ctx.scaleBy(x: 1, y: -1)
            image.draw(in: CGRect(x: 0, y: 0, width: w, height: h))
            UIGraphicsPopContext()
            return ctx.makeImage()
        }
        guard let cg = drawn else { return nil }

        let faces = VNDetectFaceRectanglesRequest(), person = VNGeneratePersonSegmentationRequest()
        person.qualityLevel = .balanced
        person.outputPixelFormat = kCVPixelFormatType_OneComponent8
        let handler = VNImageRequestHandler(cgImage: cg)
        try? handler.perform([faces])
        guard let box = faces.results?.max(by: { $0.boundingBox.width < $1.boundingBox.width })?.boundingBox else { return nil }
        try? handler.perform([person])
        // Gesicht in Bildpunkten, oben links ist 0.
        let fw = box.width * CGFloat(w), fh = box.height * CGFloat(h), fx = box.minX * CGFloat(w), fy = (1 - box.maxY) * CGFloat(h)

        // Wer ist Person, was ist Hintergrund? Ohne Maske zählt alles.
        var mask: [UInt8] = [], mw = 0, mh = 0
        if let buf = person.results?.first?.pixelBuffer {
            CVPixelBufferLockBaseAddress(buf, .readOnly)
            mw = CVPixelBufferGetWidth(buf); mh = CVPixelBufferGetHeight(buf)
            let row = CVPixelBufferGetBytesPerRow(buf)
            if let base = CVPixelBufferGetBaseAddress(buf)?.assumingMemoryBound(to: UInt8.self) { for y in 0..<mh { mask.append(contentsOf: UnsafeBufferPointer(start: base + y * row, count: mw)) } }
            CVPixelBufferUnlockBaseAddress(buf, .readOnly)
        }
        let useMask = mask.count == mw * mh && mask.contains { $0 > 128 }

        /// Farben in einem Feld, angegeben in Anteilen des Gesichts. Dazu, wie viel davon zur Person gehört.
        func patch(_ x0: Double, _ x1: Double, _ y0: Double, _ y1: Double) -> (colors: [RGB], part: Double) {
            var out: [RGB] = [], seen = 0
            for i in 0..<18 { for j in 0..<18 {
                let x = Int(Double(fx) + Double(fw) * (x0 + (x1 - x0) * Double(i) / 17)), y = Int(Double(fy) + Double(fh) * (y0 + (y1 - y0) * Double(j) / 17))
                guard x >= 0, y >= 0, x < w, y < h else { continue }
                seen += 1
                if useMask, mask[min(mh - 1, y * mh / h) * mw + min(mw - 1, x * mw / w)] < 128 { continue }
                let p = (y * w + x) * 4
                out.append(RGB(r: Double(px[p]), g: Double(px[p + 1]), b: Double(px[p + 2])))
            } }
            return (out, seen == 0 ? 0 : Double(out.count) / Double(seen))
        }
        /// Mittlere Farbe nach Helligkeit: einzelne Glanzlichter und Schatten fallen raus.
        func middle(_ c: [RGB]) -> RGB? {
            guard c.count > 12 else { return nil }
            let s = c.sorted { $0.light < $1.light }, m = s[(s.count * 3 / 10)..<(s.count * 7 / 10)], n = Double(m.count)
            return RGB(r: m.reduce(0) { $0 + $1.r } / n, g: m.reduce(0) { $0 + $1.g } / n, b: m.reduce(0) { $0 + $1.b } / n)
        }

        var m = AvatarLists.start
        m["background"] = "e1e9fe"
        guard let skin = middle(patch(0.18, 0.36, 0.52, 0.68).colors + patch(0.64, 0.82, 0.52, 0.68).colors) else { return nil }
        // Fotos sind dunkler als die flächigen Töne des Avatars, darum etwas aufhellen.
        m["skin"] = near(RGB(r: min(255, skin.r * 1.18), g: min(255, skin.g * 1.16), b: min(255, skin.b * 1.14)), "skin")

        // Haare: das Band über der Stirn. Gehört dort kaum etwas zur Person oder hat es die Farbe der Haut, sind es wenig oder keine.
        let top = patch(0.2, 0.8, -0.22, -0.02), hair = middle(top.colors)
        // Auch mit der Stirn vergleichen: bei einer Glatze sieht das Band darüber aus wie sie, nur anders beleuchtet.
        let front = middle(patch(0.3, 0.7, 0.04, 0.16).colors)
        let bald = hair.map { h in h.far(skin) < 70 || (front.map { h.far($0) < 55 && $0.far(skin) < 90 } ?? false) } ?? true
        if let hair, !bald { m["hairColor"] = near(hair, "hairColor") }
        func like(_ c: [RGB], _ o: RGB, _ far: Double = 95) -> Double { c.isEmpty ? 0 : Double(c.filter { $0.far(o) < far && $0.far(skin) > 55 }.count) / Double(c.count) }
        let tall = patch(0.25, 0.75, -0.5, -0.3)
        if bald { m["hair"] = top.part < 0.35 || hair == nil ? "bald" : "buzz" }
        else if let hair {
            // Neben dem Kinn und auf den Schultern: steht dort noch Haar, ist es lang.
            let chin = patch(-0.28, -0.04, 0.7, 1.05), chinR = patch(1.04, 1.28, 0.7, 1.05), low = patch(-0.3, 0.0, 1.2, 1.6), lowR = patch(1.0, 1.3, 1.2, 1.6)
            let side = max(like(chin.colors, hair) * chin.part, like(chinR.colors, hair) * chinR.part)
            let down = max(like(low.colors, hair) * low.part, like(lowR.colors, hair) * lowR.part)
            m["hair"] = down > 0.22 && side > 0.2 ? "long" : side > 0.24 ? "bobPart" : like(tall.colors, hair) * tall.part > 0.55 ? "quiff" : "sidePart"
        }
        // Bart: das Kinn ist deutlich dunkler als die Wangen. Bei langem Haar bleibt er weg, dort täuscht der Schatten.
        if m["hair"] != "long", m["hair"] != "bobPart" {
            let c = middle(patch(0.32, 0.68, 0.9, 1.02).colors), lip = middle(patch(0.38, 0.62, 0.66, 0.72).colors)
            if let c, c.far(skin) > 62, c.light < skin.light - 20 { m["beard"] = "full"; if bald { m["hairColor"] = near(c, "hairColor") } }
            else if let lip, lip.far(skin) > 85, lip.light < skin.light - 30 { m["beard"] = "mustache" }
        }
        if let cloth = middle(patch(0.1, 0.9, 1.65, 2.0).colors) { m["clothesColor"] = near(cloth, "clothesColor"); m["clothes"] = "crew" }
        m["mouth"] = "smile"
        return m
    }
}
