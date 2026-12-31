import SwiftUI

/// Wenn etwas nicht geladen werden konnte: sagen, dass es am Laden liegt, und noch einmal versuchen. Nur Nello, kein Zeichen, keine blaue Taste
/// (Stefan, 31.12.2026, 23:04). Nie „Noch keine Rechnungen" zeigen, nur weil das Netz weg war.
struct LoadFailed: View {
    let again: () -> Void
    var body: some View {
        NelloEmpty(title: T("Das hat nicht geklappt"), ways: [NelloWay(T("Noch einmal"), go: again)])
    }
}
