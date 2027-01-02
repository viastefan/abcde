import AVFoundation
import Speech
import SwiftUI

// MARK: - Diktieren mit Aven (Stefan, 16.12.2026)

/// Ein Tipp auf Aven, und man redet statt zu tippen. Der Text läuft live mit. „Abschicken"
/// am Ende des Satzes schickt ihn ab, sonst die Taste. Erkannt wird mit Apples
/// Spracherkennung, es wird keine Aufnahme gespeichert. Anders als `VoiceTalk` (Gespräch)
/// antwortet Aven hier nicht, sie schreibt nur mit.
@MainActor
final class AvenDictation: ObservableObject {
    @Published private(set) var on = false
    @Published private(set) var level: Double = 0
    @Published private(set) var problem: String?

    /// Alles bisher Gesagte samt dem, was vorher schon im Feld stand.
    private var onText: (String) -> Void = { _ in }
    private var onSend: () -> Void = {}
    private let engine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var timer: Task<Void, Never>?
    private var tapped = false
    private var asking = false
    private var base = ""
    private var part = ""
    private var hints: [String] = []
    private var stalls = 0
    /// Nur mit der Erkennung auf dem iPhone selbst: für Unfall und Krankheit verlässt auch der Ton das Gerät nicht (02.01.2027).
    private var localOnly = false

    func start(from text: String, hints: [String], localOnly: Bool = false, text onText: @escaping (String) -> Void, send onSend: @escaping () -> Void) {
        guard !on, !asking else { return }
        self.onText = onText
        self.onSend = onSend
        self.hints = hints
        self.localOnly = localOnly
        base = text.trimmingCharacters(in: .whitespacesAndNewlines)
        part = ""
        stalls = 0
        problem = nil
        asking = true
        Task {
            let speech = await VoiceTalk.askSpeech()
            let mic = await AVAudioApplication.requestRecordPermission()
            guard asking else { return }
            asking = false
            guard speech == .authorized, mic else {
                problem = T("Erlaube Mikrofon und Spracherkennung in den iPhone-Einstellungen.")
                return
            }
            recognizer = SFSpeechRecognizer(locale: Locale(identifier: L10n.shared.localeIdentifier))
            Haptics.firm()
            listen()
        }
    }

    func stop() {
        asking = false
        guard on else { return }
        on = false
        hush()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func hush() {
        timer?.cancel()
        request?.endAudio(); request = nil
        task?.cancel(); task = nil
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        if engine.isRunning { engine.stop() }
        level = 0
    }

    private func listen() {
        hush()
        guard let recognizer, recognizer.isAvailable else {
            stop()
            problem = T("Die Spracherkennung ist gerade nicht erreichbar.")
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .allowBluetoothHFP])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            req.addsPunctuation = true
            req.taskHint = .dictation
            if localOnly {
                // Kann das iPhone diese Sprache nicht selbst erkennen, wird lieber getippt als der Ton verschickt.
                guard recognizer.supportsOnDeviceRecognition else { throw LocalOnly() }
                req.requiresOnDeviceRecognition = true
            }
            req.contextualStrings = hints + ["Nello", "Stundello", "abschicken"]
            request = req
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { throw NSError(domain: "voice", code: 1) }
            VoiceTalk.tap(input, format, req) { [weak self] power in
                Task { @MainActor [weak self] in
                    guard let self, self.on else { return }
                    self.level += (power - self.level) * (power > self.level ? 0.5 : 0.18)
                }
            }
            tapped = true
            engine.prepare()
            try engine.start()
            withAnimation(.schifta) { on = true }
            task = Self.run(recognizer, req) { [weak self] text, ended in
                Task { @MainActor [weak self] in self?.got(text, ended: ended, from: req) }
            }
            wait(12)
        } catch {
            on = false
            hush()
            problem = error is LocalOnly ? T("Diktieren auf dem Gerät gibt es für diese Sprache nicht. Bitte tippen.") : T("Das Mikrofon ist gerade nicht frei.")
        }
    }
    private struct LocalOnly: Error {}

    private func got(_ text: String?, ended: Bool, from req: SFSpeechAudioBufferRecognitionRequest) {
        guard on, request === req else { return }
        if let text, !text.isEmpty {
            // Nach einer Pause fängt die Erkennung manchmal von vorn an: das Bisherige behalten.
            if part.count > 10, text.count < part.count / 2, !part.lowercased().hasPrefix(text.lowercased().prefix(6)) { keep() }
            part = text
            stalls = 0
            let all = whole()
            if let clean = Self.sendCommand(all) {
                onText(clean)
                timer?.cancel()
                timer = Task { [weak self] in
                    try? await Task.sleep(nanoseconds: 650_000_000)
                    guard !Task.isCancelled else { return }
                    self?.send()
                }
                return
            }
            onText(all)
            wait(9)
        }
        if ended {
            // Apple beendet lange Sätze von selbst: einfach weiter zuhören.
            keep()
            stalls += 1
            if stalls > 2 { stop() } else { listen() }
        }
    }

    private func keep() {
        base = whole()
        part = ""
    }
    private func whole() -> String { [base, part].filter { !$0.isEmpty }.joined(separator: " ") }

    private func send() {
        guard on else { return }
        stop()
        Haptics.notify(.success)
        onSend()
    }

    /// Lange still: Mikrofon aus, der Text bleibt stehen.
    private func wait(_ seconds: Double) {
        timer?.cancel()
        timer = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            guard !Task.isCancelled else { return }
            withAnimation(.schifta) { self?.stop() }
        }
    }

    /// Endet der Text mit „abschicken" (oder ähnlich), der Text davor. Sonst nil.
    nonisolated static func sendCommand(_ text: String) -> String? {
        let words = "abschicken|absenden|schick(?:e)?(?: es| das)? ab|ausfüllen|send it|submit|wyślij|отправить|отправь"
        guard let hit = text.range(of: "(?:^|[\\s,.!?]+)(?:(?:und|bitte|jetzt|aven)[\\s,]+)*(?:\(words))[\\s.!]*$", options: [.regularExpression, .caseInsensitive]) else { return nil }
        let rest = text[..<hit.lowerBound].trimmingCharacters(in: .whitespacesAndNewlines)
        return rest.isEmpty ? nil : rest
    }

    nonisolated private static func run(_ r: SFSpeechRecognizer, _ req: SFSpeechAudioBufferRecognitionRequest, _ got: @escaping @Sendable (String?, Bool) -> Void) -> SFSpeechRecognitionTask {
        r.recognitionTask(with: req) { result, error in got(result?.bestTranscription.formattedString, error != nil || result?.isFinal == true) }
    }
}

// MARK: - Das Feld

/// Schreiben oder sprechen: links Aven zum Antippen, daneben das Feld. Beim Zuhören wächst sie
/// in die Mitte, schwingt mit der Stimme, und die Worte erscheinen darunter.
struct AvenTalkBox<Lead: View>: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.scenePhase) private var scene
    @Binding var text: String
    let hint: String
    let button: String
    var busy = false
    /// Hört gerade zu (nach außen gemeldet).
    @Binding var live: Bool
    var focus: FocusState<Bool>.Binding
    let go: () -> Void
    /// Hört sofort zu, sobald das Feld aufgeht.
    var startsNow = false
    /// Steckt schon in einem Kasten (Nellos Rückfrage): kein eigener Grund, keine zweite Kugel.
    var bare = false
    @ViewBuilder let lead: Lead
    @StateObject private var talk = AvenDictation()

    private var empty: Bool { text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if talk.on { listening.transition(.opacity.combined(with: .scale(scale: 0.96))) } else { writing.transition(.opacity) }
            if let p = talk.problem { Text(p).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
            HStack(spacing: 10) {
                if talk.on {
                    disc("keyboard", T("Lieber tippen")) { withAnimation(.schifta) { talk.stop() }; focus.wrappedValue = true }
                } else {
                    lead
                    disc("mic.fill", T("Sprechen")) { speak() }
                }
                Button { withAnimation(.schifta) { talk.stop() }; go() } label: {
                    Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(button).lineLimit(1).minimumScaleFactor(0.92) } }
                        .font(Typo.strong).foregroundStyle(empty && !busy ? Palette.soft : Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48).background(empty && !busy ? AnyShapeStyle(Palette.ink.opacity(0.07)) : AnyShapeStyle(Palette.action), in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(busy || empty)
            }
        }
        .padding(bare ? 0 : 18).background { if !bare { Color.clear.cardGround() } }
        .onChange(of: talk.on) { _, now in live = now; UIApplication.shared.isIdleTimerDisabled = now }
        .onChange(of: scene) { _, s in if s != .active { talk.stop() } }
        .onDisappear { talk.stop(); UIApplication.shared.isIdleTimerDisabled = false }
        .onAppear { if startsNow { speak() } }
    }

    private var writing: some View {
        HStack(alignment: .top, spacing: 12) {
            if !bare {
                Button { speak() } label: {
                    AvenIris(size: 40, mood: busy ? .thinking : .idle).allowsHitTesting(false).frame(width: 44, height: 44).contentShape(Circle())
                }
                .buttonStyle(PressStyle()).disabled(busy).accessibilityLabel(T("Mit Nello sprechen"))
            }
            // Eigener Beispieltext hinter dem Feld: mit dem von Apple steht der Cursor bei
            // mehrzeiligen Feldern über der Schrift. Deshalb auch nie mehr als eine Zeile Mindesthöhe.
            ZStack(alignment: .topLeading) {
                if text.isEmpty {
                    Text(hint).foregroundStyle(bare ? Palette.soft : Palette.faint)
                        .fixedSize(horizontal: false, vertical: true).allowsHitTesting(false).accessibilityHidden(true)
                }
                TextField("", text: $text, axis: .vertical).foregroundStyle(Palette.ink).lineLimit(1...6).focused(focus)
                    .accessibilityLabel(hint)
            }
            .font(Typo.body).padding(.top, bare ? 0 : 10)
            .padding(.horizontal, bare ? 16 : 0).padding(.vertical, bare ? 13 : 0)
            // Auf der Karte kräftiger als der übliche Grund, sonst verschwindet das Feld (Stefan, 30.12.2026, 20:19).
            .background { if bare { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Palette.ink.opacity(0.07)) } }
            .contentShape(Rectangle()).onTapGesture { focus.wrappedValue = true }
        }
    }

    private var listening: some View {
        VStack(spacing: 14) {
            Button { withAnimation(.schifta) { talk.stop() } } label: {
                // Immer freistehend, nie in einem Kreis oder Kasten (Stefan, 26.12.2026, 22:54).
                AvenIris(size: 116, mood: .listening, level: talk.level).allowsHitTesting(false)
                .frame(width: 156, height: 146).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel(T("Zuhören beenden"))
            if empty {
                Text(T("Ich höre zu")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.soft)
            } else {
                LiveWords(text: text)
            }
            Text(T("Sag „abschicken“, wenn du fertig bist.")).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }

    private func disc(_ symbol: String, _ label: String, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Image(systemName: symbol).font(.mark(17, .bold)).foregroundStyle(Palette.ink).frame(width: 50, height: 50).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).disabled(busy).accessibilityLabel(label)
    }

    private func speak() {
        focus.wrappedValue = false
        let names = state.sites.map(\.name) + (state.company?.members?.items.map(\.displayName) ?? [])
        talk.start(from: text, hints: Array(names.prefix(80)), text: { text = $0 }, send: go)
    }
}

/// Mitlaufender Text: jedes neue Wort taucht aus der Unschärfe auf. Bei langen Texten die letzten Worte.
struct LiveWords: View {
    let text: String
    private struct Word: Identifiable { let id: String; let text: String }
    private var words: [Word] {
        let all = text.split(whereSeparator: \.isWhitespace).map(String.init)
        let from = max(0, all.count - 36)
        // Ändert die Erkennung ein Wort, bekommt es eine neue Kennung und blendet neu ein.
        return all.indices.suffix(from: from).map { Word(id: "\($0)|\(all[$0])", text: all[$0]) }
    }

    var body: some View {
        WrapRow(spacing: 6, rows: 1) {
            ForEach(words) { w in
                Text(w.text).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                    .transition(.asymmetric(insertion: .modifier(active: WordIn(k: 1), identity: WordIn(k: 0)), removal: .identity))
            }
        }
        .animation(.easeOut(duration: 0.32), value: text)
        .accessibilityElement(children: .ignore).accessibilityLabel(text)
    }

    private struct WordIn: ViewModifier {
        let k: CGFloat
        func body(content: Content) -> some View { content.blur(radius: 7 * k).opacity(1 - k).offset(y: 7 * k) }
    }
}
