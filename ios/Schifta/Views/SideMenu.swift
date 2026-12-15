import SwiftUI

/// Wohin das Seitenmenü im Dashboard führt.
enum HomeRoute: Hashable {
    case tasks, plan, hours, inbox, sites, team, absences, earnings, keys
}

/// Seitenmenü wie in der mobilen Web-App (Stefan, 15.12.2026): liegt hinter
/// der Seite, die Seite schiebt sich als Karte mit runden Ecken nach rechts.
/// Oben alle Bereiche, unten das Projekt wählen.
struct SideMenu: View {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.activeSite") private var activeSite: String = ""

    private var isLead: Bool { state.lens == .admin }

    private func close() { withAnimation(.schifta) { state.menuOpen = false } }
    private func goTab(_ i: Int) { state.selectedTab = i; close() }
    private func goRoute(_ r: HomeRoute) { state.selectedTab = 0; state.homeRoute = r; close() }

    private func row(_ symbol: String, _ title: String, active: Bool = false, badge: Int = 0, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: symbol)
                    .font(.system(size: 18, weight: .semibold))
                    .frame(width: 26)
                Text(title).font(Typo.strong)
                Spacer(minLength: 0)
                if badge > 0 {
                    Text("\(badge)")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(Palette.startGlyph)
                        .padding(.horizontal, 8).padding(.vertical, 2)
                        .background(Palette.live, in: Capsule())
                }
            }
            .foregroundStyle(Palette.ink)
            .padding(.vertical, 13)
            .padding(.horizontal, 14)
            .background(active ? Palette.surface : Color.clear, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func siteRow(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Text(title).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 0)
                if selected {
                    Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.ink)
                }
            }
            .padding(.vertical, 10)
            .padding(.horizontal, 14)
            .background(selected ? Palette.surface : Color.clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 2) {
                Text(state.company?.company?.name ?? "Schifta")
                    .font(.system(size: 24, weight: .heavy))
                    .tracking(-0.5)
                    .foregroundStyle(Palette.ink)
                    .padding(.horizontal, 14)
                    .padding(.top, 10)
                    .padding(.bottom, 14)

                if state.lens == .client {
                    row("building.2", T("Objekte"), active: state.selectedTab == 0) { goTab(0) }
                    row("tray", T("Nachrichten"), active: state.selectedTab == 1, badge: state.inboxUnread) { goTab(1) }
                    row("ellipsis", T("Mehr"), active: state.selectedTab == 2) { goTab(2) }
                } else {
                row("sun.max", T("Heute"), active: state.selectedTab == 0) { goTab(0) }
                if isLead {
                    row("person.2", T("Team"), active: state.selectedTab == 1) { goTab(1) }
                    row("building.2", T("Objekte"), active: state.selectedTab == 2) { goTab(2) }
                    row("checklist", T("Aufgaben")) { goRoute(.tasks) }
                    row("calendar", T("Plan")) { goRoute(.plan) }
                } else {
                    row("checklist", T("Aufgaben"), active: state.selectedTab == 1) { goTab(1) }
                    row("calendar", T("Plan"), active: state.selectedTab == 2) { goTab(2) }
                }
                row("bubble.left.and.bubble.right", T("Chat"), active: state.selectedTab == 3, badge: state.chatUnread) { goTab(3) }
                row("hourglass", T("Stunden")) { goRoute(.hours) }
                row("airplane", T("Abwesenheiten")) { goRoute(.absences) }
                row("eurosign.circle", T("Verdienst")) { goRoute(.earnings) }
                row("key", T("Schlüssel")) { goRoute(.keys) }
                row("bell", T("Nachrichten"), badge: state.inboxUnread) { goRoute(.inbox) }
                if isLead { row("dot.radiowaves.left.and.right", T("Team live")) { goRoute(.team) } }
                row("ellipsis", T("Mehr"), active: state.selectedTab == 4) { goTab(4) }
                }

                if !state.sites.isEmpty {
                    Text(T("Projekt"))
                        .font(.system(size: 13, weight: .bold))
                        .textCase(.uppercase)
                        .tracking(0.6)
                        .foregroundStyle(Palette.faint)
                        .padding(.horizontal, 14)
                        .padding(.top, 24)
                        .padding(.bottom, 4)
                    siteRow(T("Alle Projekte"), selected: activeSite.isEmpty) { activeSite = ""; close() }
                    ForEach(state.sites) { site in
                        siteRow(site.name, selected: activeSite.caseInsensitiveCompare(site.name) == .orderedSame) {
                            activeSite = site.name
                            close()
                        }
                    }
                }
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
    }
}

/// Hamburger oben links: öffnet das Seitenmenü (die untere Leiste gibt es nicht mehr).
struct MenuButton: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        if AppConfig.useSidebar { button }
    }

    private var button: some View {
        Button {
            withAnimation(.schifta) { state.menuOpen = true }
        } label: {
            Image(systemName: "line.3.horizontal")
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(Palette.ink)
                .overlay(alignment: .topTrailing) {
                    if state.inboxUnread + state.chatUnread > 0 {
                        StatusDot(color: Palette.live, size: 9).offset(x: 5, y: -4)
                    }
                }
        }
        .accessibilityLabel(T("Menü"))
    }
}


/// Hamburger nur in der Sidebar-Variante; sonst kein leerer Platz im Kopf.
struct MenuToolbar: ToolbarContent {
    var body: some ToolbarContent {
        if AppConfig.useSidebar {
            ToolbarItem(placement: .topBarLeading) { MenuButton() }
        }
    }
}
