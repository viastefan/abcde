import SwiftUI

/// Tab-Leiste je Sicht. Die Rolle kommt vom Server; die App zeigt nur,
/// was die Rolle dort auch darf.
struct MainTabView: View {
    @EnvironmentObject private var state: AppState

    @State private var visited: Set<Int> = [0]
    /// Eingabe-Seiten machen die Kapsel unten höher (`NelloDesk`): das Ende jeder Seite bekommt dann mehr Luft.
    @ObservedObject private var desk = NelloDesk.shared
    @ObservedObject private var power = NelloPower.shared

    private var menuWidth: CGFloat { min(310, UIScreen.main.bounds.width * 0.8) }

    var body: some View {
        if AppConfig.useSidebar {
            sidebarBody
        } else {
            // Ohne Clip/Offset: sonst wird alles auf den sicheren Bereich beschnitten
            // (Leiste unten abgeschnitten, Streifen oben und unten) — 15.12.2026.
            tabs.background(Palette.paper.ignoresSafeArea())
        }
    }

    private var sidebarBody: some View {
        ZStack(alignment: .leading) {
            SideMenu()
                .frame(width: menuWidth)
                .frame(maxHeight: .infinity, alignment: .top)
                .opacity(state.menuOpen ? 1 : 0)
                .allowsHitTesting(state.menuOpen)
            tabs
                .clipShape(RoundedRectangle(cornerRadius: state.menuOpen ? 38 : 0, style: .continuous))
                .shadow(color: .black.opacity(state.menuOpen ? 0.16 : 0), radius: 26, x: -4)
                .scaleEffect(state.menuOpen ? 0.94 : 1, anchor: .trailing)
                .offset(x: state.menuOpen ? menuWidth : 0)
                .overlay {
                    if state.menuOpen {
                        Color.clear
                            .contentShape(Rectangle())
                            .offset(x: menuWidth)
                            .onTapGesture { withAnimation(.schifta) { state.menuOpen = false } }
                    }
                }
                .gesture(DragGesture(minimumDistance: 24).onEnded { v in
                    if state.menuOpen, v.translation.width < -40 { withAnimation(.schifta) { state.menuOpen = false } }
                    else if !state.menuOpen, v.startLocation.x < 24, v.translation.width > 60 {
                        withAnimation(.schifta) { state.menuOpen = true }
                    }
                })
        }
        .background(Palette.fill.ignoresSafeArea())
        .animation(.schifta, value: state.menuOpen)
    }

    /// Systemleiste unten (Liquid Glass ab iOS 26): Inhalt läuft unter Statusleiste und
    /// Leiste durch, die Ränder blenden weich aus (`pageBackground`).
    private var tabs: some View {
        TabView(selection: $state.selectedTab) {
            switch state.lens {
            case .worker where state.isFree:
                NavigationStack { MarketView().toolbar { MenuToolbar() } }
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Aufträge"), systemImage: "dot.radiowaves.left.and.right") }.tag(0)
                NavigationStack { InboxView().toolbar { MenuToolbar() } }
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Eingang"), systemImage: "tray.fill") }
                    .badge(state.inboxUnread).tag(1)
                SettingsView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            case .worker where state.needsWay:
                FirstWayView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                SettingsView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            case .worker:
                HomeView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                TasksView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Aufgaben"), systemImage: "checklist") }.tag(1)
                PlanView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Plan"), systemImage: "calendar") }.tag(2)
                ChatListView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Chat"), systemImage: "bubble.left.and.bubble.right.fill") }
                    .badge(state.chatUnread).tag(3)
                SettingsView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
                    .badge(state.inboxUnread).tag(4)
            case .admin:
                HomeView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                TeamView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Team"), systemImage: "person.2.fill") }
                    .badge(state.chatUnread).tag(1)
                SitesView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }.tag(2)
                PlanView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Plan"), systemImage: "calendar") }.tag(3)
                SettingsView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
                    .badge(state.inboxUnread).tag(4)
            case .client:
                SitesView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }.tag(0)
                NavigationStack { InboxView().toolbar { MenuToolbar() } }
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Eingang"), systemImage: "tray.fill") }
                    .badge(state.inboxUnread).tag(1)
                SettingsView()
                    .toolbar(.hidden, for: .tabBar)
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            }
        }
        // Eigene Leiste ohne Behälter (Stefan, 25.12.2026: „wie bei Claude"): die Zeichen stehen frei auf dem Grund,
        // nur der gewählte Reiter hat eine leise Kapsel. Die Systemleiste ist dafür aus.
        .toolbar(.hidden, for: .tabBar)
        // Der Platz darunter geht als Wert an jede Seite (`barRoom`, eingelöst in `pageBackground`). Als `safeAreaInset` an der
        // TabView kam er bei den Seiten nie an: das Letzte blieb hinter Suche und Leiste (Stefan, 26.12.2026, 10:10).
        .environment(\.barRoom, barShown ? (searchShown ? pillTop + 16 : 66) : 0)
        .overlay(alignment: .bottom) {
            // Im Chat und beim Schreiben einer Mitteilung ist die Leiste weg (Stefan, 26.12.2026: „komme nicht auf den
            // Button, weil er hinter der Fußzeile liegt"): Dort steht unten das Eingabefeld bzw. die Chat-Regeln mit
            // „Einverstanden", und die lagen hinter der Leiste. Zurück geht es wie gewohnt oben links.
            if barShown { FlatTabBar(items: tabItems) }
        }
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .overlay(alignment: .bottom) { if searchShown { MiniSearch() } }
        .overlay { if !state.isFree, !state.needsWay { AvenPullHost() } }
        .modifier(VoiceStartHost())
        .modifier(ClientSheets())
        .overlay { ProfilePanel() }
        .modifier(FaceAskHost())
        .locationBlockAlert(state, far: true)
        .onChange(of: state.selectedTab) { _, _ in Haptics.select() }
    }

    private var barShown: Bool { !AppConfig.useSidebar && !state.hideSearch }
    /// Schwebt die Suchtaste über der Leiste? Dann braucht das Ende jeder Seite mehr Luft.
    private var searchShown: Bool { !state.isFree && !state.needsWay && !state.hideSearch }
    /// Oberkante der Kapsel über dem unteren Rand. Darüber bleiben 16 Punkt frei, damit nie etwas an ihr klebt (Stefan, 02.01.2027:
    /// „manchmal zu wenig Abstand nach unten zum Container").
    private var pillTop: CGFloat {
        let input = desk.slot.map { $0.local || (power.known && power.on) } ?? false
        return MiniSearch.lift + (input ? MiniSearch.high : MiniSearch.low)
    }

    private var tabItems: [FlatTabBar.Item] {
        switch state.lens {
        case .worker where state.isFree:
            return [.init(0, "dot.radiowaves.left.and.right", T("Aufträge")), .init(1, "tray", T("Eingang"), on: "tray.fill", badge: state.inboxUnread),
                    .init(2, "ellipsis", T("Mehr"))]
        case .worker where state.needsWay:
            return [.init(0, "sun.max", T("Heute"), on: "sun.max.fill"), .init(2, "ellipsis", T("Mehr"))]
        case .worker:
            return [.init(0, "sun.max", T("Heute"), on: "sun.max.fill"), .init(1, "checklist", T("Aufgaben"), badge: state.tasks.filter(\.needsWork).count), .init(2, "calendar", T("Plan")),
                    .init(3, "bubble.left.and.bubble.right", T("Chat"), on: "bubble.left.and.bubble.right.fill", badge: state.chatUnread),
                    .init(4, "ellipsis", T("Mehr"), badge: state.inboxUnread)]
        case .admin:
            return [.init(0, "sun.max", T("Heute"), on: "sun.max.fill"), .init(1, "person.2", T("Team"), on: "person.2.fill", badge: state.chatUnread),
                    .init(2, "building.2", T("Objekte"), on: "building.2.fill"), .init(3, "calendar", T("Plan")),
                    .init(4, "ellipsis", T("Mehr"), badge: state.inboxUnread)]
        case .client:
            return [.init(0, "building.2", T("Objekte"), on: "building.2.fill"), .init(1, "tray", T("Eingang"), on: "tray.fill", badge: state.inboxUnread),
                    .init(2, "ellipsis", T("Mehr"))]
        }
    }
}

/// Leiste unten ohne Behälter (Stefan, 25.12.2026: „wie bei Claude"): Zeichen frei auf dem Grund, der gewählte Reiter
/// mit leiser Kapsel. Beim Runterscrollen fallen die Texte weg und die Leiste wird flacher, beim Hochscrollen kommt
/// alles sofort zurück.
struct FlatTabBar: View {
    struct Item: Identifiable {
        let id: Int
        let symbol: String
        let onSymbol: String
        let title: String
        var badge: Int = 0
        init(_ id: Int, _ symbol: String, _ title: String, on: String? = nil, badge: Int = 0) {
            self.id = id; self.symbol = symbol; self.onSymbol = on ?? symbol; self.title = title; self.badge = badge
        }
    }

    @EnvironmentObject private var state: AppState
    @ObservedObject private var bar = BarState.shared
    let items: [Item]
    /// Wo der Finger gerade ist und welches Zeichen darunter liegt. Der Reiter selbst wechselt erst beim Loslassen: vorher baute
    /// jede Zwischenstation ihre ganze Seite auf, und das Wischen ruckelte (Stefan, 26.12.2026, 12:07).
    /// `GestureState` fällt von selbst zurück, auch wenn das System die Geste abbricht (Rand wischen, Anruf, Seitenwechsel). Vorher blieb die
    /// Kapsel dann zwischen zwei Zeichen stehen und der falsche Reiter sah gewählt aus (Stefan, 26.12.2026, 15:22).
    @GestureState private var finger: CGFloat?
    /// Wann zuletzt per Wischen der Reiter gewechselt wurde: der Tipp derselben Geste darf dann nicht gleich eine Ebene zurückgehen.
    @State private var slid = Date.distantPast

    var body: some View {
        let compact = bar.compact
        let wide: CGFloat = compact ? 52 : 58, high: CGFloat = compact ? 38 : 44, step = wide + 4
        let hover = finger.map { min(max(Int($0 / step), 0), items.count - 1) }
        let at = hover ?? items.firstIndex { $0.id == state.selectedTab } ?? 0
        let x = finger.map { min(max($0 - wide / 2, 0), step * CGFloat(items.count - 1)) } ?? step * CGFloat(at)
        // Schmaler und mittig, wie bei Claude (Stefan, 25.12.2026, 17:49): die Zeichen stehen enger beieinander und sind einen Hauch kleiner.
        HStack(spacing: 4) {
            ForEach(Array(items.enumerated()), id: \.element.id) { i, item in
                let on = at == i
                Button {
                    bar.compact = false
                    // Tipp auf den Reiter, auf dem man schon steht: eine Ebene zurück, nicht ganz an den Anfang (Stefan, 30.12.2026, 04:10).
                    if state.selectedTab != item.id { state.selectedTab = item.id }
                    else if Date().timeIntervalSince(slid) > 0.4, OneLevelBack.run() { Haptics.tap() }
                } label: {
                    // Genau wie die Leiste in Claude (Stefan, 25.12.2026, Bildschirmfoto): nur Zeichen, kein Text,
                    // der gewählte Reiter gefüllt in einer breiten, leisen Kapsel. Der Name bleibt für VoiceOver.
                    Image(systemName: on ? item.onSymbol : item.symbol)
                        // Dünner und leiser (Stefan, 26.12.2026, 22:59).
                        .font(.mark(compact ? 20 : 21, on ? .medium : .light))
                        .frame(height: 24)
                        .overlay(alignment: .topTrailing) {
                            // Zahl statt Punkt, auch bei offenen Aufgaben (Stefan, 26.12.2026, 08:54).
                            if item.badge > 0 {
                                Text(item.badge > 99 ? "99+" : "\(item.badge)").font(.pt(14, .semibold)).contentTransition(.numericText())
                                    .foregroundStyle(Palette.startGlyph).lineLimit(1).fixedSize()
                                    .padding(.horizontal, 5).frame(minWidth: 20, minHeight: 20).background(Palette.calm, in: Capsule())
                                    .alignmentGuide(.trailing) { $0[HorizontalAlignment.center] }
                                    .offset(x: 7, y: -9)
                                    .transition(.scale.combined(with: .opacity))
                            }
                        }
                        .foregroundStyle(on ? Palette.ink.opacity(0.88) : Palette.tabMark)
                        .frame(width: wide, height: high)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(item.title).accessibilityValue(item.badge > 0 ? "\(item.badge)" : "")
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        // EINE Glas-Kapsel hinter den Zeichen: sie hängt am Finger und gleitet beim Loslassen auf das nächste Zeichen.
        .background(alignment: .leading) {
            TabGlass().frame(width: wide, height: high)
                .scaleEffect(finger == nil ? 1 : 1.1)
                .offset(x: x)
                .animation(finger == nil ? .spring(response: 0.36, dampingFraction: 0.78) : .interactiveSpring(response: 0.16, dampingFraction: 0.9), value: x)
                .animation(.spring(response: 0.3, dampingFraction: 0.7), value: finger == nil)
                .allowsHitTesting(false)
        }
        .coordinateSpace(name: "leiste")
        .onChange(of: hover) { old, now in if let old, let now, old != now { Haptics.select() } }
        .simultaneousGesture(DragGesture(minimumDistance: 8, coordinateSpace: .named("leiste"))
            .updating($finger) { v, spot, _ in spot = v.location.x }
            .onEnded { v in
                let i = min(max(Int(v.location.x / step), 0), items.count - 1)
                if items.indices.contains(i), state.selectedTab != items[i].id { slid = Date(); bar.compact = false; state.selectedTab = items[i].id }
            })
        .animation(.snappy(duration: 0.28), value: items.map(\.badge))
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 10)
        .padding(.top, compact ? 4 : 8)
        .padding(.bottom, 2)
        .background {
            // Kein Behälter, keine runden Ecken (Stefan, 25.12.2026: „wirklich nach oben verblassen, Liquid Glass wie bei Claude"):
            // Glas über die ganze Breite, das nach oben stufenlos ausläuft. Der Inhalt scheint unscharf durch und verschwindet weich.
            ZStack {
                Rectangle().fill(.ultraThinMaterial)
                Palette.paper.opacity(0.5)
            }
            .mask {
                LinearGradient(stops: [.init(color: .black.opacity(0), location: 0),
                                       .init(color: .black.opacity(0.35), location: 0.22),
                                       .init(color: .black.opacity(0.85), location: 0.5),
                                       .init(color: .black, location: 0.72)],
                               startPoint: .top, endPoint: .bottom)
            }
            .padding(.top, -56)
            .ignoresSafeArea(edges: [.bottom, .horizontal])
            .allowsHitTesting(false)
        }
        .animation(.spring(response: 0.3, dampingFraction: 0.86), value: compact)
    }
}

/// Eine Ebene zurück im sichtbaren Reiter. Alle Unterseiten liegen in einem `NavigationStack`, darunter ein
/// `UINavigationController`; der zurückgesetzte Schritt ist derselbe wie beim Wischen vom Rand, gebundene Ziele
/// (`navigationDestination(item:)`) ziehen dabei mit. Offene Blätter liegen nicht in diesem Baum und bleiben unberührt.
@MainActor enum OneLevelBack {
    static func run() -> Bool {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let windows = (scenes.first { $0.activationState == .foregroundActive } ?? scenes.first)?.windows ?? []
        guard let root = windows.first(where: \.isKeyWindow)?.rootViewController, let stack = deepest(root) else { return false }
        stack.popViewController(animated: true)
        return true
    }

    /// Der innerste sichtbare Stapel mit mehr als einer Seite. Die anderen Reiter hängen nicht im Fenster und zählen nicht.
    private static func deepest(_ at: UIViewController) -> UINavigationController? {
        for child in at.children.reversed() {
            if let found = deepest(child) { return found }
        }
        guard let stack = at as? UINavigationController, stack.viewControllers.count > 1, stack.viewIfLoaded?.window != nil else { return nil }
        return stack
    }
}

/// Schwebende Tab-Leiste: Kapsel mit Material, schwebt über dem Inhalt.
struct FloatingTabBar: View {
    struct Item: Identifiable {
        let id: Int
        let symbol: String
        let title: String
        var badge: Int = 0
        init(_ id: Int, _ symbol: String, _ title: String, badge: Int = 0) {
            self.id = id; self.symbol = symbol; self.title = title; self.badge = badge
        }
    }

    @EnvironmentObject private var state: AppState
    let items: [Item]

    var body: some View {
        HStack(spacing: 0) {
            ForEach(items) { item in
                let on = state.selectedTab == item.id
                Button {
                    Haptics.tap()
                    withAnimation(.schifta) { state.selectedTab = item.id }
                } label: {
                    // Leichter (Stefan, 19.12.2026): flacher, Schrift eine Stufe kleiner, nur der gewählte Reiter kräftig.
                    // Die Texte bleiben: ein Wort versteht jeder sofort, Zeichen allein muss man erst lernen.
                    VStack(spacing: 2) {
                        Image(systemName: on ? item.symbol + ".fill" : item.symbol)
                            .font(.mark(19, on ? .semibold : .medium))
                            .overlay(alignment: .topTrailing) {
                                if item.badge > 0 { FreshMark(count: item.badge).scaleEffect(0.82).fixedSize().offset(x: item.badge > 1 ? 12 : 6, y: item.badge > 1 ? -8 : -3) }
                            }
                        Text(item.title)
                            .font(.mark(13, on ? .bold : .medium))
                            .lineLimit(1)
                            .minimumScaleFactor(0.92)
                    }
                    .foregroundStyle(on ? Palette.ink : Palette.faint)
                    .frame(maxWidth: .infinity, minHeight: 46)
                    .background(on ? Palette.fill : Color.clear, in: Capsule())
                    .contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(item.title)
            }
        }
        .padding(5)
        .background(.ultraThinMaterial, in: Capsule())
        .background(Palette.surface.opacity(0.7), in: Capsule())
        .shadow(color: .black.opacity(0.06), radius: 5, y: 2)
        .padding(.horizontal, 20)
        .padding(.bottom, 6)
    }
}

/// Glocke oben rechts: führt in den Eingang, mit Punkt bei Ungelesenem.
struct InboxBell: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        NavigationLink {
            InboxView()
        } label: {
            HeadIcon("bell.fill")
                .overlay(alignment: .topTrailing) {
                    if state.inboxUnread > 0 {
                        FreshMark(count: state.inboxUnread).scaleEffect(0.82).offset(x: state.inboxUnread > 1 ? 7 : 1, y: state.inboxUnread > 1 ? -6 : 1)
                    }
                }
        }
        .accessibilityLabel(state.inboxUnread > 0 ? T("Eingang, %d ungelesen", state.inboxUnread) : T("Eingang"))
    }
}


/// Die Kapsel hinter dem gewählten Reiter: nur Liquid Glass, kein Grau (Stefan, 26.12.2026, 12:07).
private struct TabGlass: View {
    var body: some View {
        if #available(iOS 26.0, *) {
            Color.clear.glassEffect(.regular, in: .capsule)
        } else {
            Capsule().fill(.regularMaterial)
                .overlay { Capsule().fill(Color.white.opacity(0.28)) }
                .overlay { Capsule().strokeBorder(Palette.glassEdge, lineWidth: 1) }
                .shadow(color: .black.opacity(0.06), radius: 6, y: 2)
        }
    }
}
