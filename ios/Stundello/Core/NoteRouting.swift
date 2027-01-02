import SwiftUI

/// Wohin eine Nachricht führt (Stefan, 16.12.2026): ein Tipp bringt dich genau dorthin, wo es
/// etwas zu tun gibt, aus den Nachrichten, von „Heute" und aus einer Push-Mitteilung.
enum NoteTarget: Identifiable {
    case site, siteAven, importSites, connectors, task, invite, approvals, plan, material, contracts, protection, forms, incidents, devices, inspections, documents, autopilot, objects, staff, complaints, walks, ratings, rewards, ideas
    case shift(ShiftTarget)
    case agreement(String)
    /// „Bevor es losgeht": was die Person noch unterschreiben soll (J3).
    case before
    /// Die unterschriebenen Verträge einer Person, für die Leitung.
    case signed(String)
    /// Eine beendete Schicht mit Prüfung und Protokoll: Schicht und Person.
    case worked(String, String?)
    /// Alles, was nicht angetreten wurde.
    case missed
    case missing(AusfallItem)
    /// Genau dieses Gespräch, nicht die Liste.
    case chat(ChatPerson)
    case announcements
    /// Setzt seine Höhe selbst nach dem Inhalt.
    var fits: Bool { switch self { case .worked, .missing, .before, .signed: return true; default: return false } }
    var id: String { if case .shift(let s) = self { return "shift-\(s.id)" }; if case .agreement(let a) = self { return "agreement-\(a)" }; if case .signed(let m) = self { return "signed-\(m)" }; if case .worked(let w, _) = self { return "worked-\(w)" }; if case .missing(let m) = self { return "missing-\(m.email)-\(m.id)" }; if case .chat(let p) = self { return "chat-\(p.id)" }; return "\(self)" }
}

extension AppState {
    private func route(_ r: HomeRoute) { if r == .plan { openPlan() } else { selectedTab = 0; homeRoute = r } }

    func open(_ n: AppNotification) {
        Haptics.tap()
        // Die Marke der Nachricht (neu, dringend, Einladung …) geht in derselben Farbe mit ans Ziel (Stefan, 02.01.2027; NoticeToast.swift).
        NoteTrail.shared.follow(n)
        let k = n.kind ?? ""
        switch n.ref?.type {
        case "welcome": nextSetupStep(); return
        case "shift":
            // Jemand fehlt oder kommt später: gleich dorthin, wo die Leitung entscheidet.
            if lens == .admin, k == "shift.start", let hit = AusfallStore.shared.items.first(where: { $0.id == n.ref?.id }) { noteTarget = .missing(hit); return }
            if let id = n.ref?.id { openShift(id, n.ref?.email); return }
        case "agreement": if let id = n.ref?.id { noteTarget = .agreement(id) } else { noteTarget = .documents }; return
        case "employment": if lens == .admin, let mail = n.ref?.email { noteTarget = .signed(mail) } else { noteTarget = .before }; return
        case "time": if let id = n.ref?.id { noteTarget = .worked(id, n.ref?.email) } else { route(.hours) }; return
        case "autopilot": noteTarget = .autopilot; return
        case "rooms", "service": noteTarget = .objects; return
        case "announcement": noteTarget = .announcements; return
        case "complaint": noteTarget = .complaints; return
        case "rating": noteTarget = .ratings; return
        case "walk": walkWanted = n.ref?.id; noteTarget = .walks; return
        case "task": if lens == .worker { selectedTab = 1 } else { route(.tasks) }; return
        default: break
        }
        // Ohne Verweis (Stand vor dem 31.12.2026): über den Namen im Titel zur fehlenden Person.
        if lens == .admin, NoteMark.isMissing(n), let hit = AusfallStore.shared.items.first(where: { $0.missing && (n.title ?? "").hasPrefix($0.name.components(separatedBy: " ").first ?? $0.name) }) { noteTarget = .missing(hit); return }
        // Zeit freigegeben: die Kraft sieht ihre Schicht mit dem blauen Schild.
        if k == "time.decision", lens != .admin, (n.title ?? "").lowercased().contains("zeiten") { noteTarget = .worked("", nil); return }
        // Ein Nachtrag wartet: gleich dorthin, wo die Leitung entscheidet.
        if k == "correction.request", lens == .admin { noteTarget = .approvals; return }
        if k == "wage.change" { noteTarget = .protection }
        else if k.hasPrefix("chat") {
            // Auftraggeber: genau mit der Person, die geschrieben hat (Leitung oder Admin).
            if lens == .client, let mail = n.ref?.email?.lowercased(), mail.contains("@") {
                leadChat = ChatPerson(name: company?.members?.items.first { $0.email.lowercased() == mail }?.name ?? (mail == leadPerson?.email ? leadPerson?.name : nil), email: mail, role: "lead")
            } else if let mail = n.ref?.email, let who = talkPartner(mail, title: n.title) { noteTarget = .chat(who) }
            else if k == "chat.message", n.ref == nil, isAnnouncement(n.title ?? "") { noteTarget = .announcements }
            else { openChat() }
        }
        else if k == "location.request" || k == "location.decision" { selectedTab = 0; livePulse += 1 }
        else if k == "invite" { if lens == .admin { UserDefaults.standard.set(0, forKey: "schifta.team.mode"); selectedTab = 1 } else { selectedTab = 0 } }
        else if k == "assignment" || k.hasPrefix("plan") || k.hasPrefix("cover") || k.hasPrefix("swap") || k.hasPrefix("shift") { route(.plan) }
        else if k.hasPrefix("absence") { route(.absences) }
        else if k.hasPrefix("time") || k.hasPrefix("correction") || k.hasPrefix("wage") { route(.hours) }
        else if k == "task.new" || k == "task.done" || k == "task.review" { if lens == .worker { selectedTab = 1 } else { route(.tasks) } }
        else if k.hasPrefix("material") { noteTarget = .material }
        else if k == "agreement" { noteTarget = .documents }
        else if k == "staff.data" || k == "insurance.due" { noteTarget = .staff }
        else if k == "contract.deadline" { noteTarget = .contracts }
        else if k == "inspection" { noteTarget = .inspections }
        else if k == "form.submitted" { noteTarget = .forms }
        else if k.hasPrefix("incident") { noteTarget = .incidents }
        else if k == "report" { openReport(n.title ?? "") }
        else if k == "device.due" { noteTarget = .devices }
        else if k == "room.done" || k == "service.due" || k == "handover.note" { noteTarget = .objects }
        else if k.hasPrefix("ki.") { noteTarget = .connectors }
        // Prämie angefragt oder bestätigt, Antwort auf einen Wunsch: vorher landete man nur in der Liste der Nachrichten.
        else if k.hasPrefix("game") { noteTarget = .rewards }
        else if k.hasPrefix("wish") || k == "team.reply" { noteTarget = .ideas }
        else if k.hasPrefix("market") { selectedTab = 0 }
        else { route(.inbox) }
    }

    /// Wohin der Tipp führt, als Wort für die Taste im Blatt der Nachricht (`NoteSheet`). `nil`: es gibt kein Ziel außerhalb der Nachrichten.
    /// Dieselbe Reihenfolge wie in `open(_:)`: erst der Verweis, dann die Art.
    func goalName(_ n: AppNotification) -> String? {
        let k = n.kind ?? ""
        switch n.ref?.type {
        case "shift": return T("Zum Einsatz")
        case "time": return T("Zu den Zeiten")
        case "task": return T("Zur Aufgabe")
        case "material": return T("Zum Material")
        case "chat": return T("Zum Gespräch")
        case "welcome", "agreement", "employment", "autopilot", "rooms", "service", "announcement", "complaint", "rating", "walk": return T("Ansehen")
        default: break
        }
        if k.hasPrefix("chat") { return T("Zum Gespräch") }
        if k == "assignment" || k.hasPrefix("plan") || k.hasPrefix("cover") || k.hasPrefix("swap") || k.hasPrefix("shift") { return T("Zum Plan") }
        if k.hasPrefix("time") || k.hasPrefix("correction") || k.hasPrefix("wage") { return T("Zu den Zeiten") }
        if k.hasPrefix("task") { return T("Zur Aufgabe") }
        if k.hasPrefix("material") { return T("Zum Material") }
        let known = ["absence", "agreement", "staff.data", "insurance.due", "contract.deadline", "inspection", "form.submitted", "incident", "report", "device.due", "room.done", "service.due", "handover.note", "ki.", "game", "wish", "team.reply", "market", "invite", "location"]
        return known.contains(where: { k.hasPrefix($0) }) ? T("Ansehen") : nil
    }

    /// Gespräch zu einer Adresse: aus der gemerkten Chat-Liste (mit Namen und Bild der Gruppe), sonst aus dem Team.
    func talkPartner(_ mail: String, title: String? = nil) -> ChatPerson? {
        let key = mail.lowercased()
        guard key != me?.email.lowercased() else { return nil }
        if let hit = api.cached(ChatOverview.self, key: "chat")?.conversations?.items.first(where: { $0.person.id == key }) { return hit.person }
        if key.hasPrefix("room:") {
            // „Omar in Praxis Dr. Sommer": hinter dem „in" steht die Gruppe.
            let name = title.flatMap { t in t.range(of: " in ").map { String(t[$0.upperBound...]) } }
            return ChatPerson(name: name ?? company?.company?.name, email: mail, role: "room")
        }
        guard let m = company?.members?.items.first(where: { $0.email.lowercased() == key }) else { return nil }
        return ChatPerson(name: m.displayName, email: m.email, role: m.role)
    }

    /// Älterer Server-Stand ohne Verweis: Gespräche heißen „Nachricht von …" oder „Frage zur Schicht von …", alles andere ist eine Ansage.
    private func isAnnouncement(_ title: String) -> Bool { !["Nachricht von ", "Frage zur Schicht"].contains { title.hasPrefix($0) } }

    /// Meldungen ohne Verweis (Stand vor dem 31.12.2026): Beanstandung, Rundgang und Sterne führten alle zu den Dokumenten.
    private func openReport(_ title: String) {
        if title.contains("Beanstandung") { noteTarget = .complaints }
        else if title.contains("Rundgang"), lens == .admin { noteTarget = .walks }
        else if title.contains("Sterne") { if lens == .admin { noteTarget = .ratings } else { route(.inbox) } }
        else { noteTarget = .documents }
    }

    /// Nach der Anmeldung: gleich das Fenster für den nächsten fehlenden Schritt.
    private func nextSetupStep() {
        guard company?.company != nil, lens == .admin else { selectedTab = 0; return }
        let mine = me?.email.lowercased()
        let team = (company?.members?.items ?? []).filter { $0.email.lowercased() != mine }
        if sites.isEmpty { noteTarget = .site }
        else if team.isEmpty { noteTarget = .invite }
        else { noteTarget = .plan }
    }

    /// Einsatz über Kennung und Person öffnen, auch den einer anderen Person (Leitung).
    func openShift(_ id: String, _ email: String?) {
        Task {
            var q = ["id": id]
            if let email { q["email"] = email }
            do {
                let info: ShiftInfo = try await api.get("api/schedule/detail", query: q)
                if let e = info.entry { noteTarget = .shift(.entry(e)) }
            } catch { notice = handle(error) }
        }
    }
}

/// Zeigt das Ziel als Fenster, egal auf welcher Seite man gerade ist.
struct NoteSheets: ViewModifier {
    @EnvironmentObject private var state: AppState

    func body(content: Content) -> some View {
        content.sheet(item: $state.noteTarget) { t in
            Group {
                switch t {
                case .site: SiteEditorSheet()
                case .siteAven: NelloSiteSheet()
                case .importSites: ImportFlow()
                case .connectors: NavigationStack { ConnectorsNativeView() }
                case .task: NewTaskSheet()
                case .invite: InviteSheet()
                case .approvals: NavigationStack { ApprovalsView(inSheet: true) }
                case .plan:
                    CalendarNewEntrySheet(date: Date(), members: people, presetSite: SiteFit.shared.planSite) { await state.refreshSchedule(); state.planTick += 1 }
                        .onDisappear { SiteFit.shared.planSite = "" }
                case .shift(let s): ShiftDetailSheet(target: s)
                case .agreement(let id): AgreementSheet(id: id)
                case .before: BeforeStartSheet()
                case .signed(let mail): SignedPapersSheet(email: mail)
                case .worked(let id, let mail): ShiftProofSheet(id: id, email: mail)
                case .missing(let i): AusfallSheet(item: i)
                case .missed: AusfallList()
                case .material: NavigationStack { MaterialNativeView() }
                case .contracts: NavigationStack { ContractsNativeView() }
                case .forms: NavigationStack { FormsNativeView() }
                case .incidents: NavigationStack { IncidentsNativeView() }
                case .devices: NavigationStack { DevicesNativeView() }
                case .protection: NavigationStack { ProtectionView() }
                case .inspections: NavigationStack { InspectionsNativeView() }
                case .documents: NavigationStack { DocumentsNativeView() }
                case .autopilot: NavigationStack { PlanningView() }
                case .objects: NavigationStack { ObjectsWithDue() }
                case .staff: NavigationStack { StaffView() }
                case .chat(let p): NavigationStack { ChatThreadView(person: p).toolbar { closeKey } }.environment(\.closeable, true)
                case .announcements: NavigationStack { AnnouncementsView().toolbar { closeKey } }
                case .complaints: NavigationStack { ComplaintsNativeView() }
                case .walks: NavigationStack { WalkNativeView() }
                case .ratings: NavigationStack { RatingsNativeView() }
                case .rewards: NavigationStack { RewardsView() }
                case .ideas: NavigationStack { IdeasView() }
                }
            }
            .environmentObject(state)
            .modifier(OwnHeight(on: t.fits))
            .schiftaSheet()
        }
    }

    /// Oben rechts der Weg zurück, wie im Gespräch mit der Leitung.
    private var closeKey: some ToolbarContent {
        HeadItem(.topBarTrailing) { Button { Haptics.tap(); state.noteTarget = nil } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) }
    }

    /// Blätter, die ihre Höhe selbst nach dem Inhalt setzen, bekommen keine feste dazu.
    private struct OwnHeight: ViewModifier {
        let on: Bool
        func body(content: Content) -> some View { if on { content } else { content.modifier(SiteFitDetents()) } }
    }

    private var people: [CalMember] {
        (state.company?.members?.items ?? []).filter { $0.memberRole != "client" }.map { CalMember(name: $0.displayName, email: $0.email, role: $0.memberRole) }
    }
}
