import SwiftUI

/// Wurzel: Start, Anmeldung oder die App. Sprache und Darstellung gelten sofort.
struct RootView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.scenePhase) private var scenePhase
    /// Der Start zeigt einmal die Welle durch den Namen; die App lädt schon darunter.
    @State private var waved = false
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
        .id(language.code)
        .overlay {
            if !waved || state.phase == .launching {
                LaunchView { waved = true }.transition(.opacity.combined(with: .scale(scale: 1.12))).zIndex(20)
            }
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

/// Start (Stefan, 15.12.2026, 21:16 Uhr): der Name steht in Orange genau dort, wo ihn das
/// Startbild des Systems zeigt. Die Buchstaben springen der Reihe nach hoch, nach gut einer
/// halben Sekunde öffnet sich die App. Nur wenn sie dann noch lädt, läuft die Welle weiter.
struct LaunchView: View {
    var done: () -> Void = {}
    @State private var up: Set<Int> = []
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        ZStack {
            ForEach(0..<7, id: \.self) { i in
                Image("launch-\(i)").renderingMode(.template).resizable().frame(width: 120, height: 44)
                    .foregroundStyle(Color(hex: 0xDE6A2C))
                    .offset(y: up.contains(i) ? -11 : 0)
                    .animation(up.contains(i) ? .easeOut(duration: 0.13) : .spring(response: 0.3, dampingFraction: 0.5), value: up)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.paper)
        .ignoresSafeArea()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AppConfig.brandName)
        .task {
            if calm { done(); return }
            while !Task.isCancelled {
                for i in 0..<7 {
                    up.insert(i)
                    if i > 1 { up.remove(i - 2) }
                    try? await Task.sleep(nanoseconds: 55_000_000)
                }
                up.remove(5)
                try? await Task.sleep(nanoseconds: 55_000_000)
                up.removeAll()
                try? await Task.sleep(nanoseconds: 180_000_000)
                done()
                try? await Task.sleep(nanoseconds: 500_000_000)
            }
        }
    }
}
