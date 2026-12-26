import SwiftUI

/// Wer gerade an EINEM Objekt arbeitet: Gesicht, Name, seit wann. Steht in der Objektliste und oben auf der Objektseite
/// (Stefan, 26.12.2026, 22:17: „Wo sehe ich hier direkt, wer gerade vor Ort ist?"). Die Daten kommen laufend aus `AppState.working`.
struct HereNow: View {
    @EnvironmentObject private var state: AppState
    let site: String
    /// Was die Objektliste vom Server schon weiß, bis der laufende Stand da ist.
    var known: [ObjPerson] = []
    var face: CGFloat = 34

    struct Who: Identifiable { let name: String; let email: String; let photo: String?; let since: String; let paused: Bool; var id: String { email.lowercased() } }

    static func people(_ site: String, _ state: AppState, known: [ObjPerson] = []) -> [Who] {
        let key = site.trimmingCharacters(in: .whitespaces).lowercased()
        let team = state.company?.members?.items ?? []
        let live = state.working.values.filter { ($0.site ?? "").trimmingCharacters(in: .whitespaces).lowercased() == key }.map { w in
            Who(name: team.first { $0.email.lowercased() == w.email.lowercased() }?.displayName ?? w.email, email: w.email, photo: nil, since: w.since ?? "", paused: w.paused == true)
        }
        if !live.isEmpty { return live.sorted { $0.since < $1.since } }
        // Kennt die App den laufenden Stand schon, zählt nur er: sonst stünde jemand noch da, der längst weg ist.
        if !state.working.isEmpty { return [] }
        return known.map { Who(name: $0.name, email: $0.email, photo: $0.avatarUrl, since: $0.startAt ?? "", paused: $0.paused == true) }
    }

    var body: some View {
        VStack(spacing: 10) {
            ForEach(Self.people(site, state, known: known)) { p in
                HStack(spacing: 11) {
                    Avatar(name: p.name, size: face, email: p.email, url: p.photo, live: false)
                        .overlay(alignment: .bottomTrailing) {
                            if !p.paused { LiveDot(size: 9).padding(2).background(Palette.surface, in: Circle()).offset(x: 2, y: 2) }
                        }
                    Text(p.email.lowercased() == state.me?.email.lowercased() ? T("Du bist da") : T("%@ ist da", p.name.components(separatedBy: " ").first ?? p.name))
                        .font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Spacer(minLength: 8)
                    Text(p.paused ? T("Pause") : p.since.isEmpty ? "" : T("seit %@", Fmt.time(iso: p.since))).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// „Jetzt vor Ort" auf der Team-Seite (Stefan, 16.12.2026): je Gebäude eine Karte mit den Menschen,
/// die dort gerade arbeiten. Arbeitet niemand, fehlt der ganze Abschnitt.
struct TeamNowSection: View {
    @EnvironmentObject private var state: AppState
    let members: [Member]

    private struct Person: Identifiable { let member: Member; let now: WorkingNow; var id: String { member.id } }
    private struct Place: Identifiable { let name: String; let people: [Person]; var id: String { name.lowercased() } }

    private var places: [Place] {
        let busy: [Person] = members.compactMap { m in state.working[m.email.lowercased()].map { Person(member: m, now: $0) } }
        return Dictionary(grouping: busy) { ($0.now.site ?? "").trimmingCharacters(in: .whitespaces).lowercased() }
            .map { _, people in
                Place(name: (people.first?.now.site ?? "").trimmingCharacters(in: .whitespaces), people: people.sorted { ($0.now.since ?? "") < ($1.now.since ?? "") })
            }
            .sorted { $0.people.count == $1.people.count ? $0.name < $1.name : $0.people.count > $1.people.count }
    }

    var body: some View {
        let all = places
        if !all.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Jetzt vor Ort")).sectionHead()
                ForEach(all) { card($0) }
            }
            .transition(.opacity)
        }
    }

    private func card(_ p: Place) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                if p.name.isEmpty {
                    Image(systemName: "mappin").font(.mark(20, .bold)).foregroundStyle(Palette.ink).frame(width: 54, height: 54)
                        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                } else { SitePhotoBadge(name: p.name, size: 54) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(p.name.isEmpty ? T("Ohne Objekt") : p.name).font(.pt(19, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1)
                    let town = state.sites.first { $0.name.lowercased() == p.id }?.addressLine ?? ""
                    if !town.isEmpty { Text(town).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                Spacer(minLength: 0)
            }
            VStack(spacing: 10) {
                ForEach(p.people) { who in
                    HStack(spacing: 12) {
                        Avatar(name: who.member.displayName, size: 40, email: who.member.email)
                        Text(who.member.displayName).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        Spacer(minLength: 8)
                        Text(who.now.paused == true ? T("Pause") : T("seit %@", Fmt.time(iso: who.now.since ?? "")))
                            .font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
    }
}
