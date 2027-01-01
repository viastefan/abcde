import SwiftUI

/// Was Aven verschickt, in einem Satz. Steht in der Karte und in „Mehr" gleich.
private var consentText: String {
    T("Für freie Antworten nutzt Nello ein Sprachmodell von Anthropic. Es bekommt deine Frage, deine Anhänge und die nötigen Daten deiner Firma. Ohne Erlaubnis antwortet Nello mit festen Regeln.")
}

/// Erst fragen, dann schicken (16.12.2026): einmal erlauben, bevor das Sprachmodell etwas bekommt.
struct AvenConsentCard: View {
    let done: (Bool) -> Void
    /// Im Blatt: ohne eigene Karte darum.
    var bare = false
    /// Die Erlaubnis steht schon: nur der Satz, keine Tasten.
    var readOnly = false
    @EnvironmentObject private var state: AppState
    @State private var busy = false
    @State private var problem: String?

    var body: some View {
        if bare { core } else { core.padding(22).cardGround(26) }
    }

    private var core: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(readOnly ? T("Nello und Sprachmodell") : T("Darf Nello mitdenken?")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
            Text(consentText).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            Link(T("Datenschutz lesen"), destination: AppConfig.privacyURL).font(Typo.strong).foregroundStyle(Palette.link)
                .frame(minHeight: 44)
            if let problem { Text(problem).font(Typo.strong).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
            if !readOnly {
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
        }
        .frame(maxWidth: .infinity, alignment: .leading)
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
    /// Kurz (Stefan, 31.12.2026, 02:10: „viel zu viel Text"): nur der Schalter. Der Satz steht im Blatt, das beim Einschalten
    /// und hinter „Was heißt das?" aufgeht. Eingeschaltet wird erst dort, mit dem Satz vor Augen.
    var brief = false
    /// Meldet den Stand: Nello oben freut sich oder versteckt sich.
    var changed: ((Bool) -> Void)? = nil
    @EnvironmentObject private var state: AppState
    @State private var on = false
    @State private var loaded = false
    @State private var telling = false
    @State private var tall: CGFloat = 300

    var body: some View {
        VStack(alignment: .leading, spacing: brief ? 0 : 8) {
            Toggle(isOn: Binding(get: { on }, set: { set($0) })) {
                HStack(spacing: 14) {
                    Image("i3d-kontrolle").resizable().scaledToFit().frame(width: 30, height: 30)
                    Text(brief ? T("Sprachmodell nutzen") : T("Nello darf das Sprachmodell nutzen")).font(Typo.row).foregroundStyle(Palette.ink)
                }
            }
            .tint(Palette.switchOn).disabled(!loaded)
            if brief {
                Button { Haptics.tap(); telling = true } label: {
                    Text(T("Was heißt das?")).font(Typo.rowSmall).foregroundStyle(Palette.link).frame(minHeight: 40).contentShape(Rectangle())
                }
                .buttonStyle(.plain).padding(.leading, 44)
            } else {
                Text(consentText).font(Typo.rowSmall).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 12).padding(.top, 12).padding(.bottom, brief ? 2 : 12)
        .onChange(of: on) { _, now in changed?(now) }
        .onChange(of: loaded) { _, _ in changed?(on) }
        .task {
            if let p: PrivacyOverview = try? await state.api.get("api/privacy") { on = p.aiConsentAt != nil; loaded = true }
        }
        .sheet(isPresented: $telling) {
            AvenConsentCard(done: { yes in
                if yes { on = true }
                telling = false
            }, bare: true, readOnly: on)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 20)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
            .frame(maxHeight: .infinity, alignment: .top)
            .sheetGround().presentationDetents([.height(tall + Metrics.gripSpace)]).schiftaSheet()
        }
    }

    private func set(_ value: Bool) {
        // Kurze Form: eingeschaltet wird im Blatt, dort steht, was das Sprachmodell bekommt.
        if brief, value { Haptics.tap(); telling = true; return }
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
    @State private var cheer = 0
    @State private var away = false

    private var deeds: [NelloFree.Deed] { NelloFree.deeds.filter { !$0.leadOnly || state.lens == .admin } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                // Figur statt Erklärtext (Stefan, 31.12.2026, 02:10): ein Satz, der Rest steht hinter „Was heißt das?".
                // Ausgeschaltet ist er traurig und lugt nur noch halb hinter der Karte hervor (01.01.2027, 14:03).
                VStack(spacing: 8) {
                    if away { Text(T("Schade. Ich warte hier auf dich.")).font(Typo.body).foregroundStyle(Palette.soft).transition(.opacity) }
                    NelloFigure(size: 148, cheer: cheer, off: away)
                    if !away { Text(T("Ich frage, bevor etwas rausgeht.")).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true).transition(.opacity) }
                }
                .frame(maxWidth: .infinity).padding(.bottom, away ? -22 : 0)
                Card(padding: 8) { AvenConsentToggle(brief: true) { now in withAnimation(.spring(response: 0.5, dampingFraction: 0.8)) { away = !now } } }.zIndex(1)
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Ohne Nachfrage")).sectionHead()
                    VStack(spacing: 0) {
                        ForEach(deeds) { d in
                            Toggle(isOn: Binding(get: { free.contains(d.id) }, set: { on in
                                Haptics.select()
                                if on { free.insert(d.id); cheer += 1 } else { free.remove(d.id) }
                                NelloFree.on = free
                            })) {
                                HStack(spacing: 14) {
                                    Image(systemName: d.symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                                    Text(d.title).font(Typo.row).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            .tint(Palette.switchOn).padding(.horizontal, 12).frame(minHeight: 56)
                        }
                    }
                    .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
                    Text(T("Bei Warnungen fragt Nello trotzdem. Gilt nur auf diesem Gerät.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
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
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 4).padding(.bottom, 40)
        }
        .pageBackground()
        // Derselbe Titel wie auf jeder Unterseite (Stefan, 31.12.2026, 03:51), nicht der kleine mittige des Systems.
        .pageTitle(T("Nello und Sprachmodell"))
    }

    private func never(_ symbol: String, _ title: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.mark(18, .regular)).foregroundStyle(Palette.soft).frame(width: 27, height: 27)
            Text(title).font(Typo.row).foregroundStyle(Palette.ink)
            Spacer(minLength: 0)
        }
    }
}
