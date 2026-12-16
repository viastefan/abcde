import SwiftUI

private struct WishItem: Decodable, Identifiable, Equatable {
    var id: String
    var text: String
    var status: String?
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
            VStack(alignment: .leading, spacing: 20) {
                Text(kind == .idea ? T("Ideen und Anregungen") : T("Frag den Support")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                Text(kind == .idea
                     ? T("Was fehlt dir oder was wäre besser? Schreib es kurz auf, wir setzen es um und du siehst hier, wo es steht.")
                     : T("Etwas klappt nicht oder du brauchst Hilfe? Schreib uns, wir melden uns."))
                    .font(Typo.body).foregroundStyle(Palette.soft)

                Picker("", selection: $kind) {
                    Text(T("Idee")).tag(Kind.idea)
                    Text(T("Support")).tag(Kind.support)
                }
                .pickerStyle(.segmented)

                TextField(kind == .idea ? T("Ich wünsche mir …") : T("Ich brauche Hilfe bei …"), text: $text, axis: .vertical)
                    .lineLimit(1...10).frame(minHeight: 96, alignment: .topLeading).fieldStyle()

                if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                if sent { Label(T("Danke, ist angekommen."), systemImage: "checkmark.circle.fill").font(Typo.strong).foregroundStyle(Palette.live) }

                Button { send() } label: {
                    Group { if busy { ProgressView().tint(.white) } else { Text(T("Absenden")) } }
                        .font(.pt(19, .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(maxWidth: .infinity, minHeight: 58)
                        .background(text.trimmingCharacters(in: .whitespaces).count >= 6 ? Palette.action : Palette.faint.opacity(0.55), in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(busy || text.trimmingCharacters(in: .whitespaces).count < 6)

                Button { if let u = URL(string: "mailto:\(AppConfig.supportEmail)") { openURL(u) } } label: {
                    Label(AppConfig.supportEmail, systemImage: "envelope.fill").font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())

                if !items.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(T("Deine Nachrichten")).font(Typo.section).foregroundStyle(Palette.ink).padding(.top, 8)
                        ForEach(items) { w in
                            Card(padding: 16) {
                                VStack(alignment: .leading, spacing: 6) {
                                    Text(w.text).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(4)
                                    Text(statusText(w.status)).font(Typo.small.weight(.semibold)).foregroundStyle(w.status == "live" ? Palette.live : Palette.soft)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
        .scrollDismissesKeyboard(.interactively)
        .task { await load() }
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
                text = ""; sent = true
                await load()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}
