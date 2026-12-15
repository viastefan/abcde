import SwiftUI

/// Aven fragen (Stefan, 15.12.2026): dieselbe KI wie im Web (`POST api/ai/ask`).
/// Lesen beantwortet sie direkt; Änderungen schlägt sie vor und führt sie erst
/// nach „Ausführen" aus. Kontingent und Werkzeuge hängen am Tarif (Server).
struct AvenAskSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @State private var messages: [Msg] = []
    @State private var thinking = false
    @State private var pending: Pending?
    @FocusState private var focused: Bool

    struct Msg: Identifiable, Equatable { let id = UUID(); let role: String; let text: String }
    struct Pending: Equatable { let id: String; let labels: [String] }

    private struct Reply: Decodable {
        struct P: Decodable { var label: String? }
        var reply: String?
        var error: String?
        var pendingId: String?
        var pending: [P]?
    }

    private var suggestions: [String] {
        state.lens == .admin
            ? [T("Wer arbeitet heute wo?"), T("Was ist diese Woche offen?"), T("Plane Kerstin morgen 8–12 im Injoy"), T("Welche Aufgaben sind überfällig?")]
            : [T("Wann ist meine nächste Schicht?"), T("Was muss ich heute erledigen?"), T("Wie viele Stunden habe ich diesen Monat?")]
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        VStack(spacing: 10) {
                            IrisOrb(size: 64, speaking: thinking)
                            Text(T("Aven")).font(.system(size: 26, weight: .heavy)).foregroundStyle(Palette.ink)
                            Text(T("Frag, plane oder lass anlegen. Änderungen führe ich erst nach deinem OK aus."))
                                .font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                        }
                        .frame(maxWidth: .infinity).padding(.top, 28).padding(.bottom, 6)

                        if messages.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                ForEach(suggestions, id: \.self) { s in
                                    Button { send(s) } label: {
                                        HStack {
                                            Image(systemName: "sparkles").foregroundStyle(Palette.live)
                                            Text(s).font(Typo.body.weight(.semibold)).foregroundStyle(Palette.ink)
                                            Spacer(minLength: 0)
                                        }
                                        .padding(14).background(Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                                    }.buttonStyle(PressStyle())
                                }
                            }
                        }
                        ForEach(messages) { m in bubble(m).id(m.id) }
                        if thinking {
                            HStack(spacing: 8) { ProgressView(); Text(T("Aven denkt …")).font(Typo.small).foregroundStyle(Palette.soft) }.id("think")
                        }
                        if let p = pending {
                            VStack(alignment: .leading, spacing: 10) {
                                ForEach(p.labels, id: \.self) { l in Label(l, systemImage: "checkmark.circle").font(Typo.body).foregroundStyle(Palette.ink) }
                                HStack(spacing: 10) {
                                    Button { confirm(p, ok: true) } label: {
                                        Text(T("Ausführen")).font(Typo.strong).foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 46).background(Palette.ink, in: Capsule())
                                    }.buttonStyle(PressStyle())
                                    Button { confirm(p, ok: false) } label: {
                                        Text(T("Abbrechen")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 46).background(Palette.fill, in: Capsule())
                                    }.buttonStyle(PressStyle())
                                }
                            }
                            .padding(16).background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).id("pending")
                        }
                    }
                    .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 16)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: messages.count) { _, _ in withAnimation { proxy.scrollTo(messages.last?.id, anchor: .bottom) } }
                .onChange(of: thinking) { _, v in if v { withAnimation { proxy.scrollTo("think", anchor: .bottom) } } }
            }
            HStack(spacing: 10) {
                TextField(T("Frag Aven …"), text: $input, axis: .vertical).lineLimit(1...4).focused($focused)
                    .font(.system(size: 17, weight: .medium)).submitLabel(.send).onSubmit { send(input) }
                Button { send(input) } label: {
                    Image(systemName: "arrow.up").font(.system(size: 15, weight: .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(width: 36, height: 36).background(input.trimmingCharacters(in: .whitespaces).isEmpty ? Palette.faint : Palette.ink, in: Circle())
                }.disabled(input.trimmingCharacters(in: .whitespaces).isEmpty || thinking)
            }
            .padding(.leading, 18).padding(.trailing, 8).padding(.vertical, 8)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            .padding(.horizontal, 12).padding(.bottom, 10)
        }
        .pageBackground()
        .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { focused = true } }
    }

    private func bubble(_ m: Msg) -> some View {
        HStack {
            if m.role == "user" { Spacer(minLength: 40) }
            Text(m.text).font(Typo.body).foregroundStyle(m.role == "user" ? Palette.startGlyph : Palette.ink)
                .textSelection(.enabled)
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(m.role == "user" ? Palette.ink : Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            if m.role != "user" { Spacer(minLength: 40) }
        }
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }

    private func send(_ raw: String) {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !thinking else { return }
        let history = messages.suffix(12).map { ["role": $0.role, "text": $0.text] }
        withAnimation(.schifta) { messages.append(Msg(role: "user", text: text)); pending = nil }
        input = ""
        thinking = true
        Task {
            defer { thinking = false }
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/ask", body: ["text": text, "history": history])
                let r = try JSONDecoder().decode(Reply.self, from: data)
                withAnimation(.schifta) {
                    messages.append(Msg(role: "assistant", text: r.reply ?? r.error ?? T("Keine Antwort.")))
                    if let id = r.pendingId { pending = Pending(id: id, labels: (r.pending ?? []).compactMap { $0.label }) }
                }
            } catch {
                withAnimation(.schifta) { messages.append(Msg(role: "assistant", text: state.handle(error))) }
            }
        }
    }

    private func confirm(_ p: Pending, ok: Bool) {
        withAnimation(.schifta) { pending = nil }
        thinking = ok
        Task {
            defer { thinking = false }
            let body: [String: Any] = ok ? ["confirm": true, "pendingId": p.id] : ["cancel": true, "pendingId": p.id]
            if let (data, _) = try? await state.api.raw("POST", "api/ai/ask", body: body), ok,
               let r = try? JSONDecoder().decode(Reply.self, from: data) {
                withAnimation(.schifta) { messages.append(Msg(role: "assistant", text: r.reply ?? r.error ?? T("Erledigt."))) }
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                await state.refreshAll()
            } else if !ok {
                withAnimation(.schifta) { messages.append(Msg(role: "assistant", text: T("Okay, nichts geändert."))) }
            }
        }
    }
}
