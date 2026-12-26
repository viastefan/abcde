import CoreLocation
import Foundation
import SwiftUI

/// Live-Standort während der Schicht (Stefan, 26.12.2026, 23:42): bei jedem Start gefragt, nie von selbst an. Gesendet wird nur, solange die
/// Schicht läuft, keine Pause ist und die App offen ist, und erst, wenn die Leitung ihn einmal freigegeben hat. Danach löscht der Server
/// die Position. `api/shifts/livepos`, `api/location-consent`, `api/profile`.
@MainActor
final class LiveShare: ObservableObject {
    static let shared = LiveShare()
    @Published private(set) var on = false
    /// Die Leitung hat freigegeben. Bis dahin sieht nur die Person selbst sich auf der Karte.
    @Published private(set) var approved = true
    /// Zählt bei jedem Einschalten hoch: die Karte fliegt dann zum eigenen Standort.
    @Published private(set) var flight = 0
    private(set) var flightAt = Date.distantPast
    /// Für diese Schicht abgelehnt: dann schaltet auch ein Neuladen nichts ein.
    private var declined = false
    private var loop: Task<Void, Never>?

    private struct Status: Decodable {
        struct Active: Decodable { var label: String? }
        var optIn: Bool?; var approved: Bool?; var active: Active?
    }
    private struct Ignore: Decodable {}

    func begin(_ state: AppState) async {
        declined = false
        guard state.location.isAllowed else { return }
        on = true
        flightAt = Date(); flight += 1
        run(state)
        let _: Ignore? = try? await state.api.request("PATCH", "api/profile", body: ["liveLocationOptIn": true])
        guard let s: Status = try? await state.api.get("api/shifts/livepos") else { return }
        approved = s.approved != false
        // Einmal anfragen: die Leitung bekommt Bescheid und gibt mit einem Tipp frei.
        if !approved { let _: Ignore? = try? await state.api.request("POST", "api/location-consent", body: ["action": "request"]) }
    }

    /// „Ohne Live-Standort starten" oder unterwegs ausgeschaltet.
    func decline(_ state: AppState) {
        declined = true
        stop(state)
        Task {
            let _: Ignore? = try? await state.api.request("PATCH", "api/profile", body: ["liveLocationOptIn": false])
            let _: Ignore? = try? await state.api.request("DELETE", "api/shifts/livepos", body: [:])
        }
    }

    /// Läuft noch eine Schicht, für die schon zugestimmt ist (App neu geöffnet), geht es ohne neue Frage weiter.
    func follow(_ state: AppState) async {
        guard let shift = state.activeShift else { declined = false; stop(state); return }
        guard !on, !declined, shift.id != "pending-start", state.location.isAllowed else { return }
        guard let s: Status = try? await state.api.get("api/shifts/livepos"), s.optIn == true, s.active != nil, !on, !declined else { return }
        approved = s.approved != false
        on = true
        run(state)
    }

    private func stop(_ state: AppState) {
        loop?.cancel(); loop = nil
        state.location.follow(false)
        if on { withAnimation(.schifta) { on = false } }
    }

    private func run(_ state: AppState) {
        loop?.cancel()
        state.location.follow(true)
        loop = Task { [weak self, weak state] in
            var sent: CLLocation?, at = Date.distantPast, idle = 0, asked = 0
            while !Task.isCancelled {
                guard let self, let state else { return }
                if let shift = state.activeShift {
                    idle = 0
                    let moved = sent.flatMap { s in state.location.here.map { $0.distance(from: s) } } ?? .infinity
                    if self.approved, shift.id != "pending-start", !shift.isPaused, let h = state.location.here, Date().timeIntervalSince(at) >= (moved > 25 ? 20 : 60) {
                        at = Date()
                        if (try? await state.api.raw("POST", "api/shifts/livepos", body: ["lat": h.coordinate.latitude, "lng": h.coordinate.longitude])) != nil { sent = h }
                    }
                    // Solange die Freigabe fehlt, ab und zu nachsehen.
                    asked += 1
                    if !self.approved, asked % 8 == 0, let s: Status = try? await state.api.get("api/shifts/livepos") { withAnimation(.schifta) { self.approved = s.approved != false } }
                } else {
                    // Ein kurzer Moment ohne Schicht ist beim Start normal, erst danach ist sie wirklich zu Ende.
                    idle += 1
                    if idle >= 3 { self.stop(state); return }
                }
                try? await Task.sleep(for: .seconds(4))
            }
        }
    }
}
