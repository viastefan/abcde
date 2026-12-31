import SwiftUI

// MARK: - Sicher im Chat (`GET/POST /api/chat/safety`, Web: ChatSafety.tsx)

struct ChatReportItem: Decodable, Identifiable, Hashable {
    var id: String
    var fromName: String
    var text: String
    var reason: String
    var note: String?
    var byName: String
    var status: String
}

@MainActor
final class ChatSafety: ObservableObject {
    static let shared = ChatSafety()
    struct Person: Decodable, Identifiable, Hashable { var email: String; var name: String; var id: String { email } }
    private struct Answer: Decodable { var blocked: LossyList<Person>?; var rules: Bool?; var reports: LossyList<ChatReportItem>? }
    struct Done: Decodable { var support: Bool? }

    @Published var blocked: [Person] = []
    /// Bis der Server antwortet, gilt die Regel als bestätigt: nichts soll aufblitzen.
    @Published var rules = true
    @Published var reports: [ChatReportItem] = []

    func isBlocked(_ email: String) -> Bool { blocked.contains { $0.email == email.lowercased() } }
    var openReports: [ChatReportItem] { reports.filter { $0.status == "offen" } }

    func load(_ state: AppState) async {
        guard let a: Answer = try? await state.api.get("api/chat/safety") else { return }
        let b = a.blocked?.items ?? [], r = a.reports?.items ?? []
        if b != blocked { blocked = b }
        if r != reports { reports = r }
        rules = a.rules ?? true
    }

    @discardableResult
    func post(_ state: AppState, _ body: [String: Any]) async -> Done? {
        do {
            let d: Done = try await state.api.request("POST", "api/chat/safety", body: body)
            await load(state)
            return d
        } catch {
            state.notice = state.handle(error)
            return nil
        }
    }

    static let reasons = ["beleidigung", "belaestigung", "bedrohung", "unpassend", "anderes"]
    /// Auf dem Marktplatz kommen zwei Gründe dazu, wie `lib/market-safety.ts`.
    static let marketReasons = ["beleidigung", "belaestigung", "bedrohung", "unpassend", "schwarzarbeit", "scheinselbst", "anderes"]
    static func reason(_ r: String) -> String {
        switch r {
        case "beleidigung": return T("Beleidigung")
        case "belaestigung": return T("Belästigung")
        case "bedrohung": return T("Drohung oder Gewalt")
        case "unpassend": return T("Unpassender Inhalt")
        case "schwarzarbeit": return T("Schwarzarbeit oder zu wenig Lohn")
        case "scheinselbst": return T("Arbeit wie Angestellte")
        default: return T("Etwas anderes")
        }
    }
}

private func smallPill(_ t: String, filled: Bool, _ go: @escaping () -> Void) -> some View {
    Button(action: go) {
        Text(t).font(.pt(15, .heavy)).foregroundStyle(filled ? Palette.pickedInk : Palette.ink)
            .padding(.horizontal, 18).frame(minHeight: 44).background(filled ? Palette.picked : Palette.fill, in: Capsule())
    }.buttonStyle(PressStyle())
}

/// Vor der ersten Nachricht: was im Chat gilt. Steht anstelle des Eingabefelds.
struct ChatRulesCard: View {
    @EnvironmentObject private var state: AppState
    @State private var busy = false
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(T("So reden wir im Chat")).font(.pt(19, .heavy)).foregroundStyle(Palette.ink)
            Text(T("Freundlich und sachlich. Beleidigung, Hass, Drohungen und Belästigung haben hier keinen Platz. Du kannst jede Nachricht melden und jede Person blockieren. Die Leitung kann Gemeldetes entfernen."))
                .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            BigButton(title: T("Einverstanden"), busy: busy) {
                busy = true
                Task { await ChatSafety.shared.post(state, ["action": "rules"]); busy = false }
            }
        }
        .padding(20)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
}

/// Blockiert: statt des Eingabefelds ein Satz und der Weg zurück.
struct ChatBlockedBar: View {
    @EnvironmentObject private var state: AppState
    let person: ChatPerson
    var body: some View {
        HStack(spacing: 12) {
            Text(T("Du hast %@ blockiert.", person.displayName)).font(Typo.strong).foregroundStyle(Palette.ink)
            Spacer(minLength: 0)
            Button { Task { await ChatSafety.shared.post(state, ["action": "unblock", "email": person.email]) } } label: {
                Text(T("Entsperren")).font(.pt(15, .heavy)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 18).frame(minHeight: 44).background(Palette.smallKey, in: Capsule())
            }.buttonStyle(PressStyle())
        }
        .padding(.leading, 20).padding(8)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
}

struct ChatReportSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let message: ChatMessage
    let with: String
    let name: String
    @State private var reason = ""
    @State private var note = ""
    @State private var block = false
    @State private var busy = false

    private var text: String {
        if let b = message.body, !b.isEmpty { return b }
        if let f = message.files?.items, !f.isEmpty { return f.map(\.name).joined(separator: ", ") }
        return T("Standort")
    }
    private var first: String { name.components(separatedBy: " ").first ?? name }

    var body: some View {
        FormSheet(title: T("Nachricht melden"), button: T("Melden"), ready: !reason.isEmpty, busy: busy, go: send) {
            VStack(alignment: .leading, spacing: 4) {
                Text(name).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(text).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(6)
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
            .cardGround()
            WrapRow(spacing: 8) {
                ForEach(ChatSafety.reasons, id: \.self) { r in PickChip(ChatSafety.reason(r), on: reason == r) { reason = r } }
            }
            TextField(T("Was ist passiert? (freiwillig)"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
            Toggle(isOn: $block) { Text(T("%@ auch blockieren", first)).font(Typo.strong).foregroundStyle(Palette.ink) }.tint(Palette.switchOn)
            Text(T("Die Leitung sieht die Nachricht, den Grund und deinen Namen. Geht es um die einzige Leitung, sieht es das Stundello-Team. Die gemeldete Person bekommt davon keine Nachricht.")).font(Typo.small).foregroundStyle(Palette.soft)
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            guard let d = await ChatSafety.shared.post(state, ["action": "report", "with": with, "messageId": message.id, "reason": reason, "note": note]) else { return }
            if block, let mail = message.fromEmail { await ChatSafety.shared.post(state, ["action": "block", "email": mail]) }
            Haptics.notify(.success)
            dismiss()
            state.notice = d.support == true ? T("Gemeldet. Das Stundello-Team sieht es sich an.") : T("Gemeldet. Deine Leitung sieht es sich an.")
        }
    }
}

/// Offene Meldungen über der Gesprächsliste, nur für die Leitung.
struct ChatReportsSection: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var safety = ChatSafety.shared
    var body: some View {
        if !safety.openReports.isEmpty {
            SectionTitle(text: T("Gemeldet"))
            ForEach(safety.openReports) { r in
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(r.fromName + ": " + ChatSafety.reason(r.reason)).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(r.text).font(Typo.body).foregroundStyle(Palette.ink).textMenu(r.text)
                        Text(T("Gemeldet von %@", r.byName) + (r.note.map { ": " + $0 } ?? "")).font(Typo.small).foregroundStyle(Palette.soft)
                        HStack(spacing: 8) {
                            smallPill(T("Nachricht entfernen"), filled: true) { decide(r, true) }
                            smallPill(T("Bleibt stehen"), filled: false) { decide(r, false) }
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
    private func decide(_ r: ChatReportItem, _ remove: Bool) {
        Task { if await safety.post(state, ["action": "decide", "id": r.id, "remove": remove]) != nil { Haptics.notify(.success) } }
    }
}
