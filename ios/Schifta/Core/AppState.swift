import Foundation

/// Zentraler App-Zustand. Daten kommen aus den bestehenden API-Routen;
/// im Vorschau-Modus (Demo) aus `DemoData` — dann trägt die App sichtbar
/// ein Banner und schreibt nichts an den Server.
@MainActor
final class AppState: ObservableObject {
    enum Phase { case welcome, login, main }
    /// Rollen-Linse des Heute-Dashboards: dieselbe App, drei Inhalte.
    enum Lens { case worker, admin, client }

    @Published var phase: Phase = .welcome
    @Published var lens: Lens = .worker
    @Published var isPreview = false
    @Published var userName = ""
    @Published var userEmail = ""
    @Published var companyName: String?

    @Published var shifts: [Shift] = []
    @Published var tasks: [SchiftaTask] = []
    @Published var inspections: [Inspection] = []
    @Published var sites: [JobSite] = []
    @Published var overview: AdminOverview?

    @Published var errorMessage: String?
    @Published var isBusy = false

    private let api = APIClient.shared
    private let emailKey = "schifta.userEmail"

    var activeShift: Shift? { shifts.first { $0.isActive } }

    var todayShifts: [Shift] {
        shifts.filter { shift in
            guard let d = ISODate.parse(shift.startAt) else { return false }
            return Calendar.current.isDateInToday(d)
        }
    }

    var todayTasks: [SchiftaTask] {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        let today = f.string(from: Date())
        return tasks.filter { $0.date == today }
    }

    // MARK: Start / Anmeldung

    /// Nach dem Welcome-Screen: Besteht eine Sitzung (Cookie), geht es
    /// direkt in die App — sonst zur Anmeldung.
    func bootstrap() async {
        do {
            let company = try await api.fetchCompany()
            apply(company: company)
            await reload()
            phase = .main
        } catch {
            phase = .login
        }
    }

    func login(email: String, password: String) async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await api.login(email: email, password: password)
            UserDefaults.standard.set(email.lowercased(), forKey: emailKey)
            let company = try await api.fetchCompany()
            apply(company: company)
            await reload()
            isPreview = false
            phase = .main
        } catch {
            errorMessage = (error as? LocalizedError)?.errorDescription ?? "Anmeldung fehlgeschlagen."
        }
    }

    func enterPreview() {
        isPreview = true
        userName = "Beispiel Nutzer"
        userEmail = "demo@beispiel.de"
        let company = DemoData.company
        apply(company: company)
        shifts = DemoData.shifts
        tasks = DemoData.tasks
        inspections = DemoData.inspections
        overview = DemoData.overview
        phase = .main
    }

    func logout() async {
        if !isPreview { await api.logout() }
        isPreview = false
        shifts = []
        tasks = []
        inspections = []
        overview = nil
        companyName = nil
        lens = .worker
        phase = .login
    }

    private func apply(company: CompanyResponse) {
        companyName = company.company?.name
        sites = company.company?.sites ?? []
        if company.isOwner {
            lens = .admin
        } else if company.myMemberRole == "client" {
            lens = .client
        } else {
            lens = .worker
        }
        let myEmail = UserDefaults.standard.string(forKey: emailKey) ?? userEmail
        if let me = company.members.first(where: { $0.email.lowercased() == myEmail.lowercased() }) {
            userName = me.name
            userEmail = me.email
        } else if company.isOwner, let owner = company.members.first(where: { $0.memberRole == "admin" }) {
            userName = owner.name
            userEmail = owner.email
        }
    }

    // MARK: Laden

    func reload() async {
        if isPreview { return }
        do {
            shifts = try await api.fetchShifts()
            tasks = (try? await api.fetchTasks()) ?? tasks
            if let insp = try? await api.fetchInspections() {
                inspections = insp.inspections
                if !insp.sites.isEmpty { sites = insp.sites }
            }
            if lens == .admin {
                overview = try? await api.fetchOverview()
            }
        } catch {
            errorMessage = (error as? LocalizedError)?.errorDescription ?? "Laden fehlgeschlagen."
        }
    }

    // MARK: Schicht-Aktionen

    func startShift(label: String?, geo: GeoPoint?) async {
        if isPreview {
            let now = ISODate.string(Date())
            shifts.insert(Shift(
                id: UUID().uuidString, userEmail: userEmail, status: "running",
                startAt: now, endAt: nil, startGeo: geo, endGeo: nil,
                breaks: [], drives: [], label: label, note: nil, geoFlag: nil,
                story: [], closeout: nil, offline: nil, createdAt: now
            ), at: 0)
            return
        }
        await run {
            let shift = try await self.api.startShift(label: label, geo: geo)
            self.shifts.insert(shift, at: 0)
        }
    }

    func pauseShift() async { await patchActive(action: "pause") }
    func resumeShift() async { await patchActive(action: "resume") }

    private func patchActive(action: String) async {
        guard let active = activeShift else { return }
        if isPreview {
            updateLocal(id: active.id) { shift in
                let now = ISODate.string(Date())
                if action == "pause" {
                    shift.status = "paused"
                    shift.breaks.append(BreakPeriod(id: UUID().uuidString, startAt: now, endAt: nil))
                } else if action == "resume" {
                    shift.status = "running"
                    if let idx = shift.breaks.lastIndex(where: { $0.endAt == nil }) {
                        shift.breaks[idx].endAt = now
                    }
                }
            }
            return
        }
        await run {
            let updated = try await self.api.patchShift(id: active.id, action: action)
            self.replace(updated)
        }
    }

    func stopShift(geo: GeoPoint?, closeout: (condition: ConditionLevel, note: String?)?) async {
        guard let active = activeShift else { return }
        if isPreview {
            updateLocal(id: active.id) { shift in
                let now = ISODate.string(Date())
                if let idx = shift.breaks.lastIndex(where: { $0.endAt == nil }) {
                    shift.breaks[idx].endAt = now
                }
                shift.status = "done"
                shift.endAt = now
                shift.endGeo = geo
                if let closeout {
                    shift.closeout = ShiftCloseout(
                        condition: closeout.condition, note: closeout.note,
                        byEmail: userEmail, byName: userName, at: now
                    )
                }
            }
            return
        }
        await run {
            let updated = try await self.api.stopShift(id: active.id, geo: geo, closeout: closeout)
            self.replace(updated)
        }
    }

    func addMoment(note: String?, photoDataURL: String?, geo: GeoPoint?) async {
        guard let active = activeShift else { return }
        if isPreview {
            updateLocal(id: active.id) { shift in
                var story = shift.story ?? []
                story.append(StoryMoment(
                    id: UUID().uuidString, note: note, photoUrl: photoDataURL,
                    geo: geo, at: ISODate.string(Date())
                ))
                shift.story = story
            }
            return
        }
        await run {
            let updated = try await self.api.addMoment(shiftId: active.id, note: note, photoDataURL: photoDataURL, geo: geo)
            self.replace(updated)
        }
    }

    func saveCloseout(shiftId: String, condition: ConditionLevel, note: String?) async {
        if isPreview {
            updateLocal(id: shiftId) { shift in
                shift.closeout = ShiftCloseout(
                    condition: condition, note: note,
                    byEmail: userEmail, byName: userName, at: ISODate.string(Date())
                )
            }
            return
        }
        await run {
            let updated = try await self.api.saveCloseout(shiftId: shiftId, condition: condition, note: note)
            self.replace(updated)
        }
    }

    // MARK: Aufgaben + Kontrollen

    func toggleArea(task: SchiftaTask, area: TaskArea) async {
        let newDone = !area.done
        if isPreview {
            if let ti = tasks.firstIndex(where: { $0.id == task.id }),
               let ai = tasks[ti].areas.firstIndex(where: { $0.id == area.id }) {
                tasks[ti].areas[ai].done = newDone
                tasks[ti].areas[ai].doneAt = newDone ? ISODate.string(Date()) : nil
            }
            return
        }
        await run {
            let updated = try await self.api.toggleArea(taskId: task.id, areaId: area.id, done: newDone)
            if let idx = self.tasks.firstIndex(where: { $0.id == updated.id }) {
                self.tasks[idx] = updated
            }
        }
    }

    func createInspection(site: String, areas: [InspectionArea], note: String?, photoDataURL: String?) async {
        if isPreview {
            inspections.insert(Inspection(
                id: UUID().uuidString, companyId: "demo-company", byEmail: userEmail,
                byName: userName, byRole: lens == .client ? "client" : "admin",
                site: site, at: ISODate.string(Date()), areas: areas, note: note, photo: photoDataURL
            ), at: 0)
            return
        }
        await run {
            let created = try await self.api.createInspection(site: site, areas: areas, note: note, photoDataURL: photoDataURL)
            self.inspections.insert(created, at: 0)
        }
    }

    // MARK: Helfer

    private func run(_ work: @escaping @MainActor () async throws -> Void) async {
        isBusy = true
        defer { isBusy = false }
        do {
            try await work()
        } catch {
            errorMessage = (error as? LocalizedError)?.errorDescription ?? "Das hat nicht geklappt."
        }
    }

    private func replace(_ shift: Shift) {
        if let idx = shifts.firstIndex(where: { $0.id == shift.id }) {
            shifts[idx] = shift
        } else {
            shifts.insert(shift, at: 0)
        }
    }

    private func updateLocal(id: String, _ mutate: (inout Shift) -> Void) {
        guard let idx = shifts.firstIndex(where: { $0.id == id }) else { return }
        var copy = shifts[idx]
        mutate(&copy)
        shifts[idx] = copy
    }
}
