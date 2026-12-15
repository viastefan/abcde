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
                if mine { DotSeal(size: 230, done: shown) } else { face }
                Text(item.title ?? "").font(.system(size: 36, weight: .heavy)).tracking(-1.2).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.center).padding(.top, 26)
                Text(item.body ?? "").font(.system(size: 18, weight: .semibold)).foregroundStyle(Palette.soft)
                    .multilineTextAlignment(.center).padding(.top, 8).padding(.horizontal, 8)
                Spacer(minLength: 0)
                Button { close(); if !mine { state.openChat() } } label: {
                    Text(mine ? T("Los geht's") : T("Hallo sagen")).font(.system(size: 18, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(maxWidth: .infinity, minHeight: 58).background(Palette.ink, in: Capsule())
                }.buttonStyle(PressStyle())
                if !mine {
                    Button { close() } label: { Text(T("Später")).font(.system(size: 17, weight: .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50) }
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

    private var face: some View {
        ZStack {
            TimelineView(.animation) { ctx in
                let t = ctx.date.timeIntervalSinceReferenceDate
                ForEach(0..<2, id: \.self) { i in
                    let k = (t / 2.6 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1)
                    Circle().fill(Palette.live.opacity(0.22 * (1 - k))).frame(width: 150, height: 150).scaleEffect(1 + 0.7 * k)
                }
            }
            Avatar(name: (item.body ?? "").components(separatedBy: " hat ").first ?? "", size: 150, email: item.ref?.email)
        }
        .scaleEffect(shown ? 1 : 0.5)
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
