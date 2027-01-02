import AVFoundation
import CoreLocation
import ImageIO
import MapKit
import PhotosUI
import QuickLook
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import VisionKit

/// Anhang vor dem Senden: Foto, Video, PDF oder jede andere Datei (Stefan, 15.12.2026, 21:57 Uhr).
struct ChatDraftFile: Identifiable, Equatable {
    let id = UUID()
    let name: String
    let type: String
    let data: Data
    var thumb: UIImage?
    static func == (a: ChatDraftFile, b: ChatDraftFile) -> Bool { a.id == b.id }
}

enum ChatFiles {
    static let most = 10
    static let limit = 25 * 1024 * 1024
    /// Ein Stück je Anfrage; der Server nimmt höchstens 4,5 MB samt Verpackung.
    static let chunk = 3 * 1024 * 1024

    static func mime(_ ext: String) -> String { UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream" }

    static func photo(_ image: UIImage, name: String? = nil) -> ChatDraftFile? {
        let side = max(image.size.width, image.size.height)
        let k = min(1, 2000 / max(1, side))
        let size = CGSize(width: image.size.width * k, height: image.size.height * k)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let small = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let jpeg = small.jpegData(compressionQuality: 0.8) else { return nil }
        return ChatDraftFile(name: name ?? "Foto.jpg", type: "image/jpeg", data: jpeg, thumb: thumb(jpeg, 240))
    }

    /// Datei vom iPhone oder aus iCloud; Bilder bleiben, wie sie sind, solange sie klein genug sind.
    static func file(_ url: URL) -> ChatDraftFile? {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else { return nil }
        let type = mime(url.pathExtension)
        if type.hasPrefix("image/"), data.count > 4_000_000, let ui = UIImage(data: data) {
            return photo(ui, name: url.deletingPathExtension().lastPathComponent + ".jpg")
        }
        return ChatDraftFile(name: url.lastPathComponent, type: type, data: data, thumb: type.hasPrefix("image/") ? thumb(data, 240) : nil)
    }

    /// Video auf ein handliches MP4 bringen, samt Standbild.
    static func video(_ source: URL) async -> ChatDraftFile? {
        let asset = AVURLAsset(url: source)
        let out = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        defer { try? FileManager.default.removeItem(at: out) }
        var data: Data?
        if let job = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetMediumQuality) {
            job.shouldOptimizeForNetworkUse = true
            if (try? await job.export(to: out, as: .mp4)) != nil { data = try? Data(contentsOf: out) }
        }
        guard let bytes = data else { return nil }
        let maker = AVAssetImageGenerator(asset: asset)
        maker.appliesPreferredTrackTransform = true
        maker.maximumSize = CGSize(width: 480, height: 480)
        let still = try? await maker.image(at: .zero).image
        return ChatDraftFile(name: "Video.mp4", type: "video/mp4", data: bytes, thumb: still.map { UIImage(cgImage: $0) })
    }

    static func thumb(_ data: Data, _ side: CGFloat) -> UIImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: side * 2]
        return CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary).map { UIImage(cgImage: $0) }
    }

    private struct Up: Decodable { var file: ChatFileInfo? }

    /// In Stücken hochladen. `step` meldet den Fortschritt von 0 bis 1.
    @MainActor
    static func upload(_ f: ChatDraftFile, to: String, path: String = "api/chat/file", extra: [String: Any] = [:], api: APIClient, step: (Double) -> Void) async throws -> ChatFileInfo {
        let total = max(1, Int((Double(f.data.count) / Double(chunk)).rounded(.up)))
        let id = UUID().uuidString.lowercased()
        for i in 0..<total {
            let part = f.data.subdata(in: (i * chunk)..<min(f.data.count, (i + 1) * chunk))
            var body: [String: Any] = ["toEmail": to, "upload": id, "index": i, "total": total, "name": f.name, "type": f.type, "data": part.base64EncodedString()]
            extra.forEach { body[$0.key] = $0.value }
            let (raw, _) = try await api.raw("POST", path, body: body, timeout: 120)
            step(Double(i + 1) / Double(total))
            if i == total - 1, let done = try? JSONDecoder().decode(Up.self, from: raw).file { return done }
        }
        throw APIError.unreadable
    }

    /// Anhang einmal laden, danach liegt er im temporären Ordner: für Vorschau, Teilen und Kopieren.
    @MainActor
    static func local(_ f: ChatFileInfo, api: APIClient) async throws -> URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("chat-" + f.id, isDirectory: true)
        let to = dir.appendingPathComponent(f.name.replacingOccurrences(of: "/", with: "-"))
        if FileManager.default.fileExists(atPath: to.path) { return to }
        let (data, _) = try await api.raw("GET", "api/chat/file", query: ["id": f.id], timeout: 120)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try data.write(to: to, options: .atomic)
        return to
    }

    private static let shots = NSCache<NSString, UIImage>()
    @MainActor
    static func picture(_ id: String, api: APIClient) async -> UIImage? {
        if let hit = shots.object(forKey: id as NSString) { return hit }
        guard let (data, _) = try? await api.raw("GET", "api/chat/file", query: ["id": id], timeout: 60), let ui = thumb(data, 600) else { return nil }
        shots.setObject(ui, forKey: id as NSString)
        return ui
    }
}

struct ChatFileInfo: Decodable, Equatable, Hashable, Identifiable {
    var id: String
    var name: String
    var type: String
    var size: Int?
    /// Dauer einer Sprachnachricht in Sekunden.
    var secs: Int?
    var isImage: Bool { type.hasPrefix("image/") }
    var isAudio: Bool { type.hasPrefix("audio/") }
    var isVideo: Bool { type.hasPrefix("video/") }
    var symbol: String {
        if isVideo { return "play.fill" }
        if type == "application/pdf" { return "doc.richtext.fill" }
        if type.hasPrefix("audio/") { return "waveform" }
        if type.contains("sheet") || type.contains("excel") || type == "text/csv" { return "tablecells.fill" }
        if type.contains("zip") { return "archivebox.fill" }
        return "doc.fill"
    }
    var sizeLine: String? { size.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) } }
}

/// Für `.sheet(item:)`: geladene Anhänge zum Weitergeben.
struct SharedFiles: Identifiable { let id = UUID(); let urls: [URL] }

struct ChatPlace: Decodable, Equatable { var lat: Double; var lng: Double }

/// Das Plus im Eingabefeld: natives Apple-Menü mit allem, was man anhängen kann.
struct ChatPlusMenu: View {
    @Binding var files: [ChatDraftFile]
    let sendPlace: (CLLocationCoordinate2D) -> Void
    var body: some View {
        AttachMenu(files: $files, sendPlace: sendPlace) { busy in
            // Dünn und frei, ohne eigenen Kreis: das Feld selbst ist das Glas (Stefan, 02.01.2027).
            Group {
                if busy { ProgressView() } else { Image(systemName: "plus").font(.mark(22, .light)).foregroundStyle(Palette.ink) }
            }
            .frame(width: 40, height: 40).contentShape(Circle())
        }
    }
}

/// Dasselbe Menü mit eigenem Aussehen, zum Beispiel als Zeile „Anhänge" im Objekt.
struct AttachMenu<Face: View>: View {
    @EnvironmentObject private var state: AppState
    @Binding var files: [ChatDraftFile]
    var sendPlace: ((CLLocationCoordinate2D) -> Void)? = nil
    @ViewBuilder let face: (Bool) -> Face

    private enum Cam: String, Identifiable { case photo, video; var id: String { rawValue } }
    @State private var cam: Cam?
    @State private var scanning = false
    @State private var choosingPhotos = false
    @State private var choosingFiles = false
    @State private var picks: [PhotosPickerItem] = []
    @State private var busy = false

    var body: some View {
        Menu {
            Button { cam = .photo } label: { Label(T("Foto aufnehmen"), systemImage: "camera") }
            Button { cam = .video } label: { Label(T("Video aufnehmen"), systemImage: "video") }
            Button { choosingPhotos = true } label: { Label(T("Fotos und Videos"), systemImage: "photo.on.rectangle") }
            if VNDocumentCameraViewController.isSupported {
                Button { scanning = true } label: { Label(T("Dokument scannen"), systemImage: "doc.viewfinder") }
            }
            Button { choosingFiles = true } label: { Label(T("Datei auswählen"), systemImage: "folder") }
            if sendPlace != nil {
                Divider()
                Button { place() } label: { Label(T("Standort senden"), systemImage: "location") }
            }
        } label: { face(busy) }
        .buttonStyle(.plain)
        .menuOrder(.fixed)
        .disabled(busy)
        .accessibilityLabel(T("Anhängen"))
        .photosPicker(isPresented: $choosingPhotos, selection: $picks, maxSelectionCount: ChatFiles.most, matching: .any(of: [.images, .videos]))
        .onChange(of: picks) { _, p in if !p.isEmpty { Task { await take(p) } } }
        .fileImporter(isPresented: $choosingFiles, allowedContentTypes: [.item], allowsMultipleSelection: true) { r in
            if case .success(let urls) = r { urls.forEach { add(ChatFiles.file($0)) } }
        }
        .fullScreenCover(item: $cam) { c in
            CameraView(video: c == .video) { image, url in
                if let image { add(ChatFiles.photo(image)) }
                if let url { Task { await film(url) } }
            }
            .ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $scanning) {
            DocumentScanner { add($0) }.ignoresSafeArea()
        }
    }

    private func add(_ f: ChatDraftFile?) {
        guard let f else { state.notice = T("Die Datei konnte nicht gelesen werden."); return }
        guard f.data.count <= ChatFiles.limit else { state.notice = T("„%@“ ist zu groß, höchstens 25 MB.", f.name); return }
        guard files.count < ChatFiles.most else { state.notice = T("Höchstens 10 Anhänge auf einmal."); return }
        Haptics.tap()
        withAnimation(.schifta) { files.append(f) }
    }

    private func film(_ url: URL) async {
        busy = true
        let f = await ChatFiles.video(url)
        busy = false
        add(f)
    }

    private func take(_ items: [PhotosPickerItem]) async {
        busy = true
        for item in items {
            if item.supportedContentTypes.contains(where: { $0.conforms(to: .movie) }) {
                if let m = try? await item.loadTransferable(type: Movie.self) {
                    add(await ChatFiles.video(m.url))
                    try? FileManager.default.removeItem(at: m.url)
                } else { add(nil) }
            } else {
                let data = try? await item.loadTransferable(type: Data.self)
                add(data.flatMap { UIImage(data: $0) }.flatMap { ChatFiles.photo($0) })
            }
        }
        busy = false
        picks = []
    }

    private func place() {
        busy = true
        Task {
            if state.location.isUndecided { await state.location.requestAuthorization() }
            let p = await state.location.currentPoint()
            busy = false
            guard let lat = p?["lat"] as? Double, let lng = p?["lng"] as? Double else {
                state.notice = T("Kein Standort. Erlaube ihn in den iPhone-Einstellungen.")
                return
            }
            sendPlace?(CLLocationCoordinate2D(latitude: lat, longitude: lng))
        }
    }
}

struct Movie: Transferable {
    let url: URL
    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .movie) { got in
            let to = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "." + got.file.pathExtension)
            try FileManager.default.copyItem(at: got.file, to: to)
            return Movie(url: to)
        }
    }
}

/// Dokument mit der Kamera einscannen, alle Seiten werden ein PDF. Mit der Nachfrage davor (`CameraGate`).
struct DocumentScanner: View {
    let done: (ChatDraftFile?) -> Void
    var body: some View { CameraGate(.document) { DocumentScannerCore(done: done).ignoresSafeArea() } }
}

private struct DocumentScannerCore: UIViewControllerRepresentable {
    let done: (ChatDraftFile?) -> Void
    @Environment(\.dismiss) private var dismiss
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let c = VNDocumentCameraViewController()
        c.delegate = context.coordinator
        return c
    }
    func updateUIViewController(_ c: VNDocumentCameraViewController, context: Context) {}

    final class Coordinator: NSObject, VNDocumentCameraViewControllerDelegate {
        let parent: DocumentScannerCore
        init(_ p: DocumentScannerCore) { parent = p }
        func documentCameraViewController(_ c: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
            let page = CGRect(x: 0, y: 0, width: 595, height: 842)
            let pdf = UIGraphicsPDFRenderer(bounds: page).pdfData { ctx in
                for i in 0..<scan.pageCount {
                    ctx.beginPage()
                    var image = scan.imageOfPage(at: i)
                    if let jpeg = image.jpegData(compressionQuality: 0.6), let small = UIImage(data: jpeg) { image = small }
                    let k = min(page.width / image.size.width, page.height / image.size.height)
                    let s = CGSize(width: image.size.width * k, height: image.size.height * k)
                    image.draw(in: CGRect(x: (page.width - s.width) / 2, y: (page.height - s.height) / 2, width: s.width, height: s.height))
                }
            }
            parent.done(ChatDraftFile(name: "Scan.pdf", type: "application/pdf", data: pdf, thumb: scan.pageCount > 0 ? scan.imageOfPage(at: 0).preparingThumbnail(of: CGSize(width: 240, height: 320)) : nil))
            parent.dismiss()
        }
        func documentCameraViewControllerDidCancel(_ c: VNDocumentCameraViewController) { parent.dismiss() }
        func documentCameraViewController(_ c: VNDocumentCameraViewController, didFailWithError error: Error) {
            parent.done(nil)
            parent.dismiss()
        }
    }
}

/// Anhänge über dem Textfeld, jeder lässt sich wieder entfernen.
struct ChatDraftTray: View {
    @Binding var files: [ChatDraftFile]
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(files) { f in
                    Group {
                        if let t = f.thumb {
                            Image(uiImage: t).resizable().scaledToFill().frame(width: 72, height: 72)
                                .overlay { if f.type.hasPrefix("video/") { Image(systemName: "play.fill").font(.mark(18, .bold)).foregroundStyle(.white).shadow(radius: 4) } }
                        } else {
                            HStack(spacing: 8) {
                                Image(systemName: ChatFileInfo(id: "", name: f.name, type: f.type).symbol).font(.mark(18, .bold)).foregroundStyle(Palette.live)
                                Text(f.name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2)
                            }
                            .padding(.horizontal, 14).frame(height: 72).frame(maxWidth: 190)
                        }
                    }
                    .background(Palette.fill)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(alignment: .topTrailing) {
                        Button { withAnimation(.schifta) { files.removeAll { $0.id == f.id } } } label: {
                            Image(systemName: "xmark").font(.mark(10, .heavy)).foregroundStyle(.white)
                                .frame(width: 24, height: 24).background(.black.opacity(0.6), in: Circle()).padding(4)
                                .frame(width: 40, height: 40, alignment: .topTrailing).contentShape(Rectangle())
                        }
                        .accessibilityLabel(T("Entfernen"))
                    }
                    .transition(.scale(scale: 0.7).combined(with: .opacity))
                }
            }
        }
        .scrollClipDisabled()
    }
}

/// Anhänge in der Nachricht: Bilder groß, alles andere als Karte. Tipp öffnet die Vorschau.
struct ChatFileList: View {
    @EnvironmentObject private var state: AppState
    let files: [ChatFileInfo]
    let mine: Bool
    @State private var look: URL?
    @State private var loading: String?

    var body: some View {
        VStack(alignment: mine ? .trailing : .leading, spacing: 5) {
            ForEach(files) { f in
                // Sprachnachrichten spielen in der Nachricht, alles andere öffnet die Vorschau.
                if f.isAudio { ChatVoiceNote(file: f, mine: mine) } else {
                    Button { open(f) } label: {
                        if f.isImage { ChatPicture(file: f, busy: loading == f.id) } else { card(f) }
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(f.name)
                }
            }
        }
        .quickLookPreview($look)
    }

    private func card(_ f: ChatFileInfo) -> some View {
        HStack(spacing: 12) {
            Group {
                if loading == f.id { ProgressView().tint(Palette.startGlyph) } else { Image(systemName: f.symbol).font(.mark(17, .bold)).foregroundStyle(Palette.startGlyph) }
            }
            .frame(width: 44, height: 44).background(Palette.live, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(f.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                if let s = f.sizeLine { Text(s).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            Spacer(minLength: 0)
        }
        .padding(10).frame(maxWidth: 280)
        .background(mine ? Palette.fieldSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }

    private func open(_ f: ChatFileInfo) {
        guard loading == nil else { return }
        Haptics.tap()
        loading = f.id
        Task {
            do { look = try await ChatFiles.local(f, api: state.api) } catch { state.notice = state.handle(error) }
            loading = nil
        }
    }
}

private struct ChatPicture: View {
    @EnvironmentObject private var state: AppState
    let file: ChatFileInfo
    let busy: Bool
    @State private var image: UIImage?
    /// Das Bild kam nicht: ruhig sagen statt ewig drehen. Ein Tipp öffnet es und holt dabei auch die Vorschau nach.
    @State private var missing = false
    var body: some View {
        Group {
            if let image {
                let ratio = max(0.6, min(1.8, image.size.width / max(1, image.size.height)))
                let w: CGFloat = min(250, 300 * ratio)
                Image(uiImage: image).resizable().scaledToFill().frame(width: w, height: w / ratio)
            } else if missing, !busy {
                VStack(spacing: 8) {
                    Image(systemName: "photo").font(.mark(26, .semibold)).foregroundStyle(Palette.faint)
                    Text(T("Noch einmal laden")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                }
                .frame(width: 220, height: 165).background(Palette.fill)
            } else {
                ProgressView().frame(width: 220, height: 165).background(Palette.fill)
            }
        }
        .overlay { if busy, image != nil { ProgressView().tint(.white) } }
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .task(id: file.id) { await load() }
        .onChange(of: busy) { _, now in if !now, image == nil { Task { await load() } } }
    }

    private func load() async {
        guard image == nil else { return }
        missing = false
        image = await ChatFiles.picture(file.id, api: state.api)
        // Weggescrollt heißt nicht gescheitert.
        missing = image == nil && !Task.isCancelled
    }
}

/// Gesendeter Standort: kleine Karte, Tipp öffnet Apple Karten.
struct ChatPlaceCard: View {
    let place: ChatPlace
    let name: String
    private var point: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: place.lat, longitude: place.lng) }
    var body: some View {
        Button {
            // Karten über die Adresse öffnen: gleiche Wirkung, ohne die veralteten Karten-Aufrufe.
            var link = URLComponents(string: "https://maps.apple.com/")
            link?.queryItems = [URLQueryItem(name: "ll", value: "\(point.latitude),\(point.longitude)"), URLQueryItem(name: "q", value: name)]
            if let url = link?.url { UIApplication.shared.open(url) }
        } label: {
            Map(initialPosition: .region(MKCoordinateRegion(center: point, latitudinalMeters: 500, longitudinalMeters: 500)), interactionModes: []) {
                Annotation(name, coordinate: point, anchor: .bottom) { GlassPin() }
            }
            .frame(width: 250, height: 160).allowsHitTesting(false)
            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(T("Standort"))
    }
}
