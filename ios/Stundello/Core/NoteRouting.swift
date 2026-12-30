import SwiftUI

/// Wohin eine Nachricht führt (Stefan, 16.12.2026): ein Tipp bringt dich genau dorthin, wo es
/// etwas zu tun gibt, aus den Nachrichten, von „Heute" und aus einer Push-Mitteilung.
enum NoteTarget: Identifiable {
    case site, siteAven, importSites, connectors, task, invite, plan, material, contracts, protection, forms, incidents, devices, inspections, documents, autopilot, objects, staff
    case shift(ShiftTarget)
    case agreement(String)
    var id: String { if case .shift(let s) = self { return "shift-\(s.id)" }; if case .agreement(let a) = self { return "agreement-\(a)" }; return "\(self)" }
}

extension AppState {
    private func route(_ r: HomeRoute) { if r == .plan { openPlan() } else { selectedTab = 0; homeRoute = r } }

    func open(_ n: AppNotification) {
        Haptics.tap()
        let k = n.kind ?? ""
        switch n.ref?.type {
        case "welcome": nextSetupStep(); return
        case "shift": if let id = n.ref?.id { openShift(id, n.ref?.email); return }
        case "agreement": if let id = n.ref?.id { noteTarget = .agreement(id) } else { noteTarget = .documents }; return
        case "time": route(.hours); return
        case "autopilot": noteTarget = .autopilot; return
        case "rooms", "service": noteTarget = .objects; return
        default: break
        }
        if k == "wage.change" { noteTarget = .protection }
        else if k.hasPrefix("chat") {
            // Auftraggeber: genau mit der Person, die geschrieben hat (Leitung oder Admin).
            if lens == .client, let mail = n.ref?.email?.lowercased(), mail.contains("@") {
                leadChat = ChatPerson(name: company?.members?.items.first { $0.email.lowercased() == mail }?.name ?? (mail == leadPerson?.email ? leadPerson?.name : nil), email: mail, role: "lead")
            } else { openChat() }
        }
        else if k == "invite" { if lens == .admin { UserDefaults.standard.set(0, forKey: "schifta.team.mode"); selectedTab = 1 } else { selectedTab = 0 } }
        else if k == "assignment" || k.hasPrefix("plan") || k.hasPrefix("cover") || k.hasPrefix("swap") || k.hasPrefix("shift") { route(.plan) }
        else if k.hasPrefix("absence") { route(.absences) }
        else if k.hasPrefix("time") || k.hasPrefix("correction") || k.hasPrefix("wage") { route(.hours) }
        else if k == "task.done" || k == "task.review" { if lens == .worker { selectedTab = 1 } else { route(.tasks) } }
        else if k.hasPrefix("material") { noteTarget = .material }
        else if k == "agreement" { noteTarget = .documents }
        else if k == "staff.data" || k == "insurance.due" { noteTarget = .staff }
        else if k == "contract.deadline" { noteTarget = .contracts }
        else if k == "inspection" { noteTarget = .inspections }
        else if k == "form.submitted" { noteTarget = .forms }
        else if k.hasPrefix("incident") { noteTarget = .incidents }
        else if k == "report" { noteTarget = .documents }
        else if k == "device.due" { noteTarget = .devices }
        else if k == "room.done" || k == "service.due" || k == "handover.note" { noteTarget = .objects }
        else if k.hasPrefix("ki.") { noteTarget = .connectors }
        else if k.hasPrefix("market") { selectedTab = 0 }
        else { route(.inbox) }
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

    private func openShift(_ id: String, _ email: String?) {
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
                case .siteAven: SiteEditorSheet(aven: true)
                case .importSites: ImportFlow()
                case .connectors: NavigationStack { ConnectorsNativeView() }
                case .task: NewTaskSheet()
                case .invite: InviteSheet()
                case .plan: CalendarNewEntrySheet(date: Date(), members: people) { await state.refreshSchedule(); state.planTick += 1 }
                case .shift(let s): ShiftDetailSheet(target: s)
                case .agreement(let id): AgreementSheet(id: id)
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
                }
            }
            .environmentObject(state)
            .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private var people: [CalMember] {
        (state.company?.members?.items ?? []).filter { $0.memberRole != "client" }.map { CalMember(name: $0.displayName, email: $0.email, role: $0.memberRole) }
    }
}
