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
                    .tabItem { Label(T("Aufträge"), systemImage: "dot.radiowaves.left.and.right") }.tag(0)
                NavigationStack { InboxView().toolbar { MenuToolbar() } }
                    .tabItem { Label(T("Eingang"), systemImage: "tray.fill") }
                    .badge(state.inboxUnread).tag(1)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            case .worker where state.needsWay:
                FirstWayView()
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            case .worker:
                HomeView()
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                TasksView()
                    .tabItem { Label(T("Aufgaben"), systemImage: "checklist") }.tag(1)
                PlanView()
                    .tabItem { Label(T("Plan"), systemImage: "calendar") }.tag(2)
                ChatListView()
                    .tabItem { Label(T("Chat"), systemImage: "bubble.left.and.bubble.right.fill") }
                    .badge(state.chatUnread).tag(3)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
                    .badge(state.inboxUnread).tag(4)
            case .admin:
                HomeView()
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                TeamView()
                    .tabItem { Label(T("Team"), systemImage: "person.2.fill") }
                    .badge(state.chatUnread).tag(1)
                SitesView()
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }.tag(2)
                PlanView()
                    .tabItem { Label(T("Plan"), systemImage: "calendar") }.tag(3)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
                    .badge(state.inboxUnread).tag(4)
            case .client:
                SitesView()
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }.tag(0)
                NavigationStack { InboxView().toolbar { MenuToolbar() } }
                    .tabItem { Label(T("Eingang"), systemImage: "tray.fill") }
                    .badge(state.inboxUnread).tag(1)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            }
        }
        .toolbar(AppConfig.useSidebar ? .hidden : .automatic, for: .tabBar)
        .shrinkTabBarOnScroll()
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .overlay(alignment: .bottom) { if state.lens != .client, !state.isFree, !state.needsWay, !state.hideSearch { MiniSearch() } }
        .overlay { if state.lens != .client, !state.isFree, !state.needsWay { AvenPullHost() } }
        .overlay { ProfilePanel() }
        .locationBlockAlert(state)
        .onChange(of: state.selectedTab) { _, _ in Haptics.select() }
    }

    private var tabItems: [FloatingTabBar.Item] {
        switch state.lens {
        case .worker:
            return [.init(0, "sun.max", T("Heute")), .init(1, "checklist", T("Aufgaben")), .init(2, "calendar", T("Plan")),
                    .init(3, "bubble.left.and.bubble.right", T("Chat"), badge: state.chatUnread), .init(4, "ellipsis", T("Mehr"), badge: state.inboxUnread)]
        case .admin:
            return [.init(0, "sun.max", T("Heute")), .init(1, "person.2", T("Team")), .init(2, "building.2", T("Objekte")),
                    .init(3, "bubble.left.and.bubble.right", T("Chat"), badge: state.chatUnread), .init(4, "ellipsis", T("Mehr"), badge: state.inboxUnread)]
        case .client:
            return [.init(0, "building.2", T("Objekte")), .init(1, "tray", T("Eingang"), badge: state.inboxUnread), .init(2, "ellipsis", T("Mehr"))]
        }
    }
}

private extension View {
    /// Leiste unten zieht sich beim Runterscrollen etwas zusammen und fährt beim Hochscrollen wieder aus
    /// (Stefan, 24.12.2026: „wie bei Instagram", mehr Übersicht). Das ist das Systemverhalten ab iOS 26;
    /// davor bleibt die Leiste, wie sie ist.
    @ViewBuilder
    func shrinkTabBarOnScroll() -> some View {
        if #available(iOS 26.0, *) {
            self.tabBarMinimizeBehavior(.onScrollDown)
        } else {
            self
        }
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
                            .minimumScaleFactor(0.8)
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
        .shadow(color: .black.opacity(0.14), radius: 20, y: 8)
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
