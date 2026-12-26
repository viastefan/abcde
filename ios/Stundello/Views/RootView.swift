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
                Color(hex: LaunchView.systemDark ? 0x070D1D : 0xFFFFFF).ignoresSafeArea()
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
/// Das S beim Laden (Stefan, 26.12.2026: „genauso animieren wie im Internet"): Licht läuft als helle Bahn schräg durch
/// das Zeichen, wie beim Laden der Web-App (ShaderLogo.tsx: Wärme von tiefem Blau über Hellblau bis Sand, 20 Grad).
/// Das S selbst steht still an der Stelle des Standbilds; nur das Licht bewegt sich, und nur im Zeichen, nie im Namen.
struct GlowingMark: View {
    let dark: Bool
    let calm: Bool
    /// Ohne Angabe so groß wie das Standbild; mit Höhe für den ersten Bildschirm (dasselbe Glas-Zeichen, größer).
    var height: CGFloat? = nil

    @ViewBuilder private var glass: some View {
        if let height {
            Image("StundelloS").resizable().scaledToFit().frame(height: height).environment(\.colorScheme, dark ? .dark : .light)
        } else {
            Image("LaunchLogo").environment(\.colorScheme, dark ? .dark : .light)
        }
    }

    var body: some View {
        let mark = glass
        if calm {
            mark
        } else {
            mark.overlay {
                TimelineView(.animation) { tl in
                    GeometryReader { g in
                        let p = (tl.date.timeIntervalSinceReferenceDate / 1.7).truncatingRemainder(dividingBy: 1)
                        let w = g.size.width, h = g.size.height
                        LinearGradient(stops: [
                            .init(color: .clear, location: 0),
                            .init(color: Color(hex: 0xC3D1DF).opacity(0.5), location: 0.36),
                            .init(color: Color(hex: dark ? 0xFFFFFF : 0xFBF8F3).opacity(0.92), location: 0.5),
                            .init(color: Color(hex: 0xC3D1DF).opacity(0.5), location: 0.64),
                            .init(color: .clear, location: 1),
                        ], startPoint: .leading, endPoint: .trailing)
                        .frame(width: w * 1.6, height: h * 1.9)
                        .rotationEffect(.degrees(20))
                        .position(x: w * (-0.7 + 2.4 * p), y: h / 2)
                    }
                }
                .mask { mark }
                .allowsHitTesting(false)
            }
        }
    }
}

struct LaunchView: View {
    let ready: Bool
    var done: () -> Void = {}
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var leaveAt: Double?
    @State private var shown = false
    @State private var began = Date.timeIntervalSinceReferenceDate
    /// Das Standbild von iOS richtet sich immer nach dem Gerät (hell oder dunkel), nicht nach der Wahl in der App:
    /// das lässt Apple nicht anders zu. Damit nie erst dunkel und dann hell kommt (Stefan, 19.12.2026, 20:49 Uhr),
    /// zeigt dieser Übergang genau dasselbe Bild wie das Standbild und blendet erst danach in die App über.
    static let systemDark = UIScreen.main.traitCollection.userInterfaceStyle == .dark

    var body: some View {
        // Das S steht ruhig, genau dort, wo es das Standbild des Systems zeigt (Stefan, 17.12.2026, 17:36 Uhr): kein Sprung, keine Bewegung.
        GlowingMark(dark: Self.systemDark, calm: calm)
            .opacity(leaveAt == nil ? 1 : 0)
            .allowsHitTesting(false)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                // Genau das Bild des Standbilds: hell weiß mit blauem S, dunkel Schwarzblau mit weißem S.
                Color(hex: Self.systemDark ? 0x070D1D : 0xFFFFFF).ignoresSafeArea().opacity(leaveAt == nil ? 1 : 0)
            }
            .ignoresSafeArea()
            .overlay(alignment: .bottom) {
                // Ganz unten klein in Grau: der Name in Großbuchstaben (13:32 Uhr).
                Text("STUNDELLO")
                    .font(.fixed(10, .bold))
                    .tracking(3.2)
                    .foregroundStyle(Color(hex: Self.systemDark ? 0x27325A : 0xC9CED9))
                    .padding(.bottom, 54)
                    .opacity(leaveAt == nil ? 1 : 0)
                    .allowsHitTesting(false)
            }
            .animation(.easeInOut(duration: 0.38), value: leaveAt)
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
                    let left = 1.25 - (Date.timeIntervalSinceReferenceDate - began)
                    if left > 0 { try? await Task.sleep(nanoseconds: UInt64(left * 1_000_000_000)) }
                    leaveAt = Date.timeIntervalSinceReferenceDate
                    try? await Task.sleep(nanoseconds: 380_000_000)
                }
                done()
            }
    }
}
