import SwiftUI

// MARK: - Nächste Schichten (Mitarbeit, ganz oben im Dashboard)

/// Das Wichtigste für Mitarbeitende: wann und wo die nächsten Einsätze sind –
/// mit Uhrzeit, Objekt, Adresse und Route. Heute steht hervorgehoben oben.
struct UpcomingShiftsCard: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL

    @State private var detail: ShiftTarget?

    /// Heute: was noch ansteht. Ist heute nichts mehr, nur die nächste Schicht.
    private var upcoming: [ScheduleEntry] {
        let today = Fmt.dayKey(Date())
        let nowText = Fmt.time(Date())
        let sorted = state.schedule
            .filter { ($0.date ?? "") >= today }
            .sorted { ($0.date ?? "", $0.startTime ?? "") < ($1.date ?? "", $1.startTime ?? "") }
        let todays = sorted.filter { $0.date == today && (($0.endTime ?? "").isEmpty || ($0.endTime ?? "") > nowText) }
        if !todays.isEmpty { return Array(todays.prefix(2)) }
        return Array(sorted.filter { $0.date != today }.prefix(1))
    }

    private func site(for entry: ScheduleEntry) -> JobSite? {
        let name = (entry.label ?? entry.title ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        guard !name.isEmpty else { return nil }
        return state.sites.first { $0.name.lowercased() == name }
    }

    private func dayText(_ key: String?) -> String {
        guard let key, let date = Fmt.date(fromDayKey: key) else { return "" }
        if key == Fmt.dayKey(Date()) { return T("Heute") }
        if key == Fmt.dayKey(Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()) { return T("Morgen") }
        return Fmt.dayShort(date)
    }

    private func route(_ site: JobSite) {
        var comps = URLComponents(string: "https://maps.apple.com/")
        if let lat = site.lat, let lng = site.lng {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: "\(lat),\(lng)"), URLQueryItem(name: "dirflg", value: "d")]
        } else if let line = site.addressLine {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: line), URLQueryItem(name: "dirflg", value: "d")]
        }
        if let url = comps?.url { openURL(url) }
    }

    var body: some View {
        if state.activeShift == nil { list }
    }

    private var list: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(upcoming.first?.date == Fmt.dayKey(Date()) ? T("Heute geplant") : T("Nächste Schicht"))
                    .font(.system(size: 24, weight: .heavy)).tracking(-0.6)
                    .foregroundStyle(Palette.ink)
                Spacer()
                Button { state.selectedTab = 2 } label: {
                    Text(T("Plan")).font(Typo.strong).foregroundStyle(Palette.soft)
                }
            }
            if upcoming.isEmpty {
                Card(padding: 18) {
                    Text(T("Noch keine Schicht eingeplant. Sobald die Leitung dich einplant, steht sie hier."))
                        .font(Typo.body).foregroundStyle(Palette.soft)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            ForEach(Array(upcoming.prefix(4).enumerated()), id: \.element.id) { index, entry in
                let site = site(for: entry)
                Button { detail = .entry(entry) } label: {
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(dayText(entry.date))
                                .font(.system(size: 13, weight: .heavy)).textCase(.uppercase)
                                .foregroundStyle(index == 0 ? Palette.live : Palette.faint)
                            Spacer()
                            Text(entry.timeRange)
                                .font(.system(size: 20, weight: .heavy)).monospacedDigit()
                                .foregroundStyle(Palette.ink)
                        }
                        Text(entry.label ?? entry.title ?? T("Einsatz"))
                            .font(.system(size: 22, weight: .bold)).tracking(-0.4)
                            .foregroundStyle(Palette.ink)
                        if let line = site?.addressLine, !line.isEmpty {
                            Label(line, systemImage: "mappin.and.ellipse")
                                .font(Typo.body).foregroundStyle(Palette.soft)
                        }
                        if let note = entry.note, !note.isEmpty {
                            Text(note).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(3)
                        }
                        if let site, site.addressLine != nil || site.lat != nil {
                            Button { route(site) } label: {
                                Label(T("Route"), systemImage: "arrow.triangle.turn.up.right.diamond.fill")
                                    .font(Typo.strong).foregroundStyle(Palette.ink)
                                    .padding(.horizontal, 14).padding(.vertical, 9)
                                    .background(Palette.fill, in: Capsule())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                }
                .buttonStyle(PressStyle())
            }
        }
        .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
    }
}

// MARK: - Wichtige Nachrichten (kleine Streifen wie ein Newsletter)

struct NewsStrip: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AppNotification] = []
    @State private var hidden: Set<String> = []

    private var visible: [AppNotification] { items.filter { !hidden.contains($0.id) }.prefix(2).map { $0 } }

    var body: some View {
        VStack(spacing: 10) {
            if state.chatUnread > 0 {
                Button { state.selectedTab = state.lens == .admin ? 3 : 3 } label: {
                    row(symbol: "bubble.left.and.bubble.right.fill",
                        title: state.chatUnread == 1 ? T("1 neue Chat-Nachricht") : T("%d neue Chat-Nachrichten", state.chatUnread),
                        text: nil, dismiss: nil)
                }
                .buttonStyle(PressStyle())
            }
            ForEach(visible) { item in
                Button { state.homeRoute = .inbox } label: {
                    row(symbol: "bell.fill", title: item.title ?? T("Nachricht"), text: item.body) { dismiss(item) }
                }
                .buttonStyle(PressStyle())
            }
        }
        .task { await load() }
        .onChange(of: state.inboxUnread) { _, _ in Task { await load() } }
    }

    private func row(symbol: String, title: String, text: String?, dismiss: (() -> Void)?) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .bold)).foregroundStyle(.white)
                .frame(width: 34, height: 34)
                .background(Palette.live, in: Circle())
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                if let text, !text.isEmpty {
                    Text(text).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
            }
            Spacer(minLength: 0)
            if let dismiss {
                Button(action: dismiss) {
                    Image(systemName: "xmark").font(.system(size: 12, weight: .bold)).foregroundStyle(Palette.faint)
                        .frame(width: 30, height: 30).contentShape(Rectangle())
                }
            } else {
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.faint)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Palette.live.opacity(0.25), lineWidth: 1))
    }

    private func dismiss(_ item: AppNotification) {
        withAnimation(.schifta) { _ = hidden.insert(item.id) }
        Task { let _: OKResponse? = try? await state.api.request("PATCH", "api/notifications", body: ["action": "seen", "id": item.id]) }
    }

    private func load() async {
        if let res: NotificationsResponse = try? await state.api.get("api/notifications", query: ["box": "inbox", "limit": "6"]) {
            items = (res.notifications?.items ?? []).filter { $0.isUnread }
        }
    }
}

// MARK: - Arbeitgeber / Leitung (Mitarbeit)

/// „Wer beschäftigt mich?" – Firma und Leitung mit Foto und Kontakt, damit man
/// auch bei kurzfristigem Einsatz sofort weiß, an wen man sich wendet.
struct EmployerCard: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL

    private var leads: [Member] {
        let owner = state.company?.company?.ownerEmail?.lowercased()
        let all = state.company?.members?.items ?? []
        let admins = all.filter { $0.memberRole == "admin" || $0.email.lowercased() == owner }
        return admins.sorted { ($0.email.lowercased() == owner ? 0 : 1) < ($1.email.lowercased() == owner ? 0 : 1) }
    }

    var body: some View {
        if let name = state.company?.company?.name, !name.isEmpty {
            Card(padding: 18) {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(T("Dein Arbeitgeber")).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
                        Text(name).font(.system(size: 22, weight: .bold)).tracking(-0.4).foregroundStyle(Palette.ink)
                    }
                    ForEach(leads) { lead in
                        HStack(spacing: 12) {
                            Avatar(name: lead.displayName, size: 44, email: lead.email, url: lead.avatarUrl)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(lead.displayName).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(T("Leitung")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            Button { state.selectedTab = 3 } label: {
                                Image(systemName: "bubble.left.fill").font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
                                    .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
                            }
                            Button {
                                if let url = URL(string: "mailto:\(lead.email)") { openURL(url) }
                            } label: {
                                Image(systemName: "envelope.fill").font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
                                    .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}
