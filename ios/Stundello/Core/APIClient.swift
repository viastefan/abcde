import Foundation

/// API-Fehler mit der echten Server-Meldung (die API antwortet auf Deutsch).
enum APIError: LocalizedError {
    /// Meldung des Servers, dazu der maschinenlesbare Grund (`reason`), falls vorhanden.
    case server(message: String, reason: String?, status: Int)
    /// Sitzung fehlt oder ist abgelaufen (401).
    case unauthorized(message: String?)
    case http(Int)
    case transport
    case unreadable

    var errorDescription: String? {
        switch self {
        // Der Server antwortet deutsch. Steht der Satz in den Übersetzungen, sieht ihn jede Person in ihrer Sprache.
        case .server(let message, _, _): return T(message)
        case .unauthorized(let message): return message.map { T($0) } ?? T("Bitte melde dich neu an.")
        case .http(let code): return T("Der Server hat mit %d geantwortet.", code)
        case .transport: return T("Keine Verbindung. Bitte prüfe dein Netz.")
        case .unreadable: return T("Die Antwort des Servers konnte nicht gelesen werden.")
        }
    }

    var reason: String? {
        if case .server(_, let reason, _) = self { return reason }
        return nil
    }

    /// HTTP-Status, wenn der Server geantwortet hat (403 = kein Zutritt, zum Beispiel als Auftraggeber).
    var httpStatus: Int? {
        switch self {
        case .server(_, _, let status): return status
        case .http(let status): return status
        case .unauthorized: return 401
        case .transport, .unreadable: return nil
        }
    }

    var isUnauthorized: Bool {
        if case .unauthorized = self { return true }
        return false
    }
}

/// Fehler-Antwort der API: `{ "error": "…", "reason": "…" }`.
private struct ErrorBody: Decodable {
    var error: String?
    var reason: String?
}

/// Client gegen die Schifta-API (`src/app/api/`).
/// Anmeldung wie im Web über das Sitzungs-Cookie `tmax_session`:
/// `URLSession` speichert es nach der Anmeldung (auch die Erneuerung durch
/// die Middleware) und schickt es bei jeder Anfrage mit. Kein Token im Code.
final class APIClient {
    static let shared = APIClient()

    let baseURL: URL
    private let session: URLSession
    private let decoder = JSONDecoder()
    private let cookieName = "tmax_session"

    init(baseURL: URL = AppConfig.baseURL) {
        let config = URLSessionConfiguration.default
        config.httpCookieStorage = HTTPCookieStorage.shared
        config.httpCookieAcceptPolicy = .always
        config.httpShouldSetCookies = true
        config.timeoutIntervalForRequest = 30
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        self.session = URLSession(configuration: config)
        self.baseURL = baseURL
        moveSession()
    }

    /// Wer schon angemeldet war, bleibt es nach dem Umzug auf stundello.de.
    private func moveSession() {
        guard !hasSessionCookie else { return }
        let storage = HTTPCookieStorage.shared
        guard let old = AppConfig.oldBaseURLs.flatMap({ storage.cookies(for: $0) ?? [] }).first(where: { $0.name == cookieName && !$0.value.isEmpty }), let host = baseURL.host else { return }
        var p: [HTTPCookiePropertyKey: Any] = [.name: old.name, .value: old.value, .domain: host, .path: "/", .secure: "TRUE"]
        if let until = old.expiresDate { p[.expires] = until }
        if let moved = HTTPCookie(properties: p) { storage.setCookie(moved); storage.deleteCookie(old) }
    }

    // MARK: Sitzung

    /// Liegt ein Sitzungs-Cookie für den Server vor?
    var hasSessionCookie: Bool {
        let cookies = HTTPCookieStorage.shared.cookies(for: baseURL) ?? []
        return cookies.contains { $0.name == cookieName && !$0.value.isEmpty }
    }

    /// Alle Cookies des Servers entfernen (Abmelden, Konto gelöscht).
    func clearCookies() {
        let storage = HTTPCookieStorage.shared
        for cookie in storage.cookies(for: baseURL) ?? [] {
            storage.deleteCookie(cookie)
        }
    }

    // MARK: Transport

    private func makeRequest(_ method: String, _ path: String, query: [String: String], body: [String: Any]?) throws -> URLRequest {
        let url = baseURL.appendingPathComponent(path)
        guard var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            throw APIError.transport
        }
        if !query.isEmpty {
            components.queryItems = query.keys.sorted().map { URLQueryItem(name: $0, value: query[$0]) }
        }
        guard let finalURL = components.url else { throw APIError.transport }
        var request = URLRequest(url: finalURL)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        return request
    }

    /// Rohdaten einer Anfrage; wirft bei jedem Status außerhalb 2xx.
    /// `accept`: Absagen mit diesen Status kommen samt Inhalt zurück, weil der Aufrufer ihre Felder selbst liest
    /// (Schichtstart: „zu weit weg" mit Entfernung und Objekt).
    func raw(_ method: String, _ path: String, query: [String: String] = [:], body: [String: Any]? = nil, timeout: TimeInterval? = nil, accept: Set<Int> = []) async throws -> (Data, HTTPURLResponse) {
        var request = try makeRequest(method, path, query: query, body: body)
        #if DEBUG
        // Offene Szene (Views/Szenen.swift): Beispiel-Antworten vom Gerät, sonst nichts. Keine Anfrage verlässt die App.
        if let nr = Szenen.aktiv {
            guard let data = Szenen.antwort(nr, method, path, query, body), let url = request.url,
                  let ok = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil) else { throw APIError.transport }
            return (data, ok)
        }
        #endif
        if let timeout { request.timeoutInterval = timeout }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            // Seite verlassen, bevor die Antwort da war: kein Fehler, also auch keine Meldung.
            if Task.isCancelled || (error as? URLError)?.code == .cancelled { throw CancellationError() }
            throw APIError.transport
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.transport }
        guard (200..<300).contains(http.statusCode) || accept.contains(http.statusCode) else {
            let parsed = try? decoder.decode(ErrorBody.self, from: data)
            if http.statusCode == 401, parsed?.reason == nil {
                throw APIError.unauthorized(message: parsed?.error)
            }
            if let message = parsed?.error, !message.isEmpty {
                throw APIError.server(message: message, reason: parsed?.reason, status: http.statusCode)
            }
            throw APIError.http(http.statusCode)
        }
        return (data, http)
    }

    /// Anfrage mit JSON-Antwort. Mit `cacheKey` wird die Antwort für den
    /// nächsten Start abgelegt (erst der gemerkte Stand, dann der frische).
    func request<T: Decodable>(_ method: String, _ path: String, query: [String: String] = [:], body: [String: Any]? = nil, cacheKey: String? = nil) async throws -> T {
        let (data, _) = try await raw(method, path, query: query, body: body)
        do {
            let value = try decoder.decode(T.self, from: data)
            #if DEBUG
            if Szenen.aktiv != nil { return value }
            #endif
            if let cacheKey { ResponseCache.write(data, key: cacheKey) }
            return value
        } catch {
            throw APIError.unreadable
        }
    }

    func get<T: Decodable>(_ path: String, query: [String: String] = [:], cacheKey: String? = nil) async throws -> T {
        try await request("GET", path, query: query, cacheKey: cacheKey)
    }

    /// Gemerkte Antwort von der Platte, falls vorhanden und lesbar.
    func cached<T: Decodable>(_ type: T.Type, key: String) -> T? {
        guard let data = ResponseCache.read(key: key) else { return nil }
        return try? decoder.decode(T.self, from: data)
    }

    /// Datei laden (PDF, Daten-Export) und in den temporären Ordner legen.
    func download(_ method: String, _ path: String, query: [String: String] = [:], body: [String: Any]? = nil, fallbackName: String) async throws -> URL {
        let (data, http) = try await raw(method, path, query: query, body: body)
        var name = fallbackName
        if let disposition = http.value(forHTTPHeaderField: "Content-Disposition"),
           let range = disposition.range(of: "filename=\"") {
            let rest = disposition[range.upperBound...]
            if let end = rest.firstIndex(of: "\"") {
                let candidate = String(rest[..<end])
                if !candidate.isEmpty, !candidate.contains("/") { name = candidate }
            }
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("schifta-dateien", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let target = folder.appendingPathComponent(name)
        do {
            try data.write(to: target, options: .atomic)
        } catch {
            throw APIError.unreadable
        }
        return target
    }
}

/// Gemerkte Antworten auf der Platte (Caches-Ordner): Die App zeigt beim
/// Start zuerst den letzten Stand und lädt dann frisch nach. Abmelden löscht alles.
enum ResponseCache {
    private static var folder: URL? {
        guard let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
        let dir = base.appendingPathComponent("schifta-stand", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static func file(_ key: String) -> URL? {
        let safe = key.map { $0.isLetter || $0.isNumber ? $0 : Character("_") }
        return folder?.appendingPathComponent(String(safe) + ".json")
    }

    static func write(_ data: Data, key: String) {
        guard let url = file(key) else { return }
        try? data.write(to: url, options: .atomic)
    }

    static func read(key: String) -> Data? {
        guard let url = file(key) else { return nil }
        return try? Data(contentsOf: url)
    }

    static func clear() {
        guard let dir = folder else { return }
        try? FileManager.default.removeItem(at: dir)
    }
}
