import CryptoKit
import ImageIO
import SwiftUI
import UIKit

/// Objekt-Bilder im Speicher und auf dem Gerät: einmal geladen, stehen sie danach sofort da.
enum PictureStore {
    private static let memory: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = 120
        return c
    }()

    /// Gesichter liegen klein im Speicher, Objekt-Bilder groß.
    static let large = 1400, face = 360
    private static func name(_ url: URL, _ side: Int) -> String { side == large ? url.absoluteString : url.absoluteString + "#\(side)" }
    static func now(_ url: URL, side: Int = large) -> UIImage? { memory.object(forKey: name(url, side) as NSString) }

    private static func file(_ url: URL, _ side: Int) -> URL? {
        guard let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("objektbilder-3", isDirectory: true) else { return nil }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let key = SHA256.hash(data: Data(name(url, side).utf8)).map { String(format: "%02x", $0) }.joined()
        return dir.appendingPathComponent(key + ".jpg")
    }

    static func load(_ url: URL, side: Int = large) async -> UIImage? {
        if let hit = now(url, side: side) { return hit }
        let path = file(url, side)
        let key = name(url, side) as NSString
        if let path, let data = try? Data(contentsOf: path), let img = UIImage(data: data) {
            memory.setObject(img, forKey: key)
            return img
        }
        // Ein eben gespeichertes Bild liefert die Ablage manchmal erst nach ein paar Sekunden aus. Früher blieb es dann bei den
        // Anfangsbuchstaben, bis man die Seite verließ (A6: „Avatar erstellt, wird nicht angezeigt"). Darum zweimal nachfassen, mehr nicht.
        var found: UIImage?
        for wait in [0.0, 1.5, 5.0] {
            if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
            if Task.isCancelled { return nil }
            if let (data, answer) = try? await URLSession.shared.data(from: url),
               (answer as? HTTPURLResponse).map({ $0.statusCode == 200 }) ?? true {
                found = shrink(data, side)
                break
            }
        }
        guard let img = found else { return nil }
        memory.setObject(img, forKey: key)
        // Eine frei stehende Figur behält ihren durchsichtigen Grund: als JPEG bekam sie eine weiße Scheibe (Stefan, 31.12.2026, 05:15).
        if let path, let small = isFree(img) ? img.pngData() : img.jpegData(compressionQuality: 0.86) { try? small.write(to: path) }
        return img
    }

    /// Gerade selbst gespeichert: das Bild liegt schon auf dem Gerät und steht unter seiner neuen Adresse sofort da (A6).
    static func keep(_ img: UIImage, for url: URL) {
        for side in [large, face] { memory.setObject(img.thumb(CGFloat(side)), forKey: name(url, side) as NSString) }
    }

    private static let freeKnown: NSCache<UIImage, NSNumber> = NSCache()

    /// Steht das Motiv frei, also mit durchsichtigen Ecken? Dann wird es nie in einen Kreis geschnitten und bekommt keinen Grund.
    static func isFree(_ img: UIImage) -> Bool {
        if let hit = freeKnown.object(forKey: img) { return hit.boolValue }
        var free = false
        if let cg = img.cgImage, ![CGImageAlphaInfo.none, .noneSkipFirst, .noneSkipLast].contains(cg.alphaInfo) {
            let n = 8
            var px = [UInt8](repeating: 0, count: n * n * 4)
            if let c = CGContext(data: &px, width: n, height: n, bitsPerComponent: 8, bytesPerRow: n * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) {
                c.draw(cg, in: CGRect(x: 0, y: 0, width: n, height: n))
                let corners = [0, n - 1, n * (n - 1), n * n - 1]
                free = corners.allSatisfy { px[$0 * 4 + 3] < 60 }
            }
        }
        freeKnown.setObject(NSNumber(value: free), forKey: img)
        return free
    }

    /// Beim Abmelden: Bilder einer Firma bleiben nicht auf dem Gerät.
    static func clear() {
        memory.removeAllObjects()
        if let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("objektbilder-3") { try? FileManager.default.removeItem(at: dir) }
    }

    private static func shrink(_ data: Data, _ side: Int) -> UIImage? {
        let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: side]
        guard let src = CGImageSourceCreateWithData(data as CFData, nil), let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return UIImage(data: data) }
        return UIImage(cgImage: cg)
    }
}

/// Gibt es ein Bild, steht bis dahin ruhiges Grau, nie das Zeichen. Das Zeichen kommt nur,
/// wenn das Bild wirklich nicht zu laden ist (Stefan, 16.12.2026).
struct SitePicture<Fallback: View>: View {
    let url: URL
    var side = PictureStore.large
    /// Ein Gesicht: rund geschnitten. Steht das Motiv aber frei (eine Figur ohne Grund), bleibt es ganz und ungeschnitten.
    var face = false
    @ViewBuilder let fallback: Fallback
    @State private var image: UIImage?
    /// Zu welcher Adresse das geladene Bild gehört: nie das Bild eines anderen Objekts zeigen (26.12.2026).
    @State private var shownURL: URL?

    var body: some View {
        ZStack {
            if let img = PictureStore.now(url, side: side) ?? (shownURL == url ? image : nil) {
                if face, PictureStore.isFree(img) {
                    Image(uiImage: img).resizable().interpolation(.high).scaledToFit()
                } else if face {
                    GeometryReader { g in Image(uiImage: img).resizable().scaledToFill().frame(width: g.size.width, height: g.size.height).clipShape(Circle()) }
                } else {
                    Image(uiImage: img).resizable().scaledToFill()
                }
            } else {
                // Nie eine graue Fläche: bis das Bild da ist (oder wenn es keins gibt), stehen Verlauf oder Anfangsbuchstaben.
                fallback
            }
        }
        .task(id: url) {
            image = PictureStore.now(url, side: side); shownURL = url
            guard image == nil else { return }
            let img = await PictureStore.load(url, side: side)
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.2)) { image = img }
        }
    }
}
