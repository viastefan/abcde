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
                    .font(.pt(24, .heavy)).tracking(-0.6)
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
                                .font(.pt(14, .heavy))
                                .foregroundStyle(index == 0 ? Palette.live : Palette.faint)
                            Spacer()
                            Text(entry.timeRange)
                                .font(.pt(20, .heavy)).monospacedDigit()
                                .foregroundStyle(Palette.ink)
                        }
                        Text(entry.label ?? entry.title ?? T("Einsatz"))
                            .font(.pt(22, .bold)).tracking(-0.4)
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
    @State private var showAll = false

    private enum Tone { case urgent, money, plan, team, reward, general }

    private func tone(_ n: AppNotification) -> Tone {
        let k = (n.kind ?? "").lowercased()
        let text = ((n.title ?? "") + " " + (n.body ?? "")).lowercased()
        if ["problem", "schaden", "note.damage", "korrektur", "location.request"].contains(where: { k.contains($0) })
            || ["dringend", "risiko", "überfällig", "mangel", "schaden", "krank", "problem", "fehlt"].contains(where: { text.contains($0) }) { return .urgent }
        if k.contains("wage") || k.contains("invoice") || k.contains("angebot") || k.contains("arbeitsvertrag") || k.contains("contract") || k.contains("time.decision") { return .money }
        if k.contains("assignment") || k.contains("plan") || k.contains("shift") || k.contains("swap") || k.contains("absence") || k.contains("aufgabe") { return .plan }
        if k.contains("game") || k.contains("praemie") { return .reward }
        if k.contains("invite") || k.contains("chat") || k.contains("uebergabe") { return .team }
        return .general
    }

    private func color(_ t: Tone) -> Color {
        switch t {
        case .urgent: return Color(hex: 0xD93A2B)
        // Nur Markentöne (17.12.2026): Blau, Navy, Cyan. Rot bleibt allein dem Dringenden.
        case .money, .plan: return Color(light: 0x38495B, dark: 0x587490)
        case .team: return Color(light: 0x064588, dark: 0x587490)
        case .reward: return Color(light: 0x38495B, dark: 0x5D7A98)
        case .general: return Color(light: 0x0A132A, dark: 0xB3BACC)
        }
    }

    private func symbol(_ t: Tone) -> String {
        switch t {
        case .urgent: return "exclamationmark.triangle.fill"
        case .money: return "eurosign.circle.fill"
        case .plan: return "calendar"
        case .team: return "person.2.fill"
        case .reward: return "star.fill"
        case .general: return "bell.fill"
        }
    }

    /// Dringendes zuerst, dann nach Zeit.
    private var sorted: [AppNotification] {
        // Belohnungen erst, wenn es ein Objekt und damit Arbeit gibt.
        let list = items.filter { !hidden.contains($0.id) && !(state.sites.isEmpty && tone($0) == .reward) }
        return list.enumerated().sorted { a, b in
            let ua = tone(a.element) == .urgent, ub = tone(b.element) == .urgent
            if ua != ub { return ua }
            return a.offset < b.offset
        }.map(\.element)
    }

    /// Höchstens vier Zeilen, damit „Heute" nicht nach unten rutscht (Stefan, 17.12.2026, 21:41 Uhr):
    /// Chat-Zeile plus Streifen; gibt es mehr als vier, bleiben drei und die vierte Zeile heißt „Alle anzeigen".
    private var total: Int { sorted.count + (state.chatUnread > 0 ? 1 : 0) }
    private var overflow: Bool { total > 4 }
    private var visible: [AppNotification] { Array(sorted.prefix(overflow ? 2 + (state.chatUnread > 0 ? 0 : 1) : 4)) }

    private var hasContent: Bool { state.chatUnread > 0 || !sorted.isEmpty }

    var body: some View {
        VStack(spacing: 6) {
            ForEach(visible.filter { tone($0) == .urgent }) { item in strip(item) }
            if state.chatUnread > 0 {
                Button { state.openChat() } label: {
                    row(symbol: "bubble.left.and.bubble.right.fill", tint: Color(light: 0x38495B, dark: 0x587490),
                        title: state.chatUnread == 1 ? T("1 neue Chat-Nachricht") : T("%d neue Chat-Nachrichten", state.chatUnread),
                        text: nil, urgent: false, dismiss: nil)
                }
                .buttonStyle(PressStyle())
            }
            ForEach(visible.filter { tone($0) != .urgent }) { item in strip(item) }
            if overflow {
                Button { showAll = true } label: {
                    row(symbol: "tray.full.fill", tint: Color(light: 0x0A132A, dark: 0xB3BACC),
                        title: T("Alle anzeigen"), text: nil, urgent: false, dismiss: nil)
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(.top, hasContent ? 16 : 0)
        .sheet(isPresented: $showAll) { NavigationStack { InboxView() } }
        .task { await load() }
        .onChange(of: state.inboxUnread) { _, _ in Task { await load() } }
    }

    private func strip(_ item: AppNotification) -> some View {
        let t = tone(item)
        return Button { dismiss(item); state.open(item) } label: {
            row(symbol: symbol(t), tint: color(t), title: item.title ?? T("Nachricht"), text: item.body, urgent: t == .urgent) { dismiss(item) }
        }
        .buttonStyle(PressStyle())
        .transition(.opacity.combined(with: .move(edge: .top)))
    }

    private func row(symbol: String, tint: Color, title: String, text: String?, urgent: Bool, dismiss: (() -> Void)?) -> some View {
        HStack(alignment: .center, spacing: 12) {
            // Getöntes Feld statt voller Farbscheibe: ruhiger, das Zeichen trägt die Farbe.
            Image(systemName: symbol)
                .font(.mark(15, .bold)).foregroundStyle(tint)
                .frame(width: 38, height: 38)
                .background(tint.opacity(0.13), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.pt(16, .semibold)).foregroundStyle(urgent ? tint : Palette.ink).lineLimit(1).multilineTextAlignment(.leading)
                if let text, !text.isEmpty {
                    Text(text).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).multilineTextAlignment(.leading)
                }
            }
            Spacer(minLength: 0)
            if let dismiss {
                Button(action: dismiss) {
                    Image(systemName: "xmark").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                        .frame(width: 30, height: 30).contentShape(Rectangle())
                }
            } else {
                Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(urgent ? tint.opacity(0.10) : Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func dismiss(_ item: AppNotification) {
        withAnimation(.schifta) { _ = hidden.insert(item.id) }
        Task { let _: OKResponse? = try? await state.api.request("PATCH", "api/notifications", body: ["action": "seen", "id": item.id]) }
    }

    private func load() async {
        if let res: NotificationsResponse = try? await state.api.get("api/notifications", query: ["box": "inbox", "limit": "12"]) {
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

    private func wide(_ symbol: String, _ label: String, main: Bool, go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 7) {
                Image(systemName: symbol).font(.mark(14, .semibold))
                Text(label).font(.pt(15, .semibold)).lineLimit(1)
            }
            .foregroundStyle(main ? Palette.startGlyph : Palette.ink)
            .frame(maxWidth: .infinity).frame(height: 42)
            .background(main ? Palette.action : Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func reach(_ symbol: String, _ label: String, go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Image(systemName: symbol).font(.mark(15, .semibold)).foregroundStyle(Palette.send)
                .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func isMe(_ m: Member) -> Bool { m.email.lowercased() == state.me?.email.lowercased() }

    private var leads: [Member] {
        let owner = state.company?.company?.ownerEmail?.lowercased()
        let all = state.company?.members?.items ?? []
        let admins = all.filter { $0.memberRole == "admin" || $0.email.lowercased() == owner }
        return admins.sorted { ($0.email.lowercased() == owner ? 0 : 1) < ($1.email.lowercased() == owner ? 0 : 1) }
    }

    var body: some View {
        if let name = state.company?.company?.name, !name.isEmpty {
            // Überschrift wie bei „Objekte", darunter eine flache Karte: Firma, dann wer erreichbar ist (Stefan, 26.12.2026, 08:30).
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                Text(state.lens == .admin ? T("Leitung") : T("Arbeitgeber")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                VStack(alignment: .leading, spacing: 16) {
                    // Der Mensch zuerst: großes Bild, Name, darunter Rolle und Firma, dann zwei klare Tasten (Stefan, 26.12.2026, 08:37).
                    if let boss = leads.first {
                        HStack(spacing: 14) {
                            Avatar(name: boss.displayName, size: 64, email: boss.email, url: boss.avatarUrl)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(boss.displayName).font(.pt(20, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1)
                                Text(isMe(boss) ? T("Du") : T("Leitung")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                                Text(name).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                        }
                        if !isMe(boss) {
                            HStack(spacing: 8) {
                                wide("bubble.left.fill", T("Nachricht"), main: true) { state.openChat() }
                                wide("envelope.fill", T("E-Mail"), main: false) { if let url = URL(string: "mailto:\(boss.email)") { openURL(url) } }
                            }
                        }
                    } else {
                        Text(name).font(.pt(20, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    }
                    // Weitere Leitungen klein darunter.
                    ForEach(leads.dropFirst()) { lead in
                        HStack(spacing: 12) {
                            Avatar(name: lead.displayName, size: 42, email: lead.email, url: lead.avatarUrl)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(lead.displayName).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                Text(isMe(lead) ? T("Du") : T("Leitung")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            // Sich selbst schreiben ergibt keinen Sinn.
                            if !isMe(lead) {
                                reach("bubble.left.fill", T("Nachricht schreiben")) { state.openChat() }
                                reach("envelope.fill", T("E-Mail")) { if let url = URL(string: "mailto:\(lead.email)") { openURL(url) } }
                            }
                        }
                    }
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                .environment(\.onCard, true)
            }
        }
    }
}
