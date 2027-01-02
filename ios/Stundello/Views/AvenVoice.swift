import AVFoundation
import Speech
import SwiftUI

/// Mit Aven sprechen (Stefan, 15.12.2026): freihändiges Gespräch in Plus und Ultra.
/// Zuhören, verstehen, antworten, weiter zuhören. Was Aven ändern will, liest sie vor;
/// erst ein klares „Ja" oder der Tipp auf die Taste macht es. Erkennung und Stimme sind
/// die des iPhones, es wird keine Aufnahme gespeichert. Gleicher Ablauf wie `AvenVoice.tsx`.
@MainActor
final class VoiceTalk: NSObject, ObservableObject {
    enum Phase { case listen, think, speak, pause, locked, error }
    struct Step: Identifiable, Equatable { let id = UUID(); let label: String; let warnings: [String] }

    @Published var phase: Phase = .think
    @Published var heard = ""
    /// Der zuletzt gesagte Satz: bleibt stehen, damit man die markierten Angaben noch antippen und ändern kann.
    @Published var spoken = ""
    @Published var said = ""
    @Published var level: Double = 0
    @Published var steps: [Step] = []
    /// „Ich starte jetzt hier in der Praxis": die Schicht-Karte zum Antippen (`NelloShift`).
    @Published var wish: ShiftWish?
    /// „Schicht starten" und das Objekt steht fest: das Gespräch schließt sich, „Heute" drückt die Start-Taste (`VoiceStart.swift`).
    @Published var startNow: VoiceStart?

    private weak var state: AppState?
    private let engine = AVAudioEngine()
    private let voice = AVSpeechSynthesizer()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var quiet: Task<Void, Never>?
    private var log: [[String: String]] = []
    private var pendingId: String?
    private var turn = 0
    private var empty = 0
    private var tapped = false
    private var alive = false

    private struct Reply: Decodable {
        struct P: Decodable { var label: String?; var warnings: [String]? }
        var reply: String?
        var error: String?
        var pendingId: String?
        var pending: [P]?
    }
    private struct Status: Decodable { struct Plan: Decodable { var tarif: String? }; var plan: Plan? }

    private static let yes = ["ja", "jo", "jep", "okay", "ok", "passt", "genau", "gerne", "mach das", "mach es", "ausführen", "bestätigen", "yes", "yeah", "sure", "do it", "tak", "dobrze", "да", "хорошо"]
    private static let no = ["nein", "nee", "nö", "stop", "stopp", "abbrechen", "lass das", "doch nicht", "no", "cancel", "nie", "нет", "отмена"]
    private static func starts(_ text: String, _ words: [String]) -> Bool {
        let t = text.lowercased()
        return words.contains { t == $0 || t.hasPrefix($0 + " ") || t.hasPrefix($0 + ",") || t.hasPrefix($0 + ".") }
    }

    func start(_ state: AppState) async {
        self.state = state
        alive = true
        voice.delegate = self
        if let s: Status = try? await state.api.get("api/ai/ask"), (s.plan?.tarif ?? "free") == "free" { phase = .locked; return }
        let speech = await Self.askSpeech()
        let mic = await AVAudioApplication.requestRecordPermission()
        guard alive else { return }
        guard speech == .authorized, mic else {
            said = T("Erlaube Mikrofon und Spracherkennung in den iPhone-Einstellungen.")
            phase = .error
            return
        }
        recognizer = SFSpeechRecognizer(locale: Locale(identifier: L10n.shared.localeIdentifier))
        listen()
    }

    func end() {
        alive = false
        turn += 1
        hush()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    func tap() {
        switch phase {
        case .listen: hush(); phase = .pause
        case .speak, .pause: Haptics.tap(); listen()
        default: break
        }
    }

    private func hush() {
        quiet?.cancel()
        task?.cancel(); task = nil
        request?.endAudio(); request = nil
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        if engine.isRunning { engine.stop() }
        if voice.isSpeaking { voice.stopSpeaking(at: .immediate) }
        level = 0
    }

    private func listen() {
        guard alive else { return }
        // Erst den Zustand setzen: ein abgebrochener Satz darf nicht noch einmal zuhören lassen.
        phase = .listen
        hush()
        heard = ""
        guard let recognizer, recognizer.isAvailable else {
            said = T("Die Spracherkennung ist gerade nicht erreichbar.")
            phase = .error
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            // Namen aus Team und Objekten helfen der Erkennung.
            req.contextualStrings = (state?.sites.map(\.name) ?? []) + (state?.company?.members?.items.map(\.displayName) ?? []) + ["Nello", "Stundello"]
            request = req
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { throw NSError(domain: "voice", code: 1) }
            Self.tap(input, format, req) { [weak self] power in
                Task { @MainActor [weak self] in
                    guard let self, self.phase == .listen else { return }
                    self.level += (power - self.level) * (power > self.level ? 0.5 : 0.18)
                }
            }
            tapped = true
            engine.prepare()
            try engine.start()
            task = Self.run(recognizer, req) { [weak self] text, failed in
                Task { @MainActor [weak self] in self?.got(text, failed: failed, from: req) }
            }
        } catch {
            hush()
            said = T("Das Mikrofon ist gerade nicht frei.")
            phase = .error
        }
    }

    private func got(_ text: String?, failed: Bool, from req: SFSpeechAudioBufferRecognitionRequest) {
        guard phase == .listen, request === req else { return }
        if let text, !text.isEmpty {
            heard = text
            // Eine kurze Sprechpause heißt: fertig gesagt.
            quiet?.cancel()
            quiet = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 1_250_000_000)
                guard !Task.isCancelled else { return }
                self?.done()
            }
        } else if failed { done() }
    }

    private func done() {
        guard phase == .listen else { return }
        let text = heard.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.isEmpty {
            empty += 1
            if empty < 3 { listen() } else { hush(); phase = .pause }
            return
        }
        empty = 0
        spoken = text
        phase = .think
        hush()
        Haptics.tap()
        Task { await answer(text) }
    }

    /// Eine Angabe wurde von Hand geändert: der alte Vorschlag fällt weg, Nello bekommt den neuen Satz.
    func revise(_ text: String) {
        guard alive, !text.isEmpty else { return }
        hush()
        heard = ""; spoken = text; said = ""
        phase = .think
        if let id = pendingId {
            pendingId = nil
            withAnimation(.schifta) { steps = [] }
            Task { _ = await post(["cancel": true, "pendingId": id]) }
        }
        Task { await answer(text) }
    }
    /// Solange jemand eine Angabe auswählt, hört und spricht niemand dazwischen.
    func hold() { if phase == .listen || phase == .speak { hush(); phase = .pause } }

    /// „Im Chat weiter": das Gespräch endet, ein offener Vorschlag fällt weg, der Satz geht mit in den Chat.
    func handOver() -> String {
        let text = (heard.isEmpty ? spoken : heard).trimmingCharacters(in: .whitespacesAndNewlines)
        hush()
        if let id = pendingId {
            pendingId = nil
            steps = []
            Task { _ = await post(["cancel": true, "pendingId": id]) }
        }
        return text
    }

    /// Antwort auf „Welche?", getippt oder gesagt: das Objekt steht fest, „Heute" übernimmt den Start.
    func chose(_ site: String) {
        guard alive, let state, var w = wish, w.kind == .start else { return }
        w.site = site
        withAnimation(.schifta) { wish = w }
        hush()
        speak(w.words(state))
        if state.activeShift == nil { startNow = VoiceStart.make(site, state, day: w.day) }
    }

    #if DEBUG
    /// Prüfstand: leer = Nello hört zu (groß in der Mitte), „Schicht starten" = die Frage „Welche?", sonst der Satz mit Vorschlag.
    func show(_ text: String, step: Step?) {
        alive = true
        if text.isEmpty { phase = .listen; level = 0.35; return }
        spoken = text
        if text == "Schicht starten" { wish = ShiftWish(kind: .start, site: nil, day: Fmt.dayKey(Date())); said = T("Gern. In welchem Objekt bist du?"); phase = .pause; return }
        said = T("So würde ich es planen."); steps = step.map { [$0] } ?? []; phase = .pause
    }
    #endif

    func settle(_ ok: Bool) {
        guard let id = pendingId else { return }
        phase = .think
        hush()
        pendingId = nil
        withAnimation(.schifta) { steps = [] }
        turn += 1
        let mine = turn
        Task {
            let r = await post([ok ? "confirm" : "cancel": true, "pendingId": id])
            if ok { await state?.refreshAll() }
            guard alive, mine == turn else { return }
            if ok { Haptics.notify(.success) }
            speak(ok ? (r?.reply ?? r?.error ?? T("Das hat nicht geklappt.")) : T("Okay, ich habe nichts geändert."))
        }
    }

    private func answer(_ text: String) async {
        if let id = pendingId {
            if Self.starts(text, Self.yes) { return settle(true) }
            if Self.starts(text, Self.no) { return settle(false) }
            pendingId = nil
            withAnimation(.schifta) { steps = [] }
            Task { _ = await post(["cancel": true, "pendingId": id]) }
        }
        // Nello hat „Welche?" gefragt und jetzt fällt der Name eines Objekts: das bleibt auf dem Gerät und geht an kein Modell.
        if let w = wish, w.kind == .start, w.site == nil, let state, state.activeShift == nil, let site = VoiceStart.named(text, state, day: w.day) {
            log.append(["role": "user", "text": text])
            chose(site)
            return
        }
        // Die eigene Schicht bleibt auf dem Gerät: Karte zeigen, auslösen muss der Mensch selbst.
        let shift = state.flatMap { ShiftWish.read(text, $0) }
        withAnimation(.schifta) { wish = shift }
        if let shift, let state {
            log.append(["role": "user", "text": text])
            speak(shift.words(state))
            // Objekt eindeutig und keine Schicht läuft: „Heute" löst den Start aus, mit denselben Sperren wie die Taste.
            if shift.kind == .start, state.activeShift == nil, let site = shift.site { startNow = VoiceStart.make(site, state, day: shift.day) }
            return
        }
        turn += 1
        let mine = turn
        let history = Array(log.suffix(12))
        log.append(["role": "user", "text": text])
        let r = await post(["text": text, "history": history, "voice": true])
        guard alive, mine == turn else { return }
        var out = r?.reply ?? r?.error ?? T("Ich habe gerade keine Verbindung.")
        if let id = r?.pendingId, let list = r?.pending, !list.isEmpty {
            pendingId = id
            let s = list.map { Step(label: $0.label ?? "", warnings: $0.warnings ?? []) }
            withAnimation(.schifta) { steps = s }
            let read = s.map { ([String($0.label.split(separator: ":", maxSplits: 1).last ?? "")] + $0.warnings).joined(separator: ". ") }.joined(separator: ". ")
            out = [out, read, T("Soll ich das machen?")].joined(separator: " ")
        }
        speak(out)
    }

    private func post(_ body: [String: Any]) async -> Reply? {
        guard let state else { return nil }
        do {
            let (data, _) = try await state.api.raw("POST", "api/ai/ask", body: body, timeout: 90)
            return try JSONDecoder().decode(Reply.self, from: data)
        } catch { return Reply(reply: nil, error: error.localizedDescription) }
    }

    private func speak(_ text: String) {
        guard alive else { return }
        said = text
        log.append(["role": "assistant", "text": text])
        phase = .speak
        let clean = text.replacingOccurrences(of: "[*_#`•]", with: "", options: .regularExpression)
            .replacingOccurrences(of: "(\\d{1,2}:\\d{2})\\s*[–-]\\s*(\\d{1,2}:\\d{2})", with: "$1 bis $2", options: .regularExpression)
            .replacingOccurrences(of: "\n", with: ". ")
        let u = AVSpeechUtterance(string: clean)
        let code = L10n.shared.localeIdentifier.replacingOccurrences(of: "_", with: "-")
        let base = String(code.prefix(2))
        // Die natürlichste Stimme, die das iPhone für die Sprache geladen hat.
        u.voice = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(base) }.max { $0.quality.rawValue < $1.quality.rawValue } ?? AVSpeechSynthesisVoice(language: code)
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 1.04
        voice.speak(u)
    }

    // Diese Rückrufe kommen von fremden Threads: bewusst außerhalb des Hauptstrangs.
    nonisolated static func askSpeech() async -> SFSpeechRecognizerAuthorizationStatus {
        await withCheckedContinuation { c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) } }
    }
    nonisolated static func tap(_ input: AVAudioInputNode, _ format: AVAudioFormat, _ req: SFSpeechAudioBufferRecognitionRequest, _ level: @escaping @Sendable (Double) -> Void) {
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            req.append(buffer)
            level(loudness(buffer))
        }
    }
    nonisolated private static func run(_ r: SFSpeechRecognizer, _ req: SFSpeechAudioBufferRecognitionRequest, _ got: @escaping @Sendable (String?, Bool) -> Void) -> SFSpeechRecognitionTask {
        r.recognitionTask(with: req) { result, error in got(result?.bestTranscription.formattedString, error != nil) }
    }

    nonisolated private static func loudness(_ b: AVAudioPCMBuffer) -> Double {
        guard let d = b.floatChannelData?[0], b.frameLength > 0 else { return 0 }
        var sum: Float = 0
        for i in 0..<Int(b.frameLength) { sum += d[i] * d[i] }
        let db = 20 * log10(max(1e-5, (sum / Float(b.frameLength)).squareRoot()))
        return Double(max(0, min(1, (db + 50) / 38)))
    }
}

extension VoiceTalk: AVSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in if self.phase == .speak { self.listen() } }
    }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange, utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.level = 0.75
            try? await Task.sleep(nanoseconds: 140_000_000)
            if self.phase == .speak { self.level = 0.25 }
        }
    }
}

/// Gesprächs-Bild (Stefan, 01.01.2027, 13:52, nach dem Bild der KI-Seite; ausgebaut 02.01.2027, Punkt 31): Nello steht groß in der Mitte,
/// man spricht frei. Sobald er etwas erkennt, wandert er nach oben links und der Satz erscheint groß, mit markierten Angaben: Personen mit
/// ihrem runden Bild, Tag, Zeit und Ort farbig. Ein Tipp auf eine Angabe ändert sie. Unten „Freigeben" (führt den Vorschlag aus) und
/// „Im Chat weiter"; ein Tipp auf die Welle unterbricht oder hört weiter zu.
struct AvenVoiceView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @StateObject private var talk = VoiceTalk()
    /// Nur für den Prüfstand: ein fertiger Satz. Leer: Nello hört zu.
    var sample: String? = nil
    /// „Im Chat weiter": wer das Gespräch geöffnet hat, bekommt den Satz. Ohne Angabe öffnet sich Nellos Chat damit.
    var toChat: ((String) -> Void)? = nil
    @State private var picked: SpokenMark?
    @State private var editing: Edit?
    private struct Edit: Identifiable { let id = UUID(); let text: String }

    private var status: String {
        switch talk.phase {
        case .listen: return T("Ich höre zu")
        case .think: return T("Einen Moment")
        case .speak: return T("Nello spricht")
        case .pause: return T("Pausiert")
        case .locked, .error: return ""
        }
    }
    /// Was gerade gesagt wird, sonst der letzte Satz.
    private var sentence: String { talk.heard.isEmpty ? talk.spoken : talk.heard }
    private var people: [(name: String, email: String)] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" }.map { ($0.displayName, $0.email) } }
    private var marks: [SpokenMark] { SpokenRead.marks(sentence, people: people, sites: state.sites.map(\.name)) }
    /// Noch nichts gesagt: Nello groß in der Mitte. Danach sitzt er klein oben neben dem Stand.
    private var big: Bool { sentence.isEmpty && talk.wish == nil && talk.steps.isEmpty && talk.phase != .error && talk.phase != .locked }
    private var mood: AvenIris.Mood {
        switch talk.phase {
        case .listen: return .listening
        case .think: return .thinking
        case .speak: return .speaking
        default: return .idle
        }
    }
    /// Der Satz steht fest (niemand spricht, Nello hat geantwortet): jetzt gibt es unten die Tasten.
    private var settled: Bool { !sentence.isEmpty && talk.heard.isEmpty && talk.phase != .think && talk.phase != .locked }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                // Neben dem kleinen Nello; steht er groß in der Mitte, steht der Stand dort unter ihm.
                Text(big ? "" : status).font(.pt(17, .semibold)).foregroundStyle(Palette.soft).contentTransition(.opacity)
                    .padding(.leading, talk.phase == .locked || talk.phase == .error ? 0 : 54)
                Spacer()
                Button { dismiss() } label: { HeadDisc("xmark") }.buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
            }
            .frame(minHeight: 44).padding(.top, 14)
            if talk.phase == .locked {
                Spacer(minLength: 0)
                AvenIris(size: 110, mood: .idle).allowsHitTesting(false).frame(maxWidth: .infinity)
                locked
                Spacer(minLength: 0)
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        if sentence.isEmpty {
                            if talk.phase == .error {
                                Text(talk.said).font(.fixed(32, .semibold)).tracking(-1).foregroundStyle(Palette.faint).fixedSize(horizontal: false, vertical: true)
                            }
                        } else {
                            SpokenSentence(text: sentence, marks: marks, pick: { m in talk.hold(); picked = m }, edit: { talk.hold(); editing = Edit(text: sentence) })
                                .transition(.opacity.combined(with: .offset(y: 14)))
                            if !talk.said.isEmpty, talk.phase != .think, talk.heard.isEmpty {
                                Text(talk.said).font(.pt(18, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).transition(.opacity)
                            }
                        }
                        if talk.phase == .error {
                            Button { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } } label: {
                                Text(T("iPhone-Einstellungen öffnen")).font(Typo.strong).foregroundStyle(Palette.keyGlyph)
                                    .padding(.horizontal, 24).frame(minHeight: 48).background(Palette.key, in: Capsule())
                            }.buttonStyle(PressStyle())
                        }
                    }
                    .padding(.top, 26).padding(.bottom, 20).frame(maxWidth: .infinity, alignment: .leading)
                }
                .scrollBounceBehavior(.basedOnSize)
            }
            if let w = talk.wish, talk.phase != .locked {
                Group {
                    // Starten: Nello ordnet zu oder fragt „Welche?"; ausgelöst wird auf „Heute". Läuft schon eine Schicht, steht sie hier.
                    if w.kind == .start, state.activeShift == nil { VoiceStartCard(wish: w) { talk.chose($0) } }
                    else { NelloShiftCard(wish: w) { dismiss() } }
                }
                .id(w.kind.rawValue + (w.site ?? "")).transition(.move(edge: .bottom).combined(with: .opacity))
            }
            if !talk.steps.isEmpty { pending.transition(.move(edge: .bottom).combined(with: .opacity)) }
            if settled, talk.wish == nil { actions.padding(.top, 12).transition(.move(edge: .bottom).combined(with: .opacity)) }
            if talk.phase != .locked {
                Text(T("Stundello speichert keine Aufnahme.")).font(Typo.small).foregroundStyle(Palette.faint).frame(maxWidth: .infinity).padding(.top, 12)
                Button { talk.tap() } label: {
                    NelloWave(level: talk.phase == .listen || talk.phase == .speak ? talk.level : 0, busy: talk.phase == .think)
                        .frame(height: big ? 190 : 150)
                        .overlay {
                            if talk.phase == .pause {
                                Label(T("Weiterreden"), systemImage: "mic.fill").font(Typo.strong).foregroundStyle(Color(hex: 0x141414))
                                    .padding(.horizontal, 20).frame(height: 46).background(.white, in: Capsule()).padding(.top, 50).transition(.scale(scale: 0.8).combined(with: .opacity))
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain).padding(.horizontal, -Metrics.pagePadding)
                .accessibilityLabel(talk.phase == .pause ? T("Weiterreden") : talk.phase == .speak ? T("Tippe zum Unterbrechen") : status)
            }
        }
        .padding(.horizontal, Metrics.pagePadding)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        // Ein Nello für beide Lagen: groß in der Mitte, dann klein oben links. Er wandert, statt zu springen.
        .overlay { if talk.phase != .locked, talk.phase != .error { stage } }
        .ignoresSafeArea(edges: .bottom)
        .background { Palette.page.ignoresSafeArea() }
        .animation(.schifta, value: talk.phase)
        .animation(.spring(response: 0.62, dampingFraction: 0.84), value: big)
        .animation(.schifta, value: settled)
        .sheet(item: $picked) { m in MarkPickSheet(mark: m, people: people) { swap(m, $0) }.environmentObject(state) }
        .sheet(item: $editing) { e in SpokenEditSheet(text: e.text) { talk.revise($0) } }
        .task {
            #if DEBUG
            if let sample { talk.show(sample, step: .init(label: T("Einsatz anlegen") + ": Lena Hofer, 08.01., 17:00–19:00 Uhr", warnings: [])); return }
            #endif
            await talk.start(state)
        }
        .onChange(of: talk.startNow) { _, wish in if let wish { handStart(wish) } }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { talk.end(); UIApplication.shared.isIdleTimerDisabled = false }
    }

    /// Nello und, solange er groß ist, darunter der Stand und die Einladung zu sprechen.
    private var stage: some View {
        GeometryReader { g in
            let mid = g.size.height * 0.33
            AvenIris(size: 168, mood: mood, level: talk.phase == .listen || talk.phase == .speak ? talk.level : nil)
                .scaleEffect(big ? 1 : 44.0 / 168)
                .position(x: big ? g.size.width / 2 : Metrics.pagePadding + 22, y: big ? mid : 36)
            VStack(spacing: 8) {
                Text(status).font(.pt(17, .semibold)).foregroundStyle(Palette.soft).contentTransition(.opacity)
                Text(T("Sag einfach, was du brauchst.")).font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            }
            .frame(width: max(0, g.size.width - 2 * Metrics.pagePadding))
            .position(x: g.size.width / 2, y: mid + 84 + 58)
            .opacity(big ? 1 : 0)
        }
        .allowsHitTesting(false)
    }

    /// „Freigeben" führt den Vorschlag aus, „Im Chat weiter" nimmt den Satz mit in Nellos Chat. Beide gleich breit.
    private var actions: some View {
        HStack(spacing: 10) {
            Button { Haptics.tap(); chat() } label: {
                Text(T("Im Chat weiter")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                    .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
            }
            if !talk.steps.isEmpty {
                Button { Haptics.firm(); talk.settle(true) } label: {
                    Text(T("Freigeben")).font(Typo.strong).foregroundStyle(Palette.keyGlyph).lineLimit(1).minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
                }
            }
        }
        .buttonStyle(PressStyle())
    }

    private func chat() {
        let text = talk.handOver()
        guard !text.isEmpty else { return }
        NelloPower.shared.spent()
        dismiss()
        if let toChat { toChat(text) } else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { AvenGate.shared.ask(text) } }
    }

    /// Das Objekt steht fest: Nello sagt es noch, dann schließt sich alles und „Heute" drückt die Start-Taste.
    private func handStart(_ wish: VoiceStart) {
        let app = state
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(1300))
            guard talk.startNow == wish else { return }
            dismiss()
            // Auch der Chat dahinter schließt sich, sonst läge die Nachfrage zum Start verdeckt.
            AvenGate.shared.open = false
            try? await Task.sleep(for: .milliseconds(700))
            app.voiceStart = wish
        }
    }

    private func swap(_ m: SpokenMark, _ new: String) {
        var s = sentence
        guard m.range.upperBound <= s.endIndex, String(s[m.range]) == m.text else { return }
        s.replaceSubrange(m.range, with: new)
        talk.revise(s)
    }

    private var locked: some View {
        VStack(spacing: 10) {
            Text(T("Sprechen statt tippen")).font(.pt(30, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
            Text(T("Frag nach dem Plan, lass Einsätze anlegen und schreib dem Team, alles per Stimme. Ab Plus dabei."))
                .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
            // Gleich hier buchen, danach hört Nello sofort zu.
            if PlanDoor.allowed(state) { PlanChatCards(need: "team") { _ in Task { await talk.start(state) } }.padding(.top, 14) }
        }
        .padding(.top, 18)
    }

    /// Nellos Vorschlag: was er tun würde, mit Warnungen. Ausgeführt wird erst mit „Freigeben" darunter oder einem klaren „Ja".
    private var pending: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(talk.steps) { s in
                VStack(alignment: .leading, spacing: 4) {
                    Text(s.label).font(Typo.strong).foregroundStyle(Palette.ink)
                    ForEach(s.warnings, id: \.self) { Text($0).font(Typo.small).foregroundStyle(Palette.live) }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
            Button { Haptics.tap(); talk.settle(false) } label: {
                Text(T("Verwerfen")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 15).frame(minHeight: 38).background(Palette.smallKey, in: Capsule())
            }
            .buttonStyle(PressStyle())
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(26)
    }
}


/// Weißer Grund, der langsam fließt: helle blaue Schleier wandern, mit der Stimme etwas kräftiger. Im Dunkeln dasselbe auf Dunkel.
struct LiquidWhite: View {
    var level: Double = 0
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 24, paused: still)) { c in
            let t = still ? 0 : c.date.timeIntervalSinceReferenceDate
            let k = Float(0.5 + 0.5 * sin(t * 0.37)), j = Float(0.5 + 0.5 * cos(t * 0.29)), m = Float(0.5 + 0.5 * sin(t * 0.21 + 1.4))
            let dark = scheme == .dark, f = 1 + min(1, level) * 0.8
            let base: Color = dark ? Color(hex: 0x101214) : .white
            let a = base.mix(with: Color(hex: 0x7DC1FC), by: (dark ? 0.16 : 0.20) * f), b = base.mix(with: Color(hex: 0x1F7AF0), by: (dark ? 0.20 : 0.16) * f)
            let d = base.mix(with: Color(hex: 0xBFD8FF), by: (dark ? 0.08 : 0.30) * f)
            MeshGradient(width: 3, height: 3, points: [
                SIMD2<Float>(0, 0), SIMD2<Float>(0.4 + 0.2 * k, 0), SIMD2<Float>(1, 0),
                SIMD2<Float>(0, 0.4 + 0.2 * j), SIMD2<Float>(0.35 + 0.3 * m, 0.42 + 0.2 * k), SIMD2<Float>(1, 0.45 + 0.2 * m),
                SIMD2<Float>(0, 1), SIMD2<Float>(0.5 + 0.2 * j, 1), SIMD2<Float>(1, 1),
            ], colors: [base, a, base, d, base, b, base, a, d])
        }
        .accessibilityHidden(true)
    }
}
