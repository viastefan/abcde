import SwiftUI

private struct WishItem: Decodable, Identifiable, Equatable {
    var id: String
    var text: String
    var status: String?
    /// Satz vom Team oder von der KI: Rückfrage, Hinweis oder Grund.
    var antwort: String?
    var createdAt: String?
}
private struct WishList: Decodable { var wishes: [WishItem]? }

/// Ideen, Anregungen und Fragen an den Support. Geht über `POST /api/wishes` direkt ans Team;
/// die KI formt daraus einen klaren Auftrag, hier steht jederzeit, wo es gerade steht.
struct IdeasView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    enum Kind: Int { case idea, support }

    @State var kind: Kind = .idea
    @State private var text = ""
    @State private var items: [WishItem] = []
    @State private var busy = false
    @State private var sent = false
    @State private var error: String?

    private func statusText(_ s: String?) -> String {
        switch s {
        case "in_arbeit": return T("In Arbeit")
        case "live": return T("Ist live")
        case "abgelehnt": return T("Nicht geplant")
        default: return T("Eingegangen")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                // Oben die Einladung in Farbe, darunter ein großes Blatt zum Schreiben mit der Taste gleich darin (Stefan, 26.12.2026, 12:51).
                GlowHead(icon: kind == .idea ? "wunsch" : "chat", tone: kind == .idea ? PageTone.ideas : PageTone.messages, iconSize: 126) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(kind == .idea ? T("Was fehlt dir?") : T("Wir helfen dir")).font(.pt(26, .heavy)).tracking(-0.7)
                        Text(kind == .idea ? T("Schreib es auf. Wir setzen es um, und du siehst hier, wie weit es ist.") : T("Schreib, was nicht klappt. Wir melden uns bei dir."))
                            .font(.pt(15, .medium)).opacity(0.88).fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.trailing, 76)
                }
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 8) {
                        chip(T("Idee"), .idea)
                        chip(T("Support"), .support)
                    }
                    TextField(kind == .idea ? T("Ich wünsche mir …") : T("Ich brauche Hilfe bei …"), text: $text, axis: .vertical)
                        .lineLimit(4...12).font(.pt(19, .medium)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 104, alignment: .topLeading)
                    if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
                    HStack(spacing: 10) {
                        if sent {
                            HStack(spacing: 7) { Image(systemName: "checkmark").font(.mark(14, .heavy)); Text(T("Danke, ist angekommen.")).font(.pt(15, .semibold)) }
                                .foregroundStyle(Palette.link).transition(.opacity)
                        }
                        Spacer(minLength: 0)
                        Button { send() } label: {
                            Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Text(T("Absenden")) } }
                                .font(.pt(17, .semibold)).foregroundStyle(ready ? Palette.startGlyph : Palette.faint)
                                .padding(.horizontal, 22).frame(minHeight: 46).background(ready ? AnyShapeStyle(Palette.calm) : AnyShapeStyle(Palette.fill), in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(busy || !ready)
                    }
                }
                .padding(18).cardGround(28)
                .animation(.schifta, value: kind)

                Button { if let u = URL(string: "mailto:\(AppConfig.supportEmail)") { openURL(u) } } label: {
                    HStack(spacing: 14) {
                        GlowIcon(name: "chat", tone: PageTone.slate, size: 42)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Lieber per E-Mail?")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(AppConfig.supportEmail).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        .lineLimit(1)
                        Spacer(minLength: 0)
                        RowArrow()
                    }
                    .padding(14).cardGround(24).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())

                if !items.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text(T("Deine Nachrichten")).sectionHead()
                        ForEach(items) { w in
                            VStack(alignment: .leading, spacing: 12) {
                                Text(w.text).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(4).textMenu(w.text).frame(maxWidth: .infinity, alignment: .leading)
                                if let a = w.antwort, !a.isEmpty { Text(a).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).textMenu(a) }
                                if w.status == "abgelehnt" { Text(statusText(w.status)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft) }
                                else { stages(w.status) }
                            }
                            .padding(18).cardGround(26)
                        }
                    }
                    .padding(.top, 22)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Ideen und Hilfe"))
        .scrollDismissesKeyboard(.interactively)
        .task { await load() }
    }

    private var ready: Bool { text.trimmingCharacters(in: .whitespacesAndNewlines).count >= 6 }

    private func chip(_ t: String, _ k: Kind) -> some View {
        let on = kind == k
        return Button { Haptics.select(); withAnimation(.schifta) { kind = k } } label: {
            Text(t).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.startGlyph : Palette.soft).padding(.horizontal, 16).frame(height: 36)
                .background(on ? AnyShapeStyle((k == .idea ? PageTone.ideas : PageTone.messages).gradient) : AnyShapeStyle(Palette.fill), in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    /// Drei Schritte statt eines Wortes: eingegangen, in Arbeit, live.
    private func stages(_ s: String?) -> some View {
        let at = s == "live" ? 3 : s == "in_arbeit" ? 2 : 1
        return HStack(spacing: 10) {
            HStack(spacing: 4) { ForEach(1...3, id: \.self) { i in Capsule().fill(i <= at ? AnyShapeStyle((at == 3 ? Palette.on : PageTone.ideas).gradient) : AnyShapeStyle(Palette.ink.opacity(0.09))).frame(height: 5) } }.frame(maxWidth: 132)
            Text(statusText(s)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(statusText(s))
    }

    private func load() async {
        if let res: WishList = try? await state.api.get("api/wishes") { items = res.wishes ?? [] }
    }

    private func send() {
        busy = true; error = nil; sent = false
        let body = (kind == .support ? "Support-Anfrage: " : "") + text.trimmingCharacters(in: .whitespacesAndNewlines)
        Task {
            do {
                _ = try await state.api.raw("POST", "api/wishes", body: ["text": body])
                withAnimation(.schifta) { text = ""; sent = true }
                await load()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}
