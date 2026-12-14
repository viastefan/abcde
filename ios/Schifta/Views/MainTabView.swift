import SwiftUI

/// Tab-Leiste je Sicht. Die Rolle kommt vom Server; die App zeigt nur,
/// was die Rolle dort auch darf.
struct MainTabView: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        TabView {
            switch state.lens {
            case .worker:
                HomeView()
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }
                TasksView()
                    .tabItem { Label(T("Aufgaben"), systemImage: "checklist") }
                PlanView()
                    .tabItem { Label(T("Plan"), systemImage: "calendar") }
                ChatListView()
                    .tabItem { Label(T("Chat"), systemImage: "bubble.left.and.bubble.right.fill") }
                    .badge(state.chatUnread)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
            case .admin:
                // Dashboard 2.0 auch für die Leitung (14.12.2026); die Live-Liste
                // liegt im Team-Container und im Schnellzugriff.
                HomeView()
                    .tabItem { Label(T("Heute"), systemImage: "sun.max.fill") }
                TeamView()
                    .tabItem { Label(T("Team"), systemImage: "person.2.fill") }
                SitesView()
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }
                ChatListView()
                    .tabItem { Label(T("Chat"), systemImage: "bubble.left.and.bubble.right.fill") }
                    .badge(state.chatUnread)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
            case .client:
                SitesView()
                    .tabItem { Label(T("Objekte"), systemImage: "building.2.fill") }
                NavigationStack { InboxView() }
                    .tabItem { Label(T("Eingang"), systemImage: "tray.fill") }
                    .badge(state.inboxUnread)
                SettingsView()
                    .tabItem { Label(T("Mehr"), systemImage: "ellipsis") }
            }
        }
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
