import SwiftUI

/// Wer neu ist und noch kein Bild hat, wird nach zehn Sekunden einmal danach gefragt (Stefan, 31.12.2026, 11:19: „damit man die Charaktere
/// gut unterscheiden kann"). Das Blatt zeigt die eigene Karte, ein Tipp führt zur Auswahl aus Foto oder Figur. Danach fragt es nicht noch
/// einmal; auf „Heute" bleibt der Hinweis unten stehen, bis ein Bild da ist (SetupDock).
struct FaceAskHost: ViewModifier {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.bild.gefragt") private var asked = ""
    @State private var asking = false
    @State private var choosing = false
    @State private var next = false

    private var key: String { (state.me?.email ?? "").lowercased() }
    /// Auch der erste Avatar aus dem Namen zählt als „noch kein Bild": seit der Server ihn setzt, kam die Frage nie (31.12.2026).
    private var missing: Bool { !key.isEmpty && state.needsFace }
    @AppStorage("schifta.onboarded") private var onboarded = ""
    /// Erst nach der Einführung: über ihr verschluckt das System das Blatt, und die Frage galt trotzdem als gestellt.
    private var started: Bool { onboarded.split(separator: ",").contains(Substring(key)) }
    /// Nicht mitten in etwas anderem: kein offenes Fenster, keine laufende Schicht, keine Tastatur-Seite.
    private var free: Bool { started && state.joinNews == nil && state.noteTarget == nil && !state.profileOpen && state.activeShift == nil && !state.hideSearch && !state.needsWay }

    func body(content: Content) -> some View {
        content
            .task(id: key + (missing ? "|0" : "|1") + (started ? "|los" : "")) {
                #if DEBUG
                if ProcessInfo.processInfo.arguments.contains("-szene") { return }
                #endif
                guard missing, started, !asked.split(separator: ",").contains(Substring(key)) else { return }
                try? await Task.sleep(for: .seconds(10))
                // Gerade beschäftigt: kurz warten statt dazwischenzugehen, höchstens zwei Minuten.
                for _ in 0..<12 where !free { try? await Task.sleep(for: .seconds(10)) }
                guard !Task.isCancelled, missing, free else { return }
                asked = asked.isEmpty ? key : asked + "," + key
                asking = true
            }
            .sheet(isPresented: $asking, onDismiss: { if next { next = false; choosing = true } }) {
                FaceAskSheet { next = true; asking = false }.environmentObject(state).schiftaSheet()
            }
            .sheet(isPresented: $choosing) { FaceSheet().environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet() }
    }
}

struct FaceAskSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let choose: () -> Void
    @State private var height: CGFloat = 420

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Zeig dein Gesicht")).sheetTitle()
                    Text(T("Ein Foto oder eine eigene Figur: so erkennt dich dein Team sofort.")).font(.pt(17, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                IdentityCard(name: state.me?.name ?? "", role: state.myRoleWord, company: state.company?.company?.name ?? "", tarif: state.lens == .client ? nil : state.company?.company?.mine) { choose() }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        } foot: {
            PrimaryButton(title: T("Bild wählen"), solid: true) { Haptics.tap(); choose() }
            QuietButton(title: T("Später")) { dismiss() }
        }
        .sheetGround()
        .presentationDetents([.height(min(780, height + 170))])
    }
}
