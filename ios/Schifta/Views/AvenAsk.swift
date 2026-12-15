import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Aven fragen (Stefan, 15.12.2026): dieselbe KI wie im Web (`POST api/ai/ask`).
/// Lesen beantwortet sie direkt; Änderungen schlägt sie vor (mit Konflikt-Hinweisen)
/// und führt sie erst nach „Ausführen" aus. Kontingent und Werkzeuge hängen am Tarif
/// (Server). Der Verlauf bleibt auf dem Gerät. Ohne Sprachmodell beantwortet die App
/// die Grundfragen (wer, offen, überfällig, nächste Schicht, Stunden) aus den echten Daten.
struct AvenAskSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @State private var messages: [Msg] = []
    @State private var thinking = false
    @State private var pending: Pending?
    @State private var status: Status?
    @State private var picks: [PhotosPickerItem] = []
    @State private var images: [Attachment] = []
    @State private var choosingPhotos = false
    @State private var choosingFile = false
    @State private var moving: Move?
    @State private var job: Task<Void, Never>?
    @State private var askNew = false
    /// Kurz nach einer Antwort „spricht" die Iris.
    @State private var talking = false
    @State private var talkOpen = false
    @FocusState private var focused: Bool

    struct Msg: Identifiable, Equatable, Codable {
        var id = UUID()
        let role: String
        let text: String
        var photos: Int = 0
        /// Frage, die nicht durchging: dann gibt es „Nochmal versuchen".
        var retry: String? = nil
    }

    struct Step: Equatable { let label: String; let warnings: [String] }
    struct Pending: Equatable { let id: String; let steps: [Step] }
    /// Anhang: Foto (mit Vorschau), PDF oder Tabelle. `url` liegt im Zwischenspeicher der App,
    /// damit derselbe Anhang auch in die Übernahme gehen kann.
    private struct Attachment: Identifiable {
        let id = UUID()
        var image: UIImage? = nil
        let name: String
        let mediaType: String
        let base64: String
        let url: URL?
        var readsAsDocument: Bool { mediaType == "image/jpeg" || mediaType == "application/pdf" }
    }
    private struct Move: Identifiable { let id = UUID(); let files: [URL] }

    private struct PlanInfo: Decodable { var tarif: String?; var name: String?; var abilities: [String]?; var dailyLimit: Int? }
    private struct Status: Decodable { var plan: PlanInfo?; var usedToday: Int?; var model: Bool? }
    private struct Reply: Decodable {
        struct P: Decodable { var label: String?; var warnings: [String]? }
        var mode: String?
        var reply: String?
        var error: String?
        var pendingId: String?
        var pending: [P]?
        var failed: [String]?
    }

    private var mood: AvenIris.Mood { thinking ? .thinking : (talking ? .speaking : .idle) }
    private var isLead: Bool { state.lens == .admin }
    private var trimmed: String { input.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canSend: Bool { !trimmed.isEmpty || !images.isEmpty }
    /// Anlegen geht ab Team; im kostenlosen Tarif keine Vorschläge zeigen, die dann scheitern.
    private var canCreate: Bool { (status?.plan?.tarif ?? state.company?.company?.tarif ?? "free") != "free" }

    private var left: Int? {
        guard status?.model == true, let limit = status?.plan?.dailyLimit, let used = status?.usedToday else { return nil }
        return max(0, limit - used)
    }

    // MARK: Vorschläge aus den echten Daten

    private struct Idea: Identifiable { let icon: String; let text: String; var id: String { text } }

    private var ideas: [Idea] {
        guard isLead else {
            return [Idea(icon: "clock.fill", text: T("Wann ist meine nächste Schicht?")),
                    Idea(icon: "checklist", text: T("Was muss ich heute erledigen?")),
                    Idea(icon: "hourglass", text: T("Wie viele Stunden habe ich diesen Monat?"))]
        }
        var list = [Idea(icon: "person.2.fill", text: T("Wer arbeitet heute wo?")),
                    Idea(icon: "checklist", text: T("Was ist diese Woche offen?")),
                    Idea(icon: "exclamationmark.circle.fill", text: T("Welche Aufgaben sind überfällig?"))]
        let me = state.me?.email.lowercased()
        if canCreate,
           let person = state.company?.members?.items.first(where: { $0.memberRole != "client" && $0.email.lowercased() != me }),
           let first = person.displayName.split(separator: " ").first,
           let site = state.sites.first?.name {
            list.insert(Idea(icon: "calendar.badge.plus", text: T("Plane %@ morgen 8–12 Uhr, %@", String(first), site)), at: 2)
        }
        return list
    }

    // MARK: Aufbau

    var body: some View {
        VStack(spacing: 0) {
            topBar
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        if messages.isEmpty { welcome }
                        ForEach(messages) { m in bubble(m).id(m.id) }
                        if thinking { thinkingRow.id("think") }
                        if let p = pending { pendingCard(p).id("pending") }
                        if !messages.isEmpty && !thinking && pending == nil { followUps }
                        Color.clear.frame(height: 1).id("end")
                    }
                    .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 16)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: messages.count) { _, _ in toEnd(proxy) }
                .onChange(of: thinking) { _, _ in toEnd(proxy) }
                .onChange(of: pending) { _, _ in toEnd(proxy) }
                .onAppear { if !messages.isEmpty { proxy.scrollTo("end", anchor: .bottom) } }
            }
            composer
        }
        .pageBackground()
        .task {
            if messages.isEmpty { messages = History.load(state.me?.email) }
            if let q = state.avenDraft { state.avenDraft = nil; send(q) }
            await loadStatus()
        }
        .onChange(of: messages) { _, m in History.save(m, state.me?.email) }
        .onChange(of: picks) { _, p in if !p.isEmpty { Task { await addPhotos(p) } } }
        .onDisappear { job?.cancel() }
        .photosPicker(isPresented: $choosingPhotos, selection: $picks, maxSelectionCount: max(1, Self.most - images.count), matching: .images)
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: Self.fileTypes, allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls): addFiles(urls)
            case .failure(let e): state.notice = e.localizedDescription
            }
        }
        .sheet(item: $moving) { m in
            ImportFlow(files: m.files).environmentObject(state)
                .presentationDetents(Metrics.tall).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
        .fullScreenCover(isPresented: $talkOpen) { AvenVoiceView().environmentObject(state).preferredColorScheme(state.theme.scheme) }
        .confirmationDialog(T("Neues Gespräch beginnen?"), isPresented: $askNew, titleVisibility: .visible) {
            Button(T("Verlauf löschen"), role: .destructive) { reset() }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    private func toEnd(_ proxy: ScrollViewProxy) {
        DispatchQueue.main.async { withAnimation(.schifta) { proxy.scrollTo("end", anchor: .bottom) } }
    }

    private var topBar: some View {
        HStack(spacing: 12) {
            if !messages.isEmpty {
                Button { askNew = true } label: { roundIcon("square.and.pencil") }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Neues Gespräch"))
                HStack(spacing: 8) {
                    AvenIris(size: 32, count: 240, mood: mood, morphs: false)
                    Text(T("Aven")).font(.system(size: 20, weight: .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                }
                .frame(maxWidth: .infinity)
            } else {
                Spacer(minLength: 0)
            }
            Button { dismiss() } label: { roundIcon("xmark") }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 8)
    }

    private func roundIcon(_ name: String) -> some View {
        Image(systemName: name).font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
            .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 22) {
            AvenIris(size: 128, mood: mood).frame(maxWidth: .infinity).padding(.vertical, 22)
            (Text(T("Frag, plane oder lass anlegen.")).foregroundStyle(Palette.ink)
                + Text(" " + T("Geändert wird erst nach deinem OK.")).foregroundStyle(Palette.soft))
                .font(.system(size: 26, weight: .heavy)).tracking(-0.6)
                .fixedSize(horizontal: false, vertical: true)
            VStack(spacing: 8) {
                ForEach(ideas) { idea in
                    Button { send(idea.text) } label: {
                        HStack(spacing: 14) {
                            Image(systemName: idea.icon).font(.system(size: 17, weight: .bold)).foregroundStyle(Palette.live).frame(width: 26)
                            Text(idea.text).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Image(systemName: "arrow.up.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.faint)
                        }
                        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                    .buttonStyle(PressStyle())
                }
                if isLead {
                    // Umzug gleich hier: alte App, Excel oder Fotos (Stefan, 15.12.2026).
                    Button { Haptics.tap(); moving = Move(files: []) } label: {
                        HStack(spacing: 14) {
                            Image("i3d-dokumente").resizable().scaledToFit().frame(width: 40, height: 40)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(T("Umzug aus anderer App")).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(T("Fotos, PDF oder Excel schicken, ich trage alles ein")).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading)
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.faint)
                        }
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.live.opacity(0.12), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
        .padding(.bottom, 6)
    }

    private var followUps: some View {
        let asked = Set(messages.filter { $0.role == "user" }.map(\.text))
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(ideas.filter { !asked.contains($0.text) }) { idea in
                    Button { send(idea.text) } label: {
                        Text(idea.text).font(.system(size: 15, weight: .semibold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).padding(.vertical, 10)
                            .background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
        .scrollClipDisabled()
    }

    private var thinkingRow: some View {
        HStack(spacing: 10) {
            LiveBars(color: Palette.live, height: 16)
            Text(T("Aven denkt …")).font(Typo.strong).foregroundStyle(Palette.soft)
        }
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
    }

    private func pendingCard(_ p: Pending) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(Array(p.steps.enumerated()), id: \.offset) { _, s in
                VStack(alignment: .leading, spacing: 6) {
                    Label(s.label, systemImage: "checkmark.circle.fill").font(Typo.strong).foregroundStyle(Palette.ink)
                    ForEach(s.warnings, id: \.self) { w in
                        Label(w, systemImage: "exclamationmark.triangle.fill").font(Typo.small).foregroundStyle(Palette.live)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
            HStack(spacing: 10) {
                Button { confirm(p, ok: false) } label: {
                    Text(T("Abbrechen")).font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 50).background(Palette.fill, in: Capsule())
                }.buttonStyle(PressStyle())
                Button { confirm(p, ok: true) } label: {
                    Text(p.steps.contains { !$0.warnings.isEmpty } ? T("Trotzdem ausführen") : T("Ausführen"))
                        .font(Typo.strong).lineLimit(1).minimumScaleFactor(0.75).foregroundStyle(Palette.startGlyph)
                        .frame(maxWidth: .infinity, minHeight: 50).background(Palette.ink, in: Capsule())
                }.buttonStyle(PressStyle())
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }

    // MARK: Eingabe

    private var composer: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let left, left <= 5 {
                Text(left == 0 ? T("Für heute sind alle Fragen aufgebraucht.") : T("Heute noch %d Fragen frei", left))
                    .font(Typo.small).foregroundStyle(Palette.soft).padding(.horizontal, 8)
            }
            VStack(alignment: .leading, spacing: 10) {
                if !images.isEmpty {
                    if isLead {
                        Button { takeOver() } label: {
                            Label(T("Daten daraus übernehmen"), systemImage: "square.and.arrow.down.fill").font(Typo.strong).foregroundStyle(.white)
                                .padding(.horizontal, 16).frame(minHeight: 42).background(Color(hex: 0xC2581F), in: Capsule())
                        }
                        .buttonStyle(PressStyle()).padding(.top, 4).padding(.leading, 2)
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(images) { a in
                            preview(a)
                                .overlay(alignment: .topTrailing) {
                                    Button { withAnimation(.schifta) { images.removeAll { $0.id == a.id } } } label: {
                                        Image(systemName: "xmark.circle.fill").font(.system(size: 20)).foregroundStyle(.white, .black.opacity(0.6))
                                    }
                                    .offset(x: 6, y: -6).accessibilityLabel(T("Anhang entfernen"))
                                }
                        }
                    }
                    .padding(.top, 6).padding(.trailing, 8)
                    }
                    .scrollClipDisabled()
                }
                HStack(alignment: .bottom, spacing: 8) {
                    Menu {
                        Button { choosingPhotos = true } label: { Label(T("Fotos"), systemImage: "photo.on.rectangle") }
                        Button { choosingFile = true } label: { Label(T("Datei (PDF, Excel, CSV)"), systemImage: "doc") }
                        if isLead { Button { moving = Move(files: []) } label: { Label(T("Umzug aus anderer App"), systemImage: "shippingbox") } }
                    } label: {
                        Image(systemName: "plus").font(.system(size: 16, weight: .bold)).foregroundStyle(Palette.ink)
                            .frame(width: 38, height: 38).background(Palette.fill, in: Circle())
                    }
                    .disabled(images.count >= Self.most || thinking)
                    .accessibilityLabel(T("Foto oder Datei anhängen"))
                    TextField(T("Frag Aven …"), text: $input, axis: .vertical).lineLimit(1...5).focused($focused)
                        .font(.system(size: 17, weight: .medium)).frame(minHeight: 38)
                    Button { if thinking { stop() } else if canSend { send(input) } else { focused = false; talkOpen = true } } label: {
                        Image(systemName: thinking ? "stop.fill" : canSend ? "arrow.up" : "waveform")
                            .font(.system(size: 15, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                            .contentTransition(.symbolEffect(.replace))
                            .frame(width: 38, height: 38)
                            .background(Palette.ink, in: Circle())
                    }
                    .accessibilityLabel(thinking ? T("Anhalten") : canSend ? T("Senden") : T("Mit Aven sprechen"))
                }
            }
            .padding(9)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
        .padding(.horizontal, 12).padding(.bottom, 10)
    }

    // MARK: Nachrichten

    private func rich(_ s: String) -> AttributedString {
        let opts = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        return (try? AttributedString(markdown: s, options: opts)) ?? AttributedString(s)
    }

    private func bubble(_ m: Msg) -> some View {
        let mine = m.role == "user"
        return HStack {
            if mine { Spacer(minLength: 40) }
            VStack(alignment: .leading, spacing: 10) {
                if m.photos > 0 {
                    Label(m.photos == 1 ? T("1 Anhang") : T("%d Anhänge", m.photos), systemImage: "paperclip").font(Typo.small)
                }
                if !m.text.isEmpty { Text(mine ? AttributedString(m.text) : rich(m.text)).font(Typo.body).textSelection(.enabled) }
                if let q = m.retry {
                    Button { send(q) } label: {
                        Label(T("Nochmal versuchen"), systemImage: "arrow.clockwise").font(Typo.strong).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).padding(.vertical, 9).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(thinking)
                }
            }
            .foregroundStyle(mine ? Palette.startGlyph : Palette.ink)
            .padding(.horizontal, 16).padding(.vertical, 12)
            .background(mine ? Palette.ink : Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            if !mine { Spacer(minLength: 24) }
        }
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }

    private func say(_ text: String, retry: String? = nil) {
        withAnimation(.schifta) { messages.append(Msg(role: "assistant", text: text, retry: retry)) }
        if retry == nil { Haptics.tap() } else { Haptics.notify(.warning) }
        talking = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.4) { talking = false }
    }

    private func reset() {
        job?.cancel()
        withAnimation(.schifta) { messages = []; pending = nil; thinking = false; images = [] }
    }

    private func stop() {
        job?.cancel()
        thinking = false
        say(T("Angehalten."))
    }

    private func addPhotos(_ items: [PhotosPickerItem]) async {
        for item in items where images.count < Self.most {
            guard let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75),
                  let comma = url.firstIndex(of: ","), let ui = UIImage(data: data) else {
                state.notice = T("Das Foto konnte nicht gelesen werden.")
                continue
            }
            let thumb = await ui.byPreparingThumbnail(ofSize: CGSize(width: 180, height: 180 * ui.size.height / max(1, ui.size.width))) ?? ui
            withAnimation(.schifta) { images.append(Attachment(image: thumb, name: T("Foto"), mediaType: "image/jpeg", base64: String(url[url.index(after: comma)...]), url: Self.keep(data, "jpg"))) }
        }
        picks = []
    }

    private static let most = 10
    private static var fileTypes: [UTType] {
        [.pdf, .image, .commaSeparatedText, .tabSeparatedText, .plainText, UTType("org.openxmlformats.spreadsheetml.sheet"), UTType("com.apple.ical.ics")].compactMap { $0 }
    }

    /// In den Zwischenspeicher legen: Zugriffe auf gewählte Dateien gelten nur kurz.
    private static func keep(_ data: Data, _ ext: String, name: String? = nil) -> URL? {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("aven-" + UUID().uuidString, isDirectory: true)
        let url = dir.appendingPathComponent(name ?? "foto.\(ext)")
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try data.write(to: url)
            return url
        } catch { return nil }
    }

    private func addFiles(_ urls: [URL]) {
        for u in urls where images.count < Self.most {
            let scoped = u.startAccessingSecurityScopedResource()
            defer { if scoped { u.stopAccessingSecurityScopedResource() } }
            guard let data = try? Data(contentsOf: u) else { state.notice = T("Die Datei konnte nicht gelesen werden."); continue }
            let type = UTType(filenameExtension: u.pathExtension)
            let name = u.lastPathComponent
            if type?.conforms(to: .image) == true, let d = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75), let comma = d.firstIndex(of: ",") {
                withAnimation(.schifta) { images.append(Attachment(image: UIImage(data: data), name: name, mediaType: "image/jpeg", base64: String(d[d.index(after: comma)...]), url: Self.keep(data, "", name: name))) }
                continue
            }
            guard data.count < 2_900_000 else { state.notice = T("„%@“ ist zu groß, höchstens 3 MB.", name); continue }
            let media = type?.conforms(to: .pdf) == true ? "application/pdf" : "text/plain"
            withAnimation(.schifta) { images.append(Attachment(name: name, mediaType: media, base64: data.base64EncodedString(), url: Self.keep(data, "", name: name))) }
        }
        Haptics.tap()
    }

    @ViewBuilder
    private func preview(_ a: Attachment) -> some View {
        if let image = a.image {
            Image(uiImage: image).resizable().scaledToFill().frame(width: 60, height: 60)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        } else {
            HStack(spacing: 8) {
                Image(systemName: a.mediaType == "application/pdf" ? "doc.richtext.fill" : "tablecells.fill").font(.system(size: 18, weight: .bold)).foregroundStyle(Palette.live)
                Text(a.name).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.ink).lineLimit(1).truncationMode(.middle).frame(maxWidth: 150, alignment: .leading)
            }
            .padding(.horizontal, 14).frame(height: 60)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
    }

    /// Anhänge in die geprüfte Übernahme geben (nur Leitung).
    private func takeOver() {
        let urls = images.compactMap(\.url)
        guard !urls.isEmpty else { return }
        Haptics.tap()
        focused = false
        withAnimation(.schifta) { images = [] }
        moving = Move(files: urls)
    }

    private func loadStatus() async {
        if let s: Status = try? await state.api.get("api/ai/ask") { status = s }
    }

    // MARK: Fragen und Ausführen

    private func send(_ raw: String) {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !thinking, !text.isEmpty || !images.isEmpty else { return }
        if text.isEmpty { text = T("Was steht darin?") }
        let history = messages.filter { $0.retry == nil && !$0.text.isEmpty }.suffix(12).map { ["role": $0.role, "text": $0.text] }
        var body: [String: Any] = ["text": text, "history": history]
        // Höchstens drei je Frage; mehr Bilder sind für die Übernahme gedacht.
        let pictures = images.filter(\.readsAsDocument).prefix(3).map { ["mediaType": $0.mediaType, "data": $0.base64] }
        let tables = images.filter { !$0.readsAsDocument }.prefix(3).map { ["name": $0.name, "data": $0.base64] }
        if !pictures.isEmpty { body["images"] = Array(pictures) }
        if !tables.isEmpty { body["files"] = Array(tables) }
        let old = pending
        withAnimation(.schifta) {
            messages.removeAll { $0.retry == text }
            if messages.last?.role != "user" || messages.last?.text != text {
                messages.append(Msg(role: "user", text: text, photos: images.count))
            }
            pending = nil
            images = []
        }
        input = ""
        thinking = true
        Haptics.tap()
        job = Task {
            // Neue Frage verwirft den offenen Vorschlag auch auf dem Server.
            if let old { _ = try? await state.api.raw("POST", "api/ai/ask", body: ["cancel": true, "pendingId": old.id]) }
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/ask", body: body, timeout: 120)
                if Task.isCancelled { return }
                let r = try JSONDecoder().decode(Reply.self, from: data)
                var answer = r.reply ?? r.error ?? T("Keine Antwort.")
                if r.mode == "regeln", r.pendingId == nil, let local = await localAnswer(text) { answer = local }
                if Task.isCancelled { return }
                thinking = false
                say(answer)
                if let id = r.pendingId {
                    let steps = (r.pending ?? []).compactMap { p in p.label.map { Step(label: $0, warnings: p.warnings ?? []) } }
                    withAnimation(.schifta) { pending = Pending(id: id, steps: steps) }
                }
                await loadStatus()
            } catch {
                if Task.isCancelled { return }
                let local = await localAnswer(text)
                if Task.isCancelled { return }
                thinking = false
                if let local { say(local) } else { say(state.handle(error), retry: text) }
            }
        }
    }

    private func confirm(_ p: Pending, ok: Bool) {
        withAnimation(.schifta) { pending = nil }
        guard ok else {
            say(T("Okay, nichts geändert."))
            Task { _ = try? await state.api.raw("POST", "api/ai/ask", body: ["cancel": true, "pendingId": p.id]) }
            return
        }
        thinking = true
        // Bewusst nicht abbrechbar über `job`: Was bestätigt ist, läuft zu Ende.
        Task {
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/ask", body: ["confirm": true, "pendingId": p.id], timeout: 120)
                let r = try JSONDecoder().decode(Reply.self, from: data)
                thinking = false
                say(r.reply ?? r.error ?? T("Erledigt."))
                Haptics.notify((r.failed ?? []).isEmpty ? .success : .warning)
            } catch APIError.transport {
                thinking = false
                say(T("Die Verbindung ist abgebrochen. Schau bitte kurz nach, ob es schon angelegt ist, bevor du es noch einmal versuchst."))
                Haptics.notify(.error)
            } catch {
                thinking = false
                say(state.handle(error))
                Haptics.notify(.error)
            }
            await state.refreshAll()
        }
    }

    // MARK: Antworten ohne Sprachmodell (nur echte App-Daten)

    private func localAnswer(_ question: String) async -> String? {
        let q = question.lowercased()
        let today = Fmt.dayKey(Date())
        let open = state.tasks.filter { $0.completedAt == nil && !$0.isComplete }

        func lines(_ tasks: [SchiftaTask]) -> String {
            let sorted = tasks.sorted { ($0.date ?? "") < ($1.date ?? "") }
            let shown = sorted.prefix(8).map { t in
                let day = Fmt.date(fromDayKey: t.date).map { Fmt.dayShort($0) }
                return "• " + [t.title ?? T("Aufgabe"), t.siteName, day].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
            }
            return shown.joined(separator: "\n") + (sorted.count > 8 ? "\n" + T("und %d weitere", sorted.count - 8) : "")
        }

        if q == T("Welche Aufgaben sind überfällig?").lowercased() || q.contains("überfällig") {
            let late = open.filter { ($0.date ?? today) < today }
            return late.isEmpty ? T("Nichts ist überfällig.") : T("%d überfällig:", late.count) + "\n" + lines(late)
        }
        if q == T("Was ist diese Woche offen?").lowercased() || (q.contains("woche") && q.contains("offen")) {
            let end = Calendar.current.dateInterval(of: .weekOfYear, for: Date()).map { Fmt.dayKey($0.end.addingTimeInterval(-60)) } ?? today
            let week = open.filter { ($0.date ?? today) <= end }
            return week.isEmpty ? T("Diese Woche ist nichts offen.") : T("%d offen bis Ende der Woche:", week.count) + "\n" + lines(week)
        }
        if isLead, q == T("Wer arbeitet heute wo?").lowercased() || (q.hasPrefix("wer arbeitet") && q.contains("heute")) {
            guard let o: AdminOverview = try? await state.api.get("api/admin/overview") else { return nil }
            let rows = (o.members?.items ?? []).compactMap { m -> String? in
                let first = m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName
                let plan = (m.todayPlan?.items ?? []).map { p in
                    [[p.startTime, p.endTime].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "–"), p.label ?? p.title ?? ""].filter { !$0.isEmpty }.joined(separator: " ")
                }
                var parts = plan
                if let a = m.active { parts.append(T("gerade aktiv") + ((a.label ?? "").isEmpty ? "" : ": " + (a.label ?? ""))) }
                return parts.isEmpty ? nil : "• \(first): " + parts.joined(separator: ", ")
            }
            return rows.isEmpty ? T("Heute ist niemand eingeplant.") : T("Heute:") + "\n" + rows.joined(separator: "\n")
        }
        if !isLead {
            if q == T("Wann ist meine nächste Schicht?").lowercased() || q.contains("nächste schicht") {
                guard let e = state.nextShiftEntries.first, let d = Fmt.date(fromDayKey: e.date) else { return T("Im Plan steht gerade keine weitere Schicht für dich.") }
                return [Fmt.dayLong(d), T("%@ Uhr", e.timeRange), e.label ?? e.title ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
            }
            if q == T("Was muss ich heute erledigen?").lowercased() {
                let due = open.filter { ($0.date ?? today) <= today }
                return due.isEmpty ? T("Heute ist alles erledigt.") : T("%d offen:", due.count) + "\n" + lines(due)
            }
            if q == T("Wie viele Stunden habe ich diesen Monat?").lowercased() {
                let ms = state.shifts.filter { $0.startDate.map { Calendar.current.isDate($0, equalTo: Date(), toGranularity: .month) } ?? false }.reduce(0.0) { $0 + $1.netMs() }
                return T("Diesen Monat sind es bisher %@.", Fmt.duration(ms: ms))
            }
        }
        return nil
    }

    // MARK: Verlauf auf dem Gerät (je Konto, höchstens 40 Nachrichten)

    private enum History {
        static func key(_ email: String?) -> String? { email.map { "schifta.aven." + $0.lowercased() } }
        static func load(_ email: String?) -> [Msg] {
            guard let k = key(email), let d = UserDefaults.standard.data(forKey: k) else { return [] }
            return (try? JSONDecoder().decode([Msg].self, from: d)) ?? []
        }
        static func save(_ list: [Msg], _ email: String?) {
            guard let k = key(email) else { return }
            if list.isEmpty { UserDefaults.standard.removeObject(forKey: k); return }
            if let d = try? JSONEncoder().encode(Array(list.suffix(40))) { UserDefaults.standard.set(d, forKey: k) }
        }
    }
}
