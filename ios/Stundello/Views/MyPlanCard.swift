import SwiftUI

/// Dein Tarif für Mitarbeitende (Stefan, 17.12.2026): Bucht die Leitung, ist das Team automatisch
/// dabei und sieht das auch. Ohne Plus geht hier ein Wunsch an die Leitung. Preise und Kauf gibt es
/// in der App bewusst nicht (App-Store-Regel 3.1.1, siehe STORE.md), wer selbst bucht, tut das im Web.
struct MyPlanCard: View {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.plan.asked") private var askedAt = 0.0
    @State private var busy = false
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
                                .foregroundStyle(asked ? Palette.soft : Palette.keyGlyph).padding(.horizontal, 20).frame(minHeight: 50)
                                .background(asked ? AnyShapeStyle(Palette.fill) : Palette.key, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(busy || asked).padding(.top, 10)
                    }
                }
                Spacer(minLength: 0)
                if plan != "free" { LogoMark(height: 56) }
            }
        }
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
