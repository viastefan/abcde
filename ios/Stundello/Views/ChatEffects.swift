import SwiftUI

/// Mit Wirkung senden (Stefan, 26.12.2026, 22:52: „antworten können mit Wirkung gesendet"): vier ruhige Effekte, die beim ersten Ansehen
/// genau einmal abspielen, bei beiden. Auf der Sende-Taste lange drücken. Mit „Bewegung reduzieren" steht die Nachricht einfach da.
enum ChatEffect: String, CaseIterable, Identifiable {
    case wumms, laut, sanft, konfetti
    var id: String { rawValue }
    var title: String {
        switch self { case .wumms: T("Wumms"); case .laut: T("Laut"); case .sanft: T("Sanft"); case .konfetti: T("Konfetti") }
    }
    var symbol: String {
        switch self { case .wumms: "arrow.down.to.line"; case .laut: "speaker.wave.3"; case .sanft: "wind"; case .konfetti: "party.popper" }
    }

    /// Schon gesehen? Merkt sich die letzten 300 Nachrichten auf diesem Gerät.
    @MainActor static func fresh(_ id: String) -> Bool {
        let key = "gesehene-effekte"
        var seen = UserDefaults.standard.stringArray(forKey: key) ?? []
        guard !seen.contains(id) else { return false }
        seen.append(id)
        UserDefaults.standard.set(Array(seen.suffix(300)), forKey: key)
        return true
    }
}

/// Spielt den Effekt einer Nachricht an der Blase selbst; Konfetti meldet sich beim Gespräch.
struct EffectPlay: ViewModifier {
    let id: String
    let effect: ChatEffect?
    let mine: Bool
    let party: () -> Void
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var size: CGFloat = 1
    @State private var haze: CGFloat = 0
    @State private var clear: Double = 1
    @State private var started = false

    func body(content: Content) -> some View {
        content.scaleEffect(size, anchor: mine ? .bottomTrailing : .bottomLeading).blur(radius: haze).opacity(clear)
            .task {
                guard let effect, !started, ChatEffect.fresh(id) else { return }
                started = true
                guard !calm else { return }
                switch effect {
                case .wumms:
                    size = 2.4; clear = 0
                    withAnimation(.easeIn(duration: 0.2)) { size = 0.94; clear = 1 }
                    try? await Task.sleep(for: .milliseconds(200)); Haptics.firm()
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.5)) { size = 1 }
                case .laut:
                    withAnimation(.spring(response: 0.4, dampingFraction: 0.6)) { size = 1.45 }
                    for _ in 0..<4 { Haptics.tick(0.8); try? await Task.sleep(for: .milliseconds(110)) }
                    withAnimation(.spring(response: 0.5, dampingFraction: 0.7)) { size = 1 }
                case .sanft:
                    size = 0.82; haze = 9; clear = 0
                    withAnimation(.easeOut(duration: 1.3)) { size = 1; haze = 0; clear = 1 }
                case .konfetti:
                    Haptics.notify(.success); party()
                }
            }
    }
}

/// Konfetti über dem ganzen Gespräch, in den Farben der App: Hellblau, Sand, Weiß. Fällt einmal und ist dann weg.
struct ConfettiRain: View {
    let start: Date
    private struct Bit { let x, delay, speed, sway, spin, size: Double; let tone: Int }
    private static let bits: [Bit] = {
        var seed: UInt64 = 7
        func r() -> Double { seed = seed &* 6364136223846793005 &+ 1442695040888963407; return Double(seed >> 33) / Double(UInt64(1) << 31) }
        return (0..<90).map { i in Bit(x: r(), delay: r() * 0.7, speed: 0.45 + r() * 0.4, sway: r() * 6.28, spin: 2 + r() * 6, size: 7 + r() * 6, tone: i % 4) }
    }()
    var body: some View {
        TimelineView(.animation) { c in
            Canvas { ctx, size in
                let t = c.date.timeIntervalSince(start)
                let tones = [Palette.calm, Color(hex: 0xA9D3FB), Color(hex: 0xEBD3A2), Color(light: 0xD5D9DF, dark: 0xF2F3F4)]
                for b in Self.bits {
                    let k = (t - b.delay) * b.speed
                    guard k > 0, k < 1.15 else { continue }
                    var g = ctx
                    g.opacity = k > 0.85 ? max(0, (1.15 - k) / 0.3) : 1
                    g.translateBy(x: b.x * size.width + sin(k * 7 + b.sway) * 22, y: k * (size.height + 40) - 20)
                    g.rotate(by: .radians(k * b.spin + b.sway))
                    g.scaleBy(x: 1, y: cos(k * b.spin * 2))
                    g.fill(Path(roundedRect: CGRect(x: -b.size / 2, y: -b.size * 0.3, width: b.size, height: b.size * 0.6), cornerRadius: 2), with: .color(tones[b.tone]))
                }
            }
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Antwort auf eine Meldung aus dem Eingang. Der Empfänger steht schon fest (`replyTo` vom Server: wer es ausgelöst hat, bei Chats das
/// Gespräch), die Meldung steht als Zitat darüber. Nach dem Senden fliegt die Nachricht weg und das Blatt schließt sich von selbst.
struct NoteReplySheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var calm
    let note: AppNotification
    let to: String
    let sent: () -> Void
    @State private var text = ""
    @State private var busy = false
    @State private var gone = false
    @State private var error: String?
    @FocusState private var focus: Bool

    private var room: Bool { to.hasPrefix("room:") }
    /// Aus einem Gespräch. Ansagen haben dieselbe Art, ihr Titel ist aber kein Name: dort steht die Person, die sie geschrieben hat.
    private var talk: Bool { note.kind == "chat.message" && (note.ref?.type == "chat" || (note.title ?? "").hasPrefix("Nachricht von ")) }
    private var name: String {
        if talk { return ChatTitle(note, state).line }
        return (state.company?.members?.items ?? []).first { $0.email.lowercased() == to.lowercased() }?.displayName ?? T("Leitung")
    }
    private var quick: [String] {
        switch note.kind ?? "" {
        case "assignment", "plan.release", "cover.assigned": [T("Passt, danke!"), T("Das geht leider nicht.")]
        case "shift.done", "task.done", "room.done": [T("Super, danke!"), T("Alles gut gelaufen?")]
        case "absence.request", "shift.request": [T("Ich schaue es mir an."), T("Ruf mich bitte kurz an.")]
        default: [T("Danke!"), T("Ist gut."), T("Ich melde mich gleich.")]
        }
    }
    private var ready: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !busy }

    var body: some View {
        ZStack {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 12) {
                    if !room { Avatar(name: name, size: 44, email: to) }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Antwort an")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        Text(name).font(.pt(22, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    if !talk { Text(note.title ?? "").font(.pt(15, .semibold)).foregroundStyle(Palette.ink) }
                    if let b = note.body, !b.isEmpty { Text(b).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
                }
                .lineLimit(2).padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity, alignment: .leading).cardGround(20)
                if text.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(quick, id: \.self) { q in
                                Button { Haptics.tap(); withAnimation(.schifta) { text = q } } label: {
                                    Text(q).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).padding(.horizontal, 16).frame(height: 40).background(Palette.fill, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                            }
                        }
                    }
                    .scrollClipDisabled().transition(.opacity)
                }
                if let error { Text(error).font(Typo.small).foregroundStyle(Palette.danger) }
                Spacer(minLength: 0)
                HStack(alignment: .bottom, spacing: 6) {
                    TextField(T("Nachricht"), text: $text, axis: .vertical).lineLimit(1...5).focused($focus).font(Typo.body).foregroundStyle(Palette.ink).padding(.leading, 12).padding(.vertical, 9)
                    SendKey(busy: busy, ready: ready) { fly($0) }
                }
                .padding(6).background(Palette.fill, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            }
            .offset(y: gone && !calm ? -90 : 0).scaleEffect(gone && !calm ? 0.86 : 1).blur(radius: gone && !calm ? 8 : 0).opacity(gone ? 0 : 1)
            if gone {
                VStack(spacing: 10) {
                    SealCheck(size: 150)
                    Text(T("Gesendet")).font(.pt(24, .bold)).tracking(-0.5).foregroundStyle(Palette.ink)
                }
                .transition(.opacity)
            }
        }
        .padding(.horizontal, 20).padding(.top, 30).padding(.bottom, 12)
        .sheetGround()
        // Der Server nimmt 2000 Zeichen: das Feld endet dort, statt dass still etwas fehlt.
        .onChange(of: text) { _, t in if t.utf16.count > 2000 { text = String(t.prefix(2000)) } }
        .onAppear { focus = true }
    }

    private func fly(_ effect: ChatEffect?) {
        guard ready else { return }
        busy = true; error = nil; Haptics.sent()
        var body: [String: Any] = ["toEmail": to, "body": text.trimmingCharacters(in: .whitespacesAndNewlines), "noteId": note.id]
        if talk, let id = note.ref?.id { body["replyTo"] = id }
        if let effect { body["effect"] = effect.rawValue }
        let out = body
        Task {
            do {
                let res: ChatSendResponse = try await state.api.request("POST", "api/chat", body: out)
                if let id = res.message?.id { _ = ChatEffect.fresh(id) }
                focus = false
                withAnimation(.easeIn(duration: 0.32)) { gone = true }
                sent()
                try? await Task.sleep(for: .milliseconds(1700))
                dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error); busy = false }
        }
    }
}

/// Sende-Taste: Tippen sendet, lange drücken öffnet die Effekte.
struct SendKey: View {
    let busy: Bool
    let ready: Bool
    var progress: Double? = nil
    let go: (ChatEffect?) -> Void
    var body: some View {
        Menu {
            Section(T("Mit Effekt senden")) {
                ForEach(ChatEffect.allCases) { e in Button { go(e) } label: { Label(e.title, systemImage: e.symbol) } }
            }
        } label: {
            Group {
                if busy { ProgressView(value: progress).progressViewStyle(.circular).tint(Palette.startGlyph) }
                else { Image(systemName: "arrow.up").font(.mark(17, .heavy)).foregroundStyle(ready ? Palette.pickedInk : Palette.faint) }
            }
            .frame(width: 40, height: 40).background(ready || busy ? Palette.picked : Palette.lift, in: Circle()).contentShape(Circle())
        } primaryAction: { go(nil) }
        .disabled(!ready || busy)
        .accessibilityLabel(T("Senden")).accessibilityHint(T("Lange drücken für Effekte"))
    }
}
