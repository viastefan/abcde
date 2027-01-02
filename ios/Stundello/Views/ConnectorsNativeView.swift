import SwiftUI

/// „KI verbinden" (alle, jede Person mit den eigenen Rechten): Claude, ChatGPT, Muse & Co. greifen über den
/// MCP-Konnektor auf Stundello zu. Hier: Adresse, Zugriffs-Tokens, Master-Prompt,
/// eigener Schlüssel und was die KI zuletzt getan hat – wie im Web.
struct ConnectorsNativeView: View {
    @EnvironmentObject private var state: AppState

    private struct TokenInfo: Decodable, Identifiable {
        let id: String
        let label: String
        let createdAt: String?
        let lastUsedAt: String?
        let active: Bool?
        let client: String?
    }
    private struct Byok: Decodable { let set: Bool?; let hint: String? }
    private struct Data: Decodable {
        let mcpUrl: String?
        let tokens: [TokenInfo]?
        let byok: Byok?
        let aiMode: String?
        let masterPrompt: String?
        let masterPromptVersion: String?
    }
    private struct Created: Decodable { let token: String?; let error: String? }

    @State private var data: Data?
    @State private var proof: KiEntry?
    @State private var newLabel = ""
    @State private var freshToken: String?
    @State private var byokKey = ""
    @State private var showPrompt = false
    @State private var copied: String?
    @State private var error: String?
    @State private var busy = false
    @State private var revoking: TokenInfo?
    @State private var dropKey = false
    @ObservedObject private var ki = KiStore.shared
    @State private var waiting: Task<Void, Never>?
    @State private var how: KiBrand?
    /// „sofort" oder „freigabe": der Stand steht in der Liste neben „Was deine KI einträgt".
    @State private var entryMode: String?
    /// Planen, Aufgaben und Nachrichten über die KI gibt es ab Plus (lib/ai/plan.ts). Das steht hier, bevor jemand es dort vergeblich versucht.
    private var readsOnly: Bool { state.lens == .admin && (state.company?.company?.tarif ?? "free") == "free" }

    private var aiModeText: String {
        switch data?.aiMode {
        case "eigener-schluessel": return T("Eigener Schlüssel")
        case "projekt-schluessel": return T("Projekt-Schlüssel")
        default: return T("Regeln ohne KI")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 34) {
                // Aufbau (Stefan, 26.12.2026, 10:59: „alles übersichtlicher, einfacher"): zuerst, was wartet, dann drei Schritte mit der
                // Taste gleich daneben, und alles Weitere in vier Zeilen, die man nur bei Bedarf aufklappt.
                KiWishes(onlyWaiting: true)
                steps
                more
                if let error { Text(error).font(Typo.small).foregroundStyle(Palette.danger) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 40)
        }
        .pageBackground()
        .headBack()
        .task(id: state.livePulse) { await load() }
        #if DEBUG
        .task { if Szenen.aktiv == 179 { try? await Task.sleep(nanoseconds: 800_000_000); open = .entries } }
        #endif
        .refreshable { await load() }
        .animation(.schifta, value: ki.linked)
        .onDisappear { waiting?.cancel() }
        .sheet(item: $how) { b in
            KiHowSheet(brand: b, address: data?.mcpUrl ?? AppConfig.baseURL.appendingPathComponent("api/mcp").absoluteString) { u in
                waiting?.cancel(); waiting = Task { await ki.watch(b.key, state) }
                openURL(u)
            }
            .environmentObject(state).schiftaSheet()
        }
        .sheet(item: $open) { f in
            // Alle fünf Blätter gleich gebaut (Stefan, 02.01.2027, Punkt 40): ein Titel, wenig Text, Höhe nach Inhalt.
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(title(f)).sheetTitle()
                    Group {
                        switch f {
                        case .prompt: promptBody
                        case .entries: KiWishes(onlySetting: true)
                        case .access: tokensBody
                        case .key: byokBody
                        case .done: activityBody
                        }
                    }
                    if let error {
                        Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).padding(14)
                            .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, Metrics.pagePadding).padding(.top, 24).padding(.bottom, 22)
            }
            .scrollBounceBehavior(.basedOnSize)
            .sheetGround().fittedSheet()
            .onDisappear { freshToken = nil; showPrompt = false; error = nil }
            .confirmationDialog(T("Zugang widerrufen?"), isPresented: Binding(get: { revoking != nil }, set: { if !$0 { revoking = nil } }), titleVisibility: .visible) {
                if let t = revoking { Button(T("Widerrufen"), role: .destructive) { Task { await revoke(t.id) } } }
                Button(T("Abbrechen"), role: .cancel) {}
            } message: { Text(T("Die KI kommt danach nicht mehr an eure Daten.")) }
            .confirmationDialog(T("Schlüssel löschen?"), isPresented: $dropKey, titleVisibility: .visible) {
                Button(T("Löschen"), role: .destructive) { Task { await removeKey() } }
                Button(T("Abbrechen"), role: .cancel) {}
            }
        }
    }

    // MARK: Teile

    /// Neu (Stefan, 26.12.2026, 22:58): ein klarer Satz als Überschrift, dann nur noch auf die eigene KI tippen. Der Tipp kopiert die
    /// Adresse und öffnet gleich die richtige Seite, darunter in drei kurzen Sätzen, was dort zu tun ist.
    private var steps: some View {
        VStack(alignment: .leading, spacing: 26) {
            VStack(alignment: .leading, spacing: 8) {
                Text(T("Verbinde deine eigene KI direkt mit Stundello")).font(.pt(30, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                Text(T("Danach plant, trägt ein und antwortet sie mit euren echten Daten.")).font(.pt(17, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            VStack(spacing: 10) {
                KiTiles { connect($0) }
                Button { if let u = data?.mcpUrl { Haptics.notify(.success); copy(u, key: "url") } } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(copied == "url" ? T("Kopiert") : T("Adresse kopieren")).font(Typo.strong).foregroundStyle(Palette.ink).contentTransition(.opacity)
                            Text((data?.mcpUrl ?? " ").replacingOccurrences(of: "https://", with: "")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).minimumScaleFactor(0.85)
                        }
                        .lineLimit(1)
                        Spacer(minLength: 8)
                        Image(systemName: copied == "url" ? "checkmark" : "doc.on.doc").font(.mark(17, .semibold)).foregroundStyle(Palette.ink).contentTransition(.symbolEffect(.replace))
                    }
                    .padding(.horizontal, 18).frame(maxWidth: .infinity, minHeight: 66).cardGround(24).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(data?.mcpUrl == nil)
            }
            if readsOnly {
                VStack(alignment: .leading, spacing: 8) {
                    StateTag(text: T("Im Tarif Free nur lesen"), tone: .yellow)
                    Text(T("Deine KI beantwortet Fragen zu Team, Plan und Aufgaben. Eintragen und planen kann sie ab Plus.")).font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    PlanDoor().padding(.top, 6)
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            }
        }
    }

    /// Verbunden: gleich ins Gespräch. Sonst das Blatt mit dem Weg für genau diese KI; beim Zurückkommen ist das Zeichen farbig.
    private func connect(_ b: KiBrand) {
        Haptics.tap()
        if ki.linked.contains(b.key) { if let u = URL(string: b.chat) { openURL(u) } } else { how = b }
    }

    // MARK: Bei Bedarf

    private enum Fold: String, Identifiable { case prompt, entries, access, key, done; var id: String { rawValue } }
    @State private var open: Fold?

    /// Eine ruhige Liste statt fünf bunter Kacheln (Stefan, 02.01.2027, Punkt 40: „modern, übersichtlich, einheitlich"): je Zeile ein
    /// Linien-Zeichen, der Name und rechts der Stand. Jedes Thema hat weiter sein eigenes Blatt.
    private var more: some View {
        VStack(spacing: 0) {
            line("checkmark.circle", T("Was deine KI einträgt"), entryMode == "freigabe" ? T("Erst freigeben") : entryMode == nil ? "" : T("Sofort")) { open = .entries }
            line("key", T("Zugänge"), tokenLine) { open = .access }
            line("text.quote", T("Master-Prompt"), T("Einmal einfügen")) { open = .prompt }
            line("lock", T("Eigener Schlüssel"), aiModeText) { open = .key }
            line("clock", T("Zuletzt gemacht"), ki.entries.first.map(\.did) ?? T("Noch nichts")) { open = .done }
        }
        .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
    }

    private func line(_ symbol: String, _ title: String, _ value: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                Text(title).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 8)
                Text(value).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).contentTransition(.opacity)
            }
            .padding(.horizontal, 16).frame(minHeight: 58).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func title(_ f: Fold) -> String {
        switch f {
        case .prompt: return T("Master-Prompt")
        case .entries: return T("Was deine KI einträgt")
        case .access: return T("Zugänge")
        case .key: return T("Eigener Schlüssel")
        case .done: return T("Zuletzt gemacht")
        }
    }

    private var tokenLine: String {
        let n = (data?.tokens ?? []).filter { $0.active != false }.count
        return n == 0 ? T("Noch keiner") : n == 1 ? T("1 aktiv") : T("%d aktiv", n)
    }

    private func copy(_ text: String, key: String) {
        UIPasteboard.general.string = text
        copied = key
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { if copied == key { copied = nil } }
    }

    private func pill(_ title: String, key: String, text: String) -> some View {
        Button { copy(text, key: key) } label: {
            Label(copied == key ? T("Kopiert") : title, systemImage: copied == key ? "checkmark" : "doc.on.doc")
                .font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                .padding(.horizontal, 18).frame(minHeight: 46)
                .background(Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    @Environment(\.openURL) private var openURL

    /// Ein Satz unter dem Titel, überall gleich.
    private func lead(_ text: String) -> some View {
        Text(text).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
    }
    /// Kleine ruhige Taste in den Blättern.
    private func small(_ title: String, danger: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(title).font(.pt(15, .semibold)).foregroundStyle(danger ? Palette.danger : Palette.smallKeyGlyph).lineLimit(1).fixedSize()
                .padding(.horizontal, 15).frame(minHeight: 38).background(Palette.smallKey, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private var tokensBody: some View {
        VStack(alignment: .leading, spacing: 14) {
            lead(T("Für Programme ohne Anmeldung. Jederzeit widerrufbar."))
            if freshToken != nil {
                // Der Zugang wird nie angezeigt, nur kopiert (Stefan, 02.01.2027: „niemals einen Schlüssel anzeigen").
                HStack(spacing: 12) {
                    Image(systemName: "checkmark").font(.mark(17, .bold)).foregroundStyle(TagTone.green.ink).frame(width: 27)
                    Text(copied == "token" ? T("Kopiert") : T("Neuer Zugang ist fertig")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8).contentTransition(.opacity)
                    Spacer(minLength: 6)
                    small(T("Kopieren")) { if let t = freshToken { Haptics.notify(.success); copy(t, key: "token") } }
                }
                .padding(.horizontal, 14).frame(minHeight: 60).background(TagTone.green.wash, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                lead(T("Nur jetzt kopierbar. Danach bleibt er verborgen."))
            }
            let list = data?.tokens ?? []
            if !list.isEmpty {
                VStack(spacing: 0) {
                    ForEach(list) { token in
                        HStack(spacing: 12) {
                            KiLogo(key: KiBrand.guess("\(token.client ?? "") \(token.label)"), size: 22, on: token.active != false).frame(width: 27)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(token.label).font(Typo.strong).foregroundStyle(token.active == false ? Palette.faint : Palette.ink).lineLimit(1)
                                Text(token.active == false ? T("Widerrufen") : (token.lastUsedAt != nil ? T("Zuletzt %@", Fmt.stamp(iso: token.lastUsedAt)) : T("Noch nicht benutzt")))
                                    .font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                            }
                            Spacer(minLength: 6)
                            if token.active != false { small(T("Widerrufen"), danger: true) { revoking = token } }
                        }
                        .frame(minHeight: 60)
                    }
                }
            }
            HStack(spacing: 10) {
                TextField(T("Name, z. B. Claude"), text: $newLabel).fieldStyle()
                small(T("Erzeugen")) { Task { await createToken() } }.disabled(busy)
            }
        }
    }

    private var promptBody: some View {
        VStack(alignment: .leading, spacing: 14) {
            lead(T("Einmal in ein neues Gespräch deiner KI einfügen."))
            HStack(spacing: 10) {
                if let prompt = data?.masterPrompt { small(copied == "prompt" ? T("Kopiert") : T("Prompt kopieren")) { Haptics.notify(.success); copy(prompt, key: "prompt") } }
                small(showPrompt ? T("Ausblenden") : T("Ansehen")) { withAnimation(.schifta) { showPrompt.toggle() } }
            }
            if showPrompt, let prompt = data?.masterPrompt {
                Text(prompt).font(.system(size: 14, weight: .regular, design: .monospaced))
                    .foregroundStyle(Palette.soft)
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .textMenu(prompt)
            }
        }
    }

    private var byokBody: some View {
        VStack(alignment: .leading, spacing: 14) {
            lead(T("Nello denkt dann mit eurem eigenen Zugang bei Anthropic."))
            if data?.byok?.set == true {
                // Kein Zeichen des Schlüssels, auch nicht maskiert: nur, dass er da ist.
                HStack(spacing: 12) {
                    Image(systemName: "lock.fill").font(.mark(17, .semibold)).foregroundStyle(Palette.ink).frame(width: 27)
                    Text(T("Schlüssel ist hinterlegt")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    Spacer(minLength: 6)
                    small(T("Löschen"), danger: true) { dropKey = true }
                }
                .frame(minHeight: 60)
            } else {
                HStack(spacing: 10) {
                    SecureField(T("Anthropic-API-Schlüssel"), text: $byokKey)
                        .textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                    small(T("Speichern")) { Task { await saveKey() } }.disabled(busy || byokKey.count < 20)
                }
            }
            lead(T("Verschlüsselt gespeichert, nie angezeigt."))
        }
    }

    private var activityBody: some View {
        VStack(alignment: .leading, spacing: 4) {
            if ki.entries.isEmpty { lead(T("Noch keine Meldungen.")) }
            ForEach(ki.entries.prefix(30)) { e in Button { Haptics.tap(); proof = e } label: { KiRow(entry: e, day: true) }.buttonStyle(PressStyle()) }
        }
        .sheet(item: $proof) { KiProofSheet(entry: $0).environmentObject(state).schiftaSheet() }
    }

    // MARK: Laden und Aktionen

    private struct Mode: Decodable { var own: String?; var company: String? }
    private func load() async {
        if let res: Data = try? await state.api.get("api/connectors") { data = res }
        if let m: Mode = try? await state.api.get("api/connectors/wishes") { entryMode = m.company == "freigabe" ? "freigabe" : m.own ?? "sofort" }
        await ki.load(state)
    }

    private func post(_ body: [String: Any]) async -> Created? {
        busy = true; defer { busy = false }
        error = nil
        do {
            let res: Created = try await state.api.request("POST", "api/connectors", body: body)
            return res
        } catch {
            self.error = T("Das hat nicht geklappt. Bitte noch einmal versuchen.")
            return nil
        }
    }

    private func createToken() async {
        let label = newLabel.trimmingCharacters(in: .whitespaces)
        if let res = await post(["action": "token.create", "label": label.isEmpty ? "KI-Verbindung" : label]) {
            freshToken = res.token; newLabel = ""
            await load()
        }
    }
    private func revoke(_ id: String) async { if await post(["action": "token.revoke", "id": id]) != nil { await load() } }
    private func saveKey() async { if await post(["action": "byok.set", "key": byokKey]) != nil { byokKey = ""; await load() } }
    private func removeKey() async { if await post(["action": "byok.delete"]) != nil { await load() } }
}

/// Einträge der eigenen KI: sofort oder erst nach Freigabe (Stefan, 26.12.2026, 10:13). Wartet etwas, steht es hier zum
/// Ansehen, Eintragen oder Verwerfen. `GET/POST api/connectors/wishes`.
struct KiWishes: View {
    @EnvironmentObject private var state: AppState
    struct Wish: Decodable, Identifiable, Equatable { let id: String; let title: String; let lines: [String]?; let client: String?; let createdAt: String? }
    private struct Answer: Decodable { var wishes: LossyList<Wish>?; var own: String?; var company: String?; var lead: Bool?; var message: String? }
    /// Nur die wartenden Einträge, ohne die Einstellung (für „Heute").
    var onlyWaiting = false
    /// Nur die Einstellung, in der aufgeklappten Zeile auf „KI verbinden".
    var onlySetting = false
    @State private var wishes: [Wish] = []
    @State private var own = "sofort"
    @State private var company = "sofort"
    @State private var lead = false
    @State private var busy: String?
    @State private var error: String?
    @State private var loaded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(onlySetting ? [] : wishes) { w in card(w).transition(.asymmetric(insertion: .opacity, removal: .scale(scale: 0.96).combined(with: .opacity))) }
            // Steht sofort da, damit das Fenster nicht erst leer aufgeht.
            if !onlyWaiting { setting.opacity(loaded ? 1 : 0.5).disabled(!loaded) }
            if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
        }
        .animation(.schifta, value: wishes)
        .task(id: state.livePulse) { await load() }
    }

    private func card(_ w: Wish) -> some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("%@ möchte eintragen", w.client ?? "KI")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                    Text(w.title).font(Typo.title).foregroundStyle(Palette.ink)
                }
                if let l = w.lines, !l.isEmpty {
                    VStack(alignment: .leading, spacing: 4) { ForEach(l, id: \.self) { x in Text(x).font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) } }
                }
                HStack(spacing: 10) {
                    key(T("Verwerfen"), main: false, w) { decide(w, "nein") }
                    key(T("Eintragen"), main: w.id == wishes.first?.id, w) { decide(w, "ja") }
                }
                .padding(.top, 2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func key(_ t: String, main: Bool, _ w: Wish, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Group { if busy == w.id, main || t == T("Eintragen") { ProgressView().tint(main ? Palette.keyGlyph : Palette.ink) } else { Text(t).font(Typo.strong).lineLimit(1) } }
                .foregroundStyle(main ? Palette.keyGlyph : Palette.smallKeyGlyph)
                .frame(maxWidth: .infinity, minHeight: 46).background(main ? AnyShapeStyle(Palette.action) : Palette.smallKey, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy != nil)
    }

    /// Neu (Stefan, 02.01.2027, Punkt 40: „komplett überarbeiten"): zwei große Zeilen zum Antippen, je ein Zeichen und ein kurzer Satz,
    /// die gewählte leise getönt mit Haken. Für die Leitung darunter der eine Schalter für den ganzen Betrieb.
    private var setting: some View {
        let locked = company == "freigabe" && !lead
        return VStack(alignment: .leading, spacing: 10) {
            choice("bolt", T("Sofort"), T("Gilt gleich, steht im Protokoll"), on: own != "freigabe" && !locked) { mode("sofort", nil) }
            choice("hand.raised", T("Erst freigeben"), T("Wartet auf dein Ja"), on: own == "freigabe" || locked) { mode("freigabe", nil) }
            if locked {
                Text(T("Die Leitung verlangt die Freigabe für alle.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            if lead {
                Toggle(isOn: Binding(get: { company == "freigabe" }, set: { mode($0 ? "freigabe" : "sofort", "company") })) {
                    HStack(spacing: 14) {
                        Image(systemName: "person.2").font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                        Text(T("Für alle im Betrieb")).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
                .tint(Palette.switchOn).disabled(busy != nil).padding(.horizontal, 14).frame(minHeight: 56)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .disabled(busy != nil)
    }

    private func choice(_ symbol: String, _ title: String, _ sub: String, on: Bool, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); go() } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.mark(19, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(Typo.rowStrong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 6)
                if on { Image(systemName: "checkmark").font(.mark(16, .bold)).foregroundStyle(Palette.calm).transition(.scale.combined(with: .opacity)) }
            }
            .padding(.horizontal, 14).frame(minHeight: 66)
            .background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(Palette.fill), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(company == "freigabe" && !lead)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func take(_ r: Answer) {
        withAnimation(.schifta) { wishes = r.wishes?.items ?? []; own = r.own ?? "sofort"; company = r.company ?? "sofort"; lead = r.lead ?? false; loaded = true }
    }
    private func load() async { if let r: Answer = try? await state.api.get("api/connectors/wishes") { take(r) } }
    private func decide(_ w: Wish, _ a: String) {
        guard busy == nil else { return }
        busy = w.id; error = nil; Haptics.firm()
        Task {
            defer { busy = nil }
            do {
                let r: Answer = try await state.api.request("POST", "api/connectors/wishes", body: ["action": a, "id": w.id])
                take(r); Haptics.notify(.success)
                if a == "ja" { state.notice = T("Eingetragen."); await state.refreshAll() }
            } catch { self.error = state.handle(error); Haptics.notify(.error); await load() }
        }
    }
    private func mode(_ m: String, _ scope: String?) {
        guard busy == nil else { return }
        busy = "mode"; error = nil
        var b: [String: Any] = ["action": "mode", "mode": m]
        if let scope { b["scope"] = scope }
        let body = b
        Task {
            defer { busy = nil }
            do { let r: Answer = try await state.api.request("POST", "api/connectors/wishes", body: body); take(r) } catch { self.error = state.handle(error) }
        }
    }
}
