import AVFoundation

/// Kurzer Zweiklang, wenn Aven aufgeht (Stefan, 22.12.2026: „Ton abgeben, damit man weiß, man ist im Chat“).
/// Im Gerät erzeugt, keine Datei. Leise, mischt sich mit laufender Musik und schweigt bei stummem Gerät.
/// Folgt dem Schalter „Haptik“ in „Mehr“.
@MainActor
enum AvenChime {
    private static var player: AVAudioPlayer?

    static func play() {
        guard Haptics.enabled else { return }
        do {
            try AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
            if player == nil {
                player = try AVAudioPlayer(data: wave(), fileTypeHint: AVFileType.wav.rawValue)
                player?.volume = 0.55
                player?.prepareToPlay()
            }
            player?.currentTime = 0
            player?.play()
        } catch {
            // Ohne Ton geht es auch: die Haptik sagt dasselbe.
        }
    }

    /// Zwei weiche Töne (E5, H5) mit schnellem Ausklingen als WAV im Speicher.
    private static func wave() -> Data {
        let rate = 44_100.0
        let total = Int(rate * 0.42)
        var samples = [Double](repeating: 0, count: total)
        let notes: [(freq: Double, start: Double, length: Double)] = [(659.25, 0, 0.18), (987.77, 0.1, 0.3)]
        for note in notes {
            let first = Int(note.start * rate)
            let count = Int(note.length * rate)
            for i in 0..<count where first + i < total {
                let t = Double(i) / rate
                let envelope = min(1, t / 0.008) * exp(-t * 13)
                samples[first + i] += (sin(2 * Double.pi * note.freq * t) * 0.4 + sin(4 * Double.pi * note.freq * t) * 0.07) * envelope
            }
        }
        let pcm: [Int16] = samples.map { Int16(max(-1, min(1, $0)) * 32_000) }
        let bytes = UInt32(pcm.count * 2)
        var data = Data()
        data.append(contentsOf: Array("RIFF".utf8))
        data.append(contentsOf: le(UInt32(36) + bytes))
        data.append(contentsOf: Array("WAVEfmt ".utf8))
        data.append(contentsOf: le(UInt32(16)))
        data.append(contentsOf: le(UInt16(1)))
        data.append(contentsOf: le(UInt16(1)))
        data.append(contentsOf: le(UInt32(44_100)))
        data.append(contentsOf: le(UInt32(88_200)))
        data.append(contentsOf: le(UInt16(2)))
        data.append(contentsOf: le(UInt16(16)))
        data.append(contentsOf: Array("data".utf8))
        data.append(contentsOf: le(bytes))
        for sample in pcm { data.append(contentsOf: le(UInt16(bitPattern: sample))) }
        return data
    }

    private static func le<T: FixedWidthInteger>(_ value: T) -> [UInt8] {
        withUnsafeBytes(of: value.littleEndian) { Array($0) }
    }
}
