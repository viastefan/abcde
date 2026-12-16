import SwiftUI
import UserNotifications

/// Benachrichtigungen mit Logik (Stefan, 15.12.2026). Die App plant sie auf dem Gerät aus
/// dem echten Stand und plant bei jeder Änderung neu:
///  · vor der Schicht (15/30/60 Min.), mit Objekt und Adresse
///  · 10 Min. nach Beginn, wenn noch nicht gestartet wurde
///  · Pause läuft seit 45 Min.
///  · Schicht läuft noch 15 Min. nach geplantem Ende (ohne Plan: nach 10 Std.)
///  · 17 Uhr, wenn heute noch Aufgaben offen sind
/// Nachrichten vom Server bei geschlossener App kommen über Apple, siehe Push.swift.
@MainActor
final class Reminders: NSObject, ObservableObject {
    static let shared = Reminders()

    struct Prefs: Codable, Equatable {
        var on = false
        var beforeShift = true
        var lead = 30
        var notStarted = true
        var longBreak = true
        var forgotten = true
        var tasks = true
    }

    @Published var prefs: Prefs { didSet { if prefs != oldValue { save(); sync(); if prefs.on != oldValue.on, let state { Push.shared.sync(state) } } } }
    @Published private(set) var denied = false

    private static let key = "schifta.erinnerungen"
    private static let prefix = "schifta.r."
    private let center = UNUserNotificationCenter.current()
    private weak var state: AppState?
    private var job: Task<Void, Never>?

    private override init() {
        let data = UserDefaults.standard.data(forKey: Reminders.key)
        prefs = data.flatMap { try? JSONDecoder().decode(Prefs.self, from: $0) } ?? Prefs()
        super.init()
    }

    private func save() {
        if let d = try? JSONEncoder().encode(prefs) { UserDefaults.standard.set(d, forKey: Reminders.key) }
    }

    func attach(_ state: AppState) {
        self.state = state
        center.delegate = self
        Task { await refreshStatus(); Push.shared.sync(state) }
        resume()
    }

    /// Tipp auf eine Mitteilung, bevor die App angemeldet war: danach dorthin gehen.
    private var waiting: String?
    func resume() {
        guard let route = waiting, state?.phase == .signedIn else { return }
        waiting = nil
        go(route)
    }

    func refreshStatus() async {
        let s = await center.notificationSettings().authorizationStatus
        denied = s == .denied
    }

    /// Einschalten fragt beim ersten Mal das System. Ohne Erlaubnis bleibt es aus.
    func setOn(_ on: Bool) async {
        guard on else { prefs.on = false; return }
        let ok = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        denied = !ok
        prefs.on = ok
        Haptics.notify(ok ? .success : .warning)
    }

    /// Neu planen, kurz gebündelt, weil Schichten, Plan und Aufgaben oft zusammen kommen.
    func sync() {
        job?.cancel()
        job = Task {
            try? await Task.sleep(nanoseconds: 500_000_000)
            guard !Task.isCancelled else { return }
            await rebuild()
        }
    }

    private struct Item { let id: String; let date: Date; let title: String; let body: String; let route: String }

    private func rebuild() async {
        let old = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(Reminders.prefix) }
        guard !Task.isCancelled else { return }
        center.removePendingNotificationRequests(withIdentifiers: old)
        guard prefs.on, !denied, let state, state.phase == .signedIn else { return }
        for item in items(state).sorted(by: { $0.date < $1.date }).prefix(50) {
            let content = UNMutableNotificationContent()
            content.title = item.title
            content.body = item.body
            content.sound = .default
            content.userInfo = ["route": item.route]
            let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: item.date)
            let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
            try? await center.add(UNNotificationRequest(identifier: Reminders.prefix + item.id, content: content, trigger: trigger))
            if Task.isCancelled { return }
        }
    }

    private static func moment(_ day: String?, _ clock: String?) -> Date? {
        let d = (day ?? "").split(separator: "-").compactMap { Int($0) }
        let c = (clock ?? "").split(separator: ":").compactMap { Int($0) }
        guard d.count == 3, c.count >= 2 else { return nil }
        return Calendar.current.date(from: DateComponents(year: d[0], month: d[1], day: d[2], hour: c[0], minute: c[1]))
    }

    private func items(_ state: AppState) -> [Item] {
        let now = Date()
        var list: [Item] = []
        let active = state.activeShift

        let horizon = now.addingTimeInterval(14 * 86_400)
        for e in state.schedule {
            guard let begin = Reminders.moment(e.date, e.startTime), begin > now.addingTimeInterval(-3_600), begin < horizon else { continue }
            let label = (e.label ?? e.title ?? "").trimmingCharacters(in: .whitespaces)
            let name = label.isEmpty ? T("Schicht") : label
            let place = state.site(forEntry: e)?.addressLine
            // Schon begonnen oder erledigt: dafür keine Erinnerung mehr.
            let started = state.shifts.contains { s in
                guard let at = s.startDate else { return false }
                let same = (s.label ?? "").lowercased() == label.lowercased() || s.isActive
                return same && abs(at.timeIntervalSince(begin)) < 3 * 3_600
            }
            if started { continue }
            let early = begin.addingTimeInterval(-Double(prefs.lead) * 60)
            if prefs.beforeShift, early > now {
                let body = [T("Beginn %@ Uhr", e.startTime ?? ""), place].compactMap { $0 }.joined(separator: ", ")
                list.append(Item(id: "vor." + e.id, date: early, title: T("In %d Minuten: %@", prefs.lead, name), body: body, route: "home"))
            }
            let late = begin.addingTimeInterval(600)
            if prefs.notStarted, late > now, active == nil {
                list.append(Item(id: "start." + e.id, date: late, title: T("Schon vor Ort?"), body: T("Deine Schicht bei %@ ist noch nicht gestartet.", name), route: "home"))
            }
        }

        if let shift = active {
            let label = (shift.label ?? "").trimmingCharacters(in: .whitespaces)
            let name = label.isEmpty ? T("Schicht") : label
            if prefs.longBreak, shift.isPaused, let since = shift.openBreakStart {
                let at = since.addingTimeInterval(45 * 60)
                if at > now {
                    list.append(Item(id: "pause", date: at, title: T("Deine Pause läuft seit 45 Minuten"), body: T("Tippe, um bei %@ weiterzuarbeiten.", name), route: "home"))
                }
            }
            if prefs.forgotten, let begin = shift.startDate {
                let plan = state.schedule.first { e in
                    guard (e.label ?? e.title ?? "").lowercased() == label.lowercased(), let b = Reminders.moment(e.date, e.startTime) else { return false }
                    return abs(b.timeIntervalSince(begin)) < 3 * 3_600
                }
                var at = begin.addingTimeInterval(10 * 3_600)
                if let plan, let b = Reminders.moment(plan.date, plan.startTime), var end = Reminders.moment(plan.date, plan.endTime) {
                    if end <= b { end = end.addingTimeInterval(86_400) }
                    at = end.addingTimeInterval(900)
                }
                if at > now {
                    list.append(Item(id: "ende", date: at, title: T("Läuft deine Schicht noch?"), body: T("Bei %@ zählt die Zeit weiter. Beende sie, wenn du fertig bist.", name), route: "home"))
                }
            }
        }

        if prefs.tasks, let five = Calendar.current.date(bySettingHour: 17, minute: 0, second: 0, of: now), five > now {
            let today = Fmt.dayKey(now)
            let open = state.tasks.filter { $0.completedAt == nil && !$0.isComplete && ($0.date ?? "") == today }
            if !open.isEmpty {
                let names = open.prefix(3).compactMap(\.title).joined(separator: ", ")
                list.append(Item(id: "aufgaben", date: five, title: open.count == 1 ? T("Heute ist noch 1 Aufgabe offen") : T("Heute sind noch %d Aufgaben offen", open.count), body: names, route: "tasks"))
            }
        }
        return list
    }

    private func go(_ route: String) {
        guard let state, state.phase == .signedIn else { waiting = route; return }
        switch route {
        case "tasks":
            if state.lens == .worker { state.selectedTab = 1 } else { state.selectedTab = 0; state.homeRoute = .tasks }
        case "chat": state.openChat()
        case "plan": state.selectedTab = 0; state.homeRoute = .plan
        case "inbox": state.selectedTab = 0; state.homeRoute = .inbox
        default: state.selectedTab = 0
        }
    }
}

extension Reminders: UNUserNotificationCenterDelegate {
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                            withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                            withCompletionHandler completionHandler: @escaping () -> Void) {
        let route = response.notification.request.content.userInfo["route"] as? String ?? "home"
        Task { @MainActor in Reminders.shared.go(route) }
        completionHandler()
    }
}

/// Hält die Erinnerungen am Stand der App.
struct ReminderSync: ViewModifier {
    @EnvironmentObject private var state: AppState
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content
            .onAppear { Reminders.shared.attach(state) }
            .onChange(of: state.schedule) { _, _ in Reminders.shared.sync() }
            .onChange(of: state.shifts) { _, _ in Reminders.shared.sync() }
            .onChange(of: state.tasks) { _, _ in Reminders.shared.sync() }
            .onChange(of: state.phase) { _, _ in
                Reminders.shared.sync()
                Push.shared.sync(state)
                Reminders.shared.resume()
            }
            .onChange(of: scenePhase) { _, p in
                guard p == .active else { return }
                UNUserNotificationCenter.current().setBadgeCount(0)
                Task { await Reminders.shared.refreshStatus(); Reminders.shared.sync(); Push.shared.sync(state) }
            }
    }
}

// MARK: - Einstellungen

/// Eine Zeile in „Mehr". Erst ein Tipp öffnet das Fenster mit allen Schaltern (Stefan, 15.12.2026).
struct PushSettingsRow: View {
    @ObservedObject private var reminders = Reminders.shared
    @State private var open = false
    var body: some View {
        Button { Haptics.tap(); open = true } label: {
            Card(padding: 8) {
                // Dieselbe Zeile wie alle anderen in „Mehr", nichts größer.
                RowLabel(symbol: "bell.fill", title: T("Push-Benachrichtigungen"), value: reminders.prefs.on && !reminders.denied ? T("An") : T("Aus"), showsChevron: true)
                    .padding(.horizontal, 12)
            }
        }
        .buttonStyle(PressStyle())
        .sheet(isPresented: $open) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    (Text(T("Push-Benachrichtigungen.")).foregroundStyle(Palette.ink) + Text(" ") + Text(T("Du entscheidest, wann sich Schifta meldet.")).foregroundStyle(Palette.soft))
                        .font(.pt(28, .heavy)).tracking(-0.7).fixedSize(horizontal: false, vertical: true)
                    ReminderSettings()
                    PushGroups()
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
            }
            .background(Palette.paper)
            .presentationDetents([.medium, .fraction(0.88)]).schiftaSheet()
        }
        .task { await reminders.refreshStatus() }
    }
}

/// Schalter für die Erinnerungen, gleich in „Mehr" und in der Einführung.
struct ReminderSettings: View {
    @ObservedObject private var reminders = Reminders.shared
    @Environment(\.openURL) private var openURL

    var body: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 4) {
                Toggle(isOn: Binding(get: { reminders.prefs.on }, set: { v in Task { await reminders.setOn(v) } })) {
                    HStack(spacing: 14) {
                        Image("i3d-glocke").resizable().scaledToFit().frame(width: 34, height: 34)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Push auf diesem iPhone")).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                            Text(reminders.prefs.on ? T("An") : T("Aus")).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                    }
                }
                .frame(minHeight: 48)
                if reminders.denied {
                    Button { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } } label: {
                        Text(T("In den iPhone-Einstellungen erlauben")).font(Typo.strong).foregroundStyle(Palette.live)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                    .buttonStyle(PressStyle())
                }
                if reminders.prefs.on {
                    row("i3d-uhr", T("Vor der Schicht"), $reminders.prefs.beforeShift)
                    if reminders.prefs.beforeShift {
                        Picker(T("Vor der Schicht"), selection: $reminders.prefs.lead) {
                            ForEach([15, 30, 60], id: \.self) { Text(T("%d Min.", $0)).tag($0) }
                        }
                        .pickerStyle(.segmented).padding(.bottom, 8)
                    }
                    row("i3d-kalender", T("Schicht nicht gestartet"), $reminders.prefs.notStarted)
                    row("i3d-sanduhr", T("Pause dauert lange"), $reminders.prefs.longBreak)
                    row("i3d-uhr", T("Schicht läuft noch"), $reminders.prefs.forgotten)
                    row("i3d-aufgaben", T("Offene Aufgaben um 17 Uhr"), $reminders.prefs.tasks)
                }
            }
            .tint(Palette.switchOn)
        }
        .animation(.schifta, value: reminders.prefs)
        .onChange(of: reminders.prefs) { _, _ in Haptics.select() }
        .task { await reminders.refreshStatus() }
    }

    private func row(_ icon: String, _ title: String, _ value: Binding<Bool>) -> some View {
        Toggle(isOn: value) {
            HStack(spacing: 14) {
                Image(icon).resizable().scaledToFit().frame(width: 30, height: 30).frame(width: 34)
                Text(title).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(2)
            }
        }
        .frame(minHeight: 52)
    }
}
