import SwiftUI

/// Wurzel: Start, Anmeldung oder die App. Sprache und Darstellung gelten sofort.
struct RootView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.scenePhase) private var scenePhase
    /// Der Start zeigt einmal die Welle durch den Namen; die App lädt schon darunter.
    @State private var waved = false
    /// Neue Farbe: alles baut sich einmal neu auf, dann sitzt sie überall.
    @AppStorage(Accent.key) private var accent = Int(Accent.linkBlue)
    @AppStorage("schifta.onboarded") private var onboardedEmails = ""

    private var key: String { (state.me?.email ?? "").lowercased() }
    private var seenOnboarding: Bool { key.isEmpty || onboardedEmails.split(separator: ",").contains(Substring(key)) }
    private func markOnboarded() { if !key.isEmpty { onboardedEmails += (onboardedEmails.isEmpty ? "" : ",") + key } }

    var body: some View {
        Group {
            switch state.phase {
            case .launching:
                Palette.paper.ignoresSafeArea()
            case .signedOut:
                WelcomeView()
            case .signedIn:
                MainTabView()
                    .modifier(NoteSheets())
                    .transition(.opacity.combined(with: .scale(scale: 0.97)))
                    .fullScreenCover(isPresented: Binding(get: { !seenOnboarding }, set: { _ in })) {
                        OnboardingView { markOnboarded() }
                            .environmentObject(state)
                            .preferredColorScheme(state.theme.scheme)
                    }
            }
        }
        .overlay { if let c = state.endCeremony { ShiftEndOverlay(ceremony: c).id(c.id).transition(.opacity).zIndex(10) } }
        .overlay { if let c = state.taskCeremony { TaskDoneOverlay(ceremony: c).id(c.id).transition(.opacity).zIndex(10) } }
        .overlay { if let n = state.joinNews, state.phase == .signedIn, seenOnboarding { JoinOverlay(item: n).id(n.id).transition(.opacity).zIndex(9) } }
        .id("\(language.code)-\(accent)")
        .overlay {
            if !waved { LaunchView(ready: state.phase != .launching) { waved = true }.zIndex(20) }
        }
        .animation(.easeOut(duration: 0.25), value: waved)
        .environment(\.locale, Locale(identifier: language.localeIdentifier))
        .tint(Palette.primary)
        .preferredColorScheme(state.theme.scheme)
        .notice($state.notice)
        .animation(.easeOut(duration: 0.25), value: state.phase)
        .modifier(ReminderSync())
        .task { await state.bootstrap() }
        .task(id: scenePhase == .active && state.phase == .signedIn) {
            if scenePhase == .active, state.phase == .signedIn { await state.followPulse() }
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active, state.phase == .signedIn {
                Task { await state.refreshAll() }
            }
        }
    }
}

/// Start (Stefan, 17.12.2026): das weiße S auf dem Verlauf, genau dort und so groß, wie das Startbild des Systems es zeigt
/// (`LaunchLogo`, 92 Punkt hoch). Es atmet ganz leicht und löst sich auf, sobald die App geladen ist.
struct LaunchView: View {
    let ready: Bool
    var done: () -> Void = {}
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var leaveAt: Double?
    @State private var breathe = false
    @State private var began = Date.timeIntervalSinceReferenceDate

    var body: some View {
        Image("LaunchLogo")
            .scaleEffect(leaveAt != nil ? 1.18 : breathe ? 1.05 : 1)
            .opacity(leaveAt == nil ? 1 : 0)
            .animation(.easeInOut(duration: 1.3).repeatForever(autoreverses: true), value: breathe)
            .allowsHitTesting(false)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Verlauf(alwaysDark: true).opacity(leaveAt == nil ? 1 : 0))
            .ignoresSafeArea()
            .overlay(alignment: .bottom) {
                // Ganz unten klein in Grau: der Name in Großbuchstaben (Stefan, 17.12.2026, 13:32 Uhr).
                Text("STUNDELLO")
                    .font(.system(size: 11, weight: .bold))
                    .tracking(3.4)
                    .foregroundStyle(Color(hex: 0xC9CBDA).opacity(0.8))
                    .padding(.bottom, 54)
                    .opacity(leaveAt == nil ? 1 : 0)
                    .allowsHitTesting(false)
            }
            .animation(.easeOut(duration: 0.4), value: leaveAt)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(AppConfig.brandName)
            .onAppear {
                began = Date.timeIntervalSinceReferenceDate
                if !calm { breathe = true }
            }
            .task(id: ready) {
                guard ready else { return }
                if !calm {
                    // Kurz stehen lassen, damit man die Bewegung sieht, auch wenn die App sofort da ist.
                    let left = 1.4 - (Date.timeIntervalSinceReferenceDate - began)
                    if left > 0 { try? await Task.sleep(nanoseconds: UInt64(left * 1_000_000_000)) }
                    leaveAt = Date.timeIntervalSinceReferenceDate
                    try? await Task.sleep(nanoseconds: 480_000_000)
                }
                done()
            }
    }
}
