import SwiftUI

/// Wurzel: Start, Anmeldung oder die App. Sprache und Darstellung gelten sofort.
struct RootView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("schifta.onboarded") private var onboardedEmails = ""

    private var key: String { (state.me?.email ?? "").lowercased() }
    private var seenOnboarding: Bool { key.isEmpty || onboardedEmails.split(separator: ",").contains(Substring(key)) }
    private func markOnboarded() { if !key.isEmpty { onboardedEmails += (onboardedEmails.isEmpty ? "" : ",") + key } }

    var body: some View {
        Group {
            switch state.phase {
            case .launching:
                LaunchView()
            case .signedOut:
                WelcomeView()
            case .signedIn:
                MainTabView()
                    .fullScreenCover(isPresented: Binding(get: { !seenOnboarding }, set: { _ in })) {
                        OnboardingView { markOnboarded() }
                            .environmentObject(state)
                            .preferredColorScheme(state.theme.scheme)
                    }
            }
        }
        .overlay { if let c = state.endCeremony { ShiftEndOverlay(ceremony: c).id(c.id).transition(.opacity).zIndex(10) } }
        .id(language.code)
        .environment(\.locale, Locale(identifier: language.localeIdentifier))
        .tint(Palette.primary)
        .preferredColorScheme(state.theme.scheme)
        .notice($state.notice)
        .animation(.schifta, value: state.phase)
        .modifier(ReminderSync())
        .task { await state.bootstrap() }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active, state.phase == .signedIn {
                Task { await state.refreshAll() }
            }
        }
    }
}

/// Ruhiger Start: nur das Zeichen, bis die Sitzung geprüft ist.
struct LaunchView: View {
    private let lines = ["Einen Moment, ich bin gleich da.", "Ich hole deinen Tag.", "Gleich ist alles bereit."]

    var body: some View {
        VStack(spacing: 22) {
            IrisOrb(size: 76, speaking: true)
            TimelineView(.periodic(from: .now, by: 1.7)) { ctx in
                let i = Int(ctx.date.timeIntervalSinceReferenceDate / 1.7) % lines.count
                Text(T(lines[i]))
                    .font(.system(size: 16, weight: .semibold)).foregroundStyle(Palette.soft)
                    .id(i)
                    .transition(.opacity.combined(with: .scale(scale: 0.96)))
                    .animation(.schifta, value: i)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .pageBackground()
        .accessibilityLabel(AppConfig.brandName)
    }
}
