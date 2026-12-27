import Foundation

/// Was „nach rechts" bei einer Nachricht heißt. Entscheiden darf nur die Leitung, und nur, wenn die Nachricht den Antrag mitbringt.
enum NoteWay: Equatable {
    /// `clean`: die Prüfung hat nichts bemerkt. Sonst öffnet sich die Freigabe, statt blind freizugeben.
    case time(String, clean: Bool), absence(String), swap(String), reply, look

    var decides: Bool {
        switch self {
        case .time(_, let clean): return clean
        case .absence, .swap: return true
        case .reply, .look: return false
        }
    }
    var label: String {
        switch self {
        case .time(_, let clean): return clean ? T("Freigeben") : T("Prüfen")
        case .absence: return T("Genehmigen")
        case .swap: return T("Freigeben")
        case .reply: return T("Antworten")
        case .look: return T("Ansehen")
        }
    }
    var symbol: String {
        switch self {
        case .time(_, let clean): return clean ? "checkmark" : "eye.fill"
        case .absence, .swap: return "checkmark"
        case .reply: return "arrowshape.turn.up.left.fill"
        case .look: return "arrow.right"
        }
    }
    var done: String { if case .absence = self { return T("Genehmigt") }; return T("Freigegeben") }
}

extension AppState {
    /// `clean` enthält die Schichten, bei denen die Prüfung nichts bemerkt hat.
    func goodWay(_ n: AppNotification, clean: Set<String>) -> NoteWay {
        let k = n.kind ?? ""
        if k == "chat.message" { return .reply }
        guard lens == .admin, let id = n.ref?.id else { return .look }
        switch n.ref?.type {
        case "time": return .time(id, clean: clean.contains(id))
        case "absence": return .absence(id)
        case "swap": return .swap(id)
        default: return .look
        }
    }

    /// Schickt die Entscheidung ab. Dieselben Wege wie auf den Seiten für Freigaben, Abwesenheiten und Tausch.
    func decide(_ way: NoteWay) async throws {
        switch way {
        case .time(let id, clean: true): _ = try await api.raw("PATCH", "api/admin/times", body: ["decision": "freigegeben", "ids": [id]])
        case .absence(let id): _ = try await api.raw("PATCH", "api/absences", body: ["action": "decide", "id": id, "decision": "genehmigt"])
        case .swap(let id): _ = try await api.raw("POST", "api/swaps", body: ["action": "decide", "requestId": id, "decision": "genehmigt"])
        default: break
        }
    }
}
