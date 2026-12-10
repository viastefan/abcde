import Foundation

/// VORSCHAU-DATEN — ausschließlich Beispiel-Inhalte für den Demo-Modus
/// (sichtbar per Banner in der App gekennzeichnet). Sie zeigen, wie die
/// Screens mit echten Daten aussehen, ohne dass ein Konto nötig ist.
/// Es sind KEINE echten Schichten, Personen oder Betriebe.
enum DemoData {
    private static func iso(minutesAgo: Double) -> String {
        ISODate.string(Date().addingTimeInterval(-minutesAgo * 60))
    }

    private static func today(_ hour: Int, _ minute: Int) -> String {
        var comps = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        comps.hour = hour
        comps.minute = minute
        return ISODate.string(Calendar.current.date(from: comps) ?? Date())
    }

    private static func todayString() -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    static var company: CompanyResponse {
        CompanyResponse(
            company: CompanyInfo(
                id: "demo-company", name: "Beispiel-Betrieb", inviteCode: "DEMO-2026",
                ownerEmail: "admin@beispiel.de",
                sites: [
                    JobSite(id: "s1", name: "Praxis Dr. Sommer", lat: 48.53, lng: 12.15, radiusM: 200, clientEmail: "praxis@beispiel.de"),
                    JobSite(id: "s2", name: "Büro am Stadtpark", lat: 48.54, lng: 12.16, radiusM: 200, clientEmail: nil),
                    JobSite(id: "s3", name: "Fitnessstudio Landshut", lat: 48.52, lng: 12.14, radiusM: 250, clientEmail: nil),
                ]
            ),
            isOwner: false,
            myMemberRole: "worker",
            clientEmails: [],
            members: [
                CompanyMember(name: "Beispiel Admin", email: "admin@beispiel.de", role: "lead", memberRole: "admin"),
                CompanyMember(name: "Beispiel Nutzer", email: "demo@beispiel.de", role: "solo", memberRole: "worker"),
            ]
        )
    }

    static var shifts: [Shift] {
        [
            Shift(
                id: "demo-shift-1", userEmail: "demo@beispiel.de", status: "done",
                startAt: today(6, 5), endAt: today(9, 40),
                startGeo: GeoPoint(lat: 48.53, lng: 12.15, accuracy: 12, at: today(6, 5)),
                endGeo: GeoPoint(lat: 48.53, lng: 12.15, accuracy: 9, at: today(9, 40)),
                breaks: [BreakPeriod(id: "b1", startAt: today(8, 0), endAt: today(8, 15))],
                drives: [],
                label: "Praxis Dr. Sommer", note: nil, geoFlag: nil,
                story: [
                    StoryMoment(id: "m1", note: "Wartezimmer fertig, Boden gewischt.", photoUrl: nil, geo: nil, at: today(7, 20)),
                    StoryMoment(id: "m2", note: "Behandlungsraum 2: Spiegel streifenfrei.", photoUrl: nil, geo: nil, at: today(8, 50)),
                ],
                closeout: ShiftCloseout(condition: .normal, note: "Praxis war heute normal verschmutzt.", byEmail: "demo@beispiel.de", byName: "Beispiel Nutzer", at: today(9, 40)),
                offline: nil, createdAt: today(6, 5)
            ),
        ]
    }

    static var tasks: [SchiftaTask] {
        [
            SchiftaTask(
                id: "demo-task-1", companyId: "demo-company", title: "Praxis Dr. Sommer — Grundreinigung",
                forEmail: "demo@beispiel.de", createdBy: "admin@beispiel.de", date: todayString(),
                dueTime: "10:00", note: nil,
                areas: [
                    TaskArea(id: "a1", label: "Klo", icon: "klo", done: true, doneAt: today(6, 40)),
                    TaskArea(id: "a2", label: "Waschbecken", icon: "waschbecken", done: true, doneAt: today(6, 55)),
                    TaskArea(id: "a3", label: "Boden", icon: "boden", done: true, doneAt: today(7, 20)),
                    TaskArea(id: "a4", label: "Spiegel", icon: "spiegel", done: false),
                    TaskArea(id: "a5", label: "Fenster", icon: "fenster", done: false),
                ],
                createdAt: iso(minutesAgo: 300), completedAt: nil
            ),
            SchiftaTask(
                id: "demo-task-2", companyId: "demo-company", title: "Büro am Stadtpark — Tagesreinigung",
                forEmail: "demo@beispiel.de", createdBy: "admin@beispiel.de", date: todayString(),
                dueTime: "13:00", note: nil,
                areas: [
                    TaskArea(id: "a6", label: "Büro", icon: "buero", done: false),
                    TaskArea(id: "a7", label: "Küche", icon: "kueche", done: false),
                    TaskArea(id: "a8", label: "Müll", icon: "muell", done: false),
                ],
                createdAt: iso(minutesAgo: 280), completedAt: nil
            ),
        ]
    }

    static var inspections: [Inspection] {
        [
            Inspection(
                id: "demo-insp-1", companyId: "demo-company", byEmail: "praxis@beispiel.de",
                byName: "Praxis Dr. Sommer", byRole: "client", site: "Praxis Dr. Sommer",
                at: iso(minutesAgo: 60 * 26),
                areas: [
                    InspectionArea(label: "Wartezimmer", done: true, condition: .leicht),
                    InspectionArea(label: "Behandlungsräume", done: true, condition: .leicht),
                    InspectionArea(label: "Sanitär", done: true, condition: .normal),
                ],
                note: "Alles in Ordnung, gerne weiter so.", photo: nil
            ),
            Inspection(
                id: "demo-insp-2", companyId: "demo-company", byEmail: "admin@beispiel.de",
                byName: "Beispiel Admin", byRole: "admin", site: "Büro am Stadtpark",
                at: iso(minutesAgo: 60 * 50),
                areas: [
                    InspectionArea(label: "Büros", done: true, condition: .normal),
                    InspectionArea(label: "Küche", done: false, condition: .stark),
                ],
                note: "Küche bitte beim nächsten Mal gründlicher.", photo: nil
            ),
        ]
    }

    static var overview: AdminOverview {
        AdminOverview(
            members: [
                OverviewMember(
                    name: "Beispiel Nutzer", email: "demo@beispiel.de", role: "solo",
                    active: OverviewActive(status: "running", startAt: today(10, 5), label: "Büro am Stadtpark"),
                    todayShifts: [], todayPlan: [OverviewPlan(startTime: "10:00", endTime: "13:00", title: "Tagesreinigung", label: "Büro am Stadtpark")],
                    tasksToday: [OverviewTaskProgress(title: "Büro am Stadtpark — Tagesreinigung", done: 0, total: 3)],
                    openTasks: []
                ),
                OverviewMember(
                    name: "Kollegin Beispiel", email: "kollegin@beispiel.de", role: "solo",
                    active: nil,
                    todayShifts: [OverviewShift(startAt: today(5, 30), endAt: today(8, 45), status: "done", label: "Fitnessstudio Landshut", geoFlag: nil)],
                    todayPlan: [], tasksToday: [], openTasks: []
                ),
            ],
            summary: OverviewSummary(total: 2, present: 1, plannedToday: 1, openTasks: 0),
            company: CompanyInfo(id: "demo-company", name: "Beispiel-Betrieb", inviteCode: "DEMO-2026", ownerEmail: "admin@beispiel.de", sites: [])
        )
    }
}
