import SwiftUI
import AVFoundation
import Vision
import CoreImage

// Live-Scan (Stefan, 30.12.2026, 19:46): die Kamera erkennt laufend Farbe und Gegenstand und zeigt beides im Bild. Alles läuft auf
// dem Gerät mit Apples Vision, ohne Netz und ohne fremden Code. „Übernehmen" gibt das Standbild und die Farbe zurück; aus dem
// Bild liest Nello danach den Rest (Etikett).

/// Eine erkannte Farbe: deutscher Name als Schlüssel für T(…), dazu die Tuchfarbe des Vier-Farben-Systems, wenn sie passt.
struct ScanColor: Equatable {
    /// Der erkannte Gegenstand als deutsches Wort (Flasche, Tuch …), wenn Vision einen gefunden hat. Zählt nicht beim Vergleich der Farbe.
    var thing: String? = nil
    static func == (a: ScanColor, b: ScanColor) -> Bool { a.name == b.name && abs(a.red - b.red) < 0.02 && abs(a.green - b.green) < 0.02 && abs(a.blue - b.blue) < 0.02 }
    var name: String
    var cloth: String?
    var red: Double, green: Double, blue: Double
    var color: Color { Color(red: red, green: green, blue: blue) }

    static func from(r: Double, g: Double, b: Double) -> ScanColor {
        let mx = max(r, g, b), mn = min(r, g, b), d = mx - mn
        let sat = mx <= 0 ? 0 : d / mx
        var hue = 0.0
        if d > 0.0001 {
            if mx == r { hue = ((g - b) / d).truncatingRemainder(dividingBy: 6) } else if mx == g { hue = (b - r) / d + 2 } else { hue = (r - g) / d + 4 }
            hue *= 60
            if hue < 0 { hue += 360 }
        }
        var name = "Grau", cloth: String? = nil
        if mx < 0.16 { name = "Schwarz" }
        else if sat < 0.14 { name = mx > 0.8 ? "Weiß" : "Grau" }
        else if hue < 16 || hue >= 345 { name = "Rot"; cloth = "rot" }
        else if hue < 40 { name = mx < 0.55 ? "Braun" : "Orange" }
        else if hue < 70 { name = "Gelb"; cloth = "gelb" }
        else if hue < 165 { name = "Grün"; cloth = "gruen" }
        else if hue < 195 { name = "Türkis"; cloth = "blau" }
        else if hue < 255 { name = "Blau"; cloth = "blau" }
        else if hue < 295 { name = "Lila" }
        else { name = "Pink" }
        return ScanColor(name: name, cloth: cloth, red: r, green: g, blue: b)
    }
}

final class LiveScanModel: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    @Published var color: ScanColor?
    @Published var thing: String?
    @Published var denied = false
    let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "stundello.livescan")
    private let context = CIContext()
    private var last: CFTimeInterval = 0
    private var still: CGImage?
    private var ready = false

    /// Was Vision meldet, in einem deutschen Wort. Nur, was beim Putzen vorkommt; alles andere bleibt ungenannt.
    private static let words: [(String, String)] = [("bottle", "Flasche"), ("spray", "Sprühflasche"), ("towel", "Tuch"), ("cloth", "Tuch"), ("rag", "Tuch"), ("sponge", "Schwamm"),
        ("bucket", "Eimer"), ("mop", "Wischmopp"), ("broom", "Besen"), ("brush", "Bürste"), ("glove", "Handschuh"), ("vacuum", "Staubsauger"), ("container", "Kanister"), ("soap", "Seife")]

    func start() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: queue.async { self.build() }
        case .notDetermined: AVCaptureDevice.requestAccess(for: .video) { ok in if ok { self.queue.async { self.build() } } else { DispatchQueue.main.async { self.denied = true } } }
        default: denied = true
        }
    }
    func stop() { queue.async { if self.session.isRunning { self.session.stopRunning() } } }

    private func build() {
        if !ready {
            guard let cam = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back), let input = try? AVCaptureDeviceInput(device: cam), session.canAddInput(input) else {
                DispatchQueue.main.async { self.denied = true }; return
            }
            session.beginConfiguration()
            session.sessionPreset = .hd1280x720
            session.addInput(input)
            let out = AVCaptureVideoDataOutput()
            out.alwaysDiscardsLateVideoFrames = true
            out.setSampleBufferDelegate(self, queue: queue)
            if session.canAddOutput(out) { session.addOutput(out) }
            session.commitConfiguration()
            ready = true
        }
        if !session.isRunning { session.startRunning() }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let now = CACurrentMediaTime()
        guard now - last > 0.3, let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        last = now
        // Die Kamera liefert quer: einmal drehen, dann stimmt das Bild mit dem Hochformat überein.
        let image = CIImage(cvPixelBuffer: buffer).oriented(.right)
        let e = image.extent, side = min(e.width, e.height) * 0.3
        let mid = CGRect(x: e.midX - side / 2, y: e.midY - side / 2, width: side, height: side)
        var found: ScanColor?
        if let avg = CIFilter(name: "CIAreaAverage", parameters: [kCIInputImageKey: image, kCIInputExtentKey: CIVector(cgRect: mid)])?.outputImage {
            var px = [UInt8](repeating: 0, count: 4)
            context.render(avg, toBitmap: &px, rowBytes: 4, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
            found = ScanColor.from(r: Double(px[0]) / 255, g: Double(px[1]) / 255, b: Double(px[2]) / 255)
        }
        var word: String?
        let request = VNClassifyImageRequest()
        try? VNImageRequestHandler(ciImage: image, options: [:]).perform([request])
        for o in (request.results ?? []).prefix(12) where o.confidence > 0.25 {
            let id = o.identifier.lowercased()
            if let hit = Self.words.first(where: { id.contains($0.0) }) { word = hit.1; break }
        }
        still = context.createCGImage(image, from: e)
        DispatchQueue.main.async {
            if self.color != found { self.color = found }
            if self.thing != word { self.thing = word }
        }
    }

    /// Das letzte Bild als Foto.
    func snapshot() -> UIImage? { queue.sync { still.map { UIImage(cgImage: $0) } } }
}

private struct ScanPreview: UIViewRepresentable {
    let session: AVCaptureSession
    final class Box: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var preview: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }
    func makeUIView(context: Context) -> Box { let v = Box(); v.preview.session = session; v.preview.videoGravity = .resizeAspectFill; return v }
    func updateUIView(_ v: Box, context: Context) {}
}

struct LiveScanView: View {
    /// Zweite Zeile, solange noch kein Gegenstand erkannt ist. Beim Rundgang liest niemand ein Etikett.
    var hint = T("Nello liest danach das Etikett.")
    /// Standbild und erkannte Farbe; beides `nil`, wenn nur geschlossen wurde.
    let done: (UIImage?, ScanColor?) -> Void
    @StateObject private var model = LiveScanModel()
    @Environment(\.dismiss) private var dismiss

    var body: some View { CameraGate(.photo) { core } }

    /// Die Kamera selbst, erst nach der Nachfrage.
    private var core: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if model.denied {
                Text(T("Die Kamera ist nicht freigegeben. Erlaube sie in den Einstellungen des iPhones.")).font(Typo.body).foregroundStyle(.white)
                    .multilineTextAlignment(.center).padding(32)
            } else {
                ScanPreview(session: model.session).ignoresSafeArea()
                // Das Feld in der Mitte: dort wird die Farbe gemessen.
                RoundedRectangle(cornerRadius: 34, style: .continuous).strokeBorder(.white.opacity(0.9), lineWidth: 3).frame(width: 150, height: 150)
                    .shadow(color: .black.opacity(0.25), radius: 8)
            }
            VStack(spacing: 0) {
                HStack {
                    Spacer()
                    Button { Haptics.tap(); done(nil, nil); dismiss() } label: {
                        Image(systemName: "xmark").font(.mark(16, .semibold)).foregroundStyle(.white).frame(width: 46, height: 46).background(.black.opacity(0.35), in: Circle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
                }
                .padding(.horizontal, 20).padding(.top, 8)
                Spacer()
                if !model.denied {
                    VStack(spacing: 14) {
                        HStack(spacing: 14) {
                            RoundedRectangle(cornerRadius: 16, style: .continuous).fill(model.color?.color ?? Color.gray.opacity(0.4)).frame(width: 52, height: 52)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(model.color.map { T($0.name) } ?? T("Halte es ins Feld")).font(.pt(22, .heavy)).foregroundStyle(Palette.ink).contentTransition(.opacity)
                                Text(model.thing.map { T($0) } ?? hint).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).fixedSize(horizontal: false, vertical: true)
                            }
                            Spacer(minLength: 0)
                        }
                        Button { Haptics.notify(.success); var c = model.color; c?.thing = model.thing; done(model.snapshot(), c); dismiss() } label: {
                            Text(T("Übernehmen")).font(.pt(17, .semibold)).foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 50).background(Palette.calm, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                    .padding(18).background(Palette.surface, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
                    .padding(.horizontal, 16).padding(.bottom, 12)
                    .animation(.easeOut(duration: 0.2), value: model.color?.name)
                }
            }
        }
        .onAppear { model.start() }
        .onDisappear { model.stop() }
    }
}
