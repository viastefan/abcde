import SwiftUI

/// Mini-Suche unten (wie in der Festag-App): eine winzige Kapsel über der
/// Leiste. Antippen öffnet das Feld direkt über der Tastatur, darüber die Treffer.
struct MiniSearch: View {
    @EnvironmentObject private var state: AppState
    @State private var open = false
    @State private var query = ""
    @FocusState private var focused: Bool

    private struct Hit: Identifiable {
        let id: String
        let symbol: String
        let title: String
        let sub: String?
        let run: () -> Void
    }

    private var hits: [Hit] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        var out: [Hit] = []
        func go(_ r: HomeRoute) { close(); state.selectedTab = 0; state.homeRoute = r }
        let sections: [(String, String, HomeRoute)] = [
            (T("Aufgaben"), "checklist", .tasks), (T("Plan"), "calendar", .plan), (T("Stundenzettel"), "clock", .hours),
            (T("Eingang"), "tray", .inbox), (T("Objekte"), "building.2", .sites), (T("Abwesenheiten"), "airplane", .absences),
            (T("Verdienst"), "eurosign.circle", .earnings), (T("Schlüssel"), "key", .keys),
        ]
        for s in sections where q.isEmpty || s.0.lowercased().contains(q) { out.append(Hit(id: "s-" + s.0, symbol: s.1, title: s.0, sub: nil, run: { go(s.2) })) }
        guard !q.isEmpty else { return Array(out.prefix(5)) }
        for t in state.tasks where (t.title ?? "").lowercased().contains(q) {
            out.append(Hit(id: "t-" + t.id, symbol: "checkmark.circle", title: t.title ?? "", sub: T("Aufgabe"), run: { go(.tasks) }))
        }
        for s in state.sites where s.name.lowercased().contains(q) || (s.addressLine ?? "").lowercased().contains(q) {
            out.append(Hit(id: "o-" + s.name, symbol: "building.2.fill", title: s.name, sub: s.addressLine, run: { go(.sites) }))
        }
        for m in state.company?.members?.items ?? [] where m.displayName.lowercased().contains(q) || m.email.lowercased().contains(q) {
            out.append(Hit(id: "m-" + m.email, symbol: "person.fill", title: m.displayName, sub: m.email, run: { close(); state.selectedTab = 3 }))
        }
        return Array(out.prefix(7))
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            if open {
                Color.black.opacity(0.18).ignoresSafeArea().onTapGesture { close() }.transition(.opacity)
                VStack(spacing: 8) {
                    if !hits.isEmpty {
                        VStack(spacing: 0) {
                            ForEach(hits) { h in
                                Button { h.run() } label: {
                                    HStack(spacing: 12) {
                                        Image(systemName: h.symbol).font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.live).frame(width: 26)
                                        VStack(alignment: .leading, spacing: 1) {
                                            Text(h.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                            if let s = h.sub { Text(s).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                                        }
                                        Spacer(minLength: 0)
                                    }
                                    .padding(.horizontal, 16).padding(.vertical, 11).contentShape(Rectangle())
                                }.buttonStyle(.plain)
                            }
                        }
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                        .shadow(color: .black.opacity(0.12), radius: 18, y: 8)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                    }
                    HStack(spacing: 10) {
                        Image(systemName: "magnifyingglass").font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.soft)
                        TextField(T("Suchen"), text: $query).focused($focused).submitLabel(.search).font(.system(size: 17, weight: .semibold))
                        if !query.isEmpty { Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Palette.faint) } }
                    }
                    .padding(.horizontal, 16).frame(height: 48)
                    .background(.regularMaterial, in: Capsule())
                    .shadow(color: .black.opacity(0.12), radius: 14, y: 6)
                }
                .padding(.horizontal, 14).padding(.bottom, 8)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            } else {
                Button { withAnimation(.schifta) { open = true }; focused = true } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "magnifyingglass").font(.system(size: 12, weight: .bold))
                        Text(T("Suchen")).font(.system(size: 12, weight: .bold))
                    }
                    .foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(height: 29)
                    .background(.regularMaterial, in: Capsule())
                    .shadow(color: .black.opacity(0.08), radius: 6, y: 2)
                }
                .buttonStyle(PressStyle())
                .padding(.bottom, 56)
                .transition(.opacity)
            }
        }
        .animation(.schifta, value: open)
        .animation(.schifta, value: query)
    }

    private func close() {
        focused = false
        query = ""
        withAnimation(.schifta) { open = false }
    }
}
