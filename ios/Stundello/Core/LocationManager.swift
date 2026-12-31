import CoreLocation
import Foundation
import SwiftUI

/// Standort für Schichtstart und Schichtende, dazwischen nur mit Zustimmung (LiveShare). Nur „Beim Verwenden
/// der App“, nie im Hintergrund, kein Verlauf. Lehnt die Person ab oder kommt
/// kein Fix, läuft die Schicht ohne Standort.
@MainActor
final class LocationManager: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var fixContinuation: CheckedContinuation<[String: Any]?, Never>?
    private var authContinuation: CheckedContinuation<Void, Never>?
    private var fixGeneration = 0

    @Published private(set) var status: CLAuthorizationStatus = .notDetermined

    /// Letzter Blick für die Entfernung auf „Heute" („850 m entfernt"). Bleibt auf dem Gerät, wird nie gesendet.
    @Published private(set) var here: CLLocation?

    /// Ein Punkt für die Anzeige der Entfernung. Fragt nie nach der Erlaubnis: ohne sie bleibt die Zeile weg.
    func glance() {
        guard isAllowed else { here = nil; return }
        if let last = manager.location, abs(last.timestamp.timeIntervalSinceNow) < 60, last.horizontalAccuracy >= 0, last.horizontalAccuracy <= 150 {
            here = last
            return
        }
        manager.requestLocation()
    }

    /// Mitlaufen, solange die Person ihren Live-Standort teilt (LiveShare). Nur bei offener App.
    func follow(_ on: Bool) {
        if on, isAllowed { manager.distanceFilter = 15; manager.startUpdatingLocation() } else { manager.stopUpdatingLocation(); manager.distanceFilter = kCLDistanceFilterNone }
    }

    private func noteGlance(lat: Double, lng: Double, accuracy: Double) {
        guard accuracy >= 0, accuracy <= 150 else { return }
        here = CLLocation(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lng), altitude: 0, horizontalAccuracy: accuracy, verticalAccuracy: -1, timestamp: Date())
    }

    override init() {
        super.init()
        status = manager.authorizationStatus
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    var isAllowed: Bool { status == .authorizedWhenInUse || status == .authorizedAlways }
    var isUndecided: Bool { status == .notDetermined }

    /// Zeigt die System-Frage und wartet auf die Antwort.
    func requestAuthorization() async {
        guard status == .notDetermined, authContinuation == nil else { return }
        await withCheckedContinuation { (cont: CheckedContinuation<Void, Never>) in
            authContinuation = cont
            manager.requestWhenInUseAuthorization()
        }
    }

    /// Aktueller Punkt als Body für die API (`lat`, `lng`, `accuracy`),
    /// oder `nil` ohne Erlaubnis bzw. ohne Fix nach acht Sekunden.
    /// `fresh`: neu messen und bis zu 8 Sekunden warten. Der gemerkte Punkt war bis zu zwei Minuten alt, im Auto sind das
    /// schnell zwei Kilometer (Stefan, 29.12.2026: am Parkplatz und trotzdem „2,3 km entfernt"). Jetzt gilt er nur 20 Sekunden.
    func currentPoint(fresh: Bool = false) async -> [String: Any]? {
        guard isAllowed, fixContinuation == nil else { return nil }
        // Letzter bekannter Punkt reicht, wenn er frisch ist – Start ohne Wartezeit.
        if !fresh, let last = manager.location, abs(last.timestamp.timeIntervalSinceNow) < 20, last.horizontalAccuracy >= 0, last.horizontalAccuracy <= 150 {
            var point: [String: Any] = ["lat": last.coordinate.latitude, "lng": last.coordinate.longitude, "accuracy": last.horizontalAccuracy]
            if last.sourceInformation?.isSimulatedBySoftware == true { point["simulated"] = true }
            return point
        }
        return await withCheckedContinuation { (cont: CheckedContinuation<[String: Any]?, Never>) in
            fixContinuation = cont
            fixGeneration += 1
            let generation = fixGeneration
            manager.requestLocation()
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: fresh ? 8_000_000_000 : 2_500_000_000)
                guard let self, self.fixGeneration == generation else { return }
                self.finishFix(lat: nil, lng: nil, accuracy: nil)
            }
        }
    }

    private func finishFix(lat: Double?, lng: Double?, accuracy: Double?, simulated: Bool = false) {
        guard let cont = fixContinuation else { return }
        fixContinuation = nil
        guard let lat, let lng else {
            cont.resume(returning: nil)
            return
        }
        var point: [String: Any] = ["lat": lat, "lng": lng]
        if let accuracy, accuracy >= 0 { point["accuracy"] = accuracy }
        // Ein künstlich gesetzter Standort ist ein Hinweis für die Leitung, kein Verbot.
        if simulated { point["simulated"] = true }
        cont.resume(returning: point)
    }

    private func authorizationChanged(_ current: CLAuthorizationStatus) {
        status = current
        if !isAllowed { here = nil }
        if current != .notDetermined, let cont = authContinuation {
            authContinuation = nil
            cont.resume()
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let current = manager.authorizationStatus
        Task { @MainActor in self.authorizationChanged(current) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last else { return }
        let lat = location.coordinate.latitude
        let lng = location.coordinate.longitude
        let accuracy = location.horizontalAccuracy
        let simulated = location.sourceInformation?.isSimulatedBySoftware == true
        Task { @MainActor in
            self.noteGlance(lat: lat, lng: lng, accuracy: accuracy)
            self.finishFix(lat: lat, lng: lng, accuracy: accuracy, simulated: simulated)
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.finishFix(lat: nil, lng: nil, accuracy: nil) }
    }
}


extension View {
    /// Hinweis, wenn die Firma den Standort beim Schichtstart verlangt und er nicht erlaubt ist.
    func locationBlockAlert(_ state: AppState, far: Bool = false) -> some View {
        // Nur die Hauptansicht zeigt das Blatt „Nicht am Objekt": zwei Blätter aus demselben Stand stören sich.
        sheet(item: Binding(get: { far ? state.farStart : nil }, set: { if far { state.farStart = $0 } })) { info in
            FarStartSheet(info: info).environmentObject(state)
        }
        .sheet(isPresented: Binding(get: { far && state.signFirst }, set: { if far { state.signFirst = $0 } })) {
            SignFirstSheet().environmentObject(state)
        }
        .alert(T("Standort einschalten"), isPresented: Binding(get: { state.locationBlocked }, set: { state.locationBlocked = $0 })) {
            Button(T("Einstellungen öffnen")) {
                if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("Ohne Standort startet keine Schicht. Deine Firma verlangt ihn beim Start. Erfasst wird ein Punkt beim Start und einer beim Ende."))
        }
    }
}
