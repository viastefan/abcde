import SwiftUI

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
                Text(T("Jetzt vor Ort")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).accessibilityAddTraits(.isHeader)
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
                            .font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft).lineLimit(1)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }
}
