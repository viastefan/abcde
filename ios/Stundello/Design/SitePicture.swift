import CryptoKit
import ImageIO
import SwiftUI
import UIKit

/// Objekt-Bilder im Speicher und auf dem Gerät: einmal geladen, stehen sie danach sofort da.
enum PictureStore {
    private static let memory: NSCache<NSURL, UIImage> = {
        let c = NSCache<NSURL, UIImage>()
        c.countLimit = 120
        return c
    }()

    static func now(_ url: URL) -> UIImage? { memory.object(forKey: url as NSURL) }

    private static func file(_ url: URL) -> URL? {
        guard let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("objektbilder-2", isDirectory: true) else { return nil }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let key = SHA256.hash(data: Data(url.absoluteString.utf8)).map { String(format: "%02x", $0) }.joined()
        return dir.appendingPathComponent(key + ".jpg")
    }

    static func load(_ url: URL) async -> UIImage? {
        if let hit = now(url) { return hit }
        let path = file(url)
        if let path, let data = try? Data(contentsOf: path), let img = UIImage(data: data) {
            memory.setObject(img, forKey: url as NSURL)
            return img
        }
        guard let (data, answer) = try? await URLSession.shared.data(from: url),
              (answer as? HTTPURLResponse).map({ $0.statusCode == 200 }) ?? true,
              let img = shrink(data) else { return nil }
        memory.setObject(img, forKey: url as NSURL)
        if let path, let small = img.jpegData(compressionQuality: 0.86) { try? small.write(to: path) }
        return img
    }

    /// Beim Abmelden: Bilder einer Firma bleiben nicht auf dem Gerät.
    static func clear() {
        memory.removeAllObjects()
        if let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?.appendingPathComponent("objektbilder-2") { try? FileManager.default.removeItem(at: dir) }
    }

    private static func shrink(_ data: Data) -> UIImage? {
        let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 1400]
        guard let src = CGImageSourceCreateWithData(data as CFData, nil), let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return UIImage(data: data) }
        return UIImage(cgImage: cg)
    }
}

/// Gibt es ein Bild, steht bis dahin ruhiges Grau, nie das Zeichen. Das Zeichen kommt nur,
/// wenn das Bild wirklich nicht zu laden ist (Stefan, 16.12.2026).
struct SitePicture<Fallback: View>: View {
    let url: URL
    @ViewBuilder let fallback: Fallback
    @State private var image: UIImage?
    /// Zu welcher Adresse das geladene Bild gehört: nie das Bild eines anderen Objekts zeigen (26.12.2026).
    @State private var shownURL: URL?
    @State private var failed = false

    var body: some View {
        ZStack {
            if let img = PictureStore.now(url) ?? (shownURL == url ? image : nil) {
                Image(uiImage: img).resizable().scaledToFill()
            } else if failed {
                fallback
            } else {
                Palette.fill
            }
        }
        .task(id: url) {
            image = PictureStore.now(url); shownURL = url; failed = false
            guard image == nil else { return }
            let img = await PictureStore.load(url)
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.2)) { image = img; failed = img == nil }
        }
    }
}
