import SwiftUI
import UIKit

/// Personen, die jemand für sich ausgeblendet hat (nur auf diesem Gerät).
enum HiddenPeople {
    private static let key = "schifta.ausgeblendet"

    static func load() -> Set<String> {
        Set(UserDefaults.standard.stringArray(forKey: key) ?? [])
    }

    static func save(_ value: Set<String>) {
        UserDefaults.standard.set(Array(value).sorted(), forKey: key)
    }
}

/// Team-Chat: eine Zeile je Person. Daten: `GET /api/chat`.
struct ChatListView: View {
    /// Umschalter der Team-Seite, sitzt unter der Kopfleiste.
    var top: AnyView? = nil
    @EnvironmentObject private var state: AppState
    @State private var conversations: [ChatConversation] = []
    @State private var loaded = false
    @State private var hidden: Set<String> = HiddenPeople.load()

    private var visible: [ChatConversation] { conversations.filter { !hidden.contains($0.id) } }
    private var hiddenList: [ChatConversation] { conversations.filter { hidden.contains($0.id) } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if loaded && conversations.isEmpty {
                        EmptyState(
                            symbol: "bubble.left.and.bubble.right",
                            title: T("Noch niemand zum Schreiben"),
                            text: T("Der Chat verbindet dich mit den Menschen in deiner Firma.")
                        )
                    }
                    if visible.contains(where: \.person.isRoom) { SectionTitle(text: T("Gruppen")) }
                    ForEach(visible.sorted { $0.person.isRoom && !$1.person.isRoom }) { convo in
                        if !convo.person.isRoom, convo.id == visible.first(where: { !$0.person.isRoom })?.id, visible.contains(where: \.person.isRoom) {
                            SectionTitle(text: T("Direkt")).padding(.top, 16)
                        }
                        NavigationLink {
                            ChatThreadView(person: convo.person, onHide: convo.person.isRoom ? nil : { hide(convo.person) })
                        } label: {
                            ConversationCard(convo: convo, myEmail: state.me?.email.lowercased() ?? "")
                        }
                        .buttonStyle(PressStyle())
                        .contextMenu {
                            Button(role: .destructive) {
                                hide(convo.person)
                            } label: {
                                Label(T("Person ausblenden"), systemImage: "eye.slash")
                            }
                        }
                    }
                    if !hiddenList.isEmpty {
                        SectionTitle(text: T("Ausgeblendet"))
                            .padding(.top, 16)
                        ForEach(hiddenList) { convo in
                            Card(padding: 18) {
                                HStack(spacing: 14) {
                                    Avatar(name: convo.person.displayName, email: convo.person.email)
                                    Text(convo.person.displayName)
                                        .font(Typo.strong)
                                        .foregroundStyle(Palette.soft)
                                    Spacer(minLength: 8)
                                    Button(T("Einblenden")) {
                                        hidden.remove(convo.id)
                                        HiddenPeople.save(hidden)
                                    }
                                    .font(Typo.small.weight(.semibold))
                                    .foregroundStyle(Palette.primary)
                                }
                            }
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
            }
            .safeAreaInset(edge: .top, spacing: 0) { if let top { top } }
            .avenPullAtEnd()
            .pageBackground()
            .pageTitle(T("Chat"))
            .toolbar { MenuToolbar(); PlusToolbar() }
            .refreshable { await load() }
            .task { await load() }
        }
    }

    private func hide(_ person: ChatPerson) {
        hidden.insert(person.id)
        HiddenPeople.save(hidden)
    }

    private func load() async {
        if !loaded, let cached = state.api.cached(ChatOverview.self, key: "chat") {
            conversations = cached.conversations?.items ?? []
        }
        do {
            let res: ChatOverview = try await state.api.get("api/chat", cacheKey: "chat")
            let fresh = res.conversations?.items ?? []
            if fresh != conversations { conversations = fresh }
            state.chatUnread = fresh.filter { !hidden.contains($0.id) }.reduce(0) { $0 + ($1.unread ?? 0) }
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

    var body: some View {
        Card(padding: 18) {
            HStack(spacing: 14) {
                ChatFace(person: convo.person, size: 48)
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
                    StatusDot(color: Palette.sun, size: 12)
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
/// Eine fremde Nachricht lässt sich melden (langes Drücken).
struct ChatThreadView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    let person: ChatPerson
    var onHide: (() -> Void)? = nil

    @State private var messages: [ChatMessage] = []
    @State private var loaded = false
    @State private var draft = ""
    @State private var sending = false
    @State private var files: [ChatDraftFile] = []
    /// Fortschritt beim Hochladen, 0 bis 1.
    @State private var progress: Double = 0
    @State private var showMailFallback = false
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
                    if loaded && messages.isEmpty {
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
        .safeAreaInset(edge: .bottom) { composer }
        .navigationTitle(person.displayName)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let onHide {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button(role: .destructive) {
                            onHide()
                            dismiss()
                        } label: {
                            Label(T("Person ausblenden"), systemImage: "eye.slash")
                        }
                    } label: {
                        HeadIcon("ellipsis")
                    }
                    .accessibilityLabel(T("Mehr"))
                }
            }
        }
        .alert(T("Nachricht melden"), isPresented: $showMailFallback) {
            Button(T("Adresse kopieren")) { UIPasteboard.general.string = AppConfig.supportEmail }
            Button(T("Schließen"), role: .cancel) {}
        } message: {
            Text(T("Auf diesem Gerät ist kein Mail-Programm eingerichtet. Schreib uns bitte an %@.", AppConfig.supportEmail))
        }
        .onChange(of: state.livePulse) { _, _ in Task { await load() } }
        .task {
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

    private func bubble(_ message: ChatMessage) -> some View {
        let mine = message.fromEmail?.lowercased() == myEmail
        return VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
            if person.isRoom, !mine {
                HStack(spacing: 8) {
                    Avatar(name: message.fromName ?? "", size: 24, email: message.fromEmail)
                    Text(message.fromName?.split(separator: " ").first.map(String.init) ?? "").font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                }
            }
            if let list = message.files?.items, !list.isEmpty { ChatFileList(files: list, mine: mine) }
            if let place = message.place { ChatPlaceCard(place: place, name: message.fromName ?? T("Standort")) }
            if let text = message.body, !text.isEmpty { Text(text)
                .font(Typo.body)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, 16)
                .padding(.vertical, 11)
                .background(mine ? Palette.fieldSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                .contextMenu {
                    Button {
                        UIPasteboard.general.string = message.body ?? ""
                    } label: {
                        Label(T("Kopieren"), systemImage: "doc.on.doc")
                    }
                    if !mine {
                        Button(role: .destructive) {
                            report(message)
                        } label: {
                            Label(T("Nachricht melden"), systemImage: "exclamationmark.bubble")
                        }
                    }
                }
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
                            .background(Palette.surface, in: Capsule())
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
                        .frame(width: 40, height: 40).background(Palette.ink, in: Circle())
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

    /// Melden: Es gibt dafür keine API-Route. Darum öffnet sich eine
    /// vorbereitete Mail an die Adresse aus dem Impressum.
    private func report(_ message: ChatMessage) {
        let lines = [
            T("Ich melde diese Nachricht aus dem Team-Chat:"),
            "",
            T("Von: %@", message.fromName ?? person.displayName),
            T("Zeit: %@", message.createdAt ?? ""),
            T("Kennung: %@", message.id),
            T("Text: %@", message.body ?? ""),
            "",
            T("Grund der Meldung:"),
            "",
        ]
        var components = URLComponents()
        components.scheme = "mailto"
        components.path = AppConfig.supportEmail
        components.queryItems = [
            URLQueryItem(name: "subject", value: T("Schifta: Nachricht melden")),
            URLQueryItem(name: "body", value: lines.joined(separator: "\n")),
        ]
        guard let url = components.url else {
            showMailFallback = true
            return
        }
        openURL(url) { accepted in
            if !accepted { showMailFallback = true }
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
            let faces = Array((person.members ?? []).prefix(3))
            let s = size * 0.58
            let spots: [CGPoint] = [CGPoint(x: 0.29, y: 0.29), CGPoint(x: 0.71, y: 0.41), CGPoint(x: 0.42, y: 0.71)]
            ZStack {
                ForEach(Array(faces.enumerated()), id: \.offset) { i, m in
                    Avatar(name: m.name ?? m.email, size: s, email: m.email)
                        .overlay(Circle().strokeBorder(Palette.surface, lineWidth: 2))
                        .position(x: spots[i].x * size, y: spots[i].y * size)
                }
            }
            .frame(width: size, height: size)
        }
    }
}
