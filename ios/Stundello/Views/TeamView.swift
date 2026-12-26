import SwiftUI
import MapKit
import UIKit

/// Team der Firma. Daten: `GET /api/company` (Mitglieder mit Rolle).
/// Antippen öffnet den Chat mit der Person.
struct TeamView: View {
    @EnvironmentObject private var state: AppState

    @State private var showInvite = false
    @State private var opened: Invitation?
    /// Einladungen an Adressen, die noch kein Konto in der Firma haben (Link per Mail).
    @State private var invitations: [Invitation] = []
    @State private var appeared = false
    @State private var groups: [ChatPerson] = []
    @AppStorage("schifta.team.mode") private var mode = 0
    private var members: [Member] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" } }
    private var myEmail: String { state.me?.email.lowercased() ?? "" }
    private func isLead(_ m: Member) -> Bool { m.memberRole == "admin" || m.role == "lead" }
    private var leads: [Member] { members.filter { isLead($0) } }
    private var active: [Member] { members.filter { !isLead($0) && $0.accessState != "ausstehend" } }
    private var pending: [Member] { members.filter { !isLead($0) && $0.accessState == "ausstehend" } }

    /// Alle offenen Einladungen: angelegte Personen und reine Mail-Einladungen.
    private var waiting: [Invitation] {
        let people = pending.map { m in invitations.first { $0.id == m.id } ?? Invitation(email: m.email, name: m.name, role: m.memberRole) }
        let known = Set((state.company?.members?.items ?? []).map(\.id))
        return people + invitations.filter { !known.contains($0.id) }
    }

    private func reload() async {
        await state.refreshCompany()
        if groups.isEmpty { groups = (state.api.cached(ChatOverview.self, key: "chat")?.conversations?.items ?? []).map(\.person) }
        if let r: ChatOverview = try? await state.api.get("api/chat", cacheKey: "chat") { withAnimation(.schifta) { groups = (r.conversations?.items ?? []).map(\.person) } }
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
        Picker("", selection: $mode) {
            Text(T("Team")).tag(0)
            Text(state.chatUnread > 0 ? T("Chat (%d)", state.chatUnread) : T("Chat")).tag(1)
        }
        .pickerStyle(.segmented)
        // Fester Grund: Schrift, die darunter durchläuft, stand sonst im Schalter (26.12.2026, 15:22).
        .background(Palette.paper, in: Capsule())
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 4).padding(.bottom, 8)
        .background { HeadTabsGlass() }
    }

    private var teamPage: some View {
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    hero
                    if state.lens == .admin { TeamNowSection(members: members) }
                    if members.isEmpty {
                        EmptyState(symbol: "person.2", title: T("Noch niemand im Team"))
                    }
                    rooms
                    group(T("Leitung"), leads)
                    group(T("Im Team"), active)
                    if state.lens == .admin { invited } else { group(T("Eingeladen"), pending, hint: T("Hat sich noch nicht angemeldet")) }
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
            .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { appeared = true } }
            .sheet(item: $opened) { i in
                InvitationSheet(invitation: i) { await reload() }
                    .environmentObject(state)
                    .presentationDetents(Metrics.tall).schiftaSheet()
            }
            .sheet(isPresented: $showInvite) { InviteSheet().presentationDetents(Metrics.tall).schiftaSheet() }
    }

    /// Das Team auf einen Blick (Stefan, 26.12.2026, 15:22: „besser machen"): jedes Gesicht frei mit seinem Namen darunter, wer arbeitet, leuchtet grün.
    /// Am Ende der freie Platz zum Einladen, einmal statt als Kreis und noch einmal als Taste. Ein Tipp auf ein Gesicht öffnet das Profil.
    private var hero: some View {
        let lead = state.lens == .admin
        let shown = Array(members.prefix(members.count > 4 ? 3 : 4)), rest = members.count - shown.count
        return VStack(alignment: .leading, spacing: 20) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(members.count < 2 ? T("Dein Team") : T("%d Leute", members.count)).font(.pt(30, .heavy)).tracking(-0.9).lineLimit(1)
                Spacer(minLength: 0)
                if !waiting.isEmpty { Text(T("%d eingeladen", waiting.count)).font(.pt(15, .medium)).opacity(0.82).lineLimit(1) }
            }
            HStack(alignment: .top, spacing: 0) {
                ForEach(Array(shown.enumerated()), id: \.element.id) { i, m in
                    faceLink(m)
                        .offset(y: appeared ? 0 : 12).opacity(appeared ? 1 : 0)
                        .animation(.spring(response: 0.5, dampingFraction: 0.78).delay(Double(i) * 0.05), value: appeared)
                }
                if rest > 0 {
                    slot(T("Weitere")) { Text("+\(rest)").font(.pt(17, .bold)).frame(width: 54, height: 54).background(Palette.wellKey, in: Circle()) }
                }
                if lead {
                    Button { Haptics.tap(); showInvite = true } label: {
                        slot(T("Einladen")) {
                            Image(systemName: "plus").font(.mark(18, .semibold)).frame(width: 54, height: 54)
                                .background { Circle().fill(Palette.wellKey) }
                                .overlay { Circle().strokeBorder(Palette.ink.opacity(0.28), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [4, 5])) }
                        }
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Mitarbeiter einladen"))
                }
                if shown.count + (rest > 0 ? 1 : 0) + (lead ? 1 : 0) < 5 { Spacer(minLength: 0) }
            }
            // Das erste Gesicht steht bündig unter der Überschrift.
            .padding(.horizontal, -5)
        }
        .foregroundStyle(Palette.ink)
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(radius: 28) }
    }

    private func slot<V: View>(_ name: String, @ViewBuilder _ face: () -> V) -> some View {
        VStack(spacing: 7) {
            face()
            Text(name).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: 66).contentShape(Rectangle())
    }

    @ViewBuilder private func faceLink(_ m: Member) -> some View {
        let me = m.email.lowercased() == myEmail
        let works = me ? state.activeShift != nil : state.working[m.email.lowercased()] != nil
        let face = slot(me ? T("Du") : (m.displayName.components(separatedBy: " ").first ?? m.displayName)) {
            Avatar(name: m.displayName, size: 54, email: m.email, live: false)
                .opacity(m.accessState == "ausstehend" ? 0.55 : 1)
                .background { if works { LiveHalo(size: 54) } }
        }
        if me { Button { Haptics.tap(); state.profileOpen = true } label: { face }.buttonStyle(PressStyle()) }
        else { NavigationLink { PersonProfileView(member: m) } label: { face }.buttonStyle(PressStyle()) }
    }

    /// Gruppen je Objekt mit eigenem Namen. Ein Tipp öffnet das Gespräch, dort ändert der Stift den Namen.
    @ViewBuilder private var rooms: some View {
        let list = groups.filter { $0.isRoom && $0.site != nil }
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Gruppen")).sectionHead()
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(list) { g in
                            NavigationLink { ChatThreadView(person: g) } label: {
                                VStack(alignment: .leading, spacing: 14) {
                                    HStack(alignment: .top) {
                                        SitePhotoBadge(name: g.site ?? "", size: 44)
                                        Spacer(minLength: 0)
                                        HStack(spacing: -9) { ForEach((g.members ?? []).prefix(3), id: \.email) { p in Avatar(name: p.name ?? "", size: 28, email: p.email).overlay(Circle().strokeBorder(Palette.surface, lineWidth: 2)) } }
                                    }
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(g.displayName).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                        Text(g.displayName == g.site ? T("%d Personen", g.members?.count ?? 0) : (g.site ?? "")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                                    }
                                }
                                .padding(16).frame(width: 190, alignment: .leading)
                                .cardGround(26)
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                }
                .scrollClipDisabled()
            }
        }
    }

    /// Offene Einladungen: jede eine eigene runde Box. Antippen zeigt alle Einzelheiten.
    @ViewBuilder
    private var invited: some View {
        if !waiting.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Text(T("Eingeladen")).sectionHead()
                    Text("\(waiting.count)").font(.pt(18, .heavy)).foregroundStyle(Palette.faint)
                }
                VStack(spacing: 10) {
                    ForEach(waiting) { i in
                        Button { Haptics.tap(); opened = i } label: {
                            HStack(spacing: 14) {
                                Avatar(name: i.title, size: 46, email: i.email)
                                    .opacity(0.55)
                                    .overlay { Circle().strokeBorder(Palette.ink.opacity(0.3), style: StrokeStyle(lineWidth: 1.6, dash: [4, 4])) }
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(i.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                    Label(i.line, systemImage: i.symbol).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                                }
                                Spacer(minLength: 8)
                                Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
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

    @ViewBuilder
    private func group(_ title: String, _ list: [Member], hint: String? = nil) -> some View {
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Text(title).sectionHead()
                    Text("\(list.count)").font(Typo.heading).foregroundStyle(Palette.faint)
                    Spacer()
                }
                if let hint { Text(hint).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, -6) }
                if list.allSatisfy({ $0.accessState == "ausstehend" }) && hint != nil {
                    // Offene Einladungen: jede eine eigene runde Box, der Schein füllt sie ganz.
                    VStack(spacing: 10) {
                        ForEach(list) { m in
                            row(m)
                                .padding(6)
                                .background { PendingGlow() }
                                .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                        }
                    }
                } else {
                    VStack(spacing: 4) {
                        ForEach(list) { m in row(m) }
                    }
                    .padding(6)
                    .cardGround(26).environment(\.onCard, true)
                }
            }
        }
    }

    @ViewBuilder
    private func row(_ m: Member) -> some View {
        let me = m.email.lowercased() == myEmail
        let waiting = m.accessState == "ausstehend"
        let content = HStack(spacing: 14) {
            Avatar(name: m.displayName, size: 46, email: m.email)
                .opacity(waiting ? 0.55 : 1)
                .overlay { if waiting { Circle().strokeBorder(Palette.ink.opacity(0.3), style: StrokeStyle(lineWidth: 1.6, dash: [4, 4])) } }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(m.displayName).font(Typo.strong).foregroundStyle(waiting ? Palette.soft : Palette.ink).lineLimit(1)
                    if me { Text(T("Du")).font(.pt(14, .heavy)).foregroundStyle(Palette.live)
                        .padding(.horizontal, 8).padding(.vertical, 3).background(Palette.live.opacity(0.12), in: Capsule()) }
                }
                if waiting { Label(T("Anmeldung offen"), systemImage: "hourglass").font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                else if let w = state.working[m.email.lowercased()] { Text([w.site ?? "", w.paused == true ? T("Pause") : T("seit %@", Fmt.time(iso: w.since ?? ""))].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                else { Text(m.email).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
            }
            Spacer(minLength: 8)
            RowArrow().accessibilityHidden(true)
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .contentShape(Rectangle())
        if me {
            // Die eigene Zeile führt zum eigenen Profil (Stefan, 26.12.2026, 11:01).
            Button { Haptics.tap(); state.profileOpen = true } label: { content }.buttonStyle(PressStyle())
        } else {
            NavigationLink {
                PersonProfileView(member: m)
            } label: { content }
            .buttonStyle(PressStyle())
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
        switch member.memberRole {
        case "admin": parts.append(T("Leitung"))
        case "client": parts.append(T("Auftraggeber"))
        default: parts.append(member.role == "lead" ? T("Leitung") : workerWord(industry))
        }
        if isMe { parts.append(T("Du")) }
        if member.accessState == "ausstehend" { parts.append(T("Einladung offen")) }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        Card(padding: 18) {
            HStack(spacing: 14) {
                Avatar(name: member.displayName, email: member.email)
                VStack(alignment: .leading, spacing: 3) {
                    Text(member.displayName)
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
                    EmptyState(symbol: "building.2", title: T("Noch keine Objekte"), text: (state.lens == .admin ? T("Tippe oben auf das Plus und leg das erste an.") : T("Deine Leitung legt sie an.")))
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
        .avenPullAtEnd(state.lens != .client)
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

    private func siteCard(_ item: Item) -> some View {
        let rec = records.first { $0.name.lowercased() == item.name.lowercased() }
        let r = row(for: item)
        let here = HereNow.people(item.name, state, known: r.liveNow ?? []), open = r.openTasks ?? 0, crew = r.crew ?? []
        // Neu 26.12.2026, 12:02: großes Bild über die ganze Kartenhöhe, Name und Adresse daneben, darunter nur, was es wirklich gibt.
        // Nullen („0 im Team, 0 offen") sagen niemandem etwas und fallen weg.
        return Button { Haptics.tap(); selected = r } label: {
            VStack(spacing: 12) {
            HStack(spacing: 16) {
                PlaceImage(name: item.name, imageUrl: rec?.imageUrl ?? r.imageUrl,
                           coordinate: state.sites.first { $0.name.lowercased() == item.name.lowercased() }.flatMap { s in s.lat.flatMap { la in s.lng.map { CLLocationCoordinate2D(latitude: la, longitude: $0) } } },
                           size: CGSize(width: 240, height: 240), address: item.address)
                    .frame(width: 104, height: 104).clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.name).font(Typo.section).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    if let address = item.address, !address.isEmpty {
                        Text(address).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).lineLimit(2)
                    } else if state.lens == .admin {
                        Text(T("Adresse fehlt")).font(Typo.small).foregroundStyle(Palette.faint)
                    }
                    Spacer(minLength: 6)
                    HStack(spacing: 10) {
                        // Wer da ist, steht mit Gesicht und Namen in einer eigenen Zeile unter dem Bild.
                        if !here.isEmpty { EmptyView() } else if !crew.isEmpty {
                            HStack(spacing: -7) {
                                ForEach(crew.prefix(4)) { p in
                                    Avatar(name: p.name, size: 26, email: p.email, url: p.avatarUrl).padding(1.5).background(Palette.surface, in: Circle())
                                }
                            }
                        } else if state.lens == .admin {
                            Text(T("Noch niemand eingeteilt")).foregroundStyle(Palette.faint).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        Spacer(minLength: 0)
                        if open > 0 {
                            // Eine blaue Zahl allein sagte nicht, was gemeint ist (Stefan, 26.12.2026, 17:11).
                            Text(open == 1 ? T("1 Aufgabe") : T("%d Aufgaben", open)).foregroundStyle(Palette.soft).lineLimit(1)
                                .accessibilityLabel(open == 1 ? T("1 offene Aufgabe") : T("%@ offene Aufgaben", "\(open)"))
                        }
                    }
                    .font(.pt(14, .semibold))
                }
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, alignment: .leading)
                RowArrow()
            }
            .fixedSize(horizontal: false, vertical: true)
            if !here.isEmpty { HereNow(site: item.name, known: r.liveNow ?? []).padding(.leading, 6).padding(.bottom, 4).transition(.opacity) }
            }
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
