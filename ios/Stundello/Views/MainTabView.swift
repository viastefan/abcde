import SwiftUI

/// Tab-Leiste je Sicht. Die Rolle kommt vom Server; die App zeigt nur,
/// was die Rolle dort auch darf.
struct MainTabView: View {
    @EnvironmentObject private var state: AppState

    @State private var visited: Set<Int> = [0]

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
        .safeAreaInset(edge: .bottom, spacing: 0) {
            // Im Chat und beim Schreiben einer Mitteilung ist die Leiste weg (Stefan, 26.12.2026: „komme nicht auf den
            // Button, weil er hinter der Fußzeile liegt"): Dort steht unten das Eingabefeld bzw. die Chat-Regeln mit
            // „Einverstanden", und die lagen hinter der Leiste. Zurück geht es wie gewohnt oben links.
            if !AppConfig.useSidebar, !state.hideSearch {
                VStack(spacing: 0) {
                    // Luft über der Leiste (Stefan, 26.12.2026): Ganz unten lag das Letzte hinter der Suchtaste und dem
                    // Glas der Leiste und ließ sich nicht antippen. Jetzt lässt sich jede Seite so weit hochschieben,
                    // dass das Letzte frei über Suche und Leiste steht. Die Luft fängt keine Tipps ab.
                    Color.clear.frame(height: searchShown ? 96 : 36).allowsHitTesting(false)
                    FlatTabBar(items: tabItems)
                }
            }
        }
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .overlay(alignment: .bottom) { if searchShown { MiniSearch() } }
        .overlay { if state.lens != .client, !state.isFree, !state.needsWay { AvenPullHost() } }
        .overlay { ProfilePanel() }
        .locationBlockAlert(state)
        .onChange(of: state.selectedTab) { _, _ in Haptics.select() }
    }

    /// Schwebt die Suchtaste über der Leiste? Dann braucht das Ende jeder Seite mehr Luft.
    private var searchShown: Bool { state.lens != .client && !state.isFree && !state.needsWay && !state.hideSearch }

    private var tabItems: [FlatTabBar.Item] {
        switch state.lens {
        case .worker where state.isFree:
            return [.init(0, "dot.radiowaves.left.and.right", T("Aufträge")), .init(1, "tray", T("Eingang"), on: "tray.fill", badge: state.inboxUnread),
                    .init(2, "ellipsis", T("Mehr"))]
        case .worker where state.needsWay:
            return [.init(0, "sun.max", T("Heute"), on: "sun.max.fill"), .init(2, "ellipsis", T("Mehr"))]
        case .worker:
            return [.init(0, "sun.max", T("Heute"), on: "sun.max.fill"), .init(1, "checklist", T("Aufgaben"), badge: state.tasks.filter { !$0.isComplete }.count), .init(2, "calendar", T("Plan")),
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
    @Namespace private var glass
    @ObservedObject private var bar = BarState.shared
    let items: [Item]

    var body: some View {
        let compact = bar.compact
        // Schmaler und mittig, wie bei Claude (Stefan, 25.12.2026, 17:49): die Zeichen stehen enger beieinander und sind einen Hauch kleiner.
        HStack(spacing: 4) {
            ForEach(items) { item in
                let on = state.selectedTab == item.id
                Button {
                    bar.compact = false
                    state.selectedTab = item.id
                } label: {
                    // Genau wie die Leiste in Claude (Stefan, 25.12.2026, Bildschirmfoto): nur Zeichen, kein Text,
                    // der gewählte Reiter gefüllt in einer breiten, leisen Kapsel. Der Name bleibt für VoiceOver.
                    Image(systemName: on ? item.onSymbol : item.symbol)
                        .font(.mark(compact ? 20 : 21, on ? .semibold : .regular))
                        .frame(height: 24)
                        .overlay(alignment: .topTrailing) {
                            // Zahl statt Punkt, auch bei offenen Aufgaben (Stefan, 26.12.2026, 08:54).
                            if item.badge > 0 {
                                Text(item.badge > 99 ? "99+" : "\(item.badge)").font(.pt(14, .heavy)).monospacedDigit().contentTransition(.numericText())
                                    .foregroundStyle(Palette.startGlyph).lineLimit(1).fixedSize()
                                    .padding(.horizontal, 5).frame(minWidth: 20, minHeight: 20).background(Palette.action, in: Capsule())
                                    .alignmentGuide(.trailing) { $0[HorizontalAlignment.center] }
                                    .offset(x: 3, y: -8)
                                    .transition(.scale.combined(with: .opacity))
                            }
                        }
                        .foregroundStyle(on ? Palette.ink : Palette.soft)
                        .frame(width: compact ? 52 : 58, height: compact ? 38 : 44)
                        .background { if on { TabGlass().matchedGeometryEffect(id: "wahl", in: glass) } }
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(item.title).accessibilityValue(item.badge > 0 ? "\(item.badge)" : "")
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        // Mit dem Finger über die Leiste wischen wechselt den Reiter, die Glas-Kapsel gleitet mit (Stefan, 26.12.2026, 07:45).
        .coordinateSpace(name: "leiste")
        .simultaneousGesture(DragGesture(minimumDistance: 10, coordinateSpace: .named("leiste")).onChanged { v in
            let step: CGFloat = (compact ? 52 : 58) + 4
            let i = min(max(Int(v.location.x / step), 0), items.count - 1)
            if items.indices.contains(i), state.selectedTab != items[i].id { bar.compact = false; state.selectedTab = items[i].id }
        })
        .animation(.snappy(duration: 0.28), value: state.selectedTab)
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
        .animation(.spring(response: 0.28, dampingFraction: 0.8), value: state.selectedTab)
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
                                if item.badge > 0 { StatusDot(color: Palette.link, size: 9).offset(x: 6, y: -3) }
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
                        StatusDot(color: Palette.link, size: 9).offset(x: 1, y: 1)
                    }
                }
        }
        .accessibilityLabel(state.inboxUnread > 0 ? T("Eingang, %d ungelesen", state.inboxUnread) : T("Eingang"))
    }
}


/// Die Kapsel hinter dem gewählten Reiter.
private struct TabGlass: View {
    var body: some View {
        // Glas-Anmutung ohne den weichen Systemschatten, der wie ein Fleck wirkte (Stefan, 26.12.2026, 08:01).
        Capsule().fill(.ultraThinMaterial)
            .overlay(Capsule().fill(LinearGradient(colors: [Palette.ink.opacity(0.05), Palette.ink.opacity(0.09)], startPoint: .top, endPoint: .bottom)))
    }
}
