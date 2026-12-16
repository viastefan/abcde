import SwiftUI

/// Wurzel: Start, Anmeldung oder die App. Sprache und Darstellung gelten sofort.
struct RootView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.scenePhase) private var scenePhase
    /// Der Start zeigt einmal die Welle durch den Namen; die App lädt schon darunter.
    @State private var waved = false
    /// Neue Farbe: alles baut sich einmal neu auf, dann sitzt sie überall.
    @AppStorage(Accent.key) private var accent = Int(Accent.copper)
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

/// Start (Stefan, 15.12.2026, 23:14 Uhr): der Name steht in Schriftfarbe genau dort, wo ihn das
/// Startbild des Systems zeigt, nie in Orange. Eine flache, ruhige Welle läuft durch die
/// Buchstaben; nach gut einer halben Sekunde öffnet sich die App, sobald sie geladen ist.
struct LaunchView: View {
    var done: () -> Void = {}
    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var calm

    private func lift(_ i: Int, _ t: Double) -> CGFloat {
        guard !calm else { return 0 }
        let x = (t - Double(i) * 0.09).truncatingRemainder(dividingBy: 1.8) / 0.8
        guard x > 0, x < 1 else { return 0 }
        return -4 * CGFloat(pow(sin(x * .pi), 2))
    }

    var body: some View {
        TimelineView(.animation(paused: calm)) { c in
            let t = c.date.timeIntervalSince(start)
            ZStack {
                ForEach(0..<7, id: \.self) { i in
                    Image("launch-\(i)").renderingMode(.template).resizable().frame(width: 120, height: 44)
                        .foregroundStyle(Palette.ink)
                        .offset(y: lift(i, t))
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.paper)
        .ignoresSafeArea()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AppConfig.brandName)
        .onAppear { start = Date() }
        .task {
            if !calm { try? await Task.sleep(nanoseconds: 650_000_000) }
            done()
        }
    }
}
