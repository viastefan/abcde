#if DEBUG
import SwiftUI

/// Nur auf dem Zweig „website-bilder": öffnet mit `-bild NAME` die Demo als Leitung auf einer bestimmten Seite,
/// damit der Prüfstand die echten Bilder der App für die Website aufnehmen kann.
@MainActor
enum WebsiteBilder {
    static var seite: String? {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: "-bild"), a.indices.contains(i + 1) else { return nil }
        return a[i + 1]
    }
    static let satz = "Plane Lena am Freitag 17 bis 19 Uhr im Büro am Stadtpark"

    static func start(_ s: AppState) async {
        guard let seite else { return }
        if s.phase != .signedIn {
            for _ in 0..<4 where s.phase != .signedIn {
                try? await s.signInDemo(asWorker: false)
                if s.phase != .signedIn { try? await Task.sleep(nanoseconds: 2_000_000_000) }
            }
        }
        UserDefaults.standard.set(true, forKey: "schifta.firstSteps.off")
        UserDefaults.standard.set(true, forKey: "schifta.ai.spaeter")
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        switch seite {
        case "heute": break
        case "team": s.selectedTab = 1
        case "objekte": s.selectedTab = 2
        case "plan": s.selectedTab = 3
        case "mehr": s.selectedTab = 4
        case "aufgaben": s.homeRoute = .tasks
        case "stunden": s.homeRoute = .hours
        case "inbox": s.homeRoute = .inbox
        case "ki1", "ki2", "ki3": s.hideSearch = true; s.homeRoute = .bild
        default: s.homeRoute = .bild
        }
    }

    @ViewBuilder static var ansicht: some View {
        switch seite {
        case "kontrolle": InspectionsNativeView()
        case "geraete": DevicesNativeView()
        case "wissen": LearnNativeView()
        case "vertraege": ContractsNativeView()
        case "rechnungen": InvoicesNativeView()
        case "markt": MarketView()
        case "fortschritt": RewardsView()
        case "freigaben": ApprovalsView()
        case "live": LiveView(embedded: true)
        case "ki1", "ki2", "ki3": AvenAskSheet().toolbar(.hidden, for: .navigationBar)
        case "beanstandung": ComplaintsNativeView()
        default: WalkNativeView()
        }
    }
}
#endif
