import SwiftUI

/// SCHICHT-ABSCHLUSS (Reinigung): Die Arbeitskraft hält beim Ausstempeln
/// fest, wie es war — Zustands-Skala (leicht / normal / stark verschmutzt)
/// + optionaler Kurztext. Zwei Wege wie im Web:
/// - `.stopActive`: direkt beim Ausstempeln (PATCH stop mit closeout)
/// - `.addLater`: nachträglich an einer beendeten Schicht (PATCH closeout)
struct CloseoutView: View {
    enum Mode { case stopActive, addLater }

    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @StateObject private var location = LocationManager()

    let shift: Shift
    let mode: Mode

    @State private var condition: ConditionLevel?
    @State private var note = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Wie war es heute?")
                            .schiftaHeadline()
                            .foregroundStyle(SchiftaTheme.ink)
                        if let label = shift.label {
                            Text(label)
                                .schiftaBody()
                                .foregroundStyle(SchiftaTheme.soft)
                        }
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        Text("Zustand")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.soft)
                        ConditionPicker(selection: $condition)
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        Text("Kurzer Kommentar")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.soft)
                        TextField("Zum Beispiel: Küche war stark verschmutzt.", text: $note, axis: .vertical)
                            .lineLimit(2...4)
                            .font(.system(size: 17))
                            .padding(16)
                            .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    }

                    SchiftaPrimaryButton(
                        title: mode == .stopActive ? "Ausstempeln & speichern" : "Abschluss speichern",
                        isLoading: state.isBusy
                    ) {
                        Task { await save() }
                    }
                    .disabled(condition == nil)
                    .opacity(condition == nil ? 0.4 : 1)
                }
                .padding(24)
            }
            .background(SchiftaTheme.paper)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
        }
    }

    private func save() async {
        guard let condition else { return }
        let trimmed = note.trimmingCharacters(in: .whitespacesAndNewlines)
        switch mode {
        case .stopActive:
            let geo = await location.requestPoint()
            await state.stopShift(geo: geo, closeout: (condition, trimmed.isEmpty ? nil : trimmed))
        case .addLater:
            await state.saveCloseout(shiftId: shift.id, condition: condition, note: trimmed.isEmpty ? nil : trimmed)
        }
        dismiss()
    }
}
