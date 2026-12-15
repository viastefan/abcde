import SwiftUI
import UIKit

/// Team der Firma. Daten: `GET /api/company` (Mitglieder mit Rolle).
/// Antippen öffnet den Chat mit der Person.
struct TeamView: View {
    @EnvironmentObject private var state: AppState

    @State private var showInvite = false
    private var members: [Member] { state.company?.members?.items ?? [] }
    private var myEmail: String { state.me?.email.lowercased() ?? "" }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if state.lens == .admin {
                        Button { showInvite = true } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "person.badge.plus").font(.system(size: 20, weight: .bold)).foregroundStyle(.white)
                                    .frame(width: 44, height: 44).background(Palette.live, in: Circle())
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(T("Mitarbeiter einladen")).font(Typo.strong).foregroundStyle(Palette.ink)
                                    Text(T("Name und E-Mail, der Rest geht per Mail")).font(Typo.small).foregroundStyle(Palette.soft)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.faint)
                            }
                            .padding(16).background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                        }.buttonStyle(PressStyle())
                    }
                    if members.isEmpty {
                        EmptyState(symbol: "person.2", title: T("Noch niemand im Team"))
                    }
                    ForEach(members) { member in
                        if member.id != myEmail, member.memberRole != "client" {
                            NavigationLink {
                                ChatThreadView(person: ChatPerson(name: member.name, email: member.email, role: member.role))
                            } label: {
                                MemberCard(member: member, isMe: false, opensChat: true)
                            }
                            .buttonStyle(PressStyle())
                        } else {
                            MemberCard(member: member, isMe: member.id == myEmail, opensChat: false)
                        }
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
            }
            .pageBackground()
            .pageTitle(members.count > 1 ? T("%d im Team", members.count) : T("Team"))
            .toolbar { MenuToolbar(); PlusToolbar() }
            .refreshable { await state.refreshCompany() }
            .task { await state.refreshCompany() }
            .sheet(isPresented: $showInvite) { InviteSheet().presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
        }
    }
}

struct MemberCard: View {
    let member: Member
    let isMe: Bool
    let opensChat: Bool

    private var roleLabel: String {
        var parts: [String] = []
        switch member.memberRole {
        case "admin": parts.append(T("Leitung"))
        case "client": parts.append(T("Auftraggeber"))
        default: parts.append(member.role == "lead" ? T("Leitung") : T("Mitarbeit"))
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
                if state.lens == .admin {
                    Button { creating = true } label: {
                        Label(T("Neues Objekt anlegen"), systemImage: "plus").font(.system(size: 16, weight: .heavy)).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 52).background(Palette.live, in: Capsule())
                    }.buttonStyle(PressStyle())
                }
                if items.isEmpty {
                    EmptyState(symbol: "building.2", title: T("Noch keine Objekte"), text: T("Objekte sind die Orte, an denen gearbeitet wird. Die Leitung legt sie an."))
                }
                ForEach(items) { item in
                    siteCard(item)
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Objekte"))
        .toolbar { if !embedded { MenuToolbar(); PlusToolbar() } }
        .refreshable { await load() }
        .task { await load() }
        .navigationDestination(item: $selected) { ObjectDetailView(row: $0) }
        .sheet(isPresented: $creating) { SiteEditorSheet(onDone: { Task { await load() } }).presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
        .sheet(item: $editing) { rec in SiteEditorSheet(existing: rec, onDone: { Task { await load() } }).presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
    }

    private func row(for item: Item) -> ObjectRow {
        if let r = rows.first(where: { $0.name.lowercased() == item.name.lowercased() }) { return r }
        let rec = records.first { $0.name.lowercased() == item.name.lowercased() }
        return ObjectRow(id: item.name, name: item.name, address: item.address, imageUrl: rec?.imageUrl)
    }

    private func siteCard(_ item: Item) -> some View {
        let rec = records.first { $0.name.lowercased() == item.name.lowercased() }
        let r = row(for: item)
        return HStack(spacing: 12) {
            Button { selected = r } label: {
                HStack(alignment: .center, spacing: 14) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Palette.live.opacity(0.12))
                        if let url = absoluteURL(rec?.imageUrl ?? r.imageUrl) {
                            AsyncImage(url: url) { ph in if let img = ph.image { img.resizable().scaledToFill() } else { Image("i3d-objekte").resizable().scaledToFit().padding(12) } }
                        } else {
                            Image("i3d-objekte").resizable().scaledToFit().padding(12)
                        }
                    }
                    .frame(width: 68, height: 68).clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.name).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).lineLimit(2)
                        if let address = item.address, !address.isEmpty {
                            Text(address).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).lineLimit(2)
                        }
                        if r.team != nil || r.openTasks != nil {
                            Text([r.team.map { "\($0) " + T("im Team") }, r.openTasks.map { "\($0) " + T("offen") }].compactMap { $0 }.joined(separator: " · "))
                                .font(.system(size: 12.5, weight: .semibold)).foregroundStyle(Palette.live)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if let url = mapURL(item) {
                Button { openURL(url) } label: {
                    Image(systemName: "map.fill").font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
                        .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("In Karten öffnen"))
            }
        }
        .padding(14)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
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
        }
        if state.lens == .admin, let o: ObjectsResponse = try? await state.api.get("api/objects", cacheKey: "objects") { rows = o.objects ?? [] }
        await company
    }
}
