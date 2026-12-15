import SwiftUI

/// Eingang: Hinweise an mich. Lesen: `GET /api/notifications?box=inbox`,
/// ändern: `PATCH /api/notifications` (`read`, `archive`, `readAll`).
/// Wird in einen bestehenden Navigations-Stapel gesetzt.
struct InboxView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AppNotification] = []
    @State private var loaded = false
    @State private var shift: ShiftTarget?
    @State private var area: InboxArea?

    private var unreadCount: Int { items.filter { $0.isUnread }.count }

    var body: some View {
        List {
            if loaded && items.isEmpty {
                EmptyState(symbol: "tray", title: T("Alles gelesen"), text: T("Neue Hinweise zu Schichten, Aufgaben und Nachrichten stehen hier."))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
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
        .sheet(item: $area) { a in
            NavigationStack {
                Group {
                    switch a {
                    case .autopilot: WebAreaView(title: T("Ausfall und Planung"), section: "assign")
                    case .rooms, .service: ObjectsWithDue()
                    }
                }
            }
            .presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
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
        if k == "chat.message" { return "chat" }
        if k == "invite" { return "team" }
        if ["assignment", "cover.assigned", "shift.request", "shift.decision"].contains(k) || k.hasPrefix("swap") || k.hasPrefix("plan") { return "kalender" }
        if k.hasPrefix("shift") || k.hasPrefix("time") || k.hasPrefix("correction") { return "uhr" }
        if k.hasPrefix("absence") { return "sanduhr" }
        if k.hasPrefix("material") || k == "handover.note" { return "objekte" }
        if k == "form.submitted" || k == "report" { return "dokumente" }
        if k == "inspection" { return "kontrolle" }
        if k.hasPrefix("geo") || k.hasPrefix("location") { return "rundgang" }
        if k == "contract.deadline" { return "vertrag" }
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
                if item.isUnread { StatusDot(color: Palette.live, size: 10).padding(.top, 7).accessibilityLabel(T("Ungelesen")) }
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

        if item.isUnread || item.ref?.id != nil || item.kind == "chat.message" {
            // Antippen heißt gelesen; mit Verweis öffnet es den Einsatz.
            Button {
                if item.isUnread { change("read", item) }
                if item.ref?.type == "shift", let id = item.ref?.id { openShift(id, item.ref?.email) }
                else if item.kind == "chat.message" { state.openChat() }
                else if let a = InboxArea(item.ref?.type) { area = a }
            } label: {
                card
            }
            .buttonStyle(PressStyle())
            .accessibilityHint(T("Als gelesen markieren"))
        } else {
            card
        }
    }

    /// Nachrichten, die in einen Bereich führen: Umplanung, Räume, wieder fällige Reinigungen.
    enum InboxArea: String, Identifiable {
        case autopilot, rooms, service
        var id: String { rawValue }
        init?(_ type: String?) { guard let type, let a = InboxArea(rawValue: type) else { return nil }; self = a }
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
