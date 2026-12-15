import SwiftUI

/// Tab-Leiste je Sicht. Die Rolle kommt vom Server; die App zeigt nur,
/// was die Rolle dort auch darf.
struct MainTabView: View {
    @EnvironmentObject private var state: AppState

    private var menuWidth: CGFloat { min(310, UIScreen.main.bounds.width * 0.8) }

    var body: some View {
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

    private var tabs: some View {
        TabView(selection: $state.selectedTab) {
            switch state.lens {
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
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(4)
            case .admin:
                // Dashboard 2.0 auch für die Leitung (14.12.2026); die Live-Liste
                // liegt im Team-Container und im Schnellzugriff.
                HomeView()
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }.tag(0)
                TeamView()
                    .tabItem { Label(T("Team"), systemImage: "person.2.fill") }.tag(1)
                SitesView()
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }.tag(2)
                ChatListView()
                    .tabItem { Label(T("Chat"), systemImage: "bubble.left.and.bubble.right.fill") }
                    .badge(state.chatUnread).tag(3)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(4)
            case .client:
                SitesView()
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }.tag(0)
                NavigationStack { InboxView().toolbar { ToolbarItem(placement: .topBarLeading) { MenuButton() } } }
                    .tabItem { Label(T("Eingang"), systemImage: "tray.fill") }
                    .badge(state.inboxUnread).tag(1)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }.tag(2)
            }
        }
        .toolbar(.hidden, for: .tabBar)
    }
}

/// Glocke oben rechts: führt in den Eingang, mit Punkt bei Ungelesenem.
struct InboxBell: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        NavigationLink {
            InboxView()
        } label: {
            Image(systemName: "bell.fill")
                .font(Typo.body)
                .foregroundStyle(Palette.ink)
                .overlay(alignment: .topTrailing) {
                    if state.inboxUnread > 0 {
                        StatusDot(color: Palette.live, size: 9).offset(x: 4, y: -3)
                    }
                }
        }
        .accessibilityLabel(state.inboxUnread > 0 ? T("Eingang, %d ungelesen", state.inboxUnread) : T("Eingang"))
    }
}
