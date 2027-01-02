import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Aven fragen (Stefan, 15.12.2026): dieselbe KI wie im Web (`POST api/ai/ask`).
/// Lesen beantwortet sie direkt; Änderungen schlägt sie vor (mit Konflikt-Hinweisen)
/// und führt sie erst nach „Ausführen" aus. Kontingent und Werkzeuge hängen am Tarif
/// (Server). Der Verlauf bleibt auf dem Gerät. Ohne Sprachmodell beantwortet die App
/// die Grundfragen (wer, offen, überfällig, nächste Schicht, Stunden) aus den echten Daten.
struct AvenAskSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @State private var messages: [Msg] = []
    @State private var thinking = false
    @State private var pending: Pending?
    @State private var status: Status?
    @State private var picks: [PhotosPickerItem] = []
    @State private var images: [Attachment] = []
    @State private var choosingPhotos = false
    @State private var choosingFile = false
    @State private var moving: Move?
    @State private var job: Task<Void, Never>?
    @State private var askNew = false
    /// Kurz nach einer Antwort „spricht" die Iris.
    @State private var talking = false
    /// Eintritt: die große Iris federt beim Ankommen einmal auf.
    @State private var peak = false
    @State private var talkOpen = false
    /// Gewählte eigene KI (Stefan, 31.12.2026, 10:54: „der Konnektor, mit dem man chatten kann"); nil = Nello.
    @State private var via: String?
    @State private var sentAt: Date?
    @State private var proof: KiEntry?
    @ObservedObject private var ki = KiStore.shared
    @Environment(\.openURL) private var openURL
    @FocusState private var focused: Bool

    /// Fertiges Gespräch für den Prüfstand, wird nie gespeichert.
    private let sample: [Msg]
    init(sample: [Msg] = []) { self.sample = sample }

    struct Msg: Identifiable, Equatable, Codable {
        var id = UUID()
        let role: String
        let text: String
        var photos: Int = 0
        /// Frage, die nicht durchging: dann gibt es „Nochmal versuchen".
        var retry: String? = nil
        /// Karte mit echten Daten; `intro` ist der kurze Satz darüber (fehlt er, steht dort die ganze Antwort).
        var show: NelloShow? = nil
        var intro: String? = nil
        /// Wo Nello nachgesehen hat (nur gelesen).
        var saw: [String]? = nil
        /// Ging über die eigene KI: ihr Kürzel. Und was sie in Stundello eingetragen hat.
        var via: String? = nil
        var done: KiEntry? = nil
        /// Der Tarif reicht nicht: ab welchem es geht. Darunter stehen die Karten zum Buchen.
        var plan: String? = nil
        /// Karte zur eigenen Schicht: starten, Pause, beenden.
        var shift: ShiftWish? = nil
    }

    struct Step: Equatable { let label: String; let warnings: [String]; var tool: String? = nil }
    struct Pending: Equatable { let id: String; let steps: [Step] }
    /// Anhang: Foto (mit Vorschau), PDF oder Tabelle. `url` liegt im Zwischenspeicher der App,
    /// damit derselbe Anhang auch in die Übernahme gehen kann.
    private struct Attachment: Identifiable {
        let id = UUID()
        var image: UIImage? = nil
        let name: String
        let mediaType: String
        let base64: String
        let url: URL?
        var readsAsDocument: Bool { mediaType == "image/jpeg" || mediaType == "application/pdf" }
    }
    private struct Move: Identifiable { let id = UUID(); let files: [URL] }

    private struct PlanInfo: Decodable { var tarif: String?; var name: String?; var abilities: [String]?; var dailyLimit: Int? }
    private struct Status: Decodable { var plan: PlanInfo?; var usedToday: Int?; var model: Bool?; var askConsent: Bool? }
    private struct Reply: Decodable {
        struct P: Decodable { var label: String?; var warnings: [String]?; var tool: String? }
        var mode: String?
        var reply: String?
        var error: String?
        var pendingId: String?
        var pending: [P]?
        var failed: [String]?
        var intro: String?
        var show: NelloShow?
        var actions: [String]?
        var upgrade: String?
    }

    @ObservedObject private var shop = PlanShop.shared
    @AppStorage("schifta.ai.spaeter") private var later = false
    /// Gerade erlaubt: die Karte geht sofort weg, ohne auf den nächsten Stand zu warten.
    @State private var allowed = false
    private var mustAsk: Bool { status?.askConsent == true && !later && !allowed }

    private var mood: AvenIris.Mood { thinking ? .thinking : (talking ? .speaking : .idle) }
    private var isLead: Bool { state.lens == .admin }
    private var trimmed: String { input.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canSend: Bool { !trimmed.isEmpty || !images.isEmpty }
    /// Anlegen geht ab Team; im kostenlosen Tarif keine Vorschläge zeigen, die dann scheitern.
    private var canCreate: Bool { (status?.plan?.tarif ?? state.company?.company?.tarif ?? "free") != "free" }

    private var left: Int? {
        guard status?.model == true, let limit = status?.plan?.dailyLimit, let used = status?.usedToday else { return nil }
        return max(0, limit - used)
    }

    // MARK: Vorschläge aus den echten Daten

    /// `fill`: der Satz kommt erst ins Feld, damit man ihn vor dem Senden anpassen kann.
    private struct Idea: Identifiable { let icon: String; let title: String; let text: String; var fill = false; var id: String { text } }

    /// Immer vier, damit nie eine Kachel allein in der Reihe steht.
    private var ideas: [Idea] {
        let week = Idea(icon: "checklist", title: T("Offene Aufgaben"), text: T("Was ist diese Woche offen?"))
        if state.lens == .client {
            return [Idea(icon: "calendar", title: T("Nächster Termin"), text: T("Wann ist der nächste Termin?")),
                    Idea(icon: "checkmark.shield", title: T("Letzte Kontrolle"), text: T("Wie war die letzte Kontrolle?")),
                    Idea(icon: "building.2", title: T("Meine Objekte"), text: T("Welche Objekte habe ich?")),
                    Idea(icon: "doc", title: T("Meine Dokumente"), text: T("Welche Dokumente gibt es für mich?"))]
        }
        guard isLead else {
            return [Idea(icon: "calendar", title: T("Meine nächste Schicht"), text: T("Wann ist meine nächste Schicht?")),
                    Idea(icon: "sun.max", title: T("Meine Aufgaben heute"), text: T("Was muss ich heute erledigen?")),
                    Idea(icon: "clock", title: T("Meine Stunden"), text: T("Wie viele Stunden habe ich diesen Monat?")), week]
        }
        let me = state.me?.email.lowercased()
        var plan = Idea(icon: "clock", title: T("Stunden im Monat"), text: T("Wie viele Stunden hat das Team diesen Monat?"))
        if canCreate,
           let person = state.company?.members?.items.first(where: { $0.memberRole != "client" && $0.email.lowercased() != me }),
           let first = person.displayName.split(separator: " ").first,
           let site = state.sites.first?.name {
            plan = Idea(icon: "calendar.badge.plus", title: T("Einsatz planen"), text: T("Plane %@ morgen 8–12 Uhr, %@", String(first), site), fill: true)
        }
        return [Idea(icon: "person.2", title: T("Wer arbeitet heute?"), text: T("Wer arbeitet heute wo?")), week, plan,
                Idea(icon: "exclamationmark.circle", title: T("Überfällige Aufgaben"), text: T("Welche Aufgaben sind überfällig?"))]
    }

    /// Was Nello auslösen kann: der Satz kommt ins Feld, man passt ihn an und schickt ihn ab. Immer zwei, damit die Reihe voll ist.
    private var doing: [Idea] {
        guard state.lens != .client else { return [] }
        let site = state.sites.first?.name
        let order = Idea(icon: "shippingbox", title: T("Material bestellen"), text: site.map { T("Bestell 3 Flaschen Glasreiniger für %@", $0) } ?? T("Bestell 3 Flaschen Glasreiniger"), fill: true)
        let second = isLead
            ? Idea(icon: "megaphone", title: T("Dem Team schreiben"), text: T("Schreib dem Team: morgen bitte 15 Minuten früher"), fill: true)
            : Idea(icon: "sun.max", title: T("Urlaub beantragen"), text: T("Ich brauche Urlaub vom 3.2. bis 7.2."), fill: true)
        // Das Hauptprodukt steht vorn (Stefan, 02.01.2027): eine ganze Woche planen und Einsätze mit Grund absagen. Nur für die Leitung und
        // nur, wenn es ein Objekt gibt; immer zwei dazu, damit die Reihe voll bleibt.
        if isLead, canCreate, let site {
            return [Idea(icon: "calendar", title: T("Woche planen"), text: T("Plane nächste Woche die Schichten für %@", site), fill: true),
                    Idea(icon: "calendar.badge.minus", title: T("Einsatz absagen"), text: T("Sag den Einsatz morgen bei %@ ab", site), fill: true), order, second]
        }
        return [order, second]
    }

    private func pick(_ idea: Idea) {
        Haptics.tap()
        if idea.fill { input = idea.text; focused = true } else { send(idea.text) }
    }

    // MARK: Aufbau

    /// 0 = leer, 1 = die Iris setzt sich groß in der Mitte zusammen, 2 = Gespräch offen.
    @State private var stage = 0
    /// Die gerade gekommene Antwort: sie schreibt sich Wort für Wort.
    @State private var fresh: UUID?
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    if mustAsk {
                        AvenConsentCard { yes in
                            withAnimation(.schifta) { if yes { allowed = true; later = false } else { later = true } }
                            guard yes else { return }
                            say(T("Danke. Ab jetzt denke ich mit. Was steht an?"))
                            Task { await loadStatus() }
                        }
                    }
                    if messages.isEmpty { welcome }
                    ForEach(messages) { m in bubble(m).id(m.id) }
                    if let p = pending { pendingCard(p).id("pending") }
                    if thinking { presence.transition(.opacity.combined(with: .scale(scale: 0.7, anchor: .leading))) }
                    Color.clear.frame(height: 1).id("end")
                }
                .animation(.schifta, value: thinking)
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 12)
                .opacity(stage >= 2 ? 1 : 0).offset(y: stage >= 2 ? 0 : 26)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .top, spacing: 0) { topBar.opacity(stage >= 2 ? 1 : 0) }
            .safeAreaInset(edge: .bottom, spacing: 0) { composer.background { LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.94), location: 0.28), .init(color: Palette.paper, location: 1)], startPoint: .top, endPoint: .bottom).padding(.top, -18).ignoresSafeArea(edges: .bottom).allowsHitTesting(false) }.opacity(stage >= 2 ? 1 : 0).offset(y: stage >= 2 ? 0 : 60) }
            .onChange(of: messages.count) { _, _ in toEnd(proxy) }
            .onChange(of: thinking) { _, _ in toEnd(proxy) }
            .onChange(of: pending) { _, _ in toEnd(proxy) }
            .onAppear { if !messages.isEmpty { proxy.scrollTo("end", anchor: .bottom) } }
        }
        .background(alignment: .top) {
            NelloGlow(busy: thinking, quiet: !messages.isEmpty).frame(height: 420).offset(y: messages.isEmpty ? -20 : -170)
                .opacity(stage >= 2 ? 1 : 0).animation(.easeInOut(duration: 0.7), value: messages.isEmpty).ignoresSafeArea()
        }
        .background(Palette.paper.ignoresSafeArea())
        .overlay { if stage < 3 { entrance } }
        .task {
            await enter()
            if let q = AvenGate.shared.first { AvenGate.shared.first = nil; send(q) }
            if let d = AvenGate.shared.draft { AvenGate.shared.draft = nil; input = d; focused = true }
        }
        .task {
            if messages.isEmpty { messages = sample.isEmpty ? History.load(state.me?.email) : sample }
            if let q = state.avenDraft { state.avenDraft = nil; send(q) }
            await loadStatus()
        }
        .onChange(of: messages) { _, m in if sample.isEmpty { History.save(m, state.me?.email) } }
        .onChange(of: picks) { _, p in if !p.isEmpty { Task { await addPhotos(p) } } }
        .notice($state.notice)
        .locationBlockAlert(state)
        .onDisappear { job?.cancel() }
        .task(id: state.livePulse) { await ki.load(state); backFromKi() }
        .onChange(of: ki.linked) { _, l in if let v = via, !l.contains(v) { via = nil } }
        .sheet(item: $proof) { KiProofSheet(entry: $0).environmentObject(state).schiftaSheet() }
        .photosPicker(isPresented: $choosingPhotos, selection: $picks, maxSelectionCount: max(1, Self.most - images.count), matching: .images)
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: Self.fileTypes, allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls): addFiles(urls)
            case .failure(let e): state.notice = e.localizedDescription
            }
        }
        .sheet(item: $moving) { m in
            ImportFlow(files: m.files).environmentObject(state)
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        // „Im Chat weiter" aus dem Gespräch (Agent C, 02.01.2027): der gesagte Satz geht hier gleich als Nachricht weiter.
        .fullScreenCover(isPresented: $talkOpen) { AvenVoiceView(toChat: { send($0) }).environmentObject(state).preferredColorScheme(state.theme.scheme) }
        .confirmationDialog(T("Neues Gespräch beginnen?"), isPresented: $askNew, titleVisibility: .visible) {
            Button(T("Verlauf löschen"), role: .destructive) { reset() }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    /// Auftritt (Stefan, 15.12.2026, 23:12 Uhr): die Punkte fliegen zur großen Iris zusammen, die
    /// Haptik steigt mit an, dann gleitet sie an ihren Platz und das Gespräch kommt hoch.
    private var entrance: some View {
        EntranceIris(size: 230)
            .scaleEffect(stage < 2 ? (peak ? 1.16 : (stage == 1 ? 1 : 0.82)) : (messages.isEmpty ? 0.6 : 0.16))
            .animation(.spring(response: 0.26, dampingFraction: 0.48), value: peak)
            .animation(.easeOut(duration: 0.5), value: stage == 1)
            .offset(x: stage < 2 || messages.isEmpty ? 0 : -130, y: stage < 2 ? 0 : (messages.isEmpty ? -190 : 190))
            .opacity(stage < 2 ? 1 : 0)
            .allowsHitTesting(false)
    }

    private func enter() async {
        guard stage == 0 else { return }
        // Ohne Bewegung: gleich da, aber Schlag und Ton sagen trotzdem „du bist bei Aven“.
        if calm { Haptics.enter(); AvenChime.play(); stage = 3; return }
        stage = 1
        for i in 0..<8 {
            Haptics.tick(0.4 + 0.085 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 68_000_000)
        }
        // Der Moment des Ankommens (Stefan, 22.12.2026): kräftiger Doppelschlag, Zweiklang, die Iris federt einmal auf.
        Haptics.enter()
        AvenChime.play()
        peak = true
        try? await Task.sleep(nanoseconds: 190_000_000)
        withAnimation(.spring(response: 0.55, dampingFraction: 0.84)) { stage = 2 }
        // Danach verschwindet die große Iris ganz, sonst rechnet sie unsichtbar weiter.
        try? await Task.sleep(nanoseconds: 700_000_000)
        stage = 3
    }

    private func toEnd(_ proxy: ScrollViewProxy) {
        DispatchQueue.main.async { withAnimation(.schifta) { proxy.scrollTo("end", anchor: .bottom) } }
        // Die Vorschläge unten kommen erst nach der Antwort dazu: danach noch einmal ganz nach unten, damit sie nichts verdecken.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { withAnimation(.schifta) { proxy.scrollTo("end", anchor: .bottom) } }
    }

    /// Nur zwei Glas-Tasten, kein Titel: die Iris steht im Gespräch. Der Verlauf läuft darunter weich aus.
    private var topBar: some View {
        HStack(spacing: 12) {
            if !messages.isEmpty {
                Button { Haptics.tap(); askNew = true } label: { roundIcon("square.and.pencil") }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Neues Gespräch"))
            }
            Spacer(minLength: 0)
            Button { Haptics.tap(); dismiss() } label: { roundIcon("xmark") }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 10)
        .background {
            LinearGradient(stops: [.init(color: Palette.paper, location: 0), .init(color: Palette.paper.opacity(0.85), location: 0.5), .init(color: Palette.paper.opacity(0), location: 1)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea(edges: .top).allowsHitTesting(false)
        }
    }

    /// Auf einer Glasscheibe: lange Antworten laufen darunter durch und bleiben vom Zeichen getrennt (Stefan, 01.01.2027, 13:42, Bild).
    private func roundIcon(_ name: String) -> some View { HeadDisc(name) }

    /// Die Kugel mit ihrem Licht, eine Frage, vier Kacheln (Stefan, 28.12.2026, 13:21: „noch moderner"). Dieselbe Ordnung wie im Web.
    private var welcome: some View {
        VStack(spacing: 28) {
            VStack(spacing: 7) {
                AvenIris(size: 116, mood: mood).padding(.top, 6).padding(.bottom, 12)
                Text(state.firstName.isEmpty ? T("Hallo.") : T("Hallo %@.", state.firstName)).font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                Text(T("Was soll ich tun?")).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                // Sprechen steht an erster Stelle (Stefan, 30.12.2026, 22:05).
                if state.lens != .client {
                    Button { Haptics.tap(); focused = false; talkOpen = true } label: {
                        HStack(spacing: 10) {
                            Image(systemName: "waveform").font(.mark(16, .bold))
                            Text(T("Mit Nello sprechen")).font(Typo.strong)
                        }
                        .foregroundStyle(Palette.keyGlyph).padding(.horizontal, 24).frame(minHeight: 48).background(Palette.action, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).padding(.top, 14)
                    Text(T("Sag es in einem Satz. Ich frage nach, bevor etwas rausgeht.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 6)
                }
            }
            .multilineTextAlignment(.center)
            NelloSees { send($0) }
            VStack(spacing: 8) {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 2), spacing: 8) {
                    ForEach(ideas + doing) { idea in
                        Button { pick(idea) } label: {
                            VStack(alignment: .leading, spacing: 14) {
                                Image(systemName: idea.icon).font(.mark(18, .medium)).foregroundStyle(Palette.ink).frame(height: 22)
                                Text(idea.title).font(.pt(15, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).lineLimit(2, reservesSpace: false)
                            }
                            .padding(16).frame(maxWidth: .infinity, minHeight: 92, alignment: .topLeading)
                            .cardGround(22).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                if isLead {
                    // Umzug gleich hier: alte App, Excel oder Fotos (Stefan, 15.12.2026).
                    Button { Haptics.tap(); moving = Move(files: []) } label: {
                        HStack(spacing: 14) {
                            Image(systemName: "shippingbox").font(.mark(18, .medium)).foregroundStyle(Palette.ink).frame(width: 24)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(T("Umzug aus anderer App")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                Text(T("Fotos, PDF oder Excel schicken, ich trage alles ein")).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .cardGround(22).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
        .padding(.bottom, 6)
    }

    private var followUps: some View {
        let asked = Set(messages.filter { $0.role == "user" }.map(\.text))
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(ideas.filter { !asked.contains($0.text) }) { idea in
                    Button { pick(idea) } label: {
                        Text(idea.title).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 15).frame(minHeight: 38)
                            .background(Palette.surface, in: Capsule()).overlay { Capsule().strokeBorder(Palette.edge, lineWidth: 0.8) }
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
        .scrollClipDisabled()
    }

    /// Klein unter der letzten Nachricht, nur solange Nello denkt; danach ist sie weg (Stefan, 26.12.2026, 10:51).
    private var presence: some View {
        HStack(spacing: 14) {
            AvenIris(size: 30, count: 220, mood: .thinking, morphs: false)
            ShimmerText(text: T("Nello denkt …"))
        }
        .frame(height: 40)
        .accessibilityElement(children: .combine)
    }

    private func pendingCard(_ p: Pending) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(T("Soll ich das tun?")).font(Typo.section).tracking(-0.4).foregroundStyle(Palette.ink)
            ForEach(Array(p.steps.enumerated()), id: \.offset) { i, s in
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text(verbatim: "\(i + 1)").font(.fixed(14, .semibold)).foregroundStyle(Palette.ink).frame(width: 26, height: 26).background(Palette.ink.opacity(0.06), in: Circle())
                    VStack(alignment: .leading, spacing: 4) {
                        Text(s.label).font(.pt(16, .semibold)).foregroundStyle(Palette.ink)
                        ForEach(s.warnings, id: \.self) { w in Text(w).font(Typo.small).foregroundStyle(Color(light: 0xA8590B, dark: 0xF2BD7C)) }
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
            // Ja, Nein oder Anders: drei gleich breite Tasten; dasselbe geht gesprochen oder getippt (Stefan, 30.12.2026, 22:05).
            HStack(spacing: 8) {
                Button { confirm(p, ok: false) } label: {
                    Text(T("Nein")).font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }.buttonStyle(PressStyle())
                Button { Haptics.tap(); input = ""; focused = true } label: {
                    Text(T("Anders")).font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }.buttonStyle(PressStyle()).accessibilityHint(T("Sag oder schreib, was anders sein soll."))
                Button { confirm(p, ok: true) } label: {
                    Text(p.steps.contains { !$0.warnings.isEmpty } ? T("Ja, trotzdem") : T("Ja"))
                        .font(Typo.strong).lineLimit(1).minimumScaleFactor(0.85).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
                }.buttonStyle(PressStyle())
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26)
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }

    // MARK: Eingabe

    private var composer: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !messages.isEmpty && !thinking && pending == nil && !focused && !canSend { followUps.transition(.opacity) }
            if let left, left <= 5 {
                Text(left == 0 ? T("Für heute sind alle Fragen aufgebraucht.") : T("Heute noch %d Fragen frei", left))
                    .font(Typo.small).foregroundStyle(Palette.soft).padding(.horizontal, 8)
            }
            if state.lens != .client, focused || via != nil || messages.isEmpty { KiSwitch(via: $via) }
            VStack(alignment: .leading, spacing: 10) {
                if !images.isEmpty {
                    if isLead {
                        Button { takeOver() } label: {
                            Label(T("Daten daraus übernehmen"), systemImage: "square.and.arrow.down.fill").font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph)
                                .padding(.horizontal, 16).frame(minHeight: 42).background(Palette.smallKey, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).padding(.top, 4).padding(.leading, 2)
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(images) { a in
                            preview(a)
                                .overlay(alignment: .topTrailing) {
                                    Button { withAnimation(.schifta) { images.removeAll { $0.id == a.id } } } label: {
                                        Image(systemName: "xmark.circle.fill").font(.mark(20, .regular)).foregroundStyle(.white, .black.opacity(0.6))
                                    }
                                    .offset(x: 6, y: -6).accessibilityLabel(T("Anhang entfernen"))
                                }
                        }
                    }
                    .padding(.top, 6).padding(.trailing, 8)
                    }
                    .scrollClipDisabled()
                }
                HStack(alignment: .bottom, spacing: 8) {
                    // Auftraggeber fragen nur: keine Anhänge, die niemand liest.
                    if state.lens != .client {
                    Menu {
                        Button { choosingPhotos = true } label: { Label(T("Fotos"), systemImage: "photo.on.rectangle") }
                        Button { choosingFile = true } label: { Label(T("Datei (PDF, Excel, CSV)"), systemImage: "doc") }
                        if isLead { Button { moving = Move(files: []) } label: { Label(T("Umzug aus anderer App"), systemImage: "shippingbox") } }
                    } label: {
                        Image(systemName: "plus").font(.mark(16, .bold)).foregroundStyle(Palette.ink)
                            .frame(width: 42, height: 42).background(Palette.ink.opacity(0.07), in: Circle())
                    }
                    .disabled(images.count >= Self.most || thinking)
                    .accessibilityLabel(T("Foto oder Datei anhängen"))
                    }
                    TextField(KiBrand.of(via).map { T("Frag %@ …", $0.name) } ?? T("Frag Nello …"), text: $input, axis: .vertical).lineLimit(1...5).focused($focused)
                        .font(.pt(18, .medium)).frame(minHeight: 42).padding(.leading, state.lens == .client ? 12 : 0)
                    Button { if thinking { stop() } else if canSend { send(input) } else if state.lens == .client { focused = true } else { focused = false; talkOpen = true } } label: {
                        Image(systemName: thinking ? "stop.fill" : canSend || state.lens == .client ? "arrow.up" : "waveform")
                            .font(.mark(15, .heavy)).foregroundStyle(canSend || thinking ? Palette.sendGlyph : Palette.ink)
                            .contentTransition(.symbolEffect(.replace))
                            .frame(width: 42, height: 42)
                            .background(canSend || thinking ? Palette.send : Palette.ink.opacity(0.07), in: Circle())
                            .animation(.schifta, value: canSend || thinking)
                    }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(thinking ? T("Anhalten") : canSend || state.lens == .client ? T("Senden") : T("Mit Nello sprechen"))
                }
            }
            .padding(6)
            .modifier(GlassSurface(shape: RoundedRectangle(cornerRadius: 27, style: .continuous)))
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 8)
        .background {
            LinearGradient(colors: [Palette.paper.opacity(0), Palette.paper.opacity(0.92)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
        }
        .animation(.schifta, value: focused)
    }

    // MARK: Nachrichten

    private func bubble(_ m: Msg) -> some View {
        let mine = m.role == "user"
        return HStack {
            if mine { Spacer(minLength: 40) }
            VStack(alignment: .leading, spacing: 10) {
                if let e = m.done {
                    Button { Haptics.tap(); proof = e } label: { KiRow(entry: e).padding(6).cardGround(22) }.buttonStyle(PressStyle())
                }
                if let v = m.via, let b = KiBrand.of(v) {
                    HStack(spacing: 6) { Image(b.image).renderingMode(.template).resizable().scaledToFit().frame(width: 14, height: 14); Text(T("An %@", b.name)).font(.pt(14, .semibold)) }.opacity(0.85)
                }
                if m.photos > 0 {
                    Label(m.photos == 1 ? T("1 Anhang") : T("%d Anhänge", m.photos), systemImage: "paperclip").font(Typo.small)
                }
                if !m.text.isEmpty {
                    if mine { Text(m.text).font(.pt(17, .semibold)).textMenu(m.text) { input = m.text; focused = true } }
                    else {
                        let words = m.show == nil ? m.text : (m.intro ?? m.text)
                        if !words.isEmpty { NelloAnswerText(words, live: m.id == fresh).textMenu(words) }
                    }
                }
                if let c = m.show {
                    // Wochenplan und Absage sind Karten mit eigenen Tasten: ihr neuer Stand bleibt an der Nachricht.
                    if c.kind == "weekplan", let p = c.plan {
                        NelloWeekPlanCard(plan: p, change: { next in setShow(m.id) { $0.plan = next } }, tell: { focused = true }).padding(.top, 2)
                    } else if c.kind == "cancel", let k = c.cancel {
                        NelloCancelCard(cancel: k) { next in setShow(m.id) { $0.cancel = next } }.padding(.top, 2)
                    } else { NelloCard(show: c).padding(.top, 2) }
                }
                if let need = m.plan, sellsHere, m.id == messages.last(where: { $0.plan != nil })?.id, !Self.covers(plan, need) {
                    PlanChatCards(need: need) { got in goOn(after: m, got) }.padding(.top, 6)
                }
                if let w = m.shift, w.day == Fmt.dayKey(Date()), m.id == messages.last(where: { $0.shift != nil })?.id {
                    NelloShiftCard(wish: w) { dismiss() }.padding(.top, 4)
                }
                if let steps = m.saw, !steps.isEmpty { NelloLooked(steps: steps) }
                if !mine, m.done == nil, m.retry == nil, m.plan == nil, m.shift == nil, m.show?.plan == nil, m.show?.cancel == nil, m.id == messages.last?.id, !thinking, pending == nil, let q = messages.dropLast().last, q.role == "user" {
                    NelloAnswerBar(question: q.text, answer: m.text, again: q.photos == 0 ? { send(q.text) } : nil)
                }
                if let q = m.retry {
                    Button { send(q) } label: {
                        Label(T("Nochmal versuchen"), systemImage: "arrow.clockwise").font(Typo.strong).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).padding(.vertical, 9).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(thinking)
                }
            }
            .foregroundStyle(mine ? Palette.startGlyph : Palette.ink)
            // Aven spricht frei auf der Seite, nur eigene Fragen sitzen in einer Blase.
            .padding(.horizontal, mine ? 18 : 0).padding(.vertical, mine ? 12 : 0)
            .background { if mine { UnevenRoundedRectangle(topLeadingRadius: 22, bottomLeadingRadius: 22, bottomTrailingRadius: 7, topTrailingRadius: 22, style: .continuous).fill(Palette.calm) } }
            if !mine { Spacer(minLength: 0) }
        }
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }

    private func say(_ text: String, retry: String? = nil, show: NelloShow? = nil, intro: String? = nil, saw: [String]? = nil, plan: String? = nil, shift: ShiftWish? = nil) {
        let m = Msg(role: "assistant", text: text, retry: retry, show: show, intro: intro, saw: saw, plan: plan, shift: shift)
        fresh = m.id
        withAnimation(.schifta) { messages.append(m) }
        if retry == nil { Haptics.tick(0.6) } else { Haptics.notify(.warning) }
        talking = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.4) { talking = false }
    }

    /// Neuer Stand einer Karte an ihrer Nachricht (Wochenplan geändert oder freigegeben, Absage erledigt).
    private func setShow(_ id: UUID, _ change: (inout NelloShow) -> Void) {
        guard let i = messages.firstIndex(where: { $0.id == id }), var s = messages[i].show else { return }
        change(&s)
        withAnimation(.schifta) { messages[i].show = s }
    }

    /// Der Wochenplan, der im Gespräch noch auf die Freigabe wartet: ein neuer Satz kann ihn nachbessern.
    private var openPlan: (id: UUID, plan: NelloPlan)? {
        guard let m = messages.last(where: { $0.show?.plan != nil }), let p = m.show?.plan, p.isDraft else { return nil }
        return (m.id, p)
    }

    /// „Freigeben" getippt oder gesagt: zählt wie die Taste auf der Karte.
    private func release(_ open: (id: UUID, plan: NelloPlan)) {
        thinking = true
        Task {
            do {
                let r = try await NelloPlanRun.release(open.plan, state)
                thinking = false
                setShow(open.id) { $0.plan = r.plan }
                say(r.skipped.isEmpty ? (r.created == 1 ? T("1 Einsatz eingetragen. Das Team weiß Bescheid.") : T("%d Einsätze eingetragen. Das Team weiß Bescheid.", r.created)) : T("Nicht eingetragen:") + "\n" + r.skipped.joined(separator: "\n"))
                Haptics.notify(r.skipped.isEmpty ? .success : .warning)
            } catch {
                thinking = false
                say(state.handle(error))
                Haptics.notify(.error)
            }
        }
    }

    private func reset() {
        job?.cancel()
        withAnimation(.schifta) { messages = []; pending = nil; thinking = false; images = [] }
    }

    private func stop() {
        job?.cancel()
        thinking = false
        say(T("Angehalten."))
    }

    private func addPhotos(_ items: [PhotosPickerItem]) async {
        for item in items where images.count < Self.most {
            guard let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75),
                  let comma = url.firstIndex(of: ","), let ui = UIImage(data: data) else {
                state.notice = T("Das Foto konnte nicht gelesen werden.")
                continue
            }
            let thumb = await ui.byPreparingThumbnail(ofSize: CGSize(width: 180, height: 180 * ui.size.height / max(1, ui.size.width))) ?? ui
            withAnimation(.schifta) { images.append(Attachment(image: thumb, name: T("Foto"), mediaType: "image/jpeg", base64: String(url[url.index(after: comma)...]), url: Self.keep(data, "jpg"))) }
        }
        picks = []
    }

    private static let most = 10
    private static var fileTypes: [UTType] {
        [.pdf, .image, .commaSeparatedText, .tabSeparatedText, .plainText, UTType("org.openxmlformats.spreadsheetml.sheet"), UTType("com.apple.ical.ics")].compactMap { $0 }
    }

    /// In den Zwischenspeicher legen: Zugriffe auf gewählte Dateien gelten nur kurz.
    private static func keep(_ data: Data, _ ext: String, name: String? = nil) -> URL? {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("aven-" + UUID().uuidString, isDirectory: true)
        let url = dir.appendingPathComponent(name ?? "foto.\(ext)")
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try data.write(to: url)
            return url
        } catch { return nil }
    }

    private func addFiles(_ urls: [URL]) {
        for u in urls where images.count < Self.most {
            let scoped = u.startAccessingSecurityScopedResource()
            defer { if scoped { u.stopAccessingSecurityScopedResource() } }
            guard let data = try? Data(contentsOf: u) else { state.notice = T("Die Datei konnte nicht gelesen werden."); continue }
            let type = UTType(filenameExtension: u.pathExtension)
            let name = u.lastPathComponent
            if type?.conforms(to: .image) == true, let d = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75), let comma = d.firstIndex(of: ",") {
                withAnimation(.schifta) { images.append(Attachment(image: UIImage(data: data), name: name, mediaType: "image/jpeg", base64: String(d[d.index(after: comma)...]), url: Self.keep(data, "", name: name))) }
                continue
            }
            guard data.count < 2_900_000 else { state.notice = T("„%@“ ist zu groß, höchstens 3 MB.", name); continue }
            let media = type?.conforms(to: .pdf) == true ? "application/pdf" : "text/plain"
            withAnimation(.schifta) { images.append(Attachment(name: name, mediaType: media, base64: data.base64EncodedString(), url: Self.keep(data, "", name: name))) }
        }
        Haptics.tap()
    }

    @ViewBuilder
    private func preview(_ a: Attachment) -> some View {
        if let image = a.image {
            Image(uiImage: image).resizable().scaledToFill().frame(width: 60, height: 60)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        } else {
            HStack(spacing: 8) {
                Image(systemName: a.mediaType == "application/pdf" ? "doc.richtext.fill" : "tablecells.fill").font(.mark(18, .bold)).foregroundStyle(Palette.live)
                Text(a.name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).truncationMode(.middle).frame(maxWidth: 150, alignment: .leading)
            }
            .padding(.horizontal, 14).frame(height: 60)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
    }

    /// Anhänge in die geprüfte Übernahme geben (nur Leitung).
    private func takeOver() {
        let urls = images.compactMap(\.url)
        guard !urls.isEmpty else { return }
        Haptics.tap()
        focused = false
        withAnimation(.schifta) { images = [] }
        moving = Move(files: urls)
    }

    private func loadStatus() async {
        if let s: Status = try? await state.api.get("api/ai/ask") { status = s }
    }

    // MARK: Fragen und Ausführen

    /// „Ja" oder „Nein" in den Sprachen der App; alles andere ist ein neuer Wunsch.
    static func yesNo(_ text: String) -> Bool? {
        let t = text.lowercased().trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        guard t.count <= 24 else { return nil }
        let yes = ["ja", "jep", "ja bitte", "ja mach", "ja mach das", "mach das", "mach es", "okay", "ok", "passt", "genau", "gerne", "ausführen", "bestätigen", "wirklich", "ja wirklich", "yes", "yeah", "sure", "do it", "tak", "dobrze", "да", "хорошо", "نعم", "po"]
        let no = ["nein", "ne", "nee", "nö", "stopp", "stop", "abbrechen", "lieber nicht", "nicht", "no", "nope", "cancel", "nie", "нет", "لا"]
        if yes.contains(t) { return true }
        if no.contains(t) { return false }
        return nil
    }

    // MARK: Tarif im Chat

    private var plan: String { state.company?.company?.tarif ?? status?.plan?.tarif ?? "free" }
    /// Buchen darf nur, wem die Firma gehört; im App Store nur, wenn es dort etwas zu kaufen gibt.
    private var sellsHere: Bool { state.company?.isOwner == true && isLead && shop.sells }
    static func covers(_ have: String, _ need: String) -> Bool { have == "ultra" || have == need }
    /// Sagt die Antwort „geht erst ab Plus", ohne dass der Server die Karte mitschickt? Nur dieser feste Wortlaut zählt.
    static func wall(_ answer: String, have: String) -> String? {
        guard have != "ultra", let hit = answer.range(of: #"(?i)\b(ab|from|od|с|nga|من)\b( dem| the)?( tarif| plan| planu| тарифа| planit)? ?(plus|ultra)\b"#, options: .regularExpression) else { return nil }
        let need = answer[hit].lowercased().hasSuffix("ultra") ? "ultra" : "team"
        return covers(have, need) ? nil : need
    }

    /// Gebucht: der Wunsch von eben läuft gleich weiter.
    private func goOn(after m: Msg, _ got: String) {
        let wish = messages.prefix { $0.id != m.id }.last { $0.role == "user" }
        say(T("%@ ist gebucht. Dein ganzes Team ist dabei.", TarifTag.word(got)))
        Task {
            await loadStatus()
            if let wish, wish.photos == 0 { try? await Task.sleep(for: .milliseconds(700)); send(wish.text, again: true) }
        }
    }

    private func send(_ raw: String, again: Bool = false) {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !thinking, !text.isEmpty || !images.isEmpty else { return }
        // Wartet eine Frage auf Antwort, zählt ein getipptes Ja oder Nein wie die Taste.
        if let p = pending, images.isEmpty, let ok = Self.yesNo(text) {
            input = ""
            withAnimation(.schifta) { messages.append(Msg(role: "user", text: text, photos: 0)) }
            confirm(p, ok: ok)
            return
        }
        // Die eigene Schicht: Karte zum Antippen, sofort und ohne Server.
        if images.isEmpty, state.lens != .client, let w = ShiftWish.read(text, state) {
            input = ""
            withAnimation(.schifta) { messages.append(Msg(role: "user", text: text)) }
            say(w.words(state), shift: w)
            return
        }
        // Ein offener Wochenplan: „Freigeben" oder „passt so" trägt ihn ein.
        if isLead, images.isEmpty, let open = openPlan, NelloPlanRun.means(text) {
            input = ""
            withAnimation(.schifta) { messages.append(Msg(role: "user", text: text)) }
            release(open)
            return
        }
        if let b = KiBrand.of(via), images.isEmpty { sendTo(b, text); return }
        if text.isEmpty { text = T("Was steht darin?") }
        let history = messages.filter { $0.retry == nil && !$0.text.isEmpty }.suffix(12).map { ["role": $0.role, "text": $0.text] }
        var body: [String: Any] = ["text": text, "history": history]
        // Die Leitung bekommt Wochenplan und Absage als Karte; in der Mitarbeitersicht plant niemand für andere, auch nicht mit Leitungsrechten.
        if isLead { body["plans"] = 1; if let open = openPlan { body["planId"] = open.plan.id } } else { body["lens"] = "worker" }
        // Höchstens drei je Frage; mehr Bilder sind für die Übernahme gedacht.
        let pictures = images.filter(\.readsAsDocument).prefix(3).map { ["mediaType": $0.mediaType, "data": $0.base64] }
        let tables = images.filter { !$0.readsAsDocument }.prefix(3).map { ["name": $0.name, "data": $0.base64] }
        if !pictures.isEmpty { body["images"] = Array(pictures) }
        if !tables.isEmpty { body["files"] = Array(tables) }
        let old = pending
        withAnimation(.schifta) {
            messages.removeAll { $0.retry == text }
            if !again, messages.last?.role != "user" || messages.last?.text != text {
                messages.append(Msg(role: "user", text: text, photos: images.count))
            }
            pending = nil
            images = []
        }
        input = ""
        thinking = true
        Haptics.firm()
        job = Task {
            // Neue Frage verwirft den offenen Vorschlag auch auf dem Server.
            if let old { _ = try? await state.api.raw("POST", "api/ai/ask", body: ["cancel": true, "pendingId": old.id]) }
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/ask", body: body, timeout: 120)
                if Task.isCancelled { return }
                let r = try JSONDecoder().decode(Reply.self, from: data)
                var answer = r.reply ?? r.error ?? T("Keine Antwort.")
                if r.mode == "regeln", r.show == nil, r.pendingId == nil, let local = await localAnswer(text) { answer = local }
                if Task.isCancelled { return }
                thinking = false
                // Derselbe Wochenplan, nachgebessert: die neue Karte löst die alte ab, oben bleibt nur ihr Satz stehen.
                if let id = r.show?.plan?.id, let old = messages.firstIndex(where: { $0.show?.plan?.id == id }) {
                    let was = messages[old]
                    withAnimation(.schifta) { messages[old] = Msg(role: was.role, text: was.intro ?? was.text) }
                }
                // Die Schritte schreibt der Server auf Deutsch.
                say(answer, show: r.show, intro: r.intro, saw: r.mode == "ki" && L10n.shared.localeIdentifier.hasPrefix("de") ? r.actions : nil, plan: r.upgrade ?? (r.pendingId == nil ? Self.wall(answer, have: plan) : nil))
                if let id = r.pendingId {
                    let steps = (r.pending ?? []).compactMap { p in p.label.map { Step(label: $0, warnings: p.warnings ?? [], tool: p.tool) } }
                    let plan = Pending(id: id, steps: steps)
                    // Was der Nutzer in „Nello und Sprachmodell" freigegeben hat, läuft ohne Nachfrage; mit Warnung fragt Nello immer.
                    if NelloFree.all(steps.map { ($0.tool, $0.warnings.isEmpty) }) {
                        say(T("Mache ich gleich, wie du es eingestellt hast."))
                        confirm(plan, ok: true)
                    } else {
                        withAnimation(.schifta) { pending = plan }
                    }
                }
                await loadStatus()
            } catch {
                if Task.isCancelled { return }
                let local = await localAnswer(text)
                if Task.isCancelled { return }
                thinking = false
                if let local { say(local) } else { say(state.handle(error), retry: text) }
            }
        }
    }

    /// Der Satz geht an die eigene KI. Was sie über den Konnektor einträgt, kommt beim Zurückkehren hierher zurück.
    private func sendTo(_ b: KiBrand, _ text: String) {
        withAnimation(.schifta) { messages.append(Msg(role: "user", text: text, via: b.key)) }
        input = ""; sentAt = Date(); focused = false
        Haptics.firm()
        let ask = T("Mit Stundello: %@", text)
        if !b.takesText { UIPasteboard.general.string = ask; state.notice = T("Kopiert. In %@ einfügen.", b.name) }
        Task { try? await Task.sleep(for: .milliseconds(b.takesText ? 350 : 900)); if let u = b.open(with: ask) { openURL(u) } }
    }

    private func backFromKi() {
        guard let since = sentAt else { return }
        let known = Set(messages.compactMap { $0.done?.id })
        let new = ki.entries.filter { ($0.at ?? .distantPast) > since && !known.contains($0.id) }.sorted { ($0.at ?? .distantPast) < ($1.at ?? .distantPast) }
        guard !new.isEmpty else { return }
        for e in new { withAnimation(.schifta) { messages.append(Msg(role: "assistant", text: "", done: e)) } }
        Haptics.notify(.success)
        Task { await state.refreshAll() }
    }

    private func confirm(_ p: Pending, ok: Bool) {
        withAnimation(.schifta) { pending = nil }
        guard ok else {
            say(T("Okay, nichts geändert."))
            Task { _ = try? await state.api.raw("POST", "api/ai/ask", body: ["cancel": true, "pendingId": p.id]) }
            return
        }
        thinking = true
        // Bewusst nicht abbrechbar über `job`: Was bestätigt ist, läuft zu Ende.
        Task {
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/ask", body: ["confirm": true, "pendingId": p.id], timeout: 120)
                let r = try JSONDecoder().decode(Reply.self, from: data)
                thinking = false
                say(r.reply ?? r.error ?? T("Erledigt."))
                Haptics.notify((r.failed ?? []).isEmpty ? .success : .warning)
            } catch APIError.transport {
                thinking = false
                say(T("Die Verbindung ist abgebrochen. Schau bitte kurz nach, ob es schon angelegt ist, bevor du es noch einmal versuchst."))
                Haptics.notify(.error)
            } catch {
                thinking = false
                say(state.handle(error))
                Haptics.notify(.error)
            }
            await state.refreshAll()
        }
    }

    // MARK: Antworten ohne Sprachmodell (nur echte App-Daten)

    private func localAnswer(_ question: String) async -> String? {
        // Auftraggeber: nur der Server weiß, was sie sehen dürfen.
        if state.lens == .client { return nil }
        let q = question.lowercased()
        let today = Fmt.dayKey(Date())
        let open = state.tasks.filter { $0.completedAt == nil && !$0.isComplete }

        func lines(_ tasks: [SchiftaTask]) -> String {
            let sorted = tasks.sorted { ($0.date ?? "") < ($1.date ?? "") }
            let shown = sorted.prefix(8).map { t in
                let day = Fmt.date(fromDayKey: t.date).map { Fmt.dayShort($0) }
                return "• " + [t.title ?? T("Aufgabe"), t.siteName, day].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
            }
            return shown.joined(separator: "\n") + (sorted.count > 8 ? "\n" + T("und %d weitere", sorted.count - 8) : "")
        }

        if q == T("Welche Aufgaben sind überfällig?").lowercased() || q.contains("überfällig") {
            let late = open.filter { ($0.date ?? today) < today }
            return late.isEmpty ? T("Nichts ist überfällig.") : T("%d überfällig:", late.count) + "\n" + lines(late)
        }
        if q == T("Was ist diese Woche offen?").lowercased() || (q.contains("woche") && q.contains("offen")) {
            let end = Calendar.current.dateInterval(of: .weekOfYear, for: Date()).map { Fmt.dayKey($0.end.addingTimeInterval(-60)) } ?? today
            let week = open.filter { ($0.date ?? today) <= end }
            return week.isEmpty ? T("Diese Woche ist nichts offen.") : T("%d offen bis Ende der Woche:", week.count) + "\n" + lines(week)
        }
        if isLead, q == T("Wer arbeitet heute wo?").lowercased() || (q.hasPrefix("wer arbeitet") && q.contains("heute")) {
            guard let o: AdminOverview = try? await state.api.get("api/admin/overview") else { return nil }
            let rows = (o.members?.items ?? []).compactMap { m -> String? in
                let first = m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName
                let plan = (m.todayPlan?.items ?? []).map { p in
                    [[p.startTime, p.endTime].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "–"), p.label ?? p.title ?? ""].filter { !$0.isEmpty }.joined(separator: " ")
                }
                var parts = plan
                if let a = m.active { parts.append(T("gerade aktiv") + ((a.label ?? "").isEmpty ? "" : ": " + (a.label ?? ""))) }
                return parts.isEmpty ? nil : "• \(first): " + parts.joined(separator: ", ")
            }
            return rows.isEmpty ? T("Heute ist niemand eingeplant.") : T("Heute:") + "\n" + rows.joined(separator: "\n")
        }
        if !isLead {
            if q == T("Wann ist meine nächste Schicht?").lowercased() || q.contains("nächste schicht") {
                guard let e = state.nextShiftEntries.first, let d = Fmt.date(fromDayKey: e.date) else { return T("Im Plan steht gerade keine weitere Schicht für dich.") }
                return [Fmt.dayLong(d), T("%@ Uhr", e.timeRange), e.label ?? e.title ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
            }
            if q == T("Was muss ich heute erledigen?").lowercased() {
                let due = open.filter { ($0.date ?? today) <= today }
                return due.isEmpty ? T("Heute ist alles erledigt.") : T("%d offen:", due.count) + "\n" + lines(due)
            }
            if q == T("Wie viele Stunden habe ich diesen Monat?").lowercased() {
                let ms = state.shifts.filter { $0.startDate.map { Calendar.current.isDate($0, equalTo: Date(), toGranularity: .month) } ?? false }.reduce(0.0) { $0 + $1.netMs() }
                return T("Diesen Monat sind es bisher %@.", Fmt.duration(ms: ms))
            }
        }
        return nil
    }

    // MARK: Verlauf auf dem Gerät (je Konto, höchstens 40 Nachrichten)

    private enum History {
        static func key(_ email: String?) -> String? { email.map { "schifta.aven." + $0.lowercased() } }
        static func load(_ email: String?) -> [Msg] {
            guard let k = key(email), let d = UserDefaults.standard.data(forKey: k) else { return [] }
            return (try? JSONDecoder().decode([Msg].self, from: d)) ?? []
        }
        static func save(_ list: [Msg], _ email: String?) {
            guard let k = key(email) else { return }
            if list.isEmpty { UserDefaults.standard.removeObject(forKey: k); return }
            if let d = try? JSONEncoder().encode(Array(list.suffix(40))) { UserDefaults.standard.set(d, forKey: k) }
        }
    }
}

/// Iris, deren Punkte in gut einer halben Sekunde zusammenfliegen.
private struct EntranceIris: View {
    let size: CGFloat
    @State private var start = Date()
    var body: some View {
        TimelineView(.animation) { c in
            AvenIris(size: size, count: 620, mood: .idle, morphs: false, progress: min(1, max(0.02, c.date.timeIntervalSince(start) / 0.68)))
        }
        .onAppear { start = Date() }
    }
}

/// Text, der sich Wort für Wort aufbaut. Der Platz steht von Anfang an fest, nichts springt.
struct RevealText: View {
    let text: AttributedString
    let live: Bool
    @State private var shown = 0
    @State private var done = false
    @Environment(\.accessibilityReduceMotion) private var calm

    private var now: AttributedString {
        guard live, !done, !calm else { return text }
        var t = text
        let n = min(shown, t.characters.count)
        let from = t.index(t.startIndex, offsetByCharacters: n)
        t[from..<t.endIndex].swiftUI.foregroundColor = .clear
        return t
    }

    var body: some View {
        Text(now)
            .accessibilityLabel(Text(text))
            .task {
                guard live, !done, !calm else { return }
                let total = text.characters.count
                let frames = max(6, Int(min(1.5, 0.2 + Double(total) * 0.011) * 30))
                for f in 1...frames {
                    if Task.isCancelled { break }
                    shown = total * f / frames
                    if f % 4 == 0 { Haptics.tick(0.26) }
                    try? await Task.sleep(nanoseconds: 33_000_000)
                }
                done = true
            }
    }
}

/// Ruhiger Schein, der durch den Text läuft, solange Aven denkt.
struct ShimmerText: View {
    let text: String
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        let base = Text(text).font(.pt(17, .semibold))
        base.foregroundStyle(Palette.faint)
            .overlay {
                TimelineView(.animation(paused: calm)) { c in
                    let t = c.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.5) / 1.5
                    LinearGradient(stops: [.init(color: .clear, location: max(0, t * 1.5 - 0.5)), .init(color: Palette.ink, location: min(1, max(0, t * 1.5 - 0.25))), .init(color: .clear, location: min(1, t * 1.5))], startPoint: .leading, endPoint: .trailing)
                }
                .mask { base }
            }
            .accessibilityLabel(text)
    }
}

/// Liquid Glass ab iOS 26, davor feines Material.
/// Eingabe und Vorschläge sind dasselbe Glas (Stefan, 26.12.2026, 11:09); die Vorschläge tragen zusätzlich einen Hauch Farbe.
struct GlassSurface<S: Shape>: ViewModifier {
    let shape: S
    var tint: Color? = nil
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) { content.glassEffect(tint.map { .regular.tint($0) } ?? .regular, in: shape) }
        else { content.background(.ultraThinMaterial, in: shape).overlay(shape.stroke(Palette.ink.opacity(0.08), lineWidth: 1)) }
    }
}
