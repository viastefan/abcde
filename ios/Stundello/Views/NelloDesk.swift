import SwiftUI

// Die Pille unten wird auf Eingabe-Seiten zum Nello-Feld (Stefan, 02.01.2027, Punkte 55 und 75: „überall, wo man Neues eingibt, wird die
// Suche unten zum Nello-Eingabefeld, minimal höher … überall mit Nello sprechen und sich beraten lassen, von Hand muss trotzdem alles gehen").
//
// Ein Baustein für alle Seiten:
//   .nelloInput(T("Sag Nello, was nicht stimmt"), topic: "beanstandung") { _ in reporting = true }
// Die Seite sagt der Pille ihren Platzhalter und was nach dem Abschicken aufgeht. Der Satz wartet hier, bis das Blatt mit `NelloFill`
// zum selben Thema offen ist; dort liest ihn der Server mit festen Regeln (`api/ai/fill`, kein Sprachmodell) und füllt die Felder.
// Geprüft und abgeschickt wird immer von einem Menschen.
//
// Feste Grenze: Unfälle und Krankmeldungen gehen nie an ein Sprachmodell. Solche Seiten geben `field:` an. Dann bleibt der Satz auf dem
// Gerät (Diktat nur mit der Erkennung auf dem iPhone), landet allein in diesem einen Feld, und die Pille bietet kein Gespräch an.
//
// Ist Nello aus oder das Tageskontingent verbraucht (`NelloPower`), bleibt die Pille die Suche und jede Seite von Hand voll bedienbar.

/// Was eine Seite der Pille mitteilt.
struct NelloSlot: Equatable {
    let id: UUID
    /// Platzhalter in der Pille, passend zur Seite.
    let hint: String
    /// Thema für `api/ai/fill` (unfall, nachtrag, abwesenheit, beanstandung, material, formular) oder ein eigenes Wort der Seite.
    let topic: String?
    /// Nur auf dem Gerät: der Satz geht allein in dieses Feld des Blatts, nichts geht an einen Server oder ein Modell.
    let field: String?
    var local: Bool { field != nil }
}

/// Ein Satz aus der Pille, der auf sein Blatt wartet.
struct NelloSaid {
    let text: String
    /// Gesetzt bei Seiten mit `field:`: genau diese Angabe, ohne Umweg über den Server.
    let fields: [String: Any]?
}

@MainActor
final class NelloDesk: ObservableObject {
    static let shared = NelloDesk()
    /// Die oberste Seite gewinnt: geht sie zu, gilt wieder die darunter.
    @Published private(set) var slots: [NelloSlot] = []
    var slot: NelloSlot? { slots.last }
    /// „Zeit nachtragen" öffnen, von überall: das Blatt hängt an der Pille (`MiniSearch`).
    @Published var correcting = false
    private var opens: [UUID: (String) -> Void] = [:]
    private var waiting: (topic: String, said: NelloSaid, at: Date)?

    func claim(_ slot: NelloSlot, open: @escaping (String) -> Void) {
        opens[slot.id] = open
        if let i = slots.firstIndex(where: { $0.id == slot.id }) { if slots[i] != slot { slots[i] = slot } } else { slots.append(slot) }
    }
    func release(_ id: UUID) {
        opens[id] = nil
        slots.removeAll { $0.id == id }
    }

    /// Aus der Pille: der Satz wird abgelegt, dann öffnet die Seite ihr Blatt.
    func submit(_ text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let s = slot, !t.isEmpty else { return }
        if let topic = s.topic { waiting = (topic, NelloSaid(text: t, fields: s.field.map { [$0: t] }), Date()) }
        opens[s.id]?(t)
    }

    /// Das Blatt holt seinen Satz genau einmal ab. Nach zwei Minuten verfällt er, damit nichts Altes in ein späteres Blatt rutscht.
    func take(_ topic: String) -> NelloSaid? {
        guard let w = waiting, w.topic == topic else { return nil }
        waiting = nil
        return Date().timeIntervalSince(w.at) < 120 ? w.said : nil
    }

    /// Ein Objektname im Satz, nur auf dem Gerät gesucht: der längste Treffer gewinnt.
    nonisolated static func site(in text: String, _ sites: [String]) -> String? {
        let t = text.lowercased()
        return sites.filter { $0.count > 2 && t.contains($0.lowercased()) }.max { $0.count < $1.count }
    }
}

/// Ist Nello an? Eingeschaltet heißt: das Sprachmodell ist erlaubt und erreichbar, und das Tageskontingent des Tarifs ist nicht verbraucht
/// (Free: begrenzt). Gelesen wird beim Öffnen der App, beim Zurückkommen und wenn eine Eingabe-Seite aufgeht, höchstens alle fünf Minuten.
/// Kein Takt im Hintergrund.
@MainActor
final class NelloPower: ObservableObject {
    static let shared = NelloPower()
    @Published private(set) var known = false
    @Published private(set) var on = false
    /// Noch offene Fragen heute, wenn der Tarif begrenzt ist.
    @Published private(set) var left: Int?
    private var at = Date.distantPast
    private var busy = false

    private struct Status: Decodable {
        struct Plan: Decodable { var tarif: String?; var dailyLimit: Int? }
        var plan: Plan?; var usedToday: Int?; var model: Bool?
    }

    func load(_ state: AppState, force: Bool = false) async {
        guard !busy, force || Date().timeIntervalSince(at) > 300 else { return }
        busy = true; defer { busy = false }
        guard let s: Status = try? await state.api.get("api/ai/ask") else { return }
        at = Date()
        let rest = s.plan?.dailyLimit.map { max(0, $0 - (s.usedToday ?? 0)) }
        left = rest
        on = s.model == true && (rest ?? 1) > 0
        known = true
    }
    /// Nach einer Frage an Nello: beim nächsten Mal neu lesen.
    func spent() { at = .distantPast }
}

private struct NelloInputLink: ViewModifier {
    let hint: String
    let topic: String?
    let field: String?
    let open: (String) -> Void
    @State private var id = UUID()

    func body(content: Content) -> some View {
        content
            .onAppear { claim() }
            .onChange(of: hint) { _, _ in claim() }
            .onDisappear { NelloDesk.shared.release(id) }
    }
    private func claim() { NelloDesk.shared.claim(NelloSlot(id: id, hint: hint, topic: topic, field: field), open: open) }
}

/// Für Blätter ohne `NelloFill`: holt beim Öffnen den Satz ab, der in der Pille zu diesem Thema gesagt wurde.
private struct NelloTakeLink: ViewModifier {
    let topic: String
    let take: (String) -> Void
    func body(content: Content) -> some View {
        content.onAppear { if let said = NelloDesk.shared.take(topic) { take(said.text) } }
    }
}

extension View {
    /// Auf dieser Seite ist die Pille unten Nellos Eingabefeld. `open` bekommt den Satz und öffnet das Blatt zum Eintragen (oder übernimmt
    /// den Satz selbst, wenn das Formular auf der Seite steht). Mit `field` bleibt alles auf dem Gerät (Unfall, Krank).
    func nelloInput(_ hint: String, topic: String? = nil, field: String? = nil, open: @escaping (String) -> Void) -> some View {
        modifier(NelloInputLink(hint: hint, topic: topic, field: field, open: open))
    }
    /// Im Blatt: den wartenden Satz zum Thema abholen.
    func nelloTake(_ topic: String, _ take: @escaping (String) -> Void) -> some View { modifier(NelloTakeLink(topic: topic, take: take)) }
}
