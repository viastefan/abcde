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
                                .font(.pt(14, .heavy)).textCase(.uppercase)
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

    /// Dringendes zuerst, dann nach Zeit; höchstens drei Streifen.
    private var visible: [AppNotification] {
        // Belohnungen erst, wenn es ein Objekt und damit Arbeit gibt.
        let list = items.filter { !hidden.contains($0.id) && !(state.sites.isEmpty && tone($0) == .reward) }
        let sorted = list.enumerated().sorted { a, b in
            let ua = tone(a.element) == .urgent, ub = tone(b.element) == .urgent
            if ua != ub { return ua }
            return a.offset < b.offset
        }.map(\.element)
        return Array(sorted.prefix(3))
    }

    private var hasContent: Bool { state.chatUnread > 0 || !visible.isEmpty }

    /// Eine Zeile im gemeinsamen Container: Chat oder Nachricht.
    private struct Line: Identifiable {
        let id: String
        let title: String
        let text: String?
        /// Gehört die Nachricht zu einem Objekt, steht dessen Bild davor (sonst sein Zeichen); sonst nichts.
        let site: String?
        let urgent: Bool
        let open: () -> Void
        let dismiss: (() -> Void)?
    }

    /// Das Objekt, um das es geht: Verweis auf ein Objekt, sonst der längste Objektname im Text.
    private func site(_ n: AppNotification) -> String? {
        let names = state.sites.map(\.name).filter { !$0.isEmpty }
        if let ref = n.ref, (ref.type ?? "").lowercased().contains("site"), let id = ref.id?.lowercased(),
           let hit = names.first(where: { $0.lowercased() == id }) { return hit }
        let text = ((n.title ?? "") + " " + (n.body ?? "")).lowercased()
        return names.filter { text.contains($0.lowercased()) }.max(by: { $0.count < $1.count })
    }

    /// Dringendes zuerst, dann der Chat, dann der Rest.
    private var lines: [Line] {
        let urgent = visible.filter { tone($0) == .urgent }
        let rest = visible.filter { tone($0) != .urgent }
        var out = urgent.map { line($0) }
        if state.chatUnread > 0 {
            out.append(Line(id: "chat", title: state.chatUnread == 1 ? T("1 neue Chat-Nachricht") : T("%d neue Chat-Nachrichten", state.chatUnread),
                            text: nil, site: nil, urgent: false, open: { state.openChat() }, dismiss: nil))
        }
        out += rest.map { line($0) }
        return out
    }

    private func line(_ n: AppNotification) -> Line {
        Line(id: n.id, title: n.title ?? T("Nachricht"), text: n.body, site: site(n), urgent: tone(n) == .urgent,
             open: { dismiss(n); state.open(n) }, dismiss: { dismiss(n) })
    }

    /// Ab drei Einträgen liegt der Rest als Stapel hinter dem ersten, ein Tipp klappt ihn auf (wie bei iOS).
    @State private var expanded = false
    private var stacked: Bool { lines.count >= 3 && !expanded }

    // Ein Container statt einzelner Streifen (Stefan, 17.12.2026): keine Zeichen davor, nur das Bild eines Objekts;
    // die Farbe kommt aus dem Theme, nichts ist blau eingefärbt.
    var body: some View {
        let all = lines
        let shown = stacked ? Array(all.prefix(1)) : all
        VStack(spacing: 0) {
            if !all.isEmpty {
                VStack(spacing: 2) {
                    ForEach(shown) { l in
                        Button { Haptics.tap(); l.open() } label: { row(l) }
                            .buttonStyle(PressStyle())
                            .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                    if stacked {
                        Button { Haptics.tap(); withAnimation(.schifta) { expanded = true } } label: {
                            HStack(spacing: 8) {
                                Text(all.count - 1 == 1 ? T("1 weitere") : T("%d weitere", all.count - 1))
                                    .font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                                Image(systemName: "chevron.down").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 14).padding(.vertical, 10)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(6)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                // Der Stapel: zwei ruhige Kanten unter dem Container, nur solange er zu ist.
                .background(alignment: .bottom) {
                    if stacked {
                        ZStack(alignment: .bottom) {
                            RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Palette.surface.opacity(0.55))
                                .padding(.horizontal, 22).offset(y: 14)
                            RoundedRectangle(cornerRadius: 25, style: .continuous).fill(Palette.surface.opacity(0.8))
                                .padding(.horizontal, 11).offset(y: 7)
                        }
                        .transition(.opacity)
                    }
                }
                .padding(.bottom, stacked ? 14 : 0)
            }
        }
        .padding(.top, hasContent ? 16 : 0)
        .animation(.schifta, value: all.map(\.id))
        .animation(.schifta, value: expanded)
        .onChange(of: all.count) { _, n in if n < 3 { expanded = false } }
        .task { await load() }
        .onChange(of: state.inboxUnread) { _, _ in Task { await load() } }
    }

    private func row(_ l: Line) -> some View {
        HStack(alignment: .center, spacing: 12) {
            if let site = l.site {
                SitePhotoBadge(name: site, size: 42)
                    .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    // Dringend: ein kleiner Punkt, der Text bleibt in Schriftfarbe.
                    if l.urgent { Circle().fill(Color(hex: 0xD93A2B)).frame(width: 7, height: 7) }
                    Text(l.title).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                }
                if let text = l.text, !text.isEmpty {
                    Text(text).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            if let dismiss = l.dismiss {
                Button(action: dismiss) {
                    Image(systemName: "xmark").font(.mark(11, .bold)).foregroundStyle(Palette.faint)
                        .frame(width: 30, height: 30).contentShape(Rectangle())
                }
                .accessibilityLabel(T("Ausblenden"))
            } else {
                Image(systemName: "chevron.right").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
            }
        }
        .padding(.leading, l.site == nil ? 14 : 8).padding(.trailing, 8).padding(.vertical, l.site == nil ? 12 : 8)
        .frame(maxWidth: .infinity, minHeight: 58, alignment: .leading)
        .contentShape(Rectangle())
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

    private func isMe(_ m: Member) -> Bool { m.email.lowercased() == state.me?.email.lowercased() }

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
                        Text(state.lens == .admin ? T("Leitung") : T("Dein Arbeitgeber")).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
                        Text(name).font(.pt(22, .bold)).tracking(-0.4).foregroundStyle(Palette.ink)
                    }
                    ForEach(leads) { lead in
                        HStack(spacing: 12) {
                            Avatar(name: lead.displayName, size: 44, email: lead.email, url: lead.avatarUrl)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(lead.displayName).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(isMe(lead) ? T("Du") : T("Leitung")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            // Sich selbst schreiben ergibt keinen Sinn.
                            if !isMe(lead) {
                                Button { state.openChat() } label: {
                                    Image(systemName: "bubble.left.fill").font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                                        .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
                                }
                                Button {
                                    if let url = URL(string: "mailto:\(lead.email)") { openURL(url) }
                                } label: {
                                    Image(systemName: "envelope.fill").font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                                        .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
                                }
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}
