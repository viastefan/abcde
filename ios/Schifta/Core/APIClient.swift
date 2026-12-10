import Foundation

/// API-Fehler mit der echten Server-Meldung (die API antwortet auf Deutsch).
enum APIError: LocalizedError {
    case server(String)
    case http(Int)
    case transport

    var errorDescription: String? {
        switch self {
        case .server(let message): return message
        case .http(let code): return "Der Server hat mit \(code) geantwortet."
        case .transport: return "Keine Verbindung zum Server."
        }
    }
}

/// Client gegen die bestehenden Schifta-API-Routen (`src/app/api/`).
/// Anmeldung läuft wie im Web über das Sitzungs-Cookie (`tmax_session`):
/// `URLSession` speichert es nach `POST /api/auth/login` automatisch und
/// schickt es bei jeder weiteren Anfrage mit — kein Token im Code.
final class APIClient {
    static let shared = APIClient()

    private let session: URLSession
    private let decoder = JSONDecoder()

    init(baseURL: URL = AppConfig.baseURL) {
        let config = URLSessionConfiguration.default
        config.httpCookieAcceptPolicy = .always
        config.httpShouldSetCookies = true
        config.timeoutIntervalForRequest = 30
        self.session = URLSession(configuration: config)
        self.baseURL = baseURL
    }

    let baseURL: URL

    // MARK: Transport

    private func send<T: Decodable>(_ method: String, _ path: String, body: [String: Any]? = nil) async throws -> T {
        var request = URLRequest(url: baseURL.appendingPathComponent(path))
        request.httpMethod = method
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.transport
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.transport }
        guard (200..<300).contains(http.statusCode) else {
            if let err = try? decoder.decode(ErrorResponse.self, from: data), let message = err.error {
                throw APIError.server(message)
            }
            throw APIError.http(http.statusCode)
        }
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw APIError.server("Die Antwort des Servers konnte nicht gelesen werden.")
        }
    }

    private func geoBody(_ geo: GeoPoint?) -> [String: Any]? {
        guard let geo else { return nil }
        var dict: [String: Any] = ["lat": geo.lat, "lng": geo.lng, "at": geo.at]
        if let accuracy = geo.accuracy { dict["accuracy"] = accuracy }
        return dict
    }

    // MARK: Anmeldung (Web: /api/auth/login|logout)

    func login(email: String, password: String) async throws {
        let _: OKResponse = try await send("POST", "api/auth/login", body: ["email": email, "password": password])
    }

    func logout() async {
        let _: OKResponse? = try? await send("POST", "api/auth/logout")
    }

    // MARK: Schichten (Web: /api/shifts)

    func fetchShifts() async throws -> [Shift] {
        let res: ShiftsResponse = try await send("GET", "api/shifts")
        return res.shifts
    }

    func startShift(label: String?, geo: GeoPoint?) async throws -> Shift {
        var body: [String: Any] = [:]
        if let label, !label.isEmpty { body["label"] = label }
        if let geoBody = geoBody(geo) { body["geo"] = geoBody }
        let res: ShiftResponse = try await send("POST", "api/shifts", body: body)
        return res.shift
    }

    /// Aktionen der Web-API: pause · resume · stop · addStory · closeout · driveStart · driveStop
    func patchShift(id: String, action: String, extra: [String: Any] = [:]) async throws -> Shift {
        var body: [String: Any] = ["id": id, "action": action]
        for (k, v) in extra { body[k] = v }
        let res: ShiftResponse = try await send("PATCH", "api/shifts", body: body)
        return res.shift
    }

    func stopShift(id: String, geo: GeoPoint?, closeout: (condition: ConditionLevel, note: String?)?) async throws -> Shift {
        var extra: [String: Any] = [:]
        if let geoBody = geoBody(geo) { extra["geo"] = geoBody }
        if let closeout {
            var c: [String: Any] = ["condition": closeout.condition.rawValue]
            if let note = closeout.note, !note.isEmpty { c["note"] = note }
            extra["closeout"] = c
        }
        return try await patchShift(id: id, action: "stop", extra: extra)
    }

    func addMoment(shiftId: String, note: String?, photoDataURL: String?, geo: GeoPoint?) async throws -> Shift {
        var extra: [String: Any] = [:]
        if let note, !note.isEmpty { extra["note"] = note }
        if let photoDataURL { extra["photo"] = photoDataURL }
        if let geoBody = geoBody(geo) { extra["geo"] = geoBody }
        return try await patchShift(id: shiftId, action: "addStory", extra: extra)
    }

    func saveCloseout(shiftId: String, condition: ConditionLevel, note: String?) async throws -> Shift {
        var c: [String: Any] = ["condition": condition.rawValue]
        if let note, !note.isEmpty { c["note"] = note }
        return try await patchShift(id: shiftId, action: "closeout", extra: ["closeout": c])
    }

    // MARK: Aufgaben (Web: /api/tasks)

    func fetchTasks() async throws -> [SchiftaTask] {
        let res: TasksResponse = try await send("GET", "api/tasks")
        return res.tasks
    }

    func toggleArea(taskId: String, areaId: String, done: Bool) async throws -> SchiftaTask {
        let res: TaskResponse = try await send("PATCH", "api/tasks", body: [
            "id": taskId, "action": "toggle", "areaId": areaId, "done": done,
        ])
        return res.task
    }

    // MARK: Firma + Rollen (Web: /api/company)

    func fetchCompany() async throws -> CompanyResponse {
        try await send("GET", "api/company")
    }

    // MARK: Kontrollen (Web: /api/inspections)

    func fetchInspections() async throws -> InspectionsResponse {
        try await send("GET", "api/inspections")
    }

    func createInspection(site: String, areas: [InspectionArea], note: String?, photoDataURL: String?) async throws -> Inspection {
        var body: [String: Any] = [
            "site": site,
            "areas": areas.map { area -> [String: Any] in
                var a: [String: Any] = ["label": area.label, "done": area.done]
                if let condition = area.condition { a["condition"] = condition.rawValue }
                return a
            },
        ]
        if let note, !note.isEmpty { body["note"] = note }
        if let photoDataURL { body["photo"] = photoDataURL }
        let res: InspectionResponse = try await send("POST", "api/inspections", body: body)
        return res.inspection
    }

    // MARK: Admin-Übersicht (Web: /api/admin/overview, nur Rolle „lead")

    func fetchOverview() async throws -> AdminOverview {
        try await send("GET", "api/admin/overview")
    }
}
