import SwiftUI

/// KI-Eingabeleiste wie in der Web-App (ChatGPT-artig, fix unten):
/// eine ruhige Pille mit Platzhalter und schwarzem Senden-Knopf.
///
/// Ehrlicher Stand: Die native Leiste versteht Schnellbefehle
/// (Start · Pause · Weiter · Stopp) und führt sie über die echte API aus.
/// Freie Sätze („Stempel morgen um 7 für die Praxis") deutet aktuell der
/// regelbasierte Parser der Web-App — die Leiste sagt das offen, statt
/// eine KI vorzutäuschen.
struct ComposerView: View {
    @EnvironmentObject private var state: AppState
    @State private var text = ""
    @State private var hint: String?

    var body: some View {
        VStack(spacing: 8) {
            if let hint {
                Text(hint)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(SchiftaTheme.soft)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 7)
                    .background(.ultraThinMaterial, in: Capsule())
            }
            HStack(spacing: 10) {
                TextField("Schreib, was zu tun ist …", text: $text, axis: .vertical)
                    .lineLimit(1...4)
                    .font(.system(size: 17))
                    .onSubmit(submit)
                Button(action: submit) {
                    Image(systemName: "arrow.up")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 38, height: 38)
                        .background(SchiftaTheme.ink, in: Circle())
                }
                .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty)
                .opacity(text.trimmingCharacters(in: .whitespaces).isEmpty ? 0.35 : 1)
            }
            .padding(.leading, 18)
            .padding(.trailing, 8)
            .padding(.vertical, 8)
            .schiftaGlass(cornerRadius: SchiftaTheme.radiusComposer)
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 4)
    }

    private func submit() {
        let raw = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return }
        text = ""
        let lower = raw.lowercased()
        Task {
            if lower.hasPrefix("start") || lower.contains("einstempeln") {
                await state.startShift(label: nil, geo: nil)
                hint = state.activeShift != nil ? "Schicht läuft." : nil
            } else if lower.hasPrefix("pause") {
                await state.pauseShift()
                hint = "Pause läuft."
            } else if lower.hasPrefix("weiter") || lower.contains("fortsetzen") {
                await state.resumeShift()
                hint = "Weiter geht's."
            } else if lower.hasPrefix("stopp") || lower.hasPrefix("ende") || lower.contains("ausstempeln") {
                await state.stopShift(geo: nil, closeout: nil)
                hint = "Schicht beendet. Den Abschluss ergänzt du in der Session."
            } else {
                hint = "Freie Sätze deutet aktuell die Web-App. Hier gehen: Start, Pause, Weiter, Stopp."
            }
        }
    }
}
