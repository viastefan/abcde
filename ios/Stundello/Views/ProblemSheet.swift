import SwiftUI
import UIKit

/// Was gerade nicht ging. Leer nach dem Schütteln: dann erzählt die Person selbst.
struct Problem {
    var error: String?
    var place: String?
    var retry: (() -> Void)?
}

/// Problem-Pop-up (Stefan, 26.12.2026, 18:56): Startet eine Schicht nicht oder klemmt etwas, geht es von selbst auf, mit einer
/// Nachricht an uns oder einer Frage an Nello. Schütteln öffnet es überall in der App. Web: ProblemHost.tsx, Android: ProblemSheet.kt.
///
/// Eigenes Fenster über der App: So erscheint es auch, wenn gerade ein anderes Blatt offen ist.
@MainActor
final class ProblemDoor {
    static let shared = ProblemDoor()
    private var window: UIWindow?

    /// false: gerade kein Fenster möglich (App im Hintergrund oder schon offen).
    @discardableResult
    func open(_ problem: Problem, state: AppState) -> Bool {
        guard window == nil, state.phase == .signedIn,
              let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }) else { return false }
        let w = UIWindow(windowScene: scene)
        w.windowLevel = .normal + 1
        w.backgroundColor = .clear
        let stage = ProblemStage(problem: problem) { [weak self] in self?.close() }
            .tracking(-0.15)
            .environmentObject(state)
            .environmentObject(L10n.shared)
            .environment(\.locale, Locale(identifier: L10n.shared.localeIdentifier))
            .tint(Palette.primary)
            .preferredColorScheme(state.theme.scheme)
        let host = UIHostingController(rootView: stage)
        host.view.backgroundColor = .clear
        w.rootViewController = host
        window = w
        w.makeKeyAndVisible()
        return true
    }

    private func close() {
        window?.isHidden = true
        window = nil
    }
}

/// Leere Bühne, die nur das Blatt trägt. Geht es zu, verschwindet auch das Fenster.
private struct ProblemStage: View {
    let problem: Problem
    let closed: () -> Void
    @EnvironmentObject private var state: AppState
    @State private var shown = false
    @State private var nello = false
    @State private var next: String?

    var body: some View {
        Color.clear.ignoresSafeArea()
            .onAppear { shown = true }
            .sheet(isPresented: $shown, onDismiss: after) {
                ProblemSheet(problem: problem) { q in next = q; shown = false }
                    .sheetGround().presentationDetents([.fraction(problem.error == nil ? 0.62 : 0.72), .large]).schiftaSheet()
            }
            .fullScreenCover(isPresented: $nello, onDismiss: closed) { AvenAskSheet() }
    }

    private func after() {
        guard let q = next else { closed(); return }
        next = nil
        state.avenDraft = q
        nello = true
    }
}

struct ProblemSheet: View {
    let problem: Problem
    let ask: (String) -> Void
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var busy = false
    @State private var done: Sent?
    @State private var failed: String?
    private enum Sent { case here, later }

    private var said: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var ready: Bool { problem.error != nil || said.count >= 6 }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 14) {
                if let done {
                    VStack(spacing: 10) {
                        Image(systemName: "checkmark").font(.mark(38, .bold)).foregroundStyle(Palette.link).padding(.bottom, 6)
                        Text(done == .here ? T("Ist angekommen") : T("Ist notiert")).font(.pt(25, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                        Text(done == .here ? T("Wir melden uns bei dir.") : T("Geht raus, sobald du wieder Netz hast.")).font(.pt(17, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity).padding(.top, 52).transition(.opacity)
                } else {
                    Text(problem.error == nil ? T("Was klappt nicht?") : T("Das hat nicht geklappt")).sheetTitle()
                    if let e = problem.error {
                        HStack(spacing: 12) {
                            Text(e).font(.pt(16, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                            if let retry = problem.retry {
                                Button { Haptics.tap(); dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { retry() } } label: {
                                    Text(T("Nochmal")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(.horizontal, 15).frame(height: 36).background(Palette.danger.opacity(0.1), in: Capsule())
                                }
                                .buttonStyle(PressStyle()).fixedSize()
                            }
                        }
                        .padding(.leading, 16).padding(.trailing, 12).padding(.vertical, 13)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                    TextField(problem.error == nil ? T("Schreib kurz, was passiert ist.") : T("Willst du etwas dazu sagen?"), text: $text, axis: .vertical)
                        .lineLimit(4...10).font(.pt(17, .medium)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 96, alignment: .topLeading).padding(18).cardGround(26)
                    if let failed { Text(failed).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(.horizontal, 4) }
                    Text(T("Mitgeschickt: Meldung, Version, Gerät.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).padding(.horizontal, 4)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 8)
            .animation(.schifta, value: done)
        } foot: {
            if done != nil {
                key(T("Fertig"), main: true) { dismiss() }
            } else {
                HStack(spacing: 10) {
                    key(T("Nello fragen")) { ask(question) }
                    key(T("An uns senden"), main: true) { send() }.disabled(busy || !ready).opacity(ready ? 1 : 0.45)
                }
            }
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var question: String {
        let first = !said.isEmpty ? T("Ich habe ein Problem: %@", said) : problem.error == nil ? T("Ich habe ein Problem mit der App.") : T("Ich habe ein Problem, was kann ich tun?")
        return [first, problem.error.map { T("Meldung: %@", $0) }].compactMap { $0 }.joined(separator: " ")
    }

    private func key(_ title: String, main: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Group { if main, busy { ProgressView().tint(Palette.startGlyph) } else { Text(title) } }
                .font(.pt(17, .semibold)).lineLimit(1).minimumScaleFactor(0.85)
                .foregroundStyle(main ? Palette.startGlyph : Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(main ? Palette.action : Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func send() {
        busy = true; failed = nil
        var body: [String: String] = ["text": said, "app": "iPhone \(AppConfig.versionLabel)", "device": "\(UIDevice.current.model), iOS \(UIDevice.current.systemVersion)"]
        if let e = problem.error { body["error"] = e }
        if let p = problem.place { body["where"] = p }
        Task {
            do {
                _ = try await state.api.raw("POST", "api/problems", body: body)
                done = .here
            } catch {
                // Ohne Netz geht nichts verloren: Die Nachricht wartet auf dem Gerät und geht mit dem nächsten Laden raus.
                if case APIError.transport = error { ProblemBox.keep(body, for: state.me?.email); done = .later } else { failed = state.handle(error) }
            }
            busy = false
        }
    }
}

/// Nachrichten, die ohne Netz geschrieben wurden, je Konto.
enum ProblemBox {
    private static func slot(_ email: String?) -> String { "schifta.problems.\((email ?? "").lowercased())" }
    static func keep(_ body: [String: String], for email: String?) {
        let list = UserDefaults.standard.array(forKey: slot(email)) as? [[String: String]] ?? []
        UserDefaults.standard.set(Array((list + [body]).suffix(10)), forKey: slot(email))
    }
    @MainActor static func flush(_ state: AppState) async {
        let key = slot(state.me?.email)
        guard let list = UserDefaults.standard.array(forKey: key) as? [[String: String]], !list.isEmpty else { return }
        UserDefaults.standard.removeObject(forKey: key)
        for (i, body) in list.enumerated() {
            do { _ = try await state.api.raw("POST", "api/problems", body: body) }
            catch {
                // Wieder kein Netz: den Rest behalten. Lehnt der Server ab, hilft auch ein neuer Versuch nicht.
                if case APIError.transport = error { for rest in list[i...] { keep(rest, for: state.me?.email) }; return }
            }
        }
    }
}

// MARK: - Schütteln

extension Notification.Name { static let phoneShaken = Notification.Name("schifta.shaken") }

extension UIWindow {
    /// Wer gerade schreibt, meint mit Schütteln „Widerrufen" von Apple, nicht uns.
    open override func motionEnded(_ motion: UIEvent.EventSubtype, with event: UIEvent?) {
        super.motionEnded(motion, with: event)
        if motion == .motionShake { NotificationCenter.default.post(name: .phoneShaken, object: nil) }
    }
}

struct ShakeForHelp: ViewModifier {
    @EnvironmentObject private var state: AppState
    @State private var writing = false
    func body(content: Content) -> some View {
        content
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in writing = true }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardDidHideNotification)) { _ in writing = false }
            .onReceive(NotificationCenter.default.publisher(for: .phoneShaken)) { _ in
                guard !writing else { return }
                Haptics.notify(.warning)
                ProblemDoor.shared.open(Problem(), state: state)
            }
    }
}
