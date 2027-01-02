import AVFoundation
import SwiftUI

/// „0:07“ für Aufnahme und Wiedergabe.
func voiceClock(_ seconds: Double) -> String {
    let s = max(0, Int(seconds.rounded(.down)))
    return String(format: "%d:%02d", s / 60, s % 60)
}

/// Sprachnachricht aufnehmen (Stefan, 22.12.2026): antippen startet, Senden oder Verwerfen beendet.
/// AAC in .m4a, weil das Web, iPhone und Android abspielen. Nach fünf Minuten endet die Aufnahme von selbst.
@MainActor
final class VoiceRecorder: ObservableObject {
    static let most = 300

    @Published private(set) var on = false
    @Published private(set) var secs = 0
    /// Die fünf Minuten sind voll: die Ansicht schickt die Aufnahme ab.
    @Published private(set) var full = false

    private var recorder: AVAudioRecorder?
    private var ticker: Task<Void, Never>?
    private let url = FileManager.default.temporaryDirectory.appendingPathComponent("sprachnachricht-" + UUID().uuidString + ".m4a")

    /// Startet die Aufnahme. Liefert einen Satz, wenn es nicht geht.
    func start() async -> String? {
        guard !on else { return nil }
        guard await AVAudioApplication.requestRecordPermission() else {
            return T("Das Mikrofon ist nicht freigegeben. Erlaube es in den iPhone-Einstellungen.")
        }
        guard !on else { return nil }
        VoicePlayer.shared.stop()
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            try? FileManager.default.removeItem(at: url)
            let settings: [String: Any] = [
                AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 1,
                AVEncoderBitRateKey: 48_000,
                AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue,
            ]
            let r = try AVAudioRecorder(url: url, settings: settings)
            guard r.record() else { throw NSError(domain: "voice", code: 1) }
            recorder = r
            secs = 0
            full = false
            on = true
            Haptics.firm()
            ticker?.cancel()
            ticker = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: 250_000_000)
                    guard let self, self.on, let r = self.recorder else { return }
                    let now = Int(r.currentTime.rounded(.down))
                    if now != self.secs { self.secs = min(now, VoiceRecorder.most) }
                    if now >= VoiceRecorder.most { self.full = true; return }
                }
            }
            return nil
        } catch {
            release()
            return T("Auf diesem Gerät ist keine Aufnahme möglich.")
        }
    }

    /// Beendet die Aufnahme. Mit `keep` kommt die Datei samt Dauer zurück, sonst wird sie verworfen.
    func stop(keep: Bool) -> (file: ChatDraftFile, secs: Int)? {
        guard on, let r = recorder else { return nil }
        // Hat ein Anruf die Aufnahme angehalten, meldet das System 0: dann gilt die zuletzt gezeigte Dauer, sonst ginge sie verloren.
        let length = max(r.currentTime, Double(secs))
        r.stop()
        release()
        defer { try? FileManager.default.removeItem(at: url) }
        // Unter einer Sekunde war es ein Versehen.
        guard keep, length >= 0.7, let data = try? Data(contentsOf: url), !data.isEmpty else { return nil }
        let file = ChatDraftFile(name: "Sprachnachricht.m4a", type: "audio/mp4", data: data, thumb: nil)
        return (file, min(VoiceRecorder.most, max(1, Int(length.rounded()))))
    }

    private func release() {
        ticker?.cancel()
        ticker = nil
        recorder = nil
        on = false
        full = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}

/// Spielt Sprachnachrichten ab. Es läuft immer nur eine: eine neue hält die alte an.
@MainActor
final class VoicePlayer: ObservableObject {
    static let shared = VoicePlayer()

    /// Datei, die geladen ist (spielt oder ist angehalten).
    @Published private(set) var current: String?
    @Published private(set) var on = false
    @Published private(set) var at: Double = 0
    @Published private(set) var length: Double = 0

    private var player: AVAudioPlayer?
    private var ticker: Task<Void, Never>?

    /// Abspielen oder anhalten. Wirft, wenn das iPhone die Datei nicht lesen kann.
    func toggle(id: String, data: @MainActor () async throws -> Data) async throws {
        if current == id, let p = player {
            if p.isPlaying { pause() } else { try play(p) }
            return
        }
        stop()
        let bytes = try await data()
        // Inzwischen wurde etwas anderes gestartet: dann gilt das.
        guard current == nil else { return }
        let p = try AVAudioPlayer(data: bytes)
        guard p.prepareToPlay(), p.duration > 0 else { throw NSError(domain: "voice", code: 2) }
        player = p
        current = id
        length = p.duration
        at = 0
        try play(p)
    }

    /// An eine Stelle springen, 0 bis 1.
    func seek(_ part: Double) {
        guard let p = player else { return }
        p.currentTime = max(0, min(1, part)) * p.duration
        at = p.currentTime
    }

    func stop() {
        ticker?.cancel()
        ticker = nil
        guard let p = player else { return }
        p.stop()
        player = nil
        current = nil
        on = false
        at = 0
        length = 0
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func pause() {
        player?.pause()
        on = false
        ticker?.cancel()
        ticker = nil
    }

    private func play(_ p: AVAudioPlayer) throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .spokenAudio)
        try session.setActive(true)
        guard p.play() else { throw NSError(domain: "voice", code: 3) }
        on = true
        ticker?.cancel()
        ticker = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 100_000_000)
                guard let self, let p = self.player else { return }
                if p.isPlaying { self.at = p.currentTime } else if self.on { self.stop(); return }
            }
        }
    }
}

/// Sprachnachricht in der Nachricht: abspielen, anhalten, Fortschritt und Dauer.
struct ChatVoiceNote: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var player = VoicePlayer.shared
    let file: ChatFileInfo
    let mine: Bool
    @State private var busy = false
    @State private var bad = false

    /// WebM und Ogg aus manchen Browsern spielt das iPhone nicht.
    private var foreign: Bool { file.type.contains("webm") || file.type.contains("ogg") }
    private var active: Bool { player.current == file.id }
    private var playing: Bool { active && player.on }
    private var total: Double { active && player.length > 0 ? player.length : Double(file.secs ?? 0) }
    private var part: Double { active && total > 0 ? min(1, player.at / total) : 0 }

    var body: some View {
        HStack(spacing: 12) {
            if foreign || bad { glyph } else {
                Button { toggle() } label: { glyph }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(playing ? T("Anhalten") : T("Abspielen"))
            }
            VStack(alignment: .leading, spacing: 5) {
                Text(T("Sprachnachricht")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                if foreign { Text(T("Im Browser anhören")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                else if bad { Text(T("Lässt sich hier nicht abspielen")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2) }
                else { bar }
            }
            Text(voiceClock(active && (playing || player.at > 0) ? player.at : total))
                .font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.soft)
        }
        .padding(10).frame(width: 264, alignment: .leading)
        .background(mine ? Palette.fieldSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .opacity(foreign || bad ? 0.8 : 1)
        .accessibilityElement(children: .combine)
    }

    private var glyph: some View {
        Group {
            if busy { ProgressView().tint(Palette.startGlyph) }
            else { Image(systemName: foreign || bad ? "waveform" : playing ? "pause.fill" : "play.fill").font(.mark(17, .bold)).foregroundStyle(Palette.startGlyph) }
        }
        .frame(width: 44, height: 44).background(Palette.live, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    /// Fortschritt als ruhiger Balken; ziehen oder tippen springt an die Stelle.
    private var bar: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Palette.ink.opacity(0.16))
                Capsule().fill(Palette.calm).frame(width: max(0, geo.size.width * part))
            }
            .frame(height: 4).frame(maxHeight: .infinity)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onEnded { g in
                guard active, geo.size.width > 0 else { return }
                player.seek(g.location.x / geo.size.width)
            })
        }
        .frame(height: 16)
        .animation(.linear(duration: 0.1), value: part)
    }

    private func toggle() {
        guard !busy else { return }
        Haptics.tap()
        Task {
            do {
                try await player.toggle(id: file.id) {
                    busy = true
                    defer { busy = false }
                    return try await load()
                }
            } catch {
                busy = false
                if error is CancellationError { return }
                // Die Datei kam an, aber das iPhone kann sie nicht lesen: ruhig sagen, nichts stürzt ab.
                if error is APIError { state.notice = state.handle(error) } else { bad = true }
            }
        }
    }

    /// Einmal laden, danach aus der Ablage des Geräts.
    private func load() async throws -> Data {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("chat-" + file.id, isDirectory: true)
        let to = dir.appendingPathComponent("ton")
        if let hit = try? Data(contentsOf: to), !hit.isEmpty { return hit }
        let (data, _) = try await state.api.raw("GET", "api/chat/file", query: ["id": file.id], timeout: 120)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? data.write(to: to)
        return data
    }
}

/// Zitat über einer Antwort: wer es geschrieben hat und zwei Zeilen davon. Tipp springt zum Original.
struct ChatQuote: View {
    let quote: ChatReply
    let mine: Bool
    let jump: () -> Void

    var body: some View {
        Button(action: jump) {
            HStack(spacing: 10) {
                Capsule().fill(Palette.ink.opacity(0.5)).frame(width: 3)
                VStack(alignment: .leading, spacing: 1) {
                    Text(quote.fromName?.split(separator: " ").first.map(String.init) ?? "")
                        .font(.pt(15, .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(quote.text ?? "")
                        .font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .fixedSize(horizontal: false, vertical: true)
            .background(mine ? Palette.fieldSoft : Palette.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(T("Antwort an %@", quote.fromName ?? "") + ": " + (quote.text ?? ""))
    }
}

/// Über dem Eingabefeld: worauf gerade geantwortet wird, mit X zum Verwerfen.
struct ChatReplyBar: View {
    let name: String
    let text: String
    /// Eigene Überschrift, zum Beispiel „Nachricht bearbeiten". Ohne sie steht „Antwort an …" da.
    var title: String? = nil
    let cancel: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            Capsule().fill(Palette.link).frame(width: 3)
            VStack(alignment: .leading, spacing: 1) {
                Text(title ?? (name == T("Ich") ? T("Antwort an dich") : T("Antwort an %@", name))).font(.pt(15, .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                Text(text).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 0)
            Button(action: cancel) {
                Image(systemName: "xmark").font(.mark(12, .heavy)).foregroundStyle(Palette.soft)
                    .frame(width: 32, height: 32).contentShape(Circle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel(title == nil ? T("Antwort verwerfen") : T("Verwerfen"))
        }
        .padding(.leading, 12).padding(.trailing, 6).padding(.vertical, 6)
        .fixedSize(horizontal: false, vertical: true)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}
