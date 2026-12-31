import PDFKit
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
import Vision

// MARK: - Neues Objekt im Gespräch mit Nello (Stefan, 30.12.2026, 05:06)
//
// Nello fragt Feld für Feld (Name, Art, Adresse, Reinigung, Räume, wer dort arbeitet), man antwortet getippt oder
// gesprochen, und oben baut sich das Objekt sichtbar auf. Die Fragen sind feste Regeln auf unserem Server
// (`POST api/ai/fill`, Thema `objekt`). Gespeichert wird erst mit der Taste.

struct NelloSiteSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var onDone: () -> Void = {}
    /// Aus dem Blatt „Neues Objekt" heraus geöffnet: der Pfeil führt dorthin zurück.
    var back: (() -> Void)? = nil

    @State private var name = ""
    @State private var icon = ""
    @State private var color: UInt32 = 0
    @State private var address = ""
    @State private var services: [OnSiteResponse.Service] = []
    @State private var rooms: [String] = []
    @State private var roomsDone = false
    @State private var team: [String] = []
    @State private var teamDone = false
    @State private var note = ""
    @State private var cover: SiteCoverPick = .aven(nil)

    @State private var options: OnSiteResponse.Options?
    @State private var asked: String?
    /// Nello hat alles gefragt.
    @State private var finished = false
    /// Nach einem Foto fragt Nello von vorn, nur noch nach dem, was fehlt.
    @State private var round = 0
    @State private var photo: PhotosPickerItem?
    @State private var reading = false
    @State private var hearing = false
    @State private var looking = false
    @State private var open = ""
    @State private var busy = false
    @State private var error: String?
    @State private var saved = false
    @State private var sentTo: [String] = []
    @State private var links: [SiteGuestLink] = []
    @State private var added = false
    /// Vertrag oder Angebot, aus dem Nello gelesen hat: liegt danach gleich am Objekt, nur für die Leitung.
    @State private var files: [SiteDraftFile] = []
    @State private var choosing = false

    private var clean: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var kind: SiteIconKind { SiteIconKind.by(icon) ?? SiteIconKind.guess(name) }
    /// Gleicher Name hieße: das vorhandene Objekt überschreiben.
    private var taken: Bool { !saved && state.sites.contains { $0.name.caseInsensitiveCompare(clean) == .orderedSame } }
    private var ready: Bool { !clean.isEmpty && !taken && (!services.isEmpty || options == nil) }
    private var serviceText: String {
        services.compactMap { s in options?.services?.items.first { $0.id == s.id }?.name }.joined(separator: ", ")
    }

    var body: some View {
        ZStack {
            if added {
                SiteAddedView(name: clean, fresh: true, invited: sentTo, links: links)
                    .transition(.opacity.combined(with: .scale(scale: 0.97)))
            } else {
                talk.transition(.opacity)
            }
        }
        .animation(.schifta, value: added)
    }

    private var talk: some View {
        ScrollViewReader { proxy in
            FootScroll {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(spacing: 12) {
                        if let back {
                            Button { Haptics.tap(); back() } label: {
                                Image(systemName: "chevron.backward").font(.mark(15, .heavy)).foregroundStyle(Palette.ink)
                                    .frame(width: 44, height: 44).background(Palette.fill, in: Circle())
                            }
                            .buttonStyle(PressStyle()).accessibilityLabel(T("Zurück"))
                        }
                        Text(T("Neues Objekt")).sheetTitle()
                        Spacer(minLength: 0)
                    }
                    building
                    if !finished {
                        NelloFill(topic: "objekt", ask: T("Neues Objekt"), hint: T("Praxis Sommer, Hauptstr. 5, Landshut"), live: $hearing, known: { known }, startsAsking: true,
                                  musts: ["name", "services"], onAsk: { f in
                                      withAnimation(.schifta) { asked = f; finished = f == nil }
                                      DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { withAnimation(.schifta) { proxy.scrollTo("nello", anchor: .bottom) } }
                                  }) { f in take(f) }
                            .id(round)
                        Color.clear.frame(height: 1).id("nello")
                        fromPhoto
                    }
                    if taken { problem(T("Ein Objekt mit diesem Namen gibt es schon. Ändere oben den Namen.")) }
                    if let error { problem(error) }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 8)
                .animation(.schifta, value: asked)
            } foot: {
                if !hearing {
                    // Antwortet der Server nicht (keine Frage offen), geht es auch von Hand.
                    if finished || (ready && asked == nil) {
                        PrimaryButton(title: T("Objekt anlegen"), isLoading: busy, isEnabled: ready) { save() }
                    } else if ready, asked != nil {
                        // Die blaue Taste gehört gerade Nellos Frage, darum hier nur still.
                        Button { Haptics.tap(); save() } label: {
                            Text(T("Jetzt schon anlegen")).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 46).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle()).disabled(busy)
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .pageBackground()
        .task {
            if color == 0 { color = SiteIconStore.palette[0] }
            struct R: Decodable { var options: OnSiteResponse.Options? }
            if options == nil, let r: R = try? await state.api.get("api/onsite", query: ["options": "1"]) { withAnimation(.schifta) { options = r.options } }
        }
        .sheet(isPresented: $looking) {
            SiteLookSheet(symbol: kind.symbol, icon: Binding(get: { kind.id }, set: { icon = $0 }), color: Binding(get: { color == 0 ? kind.color : color }, set: { color = $0 }))
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    // MARK: Das Objekt, wie es entsteht

    private var building: some View {
        VStack(spacing: 10) {
            SiteCover(pick: $cover, kind: kind, color: color, address: address, building: reading, hold: clean.isEmpty) { looking = true }
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 14) {
                    Button { Haptics.tap(); looking = true } label: {
                        SunkIcon(name: "sf:" + kind.symbol, size: 42).id(kind.id).transition(.scale(scale: 0.6).combined(with: .opacity))
                            .frame(width: 50, height: 50).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Zeichen und Farbe"))
                    TextField(T("Name"), text: $name, prompt: Text(T("Name")).foregroundStyle(Palette.faint))
                        .font(.pt(24, .bold)).tracking(-0.4).foregroundStyle(Palette.ink)
                }
                if !address.isEmpty {
                    TextField(T("Adresse"), text: $address, axis: .vertical).lineLimit(1...3)
                        .font(Typo.body).foregroundStyle(Palette.soft)
                        .transition(.offset(y: 10).combined(with: .opacity))
                }
                if !icon.isEmpty { chip(T(kind.title)).transition(.scale(scale: 0.7).combined(with: .opacity)) }
            }
            .padding(.horizontal, 18).padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardGround().environment(\.onCard, true)
            // Die Reinigungsart steht auch leer da, sobald es einen Namen gibt: so lässt sie sich von Hand wählen.
            let serviceRow = !services.isEmpty || (!clean.isEmpty && asked != "services")
            if serviceRow || !rooms.isEmpty || !team.isEmpty || !note.isEmpty || !files.isEmpty {
                FormCard {
                    if serviceRow, let options {
                        FormRow(id: "service", symbol: "i3d-putzmittel", title: T("Reinigungsart"), value: services.isEmpty ? "" : services.count == 1 ? serviceText : T("%d gewählt", services.count), missing: services.isEmpty, open: $open) {
                            ServicePick(options: options, value: $services, plain: true)
                        }
                    }
                    if !rooms.isEmpty { list(T("Räume"), rooms) { r in rooms.removeAll { $0 == r } } }
                    if !team.isEmpty { list(T("Wird eingeladen"), team) { m in team.removeAll { $0 == m } } }
                    if !files.isEmpty { list(T("Kommt ans Objekt"), files.map(\.file.name)) { n in files.removeAll { $0.file.name == n } } }
                    if !note.isEmpty {
                        FormRow(id: "note", symbol: "i3d-schluessel", title: T("Hinweis fürs Team"), value: note, open: $open) {
                            TextField(T("Schlüssel, Zugang, Besonderheiten"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
                        }
                    }
                }
                .transition(.offset(y: 14).combined(with: .opacity))
            }
        }
        .animation(.schifta, value: kind.id)
    }

    private func chip(_ text: String) -> some View {
        Text(text).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
            .padding(.horizontal, 14).frame(minHeight: 36).background(Palette.fill, in: Capsule())
    }

    /// Räume und Einladungen: antippen nimmt eins wieder heraus.
    private func list(_ title: String, _ items: [String], remove: @escaping (String) -> Void) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
            WrapRow(spacing: 8) {
                ForEach(items, id: \.self) { item in
                    Button { Haptics.select(); withAnimation(.schifta) { remove(item) } } label: {
                        HStack(spacing: 7) {
                            Text(item).font(.pt(15, .semibold)).lineLimit(1)
                            Image(systemName: "xmark").font(.mark(11, .bold)).foregroundStyle(Palette.soft)
                        }
                        .foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(minHeight: 40).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(item + ", " + T("Entfernen"))
                    .transition(.scale(scale: 0.7).combined(with: .opacity))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 22).padding(.vertical, 12)
    }

    private func problem(_ text: String) -> some View {
        Text(text).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading).padding(16)
            .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    // MARK: Gespräch

    /// Was schon dasteht, auch von Hand geändert: das gilt und wird nicht noch einmal gefragt.
    private var known: [String: Any] {
        var k: [String: Any] = [:]
        if !clean.isEmpty { k["name"] = clean }
        if !icon.isEmpty { k["kind"] = icon }
        if !address.isEmpty { k["address"] = address }
        if !services.isEmpty { k["services"] = services.map(\.id) }
        if !rooms.isEmpty { k["rooms"] = rooms } else if roomsDone { k["rooms"] = "keine" }
        if !team.isEmpty { k["team"] = team } else if teamDone { k["team"] = "keine" }
        return k
    }

    private func take(_ f: [String: Any]) {
        if let v = f.words("name") { name = v }
        if let v = f.words("kind") { icon = v }
        if let v = f.words("address") { address = v }
        if let v = f["services"] as? [String], v != services.map(\.id) { services = v.map { OnSiteResponse.Service(id: $0) } }
        if f["rooms"] != nil { rooms = f["rooms"] as? [String] ?? []; roomsDone = true }
        if f["team"] != nil { team = f["team"] as? [String] ?? []; teamDone = true }
    }

    // MARK: Aus einem Foto (dasselbe Lesen wie bisher im Blatt)

    /// Foto oder PDF: zwei gleiche Tasten nebeneinander (Stefan, 28.12.2026, 23:36: „Nello liest Angaben aus PDFs").
    private var fromPhoto: some View {
        HStack(spacing: 10) {
            PhotosPicker(selection: $photo, matching: .images) { sourceKey("camera.fill", T("Aus Foto")) }
                .buttonStyle(PressStyle())
            Button { Haptics.tap(); error = nil; choosing = true } label: { sourceKey("doc.fill", T("Aus PDF")) }
                .buttonStyle(PressStyle())
        }
        .disabled(reading || busy)
        .overlay { if reading { ProgressView().tint(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()) } }
        .fileImporter(isPresented: $choosing, allowedContentTypes: [.pdf]) { r in
            guard case .success(let url) = r else { return }
            guard let f = ChatFiles.file(url) else { error = T("Die Datei konnte nicht gelesen werden."); return }
            Task { await readDocument(f) }
        }
        .onChange(of: photo) { _, item in
            guard let item else { return }
            Task {
                if let d = try? await item.loadTransferable(type: Data.self), let url = PhotoEncoder.dataURL(from: d, maxSide: 1400, quality: 0.75) { await read(url) }
                else { error = T("Das Foto konnte nicht gelesen werden.") }
                photo = nil
            }
        }
    }

    private func sourceKey(_ symbol: String, _ title: String) -> some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).font(.mark(15, .bold))
            Text(title).font(Typo.strong).lineLimit(1).minimumScaleFactor(0.85)
        }
        .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
    }

    /// Den Text liest das iPhone selbst heraus, auch aus einem Scan. Nur er geht an unseren Server, nie die Datei: dort sieht die Prüfung,
    /// ob Lohn oder Krankheit darin steht, bevor ein Sprachmodell etwas davon bekommt.
    private func readDocument(_ f: ChatDraftFile) async {
        guard f.data.count <= ChatFiles.limit else { error = T("„%@“ ist zu groß, höchstens 25 MB.", f.name); return }
        guard let doc = PDFDocument(data: f.data) else { error = T("Die Datei konnte nicht gelesen werden."); return }
        var text = (doc.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if text.count < 40, let page = doc.page(at: 0) {
            reading = true
            text = await Self.words(in: page.thumbnail(of: CGSize(width: 1800, height: 1800), for: .mediaBox))
            reading = false
        }
        if text.count >= 20 { await fill(["text": String(text.prefix(8000)), "document": true]) }
        else { error = T("In der Datei steht kein lesbarer Text.") }
        // Auch wenn Nello nichts gefunden hat, gehört die Datei zum Objekt; ein Tipp nimmt sie wieder heraus.
        if !files.contains(where: { $0.file.name == f.name }) { withAnimation(.schifta) { files.append(SiteDraftFile(file: f)) } }
    }

    private static func words(in image: UIImage) async -> String {
        guard let data = image.jpegData(compressionQuality: 0.85) else { return "" }
        return await Task.detached(priority: .userInitiated) {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.recognitionLanguages = ["de-DE", "en-US"]
            try? VNImageRequestHandler(data: data).perform([request])
            return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
        }.value
    }

    private struct DraftReply: Decodable {
        struct D: Decodable { var name: String?; var address: String?; var note: String?; var services: [String]? }
        var draft: D?
    }

    private func read(_ url: String) async { await fill(["text": "", "photo": url]) }

    private func fill(_ body: [String: Any]) async {
        reading = true; error = nil
        defer { reading = false }
        do {
            let (data, _) = try await state.api.raw("POST", "api/ai/site", body: body, timeout: 45)
            guard let d = try JSONDecoder().decode(DraftReply.self, from: data).draft else { return }
            withAnimation(.schifta) {
                if let v = d.name, !v.isEmpty { name = v }
                if let v = d.address, !v.isEmpty { address = v }
                if let v = d.note, !v.isEmpty { note = v }
                let ids = Set((options?.services?.items ?? []).map(\.id))
                let found = (d.services ?? []).filter { ids.contains($0) }
                if !found.isEmpty { services = found.map { OnSiteResponse.Service(id: $0) } }
                round += 1
            }
            Haptics.notify(.success)
        } catch { self.error = state.handle(error) }
    }

    // MARK: Anlegen

    private struct Ignore: Decodable {}

    private func save() {
        guard ready, !busy else { return }
        busy = true; error = nil
        Task {
            defer { busy = false }
            let site = clean
            var body: [String: Any] = ["name": site]
            if !address.trimmingCharacters(in: .whitespaces).isEmpty { body["address"] = address.trimmingCharacters(in: .whitespaces) }
            if !note.trimmingCharacters(in: .whitespaces).isEmpty { body["note"] = note.trimmingCharacters(in: .whitespaces) }
            switch cover {
            case .own(let ui): if let url = PhotoEncoder.dataURL(from: ui, maxSide: 1600, quality: 0.78) { body["imageDataUrl"] = url }
            case .off: body["image"] = "none"
            case .aven(.some(.stock(let n))): body["image"] = "stock:" + n
            case .aven: body["image"] = "auto"
            case .saved: break
            }
            body["icon"] = kind.id
            let chosenColor = color == 0 ? kind.color : color
            body["color"] = SiteIconStore.hexString(chosenColor)
            do {
                let _: Ignore = try await state.api.request("POST", "api/sites", body: body)
                saved = true
                if !services.isEmpty {
                    let _: Ignore = try await state.api.request("PUT", "api/onsite", body: ["site": site, "services": ServicePick.payload(services)])
                }
                if !rooms.isEmpty {
                    let list: [[String: Any]] = rooms.map { ["name": $0] }
                    let _: Ignore = try await state.api.request("PUT", "api/rooms", body: ["site": site, "rooms": list])
                }
                SiteIconStore.shared.set(site, kind.id)
                SiteIconStore.shared.setColor(site, chosenColor)
                PlaceImageCache.shared.forget(site)
                // Was geklappt hat, fällt aus der Liste: ein zweiter Versuch lädt nur den Rest.
                while let next = files.first {
                    try await SiteFiles.upload(next, site: site, api: state.api)
                    files.removeFirst()
                }
                // Einladungen gehen zuletzt raus. Was geklappt hat, fällt aus der Liste.
                while let mail = team.first {
                    let a: InviteSheet.InviteAnswer = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": mail, "role": "worker", "site": site])
                    if a.mailSent == false, let url = absoluteURL(a.invitePath ?? a.path) { links.append(SiteGuestLink(email: mail, url: url)) } else { sentTo.append(mail) }
                    team.removeFirst()
                }
                await SiteIconStore.shared.load(state, force: true)
                await state.refreshAll()
                onDone()
                Haptics.notify(.success)
                added = true
            } catch {
                self.error = state.handle(error)
                Haptics.notify(.error)
            }
        }
    }
}
