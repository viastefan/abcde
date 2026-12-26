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
        guard let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("objektbilder-2", isDirectory: true) else { return nil }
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
        guard let (data, answer) = try? await URLSession.shared.data(from: url),
              (answer as? HTTPURLResponse).map({ $0.statusCode == 200 }) ?? true,
              let img = shrink(data, side) else { return nil }
        memory.setObject(img, forKey: key)
        if let path, let small = img.jpegData(compressionQuality: 0.86) { try? small.write(to: path) }
        return img
    }

    /// Beim Abmelden: Bilder einer Firma bleiben nicht auf dem Gerät.
    static func clear() {
        memory.removeAllObjects()
        if let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("objektbilder-2") { try? FileManager.default.removeItem(at: dir) }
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
    @ViewBuilder let fallback: Fallback
    @State private var image: UIImage?
    /// Zu welcher Adresse das geladene Bild gehört: nie das Bild eines anderen Objekts zeigen (26.12.2026).
    @State private var shownURL: URL?
    @State private var failed = false

    var body: some View {
        ZStack {
            if let img = PictureStore.now(url, side: side) ?? (shownURL == url ? image : nil) {
                Image(uiImage: img).resizable().scaledToFill()
            } else if failed {
                fallback
            } else {
                Palette.fill
            }
        }
        .task(id: url) {
            image = PictureStore.now(url, side: side); shownURL = url; failed = false
            guard image == nil else { return }
            let img = await PictureStore.load(url, side: side)
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.2)) { image = img; failed = img == nil }
        }
    }
}
