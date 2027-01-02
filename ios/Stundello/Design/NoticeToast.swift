import SwiftUI

// Die kleine Meldung („Erinnerung ist raus.") und die Spur einer Nachricht (Stefan, 02.01.2027).
//
// · Meldung: helles Liquid Glass mit dunkler Schrift (nicht blau), klein, einzeilig, unten knapp über der Such-Pille statt oben.
//   Blendet ruhig ein und aus. Vorher: blauer runder Kasten am oberen Rand.
// · Kein Netz („Flugmodus"): nicht blau, sondern grau, der ganze Hinweis etwa 80 % deckend, ohne Glas dahinter.
// · Spur: Trägt eine Nachricht eine Marke in Farbe (neu, dringend, Einladung …), steht dieselbe Marke in derselben Farbe auch dort,
//   wohin der Tipp führt. So erkennt man am Ziel wieder, worum es ging.
//
// Gezeichnet wird über `notice(_:)` (Components.swift), also an der Wurzel und in jedem Fenster von unten.

/// Merkt sich, von welcher Nachricht man gerade kommt. Gesetzt in `AppState.open(_:)` (NoteRouting.swift).
@MainActor final class NoteTrail: ObservableObject {
    static let shared = NoteTrail()

    struct Mark: Equatable {
        let id: String
        let tag: String
        let tone: TagTone
        let title: String
    }

    /// Die Marke, die am Ziel noch ein paar Sekunden steht.
    @Published var mark: Mark?
    /// Kennung dessen, worum es geht (Nachricht im Chat, Materialmeldung): das Ziel hebt genau das hervor.
    private var ref: String?
    private var refAt = Date.distantPast
    private var showing: Task<Void, Never>?
    /// Nur für die Ansicht der Zustände (Szenen): Meldung und Marke bleiben stehen, bis das Bild gemacht ist.
    var holds = false

    /// Marke einer Nachricht, wie sie in der Liste steht: Einladung grün, Dringendes gelb, Risiko rot, Fertiges in seiner Farbe, Ungelesenes „Neu".
    static func tag(_ n: AppNotification) -> NoteMark? {
        if n.isInvite { return NoteMark(text: T("Einladung"), tone: .green) }
        if let m = NoteMark.of(n) { return m }
        return n.isUnread ? NoteMark(text: T("Neu"), tone: .blue) : nil
    }

    /// Von dieser Nachricht geht es jetzt zum Ziel.
    func follow(_ n: AppNotification) {
        ref = n.ref?.id
        refAt = Date()
        showing?.cancel()
        guard let m = NoteTrail.tag(n) else { mark = nil; return }
        let title = n.shownTitle
        let next = Mark(id: n.id, tag: m.text, tone: m.tone, title: title)
        mark = nil
        // Erst wenn das Ziel steht, sonst blendet sie noch über der alten Seite ein.
        showing = Task {
            try? await Task.sleep(for: .milliseconds(520))
            if Task.isCancelled { return }
            mark = next
            try? await Task.sleep(for: .seconds(6))
            if !Task.isCancelled, mark == next, !holds { mark = nil }
        }
    }

    /// Einmal abholen, höchstens 20 Sekunden nach dem Tipp: danach ist es ein gewöhnlicher Besuch der Seite.
    func takeRef() -> String? {
        defer { ref = nil }
        return Date().timeIntervalSince(refAt) < 20 ? ref : nil
    }

    func clear() { showing?.cancel(); mark = nil }
}

/// Zeichnet Meldung und Spur am unteren Rand.
struct NoticeToast: ViewModifier {
    @Binding var message: String?
    @EnvironmentObject private var state: AppState
    @ObservedObject private var trail = NoteTrail.shared
    @Environment(\.isPresented) private var presented
    @Environment(\.accessibilityReduceMotion) private var still

    /// Abstand vom unteren Rand. Auf den Hauptseiten knapp über Such-Pille und Leiste (`barRoom` in MainTabView: 100 mit Suche, 66 ohne),
    /// in Fenstern und im Chat über Taste bzw. Eingabefeld.
    private var lift: CGFloat {
        if presented { return 78 }
        guard state.phase == .signedIn, !AppConfig.useSidebar else { return 14 }
        if state.hideSearch { return 70 }
        return !state.isFree && !state.needsWay ? 94 : 70
    }

    /// „Keine Verbindung. Bitte prüfe dein Netz.": so meldet die App jeden Versuch ohne Netz (APIError.transport).
    private func offline(_ text: String) -> Bool { text == APIError.transport.errorDescription }

    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            VStack(spacing: 8) {
                if let m = trail.mark {
                    TrailPill(mark: m)
                        .onTapGesture { trail.clear() }
                        .transition(.opacity.combined(with: .offset(y: still ? 0 : 10)))
                }
                if let message, !message.isEmpty {
                    NoticePill(text: message, offline: offline(message))
                        .onTapGesture { self.message = nil }
                        .task(id: message) {
                            // Kurze Sätze stehen gut drei Sekunden, lange entsprechend länger.
                            let seconds = min(7, max(3.2, Double(message.count) / 13))
                            try? await Task.sleep(for: .seconds(seconds))
                            if !Task.isCancelled, !trail.holds { self.message = nil }
                        }
                        .transition(.opacity.combined(with: .offset(y: still ? 0 : 10)))
                        .accessibilityAddTraits(.isStaticText)
                }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, lift)
        }
        .animation(.easeInOut(duration: 0.28), value: message)
        .animation(.easeInOut(duration: 0.28), value: trail.mark)
    }
}

/// Die Meldung selbst: eine kleine Kapsel. Passt der Satz nicht in eine Zeile, bricht er um, statt abgeschnitten zu werden.
private struct NoticePill: View {
    let text: String
    let offline: Bool

    private func words(_ lines: Int?) -> some View {
        HStack(spacing: 7) {
            if offline { Image(systemName: "wifi.slash").font(.mark(13, .semibold)) }
            Text(text).font(.pt(14, .semibold)).lineLimit(lines).multilineTextAlignment(.center).fixedSize(horizontal: lines == 1, vertical: true)
        }
        .foregroundStyle(offline ? Color.white : Palette.ink)
        .padding(.horizontal, 15).padding(.vertical, 8)
    }

    var body: some View {
        let label = ViewThatFits(in: .horizontal) { words(1); words(nil) }
        if offline {
            // Grau, ohne Glas und ohne zweite Fläche dahinter; der ganze Hinweis ist leicht durchscheinend.
            label.background(Color(light: 0x5B6068, dark: 0x4A4F57), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .opacity(0.8)
        } else {
            // Nicht mehr blau (Stefan, 02.01.2027, Punkt 10: „nicht blau … Liquid Glass"): helles Glas mit dunkler Schrift, nur ein Hauch
            // der App-Farbe darin. Im Bild vom 02.01. stand die Meldung noch als blaue Kapsel da.
            label.modifier(TintedGlass(tint: Palette.isPlain ? Palette.surface : Color(hex: Accent.now.light)))
        }
    }
}

/// Leicht gefärbtes Liquid Glass ab iOS 26, davor feines Material mit einem Hauch derselben Farbe darüber.
private struct TintedGlass: ViewModifier {
    let tint: Color
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.tint(tint.opacity(Palette.isPlain ? 0.55 : 0.16)), in: shape)
        } else {
            content.background {
                shape.fill(.regularMaterial)
                    .overlay { shape.fill(tint.opacity(Palette.isPlain ? 0.5 : 0.14)) }
                    .shadow(color: .black.opacity(0.08), radius: 6, y: 2)
            }
        }
    }
}

/// Die Marke der Nachricht am Ziel: dasselbe Wort in derselben Farbe wie in der Liste, dahinter worum es ging.
private struct TrailPill: View {
    let mark: NoteTrail.Mark

    private func words(_ lines: Int?) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Text(mark.tag).font(.pt(14, .heavy)).lineLimit(1).fixedSize()
            if !mark.title.isEmpty {
                Text(mark.title).font(.pt(14, .medium)).lineLimit(lines).multilineTextAlignment(.leading).fixedSize(horizontal: lines == 1, vertical: true)
            }
        }
        .foregroundStyle(mark.tone.ink)
        .padding(.horizontal, 14).padding(.vertical, 8)
    }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)
        ViewThatFits(in: .horizontal) { words(1); words(2) }
            .background {
                shape.fill(Palette.surface)
                    .overlay { shape.fill(mark.tone.fill) }
                    .shadow(color: .black.opacity(0.06), radius: 5, y: 2)
            }
            .accessibilityElement(children: .combine)
    }
}
