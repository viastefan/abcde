import SwiftUI

// Nello füllt jede Eingabe aus (Stefan, 26.12.2026, 10:13): Du erzählst es, die Felder füllen sich, und Nello fragt gezielt nur
// nach dem, was noch fehlt. Eine Zeile oben im Blatt, überall gleich. Lesen: `POST api/ai/fill`, feste Regeln auf unserem Server,
// kein Sprachmodell. Abgeschickt wird immer erst mit der Taste des Blatts.

struct NelloFill: View {
    @EnvironmentObject private var state: AppState
    /// unfall, nachtrag, abwesenheit, beanstandung, material oder formular.
    let topic: String
    /// Die Frage groß neben der Kugel. Sie ist zugleich der Titel des Blatts (Stefan, 31.12.2026, 23:07, Entwurf „Nach dem Tipp").
    let ask: String
    var sub = T("Erzähl es einfach, ich fülle alles aus.")
    /// Beispielsatz, wie man es sagen kann.
    let hint: String
    /// Nello hört gerade zu: das Blatt nimmt seine Taste solange weg.
    @Binding var live: Bool
    /// Was im Blatt schon gewählt ist und nicht noch einmal gefragt werden soll.
    var known: () -> [String: Any] = { [:] }
    /// Nur für eigene Formulare: die Felder, die Nello abfragt.
    var form: [[String: Any]]? = nil
    /// Nello fragt gleich beim Öffnen die erste Frage (neues Objekt).
    var startsAsking = false
    /// Fragen ohne „Weiß ich nicht": ohne die Antwort geht es nicht weiter.
    var musts: Set<String> = []
    /// Welches Feld gerade gefragt wird, `nil` = alles beantwortet.
    var onAsk: (String?) -> Void = { _ in }
    let apply: ([String: Any]) -> Void

    private struct Ask: Equatable { struct Option: Equatable, Identifiable { let label: String; let value: String; var id: String { value } }; let field: String; let question: String; let options: [Option] }
    private enum Step: Equatable { case closed, first, asking(Ask), done }

    @State private var step: Step = .closed
    @State private var told = ""
    @State private var have: [String: Any] = [:]
    @State private var skipped: [String] = []
    @State private var busy = false
    @State private var problem: String?
    @State private var speakNow = false
    @FocusState private var typing: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            switch step {
            case .closed: starter(ask, sub)
            case .first:
                Text(ask).sheetTitle().fixedSize(horizontal: false, vertical: true)
                talk(T("Ausfüllen"))
            case .asking(let a): question(a)
            case .done: starter(T("Alles ausgefüllt"), T("Schau kurz drüber. Noch etwas? Einfach sagen."), check: true)
            }
            if let problem { Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
        }
        .animation(.schifta, value: step)
        .task { if startsAsking, step == .closed { send("") } }
        // Schon unten in der Pille gesagt (`NelloDesk`, 02.01.2027): das Blatt geht auf und ist gefüllt. Sätze von Seiten mit `field:`
        // (Unfall, Krank) gehen an keinen Server, sie stehen nur in ihrem einen Feld.
        .task {
            guard step == .closed, let said = NelloDesk.shared.take(topic) else { return }
            if let f = said.fields { withAnimation(.schifta) { apply(f) }; Haptics.notify(.success) } else { send(said.text) }
        }
        #if DEBUG
        .task { if let n = Szenen.aktiv, n == 21 || n == 22, step == .closed { try? await Task.sleep(nanoseconds: 700_000_000); send("Beispiel") } }
        #endif
        .onDisappear { live = false }
    }

    /// Zugeklappt: Kugel, Frage und ein Satz, ohne Kasten. Ein Tipp, und Nello hört zu.
    private func starter(_ title: String, _ sub: String, check: Bool = false) -> some View {
        Button {
            Haptics.tap(); problem = nil
            // Ein eigenes Formular fragt Nello Feld für Feld ab, da braucht es keinen ersten Satz.
            if form != nil, !check { send("") } else { speakNow = true; step = .first }
        } label: {
            HStack(spacing: 14) {
                if check { Image(systemName: "checkmark").font(.mark(26, .heavy)).foregroundStyle(Palette.calm).frame(width: 50, height: 50) }
                else { AvenIris(size: 50, mood: busy ? .thinking : .idle).allowsHitTesting(false).frame(width: 50, height: 50) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).sheetTitle()
                    Text(sub).font(.pt(16, .medium)).foregroundStyle(Palette.soft)
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 4)
                Image(systemName: "mic.fill").font(.mark(16, .bold)).foregroundStyle(Palette.smallKeyGlyph)
                    .frame(width: 44, height: 44).background(Palette.smallKey, in: Circle())
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(busy).transition(.opacity)
    }

    private func talk(_ button: String) -> some View {
        AvenTalkBox(text: $told, hint: hint, button: button, busy: busy, live: $live, focus: $typing, go: { send(told) }, startsNow: speakNow) { EmptyView() }
            .transition(.opacity.combined(with: .scale(scale: 0.98, anchor: .top)))
    }

    /// Eine Frage nach der anderen, alles in einem Kasten (Stefan, 30.12.2026, 04:00): oben Nello und die Frage,
    /// darunter die üblichen Antworten zum Antippen, darunter das Feld mit dem Mikrofon.
    private func question(_ a: Ask) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            // Hört Nello zu, steht die große Kugel darunter: dann hier keine zweite.
            HStack(alignment: .center, spacing: 12) {
                if !live { AvenIris(size: 40, mood: busy ? .thinking : .idle).allowsHitTesting(false).frame(width: 40, height: 40) }
                Text(a.question).font(.pt(20, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    .contentTransition(.opacity)
                Spacer(minLength: 0)
            }
            if !a.options.isEmpty || !musts.contains(a.field) {
                WrapRow(spacing: 8) {
                    // Vorschläge deutlich als Tasten: helle Tönung, dunkle Schrift (Stefan, 30.12.2026, 20:19: „erkennt man gar nicht").
                    ForEach(a.options) { o in
                        Button { Haptics.select(); send(o.value) } label: {
                            Text(o.label).font(.pt(15, .semibold)).lineLimit(1).foregroundStyle(Palette.pickedInk)
                                .padding(.horizontal, 17).frame(minHeight: 42).background(Palette.picked, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                    if !musts.contains(a.field) {
                        Button { Haptics.tap(); skipped.append(a.field); send("") } label: {
                            Text(T("Weiß ich nicht")).font(.pt(15, .bold)).foregroundStyle(Palette.soft).lineLimit(1)
                                .padding(.horizontal, 8).frame(minHeight: 42).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .disabled(busy)
            }
            AvenTalkBox(text: $told, hint: T("Schreib oder sprich"), button: T("Antworten"), busy: busy, live: $live, focus: $typing, go: { send(told) }, startsNow: speakNow, bare: true) { EmptyView() }
        }
        .padding(18).cardGround()
        .id(a.field)
        .transition(.asymmetric(insertion: .offset(y: 14).combined(with: .opacity), removal: .opacity))
    }

    private func send(_ words: String) {
        let said = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !busy else { return }
        busy = true; problem = nil; typing = false; speakNow = false
        Haptics.firm()
        var body: [String: Any] = ["topic": topic, "text": said, "skipped": skipped]
        body["have"] = known().merging(have) { mine, _ in mine }
        if case .asking(let a) = step, !said.isEmpty { body["asked"] = a.field }
        let had = (body["have"] as? [String: Any]) ?? [:]
        if let form { body["form"] = form }
        let send = body
        Task {
            defer { busy = false }
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/fill", body: send, timeout: 30)
                guard let j = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
                let fields = j["fields"] as? [String: Any] ?? [:]
                have = fields
                told = ""
                withAnimation(.schifta) {
                    apply(fields)
                    if let q = j["ask"] as? [String: Any], let f = q["field"] as? String, let text = q["question"] as? String {
                        let opts = (q["options"] as? [[String: Any]] ?? []).compactMap { o -> Ask.Option? in
                            guard let l = o["label"] as? String, let v = o["value"] as? String else { return nil }
                            return Ask.Option(label: l, value: v)
                        }
                        let next = Ask(field: f, question: text, options: opts)
                        // Dieselbe Frage noch einmal: die Antwort war nicht zu verstehen.
                        // Kam trotzdem etwas Neues an (zum Beispiel der Grund statt der Pause), ist das kein Fehler.
                        if case .asking(let before) = step, before.field == f, !said.isEmpty, NSDictionary(dictionary: fields).isEqual(to: had) { problem = T("Das habe ich nicht verstanden. Tipp eine Antwort an oder sag es anders.") }
                        step = .asking(next)
                        onAsk(f)
                    } else { step = .done; onAsk(nil) }
                }
                Haptics.notify(.success)
            } catch { problem = state.handle(error) }
        }
    }
}

/// Ein Satz an Nello, ohne Rückfragen: zugeklappt eine ruhige Zeile, ein Tipp und sie hört zu. `run` füllt die Felder des Blatts.
struct NelloTell: View {
    @EnvironmentObject private var state: AppState
    let title: String
    let sub: String
    let hint: String
    var button = T("Schreiben lassen")
    var again = T("Steht unten")
    @Binding var live: Bool
    let run: (String) async throws -> Void
    private enum Step { case closed, open, done }
    @State private var step: Step = .closed
    @State private var told = ""
    @State private var busy = false
    @State private var problem: String?
    @FocusState private var typing: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if step == .open {
                AvenTalkBox(text: $told, hint: hint, button: button, busy: busy, live: $live, focus: $typing, go: go, startsNow: true) { EmptyView() }
                    .transition(.opacity.combined(with: .scale(scale: 0.98, anchor: .top)))
            } else {
                Button { Haptics.tap(); problem = nil; withAnimation(.schifta) { step = .open } } label: {
                    HStack(spacing: 12) {
                        AvenIris(size: 38).frame(width: 38, height: 38)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(step == .done ? again : title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(step == .done ? T("Schau kurz drüber. Anders? Sag es noch einmal.") : sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "mic.fill").font(.mark(15, .bold)).foregroundStyle(Palette.smallKeyGlyph).frame(width: 38, height: 38).background(Palette.smallKey, in: Circle())
                    }
                    .padding(.leading, 14).padding(.trailing, 12).padding(.vertical, 11)
                    .background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).transition(.opacity)
            }
            if let problem { Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
        }
        .onDisappear { live = false }
    }

    private func go() {
        let said = told.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !busy, !said.isEmpty else { return }
        busy = true; problem = nil; typing = false
        Haptics.firm()
        Task {
            defer { busy = false }
            do {
                try await run(said)
                withAnimation(.schifta) { step = .done; told = "" }
                Haptics.notify(.success)
            } catch { problem = state.handle(error) }
        }
    }
}

/// Werte aus der Antwort lesen.
extension Dictionary where Key == String, Value == Any {
    func words(_ k: String) -> String? { (self[k] as? String).flatMap { $0.isEmpty ? nil : $0 } }
    func number(_ k: String) -> Int? { self[k] as? Int ?? (self[k] as? Double).map(Int.init) }
    func yes(_ k: String) -> Bool? { self[k] as? Bool }
}
