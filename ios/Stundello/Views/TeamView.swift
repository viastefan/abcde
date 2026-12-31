import SwiftUI
import MapKit
import UIKit

/// Team der Firma. Daten: `GET /api/company` (Mitglieder mit Rolle).
/// Antippen öffnet den Chat mit der Person.
struct TeamView: View {
    @EnvironmentObject private var state: AppState

    @State private var showInvite = false
    @State private var opened: Invitation?
    @State private var ending: Member?
    /// Einladungen an Adressen, die noch kein Konto in der Firma haben (Link per Mail).
    @State private var invitations: [Invitation] = []
    @AppStorage("schifta.team.mode") private var mode = 0
    private var members: [Member] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" } }
    private var myEmail: String { state.me?.email.lowercased() ?? "" }
    private func isLead(_ m: Member) -> Bool { m.memberRole == "admin" || m.role == "lead" }
    private func works(_ m: Member) -> Bool { m.email.lowercased() == myEmail ? state.activeShift != nil : state.working[m.email.lowercased()] != nil }
    /// Jeder Mensch steht genau einmal da (Stefan, 26.12.2026, 23:45: „für den einfachen User überfordernd"): erst wer arbeitet, dann der Rest,
    /// Leitung zuerst. Die Gruppen sind bei „Chat" zu Hause.
    private var present: [Member] { members.filter { $0.accessState != "ausstehend" } }
    private var busy: [Member] { present.filter(works) }
    private var rest: [Member] { present.filter { !works($0) }.sorted { (isLead($0) ? 0 : 1, $0.displayName) < (isLead($1) ? 0 : 1, $1.displayName) } }
    private var pending: [Member] { members.filter { $0.accessState == "ausstehend" } }
    /// Den Inhaber entfernt niemand, andere Admins nur der Inhaber (Regel am Server): sonst stünde da eine Taste, die nie geht.
    private func canEnd(_ m: Member) -> Bool {
        guard state.lens == .admin, m.email.lowercased() != state.company?.company?.ownerEmail?.lowercased() else { return false }
        return state.company?.isOwner == true || !isLead(m)
    }

    /// Alle offenen Einladungen: angelegte Personen und reine Mail-Einladungen.
    private var waiting: [Invitation] {
        let people = pending.map { m in invitations.first { $0.id == m.id } ?? Invitation(email: m.email, name: m.name, role: m.memberRole) }
        let known = Set((state.company?.members?.items ?? []).map(\.id))
        return people + invitations.filter { !known.contains($0.id) }
    }

    /// Auch vom letzten Mal nichts da und kein Netz.
    @State private var failed = false
    private func reload() async {
        await state.refreshCompany()
        withAnimation(.schifta) { failed = state.company == nil }
        guard state.lens == .admin else { return }
        if let r: InvitationsResponse = try? await state.api.get("api/admin/invitations") { withAnimation(.schifta) { invitations = r.invitations?.items ?? [] } }
    }

    var body: some View {
        NavigationStack {
            SoftSwitch(second: mode == 1) { teamPage } b: { ChatListView(embedded: true) }
                .safeAreaInset(edge: .top, spacing: 0) { switcher }
                .pageTitle(T("Team"))
                .toolbar { MenuToolbar(); PlusToolbar(place: .team) }
        }
    }

    /// Unter der Kopfleiste, damit Profil und Plus frei bleiben; unten läuft der Grund weich aus.
    private var switcher: some View {
        // Der eine Umschalter der App: niedrig, als Glas (Stefan, 31.12.2026, 03:50).
        SegmentBar(titles: [T("Team"), state.chatUnread > 0 ? T("Chat (%d)", state.chatUnread) : T("Chat")], at: $mode)
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 4).padding(.bottom, 8)
        .background { HeadTabsGlass() }
    }

    private var teamPage: some View {
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    // Solange nichts geladen ist, wird nichts behauptet.
                    if state.company == nil, failed { LoadFailed { failed = false; Task { await reload() } }.padding(.top, 80) }
                    else if state.company == nil { SkeletonCards(count: 2, height: 160) }
                    else if members.isEmpty { EmptyState(symbol: "person.2", title: T("Noch niemand im Team")) }
                    if !busy.isEmpty { people(T("Arbeitet gerade"), busy, map: state.lens == .admin) }
                    if state.company != nil, !rest.isEmpty || state.lens == .admin { people(busy.isEmpty ? (present.count == 1 ? T("1 Person") : T("%d Leute", present.count)) : T("Nicht im Einsatz"), rest, invite: state.lens == .admin) }
                    if state.lens == .admin { invited } else if !pending.isEmpty { people(T("Eingeladen"), pending) }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 120)
            }
            .avenPullAtEnd(state.lens != .client)
            .pageBackground()
            .refreshable { await reload() }
            .task { await reload() }
            .onChange(of: showInvite) { _, on in if !on { Task { await reload() } } }
            .sheet(item: $ending) { m in
                EndSheet(what: .member(email: m.email, name: m.displayName),
                         heirs: present.filter { $0.email.lowercased() != m.email.lowercased() }.map { (email: $0.email, name: $0.displayName) }) { await reload() }
                    .environmentObject(state)
                    .presentationDetents(Metrics.tall).schiftaSheet()
            }
            .sheet(item: $opened) { i in
                InvitationSheet(invitation: i) { await reload() }
                    .environmentObject(state)
                    .presentationDetents(Metrics.tall).schiftaSheet()
            }
            .sheet(isPresented: $showInvite) { InviteSheet().schiftaSheet() }
    }

    private func people(_ title: String, _ list: [Member], map: Bool = false, invite: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).sectionHead()
                Spacer(minLength: 8)
                // Wer wo steht und den Live-Standort freigeben: eine Ebene tiefer.
                if map { NavigationLink { LiveView(embedded: true) } label: { Text(T("Karte")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).frame(minHeight: 44).contentShape(Rectangle()).padding(.vertical, -12) }.buttonStyle(PressStyle()) }
            }
            VStack(spacing: 2) {
                ForEach(list) { row($0) }
                if invite {
                    Button { Haptics.tap(); showInvite = true } label: {
                        HStack(spacing: 14) {
                            Image(systemName: "plus").font(.mark(17, .semibold)).foregroundStyle(Palette.ink).frame(width: 48, height: 48).background(Palette.fill, in: Circle())
                            Text(T("Mitarbeiter einladen")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 9).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(6).cardGround(28).environment(\.onCard, true)
        }
        .animation(.schifta, value: list.map(\.id))
    }

    /// Gesicht, Name und höchstens eine Zeile darunter: wo jemand gerade ist oder dass er zur Leitung gehört.
    @ViewBuilder private func row(_ m: Member) -> some View {
        let me = m.email.lowercased() == myEmail, on = works(m)
        let w = state.working[m.email.lowercased()]
        let place = me ? state.activeShift?.label ?? "" : w?.site ?? "", since = me ? state.activeShift?.startAt : w?.since
        let paused = me ? state.activeShift?.isPaused == true : w?.paused == true
        let content = HStack(spacing: 14) {
            Avatar(name: m.displayName, size: 48, email: m.email, opens: false, live: false).background { if on, !paused { LiveHalo(size: 48) } }
            VStack(alignment: .leading, spacing: 1) {
                Text(Who.shown(m.displayName, m.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                if on { if !place.isEmpty { Text(place).font(.pt(15, .medium)).foregroundStyle(Palette.soft) } }
                else if isLead(m) { Text(T("Leitung")).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
            }
            .lineLimit(1)
            Spacer(minLength: 8)
            if on { Text(paused ? T("Pause") : T("seit %@", Fmt.time(iso: since))).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize() }
        }
        .padding(.horizontal, 12).padding(.vertical, 9).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        // Die eigene Zeile führt zum eigenen Profil (Stefan, 26.12.2026, 11:01).
        if me { Button { Haptics.tap(); state.profileOpen = true } label: { content }.buttonStyle(PressStyle()) }
        else {
            NavigationLink { PersonProfileView(member: m) } label: { content }.buttonStyle(PressStyle())
                // Lange halten (nur Leitung): Zugang beenden, mit Vorschau auf die geplanten Einsätze (Stefan, 30.12.2026, 05:17).
                .contextMenu {
                    if canEnd(m) {
                        Button(role: .destructive) { ending = m } label: { Label(T("Zugang beenden"), systemImage: "person.badge.minus") }
                    }
                }
        }
    }

    /// Offene Einladungen: jede eine eigene runde Box. Antippen zeigt alle Einzelheiten.
    @ViewBuilder
    private var invited: some View {
        if !waiting.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(T("Eingeladen")).sectionHead()
                    CountPill(waiting.count)
                }
                VStack(spacing: 10) {
                    ForEach(waiting) { i in
                        Button { Haptics.tap(); opened = i } label: {
                            HStack(spacing: 14) {
                                Avatar(name: i.title, size: 46, email: i.email, opens: false)
                                    .opacity(0.55)
                                    .overlay { Circle().strokeBorder(Palette.ink.opacity(0.3), style: StrokeStyle(lineWidth: 1.6, dash: [4, 4])) }
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(i.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                    Label(i.line, systemImage: i.symbol).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                                }
                                Spacer(minLength: 8)
                            }
                            .padding(.horizontal, 18).padding(.vertical, 16)
                            .background { PendingGlow() }
                            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                            .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                        }
                        .buttonStyle(PressStyle())
                        .accessibilityHint(T("Zeigt alle Einzelheiten"))
                    }
                }
            }
        }
    }
}

/// Noch offen: ein heller Schein zieht langsam über den grauen Grund, solange gewartet wird.
struct PendingGlow: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        GeometryReader { g in
            TimelineView(.animation(minimumInterval: 1 / 30, paused: still)) { c in
                let t: Double = c.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 2.8) / 2.8
                let w: CGFloat = g.size.width
                ZStack(alignment: .leading) {
                    Palette.ink.opacity(0.06)
                    LinearGradient(colors: [.clear, scheme == .dark ? .white.opacity(0.1) : .white.opacity(0.85), .clear], startPoint: .leading, endPoint: .trailing)
                        .frame(width: w * 0.6).offset(x: still ? w * 0.2 : CGFloat(t) * w * 1.6 - w * 0.6)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

struct MemberCard: View {
    let member: Member
    var industry: String?
    let isMe: Bool
    let opensChat: Bool

    private var roleLabel: String {
        var parts: [String] = []
        parts.append(roleWord(memberRole: member.memberRole, role: member.role))
        if isMe { parts.append(T("Du")) }
        if member.accessState == "ausstehend" { parts.append(T("Einladung offen")) }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Card(padding: 18) {
            HStack(spacing: 14) {
                Avatar(name: member.displayName, email: member.email)
                VStack(alignment: .leading, spacing: 3) {
                    Text(Who.shown(member.displayName, member.email))
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                        .multilineTextAlignment(.leading)
                    Text(roleLabel)
                        .font(Typo.small)
                        .foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 8)
                if opensChat {
                    Image(systemName: "bubble.left.fill")
                        .font(Typo.body)
                        .foregroundStyle(Palette.faint)
                        .accessibilityLabel(T("Chat öffnen"))
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Objekte der Firma mit Adresse. Daten: `GET /api/company` (Einsatzorte)
/// und `GET /api/sites` (Adresse und Hinweis). Antippen öffnet die Karten-App.
struct SitesView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    var embedded: Bool = false
    @State private var records: [SiteRecord] = []
    @State private var editing: SiteRecord?
    @State private var creating = false
    @State private var rows: [ObjectRow] = []
    @State private var selected: ObjectRow?

    private struct Item: Identifiable {
        let name: String
        let address: String?
        let note: String?
        let lat: Double?
        let lng: Double?
        var id: String { name.lowercased() }
    }

    private var items: [Item] {
        var out: [Item] = []
        var seen = Set<String>()
        for site in state.sites {
            let record = records.first { $0.name.lowercased() == site.name.lowercased() }
            out.append(Item(name: site.name, address: site.addressLine ?? record?.address, note: record?.note, lat: site.lat, lng: site.lng))
            seen.insert(site.name.lowercased())
        }
        for record in records where !seen.contains(record.name.lowercased()) {
            out.append(Item(name: record.name, address: record.address, note: record.note, lat: nil, lng: nil))
            seen.insert(record.name.lowercased())
        }
        return out.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    var body: some View {
        if embedded {
            content
        } else {
            NavigationStack { content }
        }
    }

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if items.isEmpty {
                    if state.lens == .client { ClientNoSite() }
                    else { EmptyState(symbol: "building.2", title: T("Noch keine Objekte"), text: (state.lens == .admin ? T("Tippe oben auf das Plus und leg das erste an.") : T("Deine Leitung legt sie an."))) }
                }
                // Objekte, an denen gerade jemand arbeitet, stehen oben.
                ForEach(items.enumerated().sorted { a, b in
                    let x = busy(a.element), y = busy(b.element)
                    return x == y ? a.offset < b.offset : x
                }.map(\.element)) { item in
                    siteCard(item)
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .avenPullAtEnd()
        .pageBackground()
        .pageTitle(T("Objekte"))
        .toolbar { if !embedded { MenuToolbar(); PlusToolbar(place: .team) } }
        .refreshable { await load() }
        .task { await load() }
        .navigationDestination(item: $selected) { ObjectDetailView(row: $0) }
        .onChange(of: state.sites.count) { _, _ in Task { await load() } }
        .sheet(isPresented: $creating) { SiteEditorSheet(onDone: { Task { await load() } }).presentationDetents(Metrics.tall).schiftaSheet() }
        .sheet(item: $editing) { rec in SiteEditorSheet(existing: rec, onDone: { Task { await load() } }).presentationDetents(Metrics.tall).schiftaSheet() }
    }

    private func row(for item: Item) -> ObjectRow {
        if let r = rows.first(where: { $0.name.lowercased() == item.name.lowercased() }) { return r }
        let rec = records.first { $0.name.lowercased() == item.name.lowercased() }
        return ObjectRow(id: item.name, name: item.name, address: item.address, imageUrl: rec?.imageUrl)
    }

    private func busy(_ item: Item) -> Bool { !HereNow.people(item.name, state, known: row(for: item).liveNow ?? []).isEmpty }

    private static let tall: CGFloat = 156
    private func siteCard(_ item: Item) -> some View {
        let rec = records.first { $0.name.lowercased() == item.name.lowercased() }
        let r = row(for: item)
        let here = HereNow.people(item.name, state, known: r.liveNow ?? []), open = r.openTasks ?? 0, crew = r.crew ?? []
        // Neu 26.12.2026, 12:02: großes Bild über die ganze Kartenhöhe, Name und Adresse daneben, darunter nur, was es wirklich gibt.
        // Nullen („0 im Team, 0 offen") sagen niemandem etwas und fallen weg.
        return Button { Haptics.tap(); selected = r } label: {
            HStack(spacing: 16) {
                PlaceImage(name: item.name, imageUrl: rec?.imageUrl ?? r.imageUrl,
                           coordinate: state.sites.first { $0.name.lowercased() == item.name.lowercased() }.flatMap { s in s.lat.flatMap { la in s.lng.map { CLLocationCoordinate2D(latitude: la, longitude: $0) } } },
                           size: CGSize(width: 300, height: 400), address: item.address)
                    .frame(width: 116, height: Self.tall).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                // Alles bündig untereinander, ohne Pfeil (Stefan, 26.12.2026, 23:47): Name, Ort, wer da ist, was offen ist.
                VStack(alignment: .leading, spacing: 0) {
                    Text(item.name).font(Typo.section).tracking(-0.3).foregroundStyle(Palette.ink).minimumScaleFactor(0.8)
                    // Straße und Ort untereinander, nichts abgeschnitten; alle Karten gleich hoch und mit Luft (Stefan, 27.12.2026, 00:05).
                    Text(item.address.flatMap { $0.isEmpty ? nil : $0.replacingOccurrences(of: ", ", with: "\n", range: $0.range(of: ", ")) } ?? (state.lens == .admin ? T("Adresse fehlt") : ""))
                        .foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading).lineSpacing(1).padding(.top, 3)
                    Spacer(minLength: 12)
                    if let p = here.first {
                        HStack(spacing: 10) {
                            Avatar(name: p.name, size: 28, email: p.email, url: p.photo, live: false).background { if !p.paused { LiveHalo(size: 28) } }
                            Text(here.count > 1 ? T("%d sind da", here.count) : p.email.lowercased() == state.me?.email.lowercased() ? T("Du bist da") : T("%@ ist da", p.name.components(separatedBy: " ").first ?? p.name)).foregroundStyle(Palette.ink)
                        }
                    } else if !crew.isEmpty {
                        HStack(spacing: -7) { ForEach(crew.prefix(4)) { p in Avatar(name: p.name, size: 28, email: p.email, url: p.avatarUrl, live: false) } }.padding(.leading, -1.5)
                    } else if state.lens == .admin { Text(T("Noch niemand eingeteilt")).foregroundStyle(Palette.faint) }
                    if open > 0 {
                        // Derselbe Ring wie an der Aufgabe selbst: er füllt sich mit dem, was heute geschafft ist.
                        HStack(spacing: 10) {
                            let part = (r.todayTasks ?? 0) > 0 ? Double(r.todayDone ?? 0) / Double(r.todayTasks ?? 1) : 0
                            Circle().inset(by: 1).stroke(Palette.faint.opacity(0.42), lineWidth: 2)
                                .overlay { Circle().inset(by: 1).trim(from: 0, to: part).stroke(Palette.calm, style: StrokeStyle(lineWidth: 2.4, lineCap: .round)).rotationEffect(.degrees(-90)) }
                                .frame(width: 20, height: 20).frame(width: 28)
                            Text(open == 1 ? T("1 Aufgabe") : T("%d Aufgaben", open)).foregroundStyle(Palette.soft)
                        }
                        .padding(.top, 10)
                    }
                }
                .font(.pt(15, .medium)).lineLimit(1)
                .padding(.vertical, 7)
                .frame(maxWidth: .infinity, minHeight: Self.tall, alignment: .leading)
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(10).padding(.trailing, 6)
            .cardGround(28).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).environment(\.onCard, true)
        .contextMenu {
            if let url = mapURL(item) { Button { openURL(url) } label: { Label(T("In Karten öffnen"), systemImage: "map") } }
        }
    }

    private func mapURL(_ item: Item) -> URL? {
        var components = URLComponents(string: "https://maps.apple.com/")
        if let lat = item.lat, let lng = item.lng, !(lat == 0 && lng == 0) {
            components?.queryItems = [
                URLQueryItem(name: "ll", value: "\(lat),\(lng)"),
                URLQueryItem(name: "q", value: item.name),
            ]
            return components?.url
        }
        if let address = item.address, !address.isEmpty {
            components?.queryItems = [URLQueryItem(name: "q", value: address)]
            return components?.url
        }
        return nil
    }

    private func load() async {
        if records.isEmpty, let cached = state.api.cached(SitesResponse.self, key: "sites") {
            records = cached.sites?.items ?? []
        }
        async let company: Void = state.refreshCompany()
        if let res: SitesResponse = try? await state.api.get("api/sites", cacheKey: "sites") {
            let fresh = res.sites?.items ?? []
            if fresh != records { records = fresh }
            SiteIconStore.shared.setPhotos(fresh)
            for s in fresh { if let i = s.icon, !i.isEmpty { SiteIconStore.shared.set(s.name, i) }; if let c = SiteIconStore.parse(s.color) { SiteIconStore.shared.setColor(s.name, c) } }
        }
        if state.lens == .admin, let o: ObjectsResponse = try? await state.api.get("api/objects", cacheKey: "objects") { rows = o.objects ?? [] }
        await company
    }
}
