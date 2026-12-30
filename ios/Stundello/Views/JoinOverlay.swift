import SwiftUI

/// Jemand ist dabei (Stefan, 15.12.2026): angenommene Einladungen erscheinen in allen
/// Konten als Glas-Bild wie „Schicht beendet". Gleich wie `JoinOverlay.tsx` im Web.
struct JoinOverlay: View {
    @EnvironmentObject private var state: AppState
    let item: AppNotification
    @State private var shown = false

    private var mine: Bool { item.ref?.mine == true }

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                // Zwei kleine Profile, die ruhig umeinander kreisen, wie beim Einladen (Stefan, 30.12.2026, 03:11: der große Kreis mit
                // Buchstaben und der große Haken sahen schlecht aus).
                pair.frame(height: 150)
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
        .onAppear {
            withAnimation(.spring(response: 0.6, dampingFraction: 0.78)) { shown = true }
            Haptics.notify(.success)
        }
    }

    /// Wer mit wem: bei mir ich und wer eingeladen hat, bei der Leitung sie und die neue Person.
    private var pair: some View {
        let otherMail = mine ? item.ref?.by : item.ref?.email
        let otherName = mine ? (item.ref?.byName ?? item.ref?.company ?? "") : (item.ref?.name ?? (item.body ?? "").components(separatedBy: " hat ").first ?? "")
        return TimelineView(.animation(minimumInterval: 1 / 60)) { ctx in
            let a = ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600) * 0.55
            ZStack {
                disc(Avatar(name: state.me?.name ?? "", size: 62, email: state.me?.email, live: false))
                    .offset(x: CGFloat(cos(a)) * 30, y: CGFloat(sin(a)) * 12).zIndex(sin(a) > 0 ? 2 : 1)
                disc(Avatar(name: otherName, size: 62, email: otherMail, opens: false, live: false))
                    .offset(x: CGFloat(cos(a + .pi)) * 30, y: CGFloat(sin(a + .pi)) * 12).zIndex(sin(a) > 0 ? 1 : 2)
            }
        }
        .scaleEffect(shown ? 1 : 0.6)
        .accessibilityHidden(true)
    }
    private func disc<V: View>(_ v: V) -> some View {
        v.background(Palette.fill, in: Circle()).padding(3).background(Palette.paper, in: Circle()).shadow(color: .black.opacity(0.08), radius: 6, y: 3)
    }

    private func close() {
        let id = item.id
        withAnimation(.schifta) { state.joinNews = nil }
        Task {
            _ = try? await state.api.raw("PATCH", "api/notifications", body: ["action": "read", "ids": [id]])
            await state.refreshBadges()
        }
    }
}
