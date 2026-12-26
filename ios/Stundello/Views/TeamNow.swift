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
