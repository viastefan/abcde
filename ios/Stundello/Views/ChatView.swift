import SwiftUI
import UIKit

/// Team-Chat: eine Zeile je Person. Daten: `GET /api/chat`.
struct ChatListView: View {
    /// Auf der Team-Seite: Kopf, Titel und Umschalter kommen von dort.
    var embedded = false
    @EnvironmentObject private var state: AppState
    @State private var conversations: [ChatConversation] = []
    @State private var loaded = false
    /// Laden ging schief und es gibt nichts Gemerktes: dann nie so tun, als wäre niemand da.
    @State private var failed = false
    @ObservedObject private var safety = ChatSafety.shared
    @State private var askBlock: ChatPerson?
    /// Ansagen der Leitung: erste Zeile der Liste, kein eigener Reiter.
    @State private var ann: AnnData?
    /// „Nachricht" im Plus-Menü, wenn man schon im Chat steht: vorher passierte dabei nichts (Stefan, 02.01.2027). Jetzt fragt ein
    /// kleines Blatt, an wen, und öffnet genau dieses Gespräch.
    @ObservedObject private var door = ChatDoor.shared
    @State private var writeTo: ChatPerson?

    private var visible: [ChatConversation] { conversations.filter { !safety.isBlocked($0.person.email) } }
    private var ordered: [ChatConversation] {
        let fresh = visible.filter { ($0.unread ?? 0) > 0 }
        let rest = visible.filter { ($0.unread ?? 0) == 0 }
        return fresh + rest.filter(\.person.isRoom) + rest.filter { !$0.person.isRoom }
    }
    /// Überschrift vor der ersten Zeile jedes Abschnitts.
    private var heads: [String: String] {
        var out: [String: String] = [:]
        let fresh = visible.filter { ($0.unread ?? 0) > 0 }
        let rest = visible.filter { ($0.unread ?? 0) == 0 }
        if let f = fresh.first { out[f.id] = T("Neu") }
        if let r = rest.first(where: \.person.isRoom) { out[r.id] = T("Gruppen") }
        if let d = rest.first(where: { !$0.person.isRoom }), !fresh.isEmpty || rest.contains(where: \.person.isRoom) { out[d.id] = T("Direkt") }
        return out
    }

    var body: some View {
        if embedded { list } else {
            NavigationStack {
                list.pageTitle(T("Chat")).toolbar { MenuToolbar(); PlusToolbar(place: .team) }
            }
        }
    }

    private var list: some View {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if loaded && failed && conversations.isEmpty {
                        LoadFailed { loaded = false; failed = false; Task { await load() } }.midScreen()
                    } else if loaded && conversations.isEmpty {
                        EmptyState(title: T("Noch niemand zum Schreiben"),
                            text: T("Der Chat verbindet dich mit den Menschen in deiner Firma.")
                        )
                    }
                    // Beim Laden nie eine leere Seite: ruhige Platzhalter statt schwarzer Fläche.
                    if !loaded && conversations.isEmpty { SkeletonCards(count: 5, height: 84) }
                    if let ann, ann.shown {
                        NavigationLink { AnnouncementsView() } label: { AnnouncementsRow(data: ann) }
                            .buttonStyle(PressStyle())
                    }
                    ChatReportsSection()
                    // Neues steht immer ganz oben, über den Gruppen (Stefan, 25.12.2026); danach Gruppen, dann Direkt.
                    ForEach(ordered) { convo in
                        if let head = heads[convo.id] {
                            SectionTitle(text: head).padding(.top, convo.id == ordered.first?.id ? 0 : 16)
                        }
                        NavigationLink {
                            ChatThreadView(person: convo.person)
                        } label: {
                            ConversationCard(convo: convo, myEmail: state.me?.email.lowercased() ?? "")
                        }
                        .buttonStyle(PressStyle())
                        .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 26, style: .continuous))
                        .contextMenu {
                            if (convo.unread ?? 0) > 0 {
                                Button { markRead(convo) } label: { Label(T("Als gelesen markieren"), systemImage: "checkmark") }
                            }
                            if !convo.person.isRoom {
                                Button(role: .destructive) { askBlock = convo.person } label: { Label(T("Person blockieren"), systemImage: "hand.raised") }
                            }
                        }
                    }
                    if !safety.blocked.isEmpty {
                        SectionTitle(text: T("Blockiert")).padding(.top, 16)
                        ForEach(safety.blocked) { p in
                            Card(padding: 18) {
                                HStack(spacing: 14) {
                                    Avatar(name: p.name, email: p.email)
                                    Text(p.name).font(Typo.strong).foregroundStyle(Palette.soft)
                                    Spacer(minLength: 8)
                                    Button(T("Entsperren")) { Task { await safety.post(state, ["action": "unblock", "email": p.email]); await load() } }
                                        .font(.pt(15, .semibold)).foregroundStyle(Palette.link)
                                }
                            }
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
            }
            .avenPullAtEnd()
            .pageBackground()
            .refreshable { await load() }
            .task { await load() }
            .blockDialog($askBlock)
            .navigationDestination(item: $writeTo) { ChatThreadView(person: $0) }
            .sheet(isPresented: $door.composing) {
                ChatPickSheet(people: ordered.map(\.person)) { p in
                    door.composing = false
                    // Erst geht das Blatt zu, dann öffnet sich das Gespräch: beides zugleich verschluckt das System.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { writeTo = p }
                }
                .fittedSheet()
            }
    }

    private func load() async {
        await safety.load(state)
        if !loaded, let cached = state.api.cached(ChatOverview.self, key: "chat") {
            conversations = cached.conversations?.items ?? []
        }
        if ann == nil { ann = state.api.cached(AnnData.self, key: "chat-ansagen") }
        // Die Zeile „Ansagen" kommt dazu, sobald sie da ist; die Liste wartet nicht auf sie.
        Task {
            do {
                let fresh: AnnData = try await state.api.get("api/chat/ansagen", cacheKey: "chat-ansagen")
                ann = fresh
            } catch {
                // Kein Zutritt (Auftraggeber): die Zeile fällt weg, auch eine gemerkte. Sonst bleibt der letzte Stand.
                if (error as? APIError)?.httpStatus == 403 { ann = nil }
            }
        }
        do {
            let res: ChatOverview = try await state.api.get("api/chat", cacheKey: "chat")
            let fresh = res.conversations?.items ?? []
            if fresh != conversations { conversations = fresh }
            state.chatUnread = fresh.reduce(0) { $0 + ($1.unread ?? 0) }
            failed = false
        } catch {
            // Seite verlassen, bevor die Antwort da war: beim nächsten Öffnen von vorn.
            if error is CancellationError { return }
            state.handle(error)
            failed = conversations.isEmpty
        }
        loaded = true
    }

    /// Aus dem Menü: gelesen, ohne das Gespräch zu öffnen.
    private func markRead(_ convo: ChatConversation) {
        withAnimation(.schifta) { for i in conversations.indices where conversations[i].id == convo.id { conversations[i].unread = 0 } }
        state.chatUnread = conversations.reduce(0) { $0 + ($1.unread ?? 0) }
        Task {
            do { _ = try await state.api.raw("PATCH", "api/chat", body: ["action": "read", "with": convo.person.email]) }
            catch { state.notice = state.handle(error); await load() }
        }
    }
}

struct ConversationCard: View {
    let convo: ChatConversation
    let myEmail: String

    private var preview: String {
        guard let last = convo.lastMessage, let body = last.body, !body.isEmpty else {
            if convo.person.isRoom { return convo.person.site == nil ? T("Alle im Team") : T("%d Personen", convo.person.members?.count ?? 0) }
            return T("Noch keine Nachricht")
        }
        if last.fromEmail?.lowercased() == myEmail { return T("Ich: %@", body) }
        if convo.person.isRoom, let n = last.fromName?.split(separator: " ").first { return "\(n): \(body)" }
        return body
    }

    /// Heute die Uhrzeit, sonst der Tag.
    private var when: String? {
        guard let d = ISODate.parse(convo.lastMessage?.createdAt) else { return nil }
        return Calendar.current.isDateInToday(d) ? Fmt.time(d) : Calendar.current.isDateInYesterday(d) ? T("Gestern") : Fmt.dayShort(d)
    }

    var body: some View {
        let new = convo.unread ?? 0
        return HStack(spacing: 14) {
            ChatFace(person: convo.person, size: 54).frame(width: 54, height: 54)
            VStack(alignment: .leading, spacing: 2) {
                Text(convo.person.displayName).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Text(preview).font(Typo.small).foregroundStyle(new > 0 ? Palette.ink : Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 0)
            // Eigene Spalte rechts: Uhrzeit leise, darunter mittig die Zahl in Hellblau (Stefan, 26.12.2026, 23:08).
            if when != nil || new > 0 {
                VStack(spacing: 6) {
                    if let at = when { Text(at).font(.pt(14, .medium)).foregroundStyle(Palette.faint).lineLimit(1) }
                    if new > 0 {
                        Text(verbatim: new > 99 ? "99+" : "\(new)").font(.fixed(14, .bold)).foregroundStyle(Palette.startGlyph).padding(.horizontal, 7).frame(minWidth: 25, minHeight: 25)
                            .background(Palette.calm, in: Capsule()).contentTransition(.numericText()).accessibilityLabel(T("%d ungelesen", new))
                    }
                }
                .fixedSize()
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 13)
        .cardGround(26)
        .accessibilityElement(children: .combine)
    }
}

/// Verlauf mit einer Person. Lesen: `GET /api/chat?with=<email>`,
/// senden: `POST /api/chat` mit `toEmail` und `body`,
/// gelesen: `PATCH /api/chat` mit `action: "read"`, `with`.
/// Eine fremde Nachricht lässt sich melden (langes Drücken), eine Person blockieren (ChatSafety.swift).
struct ChatThreadView: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var safety = ChatSafety.shared

    let person: ChatPerson

    @State private var messages: [ChatMessage] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var draft = ""
    /// Text, der gerade rausgeht: steht schon als blasse Blase da, das Feld ist frei für den nächsten Satz.
    @State private var going: String?
    /// „Ich bin krank" geschrieben: der Vorschlag, es richtig zu melden.
    @State private var sick: ChatSick?
    @State private var sickBusy = false
    /// Wer in der Gruppe mitliest.
    @State private var reading = false
    /// Anhänge einer Nachricht für das Teilen-Fenster.
    @State private var share: SharedFiles?
    @State private var sending = false
    @State private var files: [ChatDraftFile] = []
    /// Fortschritt beim Hochladen, 0 bis 1.
    @State private var progress: Double = 0
    @State private var reporting: ChatMessage?
    @State private var picked: PickedText?
    @State private var askBlock: ChatPerson?
    /// Gruppe benennen (nur Leitung).
    @State private var naming = false
    @State private var newName = ""
    @State private var named: String?
    /// Letzte Gruppen-Nachricht, die schon als gelesen gemeldet ist.
    @State private var readUpTo: String?
    /// Nachricht, auf die gerade geantwortet wird.
    @State private var reply: ChatMessage?
    /// Eigene Nachricht, die gerade geändert wird: ihr Text steht im Feld, Senden speichert.
    @State private var editing: ChatMessage?
    /// Eigene Nachricht zurückziehen: vorher fragen.
    @State private var retracting: ChatMessage?
    /// Kurz hervorgehoben, nachdem ein Zitat dorthin gesprungen ist.
    @State private var flash: String?
    @StateObject private var voice = VoiceRecorder()
    /// Seit wann Konfetti fällt.
    @State private var party: Date?
    /// Dauer je aufgenommener Sprachnachricht, solange sie noch nicht gesendet ist.
    @State private var voiceSecs: [UUID: Int] = [:]
    @FocusState private var composerFocused: Bool
    @Environment(\.closeable) private var closeable

    private var myEmail: String { state.me?.email.lowercased() ?? "" }
    private var cacheKey: String { "chat-" + person.id }
    private var hasDraft: Bool { !trimmedDraft.isEmpty || !files.isEmpty }
    /// So viel nimmt der Server; mehr schnitt er bisher still ab.
    private static let most = 2000
    private var tooLong: Int { max(0, trimmedDraft.utf16.count - ChatThreadView.most) }
    private var canSend: Bool { hasDraft && tooLong == 0 }
    private var trimmedDraft: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// Verlauf, Konfetti und Eingabe; Kopf, Blätter und Laden hängen in `body` daran.
    private var thread: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if failed && messages.isEmpty {
                        LoadFailed { Task { await load() } }.midScreen()
                    } else if loaded && messages.isEmpty && going == nil && !blocked && safety.rules {
                        intro
                    }
                    ForEach(messages) { message in
                        bubble(message) { id in jump(id, proxy) }
                            .modifier(EffectPlay(id: message.id, effect: message.effect.flatMap(ChatEffect.init), mine: message.fromEmail?.lowercased() == myEmail) { party = Date() })
                            .id(message.id)
                    }
                    if let going { goingBubble(going).id("unterwegs") }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.vertical, 12)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: messages.last?.id) { _, last in
                guard let last else { return }
                withAnimation(.schifta) { proxy.scrollTo(last, anchor: .bottom) }
            }
            .onChange(of: going) { _, now in
                if now != nil { withAnimation(.schifta) { proxy.scrollTo("unterwegs", anchor: .bottom) } }
            }
            // Von einer Nachricht im Eingang hierher: genau diese Zeile leuchtet kurz auf, damit man sie wiedererkennt (NoteTrail).
            .onChange(of: loaded) { _, now in
                guard now, let id = NoteTrail.shared.takeRef() else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { jump(id, proxy) }
            }
        }
        .pageBackground()
        .overlay { if let party { ConfettiRain(start: party).ignoresSafeArea().task(id: party) { try? await Task.sleep(for: .seconds(4)); self.party = nil } } }
        .safeAreaInset(edge: .bottom) { foot }
    }

    var body: some View {
        thread
        .navigationTitle("")
        .modifier(PageTitleModifier(title: "", fold: AnyView(headRow)))
        .modifier(RoomNaming(room: person, on: $naming, text: $newName) { named = $0 })
        .modifier(HidesBar())
        .onDisappear {
            // Wer geht, nimmt nichts mehr auf und hört nichts mehr.
            _ = voice.stop(keep: false)
            VoicePlayer.shared.stop()
        }
        // Fünf Minuten sind voll: die Aufnahme geht von selbst raus.
        .onChange(of: voice.full) { _, full in if full { sendVoice() } }
        .toolbar {
            if person.isRoom, state.lens == .admin, !closeable {
                HeadItem(.topBarTrailing) {
                    Button { Haptics.tap(); newName = named ?? person.displayName; naming = true } label: { HeadIcon("pencil") }.accessibilityLabel(T("Gruppe benennen"))
                }
            }
            if !person.isRoom, !blocked, !closeable { HeadItem(.topBarTrailing) { dots } }
        }
        .blockDialog($askBlock)
        .confirmationDialog(T("Nachricht zurückziehen?"), isPresented: Binding(get: { retracting != nil }, set: { if !$0 { retracting = nil } }), titleVisibility: .visible) {
            if let m = retracting { Button(T("Zurückziehen"), role: .destructive) { retract(m) } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Sie verschwindet für alle. An ihrer Stelle steht „Nachricht zurückgezogen“.")) }
        .sheet(item: $picked) { TextPickSheet(text: $0.text) }
        .sheet(isPresented: $reading) { RoomReaders(people: person.members ?? []) }
        .sheet(item: $share) { ShareSheet(items: $0.urls).presentationDetents([.medium, .large]) }
        .sheet(item: $reporting, onDismiss: { Task { await load() } }) { m in
            ChatReportSheet(message: m, with: person.email, name: m.fromName ?? person.displayName).fittedSheet()
        }
        .onChange(of: state.livePulse) { _, _ in Task { await load() } }
        .task {
            await safety.load(state)
            if let cached = state.api.cached(ChatThreadResponse.self, key: cacheKey) {
                messages = cached.messages?.items ?? []
            }
            // Solange der Verlauf offen ist: alle 8 Sekunden nachsehen.
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(nanoseconds: 8_000_000_000)
            }
        }
    }

    /// Im Blatt steht rechts das X, dann gehören die drei Punkte nach links, nie daneben (Stefan, 01.01.2027, 14:01).
    private var headRow: some View {
        HStack(spacing: 4) {
            if hasDots { dots }
            head
        }
    }
    private var hasDots: Bool { closeable && !blocked && (!person.isRoom || state.lens == .admin) }
    private var dots: some View {
        Menu {
            if person.isRoom { Button { newName = named ?? person.displayName; naming = true } label: { Label(T("Gruppe benennen"), systemImage: "pencil") } }
            else { Button(role: .destructive) { askBlock = person } label: { Label(T("Person blockieren"), systemImage: "hand.raised") } }
        } label: { HeadIcon("ellipsis") }
        .buttonStyle(.plain).accessibilityLabel(T("Mehr"))
    }

    /// Gesicht und Name neben dem Pfeil, in derselben Größe wie jeder Titel. In Gruppen zeigt ein Tipp, wer mitliest.
    private var head: some View {
        Button { Haptics.tap(); reading = true } label: {
            HStack(spacing: 9) {
                HeadFaces(person: person, me: myEmail)
                Text(named ?? person.displayName).font(.pt(22, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
            }
            .frame(width: closeable && !hasDots ? 268 : 232, alignment: .leading).contentShape(Rectangle()).headHalo()
        }
        .buttonStyle(.plain).accessibilityAddTraits(.isHeader)
        .allowsHitTesting(!(person.members ?? []).isEmpty)
        .accessibilityHint(person.isRoom ? T("Zeigt, wer mitliest") : "")
    }

    private var blocked: Bool { !person.isRoom && safety.isBlocked(person.email) }

    /// Unten steht das Feld, vor der ersten Nachricht die Chat-Regeln, bei Blockierten der Weg zurück.
    @ViewBuilder private var foot: some View {
        if blocked { ChatBlockedBar(person: person).padding(.horizontal, Metrics.pagePadding).padding(.vertical, 10).sheetGround() }
        else if !safety.rules { ChatRulesCard().padding(.horizontal, Metrics.pagePadding).padding(.vertical, 10).sheetGround() }
        else { composer }
    }

    /// Kopieren und Melden, an Text, Bildern und Standort gleich.
    @ViewBuilder private func menu(_ message: ChatMessage, mine: Bool) -> some View {
        if message.removedAt == nil, !blocked, safety.rules {
            Button { startReply(message) } label: { Label(T("Antworten"), systemImage: "arrowshape.turn.up.left") }
        }
        if let t = message.body, !t.isEmpty {
            Button { UIPasteboard.general.string = t; Haptics.notify(.success) } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
            ShareLink(item: t) { Label(T("Senden an"), systemImage: "arrowshape.turn.up.right") }
            // Wie im Nello-Gespräch (Stefan, 31.12.2026, 01:06).
            Button { picked = PickedText(text: t) } label: { Label(T("Text auswählen"), systemImage: "text.cursor") }
        } else if let list = message.files?.items, !list.isEmpty {
            // Fotos und Dateien wie Text: kopieren (ein Bild) und weitergeben.
            if list.count == 1, list[0].isImage {
                Button { copyPicture(list[0]) } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
            }
            Button { shareFiles(list) } label: { Label(T("Senden an"), systemImage: "arrowshape.turn.up.right") }
        }
        // Eigene Nachricht: ändern (nur Text, 15 Minuten lang) und zurückziehen (am ersten Tag). Der Server prüft dasselbe.
        if mine, message.removedAt == nil, message.retractedAt == nil, !blocked {
            if canEdit(message) { Button { startEdit(message) } label: { Label(T("Bearbeiten"), systemImage: "pencil") } }
            if canRetract(message) { Button(role: .destructive) { retracting = message } label: { Label(T("Zurückziehen"), systemImage: "arrow.uturn.backward") } }
        }
        if !mine, message.removedAt == nil {
            Button(role: .destructive) { reporting = message } label: { Label(T("Nachricht melden"), systemImage: "exclamationmark.bubble") }
        }
    }

    /// Wie alt die Nachricht ist, in Sekunden. Ohne lesbare Zeit gilt sie als alt.
    private func age(_ m: ChatMessage) -> TimeInterval { ISODate.parse(m.createdAt).map { Date().timeIntervalSince($0) } ?? .infinity }
    private func canEdit(_ m: ChatMessage) -> Bool { !(m.body ?? "").isEmpty && age(m) < 15 * 60 }
    private func canRetract(_ m: ChatMessage) -> Bool { age(m) < 24 * 3600 }

    private func startEdit(_ m: ChatMessage) {
        Haptics.tap()
        withAnimation(.schifta) { reply = nil; editing = m }
        draft = m.body ?? ""
        composerFocused = true
    }
    private func stopEdit() {
        withAnimation(.schifta) { editing = nil }
        draft = ""
    }

    /// Geänderten Text speichern. Die Nachricht bleibt an ihrer Stelle, an der Zeit steht danach „bearbeitet".
    private func saveEdit(_ m: ChatMessage) {
        let text = trimmedDraft
        guard !text.isEmpty, tooLong == 0, !sending else { return }
        if text == m.body { stopEdit(); return }
        sending = true
        Task {
            do {
                let res: ChatSendResponse = try await state.api.request("PATCH", "api/chat", body: ["action": "edit", "with": person.email, "id": m.id, "body": text])
                if let new = res.message, let i = messages.firstIndex(where: { $0.id == new.id }) { withAnimation(.schifta) { messages[i] = new } }
                Haptics.tap()
                stopEdit()
            } catch { state.notice = state.handle(error) }
            sending = false
        }
    }

    private func retract(_ m: ChatMessage) {
        if editing?.id == m.id { stopEdit() }
        if reply?.id == m.id { reply = nil }
        Task {
            do {
                let res: ChatSendResponse = try await state.api.request("PATCH", "api/chat", body: ["action": "retract", "with": person.email, "id": m.id])
                if let new = res.message, let i = messages.firstIndex(where: { $0.id == new.id }) { withAnimation(.schifta) { messages[i] = new } }
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error); await load() }
        }
    }

    private func copyPicture(_ f: ChatFileInfo) {
        Task {
            do {
                let url = try await ChatFiles.local(f, api: state.api)
                guard let data = try? Data(contentsOf: url), let image = UIImage(data: data) else { state.notice = T("Die Datei konnte nicht gelesen werden."); return }
                UIPasteboard.general.image = image
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error) }
        }
    }

    /// Erst laden, dann öffnet sich das Teilen-Fenster des Systems.
    private func shareFiles(_ list: [ChatFileInfo]) {
        Task {
            do {
                var urls: [URL] = []
                for f in list { urls.append(try await ChatFiles.local(f, api: state.api)) }
                share = SharedFiles(urls: urls)
            } catch { state.notice = state.handle(error) }
        }
    }

    /// Die eigene Nachricht, solange sie unterwegs ist.
    private func goingBubble(_ text: String) -> some View {
        VStack(alignment: .trailing, spacing: 4) {
            Text(text).font(Typo.body).foregroundStyle(Palette.ink)
                .padding(.horizontal, 16).padding(.vertical, 11)
                .background(Palette.fieldSoft, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            Text(T("Wird gesendet")).font(Typo.small).foregroundStyle(Palette.faint)
        }
        .opacity(0.7)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .padding(.leading, 44)
        .accessibilityElement(children: .combine)
    }

    /// Direktgespräch: unter der letzten eigenen Nachricht steht, ob sie gelesen ist.
    private func stampLine(_ message: ChatMessage, mine: Bool) -> String {
        let at = Fmt.stamp(iso: message.createdAt) + (message.editedAt != nil && message.retractedAt == nil ? " · " + T("bearbeitet") : "")
        guard mine, !person.isRoom, message.readAt != nil, message.id == messages.last(where: { $0.fromEmail?.lowercased() == myEmail })?.id else { return at }
        return at + " · " + T("Gelesen")
    }

    private func bubble(_ message: ChatMessage, jump: @escaping (String) -> Void) -> some View {
        let mine = message.fromEmail?.lowercased() == myEmail
        return VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
            if person.isRoom, !mine {
                HStack(spacing: 8) {
                    Avatar(name: message.fromName ?? "", size: 24, email: message.fromEmail)
                    Text(Who.shown(message.fromName?.split(separator: " ").first.map(String.init) ?? "", message.fromEmail)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                }
            }
            if let quote = message.replyTo, message.removedAt == nil {
                // Steht das Original nicht (mehr) im Verlauf, ist das Zitat nur Text und keine tote Taste.
                ChatQuote(quote: quote, mine: mine) { jump(quote.id) }.allowsHitTesting(messages.contains { $0.id == quote.id })
            }
            if let list = message.files?.items, !list.isEmpty { ChatFileList(files: list, mine: mine).contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 26, style: .continuous)).contextMenu { menu(message, mine: mine) } }
            if let place = message.place { ChatPlaceCard(place: place, name: message.fromName ?? T("Standort")).contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 26, style: .continuous)).contextMenu { menu(message, mine: mine) } }
            // Selbst zurückgezogen oder von der Leitung entfernt: die Blase bleibt leise stehen, damit niemand rätselt, ob da etwas war.
            if message.retractedAt != nil || message.removedAt != nil {
                Text(message.retractedAt != nil ? T("Nachricht zurückgezogen") : T("Nachricht entfernt")).font(Typo.body).foregroundStyle(Palette.faint).padding(.horizontal, 16).padding(.vertical, 11).background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            }
            // Es geht um einen geänderten Einsatz: kleine Marke über der Nachricht, ein Tipp führt in den Plan.
            if message.mark == "termin", message.retractedAt == nil, message.removedAt == nil { ChatPlanMark(inSheet: closeable) }
            if let text = message.body, !text.isEmpty { Text(text)
                .font(Typo.body)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 16)
                .padding(.vertical, 11)
                .background(mine ? Palette.fieldSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 26, style: .continuous))
                .contextMenu { menu(message, mine: mine) }
            }
            Text(stampLine(message, mine: mine))
                .font(Typo.small)
                .foregroundStyle(Palette.faint)
        }
        .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
        .padding(mine ? .leading : .trailing, 44)
        .padding(.vertical, 4)
        .background(Palette.fill.opacity(flash == message.id ? 1 : 0), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .padding(.vertical, -4)
    }

    /// Vom Zitat zum Original, wenn es im geladenen Verlauf steht.
    private func jump(_ id: String, _ proxy: ScrollViewProxy) {
        guard messages.contains(where: { $0.id == id }) else { return }
        withAnimation(.schifta) { proxy.scrollTo(id, anchor: .center) }
        withAnimation(.soft) { flash = id }
        Task {
            try? await Task.sleep(nanoseconds: 1_400_000_000)
            if flash == id { withAnimation(.soft) { flash = nil } }
        }
    }

    private func startReply(_ message: ChatMessage) {
        Haptics.tap()
        withAnimation(.schifta) { reply = message }
        composerFocused = true
    }

    private func replyName(_ m: ChatMessage) -> String {
        if m.fromEmail?.lowercased() == myEmail { return T("Ich") }
        return m.fromName?.split(separator: " ").first.map(String.init) ?? person.displayName
    }

    /// Kurztext für das Zitat: Text, sonst was angehängt ist.
    private func quoteText(_ m: ChatMessage) -> String {
        if let t = m.body, !t.isEmpty { return t }
        if m.place != nil { return T("Standort") }
        guard let f = m.files?.items.first else { return "" }
        return f.isAudio ? T("Sprachnachricht") : f.name
    }

    /// Erste Sätze zum Antippen, passend zu dem, der schreibt: Auftraggeber fragen anderes als eine Kraft oder die Leitung.
    private var starters: [String] {
        switch state.lens {
        case .client: return [T("Guten Tag!"), T("Bitte ruf mich an."), T("Wann kommt ihr das nächste Mal?")]
        case .admin: return person.isRoom ? [T("Hallo 👋"), T("Danke für eure Arbeit!")] : [T("Hallo 👋"), T("Kannst du mich anrufen?"), T("Bist du schon da?"), T("Danke für deine Arbeit!")]
        default: return person.isRoom ? [T("Hallo 👋"), T("Bin gleich da."), T("Ich brauche Material.")] : [T("Hallo 👋"), T("Bin gleich da."), T("Ich brauche Material."), T("Kannst du mich anrufen?"), T("Wann ist meine nächste Schicht?")]
        }
    }

    /// Leerer Verlauf: Person mit Foto und ein paar Sätze zum Antippen.
    private var intro: some View {
        VStack(spacing: 14) {
            ChatFace(person: person, size: 88).padding(.top, 36)
            Text(person.displayName)
                .font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
            Text(person.isRoom ? T("Hier lesen alle mit, die bei %@ mitwirken.", person.displayName) : T("Schreib die erste Nachricht"))
                .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
            VStack(spacing: 10) {
                ForEach(starters, id: \.self) { phrase in
                    Button {
                        guard !sending else { return }
                        Haptics.sent()
                        post(text: phrase, files: [], place: nil)
                    } label: {
                        Text(phrase)
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 18).padding(.vertical, 12)
                            .background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.top, 10)
        }
        .frame(maxWidth: .infinity)
    }

    /// Plus links im Feld (Apple-Menü), Text, rechts Senden oder das Mikrofon. Antwort und Anhänge liegen darüber.
    private var composer: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let sick { sickCard(sick).transition(.move(edge: .bottom).combined(with: .opacity)) }
            if tooLong > 0 {
                Text(T("%d Zeichen zu viel", tooLong)).font(Typo.small).foregroundStyle(Palette.danger)
                    .padding(.horizontal, 16).padding(.vertical, 9).background(Palette.danger.opacity(0.1), in: Capsule())
            }
            if let editing {
                ChatReplyBar(name: T("Ich"), text: editing.body ?? "", title: T("Nachricht bearbeiten")) { stopEdit() }
            } else if let reply {
                ChatReplyBar(name: replyName(reply), text: quoteText(reply)) { withAnimation(.schifta) { self.reply = nil } }
            }
            if !files.isEmpty { ChatDraftTray(files: $files) }
            HStack(alignment: .bottom, spacing: 6) {
                if voice.on {
                    // Aufnahme läuft: links verwerfen, in der Mitte die Dauer, rechts senden.
                    Button {
                        Haptics.tap()
                        _ = voice.stop(keep: false)
                    } label: {
                        Image(systemName: "trash").font(.mark(16, .bold)).foregroundStyle(Palette.ink)
                            .frame(width: 40, height: 40).contentShape(Circle())
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(T("Aufnahme verwerfen"))
                    HStack(spacing: 10) {
                        VoiceRecDot()
                        Text(voiceClock(Double(voice.secs))).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                        Text(T("Aufnahme läuft")).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 6)
                    .frame(height: 40)
                    .accessibilityElement(children: .combine)
                } else {
                    // Beim Bearbeiten geht nur Text: das Plus ruht solange.
                    ChatPlusMenu(files: $files) { c in post(text: "", files: [], place: ["lat": c.latitude, "lng": c.longitude]) }
                        .opacity(editing == nil ? 1 : 0.3).allowsHitTesting(editing == nil)
                    TextField(T("Nachricht"), text: $draft, axis: .vertical)
                        .lineLimit(1...5)
                        .focused($composerFocused)
                        .font(Typo.body)
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 9)
                }
                if hasDraft || voice.on || sending {
                    SendKey(busy: sending, ready: voice.on || canSend, progress: files.isEmpty ? nil : progress) { e in if voice.on { sendVoice() } else { send(e) } }
                        .transition(.scale(scale: 0.5).combined(with: .opacity))
                } else {
                    // Nichts im Feld: statt Senden steht das Mikrofon da.
                    Button { record() } label: {
                        Image(systemName: "mic").font(.mark(19, .regular)).foregroundStyle(Palette.ink)
                            .frame(width: 40, height: 40).contentShape(Circle())
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(T("Sprachnachricht aufnehmen"))
                    .transition(.scale(scale: 0.5).combined(with: .opacity))
                }
            }
            .padding(5)
            // Nur Liquid Glass, keine graue Fläche mehr (Stefan, 02.01.2027). Vor iOS 26 feines Material, wie überall (`GlassSurface`).
            .modifier(GlassSurface(shape: RoundedRectangle(cornerRadius: 26, style: .continuous)))
        }
        .padding(.horizontal, Metrics.pagePadding)
        .padding(.vertical, 10)
        // Keine volle Fläche hinter angehängten Dateien (Stefan, 26.12.2026, 06:40): der Grund verblasst nach oben,
        // die Vorschau liegt frei über dem Chat.
        .background {
            LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper, location: 1)],
                           startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.9))
                .frame(height: 96).frame(maxHeight: .infinity, alignment: .bottom)
                .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
        }
        .animation(.schifta, value: hasDraft)
        .animation(.schifta, value: editing?.id)
        .animation(.schifta, value: sick)
        .animation(.schifta, value: voice.on)
        .animation(.schifta, value: sending)
    }

    /// Wer schreibt, dass er krank ist, meldet es mit einem Tipp richtig. Sonst passiert nichts, und niemand sonst sieht den Vorschlag.
    private func sickCard(_ s: ChatSick) -> some View {
        let days = [s.from, s.to].compactMap { Fmt.date(fromDayKey: $0) }.map { Calendar.current.isDateInToday($0) ? T("Heute") : Fmt.dayShort($0) }
        return HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 1) {
                Text(T("Krank melden?")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                Text(s.from == s.to ? days.first ?? "" : days.joined(separator: " – ")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 4)
            Button { reportSick(s) } label: {
                Group { if sickBusy { ProgressView().tint(Palette.ink) } else { Text(T("Melden")).font(.pt(15, .semibold)) } }
                    .foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 18).frame(minHeight: 40).background(Palette.smallKey, in: Capsule()).contentShape(Capsule())
            }
            .buttonStyle(PressStyle()).disabled(sickBusy)
            Button { Haptics.tap(); sick = nil } label: {
                Image(systemName: "xmark").font(.mark(12, .heavy)).foregroundStyle(Palette.soft).frame(width: 40, height: 40).contentShape(Circle())
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
        }
        .padding(.leading, 18).padding(.trailing, 8).padding(.vertical, 10)
        .cardGround(26)
    }

    private func reportSick(_ s: ChatSick) {
        guard !sickBusy else { return }
        sickBusy = true
        Task {
            do {
                _ = try await state.api.raw("POST", "api/absences", body: ["kind": "krank", "from": s.from, "to": s.to])
                Haptics.notify(.success)
                sick = nil
                state.notice = T("Krank gemeldet. Gute Besserung.")
            } catch { state.notice = state.handle(error) }
            sickBusy = false
        }
    }

    private func record() {
        Task { if let problem = await voice.start() { state.notice = problem } }
    }

    /// Aufnahme beenden und als Nachricht schicken.
    private func sendVoice() {
        guard let take = voice.stop(keep: true) else { return }
        voiceSecs[take.file.id] = take.secs
        post(text: "", files: [take.file], place: nil, voice: true)
    }

    private func load() async {
        do {
            let res: ChatThreadResponse = try await state.api.get("api/chat", query: ["with": person.email], cacheKey: cacheKey)
            let fresh = res.messages?.items ?? []
            if fresh != messages { messages = fresh }
            loaded = true
            failed = false
            let newest = fresh.last
            let hasUnread = person.isRoom
                ? newest != nil && newest?.id != readUpTo && newest?.fromEmail?.lowercased() != myEmail
                : fresh.contains { $0.toEmail?.lowercased() == myEmail && $0.readAt == nil }
            if hasUnread {
                readUpTo = newest?.id
                _ = try? await state.api.raw("PATCH", "api/chat", body: ["action": "read", "with": person.email])
                await state.refreshBadges()
            }
        } catch {
            if error is CancellationError { return }
            let why = state.handle(error)
            // Der Server hat geantwortet (zum Beispiel: nicht mehr im Team): dann seinen Satz zeigen, einmal.
            if !loaded, (error as? APIError)?.httpStatus != nil { state.notice = why }
            loaded = true
            // Nichts da und nichts gemerkt: ehrlich sagen, statt „Schreib die erste Nachricht" zu zeigen. Alle 8 Sekunden wird neu versucht.
            failed = messages.isEmpty
        }
    }

    private func send(_ effect: ChatEffect? = nil) {
        if let editing { saveEdit(editing); return }
        guard canSend else { return }
        Haptics.sent()
        post(text: trimmedDraft, files: files, place: nil, effect: effect)
    }

    /// Erst die Dateien hochladen, dann die Nachricht. Geht etwas schief, bleibt alles im Feld stehen.
    private func post(text: String, files list: [ChatDraftFile], place: [String: Any]?, voice spoken: Bool = false, effect: ChatEffect? = nil) {
        guard !sending else {
            // Gerade geht etwas raus: die Aufnahme wartet als Anhang im Feld, nichts geht verloren.
            if spoken { files.append(contentsOf: list) }
            // Der Standort wartet, bis die Nachricht davor raus ist.
            else if let place { Task { while sending { try? await Task.sleep(for: .milliseconds(200)) }; post(text: text, files: list, place: place) } }
            return
        }
        sending = true
        progress = 0
        // Das Feld ist sofort frei: was man währenddessen weiterschreibt, geht nicht mehr verloren.
        if !text.isEmpty {
            going = text
            if trimmedDraft == text { draft = "" }
        }
        Task {
            do {
                var ids: [String] = []
                for (i, f) in list.enumerated() {
                    let extra: [String: Any] = voiceSecs[f.id].map { ["secs": $0] } ?? [:]
                    let info = try await ChatFiles.upload(f, to: person.email, extra: extra, api: state.api) { p in progress = (Double(i) + p) / Double(list.count) }
                    ids.append(info.id)
                }
                var body: [String: Any] = ["toEmail": person.email, "body": text]
                if !ids.isEmpty { body["files"] = ids }
                if let place { body["place"] = place }
                if let effect { body["effect"] = effect.rawValue }
                // Die Antwort hängt an Text, Dateien und Sprachnachrichten, nicht am Standort.
                let quoted = place == nil ? reply?.id : nil
                if let quoted { body["replyTo"] = quoted }
                let res: ChatSendResponse = try await state.api.request("POST", "api/chat", body: body)
                going = nil
                if let message = res.message, !messages.contains(where: { $0.id == message.id }) {
                    messages.append(message)
                }
                if let hint = res.sick { sick = hint }
                Haptics.tap()
                if quoted != nil, reply?.id == quoted { withAnimation(.schifta) { reply = nil } }
                list.forEach { voiceSecs[$0.id] = nil }
                // Nur was raus ist, verschwindet; was sonst im Feld steht, bleibt.
                files.removeAll { list.contains($0) }
            } catch {
                // Der Text kommt zurück ins Feld, vor das, was inzwischen dazugekommen ist.
                going = nil
                if !text.isEmpty { draft = trimmedDraft.isEmpty ? text : text + "\n" + draft }
                // Eine Aufnahme geht nicht verloren: sie wartet als Anhang und lässt sich noch einmal senden.
                if spoken { list.forEach { f in if !files.contains(f) { files.append(f) } } }
                state.notice = state.handle(error)
            }
            sending = false
        }
    }
}

extension View {
    /// Vor dem Blockieren sagen, was es heißt.
    func blockDialog(_ person: Binding<ChatPerson?>) -> some View { modifier(BlockDialog(person: person)) }
}
private struct BlockDialog: ViewModifier {
    @EnvironmentObject private var state: AppState
    @Binding var person: ChatPerson?
    func body(content: Content) -> some View {
        content.confirmationDialog(T("%@ blockieren?", person?.displayName ?? ""), isPresented: Binding(get: { person != nil }, set: { if !$0 { person = nil } }), titleVisibility: .visible, presenting: person) { p in
            Button(T("Blockieren"), role: .destructive) { Task { if await ChatSafety.shared.post(state, ["action": "block", "email": p.email]) != nil { Haptics.notify(.success) } } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { _ in
            Text(T("Ihr könnt euch dann nicht mehr direkt schreiben, und in Gruppen siehst du die Nachrichten nicht. Einsätze und Freigaben kommen weiter an."))
        }
    }
}

/// Gesicht eines Gesprächs: Person, Objekt oder das Team als kleine Gruppe.
/// Wer mitschreibt, oben neben dem Namen: eine Person als runder Kreis, in Gruppen mehrere übereinander (Stefan, 01.01.2027, 14:01: „ganz wichtig").
private struct HeadFaces: View {
    let person: ChatPerson
    let me: String
    private var mates: [ChatMate] { (person.members ?? []).filter { $0.email.lowercased() != me } }
    /// Der Name hat Vorrang: ab vier Mitlesenden zwei Gesichter und die Zahl, sonst alle.
    private var shown: Int { mates.count > 3 ? 2 : 3 }
    var body: some View {
        if person.isRoom, mates.count > 1 {
            HStack(spacing: -14) {
                ForEach(Array(mates.prefix(shown).enumerated()), id: \.offset) { i, m in
                    Avatar(name: m.name ?? m.email, size: 32, email: m.email, opens: false, live: false)
                        .padding(2).background(Palette.surface, in: Circle()).zIndex(Double(4 - i))
                }
                if mates.count > shown {
                    Text(verbatim: "+\(mates.count - shown)").font(.fixed(13, .bold)).foregroundStyle(Palette.ink).offset(x: 4)
                        .frame(width: 32, height: 32).background(Color(light: 0xE9EBEE, dark: 0x2C3036), in: Circle()).padding(2).background(Palette.surface, in: Circle())
                }
            }
            .fixedSize()
        } else if person.isRoom { ChatFace(person: person, size: 36).frame(width: 36, height: 36) }
        else { Avatar(name: person.displayName, size: 36, email: person.email, opens: false).frame(width: 36, height: 36) }
    }
}

struct ChatFace: View {
    let person: ChatPerson
    var size: CGFloat = 48

    var body: some View {
        if !person.isRoom {
            Avatar(name: person.displayName, size: size, email: person.email)
        } else if let site = person.site {
            SitePhotoBadge(name: site, size: size)
        } else {
            TeamSwarm(people: person.members ?? [], size: size)
        }
    }
}

/// Wer in einer Gruppe mitliest: ein Mensch je Zeile. So hoch wie die Liste.
private struct RoomReaders: View {
    let people: [ChatMate]
    @State private var height: CGFloat = 300
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Wer liest mit?")).sheetTitle()
                VStack(spacing: 0) {
                    ForEach(people, id: \.self) { p in
                        HStack(spacing: 13) {
                            Avatar(name: p.name ?? "", size: 44, email: p.email)
                            Text(Who.shown(p.name ?? p.email, p.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 14).frame(minHeight: 60)
                    }
                }
                .padding(.vertical, 6).background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(min(640, height + 24))]).schiftaSheet()
    }
}

/// Eine Gruppe bekommt einen eigenen Namen, z. B. je Projekt (Stefan, 26.12.2026, 11:00). Leer heißt: wieder der Name des Objekts.
struct RoomNaming: ViewModifier {
    @EnvironmentObject private var state: AppState
    let room: ChatPerson
    @Binding var on: Bool
    @Binding var text: String
    let done: (String) -> Void
    func body(content: Content) -> some View {
        content.alert(T("Gruppe benennen"), isPresented: $on) {
            TextField(room.site ?? T("Name"), text: $text)
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Speichern")) {
                Task {
                    struct R: Decodable { var name: String? }
                    do {
                        let r: R = try await state.api.request("PATCH", "api/chat", body: ["action": "name", "with": room.email, "name": text])
                        Haptics.notify(.success); done(r.name ?? text)
                    } catch { state.notice = state.handle(error) }
                }
            }
        } message: { Text(room.site.map { T("Bisher: %@", $0) } ?? T("Der Name gilt für alle in der Gruppe.")) }
    }
}

/// Erste Zeile der Chat-Liste: Ansagen der Leitung, mit der Zahl der noch nicht bestätigten.
struct AnnouncementsRow: View {
    let data: AnnData

    var body: some View {
        // Ansagen stehen über allen Gesprächen und tragen als Einzige Farbe (Stefan, 26.12.2026, 12:40).
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Ansagen")).font(.pt(20, .heavy)).tracking(-0.4)
                Text(data.list.first(where: { $0.publishAt == nil })?.heading ?? T("Noch keine Ansage")).font(.pt(15, .medium)).opacity(0.88).lineLimit(2).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 8)
            if data.unread > 0 {
                Text(verbatim: "\(data.unread)").font(.fixed(15, .bold)).foregroundStyle(Palette.startGlyph)
                    .padding(.horizontal, 9).frame(minWidth: 28, minHeight: 28).background(Palette.calm, in: Capsule())
                    .accessibilityLabel(T("%d ungelesen", data.unread))
            }
        }
        .foregroundStyle(Palette.ink)
        .padding(18).padding(.trailing, 86).frame(maxWidth: .infinity, minHeight: 88, alignment: .leading)
        // Oben rechts angeschnitten wie die Zeichen aller anderen Karten (Stefan, 31.12.2026, 00:59; davor 26.12. ganz in der Karte).
        .background { SunkGround(radius: 26).cutMark(104, radius: 26) { SunkIcon(name: "sf:megaphone.fill", size: 104).rotationEffect(.degrees(-12)) } }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Roter Punkt, solange aufgenommen wird; blinkt ruhig, steht bei „Bewegung reduzieren" still.
struct VoiceRecDot: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dim = false
    var body: some View {
        StatusDot(color: Palette.danger, size: 10)
            .opacity(dim ? 0.25 : 1)
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.easeInOut(duration: 0.6).repeatForever(autoreverses: true)) { dim = true }
            }
            .accessibilityHidden(true)
    }
}

/// Kleine Marke an einer Nachricht, in der es um einen geänderten Einsatz geht (Stefan, 02.01.2027: „Terminänderung klein markiert
/// mit Hinweis"). Der Server setzt sie mit festen Regeln (`lib/chat-mark.ts`). Ein Tipp führt in den Plan; im Blatt steht sie nur da.
struct ChatPlanMark: View {
    @EnvironmentObject private var state: AppState
    var inSheet = false
    var body: some View {
        Button { Haptics.tap(); state.openPlan() } label: {
            HStack(spacing: 5) {
                Image(systemName: "calendar.badge.clock").font(.mark(12, .semibold))
                Text(T("Termin geändert")).font(.pt(14, .semibold)).lineLimit(1).fixedSize()
            }
            .foregroundStyle(TagTone.blue.ink)
            .padding(.horizontal, 10).frame(height: 24)
            .background(TagTone.blue.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
        .allowsHitTesting(!inSheet)
        .accessibilityLabel(T("Termin geändert")).accessibilityHint(inSheet ? "" : T("Öffnet den Plan"))
    }
}

/// „Neue Nachricht": an wen? Gruppen und Personen in einer Liste, ein Tipp öffnet das Gespräch. So hoch wie die Liste.
struct ChatPickSheet: View {
    let people: [ChatPerson]
    let pick: (ChatPerson) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(T("Neue Nachricht")).sheetTitle()
                if people.isEmpty {
                    Text(T("Noch niemand zum Schreiben")).font(Typo.body).foregroundStyle(Palette.soft)
                } else {
                    VStack(spacing: 0) {
                        ForEach(people) { p in
                            Button { Haptics.tap(); pick(p) } label: {
                                HStack(spacing: 13) {
                                    ChatFace(person: p, size: 44).frame(width: 44, height: 44).allowsHitTesting(false)
                                    Text(Who.shown(p.displayName, p.isRoom ? nil : p.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                    Spacer(minLength: 0)
                                }
                                .padding(.horizontal, 14).frame(minHeight: 60).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .padding(.vertical, 6).background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
    }
}
