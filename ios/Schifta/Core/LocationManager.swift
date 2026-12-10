import CoreLocation
import Foundation

/// Einmal-Standort für Stempel und Momente — wie im Web: Der Standort wird
/// nur auf ausdrückliche Aktion gelesen (Start/Stopp/Moment), nie im
/// Hintergrund getrackt. Die gemessene Genauigkeit reist ehrlich mit.
final class LocationManager: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<GeoPoint?, Never>?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
    }

    /// Aktuellen Standort holen (fragt die Berechtigung an, falls nötig).
    /// Liefert `nil`, wenn der Nutzer ablehnt oder kein Fix kommt — die
    /// Schicht läuft dann ohne Standort weiter (wie im Web: Markierung
    /// statt Blockade).
    func requestPoint() async -> GeoPoint? {
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
            // Die Antwort kommt über den Delegate; danach Fix anfordern.
            return await withCheckedContinuation { cont in
                self.continuation = cont
                // Kurze Wartezeit auf die Berechtigungs-Antwort, dann Fix versuchen.
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
                    if self.manager.authorizationStatus == .authorizedWhenInUse
                        || self.manager.authorizationStatus == .authorizedAlways {
                        self.manager.requestLocation()
                    } else if let c = self.continuation {
                        self.continuation = nil
                        c.resume(returning: nil)
                    }
                }
            }
        case .authorizedWhenInUse, .authorizedAlways:
            return await withCheckedContinuation { cont in
                self.continuation = cont
                self.manager.requestLocation()
            }
        default:
            return nil
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last, let cont = continuation else { return }
        continuation = nil
        cont.resume(returning: GeoPoint(
            lat: location.coordinate.latitude,
            lng: location.coordinate.longitude,
            accuracy: location.horizontalAccuracy >= 0 ? location.horizontalAccuracy : nil,
            at: ISODate.string(location.timestamp)
        ))
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard let cont = continuation else { return }
        continuation = nil
        cont.resume(returning: nil)
    }
}
