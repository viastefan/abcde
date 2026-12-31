import SwiftUI

/// Jemand ist dabei (Stefan, 15.12.2026): angenommene Einladungen erscheinen in allen
/// Konten als Glas-Bild wie „Schicht beendet". Gleich wie `JoinOverlay.tsx` im Web.
struct JoinOverlay: View {
    @EnvironmentObject private var state: AppState
    let item: AppNotification
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var calm

    private var mine: Bool { item.ref?.mine == true }

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                // Zwei kleine Profile, die ruhig umeinander kreisen, wie beim Einladen (Stefan, 30.12.2026, 03:11: der große Kreis mit
                // Buchstaben und der große Haken sahen schlecht aus).
                // Die Leitung sieht ihr ganzes Team kreisen, nicht nur zwei (M16, 30.12.2026).
                if mine { pair.frame(height: 150) } else { team.frame(height: 220) }
                Text(item.title ?? "").font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.center).padding(.top, 22)
                Text(item.body ?? "").font(.pt(16, .regular)).foregroundStyle(Palette.soft).lineSpacing(3)
                    .multilineTextAlignment(.center).padding(.top, 10).padding(.horizontal, 8)
                if let site = item.ref?.site, !site.isEmpty {
                    Text(site).font(.pt(15, .semibold)).foregroundStyle(Spark.blue).lineLimit(1)
                        .padding(.horizontal, 14).frame(minHeight: 34)
                        .background(Spark.blue.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .padding(.top, 16)
                }
                Spacer(minLength: 0)
                Button { close(); if !mine { state.openChat() } } label: {
                    Text(mine ? T("Los geht's") : T("Hallo sagen")).font(.pt(18, .heavy)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                }.buttonStyle(PressStyle())
                if !mine {
                    Button { close() } label: { Text(T("Später")).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50) }
                        .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 12)
            .opacity(shown ? 1 : 0).offset(y: shown ? 0 : 18)
        }
        // Die neue Person steht oft noch nicht in der Liste.
        .task { if !mine { await state.refreshCompany() } }
        .onAppear {
            withAnimation(.spring(response: 0.6, dampingFraction: 0.78)) { shown = true }
            Haptics.notify(.success)
        }
    }

    /// Wer mit wem: bei mir ich und wer eingeladen hat, bei der Leitung sie und die neue Person.
    private var pair: some View {
        let otherMail = mine ? item.ref?.by : item.ref?.email
        let otherName = mine ? (item.ref?.byName ?? item.ref?.company ?? "") : (item.ref?.name ?? (item.body ?? "").components(separatedBy: " hat ").first ?? "")
        return TimelineView(.animation(minimumInterval: 1 / 60, paused: calm)) { ctx in
            let a = calm ? 0 : ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600) * 0.55
            ZStack {
                disc(Avatar(name: state.me?.name ?? "", size: 62, email: state.me?.email, opens: false, live: false))
                    .offset(x: CGFloat(cos(a)) * 30, y: CGFloat(sin(a)) * 12).zIndex(sin(a) > 0 ? 2 : 1)
                disc(Avatar(name: otherName, size: 62, email: otherMail, opens: false, live: false))
                    .offset(x: CGFloat(cos(a + .pi)) * 30, y: CGFloat(sin(a + .pi)) * 12).zIndex(sin(a) > 0 ? 1 : 2)
            }
        }
        .scaleEffect(shown ? 1 : 0.6)
        .accessibilityHidden(true)
    }
    private struct Face: Identifiable { let id: String; let name: String; let email: String? }

    /// Die neue Person zuerst, dann ich, dann alle anderen aus dem Team. Ab neun Leuten: sieben Gesichter und „+n".
    private var faces: (shown: [Face], more: Int) {
        let new = (item.ref?.email ?? "").lowercased(), me = (state.me?.email ?? "").lowercased()
        let members = state.company?.members?.items ?? []
        var all: [Face] = []
        if !new.isEmpty {
            all.append(Face(id: new, name: item.ref?.name ?? members.first { $0.email.lowercased() == new }?.displayName ?? new, email: item.ref?.email))
        }
        if !me.isEmpty, me != new { all.append(Face(id: me, name: state.me?.name ?? me, email: state.me?.email)) }
        for m in members where m.memberRole != "client" && m.email.lowercased() != new && m.email.lowercased() != me {
            all.append(Face(id: m.email.lowercased(), name: m.displayName, email: m.email))
        }
        return all.count > 8 ? (Array(all.prefix(7)), all.count - 7) : (all, 0)
    }

    private var team: some View {
        let f = faces, count = f.shown.count + (f.more > 0 ? 1 : 0)
        let size: CGFloat = count > 5 ? 52 : 62, radius: CGFloat = count < 3 ? 36 : count < 5 ? 62 : 80
        return TimelineView(.animation(minimumInterval: 1 / 60, paused: calm)) { ctx in
            let turn = calm ? 0 : ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600) * 0.32
            ZStack {
                ForEach(Array(f.shown.enumerated()), id: \.element.id) { i, face in
                    let a = turn + Double(i) / Double(max(1, count)) * 2 * Double.pi - Double.pi / 2
                    disc(Avatar(name: face.name, size: size, email: face.email, opens: false, live: false))
                        .offset(x: CGFloat(cos(a)) * radius, y: CGFloat(sin(a)) * radius)
                }
                if f.more > 0 {
                    let a = turn + Double(f.shown.count) / Double(count) * 2 * Double.pi - Double.pi / 2
                    disc(Text(verbatim: "+\(f.more)").font(.fixed(17, .bold)).foregroundStyle(Palette.soft).frame(width: size, height: size).background(Palette.fill, in: Circle()))
                        .offset(x: CGFloat(cos(a)) * radius, y: CGFloat(sin(a)) * radius)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .scaleEffect(shown ? 1 : 0.6)
        .accessibilityHidden(true)
    }

    private func disc<V: View>(_ v: V) -> some View {
        // Bilder nie mit hellem Rand, Figuren stehen frei (Stefan, 30.12.2026, 14:24 und 31.12.2026, 05:15). Tiefe nur über den Schatten.
        v.shadow(color: .black.opacity(0.10), radius: 6, y: 3)
    }

    private func close() {
        let id = item.id, welcome = mine
        withAnimation(.schifta) { state.joinNews = nil }
        Task {
            _ = try? await state.api.raw("PATCH", "api/notifications", body: ["action": "read", "ids": [id]])
            await state.refreshBadges()
            // Frisch dabei: gleich zeigen, was noch zu unterschreiben ist (J3).
            if welcome {
                await StartPapersStore.shared.load(state, force: true)
                if (StartPapersStore.shared.data?.open ?? 0) > 0, state.noteTarget == nil { state.noteTarget = .before }
            }
        }
    }
}
