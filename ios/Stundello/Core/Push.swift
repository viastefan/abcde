import SwiftUI
import UIKit
import UserNotifications

/// Nimmt das Geräte-Token von Apple entgegen und hört schon beim Start auf getippte Mitteilungen.
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = Reminders.shared
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        Task { @MainActor in await Push.shared.got(token) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // Ohne Push-Berechtigung im Bau (kostenloses Apple-Konto) kommt immer dieser Weg. Die Erinnerungen auf dem Gerät laufen trotzdem.
        Task { @MainActor in Push.shared.failed() }
    }
}

/// Echter Push über Apple (16.12.2026): Nachrichten, Zusagen und Aufträge, auch wenn die App zu ist.
/// Der Server entscheidet nach denselben Schaltern wie im Web (`api/push`). Freischalten: siehe ios/PUSH.md.
@MainActor
final class Push: ObservableObject {
    static let shared = Push()

    struct Prefs: Decodable, Equatable {
        var enabled: Bool?
        var kinds: [String: Bool]?
        var quietFrom: String?
        var quietTo: String?
        var quiet: Bool { !(quietFrom ?? "").isEmpty && !(quietTo ?? "").isEmpty }
    }
    private struct Server: Decodable { var apple: Bool?; var prefs: Prefs? }

    /// Nur wenn der Server über Apple senden kann und dieses iPhone angemeldet ist, gibt es Schalter zu sehen.
    @Published private(set) var ready = false
    @Published private(set) var prefs = Prefs()

    private weak var state: AppState?
    private var token: String?

    private var allowed: Bool { state?.phase == .signedIn && state?.isDemo == false && Reminders.shared.prefs.on && !Reminders.shared.denied }

    /// Beim Start, nach dem Anmelden und wenn der Schalter umgelegt wird.
    func sync(_ state: AppState) {
        self.state = state
        if allowed { UIApplication.shared.registerForRemoteNotifications() }
        else if state.phase == .signedIn, token != nil { Task { await leave() } }
    }

    func got(_ token: String) async {
        self.token = token
        guard allowed, let state else { return }
        #if DEBUG
        let sandbox = true
        #else
        let sandbox = false
        #endif
        let sent = try? await state.api.raw("POST", "api/push", body: ["action": "ios.subscribe", "token": token, "sandbox": sandbox])
        guard sent != nil, let s: Server = try? await state.api.get("api/push") else { return }
        ready = s.apple == true
        prefs = s.prefs ?? Prefs()
    }

    func failed() { ready = false }

    /// Vor dem Abmelden: dieses iPhone soll nichts mehr von dem Konto bekommen.
    func leave() async {
        if let token, let state { _ = try? await state.api.raw("POST", "api/push", body: ["action": "ios.unsubscribe", "token": token]) }
        forget()
    }

    func forget() {
        UIApplication.shared.unregisterForRemoteNotifications()
        UNUserNotificationCenter.current().setBadgeCount(0)
        token = nil
        ready = false
    }

    // MARK: Schalter

    struct Group: Identifiable { let id: String; let icon: String; let title: String; let kinds: [String] }
    /// Sechs Gruppen statt dreißig Schalter. Einzeln geht es im Web unter Benachrichtigungen.
    static var groups: [Group] {
        [Group(id: "team", icon: "i3d-chat", title: T("Nachrichten und Team"), kinds: ["chat.message", "chat.report", "invite", "game.reward"]),
         Group(id: "plan", icon: "i3d-kalender", title: T("Einsätze und Plan"), kinds: ["assignment", "plan.release", "plan.response", "cover.assigned", "swap.request", "swap.decision", "shift.request", "shift.decision"]),
         Group(id: "dienst", icon: "i3d-uhr", title: T("Dienst und Zeiten"), kinds: ["shift.start", "shift.done", "task.done", "geo.flag", "wage.paid", "wage.change", "agreement", "time.decision", "staff.data"]),
         Group(id: "antrag", icon: "i3d-sanduhr", title: T("Anträge"), kinds: ["absence.request", "absence.decision", "correction.request", "correction.decision", "location.request", "location.decision"]),
         Group(id: "betrieb", icon: "i3d-objekte", title: T("Objekte und Material"), kinds: ["report", "inspection", "handover.note", "material.request", "material.status", "form.submitted", "incident.new", "incident.status", "room.done", "service.due", "device.due", "contract.deadline", "insurance.due"]),
         Group(id: "markt", icon: "i3d-geld", title: T("Marktplatz"), kinds: ["market.new", "market.booked", "market.decision", "market.message"])]
    }

    func isOn(_ g: Group) -> Bool { g.kinds.contains { prefs.kinds?[$0] != false } }

    func set(_ g: Group, _ on: Bool) {
        var kinds = prefs.kinds ?? [:]
        for k in g.kinds { kinds[k] = on }
        prefs.kinds = kinds
        save()
    }

    func setQuiet(_ on: Bool) {
        prefs.quietFrom = on ? "22:00" : ""
        prefs.quietTo = on ? "06:00" : ""
        save()
    }

    private func save() {
        guard let state else { return }
        Haptics.select()
        let body: [String: Any] = ["enabled": true, "kinds": prefs.kinds ?? [:], "quietFrom": prefs.quietFrom ?? "", "quietTo": prefs.quietTo ?? ""]
        Task {
            do { _ = try await state.api.raw("POST", "api/push", body: ["action": "prefs", "prefs": body]) }
            catch { state.notice = state.handle(error) }
        }
    }
}

/// Die Schalter für Push über Apple, unter den Erinnerungen.
struct PushGroups: View {
    @ObservedObject private var push = Push.shared
    @EnvironmentObject private var state: AppState
    var body: some View {
        if push.ready {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Aus dem Betrieb")).sectionHead().padding(.leading, 4).padding(.top, 14)
                VStack(spacing: 0) {
                    ForEach(Push.groups.filter { state.marketOn || $0.id != "markt" }) { g in
                        row(g.icon, g.title, Binding(get: { push.isOn(g) }, set: { push.set(g, $0) }))
                    }
                    row("i3d-sanduhr", T("Nachts still, 22 bis 6 Uhr"), Binding(get: { push.prefs.quiet }, set: { push.setQuiet($0) }))
                }
                .padding(.vertical, 4).cardGround(24)
            }
            .tint(Palette.switchOn)
        }
    }

    private func row(_ icon: String, _ title: String, _ value: Binding<Bool>) -> some View {
        Toggle(isOn: value) {
            HStack(spacing: 12) {
                Image(icon).renderingMode(.template).resizable().scaledToFit().frame(width: 21, height: 21).foregroundStyle(value.wrappedValue ? Palette.ink : Palette.faint).frame(width: 26)
                Text(title).font(.pt(17, .medium)).foregroundStyle(Palette.ink).lineLimit(2)
            }
        }
        .padding(.horizontal, 18).frame(minHeight: 54)
    }
}
