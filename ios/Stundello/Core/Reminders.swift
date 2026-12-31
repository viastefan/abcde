import SwiftUI
import UserNotifications

/// Benachrichtigungen mit Logik (Stefan, 15.12.2026). Die App plant sie auf dem Gerät aus
/// dem echten Stand und plant bei jeder Änderung neu:
///  · vor der Schicht (10/15/30/60 Min.), mit Objekt und Adresse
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
        var lead = 10
        var notStarted = true
        // Ab Werk nur das Wichtigste (Stefan, 30.12.2026, 04:23). Wer schon etwas gespeichert hat, behält seine Wahl.
        var longBreak = false
        var forgotten = false
        var tasks = false
        /// Countdown auf dem Sperrbildschirm. Ohne Wert (alte Einstellungen) gilt an.
        var lock: Bool?
        /// Zehn Minuten vor dem geplanten Ende, mit einem Spruch (Stefan, 28.12.2026). Ohne Wert gilt an.
        var nearEnd: Bool?
    }

    @Published var prefs: Prefs { didSet { if prefs != oldValue { save(); sync(); if prefs.lock != oldValue.lock, let state { LockScreen.sync(state) }; if prefs.on != oldValue.on, let state { Push.shared.sync(state) } } } }
    @Published private(set) var denied = false

    private static let key = "schifta.erinnerungen"
    private static let prefix = "schifta.r."
    private let center = UNUserNotificationCenter.current()
    private weak var state: AppState?
    private var job: Task<Void, Never>?

    private override init() {
        let data = UserDefaults.standard.data(forKey: Reminders.key)
        var kept = data.flatMap { try? JSONDecoder().decode(Prefs.self, from: $0) } ?? Prefs()
        // Zehn Minuten vorher sind jetzt der Standard (Stefan, 26.12.2026, 11:18). Wer nie etwas umgestellt hat, zieht einmal mit.
        if !UserDefaults.standard.bool(forKey: "schifta.erinnerungen.zehn") {
            if kept.lead == 30 { kept.lead = 10 }
            UserDefaults.standard.set(true, forKey: "schifta.erinnerungen.zehn")
        }
        prefs = kept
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

    /// Die Sammlung für „Noch 10 Minuten": kurz, freundlich, ohne Druck.
    static var sayings: [String] {
        [
            T("Gleich geschafft. Noch einmal durchsehen, dann ist Feierabend."),
            T("Endspurt. Was jetzt glänzt, sieht morgen jemand zuerst."),
            T("Zehn Minuten noch. Zeit für den letzten Blick in jede Ecke."),
            T("Fast fertig. Licht aus, Fenster zu, Tür ab?"),
            T("Gute Arbeit bis hierher. Jetzt nur noch aufräumen."),
            T("Der letzte Schliff zählt. Dann darfst du stolz gehen."),
            T("Gleich ist Schluss. Material zurück an seinen Platz?"),
            T("Noch ein Raum, noch ein Blick, dann ist es gut."),
            T("Du hast es fast. Denk an den Müll und an den Schlüssel."),
            T("Kurz vor dem Ende: Fehlt etwas? Dann sag es gleich der Leitung."),
            T("Feierabend in Sicht. Mach es rund."),
            T("Zehn Minuten, die den Unterschied machen."),
            T("Bald geschafft. Ein sauberer Abschluss ist die halbe Miete."),
            T("Noch kurz durchatmen, dann die letzte Runde."),
        ]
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
            // Zehn Minuten vor dem geplanten Ende: jedes Mal ein anderer Satz aus der Sammlung, je Schicht derselbe.
            if prefs.nearEnd ?? true, let begin = shift.startDate, !shift.isPaused {
                let plan = state.schedule.first { e in
                    guard (e.label ?? e.title ?? "").lowercased() == label.lowercased(), let b = Reminders.moment(e.date, e.startTime) else { return false }
                    return abs(b.timeIntervalSince(begin)) < 3 * 3_600
                }
                if let plan, let b = Reminders.moment(plan.date, plan.startTime), var end = Reminders.moment(plan.date, plan.endTime) {
                    if end <= b { end = end.addingTimeInterval(86_400) }
                    let at = end.addingTimeInterval(-600)
                    if at > now {
                        let lines = Reminders.sayings
                        let pick = lines[abs(shift.id.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF }) % lines.count]
                        list.append(Item(id: "bald", date: at, title: T("Noch 10 Minuten bei %@", name), body: pick, route: "home"))
                    }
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
        case "plan": state.openPlan()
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
            .onAppear { Reminders.shared.attach(state); LockScreen.sync(state) }
            .onOpenURL { LockScreen.open($0, state) }
            .onChange(of: state.sites.count) { _, _ in LockScreen.resume(state) }
            .onChange(of: state.schedule) { _, _ in Reminders.shared.sync(); LockScreen.sync(state) }
            .onChange(of: state.shifts) { _, _ in Reminders.shared.sync(); LockScreen.sync(state) }
            .onChange(of: state.tasks) { _, _ in Reminders.shared.sync() }
            // Widget: Rolle erst nach dem Laden der Firma bekannt, und die Leitung zeigt, wer gerade da ist.
            .onChange(of: state.lens) { _, _ in LockScreen.sync(state) }
            .onChange(of: state.working) { _, _ in LockScreen.sync(state) }
            .onChange(of: state.phase) { _, _ in
                Reminders.shared.sync()
                Push.shared.sync(state)
                Reminders.shared.resume()
                LockScreen.sync(state)
                LockScreen.resume(state)
            }
            .onChange(of: scenePhase) { _, p in
                guard p == .active else { return }
                UNUserNotificationCenter.current().setBadgeCount(0)
                Task { await Reminders.shared.refreshStatus(); Reminders.shared.sync(); Push.shared.sync(state); LockScreen.sync(state) }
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
                RowLabel(symbol: "bell.fill", title: T("Benachrichtigungen"), value: reminders.prefs.on && !reminders.denied ? T("An") : T("Aus"), showsChevron: true)
                    .padding(.horizontal, 12)
            }
        }
        .buttonStyle(PressStyle())
        .sheet(isPresented: $open) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(T("Benachrichtigungen")).sheetTitle()
                        Text(T("Du entscheidest, wann sich Stundello meldet.")).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                    ReminderSettings()
                    PushGroups()
                }
                .padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 32)
            }
            .sheetGround()
            .presentationDetents([.medium, .fraction(0.88)]).schiftaSheet()
        }
        .task { await reminders.refreshStatus() }
    }
}

/// Schalter für die Erinnerungen, gleich in „Mehr" und in der Einführung.
struct ReminderSettings: View {
    @ObservedObject private var reminders = Reminders.shared
    @Environment(\.openURL) private var openURL
    @State private var info: ReminderInfo?

    /// Neu 26.12.2026, 11:53: oben der eine Schalter für alles, darunter nach Anlass sortiert. Wie lange vorher, hat eine
    /// eigene Zeile darunter.
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                Toggle(isOn: Binding(get: { reminders.prefs.on }, set: { v in Task { await reminders.setOn(v) } })) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Auf diesem iPhone")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(reminders.denied ? T("In den iPhone-Einstellungen gesperrt") : reminders.prefs.on ? T("Eingeschaltet") : T("Ausgeschaltet")).font(Typo.small).foregroundStyle(Palette.soft).contentTransition(.opacity)
                    }
                }
                .frame(minHeight: 62)
                if reminders.denied {
                    Button { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } } label: {
                        Text(T("In den iPhone-Einstellungen erlauben")).font(.pt(15, .semibold)).foregroundStyle(Palette.link)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 18).padding(.bottom, reminders.denied ? 6 : 0).cardGround(24)
            // Der Countdown braucht keine Mitteilungen und steht darum für sich.
            VStack(spacing: 0) {
                row("lock.iphone", T("Countdown"), Binding(get: { reminders.prefs.lock ?? true }, set: { reminders.prefs.lock = $0 }),
                    T("Die nächste und die laufende Schicht zählen auf dem Sperrbildschirm mit. Dafür braucht es keine Mitteilungen."))
            }
            .padding(.vertical, 4).cardGround(24)
            if reminders.prefs.on {
                Text(T("Schicht")).sectionHead().padding(.top, 14)
                VStack(spacing: 0) {
                    row("bell", T("Bevor sie beginnt"), $reminders.prefs.beforeShift, T("Vor jeder Schicht kommt eine Mitteilung mit Uhrzeit und Adresse."))
                    // Die Minuten-Wahl hat ihre eigene Zeile, so steht alles ganz da.
                    if reminders.prefs.beforeShift { leadRow.transition(.opacity) }
                    row("play.circle", T("Noch nicht gestartet"), $reminders.prefs.notStarted, T("Zehn Minuten nach Beginn, wenn die Schicht noch nicht läuft."))
                    row("cup.and.saucer", T("Lange Pause"), $reminders.prefs.longBreak, T("Wenn deine Pause seit 45 Minuten läuft."))
                    row("flag.checkered", T("Kurz vor dem Ende"), Binding(get: { reminders.prefs.nearEnd ?? true }, set: { reminders.prefs.nearEnd = $0 }), T("Zehn Minuten vor dem geplanten Ende, mit einem kurzen Satz zum Abschluss."))
                    row("clock", T("Ende vergessen"), $reminders.prefs.forgotten, T("15 Minuten nach dem geplanten Ende, wenn die Zeit noch zählt. Ohne Plan nach 10 Stunden."))
                }
                .padding(.vertical, 4).cardGround(24)
                Text(T("Aufgaben")).sectionHead().padding(.top, 14)
                VStack(spacing: 0) { row("checklist", T("Offene Aufgaben"), $reminders.prefs.tasks, T("Um 17 Uhr, wenn heute noch Aufgaben offen sind.")) }
                    .padding(.vertical, 4).cardGround(24)
            }
        }
        .tint(Palette.switchOn)
        .animation(.schifta, value: reminders.prefs)
        .onChange(of: reminders.prefs) { _, _ in Haptics.select() }
        .reminderInfo($info)
        .task { await reminders.refreshStatus() }
    }

    private var leadRow: some View {
        HStack(spacing: 12) {
            Text(T("Wie früh")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            Spacer(minLength: 4)
            Menu {
                Picker(T("Vor der Schicht"), selection: $reminders.prefs.lead) {
                    ForEach([10, 15, 30, 60], id: \.self) { Text(T("%d Min. vorher", $0)).tag($0) }
                }
            } label: {
                HStack(spacing: 5) {
                    Text(T("%d Min. vorher", reminders.prefs.lead)).font(.pt(15, .semibold)).lineLimit(1).fixedSize()
                    Image(systemName: "chevron.up.chevron.down").font(.mark(10, .bold))
                }
                .foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 12).frame(height: 34).background(Palette.smallKey, in: Capsule())
            }
        }
        .padding(.leading, 56).padding(.trailing, 18).frame(minHeight: 48)
    }

    /// Ein Tipp auf die Zeile erklärt sie kurz, der Schalter daneben schaltet.
    private func row(_ symbol: String, _ title: String, _ value: Binding<Bool>, _ explain: String) -> some View {
        HStack(spacing: 12) {
            Button { Haptics.tap(); info = ReminderInfo(title: title, text: explain) } label: {
                HStack(spacing: 12) {
                    Image(systemName: symbol).font(.mark(17, .medium)).foregroundStyle(value.wrappedValue ? Palette.ink : Palette.faint).frame(width: 26)
                    Text(title).font(.pt(17, .medium)).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 4)
                }
                .frame(minHeight: 54).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint(explain)
            Toggle(title, isOn: value).labelsHidden()
        }
        .padding(.horizontal, 18)
    }
}

/// Kurze Erklärung zu einer Zeile in den Erinnerungen.
struct ReminderInfo: Identifiable {
    var id: String { title }
    let title: String
    let text: String
}

/// Das Erklär-Blatt: genau so hoch wie sein Inhalt, mit Pfeil eine Ebene zurück.
private struct ReminderInfoSheet: ViewModifier {
    @Binding var info: ReminderInfo?
    @State private var height: CGFloat = 200

    func body(content: Content) -> some View {
        content.sheet(item: $info) { i in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Button { info = nil } label: { HeadDisc("chevron.left") }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Zurück"))
                    Text(i.title).sheetTitle().fixedSize(horizontal: false, vertical: true)
                    Text(i.text).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 8).padding(.bottom, 24)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
            }
            .scrollBounceBehavior(.basedOnSize)
            .sheetGround().presentationDetents([.height(height + Metrics.gripSpace)]).schiftaSheet()
        }
    }
}

extension View {
    func reminderInfo(_ info: Binding<ReminderInfo?>) -> some View { modifier(ReminderInfoSheet(info: info)) }
}
