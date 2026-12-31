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
                    .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                }
                Button { Haptics.tap(); done(false) } label: {
                    Text(T("Nicht jetzt")).font(Typo.strong).foregroundStyle(Palette.soft).padding(.horizontal, 16).frame(minHeight: 52)
                }
            }
            .buttonStyle(PressStyle()).disabled(busy)
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26)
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


/// Was Nello ohne Nachfrage tun darf: je Tätigkeit ein Schalter, gespeichert auf diesem Gerät. Ohne Eintrag fragt Nello immer.
enum NelloFree {
    struct Deed: Identifiable { let id: String; let tools: [String]; let symbol: String; let title: String; let text: String; var leadOnly = false }
    static var deeds: [Deed] {
        [
            Deed(id: "aufgabe", tools: ["schifta_task_create"], symbol: "checklist", title: T("Aufgaben anlegen"), text: T("Für dich oder dein Team, mit Tag und Objekt.")),
            Deed(id: "notiz", tools: ["schifta_note_create"], symbol: "note.text", title: T("Notizen und Schäden festhalten"), text: T("Am Objekt, mit dem, was du sagst.")),
            Deed(id: "material", tools: ["schifta_material_order"], symbol: "shippingbox", title: T("Material bestellen"), text: T("Artikel, Menge und Objekt aus einem Satz.")),
            Deed(id: "urlaub", tools: ["schifta_absence_request"], symbol: "sun.max", title: T("Urlaub beantragen"), text: T("Die Leitung entscheidet weiterhin.")),
            Deed(id: "nachricht", tools: ["schifta_chat_send"], symbol: "bubble.left", title: T("Nachrichten schreiben"), text: T("An einzelne oder an das Team.")),
            Deed(id: "einsatz", tools: ["schifta_schedule_create", "schifta_schedule_move"], symbol: "calendar.badge.plus", title: T("Einsätze planen"), text: T("Wer, wann, in welchem Objekt."), leadOnly: true),
            Deed(id: "ansage", tools: ["schifta_announcement_create"], symbol: "megaphone", title: T("Ansagen an alle"), text: T("Jeder im Team bekommt sie."), leadOnly: true),
            Deed(id: "objekt", tools: ["schifta_site_create", "schifta_rooms_set"], symbol: "building.2", title: T("Objekte anlegen"), text: T("Name, Adresse und Räume."), leadOnly: true),
            Deed(id: "einladen", tools: ["schifta_team_invite"], symbol: "person.badge.plus", title: T("Leute einladen"), text: T("Per E-Mail in deine Firma."), leadOnly: true),
        ]
    }
    private static let key = "nello-ohne-nachfrage"
    static var on: Set<String> {
        get { Set(UserDefaults.standard.stringArray(forKey: key) ?? []) }
        set { UserDefaults.standard.set(Array(newValue).sorted(), forKey: key) }
    }
    /// Alle Schritte freigegeben und ohne Warnung? Kennt die App das Werkzeug nicht (älterer Server), fragt Nello.
    static func all(_ steps: [(String?, Bool)]) -> Bool {
        guard !steps.isEmpty else { return false }
        let free = Set(deeds.filter { on.contains($0.id) }.flatMap(\.tools))
        return steps.allSatisfy { tool, clean in clean && tool.map(free.contains) == true }
    }
}

/// Eigene Seite in „Mehr" (ausgebaut, Stefan, 31.12.2026, 01:00): oben das Sprachmodell, darunter, was Nello tun darf und ob mit
/// oder ohne Nachfrage, und was immer bei dir bleibt.
struct NelloModelPage: View {
    @EnvironmentObject private var state: AppState
    @State private var free = NelloFree.on

    private var deeds: [NelloFree.Deed] { NelloFree.deeds.filter { !$0.leadOnly || state.lens == .admin } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                HStack(spacing: 14) {
                    AvenIris(size: 54, mood: .idle, morphs: false).frame(width: 60, height: 60)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(T("Das darf Nello")).font(.pt(24, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                        Text(T("Nello bereitet vor und fragt, bevor etwas rausgeht. Was ohne Nachfrage laufen darf, bestimmst du.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
                Card(padding: 8) { AvenConsentToggle() }
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Ohne Nachfrage")).sectionHead()
                    VStack(spacing: 0) {
                        ForEach(deeds) { d in
                            Toggle(isOn: Binding(get: { free.contains(d.id) }, set: { on in
                                Haptics.select()
                                if on { free.insert(d.id) } else { free.remove(d.id) }
                                NelloFree.on = free
                            })) {
                                HStack(spacing: 14) {
                                    Image(systemName: d.symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(d.title).font(Typo.row).foregroundStyle(Palette.ink)
                                        Text(free.contains(d.id) ? T("Nello macht es sofort.") : T("Nello fragt vorher: Ja, Nein oder Anders.")).font(Typo.rowSmall).foregroundStyle(Palette.soft).contentTransition(.opacity)
                                    }
                                }
                            }
                            .tint(Palette.switchOn).padding(.horizontal, 12).frame(minHeight: 64)
                        }
                    }
                    .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
                    Text(T("Steht eine Warnung dabei, etwa eine Überschneidung im Plan, fragt Nello immer. Gilt auf diesem Gerät.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Bleibt immer bei dir")).sectionHead()
                    VStack(alignment: .leading, spacing: 12) {
                        never("play.circle", T("Schicht starten und beenden"))
                        never("cross.case", T("Krankmeldungen und Unfälle"))
                        never("eurosign.circle", T("Lohn und Lohndaten"))
                        never("location", T("Live-Standort"))
                    }
                    .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround(26)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 40)
        }
        .pageBackground()
        .navigationTitle(T("Nello und Sprachmodell"))
        .headBack()
    }

    private func never(_ symbol: String, _ title: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.mark(18, .regular)).foregroundStyle(Palette.soft).frame(width: 27, height: 27)
            Text(title).font(Typo.row).foregroundStyle(Palette.ink)
            Spacer(minLength: 0)
        }
    }
}
