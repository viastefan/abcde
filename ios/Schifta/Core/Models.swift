import Foundation

/// Datenmodelle — Spiegel von `src/lib/types.ts` (Web). Zeitstempel bleiben
/// ISO-Strings wie im JSON der API; `ISODate` wandelt für die Anzeige.
/// Optionale Felder entsprechen exakt den optionalen Feldern der Web-Typen.

// MARK: - Zeit

enum ISODate {
    private static let withFraction: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
    private static let plain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    static func parse(_ s: String?) -> Date? {
        guard let s else { return nil }
        return withFraction.date(from: s) ?? plain.date(from: s)
    }

    static func string(_ date: Date) -> String { withFraction.string(from: date) }

    /// „7 h 23 min" / „42 min" — wie `formatDuration` im Web.
    static func duration(_ ms: Double) -> String {
        let minutes = Int((ms / 60_000).rounded())
        let h = minutes / 60
        let m = minutes % 60
        if h <= 0 { return "\(m) min" }
        return "\(h) h \(String(format: "%02d", m)) min"
    }

    /// „07:12" aus einem ISO-Zeitstempel (lokale Zeit).
    static func timeLabel(_ iso: String?) -> String {
        guard let d = parse(iso) else { return "—" }
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        return f.string(from: d)
    }
}

// MARK: - Standort

struct GeoPoint: Codable, Equatable {
    var lat: Double
    var lng: Double
    /// Gemessene Genauigkeit in Metern — wird mitgespeichert, nichts vorgetäuscht.
    var accuracy: Double?
    var at: String
}

// MARK: - Schicht (Web: Shift)

struct BreakPeriod: Codable, Identifiable, Equatable {
    var id: String
    var startAt: String
    var endAt: String?
}

struct DrivePeriod: Codable, Identifiable, Equatable {
    var id: String
    var startAt: String
    var endAt: String?
}

struct StoryMoment: Codable, Identifiable, Equatable {
    var id: String
    var note: String?
    var photoUrl: String?
    var geo: GeoPoint?
    var at: String
}

struct GeoFlag: Codable, Equatable {
    var siteName: String
    var distanceM: Double
    var radiusM: Double
    var at: String
    var flaggedAt: String
}

/// Zustands-Skala (Reinigung) — Werte + Labels wie im Web (`CONDITION_LABELS`).
enum ConditionLevel: String, Codable, CaseIterable, Equatable {
    case leicht
    case normal
    case stark

    var label: String {
        switch self {
        case .leicht: return "Leicht verschmutzt"
        case .normal: return "Normal"
        case .stark: return "Stark verschmutzt"
        }
    }

    var shortLabel: String {
        switch self {
        case .leicht: return "Leicht"
        case .normal: return "Normal"
        case .stark: return "Stark"
        }
    }
}

struct ShiftCloseout: Codable, Equatable {
    var condition: ConditionLevel
    var note: String?
    var byEmail: String
    var byName: String
    var at: String
}

struct Shift: Codable, Identifiable, Equatable {
    var id: String
    var userEmail: String
    var status: String            // "running" | "paused" | "done"
    var startAt: String
    var endAt: String?
    var startGeo: GeoPoint?
    var endGeo: GeoPoint?
    var breaks: [BreakPeriod]
    var drives: [DrivePeriod]?
    var label: String?
    var note: String?
    var geoFlag: GeoFlag?
    var story: [StoryMoment]?
    var closeout: ShiftCloseout?
    var offline: Bool?
    var createdAt: String

    var isActive: Bool { status == "running" || status == "paused" }

    /// Netto-Arbeitszeit in Millisekunden — dieselbe Rechnung wie `netMs` im Web:
    /// Brutto minus Pausen minus Fahrzeit (drei getrennte Kategorien).
    func netMs(now: Date = Date()) -> Double {
        let start = ISODate.parse(startAt) ?? now
        let end = ISODate.parse(endAt) ?? now
        let gross = end.timeIntervalSince(start) * 1000
        func periodsMs(_ periods: [BreakPeriod]?) -> Double {
            (periods ?? []).reduce(0) { sum, p in
                let s = ISODate.parse(p.startAt) ?? now
                let e = ISODate.parse(p.endAt) ?? now
                return sum + max(0, e.timeIntervalSince(s) * 1000)
            }
        }
        let drivesMs = (drives ?? []).reduce(0.0) { sum, p in
            let s = ISODate.parse(p.startAt) ?? now
            let e = ISODate.parse(p.endAt) ?? now
            return sum + max(0, e.timeIntervalSince(s) * 1000)
        }
        return max(0, gross - periodsMs(breaks) - drivesMs)
    }
}

// MARK: - Aufgaben (Web: Task)

struct TaskArea: Codable, Identifiable, Equatable {
    var id: String
    var label: String
    var icon: String
    var done: Bool
    var doneAt: String?
    var photoUrl: String?
    var note: String?
}

struct SchiftaTask: Codable, Identifiable, Equatable {
    var id: String
    var companyId: String
    var title: String
    var forEmail: String
    var createdBy: String
    var date: String              // YYYY-MM-DD
    var dueTime: String?
    var note: String?
    var areas: [TaskArea]
    var createdAt: String
    var completedAt: String?

    var doneCount: Int { areas.filter { $0.done }.count }
    var isComplete: Bool { !areas.isEmpty && doneCount == areas.count }
}

// MARK: - Kontrollen / Rundgänge (Web: Inspection)

struct InspectionArea: Codable, Equatable {
    var label: String
    var done: Bool
    var condition: ConditionLevel?
}

struct Inspection: Codable, Identifiable, Equatable {
    var id: String
    var companyId: String
    var byEmail: String
    var byName: String
    var byRole: String            // "admin" | "client"
    var site: String
    var at: String
    var areas: [InspectionArea]
    var note: String?
    var photo: String?

    var doneCount: Int { areas.filter { $0.done }.count }
}

// MARK: - Firma (Web: /api/company)

struct JobSite: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    /// Geo-Felder sind optional: `/api/company` liefert sie voll,
    /// `/api/inspections` nur als { id, name, clientEmail }.
    var lat: Double?
    var lng: Double?
    var radiusM: Double?
    var clientEmail: String?
}

struct CompanyInfo: Codable, Equatable {
    var id: String
    var name: String
    var inviteCode: String
    var ownerEmail: String
    var sites: [JobSite]?
}

struct CompanyMember: Codable, Equatable {
    var name: String
    var email: String
    var role: String              // "solo" | "lead"
    var memberRole: String?       // "worker" | "client" | "admin"
}

struct CompanyResponse: Codable {
    var company: CompanyInfo?
    var isOwner: Bool
    var myMemberRole: String?
    var clientEmails: [String]?
    var members: [CompanyMember]
}

// MARK: - Admin-Übersicht (Web: /api/admin/overview)

struct OverviewActive: Codable, Equatable {
    var status: String
    var startAt: String
    var label: String?
}

struct OverviewShift: Codable, Equatable {
    var startAt: String
    var endAt: String?
    var status: String
    var label: String?
    var geoFlag: GeoFlag?
}

struct OverviewPlan: Codable, Equatable {
    var startTime: String
    var endTime: String?
    var title: String
    var label: String?
}

struct OverviewTaskProgress: Codable, Equatable {
    var title: String
    var done: Int
    var total: Int
}

struct OverviewOpenTask: Codable, Identifiable, Equatable {
    var id: String
    var title: String
    var date: String
    var dueTime: String?
    var done: Int
    var total: Int
}

struct OverviewMember: Codable, Identifiable, Equatable {
    var name: String
    var email: String
    var role: String
    var active: OverviewActive?
    var todayShifts: [OverviewShift]
    var todayPlan: [OverviewPlan]
    var tasksToday: [OverviewTaskProgress]
    var openTasks: [OverviewOpenTask]

    var id: String { email }
}

struct OverviewSummary: Codable, Equatable {
    var total: Int
    var present: Int
    var plannedToday: Int
    var openTasks: Int
}

struct AdminOverview: Codable {
    var members: [OverviewMember]
    var summary: OverviewSummary
    var company: CompanyInfo?
}

// MARK: - Antwort-Hüllen der API

struct ShiftsResponse: Codable { var shifts: [Shift] }
struct ShiftResponse: Codable { var shift: Shift }
struct TasksResponse: Codable { var tasks: [SchiftaTask]; var scope: String? }
struct TaskResponse: Codable { var task: SchiftaTask }

struct InspectionsResponse: Codable {
    var inspections: [Inspection]
    var sites: [JobSite]
    var isOwner: Bool
    var isClient: Bool
    var noCompany: Bool?
}

struct InspectionResponse: Codable { var inspection: Inspection }
struct OKResponse: Codable { var ok: Bool? }
struct ErrorResponse: Codable { var error: String? }
