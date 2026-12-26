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
    private struct Activity: Decodable, Identifiable {
        let id: String
        let client: String?
        let title: String
        let text: String?
        let status: String?
        let updatedAt: String?
    }
    private struct ActivityResponse: Decodable { let items: [Activity]? }

    @State private var data: Data?
    @State private var activity: [Activity] = []
    @State private var newLabel = ""
    @State private var freshToken: String?
    @State private var byokKey = ""
    @State private var showPrompt = false
    @State private var copied: String?
    @State private var error: String?
    @State private var busy = false
    @State private var revoking: TokenInfo?
    @State private var dropKey = false

    private var aiModeText: String {
        switch data?.aiMode {
        case "eigener-schluessel": return T("Eigener Schlüssel")
        case "projekt-schluessel": return T("Projekt-Schlüssel")
        default: return T("Regeln ohne KI")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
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
        .pageTitle(T("KI verbinden"))
        .task { await load() }
        .refreshable { await load() }
        .sheet(item: $open) { f in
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
                    if let error { Text(error).font(Typo.small).foregroundStyle(Palette.danger) }
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 32)
            }
            .sheetGround().presentationDetents([.medium, .large]).schiftaSheet()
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

    private var steps: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 4) {
                Text(T("In drei Schritten verbunden")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(.white)
                Text(T("Danach plant und fragt deine KI direkt in Stundello.")).font(.pt(15, .medium)).foregroundStyle(.white.opacity(0.86)).fixedSize(horizontal: false, vertical: true)
            }
            step(1, T("Adresse kopieren")) {
                Button { if let u = data?.mcpUrl { Haptics.notify(.success); copy(u, key: "url") } } label: {
                    HStack(spacing: 8) {
                        Image(systemName: copied == "url" ? "checkmark" : "doc.on.doc").font(.mark(14, .bold)).contentTransition(.symbolEffect(.replace))
                        Text(copied == "url" ? T("Kopiert") : (data?.mcpUrl ?? "…").replacingOccurrences(of: "https://", with: "")).font(.pt(15, .semibold)).lineLimit(1).truncationMode(.middle)
                    }
                    .foregroundStyle(Color(hex: 0x2C4A6E)).padding(.horizontal, 16).frame(height: 44).background(.white, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(data?.mcpUrl == nil)
            }
            step(2, T("In deiner KI als Konnektor eintragen")) {
                HStack(spacing: 14) {
                    client("Claude", "brand-claude", "https://claude.ai/settings/connectors")
                    client("ChatGPT", "brand-openai", "https://chatgpt.com/#settings/Connectors")
                    client("Gemini", "brand-gemini", "https://gemini.google.com/")
                }
            }
            step(3, T("Bei Stundello anmelden und erlauben")) { EmptyView() }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background { DoneGlow(tone: PageTone.ai).clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous)) }
    }

    private func step<C: View>(_ n: Int, _ title: String, @ViewBuilder _ key: () -> C) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(n)").font(.fixed(15, .heavy)).foregroundStyle(.white).frame(width: 30, height: 30).background(.white.opacity(0.2), in: Circle())
            VStack(alignment: .leading, spacing: 12) {
                Text(title).font(.pt(17, .semibold)).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true).frame(minHeight: 30)
                key()
            }
            Spacer(minLength: 0)
        }
    }

    private func client(_ title: String, _ brand: String, _ url: String) -> some View {
        Button { Haptics.tap(); if let u = URL(string: url) { openURL(u) } } label: {
            VStack(spacing: 6) {
                Image(brand).resizable().scaledToFit().frame(width: 26, height: 26).frame(width: 54, height: 54).background(.white, in: Circle())
                Text(title).font(.pt(14, .medium)).foregroundStyle(.white.opacity(0.9))
            }
        }
        .buttonStyle(PressStyle()).accessibilityLabel(title + ", " + T("Öffnen"))
    }

    // MARK: Bei Bedarf

    private enum Fold: String, Identifiable { case prompt, entries, access, key, done; var id: String { rawValue } }
    @State private var open: Fold?

    /// Fünf Kacheln statt fünf aufklappender Zeilen (Stefan, 26.12.2026, 12:39): nichts springt mehr, nichts wird abgeschnitten, jedes Thema
    /// hat sein eigenes Fenster.
    private var more: some View {
        VStack(spacing: 10) {
            UnevenPair(wide: 0.56, height: 116) {
                SunkTile(title: T("Master-Prompt"), icon: "zauber", tone: Spark.violet, sub: T("Einmal einfügen")) { open = .prompt }
                SunkTile(title: T("Einträge"), icon: "freigabe", tone: Spark.teal, sub: T("Wann sie gelten")) { open = .entries }
            }
            UnevenPair(wide: 0.44, height: 116) {
                SunkTile(title: T("Zugänge"), icon: "schluessel", tone: Spark.amber, sub: tokenLine) { open = .access }
                SunkTile(title: T("Eigener Schlüssel"), icon: "einstellungen", tone: Spark.blue, sub: aiModeText) { open = .key }
            }
            UnevenPair(wide: 1, height: 96) {
                SunkTile(title: T("Zuletzt gemacht"), icon: "uhr", tone: Spark.pink, sub: activity.first?.title ?? T("Noch keine Meldungen.")) { open = .done }
            }
        }
    }

    private func title(_ f: Fold) -> String {
        switch f {
        case .prompt: return T("Master-Prompt")
        case .entries: return T("Was deine KI einträgt")
        case .access: return T("Zugänge")
        case .key: return T("Eigener KI-Schlüssel")
        case .done: return T("Was die KI zuletzt getan hat")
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

    private var tokensBody: some View {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Für Programme ohne Anmeldung: ein eigener Zugang je Programm, jederzeit widerrufbar.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if let freshToken {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(T("Neuer Token – wird nur jetzt angezeigt:")).font(Typo.small).foregroundStyle(Palette.soft)
                        Text(freshToken).font(.system(size: 14, weight: .medium, design: .monospaced))
                            .foregroundStyle(Palette.ink).textSelection(.enabled)
                        pill(T("Token kopieren"), key: "token", text: freshToken)
                    }
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.live.opacity(0.12), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
                ForEach(data?.tokens ?? []) { token in
                    HStack(spacing: 12) {
                        Image(systemName: "link").foregroundStyle(token.active == false ? Palette.faint : Palette.live)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(token.label).font(Typo.strong).foregroundStyle(token.active == false ? Palette.faint : Palette.ink)
                            Text(token.active == false ? T("Widerrufen") : (token.lastUsedAt != nil ? T("Zuletzt %@", Fmt.stamp(iso: token.lastUsedAt)) : T("Noch nicht benutzt")))
                                .font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        Spacer(minLength: 0)
                        if token.active != false {
                            Button(role: .destructive) { revoking = token } label: {
                                Text(T("Widerrufen")).font(.pt(15, .semibold))
                            }
                        }
                    }
                }
                HStack(spacing: 10) {
                    TextField(T("Name, z. B. Claude"), text: $newLabel)
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    Button { Task { await createToken() } } label: {
                        Text(T("Erzeugen")).font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph)
                            .padding(.horizontal, 16).padding(.vertical, 12)
                            .background(Palette.smallKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                }
            }
    }

    private var promptBody: some View {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Einmal in ein neues Gespräch deiner KI einfügen – sie kennt dann Stundello und darf damit arbeiten."))
                    .font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 10) {
                    if let prompt = data?.masterPrompt { pill(T("Prompt kopieren"), key: "prompt", text: prompt) }
                    Button { withAnimation(.schifta) { showPrompt.toggle() } } label: {
                        Text(showPrompt ? T("Ausblenden") : T("Ansehen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                            .padding(.horizontal, 18).frame(minHeight: 46)
                            .background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
                if showPrompt, let prompt = data?.masterPrompt {
                    Text(prompt).font(.system(size: 13, weight: .regular, design: .monospaced))
                        .foregroundStyle(Palette.soft).textSelection(.enabled)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
            }
    }

    private var byokBody: some View {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Mit einem Schlüssel aus der Claude Console denkt Nello mit eurem eigenen Zugang.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if data?.byok?.set == true {
                    HStack {
                        Label(data?.byok?.hint ?? "••••", systemImage: "key.fill").font(Typo.body).foregroundStyle(Palette.ink)
                        Spacer()
                        Button(role: .destructive) { dropKey = true } label: { Text(T("Löschen")).font(Typo.strong) }
                    }
                } else {
                    SecureField(T("Anthropic-API-Schlüssel"), text: $byokKey)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    Button { Task { await saveKey() } } label: {
                        Text(T("Speichern")).font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph)
                            .padding(.horizontal, 18).padding(.vertical, 11)
                            .background(Palette.smallKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || byokKey.count < 20)
                }
                Text(T("Wird verschlüsselt gespeichert und nur maskiert angezeigt.")).font(Typo.small).foregroundStyle(Palette.faint)
            }
    }

    private var activityBody: some View {
        VStack(alignment: .leading, spacing: 12) {
            if activity.isEmpty {
                Text(T("Noch keine Meldungen.")).font(Typo.body).foregroundStyle(Palette.soft)
            }
            ForEach(activity.prefix(15)) { item in
                HStack(alignment: .top, spacing: 12) {
                    Circle().fill(item.status == "fehler" ? Palette.danger : (item.status == "laeuft" ? Palette.sun : Palette.live))
                        .frame(width: 10, height: 10).padding(.top, 7)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(item.title).font(Typo.strong).foregroundStyle(Palette.ink)
                        if let text = item.text, !text.isEmpty { Text(text).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(3) }
                        Text([item.client, item.updatedAt.map { Fmt.stamp(iso: $0) }].compactMap { $0 }.joined(separator: " · "))
                            .font(Typo.small).foregroundStyle(Palette.faint)
                    }
                }
            }
        }
    }

    // MARK: Laden und Aktionen

    private func load() async {
        if let res: Data = try? await state.api.get("api/connectors") { data = res }
        if let res: ActivityResponse = try? await state.api.get("api/connectors/activity") { activity = res.items ?? [] }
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
        .padding(.bottom, onlyWaiting && !wishes.isEmpty ? 16 : 0)
        .animation(.schifta, value: wishes)
        .task(id: state.livePulse) { await load() }
    }

    private func card(_ w: Wish) -> some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("%@ möchte eintragen", w.client ?? "KI")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                    Text(w.title).font(Typo.title).foregroundStyle(Palette.ink)
                }
                if let l = w.lines, !l.isEmpty {
                    VStack(alignment: .leading, spacing: 4) { ForEach(l, id: \.self) { x in Text(x).font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) } }
                }
                HStack(spacing: 10) {
                    key(T("Verwerfen"), main: false, w) { decide(w, "nein") }
                    key(T("Eintragen"), main: true, w) { decide(w, "ja") }
                }
                .padding(.top, 2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func key(_ t: String, main: Bool, _ w: Wish, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Group { if main, busy == w.id { ProgressView().tint(Palette.startGlyph) } else { Text(t).font(Typo.strong).lineLimit(1) } }
                .foregroundStyle(main ? Palette.startGlyph : Palette.smallKeyGlyph)
                .frame(maxWidth: .infinity, minHeight: 46).background(main ? AnyShapeStyle(Palette.action) : Palette.smallKey, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy != nil)
    }

    private var setting: some View {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 8) {
                    PickChip(T("Sofort"), on: own != "freigabe") { mode("sofort", nil) }
                    PickChip(T("Erst freigeben"), on: own == "freigabe") { mode("freigabe", nil) }
                }
                .disabled(busy != nil || (company == "freigabe" && !lead))
                Text(company == "freigabe" ? T("Die Leitung hat für alle „Erst freigeben“ eingestellt.")
                     : own == "freigabe" ? T("Jeder Eintrag wartet hier auf dich. Vorher ändert sich nichts.") : T("Einträge gelten sofort. Du siehst jeden im Protokoll."))
                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if lead {
                    Toggle(isOn: Binding(get: { company == "freigabe" }, set: { mode($0 ? "freigabe" : "sofort", "company") })) {
                        Text(T("Für alle im Betrieb erst freigeben")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                    }
                    .tint(Palette.switchOn).disabled(busy != nil)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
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
