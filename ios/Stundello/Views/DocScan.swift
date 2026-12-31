import PhotosUI
import QuickLook
import SwiftUI
import VisionKit

// MARK: - Dokument einscannen statt tippen (Stefan, 30.12.2026, 03:19)

/// Zeile „Objekt" mit der Auswahl des Geräts.
struct SiteChoice: View {
    @EnvironmentObject private var state: AppState
    @Binding var site: String

    var body: some View {
        if !state.sites.isEmpty {
            Menu {
                Button(T("Kein Objekt")) { site = "" }
                ForEach(state.sites) { s in Button(s.name) { Haptics.select(); site = s.name } }
            } label: {
                HStack(spacing: 10) {
                    Text(T("Objekt")).font(Typo.body).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Text(site.isEmpty ? T("Wählen") : site).font(Typo.strong).foregroundStyle(Palette.soft).lineLimit(1)
                    Image(systemName: "chevron.up.chevron.down").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                }
                .fieldStyle()
            }
            .buttonStyle(.plain)
            // Nur ein Objekt: es steht schon da, damit nichts ohne Objekt abgelegt wird (Stefan, 30.12.2026, 04:01).
            .onAppear { if site.isEmpty, state.sites.count == 1 { site = state.sites[0].name } }
        }
    }
}

/// Ein PDF aus Kamera, Datei oder Fotos. Ist eins gewählt: ansehen oder neu. Gleich beim Einscannen und beim Vertrag zur Einladung.
struct PdfPick: View {
    @Binding var file: ChatDraftFile?
    @Binding var error: String?
    @State private var camera = false
    @State private var choosingFile = false
    @State private var choosingPhotos = false
    @State private var picks: [PhotosPickerItem] = []
    @State private var look: URL?

    var body: some View {
        Group { if let file { chosen(file) } else { sources } }
            .quickLookPreview($look)
            .fullScreenCover(isPresented: $camera) { DocumentScanner { take($0) }.ignoresSafeArea() }
            .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.pdf, .image]) { r in
                guard case .success(let url) = r else { return }
                guard let f = ChatFiles.file(url) else { take(nil); return }
                if f.type == "application/pdf" { take(f) }
                else if let image = UIImage(data: f.data) { take(Self.pdf([image])) }
                else { take(nil) }
            }
            .photosPicker(isPresented: $choosingPhotos, selection: $picks, maxSelectionCount: 10, matching: .images)
            .onChange(of: picks) { _, p in if !p.isEmpty { Task { await photos(p) } } }
    }

    private var sources: some View {
        VStack(spacing: 8) {
            if VNDocumentCameraViewController.isSupported { source("doc.viewfinder", T("Mit der Kamera scannen")) { camera = true } }
            source("folder", T("PDF oder Datei wählen")) { choosingFile = true }
            source("photo.on.rectangle", T("Fotos wählen")) { choosingPhotos = true }
        }
    }

    private func source(_ symbol: String, _ text: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); error = nil; go() } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.mark(19, .semibold)).foregroundStyle(Palette.ink).frame(width: 28)
                Text(text).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
            }
            .padding(18).cardGround(24)
        }
        .buttonStyle(PressStyle())
    }

    private func chosen(_ f: ChatDraftFile) -> some View {
        HStack(spacing: 14) {
            Button { preview(f) } label: {
                HStack(spacing: 14) {
                    if let t = f.thumb { Image(uiImage: t).resizable().scaledToFill().frame(width: 52, height: 68).clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous)) }
                    else { PdfGlyph(tone: Color(hex: 0x1F7AF0)) }
                    Text(T("Ansehen")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Button { Haptics.tap(); withAnimation(.schifta) { file = nil } } label: {
                Text(T("Neu")).font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 20).frame(minHeight: 44).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle())
        }
        .padding(16).cardGround(24)
    }

    private func take(_ f: ChatDraftFile?) {
        guard let f else { error = T("Die Datei konnte nicht gelesen werden."); return }
        guard f.data.count <= ChatFiles.limit else { error = T("„%@“ ist zu groß, höchstens 25 MB.", f.name); return }
        error = nil
        withAnimation(.schifta) { file = f }
    }

    private func photos(_ items: [PhotosPickerItem]) async {
        var images: [UIImage] = []
        for item in items {
            if let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) { images.append(image) }
        }
        picks = []
        take(images.isEmpty ? nil : Self.pdf(images))
    }

    /// Fotos als A4-Seiten in ein PDF, klein genug zum Verschicken.
    static func pdf(_ images: [UIImage]) -> ChatDraftFile {
        let page = CGRect(x: 0, y: 0, width: 595, height: 842)
        let data = UIGraphicsPDFRenderer(bounds: page).pdfData { ctx in
            for original in images {
                ctx.beginPage()
                let image = ChatFiles.photo(original).flatMap { UIImage(data: $0.data) } ?? original
                let k = min(page.width / image.size.width, page.height / image.size.height)
                let s = CGSize(width: image.size.width * k, height: image.size.height * k)
                image.draw(in: CGRect(x: (page.width - s.width) / 2, y: (page.height - s.height) / 2, width: s.width, height: s.height))
            }
        }
        return ChatDraftFile(name: "Scan.pdf", type: "application/pdf", data: data, thumb: images.first?.preparingThumbnail(of: CGSize(width: 240, height: 320)))
    }

    private func preview(_ f: ChatDraftFile) {
        let to = FileManager.default.temporaryDirectory.appendingPathComponent(f.name.replacingOccurrences(of: "/", with: "-"))
        try? f.data.write(to: to)
        look = to
    }
}

/// Scannen, PDF oder Fotos wählen, daraus ein PDF. Dann zum Unterschreiben schicken oder nur ablegen.
/// Zum Unterschreiben schickt nur die Leitung Dateien; alle anderen legen ihr Papier ab (so prüft es auch der Server).
struct DocScanSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let lead: Bool
    let people: [AgreementsResponse.Person]
    var onlyFile = false
    /// Aus einem anderen Blatt geöffnet: Pfeil zurück.
    var back = false
    /// Kennung des verschickten Vertrags, beim bloßen Ablegen nil.
    let done: (String?) -> Void

    @State private var to: String
    @State private var title: String
    @State private var site: String
    @State private var file: ChatDraftFile?
    /// Befristet? Ohne Antwort wird nichts zum Unterschreiben geschickt.
    @State private var limited: Bool?
    @State private var busy = ""
    @State private var error: String?
    private struct Sent: Decodable { var agreement: AgreementItem }

    init(lead: Bool, people: [AgreementsResponse.Person], to: String = "", title: String = "", site: String = "", onlyFile: Bool = false, back: Bool = false, done: @escaping (String?) -> Void) {
        self.lead = lead
        self.people = people
        self.onlyFile = onlyFile || !lead
        self.back = back
        self.done = done
        _to = State(initialValue: to)
        _title = State(initialValue: title)
        _site = State(initialValue: site)
    }

    private var named: Bool { !title.trimmingCharacters(in: .whitespaces).isEmpty }
    private var canSend: Bool { file != nil && named && limited != nil && (!lead || !to.isEmpty) && busy.isEmpty }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                if back {
                    Button { Haptics.tap(); dismiss() } label: { HeadDisc("chevron.left") }
                        .buttonStyle(.plain).accessibilityLabel(T("Zurück"))
                }
                Text(onlyFile ? T("Dokument ablegen") : T("Dokument einscannen")).sheetTitle()
                PdfPick(file: $file, error: $error)
                if file != nil {
                    TextField(T("Name des Dokuments"), text: $title).fieldStyle()
                    if lead { WrapRow(spacing: 8) { ForEach(people) { p in FaceChip(name: p.name, email: p.email, on: to == p.email, label: Who.short(p.name, p.email, among: people.map(\.name))) { to = to == p.email ? "" : p.email } } } }
                    else if !onlyFile { LeadPick(to: $to) }
                    SiteChoice(site: $site)
                    if !onlyFile {
                        Text(T("Befristet?")).font(Typo.strong).foregroundStyle(Palette.ink)
                        HStack(spacing: 8) {
                            PickChip(T("Nein"), on: limited == false) { limited = false }
                            PickChip(T("Ja"), on: limited == true) { limited = true }
                        }
                        if limited == true { Text(T("Braucht die Unterschrift auf Papier. Ausdrucken und von Hand unterschreiben.")).font(Typo.body).foregroundStyle(Palette.soft) }
                    }
                }
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace + 12).padding(.bottom, 20)
        } foot: {
            if file != nil {
                if onlyFile {
                    BigButton(title: T("Ablegen"), busy: busy == "file") { keep() }.disabled(!named || !busy.isEmpty)
                } else {
                    BigButton(title: T("Zum Unterschreiben schicken"), busy: busy == "send") { send() }.disabled(!canSend)
                    Button { keep() } label: {
                        Group { if busy == "file" { ProgressView() } else { Text(T("Nur ablegen")) } }
                            .font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(!named || !busy.isEmpty)
                }
            }
        }
        .sheetGround()
        .interactiveDismissDisabled(!busy.isEmpty)
    }

    /// Der Dateiname kommt aus dem Namen des Dokuments.
    private func renamed(_ f: ChatDraftFile) -> ChatDraftFile {
        let name = title.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "/", with: "-")
        return ChatDraftFile(name: name + ".pdf", type: f.type, data: f.data, thumb: f.thumb)
    }

    private func keep() {
        guard let file, busy.isEmpty else { return }
        busy = "file"
        error = nil
        Task {
            do {
                var extra: [String: Any] = ["title": title, "visibility": "lead"]
                if !to.isEmpty && lead { extra["person"] = to }
                // Wer nicht leitet, legt nur Persönliches ab; der Server verlangt das Wort dafür.
                if !lead { extra["personal"] = true }
                if !site.isEmpty { extra["siteName"] = site }
                try await SiteFiles.send(renamed(file), extra: extra, api: state.api)
                Haptics.notify(.success)
                done(nil)
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private func send() {
        guard let file, let limited, canSend else { return }
        busy = "send"
        error = nil
        Task {
            do {
                guard let fileId = try await SiteFiles.send(renamed(file), extra: ["forSign": true], api: state.api) else {
                    error = T("Das Hochladen hat nicht geklappt.")
                    busy = ""
                    return
                }
                var body: [String: Any] = ["title": title, "fileId": fileId, "limited": limited]
                body["to"] = lead ? to : LeadPick.valid(to, state)
                if !site.isEmpty { body["siteName"] = site }
                let r: Sent = try await state.api.request("POST", "api/agreements", body: body)
                Haptics.notify(.success)
                done(r.agreement.id)
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }
}
