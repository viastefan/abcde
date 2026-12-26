import SwiftUI

/// Eingang: Hinweise an mich. Lesen: `GET /api/notifications?box=inbox`,
/// ändern: `PATCH /api/notifications` (`read`, `archive`, `readAll`).
/// Wird in einen bestehenden Navigations-Stapel gesetzt.
struct InboxView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AppNotification] = []
    @State private var loaded = false

    private var unreadCount: Int { items.filter { $0.isUnread }.count }

    var body: some View {
        List {
            if loaded && items.isEmpty {
                EmptyState(symbol: "tray", title: T("Alles gelesen"), text: T("Neue Hinweise zu Schichten, Aufgaben und Nachrichten stehen hier."))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }
            if !items.isEmpty {
                PageHead(icon: "i3d-glocke", form: .chat, title: unreadCount == 0 ? T("Alles gelesen") : unreadCount == 1 ? T("1 neue Nachricht") : T("%d neue Nachrichten", unreadCount),
                        text: unreadCount == 0 ? T("Du bist auf dem neuesten Stand.") : T("Tippe darauf, dann geht es direkt dorthin."))
                    .listRowSeparator(.hidden).listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 4, leading: Metrics.pagePadding, bottom: 10, trailing: Metrics.pagePadding))
            }
            ForEach(items) { item in
                VStack(alignment: .leading, spacing: 12) {
                    if let head = dayHead(item) { SectionTitle(text: head).padding(.top, item.id == items.first?.id ? 0 : 16) }
                    row(item)
                }
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: Metrics.pagePadding, bottom: 6, trailing: Metrics.pagePadding))
                    .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                        Button {
                            change("archive", item)
                        } label: {
                            Label(T("Archivieren"), systemImage: "archivebox.fill")
                        }
                        .tint(Palette.primary)
                    }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .pageBackground()
        .pageTitle(T("Nachrichten"))
        .toolbar {
            if unreadCount > 0 {
                HeadItem(.topBarTrailing) {
                    Button { readAll() } label: { HeadIcon("envelope.open.fill") }
                        .accessibilityLabel(T("Alle gelesen"))
                }
            }
        }
        .refreshable { await load() }
        .task { await load() }
    }

    /// „Heute", „Gestern", „Früher" über der ersten Nachricht des jeweiligen Tages.
    private func dayHead(_ item: AppNotification) -> String? {
        func name(_ n: AppNotification) -> String {
            guard let d = ISODate.parse(n.createdAt ?? "") else { return T("Früher") }
            return Calendar.current.isDateInToday(d) ? T("Heute") : Calendar.current.isDateInYesterday(d) ? T("Gestern") : T("Früher")
        }
        guard let i = items.firstIndex(where: { $0.id == item.id }) else { return nil }
        let mine = name(item)
        return i == 0 || name(items[i - 1]) != mine ? mine : nil
    }

    /// Dieselben Zeichen wie im Web (InboxView.tsx).
    static func icon(_ kind: String?) -> String {
        let k = kind ?? ""
        if k.hasPrefix("chat") { return "chat" }
        if k == "invite" { return "team" }
        if ["assignment", "cover.assigned", "shift.request", "shift.decision"].contains(k) || k.hasPrefix("swap") || k.hasPrefix("plan") { return "kalender" }
        if k.hasPrefix("shift") || k.hasPrefix("time") || k.hasPrefix("correction") { return "uhr" }
        if k.hasPrefix("absence") { return "sanduhr" }
        if k.hasPrefix("material") || k == "handover.note" { return "objekte" }
        if k == "task.done" || k == "task.review" { return "aufgaben" }
        if k == "form.submitted" || k == "report" { return "dokumente" }
        if k == "inspection" { return "kontrolle" }
        if k.hasPrefix("geo") || k.hasPrefix("location") { return "rundgang" }
        if k == "wage.paid" { return "geld" }
        if k == "contract.deadline" || k == "wage.change" || k == "agreement" { return "vertrag" }
        if k == "device.due" { return "geraet" }
        if k == "game.reward" { return "pokal" }
        return "glocke"
    }

    @ViewBuilder
    private func row(_ item: AppNotification) -> some View {
        let card = Card(padding: 18) {
            HStack(alignment: .top, spacing: 14) {
                Image("i3d-" + Self.icon(item.kind)).resizable().scaledToFit().frame(width: 38, height: 38)
                VStack(alignment: .leading, spacing: 5) {
                    Text(item.title ?? "")
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                        .multilineTextAlignment(.leading)
                    if let body = item.body, !body.isEmpty {
                        Text(body)
                            .font(Typo.body)
                            .foregroundStyle(Palette.soft)
                            .multilineTextAlignment(.leading)
                    }
                    Text(Fmt.stamp(iso: item.createdAt))
                        .font(Typo.small)
                        .foregroundStyle(Palette.faint)
                }
                Spacer(minLength: 0)
                if item.isUnread { StatusDot(color: Palette.link, size: 10).padding(.top, 7).accessibilityLabel(T("Ungelesen")) }
            }
        }
        .contextMenu {
            if item.isUnread {
                Button {
                    change("read", item)
                } label: {
                    Label(T("Als gelesen markieren"), systemImage: "checkmark")
                }
            }
            Button {
                change("archive", item)
            } label: {
                Label(T("Archivieren"), systemImage: "archivebox")
            }
        }

        // Antippen heißt gelesen und führt dorthin, wo es weitergeht (NoteRouting.swift).
        Button {
            if item.isUnread { change("read", item) }
            state.open(item)
        } label: {
            card
        }
        .buttonStyle(PressStyle())
    }

    private func load() async {
        if !loaded, let cached = state.api.cached(NotificationsResponse.self, key: "inbox") {
            items = cached.notifications?.items ?? []
        }
        do {
            let res: NotificationsResponse = try await state.api.get("api/notifications", query: ["box": "inbox", "limit": "200"], cacheKey: "inbox")
            let fresh = res.notifications?.items ?? []
            if fresh != items { items = fresh }
            state.inboxUnread = res.unread ?? 0
        } catch {
            if items.isEmpty { state.notice = state.handle(error) } else { state.handle(error) }
        }
        loaded = true
    }

    private func change(_ action: String, _ item: AppNotification) {
        // Sofort zeigen, dann den Server fragen; bei Fehler frisch laden.
        if action == "archive" {
            withAnimation(.schifta) { items.removeAll { $0.id == item.id } }
        } else if let index = items.firstIndex(where: { $0.id == item.id }) {
            items[index].readAt = "gelesen"
        }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": action, "id": item.id])
                state.inboxUnread = res.unread ?? state.inboxUnread
            } catch {
                state.notice = state.handle(error)
                await load()
            }
        }
    }

    private func readAll() {
        for index in items.indices where items[index].readAt == nil {
            items[index].readAt = "gelesen"
        }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": "readAll"])
                state.inboxUnread = res.unread ?? 0
            } catch {
                state.notice = state.handle(error)
                await load()
            }
        }
    }
}
