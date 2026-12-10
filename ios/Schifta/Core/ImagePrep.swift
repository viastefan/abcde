import UIKit

/// Foto-Aufbereitung für Story-Momente und Kontrollen: Die API nimmt
/// Data-URLs (Story bis ~2,8 MB, Kontrollen bis 2 MB). Darum hier
/// verkleinern (max. 1200 px Kante) und als JPEG komprimieren, bis die
/// Data-URL sicher unter 1,4 MB bleibt.
enum ImagePrep {
    static func dataURL(from rawData: Data) -> String? {
        guard let image = UIImage(data: rawData) else { return nil }
        let maxSide: CGFloat = 1200
        let longest = max(image.size.width, image.size.height)
        var working = image
        if longest > maxSide {
            let factor = maxSide / longest
            let newSize = CGSize(width: image.size.width * factor, height: image.size.height * factor)
            let renderer = UIGraphicsImageRenderer(size: newSize)
            working = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: newSize)) }
        }
        var quality: CGFloat = 0.7
        while quality >= 0.3 {
            if let jpeg = working.jpegData(compressionQuality: quality) {
                let url = "data:image/jpeg;base64," + jpeg.base64EncodedString()
                if url.count <= 1_400_000 { return url }
            }
            quality -= 0.15
        }
        return nil
    }

    /// Data-URL (vom Server oder lokal) zurück in ein Bild für die Anzeige.
    static func image(fromDataURL urlString: String?) -> UIImage? {
        guard let urlString, urlString.hasPrefix("data:image/"),
              let comma = urlString.firstIndex(of: ",") else { return nil }
        let base64 = String(urlString[urlString.index(after: comma)...])
        guard let data = Data(base64Encoded: base64) else { return nil }
        return UIImage(data: data)
    }
}
