import SwiftUI
import UIKit

/// Team-Chat: eine Zeile je Person. Daten: `GET /api/chat`.
struct ChatListView: View {
    /// Auf der Team-Seite: Kopf, Titel und Umschalter kommen von dort.
    var embedded = false
    @EnvironmentObject private var state: AppState
    @State private var conversations: [ChatConversation] = []
    @State private var loaded = false
    @ObservedObject private var safety = ChatSafety.shared
    @State private var askBlock: ChatPerson?

    private var visible: [ChatConversation] { conversations.filter { !safety.isBlocked($0.person.email) } }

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
                    if loaded && conversations.isEmpty {
                        EmptyState(
                            symbol: "bubble.left.and.bubble.right",
                            title: T("Noch niemand zum Schreiben"),
                            text: T("Der Chat verbindet dich mit den Menschen in deiner Firma.")
                        )
                    }
                    // Beim Laden nie eine leere Seite: ruhige Platzhalter statt schwarzer Fläche.
                    if !loaded && conversations.isEmpty { SkeletonCards(count: 5, height: 84) }
                    ChatReportsSection()
                    if visible.contains(where: \.person.isRoom) { SectionTitle(text: T("Gruppen")) }
                    ForEach(visible.sorted { $0.person.isRoom && !$1.person.isRoom }) { convo in
                        if !convo.person.isRoom, convo.id == visible.first(where: { !$0.person.isRoom })?.id, visible.contains(where: \.person.isRoom) {
                            SectionTitle(text: T("Direkt")).padding(.top, 16)
                        }
                        NavigationLink {
                            ChatThreadView(person: convo.person)
                        } label: {
                            ConversationCard(convo: convo, myEmail: state.me?.email.lowercased() ?? "")
                        }
                        .buttonStyle(PressStyle())
                        .contextMenu {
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
                                        .font(Typo.small.weight(.semibold)).foregroundStyle(Palette.link)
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
    }

    private func load() async {
        await safety.load(state)
        if !loaded, let cached = state.api.cached(ChatOverview.self, key: "chat") {
            conversations = cached.conversations?.items ?? []
        }
        do {
            let res: ChatOverview = try await state.api.get("api/chat", cacheKey: "chat")
            let fresh = res.conversations?.items ?? []
            if fresh != conversations { conversations = fresh }
            state.chatUnread = fresh.reduce(0) { $0 + ($1.unread ?? 0) }
        } catch {
            if conversations.isEmpty { state.notice = state.handle(error) } else { state.handle(error) }
        }
        loaded = true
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
        if last.fromEmail?.lowercased() == myEmail { return T("Du: %@", body) }
        if convo.person.isRoom, let n = last.fromName?.split(separator: " ").first { return "\(n): \(body)" }
        return body
    }

    /// Ungelesen: blau, bei Objekt-Chats in der gewählten Objektfarbe.
    private var dotColor: Color {
        if let site = convo.person.site, !site.isEmpty { return SiteIconStore.shared.color(for: site) }
        return Color(hex: 0x2F7DE1)
    }

    var body: some View {
        Card(padding: 18) {
            HStack(spacing: 14) {
                ChatFace(person: convo.person, size: 60)
                VStack(alignment: .leading, spacing: 3) {
                    Text(convo.person.displayName)
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                    Text(preview)
                        .font(Typo.small)
                        .foregroundStyle(Palette.soft)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                if (convo.unread ?? 0) > 0 {
                    StatusDot(color: dotColor, size: 12)
                        .accessibilityLabel(T("%d ungelesen", convo.unread ?? 0))
                }
            }
        }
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
    @State private var draft = ""
    @State private var sending = false
    @State private var files: [ChatDraftFile] = []
    /// Fortschritt beim Hochladen, 0 bis 1.
    @State private var progress: Double = 0
    @State private var reporting: ChatMessage?
    @State private var askBlock: ChatPerson?
    /// Letzte Gruppen-Nachricht, die schon als gelesen gemeldet ist.
    @State private var readUpTo: String?
    @FocusState private var composerFocused: Bool

    private var myEmail: String { state.me?.email.lowercased() ?? "" }
    private var cacheKey: String { "chat-" + person.id }
    private var canSend: Bool { !trimmedDraft.isEmpty || !files.isEmpty }
    private var trimmedDraft: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if loaded && messages.isEmpty && !blocked && safety.rules {
                        intro
                    }
                    ForEach(messages) { message in
                        bubble(message)
                            .id(message.id)
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.vertical, 12)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: messages.last?.id) { _, last in
                guard let last else { return }
                withAnimation(.schifta) { proxy.scrollTo(last, anchor: .bottom) }
            }
        }
        .pageBackground()
        .safeAreaInset(edge: .bottom) { foot }
        .navigationTitle(person.displayName)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { state.hideSearch = true }
        .onDisappear { state.hideSearch = false }
        .toolbar {
            if !person.isRoom, !blocked {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button(role: .destructive) { askBlock = person } label: { Label(T("Person blockieren"), systemImage: "hand.raised") }
                    } label: {
                        HeadIcon("ellipsis")
                    }
                    .accessibilityLabel(T("Mehr"))
                }
            }
        }
        .blockDialog($askBlock)
        .sheet(item: $reporting, onDismiss: { Task { await load() } }) { m in
            ChatReportSheet(message: m, with: person.email, name: m.fromName ?? person.displayName).presentationDetents(Metrics.tall).schiftaSheet()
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

    private var blocked: Bool { !person.isRoom && safety.isBlocked(person.email) }

    /// Unten steht das Feld, vor der ersten Nachricht die Chat-Regeln, bei Blockierten der Weg zurück.
    @ViewBuilder private var foot: some View {
        if blocked { ChatBlockedBar(person: person).padding(.horizontal, Metrics.pagePadding).padding(.vertical, 10).background(Palette.paper) }
        else if !safety.rules { ChatRulesCard().padding(.horizontal, Metrics.pagePadding).padding(.vertical, 10).background(Palette.paper) }
        else { composer }
    }

    /// Kopieren und Melden, an Text, Bildern und Standort gleich.
    @ViewBuilder private func menu(_ message: ChatMessage, mine: Bool) -> some View {
        if let t = message.body, !t.isEmpty {
            Button { UIPasteboard.general.string = t } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
        }
        if !mine {
            Button(role: .destructive) { reporting = message } label: { Label(T("Nachricht melden"), systemImage: "exclamationmark.bubble") }
        }
    }

    private func bubble(_ message: ChatMessage) -> some View {
        let mine = message.fromEmail?.lowercased() == myEmail
        return VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
            if person.isRoom, !mine {
                HStack(spacing: 8) {
                    Avatar(name: message.fromName ?? "", size: 24, email: message.fromEmail)
                    Text(message.fromName?.split(separator: " ").first.map(String.init) ?? "").font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                }
            }
            if let list = message.files?.items, !list.isEmpty { ChatFileList(files: list, mine: mine).contextMenu { menu(message, mine: mine) } }
            if let place = message.place { ChatPlaceCard(place: place, name: message.fromName ?? T("Standort")).contextMenu { menu(message, mine: mine) } }
            if message.removedAt != nil { Text(T("Nachricht entfernt")).font(Typo.body).foregroundStyle(Palette.faint).padding(.horizontal, 16).padding(.vertical, 11).background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous)) }
            if let text = message.body, !text.isEmpty { Text(text)
                .font(Typo.body)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 16)
                .padding(.vertical, 11)
                .background(mine ? Palette.fieldSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                .contextMenu { menu(message, mine: mine) }
            }
            Text(Fmt.stamp(iso: message.createdAt))
                .font(Typo.small)
                .foregroundStyle(Palette.faint)
        }
        .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
        .padding(mine ? .leading : .trailing, 44)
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
                ForEach([T("Hallo 👋"), T("Bin gleich da."), T("Ich brauche Material."), T("Kannst du mich anrufen?"), T("Wann ist meine nächste Schicht?")], id: \.self) { phrase in
                    Button {
                        draft = phrase
                        send()
                    } label: {
                        Text(phrase)
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 18).padding(.vertical, 12)
                            .background(Palette.surface, in: Capsule()).environment(\.onCard, true)
                            .overlay(Capsule().stroke(Palette.fill, lineWidth: 1.5))
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.top, 10)
        }
        .frame(maxWidth: .infinity)
    }

    /// Plus links im Feld (Apple-Menü), Text, Senden rechts. Anhänge liegen darüber.
    private var composer: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !files.isEmpty { ChatDraftTray(files: $files) }
            HStack(alignment: .bottom, spacing: 6) {
                ChatPlusMenu(files: $files) { c in post(text: "", files: [], place: ["lat": c.latitude, "lng": c.longitude]) }
                TextField(T("Nachricht"), text: $draft, axis: .vertical)
                    .lineLimit(1...5)
                    .focused($composerFocused)
                    .font(Typo.body)
                    .foregroundStyle(Palette.ink)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 9)
                if canSend {
                    Button { send() } label: {
                        Group {
                            if sending { ProgressView(value: files.isEmpty ? nil : progress).progressViewStyle(.circular).tint(Palette.startGlyph) }
                            else { Image(systemName: "arrow.up").font(.mark(17, .heavy)).foregroundStyle(Palette.startGlyph) }
                        }
                        .frame(width: 40, height: 40).background(Palette.action, in: Circle())
                    }
                    .buttonStyle(PressStyle())
                    .disabled(sending)
                    .accessibilityLabel(T("Senden"))
                    .transition(.scale(scale: 0.5).combined(with: .opacity))
                }
            }
            .padding(6)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
        }
        .padding(.horizontal, Metrics.pagePadding)
        .padding(.vertical, 10)
        .background(Palette.paper)
        .animation(.schifta, value: canSend)
    }

    private func load() async {
        do {
            let res: ChatThreadResponse = try await state.api.get("api/chat", query: ["with": person.email], cacheKey: cacheKey)
            let fresh = res.messages?.items ?? []
            if fresh != messages { messages = fresh }
            loaded = true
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
            if !loaded {
                loaded = true
                state.notice = state.handle(error)
            } else {
                state.handle(error)
            }
        }
    }

    private func send() {
        guard canSend else { return }
        post(text: trimmedDraft, files: files, place: nil)
    }

    /// Erst die Dateien hochladen, dann die Nachricht. Geht etwas schief, bleibt alles im Feld stehen.
    private func post(text: String, files list: [ChatDraftFile], place: [String: Any]?) {
        guard !sending else { return }
        sending = true
        progress = 0
        Task {
            do {
                var ids: [String] = []
                for (i, f) in list.enumerated() {
                    let info = try await ChatFiles.upload(f, to: person.email, api: state.api) { p in progress = (Double(i) + p) / Double(list.count) }
                    ids.append(info.id)
                }
                var body: [String: Any] = ["toEmail": person.email, "body": text]
                if !ids.isEmpty { body["files"] = ids }
                if let place { body["place"] = place }
                let res: ChatSendResponse = try await state.api.request("POST", "api/chat", body: body)
                if let message = res.message, !messages.contains(where: { $0.id == message.id }) {
                    messages.append(message)
                }
                Haptics.tap()
                if place == nil {
                    draft = ""
                    files = []
                }
            } catch {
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
