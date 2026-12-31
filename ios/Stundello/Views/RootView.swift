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
                if state.startFailed { StartFailed() } else { Color(hex: LaunchView.systemDark ? 0x050607 : 0xF7F7F7).ignoresSafeArea() }
            case .signedOut:
                WelcomeView()
            case .signedIn:
                MainTabView()
                    .modifier(NoteSheets())
                    .modifier(SignSheets())
                    // Käufe aus dem App Store: Verlängerung oder Kauf auf einem anderen Gerät kommt so von selbst an.
                    .task(id: state.company?.isOwner == true) { if state.company?.isOwner == true { PlanShop.shared.watch(state) } }
                    .transition(.opacity)
                    // Erst wählt man seinen Weg (Betrieb, angestellt), dann kommt die passende Einführung. Vorher sah, wer einen Betrieb
                    // gründet, die Seiten für Mitarbeitende und wurde nie nach Land und alten Daten gefragt (31.12.2026).
                    .fullScreenCover(isPresented: Binding(get: { !seenOnboarding && state.company != nil && !state.needsWay }, set: { _ in })) {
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
            if !waved { LaunchView(ready: state.phase != .launching || state.startFailed) { waved = true }.zIndex(20) }
        }
        .animation(.easeOut(duration: 0.25), value: waved)
        .environment(\.locale, Locale(identifier: language.localeIdentifier))
        .environment(\.layoutDirection, language.rightToLeft ? .rightToLeft : .leftToRight)
        .tint(Palette.primary)
        .preferredColorScheme(state.theme.scheme)
        .notice($state.notice)
        .animation(.easeOut(duration: 0.25), value: state.phase)
        .modifier(ReminderSync())
        .modifier(ShakeForHelp())
        .task { await state.bootstrap() }
        .task(id: scenePhase == .active && state.phase == .signedIn) {
            if scenePhase == .active, state.phase == .signedIn { await state.refreshOnOpen() }
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active, state.phase == .signedIn {
                Task { await state.refreshAll() }
            } else if newPhase == .active, state.startFailed {
                Task { await state.bootstrap() }
            }
            // Wartet noch etwas auf Netz, schickt das System es selbst, auch bei geschlossener App.
            if newPhase == .background { state.handOver() }
        }
    }
}

/// Angemeldet, aber der erste Abruf kam nicht durch und es liegt kein Stand auf dem Gerät. Hier geht es weiter, sobald das Netz da ist.
private struct StartFailed: View {
    @EnvironmentObject private var state: AppState
    @State private var busy = false

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 0)
            LoadFailed { again() }.opacity(busy ? 0.45 : 1)
            Spacer(minLength: 0)
            QuietButton(title: T("Abmelden")) { Task { await state.signOut() } }
        }
        .disabled(busy)
        .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .pageBackground()
    }

    private func again() {
        guard !busy else { return }
        busy = true
        Task { await state.bootstrap(); busy = false }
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
            // Der Verlauf lebt im Zeichen (Stefan, 26.12.2026, 06:37: „Gradient darin", wie das Lade-Logo im Web):
            // tiefes Blau, Markenblau und Sand wandern langsam durch das S. Das Zeichen selbst bleibt das blaue S.
            mark.overlay {
                TimelineView(.animation) { tl in
                    Canvas { ctx, size in
                        let t = tl.date.timeIntervalSinceReferenceDate
                        let w = Double(size.width), h = Double(size.height)
                        let blobs: [(UInt32, Double, Double, Double, Double, Double, Double)] = [
                            (0x1252A5, dark ? 0.0 : 0.60, 0.30, 0.72, 0.62, 1.5, 0.0),
                            (0x84C8FF, dark ? 0.22 : 0.85, 0.66, 0.30, 0.58, 1.9, 2.1),
                            (dark ? 0xFFFFFF : 0xF7F0E6, 0.90, 0.50, 0.50, 0.40, 2.4, 4.0),
                        ]
                        for b in blobs {
                            let cx: Double = w * (b.2 + 0.34 * sin(t * b.5 + b.6))
                            let cy: Double = h * (b.3 + 0.30 * cos(t * b.5 * 0.8 + b.6))
                            let c = CGPoint(x: cx, y: cy)
                            let r: Double = max(w, h) * b.4
                            let g = Gradient(stops: [.init(color: Color(hex: b.0).opacity(b.1), location: 0), .init(color: Color(hex: b.0).opacity(0), location: 1)])
                            ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)),
                                     with: .radialGradient(g, center: c, startRadius: 0, endRadius: CGFloat(r)))
                        }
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
        GlowingMark(dark: Self.systemDark, calm: true) // ohne Glanz (Stefan, 26.12.2026, 07:41)
            .opacity(leaveAt == nil ? 1 : 0)
            .allowsHitTesting(false)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                // Genau das Bild des Standbilds: der neutrale Grund mit eingelassenem S (Stefan, 26.12.2026, 12:06).
                Color(hex: Self.systemDark ? 0x050607 : 0xF7F7F7).ignoresSafeArea().opacity(leaveAt == nil ? 1 : 0)
            }
            .ignoresSafeArea()
            .overlay(alignment: .bottom) {
                // Ganz unten klein in Grau: der Name in Großbuchstaben (13:32 Uhr).
                Text("STUNDELLO")
                    .font(.fixed(10, .bold))
                    .tracking(3.2)
                    .foregroundStyle(Color(hex: Self.systemDark ? 0x3A3B3C : 0xC2C2C5))
                    .padding(.bottom, 54)
                    .opacity(leaveAt == nil ? 1 : 0)
                    .allowsHitTesting(false)
            }
            .animation(.easeOut(duration: 0.18), value: leaveAt)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(AppConfig.brandName)
            .onAppear {
                began = Date.timeIntervalSinceReferenceDate
                withAnimation(.easeOut(duration: 0.7)) { shown = true }
            }
            .task(id: ready) {
                guard ready else { return }
                if !calm {
                    // Nicht künstlich warten (Stefan, 27.12.2026, 00:25: „Ladescreen ist zu langsam"): nur so lange, dass nichts aufblitzt.
                    let left = 0.12 - (Date.timeIntervalSinceReferenceDate - began)
                    if left > 0 { try? await Task.sleep(nanoseconds: UInt64(left * 1_000_000_000)) }
                    leaveAt = Date.timeIntervalSinceReferenceDate
                    try? await Task.sleep(nanoseconds: 180_000_000)
                }
                done()
            }
    }
}
