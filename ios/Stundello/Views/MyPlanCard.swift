import SwiftUI

/// Dein Tarif für Mitarbeitende (Stefan, 17.12.2026): Bucht die Leitung, ist das Team automatisch
/// dabei und sieht das auch. Ohne Plus geht hier ein Wunsch an die Leitung. Preise und Kauf gibt es
/// in der App bewusst nicht (App-Store-Regel 3.1.1, siehe STORE.md), wer selbst bucht, tut das im Web.
struct MyPlanCard: View {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.plan.asked") private var askedAt = 0.0
    @State private var busy = false
    @State private var showWhat = false
    private struct Ok: Decodable {}

    private var plan: String { state.company?.company?.mine ?? "free" }
    private var name: String { plan == "ultra" ? "Ultra" : "Plus" }
    private var asked: Bool { Date().timeIntervalSince1970 - askedAt < 86_400 }

    var body: some View {
        Card(padding: 22) {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(plan == "free" ? T("Deine Firma nutzt Free") : T("Du hast %@", name)).font(Typo.title).tracking(-0.4).foregroundStyle(Palette.ink)
                    Text(plan == "free" ? T("Bucht deine Leitung Plus, bist du automatisch dabei.")
                         : state.company?.company?.tarifVon == "selbst" ? T("Nur für dich gebucht.") : T("Läuft über deine Firma. Du zahlst nichts."))
                        .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    if plan == "free" {
                        Button { ask() } label: {
                            Text(asked ? T("Deine Leitung weiß Bescheid") : T("Leitung um Plus bitten")).font(Typo.strong)
                                .foregroundStyle(asked ? Palette.soft : Palette.smallKeyGlyph).padding(.horizontal, 20).frame(minHeight: 50)
                                .background(asked ? AnyShapeStyle(Palette.fill) : Palette.smallKey, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(busy || asked).padding(.top, 10)
                    }
                }
                Spacer(minLength: 0)
                if plan != "free" { LogoMark(height: 56) }
            }
        }
        // Die Karte lässt sich antippen und zeigt, was im Tarif steckt (Stefan, 26.12.2026, 07:39). Ohne Preise und Kauf.
        .contentShape(Rectangle())
        .onTapGesture { if plan != "free" { Haptics.tap(); showWhat = true } }
        .accessibilityAddTraits(plan != "free" ? .isButton : [])
        .sheet(isPresented: $showWhat) { PlanWhatSheet(name: name, ultra: plan == "ultra").presentationDetents([.medium, .large]).schiftaSheet() }
    }

    private func ask() {
        busy = true
        Haptics.tap()
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/me/plan", body: ["ask": true])
                Haptics.notify(.success)
                withAnimation(.schifta) { askedAt = Date().timeIntervalSince1970 }
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }
}


/// Was im Tarif steckt, kurz und ohne Preise.
struct PlanWhatSheet: View {
    let name: String
    let ultra: Bool
    private var rows: [(String, String)] {
        var r: [(String, String)] = [
            ("calendar", T("Dienstplan mit Tausch, Absage und Freigabe")),
            ("checklist", T("Aufgaben und Räume nach Priorität")),
            ("clock", T("Stundenzettel und Verdienst als PDF")),
            ("bubble.left.and.bubble.right", T("Chat mit Team und Leitung")),
        ]
        if ultra {
            r.append(("bubble.left.and.text.bubble.right", T("Nello plant, füllt aus und antwortet aus deinen Daten")))
            r.append(("point.3.connected.trianglepath.dotted", T("Verbindung zu Claude, ChatGPT und anderen")))
        }
        return r
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(T("Das steckt in %@", name)).font(.pt(26, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 14) {
                        ForEach(rows, id: \.1) { row in
                            HStack(alignment: .top, spacing: 12) {
                                Image(systemName: row.0).font(.system(size: 16, weight: .semibold)).foregroundStyle(Palette.send).frame(width: 24)
                                Text(row.1).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 30)
        }
    }
}
