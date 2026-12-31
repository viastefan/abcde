import Foundation
import Network

// Schicht ohne Netz (Stefan, 31.12.2026): Start, Pause, Weiter und Ende gehen nie verloren. Kommt keine Antwort, bleibt der Tipp mit
// seiner echten Uhrzeit auf dem iPhone, die Schicht läuft sichtbar weiter, und alles geht der Reihe nach raus, sobald es wieder Netz
// gibt: `POST api/shifts/offline`. Der Server trägt die Uhrzeit ein und schreibt „nachgereicht" ins Protokoll. Jeder Tipp hat eine eigene
// Kennung, darum zählt er auch dann nur einmal, wenn eine Antwort verloren ging. Schnittstelle: `src/lib/shift-offline.ts`.

/// Ein Tipp, der auf Netz wartet.
struct OfflineStamp: Codable, Identifiable, Equatable {
    var id: String
    /// start | pause | resume | stop
    var kind: String
    var at: Date
    var label: String?
    var lat: Double?
    var lng: Double?
    var accuracy: Double?
    var simulated: Bool?
    /// Schicht, die der Server schon kennt.
    var shiftId: String?
    /// Kennung des gemerkten Starts, wenn die Schicht ohne Netz begann.
    var startId: String?
    var earlyReason: String?

    init(id: String, kind: String, at: Date, label: String? = nil, geo: [String: Any]? = nil, shiftId: String? = nil, startId: String? = nil, earlyReason: String? = nil) {
        self.id = id
        self.kind = kind
        self.at = at
        self.label = label
        lat = geo?["lat"] as? Double
        lng = geo?["lng"] as? Double
        accuracy = geo?["accuracy"] as? Double
        simulated = geo?["simulated"] as? Bool
        self.shiftId = shiftId
        self.startId = startId
        self.earlyReason = earlyReason
    }

    var body: [String: Any] {
        var out: [String: Any] = ["id": id, "kind": kind, "at": ISODate.string(at)]
        if let label, !label.isEmpty { out["label"] = label }
        if let shiftId { out["shiftId"] = shiftId }
        if let startId { out["startId"] = startId }
        if let earlyReason { out["earlyReason"] = earlyReason }
        if let lat, let lng {
            var geo: [String: Any] = ["lat": lat, "lng": lng]
            if let accuracy { geo["accuracy"] = accuracy }
            if simulated == true { geo["simulated"] = true }
            out["geo"] = geo
        }
        return out
    }

    /// Schicht in der Liste, zu der dieser Tipp gehört.
    var target: String? { shiftId ?? startId.map { Shift.localPrefix + $0 } }

    /// „Start 06:01"
    var line: String {
        let word: String
        switch kind {
        case "start": word = T("Start")
        case "pause": word = T("Pause")
        case "resume": word = T("Weiter")
        default: word = T("Ende")
        }
        return word + " " + Fmt.time(at)
    }

    /// Lohnt es, den Tipp zu merken? Kein Netz, Zeitüberschreitung oder ein Server, der gerade nicht kann.
    static func later(_ error: Error) -> Bool {
        guard let e = error as? APIError else { return false }
        if case .transport = e { return true }
        guard let status = e.httpStatus else { return false }
        return status >= 500 || status == 408 || status == 429
    }

    /// Schichten vom Server und was noch wartet zu einer Anzeige zusammenlegen (gleiche Regeln wie `Clock.tsx` im Web).
    static func merge(_ server: [Shift], _ waiting: [OfflineStamp]) -> [Shift] {
        guard !waiting.isEmpty else { return server }
        var out = server
        /// Kennung des Starts → Kennung der Schicht in der Liste.
        var born: [String: String] = [:]
        for w in waiting {
            let time = ISODate.string(w.at)
            if w.kind == "start" {
                if let known = out.first(where: { s in (s.stamps?.items ?? []).contains { $0.id == w.id } }) { born[w.id] = known.id; continue }
                let own = Shift.localPrefix + w.id
                born[w.id] = own
                out.insert(Shift(id: own, status: "running", startAt: time, label: w.label, offline: true), at: 0)
                continue
            }
            let target = w.shiftId ?? w.startId.map { born[$0] ?? Shift.localPrefix + $0 }
            guard let i = out.firstIndex(where: { $0.id == target }), out[i].isActive else { continue }
            var pauses = out[i].breaks?.items ?? []
            if w.kind == "pause" {
                guard out[i].isRunning else { continue }
                pauses.append(Period(id: w.id, startAt: time, endAt: nil))
                out[i].status = "paused"
            } else {
                for k in pauses.indices where pauses[k].endAt == nil { pauses[k].endAt = time }
                out[i].status = w.kind == "stop" ? "done" : "running"
                if w.kind == "stop" { out[i].endAt = time; out[i].earlyReason = w.earlyReason }
            }
            out[i].breaks = LossyList(items: pauses)
        }
        return out
    }
}

extension Shift {
    static let localPrefix = "offline-"
    /// Gibt es nur auf diesem iPhone: der Server kennt sie noch nicht.
    var isLocal: Bool { id == "pending-start" || id.hasPrefix(Shift.localPrefix) }
    /// Kennung des gemerkten Starts.
    var localStart: String? { id.hasPrefix(Shift.localPrefix) ? String(id.dropFirst(Shift.localPrefix.count)) : nil }
}

/// Antwort auf das Nachreichen. Was in `results` steht, ist erledigt, alles andere bleibt liegen.
struct OfflineReply: Decodable {
    struct Item: Decodable {
        var id: String
        /// ok | already | refused
        var status: String
        var shiftId: String?
        var reason: String?
        var error: String?
        var site: String?
        var distanceM: Double?
        var limitM: Double?
        var lead: Bool?
    }
    var results: LossyList<Item>?
    var shifts: LossyList<Shift>?
}

/// Ablage je Konto, dauerhaft (nicht im Zwischenspeicher). Abmelden löscht sie nicht: die Zeit gehört der Person.
enum OfflineBox {
    private static func slot(_ email: String) -> String { "schifta.ohne-netz.\(email.lowercased())" }

    static func load(_ email: String?) -> [OfflineStamp] {
        guard let email, !email.isEmpty, let data = UserDefaults.standard.data(forKey: slot(email)) else { return [] }
        return (try? JSONDecoder().decode([OfflineStamp].self, from: data)) ?? []
    }

    static func save(_ list: [OfflineStamp], for email: String?) {
        guard let email, !email.isEmpty else { return }
        if list.isEmpty { UserDefaults.standard.removeObject(forKey: slot(email)); return }
        guard let data = try? JSONEncoder().encode(list) else { return }
        UserDefaults.standard.set(data, forKey: slot(email))
    }
}

/// Meldet, wenn das Netz wieder da ist. Fragt nichts ab, das System sagt Bescheid.
final class NetWatch {
    private let monitor = NWPathMonitor()
    private var started = false

    func start(_ changed: @escaping @MainActor @Sendable (Bool) -> Void) {
        guard !started else { return }
        started = true
        monitor.pathUpdateHandler = { path in
            let up = path.status == .satisfied
            Task { @MainActor in changed(up) }
        }
        monitor.start(queue: DispatchQueue(label: "de.stundello.netz"))
    }
}

/// Die App geht zu, bevor es Netz gab: das System schickt den Rest selbst, sobald es kann. Die Antwort braucht niemand, beim nächsten
/// Öffnen fragt die App noch einmal nach und bekommt „schon da". Ohne `sentAt`, weil niemand weiß, wann es wirklich rausgeht.
enum OfflineCourier {
    private static let session: URLSession = {
        let c = URLSessionConfiguration.background(withIdentifier: "de.stundello.nachreichen")
        c.sessionSendsLaunchEvents = false
        c.isDiscretionary = false
        c.timeoutIntervalForResource = 24 * 3600
        return URLSession(configuration: c)
    }()

    static func hand(_ stamps: [OfflineStamp], baseURL: URL) {
        let body: [String: Any] = ["stamps": stamps.prefix(50).map(\.body)]
        guard !stamps.isEmpty, let data = try? JSONSerialization.data(withJSONObject: body),
              let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return }
        let file = folder.appendingPathComponent("nachreichen.json")
        guard (try? data.write(to: file, options: .atomic)) != nil else { return }
        var request = URLRequest(url: baseURL.appendingPathComponent("api/shifts/offline"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        for (key, value) in HTTPCookie.requestHeaderFields(with: HTTPCookieStorage.shared.cookies(for: baseURL) ?? []) { request.setValue(value, forHTTPHeaderField: key) }
        let ready = request
        // Eine ältere Fassung, die noch wartet, ersetzt diese hier.
        session.getAllTasks { old in
            old.forEach { $0.cancel() }
            session.uploadTask(with: ready, fromFile: file).resume()
        }
    }
}
