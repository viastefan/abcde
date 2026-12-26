import SwiftUI

/// Was Aven verschickt, in einem Satz. Steht in der Karte und in „Mehr" gleich.
private var consentText: String {
    T("Für freie Antworten nutzt Nello ein Sprachmodell von Anthropic. Es bekommt deine Frage, deine Anhänge und die nötigen Daten deiner Firma. Ohne Erlaubnis antwortet Nello mit festen Regeln.")
}

/// Erst fragen, dann schicken (16.12.2026): einmal erlauben, bevor das Sprachmodell etwas bekommt.
struct AvenConsentCard: View {
    let done: (Bool) -> Void
    @EnvironmentObject private var state: AppState
    @State private var busy = false
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(T("Darf Nello mitdenken?")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
            Text(consentText).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            Link(T("Datenschutz lesen"), destination: AppConfig.privacyURL).font(Typo.strong).foregroundStyle(Palette.link)
                .frame(minHeight: 44)
            if let problem { Text(problem).font(Typo.strong).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
            HStack(spacing: 10) {
                Button { allow() } label: {
                    Group {
                        if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Erlauben")).font(Typo.strong).foregroundStyle(Palette.keyGlyph) }
                    }
                    .frame(maxWidth: .infinity, minHeight: 52).background(Palette.key, in: Capsule())
                }
                Button { Haptics.tap(); done(false) } label: {
                    Text(T("Nicht jetzt")).font(Typo.strong).foregroundStyle(Palette.soft).padding(.horizontal, 16).frame(minHeight: 52)
                }
            }
            .buttonStyle(PressStyle()).disabled(busy)
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
    }

    private func allow() {
        busy = true
        problem = nil
        Haptics.tap()
        Task {
            do {
                let _: OKResponse = try await state.api.request("POST", "api/privacy", body: ["action": "aiConsent", "yes": true])
                Haptics.notify(.success)
                done(true)
            } catch { let text = state.handle(error); problem = text.isEmpty ? T("Hat nicht geklappt. Tippe noch einmal.") : text }
            busy = false
        }
    }
}

/// Derselbe Schalter in „Mehr", damit man die Erlaubnis jederzeit zurücknehmen kann.
struct AvenConsentToggle: View {
    @EnvironmentObject private var state: AppState
    @State private var on = false
    @State private var loaded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Toggle(isOn: Binding(get: { on }, set: { set($0) })) {
                HStack(spacing: 14) {
                    Image("i3d-kontrolle").resizable().scaledToFit().frame(width: 30, height: 30)
                    Text(T("Nello darf das Sprachmodell nutzen")).font(Typo.row).foregroundStyle(Palette.ink)
                }
            }
            .tint(Palette.switchOn).disabled(!loaded)
            Text(consentText).font(Typo.rowSmall).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 12).padding(.vertical, 12)
        .task {
            if let p: PrivacyOverview = try? await state.api.get("api/privacy") { on = p.aiConsentAt != nil; loaded = true }
        }
    }

    private func set(_ value: Bool) {
        let before = on
        on = value
        Haptics.select()
        Task {
            do { let _: OKResponse = try await state.api.request("POST", "api/privacy", body: ["action": "aiConsent", "yes": value]) }
            catch { on = before; state.notice = state.handle(error) }
        }
    }
}


/// Eigene Seite in „Mehr": der Schalter für das Sprachmodell mit der Erklärung dazu.
struct NelloModelPage: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Card(padding: 8) { AvenConsentToggle() }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 40)
        }
        .pageBackground()
        .navigationTitle(T("Nello und Sprachmodell"))
        .navigationBarTitleDisplayMode(.inline)
    }
}
