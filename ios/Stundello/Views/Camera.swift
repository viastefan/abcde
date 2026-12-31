import AVFoundation
import PhotosUI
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

/// Taste mit eigenem Aussehen für ein Bild: aufnehmen oder aus den Fotos wählen. Vorher öffnete die Kamera-Taste an Aufgaben und
/// Beanstandungen nur die Mediathek, vor Ort ließ sich dort kein Foto machen (31.12.2026).
struct PhotoMenu<Face: View>: View {
    /// So viele Bilder dürfen höchstens noch dazu.
    var most = 4
    let take: ([UIImage]) -> Void
    @ViewBuilder let face: () -> Face
    @State private var camera = false
    @State private var choosing = false
    @State private var picks: [PhotosPickerItem] = []

    var body: some View {
        Menu {
            Button { camera = true } label: { Label(T("Foto aufnehmen"), systemImage: "camera") }
            Button { choosing = true } label: { Label(T("Aus Fotos wählen"), systemImage: "photo.on.rectangle") }
        } label: { face() }
        .buttonStyle(.plain)
        .menuOrder(.fixed)
        .accessibilityLabel(T("Foto hinzufügen"))
        .photosPicker(isPresented: $choosing, selection: $picks, maxSelectionCount: max(1, most), matching: .images)
        .onChange(of: picks) { _, items in if !items.isEmpty { Task { await load(items) } } }
        .fullScreenCover(isPresented: $camera) { CameraView { image, _ in if let image { take([image]) } }.ignoresSafeArea() }
    }

    private func load(_ items: [PhotosPickerItem]) async {
        var out: [UIImage] = []
        for item in items {
            if let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) { out.append(image) }
        }
        picks = []
        if !out.isEmpty { take(out) }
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
