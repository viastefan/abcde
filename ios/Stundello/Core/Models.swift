import Foundation

/// Datenmodelle: Spiegel von `src/lib/types.ts` und der Antworten der
/// API-Routen. Bewusst nachsichtig: fast alles ist optional, Listen
/// überspringen einzelne unlesbare Einträge, statt die ganze Antwort zu verwerfen.

// MARK: - Nachsichtige Liste

private struct SkippedElement: Decodable {
    init(from decoder: Decoder) throws {}
}

/// Liste, die unlesbare Elemente überspringt.
struct LossyList<Element: Decodable>: Decodable {
    var items: [Element]

    init(items: [Element] = []) { self.items = items }

    init(from decoder: Decoder) throws {
        var container = try decoder.unkeyedContainer()
        var out: [Element] = []
        while !container.isAtEnd {
            if let value = try? container.decode(Element.self) {
                out.append(value)
            } else {
                _ = try? container.decode(SkippedElement.self)
            }
        }
        items = out
    }
}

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

    static func string(_ date: Date) -> String { withFraction.string(from: date) }

    static func parse(_ s: String?) -> Date? {
        guard let s, !s.isEmpty else { return nil }
        return withFraction.date(from: s) ?? plain.date(from: s)
    }
}

/// Anzeige von Zeit und Datum: immer 24 Stunden, Sprache der App.
enum Fmt {
    private static func formatter(_ format: String) -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.dateFormat = format
        return f
    }

    /// „08:05“
    static func time(_ date: Date) -> String { formatter("HH:mm").string(from: date) }
    static func time(iso: String?) -> String {
        guard let d = ISODate.parse(iso) else { return "" }
        return time(d)
    }

    /// „Mo., 15. Dez.“
    /// „Mo", „Di" in der Sprache der App.
    static func weekdayShort(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.setLocalizedDateFormatFromTemplate("EEE")
        return String(f.string(from: date).prefix(while: { $0 != "." }))
    }

    static func dayShort(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.setLocalizedDateFormatFromTemplate("EEEdMMM")
        return f.string(from: date)
    }

    /// „Montag, 15. Dezember“
    static func dayLong(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.setLocalizedDateFormatFromTemplate("EEEEdMMMM")
        return f.string(from: date)
    }

    /// „15. Dez.“
    static func dayMonth(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.setLocalizedDateFormatFromTemplate("dMMM")
        return f.string(from: date)
    }

    /// „Dezember 2026“
    static func month(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.setLocalizedDateFormatFromTemplate("MMMMyyyy")
        return f.string(from: date)
    }

    /// „15.12.2026“
    static func date(_ date: Date) -> String { formatter("dd.MM.yyyy").string(from: date) }

    /// „Heute, 14:05“ / „Mo., 15. Dez., 14:05“
    static func stamp(iso: String?) -> String {
        guard let d = ISODate.parse(iso) else { return "" }
        if Calendar.current.isDateInToday(d) { return T("Heute, %@", time(d)) }
        if Calendar.current.isDateInYesterday(d) { return T("Gestern, %@", time(d)) }
        return dayShort(d) + ", " + time(d)
    }

    /// „YYYY-MM-DD“ des Geräte-Tags (Schlüssel wie in der API).
    static func dayKey(_ date: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    static func date(fromDayKey key: String?) -> Date? {
        guard let key else { return nil }
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        var c = DateComponents()
        c.year = parts[0]
        c.month = parts[1]
        c.day = parts[2]
        c.hour = 12
        return Calendar.current.date(from: c)
    }

    /// „7 h 23 min“ / „42 min“, wie `formatDuration` im Web.
    static func duration(ms: Double) -> String {
        let minutes = Int((max(0, ms) / 60_000).rounded())
        let h = minutes / 60
        let m = minutes % 60
        if h <= 0 { return "\(m) min" }
        return "\(h) h \(String(format: "%02d", m)) min"
    }

    /// „07:23:05“ für den laufenden Timer.
    static func clock(ms: Double) -> String {
        let total = Int(max(0, ms) / 1000)
        return String(format: "%02d:%02d:%02d", total / 3600, (total % 3600) / 60, total % 60)
    }

    /// „1.234,56 €“
    static func euro(_ value: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "de_DE")
        f.minimumFractionDigits = 2
        f.maximumFractionDigits = 2
        return (f.string(from: NSNumber(value: value)) ?? String(format: "%.2f", value)) + "\u{202F}€"
    }
}

// MARK: - Konto

struct MeResponse: Decodable {
    var user: MeUser?
}

struct MeUser: Decodable, Equatable {
    var name: String?
    var email: String
    var avatarUrl: String?
    /// "lead" (führt eine Firma) oder "solo".
    var role: String?
    /// Eigene Ordnung von „Heute" (Views/HomeBoard.swift).
    var home: HomeLayouts? = nil
    /// Der erste Avatar, den der Server aus dem Namen macht. Steht er noch da, hat die Person kein eigenes Bild gewählt.
    var avatarGuess: String?
}

struct OKResponse: Decodable {
    var ok: Bool?
    var message: String?
    var created: Bool?
    var pending: Bool?
    var dueBy: String?
}

// MARK: - Standort

struct GeoPoint: Decodable, Equatable {
    var lat: Double
    var lng: Double
    /// Gemessene Genauigkeit in Metern.
    var accuracy: Double?
    var at: String?
}

// MARK: - Schicht

struct Period: Decodable, Identifiable, Equatable {
    var id: String
    var startAt: String
    var endAt: String?
}

struct ShiftApproval: Decodable, Equatable {
    /// "freigegeben" oder "zurueck"
    var status: String?
    var comment: String?
}

struct ShiftStampRef: Decodable { var id: String }

struct Shift: Decodable, Identifiable, Equatable {
    var id: String
    /// "running" | "paused" | "done"
    var status: String?
    var startAt: String
    var endAt: String?
    var breaks: LossyList<Period>?
    var drives: LossyList<Period>?
    var label: String?
    var note: String?
    var breakMinutesFixed: Double?
    var approval: ShiftApproval?
    /// Viel früher beendet als geplant: der gewählte Grund (fertig, abgebrochen, abgeloest, anderes).
    var earlyReason: String?
    var lateEntry: Bool?
    var offline: Bool?
    /// Tipps mit eigener Kennung, die der Server schon kennt (OfflineStamps.swift).
    var stamps: LossyList<ShiftStampRef>?

    static func == (lhs: Shift, rhs: Shift) -> Bool {
        lhs.id == rhs.id && lhs.status == rhs.status && lhs.startAt == rhs.startAt && lhs.endAt == rhs.endAt
            && (lhs.breaks?.items ?? []) == (rhs.breaks?.items ?? []) && lhs.label == rhs.label
            // Auch der Stand der Freigabe zählt: sonst blieb „Freigegeben" oder „Zurückgegeben" aus, bis sich etwas anderes änderte.
            && lhs.approval == rhs.approval && lhs.breakMinutesFixed == rhs.breakMinutesFixed && lhs.note == rhs.note
    }

    var isRunning: Bool { status == "running" }
    var isPaused: Bool { status == "paused" }
    var isActive: Bool { isRunning || isPaused }
    var isDone: Bool { status == "done" }
    var startDate: Date? { ISODate.parse(startAt) }
    var endDate: Date? { ISODate.parse(endAt) }

    private func periodsMs(_ periods: [Period], now: Date) -> Double {
        var sum: Double = 0
        for p in periods {
            guard let start = ISODate.parse(p.startAt) else { continue }
            let end = ISODate.parse(p.endAt) ?? now
            sum += max(0, end.timeIntervalSince(start) * 1000)
        }
        return sum
    }

    /// Pausen in Millisekunden (laufende Pause zählt bis jetzt), wie `breakMsTotal`.
    func breakMs(now: Date = Date()) -> Double {
        let fixed = (breakMinutesFixed ?? 0) > 0 ? (breakMinutesFixed ?? 0) * 60_000 : 0
        return periodsMs(breaks?.items ?? [], now: now) + fixed
    }

    /// Netto-Arbeitszeit: Brutto minus Pausen minus Fahrzeit, wie `netMs` im Web.
    func netMs(now: Date = Date()) -> Double {
        guard let start = startDate else { return 0 }
        let end = endDate ?? now
        let gross = end.timeIntervalSince(start) * 1000
        return max(0, gross - breakMs(now: now) - periodsMs(drives?.items ?? [], now: now))
    }

    /// Beginn der laufenden Pause.
    var openBreakStart: Date? {
        guard let open = breaks?.items.first(where: { $0.endAt == nil }) else { return nil }
        return ISODate.parse(open.startAt)
    }
}

struct ShiftsResponse: Decodable {
    var shifts: LossyList<Shift>?
}

/// Nachweis zum Schichtende: laufende Nummer und kurze Prüfsumme aus dem Protokoll.
struct ProtocolSeal: Decodable, Equatable { var no: Int; var checksum: String }

struct ShiftResponse: Decodable {
    var shift: Shift?
    var seal: ProtocolSeal?
}

/// Absage beim Schichtstart (409): Grund und, bei „zu weit weg", Objekt, Entfernung und Grenze (lib/startgate).
struct StartRefusal: Decodable {
    var error: String?
    var reason: String?
    var site: String?
    var distanceM: Double?
    var limitM: Double?
    var lead: Bool?
    var date: String?

    static func read(_ data: Data, _ http: HTTPURLResponse) -> StartRefusal? {
        guard http.statusCode == 409 else { return nil }
        return try? JSONDecoder().decode(StartRefusal.self, from: data)
    }
    /// Zu weit weg oder ohne Standort: ein frischer Punkt kann das ändern.
    var asksForPoint: Bool { reason == "too-far" || reason == "need-location" }
}

/// Was `FarStartSheet` zeigt: „too-far", „need-location", „not-today" oder „not-planned".
struct FarStart: Identifiable, Equatable {
    var reason: String
    var label: String
    var site: String?
    var distanceM: Double?
    var limitM: Double?
    var lead = false
    /// Tag des geplanten Einsatzes (not-today), „2026-12-31".
    var date: String?
    var id: String { reason + "|" + label }
    var place: String { (site ?? "").isEmpty ? label : (site ?? "") }
}

// MARK: - Aufgaben

extension LossyList: Equatable where Element: Equatable {
    static func == (l: LossyList, r: LossyList) -> Bool { l.items == r.items }
}

/// Foto an einem Bereich (`kind`: soll = Soll-Zustand der Leitung, kontrolle, nachweis, schaden).
struct AreaPhoto: Decodable, Identifiable, Equatable {
    var id: String
    var url: String
    var kind: String?
    var by: String?
    var at: String?
    var note: String?
}

/// Raum aus „Räume nach Priorität", der in einer Aufgabe oder einem Bereich steckt: index 0 ist A.
struct TaskRoom: Decodable, Equatable { var id: String; var name: String; var index: Int }

struct TaskArea: Decodable, Identifiable, Equatable {
    var id: String
    var label: String?
    var icon: String?
    var done: Bool?
    var note: String?
    var doneBy: String?
    /// "hoch" = zuerst erledigen (Leitung setzt es).
    var priority: String?
    /// Anweisung der Leitung zu diesem Bereich.
    var hint: String?
    var photos: LossyList<AreaPhoto>?
    /// Vom Server erkannter Raum mit seiner Priorität (lib/task-rooms).
    var room: TaskRoom?

    var isHigh: Bool { priority == "hoch" }
    var photoList: [AreaPhoto] { photos?.items ?? [] }

    var isDone: Bool { done ?? false }
}

struct SchiftaTask: Decodable, Identifiable, Equatable {
    var id: String
    var title: String?
    var forEmail: String?
    var siteName: String?
    /// YYYY-MM-DD
    var date: String?
    /// "HH:MM"
    var dueTime: String?
    var note: String?
    var priority: String?
    /// Wichtigster offener Raum dieser Aufgabe. Danach sortiert der Server.
    var room: TaskRoom?
    var areas: LossyList<TaskArea>?
    var completedAt: String?
    /// Ausdrücklich abgeschlossen und an die Leitung weitergegeben.
    var finishedAt: String?
    var finishedBy: String?
    /// Die Leitung hat die Abgabe geöffnet.
    var seenAt: String?
    var seenBy: String?
    /// Entscheidung der Leitung: abgenommen mit Sternen oder zurückgegeben mit Grund.
    var review: TaskReview?
    /// Über welche KI angelegt, z. B. „claude".
    var via: String?
    /// Die Leitung verlangt ein Foto (Stefan, 26.12.2026, 22:48).
    var needsPhoto: Bool?
    /// Wer sie angelegt hat: eigene Aufgaben darf man selbst wieder löschen.
    var createdBy: String?
    /// Gemeldete Probleme zu dieser Aufgabe, offene und gelöste.
    var issues: LossyList<TaskProblem>?
    var openIssues: [TaskProblem] { (issues?.items ?? []).filter { $0.resolvedAt == nil } }
    /// Ohne Foto nicht abgeben. Soll-Bilder zählen nicht, nach einer Rückgabe nur neue. Gleich wie `photoMissing` auf dem Server.
    var photoMissing: Bool {
        guard needsPhoto == true else { return false }
        let since = review?.state == "zurueck" ? review?.at ?? "" : ""
        return !areaList.flatMap(\.photoList).contains { $0.kind != "soll" && ($0.at ?? "") > since }
    }

    /// Wo die Aufgabe steht (Stefan, 26.12.2026, 08:56), gleich wie `taskStage` auf dem Server.
    enum Stage { case open, ready, waiting, accepted, back }
    var stage: Stage {
        if review?.state == "abgenommen" { return .accepted }
        if finishedAt != nil { return .waiting }
        if review?.state == "zurueck", !isComplete { return .back }
        return isComplete ? .ready : .open
    }
    /// Hier muss die Person noch etwas tun: Bereiche offen, zurückgegeben oder heute fertig, aber noch nicht abgegeben.
    var needsWork: Bool {
        switch stage {
        case .open, .back: return !isComplete
        case .ready: return date == Fmt.dayKey(Date())
        case .waiting, .accepted: return false
        }
    }

    static func == (lhs: SchiftaTask, rhs: SchiftaTask) -> Bool {
        // In Stücken: als eine lange Kette rechnet der Übersetzer zu lange daran.
        guard lhs.id == rhs.id, lhs.title == rhs.title, lhs.date == rhs.date, lhs.dueTime == rhs.dueTime else { return false }
        guard lhs.note == rhs.note, lhs.forEmail == rhs.forEmail, lhs.siteName == rhs.siteName, lhs.priority == rhs.priority else { return false }
        guard lhs.completedAt == rhs.completedAt, lhs.finishedAt == rhs.finishedAt, lhs.seenAt == rhs.seenAt, lhs.review == rhs.review else { return false }
        guard lhs.needsPhoto == rhs.needsPhoto, lhs.room == rhs.room, lhs.issues == rhs.issues else { return false }
        return lhs.areaList == rhs.areaList
    }

    var isHigh: Bool { priority == "hoch" }
    /// Alle Fotos der Bereiche, Soll-Bilder der Leitung zuerst.
    var allPhotos: [AreaPhoto] {
        let all = areaList.flatMap { $0.photoList }
        return all.filter { $0.kind == "soll" } + all.filter { $0.kind != "soll" }
    }

    var areaList: [TaskArea] { areas?.items ?? [] }
    var doneCount: Int { areaList.filter { $0.isDone }.count }
    var totalCount: Int { areaList.count }
    var isComplete: Bool { totalCount > 0 && doneCount == totalCount }
}

/// Problem an einer Aufgabe, von der Kraft oder der Leitung gemeldet (`action: "issue"`).
struct TaskProblem: Decodable, Identifiable, Equatable {
    var id: String
    var text: String
    var areaId: String?
    var by: String?
    var byEmail: String?
    var at: String?
    var resolvedAt: String?
}

struct TaskReview: Decodable, Equatable {
    var state: String?
    var at: String?
    var by: String?
    var byEmail: String?
    var stars: Int?
    var text: String?
    var points: Int?
    var first: String { (by ?? "").split(separator: " ").first.map(String.init) ?? "" }
}

struct TasksResponse: Decodable {
    var tasks: LossyList<SchiftaTask>?
}

struct TaskResponse: Decodable {
    var task: SchiftaTask?
    /// Wie viele Leitungen Bescheid bekommen haben (nur beim Abschließen).
    var told: Int?
}

// MARK: - Plan

struct ScheduleEntry: Decodable, Identifiable, Equatable {
    var id: String
    /// YYYY-MM-DD
    var date: String?
    /// "HH:MM"
    var startTime: String?
    var endTime: String?
    var title: String?
    var label: String?
    var note: String?
    var coverFrom: String?
    /// Seit wann eingesprungen (ISO) und über welche KI geplant, z. B. „claude".
    var coverAt: String?
    var via: String?
    /// Von Aven als Ersatz eingeteilt: damit kann die Person „Geht nicht" sagen.
    struct Autopilot: Decodable, Equatable { var event: String; var move: String }
    var autopilot: Autopilot?
    /// Person dieses Einsatzes (Leitung sieht auch fremde).
    var userEmail: String?
    /// Nur bei mehreren Arbeitgebern gesetzt.
    var employerName: String?
    var request: ShiftRequestInfo?
    /// Wer den Einsatz eingeteilt hat und wann: daran hängt „Neu" auf Heute.
    var assignedBy: String?
    var createdAt: String?

    var timeRange: String {
        let start = startTime ?? ""
        if let end = endTime, !end.isEmpty { return "\(start) – \(end)" }
        return start
    }
}

/// Anfrage der Person zu ihrem Einsatz: absagen oder verschieben.
struct ShiftRequestInfo: Decodable, Equatable {
    var kind: String
    var status: String
    var note: String?
    var date: String?
    var startTime: String?
    var endTime: String?
    var answer: String?
}

struct ScheduleResponse: Decodable {
    var entries: LossyList<ScheduleEntry>?
}

// MARK: - Firma

struct JobSite: Decodable, Identifiable, Equatable {
    var name: String
    var address: String?
    var street: String?
    var zip: String?
    var city: String?
    var lat: Double?
    var lng: Double?
    var radiusM: Double?
    /// Wann angelegt: frische Objekte stehen bei „Heute", auch ohne Schicht.
    var addedAt: String?
    /// Leitung am Objekt: Adressen von Inhaberin oder Admins, die hier Ansprechperson sind (Server `lib/site-leads`). Nur Zuordnung, kein Recht.
    var leads: [String]?

    var id: String { name.lowercased() }

    /// Straße und Ort getrennt, für zwei kurze Zeilen statt einer abgeschnittenen.
    var addressParts: (street: String, town: String)? {
        let clean = { (v: String?) in (v ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
        let place = [clean(zip), clean(city)].filter { !$0.isEmpty }.joined(separator: " ")
        if !clean(street).isEmpty { return (clean(street), place) }
        guard let line = addressLine, !line.isEmpty else { return nil }
        let cut = line.split(separator: ",", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
        return (cut[0], cut.count > 1 ? cut[1] : "")
    }
    var addressLine: String? {
        if let address, !address.isEmpty { return address }
        let line2 = [zip, city].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
        let full = [street, line2].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
        return full.isEmpty ? nil : full
    }
}

/// Die echte Rolle einer Person, überall gleich (Stefan, 30.12.2026, 04:25): Inhaber, Leitung, Auftraggeber, sonst die Position
/// (falls eine gesetzt ist) oder „Reinigungskraft“.
func roleWord(owner: Bool = false, memberRole: String?, role: String? = nil, position: String? = nil) -> String {
    if owner { return T("Inhaber") }
    if memberRole == "client" { return T("Auftraggeber") }
    if memberRole == "admin" || role == "lead" { return T("Leitung") }
    let own = (position ?? "").trimmingCharacters(in: .whitespaces)
    return own.isEmpty ? T("Reinigungskraft") : own
}

extension AppState {
    /// Meine eigene Rolle aus meiner Sicht (`lens`).
    var myRoleWord: String {
        switch lens {
        case .admin: return roleWord(owner: company?.isOwner == true, memberRole: "admin")
        case .client: return roleWord(memberRole: "client")
        case .worker: return roleWord(memberRole: company?.myMemberRole)
        }
    }

    /// Darf ich den Zugang dieser Person beenden? Den Inhaber entfernt niemand, andere Admins nur der Inhaber, sich selbst keiner
    /// (Regel am Server). Sonst stünde da eine Taste, die nie geht.
    func mayEnd(_ m: Member) -> Bool {
        let mail = m.email.lowercased()
        guard lens == .admin, mail != me?.email.lowercased(), mail != company?.company?.ownerEmail?.lowercased() else { return false }
        return company?.isOwner == true || !(m.memberRole == "admin" || m.role == "lead")
    }

    /// Wer die geplanten Einsätze einer Person übernehmen kann.
    func heirs(of m: Member) -> [(email: String, name: String)] {
        (company?.members?.items ?? []).filter { $0.memberRole != "client" && $0.accessState != "ausstehend" && $0.id != m.id }.map { (email: $0.email, name: $0.displayName) }
    }
}

struct CompanyInfo: Decodable, Equatable {
    var id: String?
    var name: String?
    var ownerEmail: String?
    var sites: LossyList<JobSite>?
    /// "free" | "team" (Plus) | "ultra"
    var tarif: String?
    /// Was für mich gilt: der Tarif der Firma oder mein eigener, der bessere von beiden.
    var meinTarif: String?
    /// "firma" | "selbst" | nil (Free)
    var tarifVon: String?
    var mine: String? { meinTarif ?? tarif }
    /// Branche der Firma, zum Beispiel „Reinigung“.
    var industry: String?
    /// Die Firma verlangt den Standort beim Schichtstart von Angestellten (Vorgabe: an).
    var locationRequired: Bool?
    /// Wo eine Schicht starten darf: "objekt", "km" (bis 1 km) oder "frei" (lib/startgate).
    var startRule: String?
    /// Angestellte dürfen auch ohne geplanten Einsatz starten (Vorgabe: nein).
    var startFree: Bool?
    /// Ob diese Pflicht für mich gilt: nicht für die Leitung, nicht in der Beispiel-Firma.
    var mustLocate: Bool?
    /// Zeichen der Firma, wenn die Leitung eines hochgeladen hat.
    var logoUrl: String?

    static func == (lhs: CompanyInfo, rhs: CompanyInfo) -> Bool {
        lhs.id == rhs.id && lhs.name == rhs.name && lhs.logoUrl == rhs.logoUrl && lhs.industry == rhs.industry && lhs.tarif == rhs.tarif && lhs.meinTarif == rhs.meinTarif && lhs.tarifVon == rhs.tarifVon && lhs.locationRequired == rhs.locationRequired && lhs.startRule == rhs.startRule && lhs.startFree == rhs.startFree && lhs.mustLocate == rhs.mustLocate && (lhs.sites?.items ?? []) == (rhs.sites?.items ?? [])
    }
}

struct Member: Decodable, Identifiable, Equatable {
    var name: String?
    var email: String
    var role: String?
    /// "admin" | "worker" | "client"
    var memberRole: String?
    var avatarUrl: String?
    /// "aktiv" | "ausstehend" (nur für die Leitung)
    var accessState: String?

    var id: String { email.lowercased() }
    var displayName: String { (name?.isEmpty == false ? name : nil) ?? email }
}

/// Laufende Schicht einer Person (`/api/live?who=1`, nur für die Leitung).
struct WorkingNow: Decodable, Equatable {
    var email: String
    var site: String?
    var since: String?
    var paused: Bool?
}

struct CompanyResponse: Decodable {
    var company: CompanyInfo?
    var members: LossyList<Member>?
    var isOwner: Bool?
    var myMemberRole: String?
    /// Arbeitet auf eigene Rechnung, ohne Firma: „Heute" ist der Marktplatz.
    var freelance: Bool?
    /// Schalter auf dem Server (lib/market-switch.ts). Nur ein klares Nein blendet ihn aus.
    var market: Bool?
    /// Offene Einladungen an meine Adresse, solange ich in keiner Firma bin.
    var pendingInvites: LossyList<OpenInvite>?
}

/// Einladung, die auf mich wartet (`GET api/company`). Annehmen: `POST api/invite/<token>`.
struct OpenInvite: Decodable, Equatable, Identifiable {
    var token: String
    var companyName: String
    var inviterName: String?
    /// "worker" | "client" | "admin"
    var role: String?
    var id: String { token }
}

/// Objekt-Datensatz aus `/api/sites` (Adresse, Hinweis).
struct SiteRecord: Decodable, Equatable, Identifiable {
    var id: String { name.lowercased() }
    var name: String
    var address: String?
    var note: String?
    var imageUrl: String?
    /// Bewusst ohne Bild: überall steht das Zeichen.
    var imageOff: Bool?
    var icon: String?
    var color: String?
}

struct SitesResponse: Decodable {
    var sites: LossyList<SiteRecord>?
}

// MARK: - Chat

struct ChatMate: Decodable, Equatable, Hashable { var name: String?; var email: String }

struct ChatPerson: Decodable, Identifiable, Equatable, Hashable {
    var name: String?
    var email: String
    var role: String?
    /// Gruppe: Objektname und wer mitliest. `email` ist dann „room:…".
    var site: String? = nil
    var members: [ChatMate]? = nil

    var isRoom: Bool { role == "room" }

    var id: String { email.lowercased() }
    var displayName: String { (name?.isEmpty == false ? name : nil) ?? email }
}

struct ChatLastMessage: Decodable, Equatable {
    var body: String?
    var createdAt: String?
    var fromEmail: String?
    var fromName: String?
}

struct ChatConversation: Decodable, Identifiable, Equatable {
    var person: ChatPerson
    var lastMessage: ChatLastMessage?
    var unread: Int?

    var id: String { person.id }
}

struct ChatOverview: Decodable {
    var conversations: LossyList<ChatConversation>?
    var totalUnread: Int?
}

struct ChatMessage: Decodable, Identifiable, Equatable {
    var id: String
    var fromEmail: String?
    var fromName: String?
    var toEmail: String?
    var body: String?
    var createdAt: String?
    var readAt: String?
    var files: LossyList<ChatFileInfo>?
    var place: ChatPlace?
    /// Nach einer Meldung von der Leitung entfernt.
    var removedAt: String?
    /// Antwort auf eine Nachricht desselben Gesprächs: der Ausschnitt wurde beim Senden festgehalten.
    var replyTo: ChatReply?
    /// Mit Effekt gesendet (ChatEffects.swift).
    var effect: String?
    /// Von der Person selbst geändert: klein „bearbeitet" an der Zeit.
    var editedAt: String? = nil
    /// Von der Person selbst zurückgezogen: die Blase sagt „Nachricht zurückgezogen".
    var retractedAt: String? = nil
    /// Kleine Marke an der Nachricht, „termin" = es geht um einen geänderten Einsatz (Server: lib/chat-mark.ts).
    var mark: String? = nil

    static func == (a: ChatMessage, b: ChatMessage) -> Bool {
        a.id == b.id && a.body == b.body && a.readAt == b.readAt && a.removedAt == b.removedAt && (a.files?.items ?? []) == (b.files?.items ?? []) && a.replyTo == b.replyTo
            && a.editedAt == b.editedAt && a.retractedAt == b.retractedAt && a.mark == b.mark
    }
}

/// Zitat in einer Antwort (`ChatMessage.replyTo`).
struct ChatReply: Decodable, Equatable {
    var id: String
    var fromName: String?
    var text: String?
}

/// Ansage der Leitung an das ganze Team, mit Lesebestätigung (`GET /api/chat/ansagen`).
struct AnnReader: Decodable, Equatable, Hashable {
    var name: String?
    var at: String?
    var email: String?
    /// Antwort auf eine Frage (Stelle in `options`).
    var choice: Int?
}

struct AnnItem: Decodable, Identifiable, Equatable {
    var id: String
    var body: String?
    var fromName: String?
    var createdAt: String?
    var mine: Bool?
    var readAt: String?
    var needsMe: Bool?
    /// Nur für die Leitung: wie viele sie bekommen haben, wer bestätigt hat, wer noch fehlt.
    var total: Int?
    var read: [AnnReader]?
    var open: [AnnReader]?
    var title: String?
    var important: Bool?
    /// Gültig bis einschließlich; `over`: vorbei.
    var until: String?
    var over: Bool?
    var options: [String]?
    var myChoice: Int?
    /// Geplant, noch nicht gesendet (nur Leitung).
    var publishAt: String?
    var audience: [String]?
    var remind: Bool?
    var remindedAt: String?

    /// Überschrift, sonst die ersten Worte.
    var heading: String { (title?.isEmpty == false ? title : nil) ?? String((body ?? "").prefix(80)) }

    /// Überschrift und Text, zum Kopieren und Weitergeben.
    var fullText: String { [title ?? "", body ?? ""].filter { !$0.isEmpty }.joined(separator: "\n") }

    /// Wartet auf meine Bestätigung.
    var isNew: Bool { needsMe == true && readAt == nil }
}

struct AnnData: Decodable {
    struct Site: Decodable, Identifiable, Equatable { var name: String; var count: Int?; var id: String { name } }
    struct Mate: Decodable, Identifiable, Equatable { var name: String; var email: String; var id: String { email } }
    var lead: Bool?
    var items: LossyList<AnnItem>?
    /// Wen die Leitung auswählen kann.
    var sites: [Site]?
    var people: [Mate]?

    var list: [AnnItem] { items?.items ?? [] }
    var unread: Int { list.filter(\.isNew).count }
    /// Die Leitung sieht die Zeile immer, alle anderen erst, wenn es eine Ansage gibt.
    var shown: Bool { lead == true || !list.isEmpty }
}

struct ChatThreadResponse: Decodable {
    var messages: LossyList<ChatMessage>?
}

struct ChatSendResponse: Decodable {
    var message: ChatMessage?
    /// „Ich bin krank" erkannt (feste Regeln am Server, kein Sprachmodell): nur ein Vorschlag an die Person selbst.
    var sick: ChatSick?
}

struct ChatSick: Decodable, Equatable { var from: String; var to: String }

// MARK: - Eingang

struct AppNotification: Decodable, Identifiable, Equatable {
    /// Text für Karte und Liste. „Seit 30 Minuten ohne Start" stimmt nur in dem Moment, in dem der Hinweis kommt: am Abend stand es
    /// immer noch da (Stefan, 31.12.2026, 18:18). Ältere Hinweise tragen den Satz noch, neue schickt der Server ohne ihn.
    var shownBody: String? { body?.replacingOccurrences(of: #"\s*Seit \d+ Minuten ohne Start\."#, with: "", options: .regularExpression)
        .replacingOccurrences(of: #"\s*Öffne (?:einfach )?den Einladungs-Link in deiner E-Mail\."#, with: "", options: .regularExpression).neat }
    var shownTitle: String { (title ?? "").neat }
    var isInvite: Bool { kind == "invite" && (title ?? "").hasPrefix("Einladung") }
    var id: String
    var kind: String?
    var title: String?
    var body: String?
    var createdAt: String?
    var readAt: String?
    /// Verweis auf einen Einsatz: der Tipp öffnet ihn.
    var ref: NotificationRef?
    /// Einsatz, um den es geht: Tag, Zeit und Objekt für die Karte auf „Heute".
    var plan: NotificationPlan?
    /// Anhänge einer Chat-Nachricht für die Vorschau.
    var files: LossyList<ChatFileInfo>?
    /// „dringend" oder „wichtig".
    var level: String?
    /// An wen eine Antwort geht; fehlt bei allem, was von selbst passiert.
    var replyTo: String?
    var repliedAt: String?

    var isUnread: Bool { readAt == nil }
}

struct NotificationPlan: Decodable, Equatable { var date: String; var startTime: String?; var endTime: String?; var place: String?; var title: String?; var change: String?; var count: Int? }

struct NotificationRef: Decodable, Equatable { var type: String?; var id: String?; var email: String?; var mine: Bool?; var company: String?; var site: String?; var by: String?; var byName: String?; var name: String? }

struct NotificationsResponse: Decodable {
    var notifications: LossyList<AppNotification>?
    var unread: Int?
}

// MARK: - Leitung: Übersicht

struct OverviewSiteMatch: Decodable, Equatable {
    var name: String?
    var address: String?
}

struct OverviewActive: Decodable, Equatable {
    /// "running" | "paused"
    var status: String?
    var startAt: String?
    var label: String?
    var breakMinutes: Double?
    var breakStartedAt: String?
    var site: OverviewSiteMatch?
}

struct OverviewPlan: Decodable, Equatable {
    var startTime: String?
    var endTime: String?
    var title: String?
    var label: String?
}

/// Heute schon gearbeitet: daran sieht die App, ob jemand angetreten ist.
struct OverviewShift: Decodable, Equatable { var startAt: String?; var endAt: String?; var label: String?; var breakMinutes: Double? }

struct OverviewOpenTask: Decodable, Equatable {
    var id: String?
    var title: String?
}

struct OverviewMember: Decodable, Identifiable, Equatable {
    var name: String?
    var email: String
    var memberRole: String?
    var active: OverviewActive?
    var todayPlan: LossyList<OverviewPlan>?
    var todayShifts: LossyList<OverviewShift>?
    var openTasks: LossyList<OverviewOpenTask>?

    static func == (lhs: OverviewMember, rhs: OverviewMember) -> Bool {
        lhs.email == rhs.email && lhs.name == rhs.name && lhs.active == rhs.active
            && (lhs.todayPlan?.items ?? []) == (rhs.todayPlan?.items ?? [])
            && (lhs.todayShifts?.items ?? []) == (rhs.todayShifts?.items ?? [])
            && (lhs.openTasks?.items ?? []) == (rhs.openTasks?.items ?? [])
    }

    var id: String { email.lowercased() }
    var displayName: String { (name?.isEmpty == false ? name : nil) ?? email }
}

struct OverviewSummary: Decodable, Equatable {
    var total: Int?
    var present: Int?
    var plannedToday: Int?
    var openTasks: Int?
}

struct AdminOverview: Decodable {
    var members: LossyList<OverviewMember>?
    var summary: OverviewSummary?
}

// MARK: - Lohn

struct WageLine: Decodable, Identifiable, Equatable {
    /// "YYYY-MM"
    var month: String
    /// "ohne-vertrag" | "offen" | "freigegeben" | "ausgezahlt"
    var status: String?
    var amount: Double?
    var minutes: Double?
    var shifts: Int?

    var id: String { month }
}

struct WagesResponse: Decodable {
    var lines: LossyList<WageLine>?
}

// MARK: - Datenschutz

struct PrivacyCounts: Decodable, Equatable {
    var shifts: Int?
    var tasks: Int?
    var notifications: Int?
}

struct PrivacyOverview: Decodable {
    var aiConsentAt: String?
    var deletionDueBy: String?
    var counts: PrivacyCounts?
    var isCompanyOwner: Bool?
}


/// Wo der Nutzer selbst angezeigt wird, steht „Ich" statt des eigenen Namens (Regel, Stefan, 30.12.2026, 20:27 und 21:03).
enum Who {
    @MainActor static func shown(_ name: String, _ email: String?) -> String {
        guard let email, let me = AppState.current?.me?.email, email.lowercased() == me.lowercased() else { return name }
        return T("Ich")
    }

    /// Vorname für enge Stellen. Tragen zwei im selben Kreis denselben Vornamen, kommt der erste Buchstabe des Nachnamens dazu:
    /// „Stefan D., Stefan M." statt „Stefan, Stefan" (Stefan, 30.12.2026, 21:03).
    @MainActor static func short(_ name: String, _ email: String?, among all: [String]) -> String {
        let own = shown(name, email)
        if own != name { return own }
        let parts = name.split(separator: " ").map(String.init)
        guard let first = parts.first else { return name }
        let twins = all.filter { ($0.split(separator: " ").first.map(String.init) ?? $0).lowercased() == first.lowercased() }.count
        guard twins > 1, parts.count > 1, let l = parts.last?.first else { return first }
        return first + " " + String(l) + "."
    }
}

extension String {
    /// Schöner umbrechen (Stefan, 01.01.2027, 14:00): kurze Wörter hängen am nächsten, Zahl und Einheit bleiben zusammen, am Ende steht nie
    /// ein einzelnes kurzes Wort. Dazu richtige Anführungszeichen und Komma statt Gedankenstrich.
    var neat: String {
        let nb = "\u{00A0}"
        var s = replacingOccurrences(of: #"„([^"“”]*)["”]"#, with: "„$1“", options: .regularExpression)
            .replacingOccurrences(of: " — ", with: ", ")
        s = s.replacingOccurrences(of: #"(?<![\p{L}\d])(zu|bei|in|im|an|am|um|ab|von|vor|mit|für|der|die|das|den|dem|dein|deine|du|ich|als|Dr\.) (?=\S)"#, with: "$1" + nb, options: .regularExpression)
        s = s.replacingOccurrences(of: #"(\d) (?=(?:Uhr|Std|Min|km|m|€|Tage|von)(?!\p{L}))"#, with: "$1" + nb, options: .regularExpression)
        return s.replacingOccurrences(of: #" (?=\S{1,6}$)"#, with: nb, options: .regularExpression)
    }
}
