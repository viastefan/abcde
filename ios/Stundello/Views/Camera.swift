import AVFoundation
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Die Kamera des iPhones für Foto oder kurzes Video, mit der Nachfrage davor (`CameraGate`).
struct CameraView: View {
    var video = false
    /// Längste Aufnahme in Sekunden (Chat: 2 Minuten, Defekt-Meldung: 30 Sekunden).
    var seconds: TimeInterval = 120
    let done: (UIImage?, URL?) -> Void

    var body: some View {
        CameraGate(video ? .video : .photo) { CameraPicker(video: video, seconds: seconds, done: done).ignoresSafeArea() }
    }
}

/// Die Kamera selbst. Ohne Kamera (Simulator) die Mediathek.
private struct CameraPicker: UIViewControllerRepresentable {
    var video = false
    /// Längste Aufnahme in Sekunden (Chat: 2 Minuten, Defekt-Meldung: 30 Sekunden).
    var seconds: TimeInterval = 120
    let done: (UIImage?, URL?) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let c = UIImagePickerController()
        c.sourceType = UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .photoLibrary
        c.mediaTypes = [video ? UTType.movie.identifier : UTType.image.identifier]
        if video {
            c.videoQuality = .typeMedium
            c.videoMaximumDuration = seconds
            if c.sourceType == .camera { c.cameraCaptureMode = .video }
        }
        c.delegate = context.coordinator
        return c
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            parent.done(info[.originalImage] as? UIImage, info[.mediaURL] as? URL)
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

/// Holt gleichmäßig verteilte Standbilder aus einem Video. Das Video selbst bleibt auf dem iPhone.
enum VideoFrames {
    static func grab(_ url: URL, max count: Int = 10) async -> [UIImage] {
        let asset = AVURLAsset(url: url)
        guard let length = try? await asset.load(.duration).seconds, length > 0.2 else { return [] }
        let gen = AVAssetImageGenerator(asset: asset)
        gen.appliesPreferredTrackTransform = true
        gen.maximumSize = CGSize(width: 1280, height: 1280)
        let n = min(count, max(2, Int(length / 4) + 1))
        var out: [UIImage] = []
        for i in 0..<n {
            let t = CMTime(seconds: length * (Double(i) + 0.5) / Double(n), preferredTimescale: 600)
            if let img = try? await gen.image(at: t).image { out.append(UIImage(cgImage: img)) }
        }
        return out
    }
}
