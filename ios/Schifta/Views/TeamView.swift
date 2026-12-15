import SwiftUI
import UIKit

/// Team der Firma. Daten: `GET /api/company` (Mitglieder mit Rolle).
/// Antippen öffnet den Chat mit der Person.
struct TeamView: View {
    @EnvironmentObject private var state: AppState

    private var members: [Member] { state.company?.members?.items ?? [] }
    private var myEmail: String { state.me?.email.lowercased() ?? "" }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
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
            .navigationTitle(members.count > 1 ? T("%d im Team", members.count) : T("Team"))
            .toolbar { ToolbarItem(placement: .topBarLeading) { MenuButton() }; ToolbarItem(placement: .topBarTrailing) { PlusMenu() } }
            .refreshable { await state.refreshCompany() }
            .task { await state.refreshCompany() }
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
                    EmptyState(symbol: "building.2", title: T("Noch keine Objekte"), text: T("Objekte sind die Orte, an denen gearbeitet wird. Die Leitung legt sie an."))
                }
                ForEach(items) { item in
                    if let url = mapURL(item) {
                        Button {
                            openURL(url)
                        } label: {
                            siteCard(item, opensMap: true)
                        }
                        .buttonStyle(PressStyle())
                        .accessibilityHint(T("In Karten öffnen"))
                    } else {
                        siteCard(item, opensMap: false)
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(T("Objekte"))
        .toolbar { if !embedded { ToolbarItem(placement: .topBarLeading) { MenuButton() }; ToolbarItem(placement: .topBarTrailing) { PlusMenu() } } }
        .refreshable { await load() }
        .task { await load() }
    }

    private func siteCard(_ item: Item, opensMap: Bool) -> some View {
        Card(padding: 18) {
            HStack(alignment: .top, spacing: 14) {
                Image(systemName: "building.2.fill")
                    .font(.system(.title3, design: .default, weight: .semibold))
                    .foregroundStyle(Palette.primary)
                    .frame(width: 30)
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.name)
                        .font(Typo.strong)
                        .foregroundStyle(Palette.ink)
                        .multilineTextAlignment(.leading)
                    if let address = item.address, !address.isEmpty {
                        Text(address)
                            .font(Typo.body)
                            .foregroundStyle(Palette.soft)
                            .multilineTextAlignment(.leading)
                    }
                    if let note = item.note, !note.isEmpty {
                        Text(note)
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 8)
                if opensMap {
                    Image(systemName: "map.fill")
                        .font(Typo.body)
                        .foregroundStyle(Palette.faint)
                }
            }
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
        }
        await company
    }
}
