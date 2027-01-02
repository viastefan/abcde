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
                                .font(.pt(20, .heavy))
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
    @ObservedObject private var missing = AusfallStore.shared
    @State private var items: [AppNotification] = []
    @State private var hidden: Set<String> = []
    @State private var showAll = false
    /// Der Stapel ist aufgeklappt.
    @State private var spread = false
    /// Schichten ohne Auffälligkeit: nur die lassen sich hier mit einem Wisch freigeben.
    @State private var clean: Set<String> = []
    /// Was an einer beendeten Schicht auffällt, je Schicht der erste Satz der Prüfung.
    @State private var odd: [String: String] = [:]
    @State private var review = false
    /// Gerade entschieden, aber noch nicht abgeschickt: vier Sekunden lang lässt es sich zurücknehmen.
    private struct Waiting: Equatable { let note: AppNotification; let way: NoteWay }
    @State private var waiting: Waiting?
    @State private var sending: Task<Void, Never>?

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
        // Kein Blau mehr (Stefan, 26.12.2026, 22:51): Tinte auf Grau. Rot bleibt allein dem Dringenden.
        default: return Palette.ink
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

    /// Rot vor Gelb vor allem anderen.
    private func rank(_ n: AppNotification) -> Int { switch NoteMark.of(n)?.tone { case .red: return 0; case .yellow: return 1; default: return tone(n) == .urgent ? 1 : 2 } }

    /// „Läuft deine Schicht noch?" ist vorbei, sobald keine mehr läuft, „hat begonnen", sobald eine läuft (Bild vom 31.12.2026, 23:09).
    private func past(_ n: AppNotification) -> Bool {
        guard n.kind == "shift.reminder" else { return false }
        return (n.title ?? "").hasPrefix("Läuft deine Schicht") ? state.activeShift == nil : (n.title ?? "").hasPrefix("Deine Schicht hat begonnen") && state.activeShift != nil
    }

    /// Dringendes zuerst, dann nach Zeit.
    private var sorted: [AppNotification] {
        // Belohnungen erst, wenn es ein Objekt und damit Arbeit gibt.
        // Was die eigene KI eintragen möchte, steht schon als Karte darunter.
        // „Volker hat noch nicht begonnen" steht schon als rote Karte darunter: nie dieselbe Sache zweimal.
        let red = state.lens == .admin && missing.items.contains { $0.isToday && $0.missing && $0.needsMe && $0.email != (state.me?.email ?? "").lowercased() }
        let list = items.filter { $0.kind != "ki.wartet" && !(red && NoteMark.isMissing($0)) && !hidden.contains($0.id) && !(state.sites.isEmpty && tone($0) == .reward) && !past($0) }
        return list.enumerated().sorted { a, b in
            let ua = rank(a.element), ub = rank(b.element)
            if ua != ub { return ua < ub }
            return a.offset < b.offset
        }.map(\.element)
    }

    /// Chat-Nachrichten einer Person liegen zusammen: gezeigt wird die neueste, dahinter die Zahl.
    private struct Pack: Identifiable { let first: AppNotification; let all: [AppNotification]; var id: String { first.id } }
    private var packs: [Pack] {
        var out: [Pack] = []
        for n in sorted {
            if isChat(n), let i = out.firstIndex(where: { isChat($0.first) && $0.first.title == n.title }) { out[i] = Pack(first: out[i].first, all: out[i].all + [n]) }
            else { out.append(Pack(first: n, all: [n])) }
        }
        return out
    }
    private func isChat(_ n: AppNotification) -> Bool { n.kind == "chat.message" }
    /// Ab zwei Karten wird gestapelt (Stefan, 30.12.2026, 05:09): vorn die neueste (Dringendes geht vor), der Rest dahinter.
    private var visible: [Pack] { spread ? packs : Array(packs.prefix(1)) }
    /// Karten hinter der vordersten. Die Chat-Zeile zählt mit, wenn schon eine Karte davor liegt.
    private var behind: Int { packs.isEmpty ? 0 : packs.count - 1 + (chatOnly ? 1 : 0) }
    /// Ungelesenes im Chat, zu dem es keinen Hinweis gibt (älter oder schon weggetippt).
    private var chatOnly: Bool { state.chatUnread > 0 && state.chatUnread != chatGone && !items.contains(where: isChat) }
    /// Bei dieser Zahl ungelesener Nachrichten wurde der Streifen weggetippt oder weggewischt. Kommt eine neue dazu, steht er wieder da
    /// (Stefan, 30.12.2026, 03:02: „auch immer wegklicken oder nach links schieben lassen").
    @AppStorage("heute-chat-weg") private var chatGone = 0
    @State private var chatPull: CGFloat = 0
    private func hideChat() { Haptics.tap(); withAnimation(.schifta) { chatGone = state.chatUnread; chatPull = 0 } }
    private var hasContent: Bool { chatOnly || !packs.isEmpty }

    var body: some View {
        VStack(spacing: 8) {
            if let w = waiting { undoBar(w) }
            ForEach(visible) { p in swipeable(p).zIndex(1) }
            if chatOnly && (spread || packs.isEmpty) {
                Button { state.openChat() } label: {
                    row(symbol: "bubble.left.and.bubble.right.fill", tint: Palette.send,
                        title: state.chatUnread == 1 ? T("1 neue Chat-Nachricht") : T("%d neue Chat-Nachrichten", state.chatUnread),
                        text: nil, urgent: false) { hideChat() }
                }
                .buttonStyle(PressStyle())
                .offset(x: chatPull).opacity(1 - min(0.7, Double(-chatPull) / 220))
                .simultaneousGesture(DragGesture(minimumDistance: 16)
                    .onChanged { v in if v.translation.width < 0, abs(v.translation.width) > abs(v.translation.height) { chatPull = v.translation.width } }
                    .onEnded { v in if v.translation.width < -70 { hideChat() } else { withAnimation(.schifta) { chatPull = 0 } } })
                .transition(.move(edge: .leading).combined(with: .opacity))
            }
            if behind > 0 {
                if spread { fold } else { stackEdge(behind) }
            }
        }
        .padding(.top, hasContent ? 16 : 0)
        .animation(.spring(response: 0.45, dampingFraction: 0.82), value: packs.map(\.id))
        .onChange(of: behind) { _, n in if n == 0 { spread = false } }
        .sheet(isPresented: $showAll) { NavigationStack { InboxView(closes: true) } }
        .sheet(isPresented: $review, onDismiss: { Task { await load() } }) { NavigationStack { ApprovalsView(inSheet: true) }.presentationDetents([.fraction(0.66), .large]).presentationDragIndicator(.visible).schiftaSheet() }
        .onDisappear { commit() }
        .task { await load() }
        .onChange(of: state.inboxUnread) { _, _ in Task { await load() } }
        // Kommt etwas Neues, während „Heute" offen ist, rutscht es sofort herein.
        .onChange(of: state.livePulse) { _, _ in Task { await load() } }
    }

    /// Nach rechts das Gute, nach links weg (Stefan, 26.12.2026, 19:00).
    private func swipeable(_ p: Pack) -> some View {
        let n = p.first, way = state.goodWay(n, clean: clean)
        return SwipeNote(good: way.label, goodSymbol: way.symbol, away: T("Löschen"), staysOnGood: !way.decides, onGood: { good(p, way) }, onAway: {
            p.all.forEach { put(away: $0) }
        }) { card(p) }
        .transition(.asymmetric(insertion: .move(edge: .top).combined(with: .opacity), removal: .opacity))
    }

    private func good(_ p: Pack, _ way: NoteWay) {
        if case .time(_, clean: false) = way { review = true; return }
        guard way.decides else { p.all.forEach { dismiss($0) }; state.open(p.first); return }
        commit()
        Haptics.firm()
        withAnimation(.schifta) { _ = hidden.insert(p.first.id); waiting = Waiting(note: p.first, way: way) }
        sending = Task {
            try? await Task.sleep(nanoseconds: 4_000_000_000)
            if !Task.isCancelled { commit() }
        }
    }

    /// Jetzt wirklich abschicken. Klappt es nicht, kommt die Nachricht zurück und der Grund steht da.
    private func commit() {
        sending?.cancel()
        guard let w = waiting else { return }
        withAnimation(.schifta) { waiting = nil }
        Task {
            do { try await state.decide(w.way); dismiss(w.note) }
            catch { state.notice = state.handle(error); withAnimation(.schifta) { _ = hidden.remove(w.note.id) } }
        }
    }

    private func undoBar(_ w: Waiting) -> some View {
        HStack(spacing: 10) {
            Image(systemName: "checkmark").font(.mark(14, .bold)).foregroundStyle(Palette.send)
            Text(w.way.done).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
            Spacer(minLength: 8)
            Button {
                sending?.cancel(); Haptics.tap()
                withAnimation(.schifta) { _ = hidden.remove(w.note.id); waiting = nil }
            } label: { Text(T("Rückgängig")).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle()) }
                .buttonStyle(PressStyle())
        }
        .padding(.horizontal, 16).frame(minHeight: 52).background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .transition(.opacity)
    }

    /// In den Papierkorb. Dort bleibt die Nachricht abrufbar, ein offener Antrag bleibt offen.
    private func put(away item: AppNotification) {
        withAnimation(.schifta) { _ = hidden.insert(item.id) }
        Task {
            do { let r: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": "delete", "id": item.id]); state.inboxUnread = r.unread ?? state.inboxUnread }
            catch { state.notice = state.handle(error); withAnimation(.schifta) { _ = hidden.remove(item.id) } }
        }
    }

    /// Unter den aufgeklappten Karten: wieder stapeln oder den Eingang öffnen.
    private var fold: some View {
        HStack {
            Button { Haptics.tap(); withAnimation(.schifta) { spread = false } } label: {
                Text(T("Weniger zeigen")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(minHeight: 44).contentShape(Rectangle())
            }
            Spacer(minLength: 8)
            Button { Haptics.tap(); showAll = true } label: {
                Text(T("Eingang")).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle())
            }
        }
        .buttonStyle(PressStyle())
        .padding(.horizontal, 6)
        .transition(.opacity)
    }

    /// Der Rest liegt als Stapel hinter der vordersten Karte, wie Mitteilungen auf dem iPhone. Keine eigene Taste mehr
    /// (Stefan, 26.12.2026, 20:16: „Alle 6 ansehen stört"); ein Tipp auf die Kante klappt alle auf.
    private func stackEdge(_ more: Int) -> some View {
        Button { Haptics.tap(); withAnimation(.spring(response: 0.45, dampingFraction: 0.82)) { spread = true } } label: {
            ZStack(alignment: .top) {
                RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Palette.surface.opacity(0.75)).overlay { RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }.frame(height: 50).padding(.horizontal, 30).padding(.top, 7).opacity(more > 1 ? 1 : 0)
                // Weiß mit feiner Kante wie die Karten darüber: grau auf Sand war die Kante nicht zu sehen und die Zahl schwebte.
                RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Palette.surface)
                    .overlay { RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
                    .overlay(alignment: .bottom) { Text("+\(more)").font(.pt(14, .semibold)).foregroundStyle(Palette.soft).contentTransition(.numericText()).padding(.bottom, 4) }
                    .frame(height: 50).padding(.horizontal, 14)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        // Unter die Karte darüber geschoben: 8 Abstand und 24 verdeckt.
        .padding(.top, -32)
        .accessibilityLabel(T("Alle %d ansehen", more + 1))
        .transition(.opacity)
    }

    private func card(_ p: Pack) -> some View {
        let n = p.first
        return Button { p.all.forEach { dismiss($0) }; state.open(n) } label: {
            if let plan = n.plan { PlanNews(plan: plan, title: n.title ?? "", close: { dismiss(n) }) }
            else if isChat(n) { ChatNews(note: n, count: p.all.count, close: { p.all.forEach { dismiss($0) } }) }
            // Schicht einer Kraft beendet (Stefan, 30.12.2026, 16:18): mit Gesicht, klar als ihre Schicht, und gleich dabei, ob die Zeit
            // passt oder warum nicht. Freigeben geht direkt von hier.
            else if n.kind == "shift.done", n.ref?.type == "time", let id = n.ref?.id {
                ShiftNews(note: n, fits: clean.contains(id), why: odd[id], approve: { good(p, state.goodWay(n, clean: clean)) }, close: { dismiss(n) })
            }
            else {
                let t = tone(n)
                row(icon: t == .urgent ? nil : InboxView.icon(n.kind), symbol: symbol(t), tint: color(t), title: n.title ?? T("Nachricht"), text: n.shownBody, urgent: t == .urgent, mark: NoteMark.of(n)) { dismiss(n) }
            }
        }
        .buttonStyle(PressStyle())
    }

    private func row(icon: String? = nil, symbol: String, tint: Color, title: String, text: String?, urgent: Bool, mark: NoteMark? = nil, dismiss: (() -> Void)?) -> some View {
        // Derselbe Bau wie die Chat-Karte: Zeichen 44, eine Schriftgröße, das X immer oben rechts (Stefan, 26.12.2026, 20:56: „Gehen die X gleicher?").
        HStack(alignment: .center, spacing: 12) {
            // Frei stehend, fein und ohne Fläche dahinter, wie unter „Mehr" (Stefan, 26.12.2026, 23:03).
            Group {
                if let icon { GlowIcon(name: icon, size: 44) } else { Image(systemName: symbol).font(.mark(20, .regular)).foregroundStyle(tint) }
            }
            .frame(width: 44, height: 44)
            VStack(alignment: .leading, spacing: 3) {
                // Ganz klein und rund: dringend gelb, Risiko rot, erledigt grün, freigegeben blau (Stefan, 31.12.2026, 11:20).
                if let mark { StateTag(text: mark.text, tone: mark.tone).padding(.bottom, 2) }
                Text(title).font(.pt(15, .semibold)).foregroundStyle(urgent && mark == nil ? tint : Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                if let text, !text.isEmpty {
                    Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(5).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(12).padding(.trailing, dismiss == nil ? 4 : 22)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { if let mark, mark.tone == .red { RoundedRectangle(cornerRadius: 24, style: .continuous).fill(TagTone.red.wash) } else if urgent, mark == nil { RoundedRectangle(cornerRadius: 24, style: .continuous).fill(tint.opacity(0.10)) } }
        .cardGround(24)
        .overlay(alignment: .topTrailing) { if let dismiss { NewsClose(action: dismiss) } }
    }

    private func dismiss(_ item: AppNotification) {
        withAnimation(.schifta) { _ = hidden.insert(item.id) }
        Task { let _: OKResponse? = try? await state.api.request("PATCH", "api/notifications", body: ["action": "seen", "id": item.id]) }
    }

    private func load() async {
        if let res: NotificationsResponse = try? await state.api.get("api/notifications", query: ["box": "inbox", "limit": "12"]) {
            items = (res.notifications?.items ?? []).filter { $0.isUnread }
        }
        guard state.lens == .admin, items.contains(where: { $0.ref?.type == "time" }) else { return }
        struct Times: Decodable { var times: LossyList<ApprovalsView.Row>? }
        if let r: Times = try? await state.api.get("api/admin/times") {
            clean = Set((r.times?.items ?? []).filter { $0.approval == nil && $0.endAt != nil && $0.own != true && $0.check != nil && !$0.flagged }.map(\.id))
            var why: [String: String] = [:]
            for t in r.times?.items ?? [] where t.approval == nil && t.flagged { why[t.id] = t.check?.findings.first ?? "" }
            odd = why
        }
    }
}

/// Eine Kraft hat ihre Schicht beendet: Gesicht, wer und wie lange, darunter der Stand. Passt die Zeit, steht „Freigeben" da;
/// fällt etwas auf (z. B. viel früher als geplant), steht der Grund in leichtem Rot und die Taste heißt „Ansehen".
struct ShiftNews: View {
    let note: AppNotification
    let fits: Bool
    let why: String?
    let approve: () -> Void
    let close: () -> Void
    private var who: String { (note.title ?? "").components(separatedBy: " ").first ?? "" }
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center, spacing: 12) {
                Avatar(name: who.isEmpty ? T("Team") : who, size: 44, email: note.ref?.email, opens: false, live: false)
                VStack(alignment: .leading, spacing: 3) {
                    StateTag(text: why == nil ? T("Erledigt") : T("Bitte ansehen"), tone: why == nil ? .green : .yellow).padding(.bottom, 2)
                    Text(note.title ?? T("Schicht beendet")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                    if let b = note.body, !b.isEmpty { Text(b).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 0)
            }
            .padding(.trailing, 22)
            if let why, !why.isEmpty {
                Text(why).font(.pt(15, .medium)).foregroundStyle(TagTone.yellow.ink).fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 14).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                    .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            if fits || why != nil {
                Button { Haptics.tap(); approve() } label: {
                    Text(fits ? T("Zeit freigeben") : T("Ansehen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 44).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(24)
        .overlay(alignment: .topTrailing) { NewsClose(action: close) }
    }
}

/// Neuer, geänderter oder gestrichener Termin (Stefan, 26.12.2026, 08:57): der Tag groß im Verlauf der Marke,
/// daneben Objekt, Zeit und wie lange es noch hin ist.
struct PlanNews: View {
    let plan: NotificationPlan
    let title: String
    let close: () -> Void
    private var day: Date? { Fmt.date(fromDayKey: plan.date) }
    private var gone: Bool { plan.change == "gestrichen" }
    private var when: String {
        guard let day else { return "" }
        let n = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: Date()), to: Calendar.current.startOfDay(for: day)).day ?? 0
        return n == 0 ? T("Heute") : n == 1 ? T("Morgen") : n > 1 ? T("In %d Tagen", n) : ""
    }
    private var time: String { [plan.startTime, plan.endTime].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "–") }
    private var head: String {
        if gone { return T("Termin gestrichen") }
        if plan.change == "geaendert" { return T("Termin geändert") }
        return (plan.count ?? 1) > 1 ? T("%d neue Termine", plan.count ?? 1) : T("Neuer Termin")
    }
    var body: some View {
        HStack(spacing: 14) {
            VStack(spacing: -2) {
                Text(day.map { $0.formatted(.dateTime.weekday(.abbreviated)) } ?? "").font(.pt(14, .semibold)).opacity(0.85)
                Text(day.map { $0.formatted(.dateTime.day()) } ?? "").font(.pt(28, .heavy)).tracking(-0.8)
            }
            .foregroundStyle(gone ? Palette.danger : Palette.ink)
            .frame(width: 62, height: 66)
            .background {
                if gone { RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Palette.danger.opacity(0.1)) }
                else { SunkGround(tone: (plan.place ?? "").isEmpty ? nil : SiteIconStore.shared.color(for: plan.place ?? ""), radius: 16) }
            }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(head).foregroundStyle(gone ? Palette.danger : Palette.send)
                    if !when.isEmpty, !gone { Text(when).foregroundStyle(Palette.soft) }
                }
                .font(.pt(14, .semibold)).lineLimit(1)
                Text(plan.place ?? plan.title ?? title).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1)
                Text(time).font(.pt(15, .medium)).foregroundStyle(Palette.soft).strikethrough(gone).lineLimit(2).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 0)
            if let p = plan.place, !p.isEmpty, !gone { SitePhotoBadge(name: p, size: 44) }
        }
        .padding(10).padding(.trailing, 26)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(24)
        .overlay(alignment: .topTrailing) { NewsClose(action: close) }
        .accessibilityElement(children: .combine)
    }
}

/// Wer schreibt und wo (Stefan, 26.12.2026, 20:55): aus „Kerstin in Demo Reinigung GmbH" wurde ein abgeschnittener Titel und als Bild „KI".
/// Jetzt steht der Name da, dazu der Raum nur, wenn es nicht der große Firmen-Chat ist, und das echte Gesicht.
@MainActor struct ChatTitle {
    let who: String
    let line: String
    let email: String?
    init(_ n: AppNotification, _ state: AppState) {
        let raw = (n.title ?? "").replacingOccurrences(of: "Nachricht von ", with: ""), ref = n.ref?.email ?? ""
        guard ref.hasPrefix("room:"), let cut = raw.range(of: " in ") else {
            who = raw; line = raw; email = ref.hasPrefix("room:") ? nil : n.ref?.email
            return
        }
        let first = String(raw[..<cut.lowerBound]), room = String(raw[cut.upperBound...])
        let firm = state.company?.company?.name ?? ""
        who = first
        line = room.lowercased() == firm.lowercased() ? first : first + ", " + room
        // Nur wenn der Vorname im Team eindeutig ist, sonst lieber die Anfangsbuchstaben als das falsche Gesicht.
        let same = (state.company?.members?.items ?? []).filter { $0.displayName.split(separator: " ").first.map(String.init) == first }
        email = same.count == 1 ? same[0].email : nil
    }
}

/// Chat-Nachricht mit Gesicht, Text und kleiner Vorschau der Anhänge.
struct ChatNews: View {
    let note: AppNotification
    let count: Int
    let close: () -> Void
    private var files: [ChatFileInfo] { note.files?.items ?? [] }
    @EnvironmentObject private var state: AppState
    private var talk: ChatTitle { ChatTitle(note, state) }
    private var name: String { talk.line }
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Avatar(name: talk.who, size: 44, email: talk.email)
                .overlay(alignment: .bottomTrailing) {
                    if count > 1 {
                        Text("\(count)").font(.pt(14, .heavy)).foregroundStyle(Palette.startGlyph).padding(.horizontal, 5).frame(minWidth: 20, minHeight: 20)
                            .background(Palette.calm, in: Capsule()).offset(x: 5, y: 3)
                    }
                }
            VStack(alignment: .leading, spacing: 3) {
                Text(name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                if let t = note.body, !t.isEmpty { Text(t).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                if !files.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) { ForEach(files) { f in NewsFile(file: f) } }
                    }
                    .padding(.top, 5)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(12).padding(.trailing, 22)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(24)
        .overlay(alignment: .topTrailing) { NewsClose(action: close) }
    }
}

/// Anhang im Kleinen: Bilder als Bild, alles andere mit Zeichen und Namen.
private struct NewsFile: View {
    @EnvironmentObject private var state: AppState
    let file: ChatFileInfo
    @State private var image: UIImage?
    var body: some View {
        if file.isImage {
            Group {
                if let image { Image(uiImage: image).resizable().scaledToFill() } else { Palette.fill }
            }
            .frame(width: 72, height: 56).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .task(id: file.id) { image = await ChatFiles.picture(file.id, api: state.api) }
            .accessibilityLabel(file.name)
        } else {
            HStack(spacing: 7) {
                Image(systemName: file.symbol).font(.mark(14, .semibold)).foregroundStyle(Palette.send)
                Text(file.isAudio ? T("Sprachnachricht") : file.name).font(.pt(14, .medium)).foregroundStyle(Palette.ink).lineLimit(1)
            }
            .padding(.horizontal, 12).frame(maxWidth: 200).frame(height: 40).background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
    }
}

struct NewsClose: View {
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: "xmark").font(.mark(11, .bold)).foregroundStyle(Palette.faint).frame(width: 36, height: 36).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
    }
}

// MARK: - Arbeitgeber / Leitung (Mitarbeit)

/// „Wer beschäftigt mich?" (neu, Stefan, 02.01.2027: „Container Arbeitgeber total verwirrend", „Zeile nicht antippbar"). Oben die Firma
/// mit Zeichen, Name und meiner Rolle dort; ein Tipp öffnet die Firma (`EmployerSheet`). Darunter, wer erreichbar ist: ein Tipp öffnet
/// das Profil, daneben direkt schreiben oder mailen. Führe ich die Firma selbst und sehe gerade die Mitarbeitersicht, steht das kurz da,
/// statt mich selbst als Ansprechperson zu zeigen.
/// Alles öffnet sich als Fenster, nicht über die Seitenfolge: so geht es auch im Blatt der Schicht, wo es keine Seitenfolge gibt.
struct EmployerCard: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @State private var showFirm = false
    @State private var person: Member?
    @State private var chat: ChatPerson?

    private var ownerMail: String { (state.company?.company?.ownerEmail ?? "").lowercased() }
    private var myMail: String { (state.me?.email ?? "").lowercased() }

    /// Wer die Firma führt, die Inhaberin zuerst, ohne mich selbst.
    private var contacts: [Member] {
        let all = state.company?.members?.items ?? []
        let leads = all.filter { ($0.memberRole == "admin" || $0.email.lowercased() == ownerMail) && $0.email.lowercased() != myMail }
        return leads.sorted { ($0.email.lowercased() == ownerMail ? 0 : 1) < ($1.email.lowercased() == ownerMail ? 0 : 1) }
    }

    /// Runde, ruhige Taste ohne Farbe.
    private func reach(_ symbol: String) -> some View {
        Image(systemName: symbol).font(.mark(16, .medium)).foregroundStyle(Palette.ink)
            .frame(width: 44, height: 44).background(Palette.fill, in: Circle()).contentShape(Circle())
    }

    var body: some View {
        if let name = state.company?.company?.name, !name.isEmpty {
            // Überschrift wie bei „Objekte", darunter eine flache Karte: Firma, dann wer erreichbar ist (Stefan, 26.12.2026, 08:30).
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                Text(state.lens == .admin ? T("Leitung") : T("Arbeitgeber")).sectionHead().homeHead(.firma)
                VStack(alignment: .leading, spacing: 4) {
                    firm(name)
                    ForEach(contacts) { m in contact(m) }
                }
                .padding(.horizontal, 16).padding(.vertical, 10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .cardGround(22)
                .environment(\.onCard, true)
            }
            .sheet(isPresented: $showFirm) { EmployerSheet().environmentObject(state).fittedSheet() }
            .sheet(item: $person) { m in
                NavigationStack {
                    PersonProfileView(member: m)
                        .toolbar { HeadItem(.topBarTrailing) { Button { person = nil } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
                }
                // Halb hoch reicht für die Karte; wer schreibt, zieht das Fenster hoch.
                .environmentObject(state).presentationDetents([.medium, .large]).schiftaSheet()
            }
            .sheet(item: $chat) { p in NavigationStack { ChatThreadView(person: p) }.environmentObject(state).schiftaSheet() }
        }
    }

    /// Die Firma: Zeichen, Name in einer Zeile, darunter meine Rolle dort.
    private func firm(_ name: String) -> some View {
        Button { Haptics.tap(); showFirm = true } label: {
            HStack(spacing: 13) {
                FirmMark(name: name, logo: state.company?.company?.logoUrl, size: 52)
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(.pt(20, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(EmployerWords.mine(state)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    // Inhaber oder Leitung in der Mitarbeitersicht: das steht immer da, wo die eigene Firma steht.
                    if state.leads, state.lens == .worker { ViewTag().padding(.top, 4) }
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 60).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityHint(T("Öffnet die Firma"))
    }

    /// Ein Mensch je Zeile: der Name öffnet sein Profil, daneben direkt schreiben oder mailen (Stefan, 26.12.2026, 22:38: „cleaner, ohne blaue Icons").
    private func contact(_ m: Member) -> some View {
        HStack(spacing: 8) {
            Button { Haptics.tap(); person = m } label: {
                HStack(spacing: 13) {
                    Avatar(name: m.displayName, size: 44, email: m.email, url: m.avatarUrl, opens: false)
                        .frame(width: 52)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(m.displayName).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                        Text(roleWord(owner: m.email.lowercased() == ownerMail, memberRole: "admin")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 52).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint(T("Öffnet das Profil"))
            Button { Haptics.tap(); chat = ChatPerson(name: m.name, email: m.email, role: m.role) } label: { reach("bubble.left") }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Nachricht schreiben"))
            Button { Haptics.tap(); if let url = URL(string: "mailto:\(m.email)") { openURL(url) } } label: { reach("envelope") }
                .buttonStyle(PressStyle()).accessibilityLabel(T("E-Mail"))
        }
    }
}

// MARK: - Heute geplant

/// „Heute geplant" für die Leitung: der Tag des ganzen Teams, nach Uhrzeit. Vorher standen hier nur die eigenen Einsätze, und die stehen oben
/// schon in der Schichtkarte.
struct PlannedDayCard: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var missing = AusfallStore.shared
    let own: [ScheduleEntry]
    let team: [OverviewMember]
    @State private var detail: ShiftTarget?
    @State private var all = false

    private struct Face: Hashable { let name: String; let email: String }
    private struct Item: Identifiable {
        let id: String, site: String, sub: String, start: String, end: String
        var entry: ScheduleEntry?
        var who: [Face] = []
    }
    /// Gleiches Objekt zur gleichen Zeit ist ein Einsatz mit mehreren Leuten, nicht zwei Zeilen untereinander
    /// (Stefan, 31.12.2026, 05:15: zweimal „Injoy 08:00 bis 16:00", einmal „Du", einmal „Volker": „Geht das besser").
    private var items: [Item] {
        let me = (state.me?.email ?? "").lowercased()
        let others = team.filter { $0.id != me }
        let mates = others.flatMap { m in
            (m.todayPlan?.items ?? []).enumerated().map { i, p in
                Item(id: "\(m.id)#\(i)", site: name(p.label, p.title), sub: "", start: p.startTime ?? "", end: p.endTime ?? "", who: [Face(name: m.displayName, email: m.id)])
            }
        }
        let mine = own.map { e -> Item in
            let site = name(e.label, e.title), job = (e.title ?? "").trimmingCharacters(in: .whitespaces)
            // Was zu tun ist und der Hinweis der Leitung stehen unter den Leuten.
            let hint = (e.note ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return Item(id: e.id, site: site, sub: [job == site ? "" : job, hint].filter { !$0.isEmpty }.joined(separator: "\n"), start: e.startTime ?? "", end: e.endTime ?? "", entry: e,
                        who: [Face(name: state.me?.name ?? "", email: me)])
        }
        var out: [Item] = []
        for item in (mine + mates).sorted(by: { ($0.start, $0.site) < ($1.start, $1.site) }) {
            if let at = out.firstIndex(where: { $0.site.lowercased() == item.site.lowercased() && $0.start == item.start && $0.end == item.end }) {
                for f in item.who where !out[at].who.contains(f) { out[at].who.append(f) }
                if out[at].entry == nil, let e = item.entry { out[at].entry = e }
                if out[at].sub.isEmpty { out[at] = Item(id: out[at].id, site: out[at].site, sub: item.sub, start: out[at].start, end: out[at].end, entry: out[at].entry, who: out[at].who) }
            } else {
                out.append(item)
            }
        }
        return out
    }
    /// „Ich und Volker", „Ich, Volker +2".
    private func names(_ who: [Face]) -> String {
        let all = who.map(\.name)
        let short = who.map { Who.short($0.name, $0.email, among: all) }
        switch short.count {
        case 0: return ""
        case 1: return short[0]
        case 2: return short[0] + " " + T("und") + " " + short[1]
        default: return short[0] + ", " + short[1] + " +\(short.count - 2)"
        }
    }
    private func name(_ label: String?, _ title: String?) -> String {
        let l = (label ?? "").trimmingCharacters(in: .whitespaces), t = (title ?? "").trimmingCharacters(in: .whitespaces)
        return l.isEmpty ? (t.isEmpty ? T("Einsatz") : t) : l
    }
    /// Vorbei ist, was heute angefangen und schon geendet hat; über Mitternacht läuft es weiter.
    private func over(_ i: Item, _ now: String) -> Bool { !i.end.isEmpty && i.end > i.start && i.end <= now }

    var body: some View {
        let list = items
        if !list.isEmpty {
            TimelineView(.everyMinute) { c in
                let now = Fmt.time(c.date)
                let next = list.first { $0.start > now }
                let shown = all || list.count <= 6 ? list : Array(list.prefix(5))
                DayCard(line: next.map { T("Als Nächstes um %@", $0.start) } ?? (list.allSatisfy { over($0, now) } ? T("Für heute ist alles vorbei") : T("Läuft gerade")),
                        number: "\(list.count)", word: list.count == 1 ? T("Einsatz") : T("Einsätze"), icon: "kalender", action: { state.openPlan() }) {
                    VStack(spacing: 0) {
                        ForEach(shown) { i in
                            if let e = i.entry { Button { Haptics.tap(); detail = .entry(e) } label: { row(i, over(i, now)) }.buttonStyle(PressStyle()) } else { row(i, over(i, now)) }
                        }
                        if shown.count < list.count {
                            Button { Haptics.tap(); withAnimation(.schifta) { all = true } } label: {
                                Text(T("und %d weitere", list.count - shown.count)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .padding(.vertical, 4).dayWell()
                }
            }
            .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
        }
    }

    /// Wer von dieser Zeile fehlt oder abgesagt hat; rot geht vor gelb.
    private func mark(_ i: Item) -> AusfallItem? {
        let mails = Set(i.who.map { $0.email.lowercased() })
        let hits = missing.items.filter { $0.isToday && $0.state != "wartet" && mails.contains($0.email) && $0.site.lowercased() == i.site.lowercased() && $0.startTime == i.start }
        return hits.first(where: \.missing) ?? hits.first
    }

    private func row(_ i: Item, _ gone: Bool) -> some View {
        let mark = mark(i)
        return HStack(alignment: .center, spacing: 12) {
            SitePhotoBadge(name: i.site, size: 40)
            VStack(alignment: .leading, spacing: 3) {
                Text(i.site).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                // Wer dabei ist: die Gesichter dicht nebeneinander, dahinter die Namen.
                HStack(spacing: 7) {
                    HStack(spacing: -7) {
                        ForEach(i.who.prefix(3), id: \.self) { f in Avatar(name: f.name, size: 22, email: f.email, opens: false, live: false) }
                    }
                    Text(names(i.who)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                if !i.sub.isEmpty {
                    Text(i.sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(3).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                if let mark { StateTag(text: i.who.count > 1 ? (mark.name.components(separatedBy: " ").first ?? "") + ": " + mark.tag : mark.tag, tone: mark.tone).padding(.top, 1) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: 1) {
                Text(i.start.isEmpty ? T("Ohne Uhrzeit") : i.start).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                if gone { Text(T("vorbei")).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                else if !i.end.isEmpty { Text(T("bis %@", i.end)).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
            }
            .lineLimit(1).fixedSize()
        }
        .padding(.leading, 10).padding(.trailing, 16).padding(.vertical, 8).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Verdienst (`GET /api/timesheet?mine=1`: Stunden mal vereinbarter Stundenlohn, brutto)

/// Netto nur grob (Stefan, 30.12.2026, 03:20). Steuerklasse und Abgaben kennt die App nicht, deshalb steht immer „etwa" dabei.
/// Gerechnet wird nur hier auf dem Gerät; Lohndaten gehen an kein Sprachmodell.
enum PayGuess {
    /// Erst auf true, wenn die Sätze unten von jemand Fachkundigem bestätigt sind.
    static let confirmed = false
    /// Ungefährer Netto-Betrag für `amount`, wenn im Monat etwa `monthly` brutto zusammenkommt.
    static func net(_ amount: Double, monthly: Double) -> Double {
        // Minijob-Grenze: 603 € (2026), ab 2027 633 €. Darunter fällt meist nur der Rentenanteil von 3,6 % an.
        let limit: Double = Calendar.current.component(.year, from: Date()) >= 2027 ? 633 : 603
        let points: [(Double, Double)] = [(limit, 0.036), (1200, 0.13), (2000, 0.21), (3000, 0.28), (4500, 0.33)]
        var share = points[0].1
        for (a, b) in zip(points, points.dropFirst()) where monthly > a.0 {
            share = a.1 + (b.1 - a.1) * min(1, (monthly - a.0) / (b.0 - a.0))
        }
        return (amount * (1 - share)).rounded()
    }
}

/// „netto etwa 170 €"; ein Tipp erklärt, wie grob das ist.
struct NetAbout: View {
    let net: Double
    @State private var why = false
    // Die Sätze in PayGuess sind eine Annahme, niemand hat sie bestätigt. Bis dahin zeigt die App kein Netto,
    // nur das Brutto vom Server: eine falsche Zahl beim Lohn ist schlimmer als keine.
    var body: some View { if PayGuess.confirmed { shown } }
    private var shown: some View {
        Button { Haptics.tap(); why = true } label: {
            HStack(spacing: 6) {
                Text(T("netto etwa %@", "\(Int(net))\u{202F}€")).font(.pt(15, .medium))
                Image(systemName: "info.circle").font(.mark(14, .medium))
            }
            .foregroundStyle(Palette.soft).lineLimit(1).frame(minHeight: 32).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .alert(T("Netto nur geschätzt"), isPresented: $why) {
            Button(T("Verstanden"), role: .cancel) {}
        } message: {
            Text(T("Steuerklasse und Abgaben kennt die App nicht. Was ankommt, steht auf deiner Abrechnung."))
        }
    }
}

/// Auf „Heute" nach beendeter Schicht: was sie brutto gebracht hat. Ohne hinterlegten Stundenlohn steht hier nichts.
struct EarnedTodayCard: View {
    @EnvironmentObject private var state: AppState
    @State private var today: Double = 0
    @State private var month: Double = 0

    private var ended: [Shift] {
        state.shifts.filter { $0.isDone && ($0.startDate.map { Calendar.current.isDateInToday($0) } ?? false) }
    }

    var body: some View {
        VStack(spacing: 0) {
            if state.activeShift == nil, !ended.isEmpty, today > 0 {
                HStack(alignment: .center, spacing: 12) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(T("Heute verdient")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        NetAbout(net: PayGuess.net(today, monthly: month))
                    }
                    Spacer(minLength: 8)
                    Text(T("%@ brutto", Fmt.euro(today))).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                }
                .padding(.horizontal, 18).padding(.vertical, 12).cardGround(24)
                .padding(.top, 10)
                .transition(.opacity)
            }
        }
        // Neu rechnen, sobald eine Schicht beendet ist.
        .task(id: "\(ended.count)|\(state.activeShift?.id ?? "")") { await load() }
    }

    private func load() async {
        guard !ended.isEmpty, state.activeShift == nil else { return }
        let key = Fmt.dayKey(Date())
        guard let r: DayRowsResponse = try? await state.api.get("api/timesheet", query: ["from": String(key.prefix(8)) + "01", "to": key, "mine": "1"]) else { return }
        let done = (r.rows?.items ?? []).filter { $0.status == "done" }
        let todays = done.filter { r in ended.contains { $0.id == r.id } }.reduce(0) { $0 + ($1.wage ?? 0) }
        var monthly = done.reduce(0) { $0 + ($1.wage ?? 0) }
        // Am Monatsanfang ist noch wenig zusammen: dann zählen die letzten Monate als Maß für die Abgaben.
        if let w: WagesResponse = try? await state.api.get("api/wages", query: ["scope": "mine"]) {
            monthly = max(monthly, (w.lines?.items ?? []).compactMap(\.amount).max() ?? 0)
        }
        withAnimation(.schifta) { today = todays; month = monthly }
    }
}
