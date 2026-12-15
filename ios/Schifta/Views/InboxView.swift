import SwiftUI

/// Eingang: Hinweise an mich. Lesen: `GET /api/notifications?box=inbox`,
/// ändern: `PATCH /api/notifications` (`read`, `archive`, `readAll`).
/// Wird in einen bestehenden Navigations-Stapel gesetzt.
struct InboxView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AppNotification] = []
    @State private var loaded = false
    @State private var shift: ShiftTarget?

    private var unreadCount: Int { items.filter { $0.isUnread }.count }

    var body: some View {
        List {
            if loaded && items.isEmpty {
                EmptyState(symbol: "tray", title: T("Alles gelesen"), text: T("Neue Hinweise zu Schichten, Aufgaben und Nachrichten stehen hier."))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }
            ForEach(items) { item in
                row(item)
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
        .pageTitle(T("Eingang"))
        .toolbar {
            if unreadCount > 0 {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(T("Alle gelesen")) { readAll() }
                        .font(Typo.small.weight(.semibold))
                        .foregroundStyle(Palette.ink)
                }
            }
        }
        .refreshable { await load() }
        .task { await load() }
        .sheet(item: $shift) { ShiftDetailSheet(target: $0) }
    }

    @ViewBuilder
    private func row(_ item: AppNotification) -> some View {
        let card = Card(padding: 18) {
            HStack(alignment: .top, spacing: 12) {
                if item.isUnread {
                    StatusDot(color: Palette.sun, size: 11)
                        .padding(.top, 6)
                        .accessibilityLabel(T("Ungelesen"))
                }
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

        if item.isUnread || item.ref?.id != nil {
            // Antippen heißt gelesen; mit Verweis öffnet es den Einsatz.
            Button {
                if item.isUnread { change("read", item) }
                if item.ref?.type == "shift", let id = item.ref?.id { openShift(id, item.ref?.email) }
            } label: {
                card
            }
            .buttonStyle(PressStyle())
            .accessibilityHint(T("Als gelesen markieren"))
        } else {
            card
        }
    }

    private func openShift(_ id: String, _ email: String?) {
        Task {
            var q = ["id": id]
            if let email { q["email"] = email }
            do {
                let info: ShiftInfo = try await state.api.get("api/schedule/detail", query: q)
                if let e = info.entry { shift = .entry(e) }
            } catch { state.notice = state.handle(error) }
        }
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
