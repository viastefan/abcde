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

/// Start (Stefan, 17.12.2026, 13:41 Uhr): das S malt sich in einem Zug, ein Licht läuft darüber. Hell auf dem zarten
/// Verlauf, dunkel weiß auf dem vollen. Sobald die App geladen ist, öffnet es sich auf dich zu.
struct LaunchView: View {
    let ready: Bool
    var done: () -> Void = {}
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var leaveAt: Double?
    @State private var shown = false
    @State private var began = Date.timeIntervalSinceReferenceDate

    var body: some View {
        LogoLoader(height: 124, once: true)
            .scaleEffect(leaveAt == nil ? 1 : 1.7)
            .blur(radius: leaveAt == nil ? 0 : 10)
            .opacity(leaveAt == nil ? 1 : 0)
            .allowsHitTesting(false)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                // Der Systemstart ist schlicht, der Verlauf kommt weich dazu.
                ZStack { Palette.paper; Verlauf().opacity(shown ? 1 : 0) }.ignoresSafeArea().opacity(leaveAt == nil ? 1 : 0)
            }
            .ignoresSafeArea()
            .overlay(alignment: .bottom) {
                // Ganz unten klein in Grau: der Name in Großbuchstaben (13:32 Uhr).
                Text("STUNDELLO")
                    .font(.system(size: 11, weight: .bold))
                    .tracking(3.4)
                    .foregroundStyle(Color.gray.opacity(0.85))
                    .padding(.bottom, 54)
                    .opacity(leaveAt == nil ? 1 : 0)
                    .allowsHitTesting(false)
            }
            .animation(.easeOut(duration: 0.4), value: leaveAt)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(AppConfig.brandName)
            .onAppear {
                began = Date.timeIntervalSinceReferenceDate
                withAnimation(.easeOut(duration: 0.7)) { shown = true }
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
