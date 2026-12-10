import SwiftUI

/// Hauptgerüst: fünf ruhige Tabs. Auf iOS 26 wird die Tab-Bar vom System
/// automatisch als Liquid Glass gerendert; darunter bleibt sie Standard —
/// keine eigene Glas-Nachbildung (siehe Design/Glass.swift).
/// Die Linse steuert die Tabs: Clients stempeln nicht, sie kontrollieren.
struct MainTabView: View {
    @EnvironmentObject private var state: AppState
    @State private var selection = 0

    var body: some View {
        TabView(selection: $selection) {
            TodayView()
                .tabItem { Label("Heute", systemImage: "house") }
                .tag(0)

            if state.lens != .client {
                SessionView()
                    .tabItem { Label("Session", systemImage: "timer") }
                    .tag(1)

                TasksView()
                    .tabItem { Label("Aufgaben", systemImage: "checklist") }
                    .tag(2)
            }

            InspectionsView()
                .tabItem { Label("Kontrolle", systemImage: "clipboard") }
                .tag(3)

            SettingsView()
                .tabItem { Label("Mehr", systemImage: "person.crop.circle") }
                .tag(4)
        }
        .task { await state.reload() }
    }
}
