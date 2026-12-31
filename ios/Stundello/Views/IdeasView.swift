import SwiftUI
import UIKit

private struct WishItem: Decodable, Identifiable, Equatable {
    var id: String
    var text: String
    var status: String?
    /// Satz vom Team oder von der KI: Rückfrage, Hinweis oder Grund.
    var antwort: String?
    var createdAt: String?
    /// „frage": wir haben eine Rückfrage und warten auf die Antwort.
    var schritt: String?
    /// Seite in der Hilfe, die das schon beantwortet.
    var hilfe: String?
}
private struct WishList: Decodable { var wishes: [WishItem]? }

/// Ideen, Anregungen und Fragen an den Support. Eine Idee geht über `POST /api/wishes` ans Team, die KI formt daraus einen klaren
/// Auftrag. Wer Hilfe braucht, schreibt über `POST /api/problems`: das liest immer ein Mensch, nie ein Sprachmodell, es geht auch ohne
/// Firma und ohne Netz (dann wartet es auf dem Gerät). Hier steht jederzeit, wo es gerade steht.
struct IdeasView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    enum Kind: Int { case idea, support }

    @State var kind: Kind = .idea
    @State private var text = ""
    @State private var items: [WishItem] = []
    @State private var busy = false
    @State private var sent: String?
    @State private var error: String?
    /// Antwort auf eine Rückfrage, je Nachricht.
    @State private var reply: [String: String] = [:]
    @State private var replying: String?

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
                    // Der eine Umschalter der App, wie überall (vorher eigene Kapseln, eine davon orange).
                    SegmentBar(titles: [T("Idee"), T("Support")], at: Binding(get: { kind.rawValue }, set: { i in withAnimation(.schifta) { kind = Kind(rawValue: i) ?? .idea; error = nil } }))
                    TextField(kind == .idea ? T("Ich wünsche mir …") : T("Ich brauche Hilfe bei …"), text: $text, axis: .vertical)
                        .lineLimit(4...12).font(.pt(19, .medium)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 104, alignment: .topLeading)
                    if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
                    HStack(spacing: 10) {
                        if let sent {
                            HStack(spacing: 7) { Image(systemName: "checkmark").font(.mark(14, .heavy)); Text(sent).font(.pt(15, .semibold)).fixedSize(horizontal: false, vertical: true) }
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
                                if let h = w.hilfe, !h.isEmpty, let u = absoluteURL("/docs/" + h) {
                                    Link(T("In der Hilfe lesen"), destination: u).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 32)
                                }
                                if w.schritt == "frage", w.status == "eingegangen" { question(w) }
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

    /// Wir haben zurückgefragt: gleich hier antworten. Vorher stand die Frage da und es gab kein Feld dafür.
    private func question(_ w: WishItem) -> some View {
        let said = (reply[w.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return VStack(alignment: .trailing, spacing: 10) {
            TextField(T("Deine Antwort"), text: Binding(get: { reply[w.id] ?? "" }, set: { reply[w.id] = $0 }), axis: .vertical).lineLimit(2...8).fieldStyle()
            if !said.isEmpty {
                Button { answer(w, said) } label: {
                    Group { if replying == w.id { ProgressView().tint(Palette.ink) } else { Text(T("Antworten")) } }
                        .font(.pt(15, .semibold)).foregroundStyle(said.count >= 6 ? Palette.ink : Palette.faint).padding(.horizontal, 18).frame(minWidth: 104).frame(height: 40).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(replying != nil || said.count < 6)
            }
        }
    }

    /// Drei Schritte statt eines Wortes: eingegangen, in Arbeit, live.
    private func stages(_ s: String?) -> some View {
        let at = s == "live" ? 3 : s == "in_arbeit" ? 2 : 1
        return HStack(spacing: 10) {
            HStack(spacing: 4) { ForEach(1...3, id: \.self) { i in Capsule().fill(i <= at ? AnyShapeStyle(at == 3 ? Palette.on : Palette.calm) : AnyShapeStyle(Palette.ink.opacity(0.09))).frame(height: 5) } }.frame(maxWidth: 132)
            Text(statusText(s)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(statusText(s))
    }

    private func load() async {
        if let res: WishList = try? await state.api.get("api/wishes") { items = res.wishes ?? [] }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil; sent = nil
        let words = text.trimmingCharacters(in: .whitespacesAndNewlines), help = kind == .support
        let body: [String: String] = help ? ["text": words, "where": "Hilfe und Kontakt", "app": "iPhone \(AppConfig.versionLabel)", "device": "\(UIDevice.current.model), iOS \(UIDevice.current.systemVersion)"] : ["text": words]
        Task {
            do {
                _ = try await state.api.raw("POST", help ? "api/problems" : "api/wishes", body: body)
                Haptics.notify(.success)
                withAnimation(.schifta) { text = ""; sent = T("Danke, ist angekommen.") }
                await load()
            } catch {
                if help, case APIError.transport = error {
                    // Ohne Netz geht die Frage nicht verloren, sie wartet auf dem Gerät (ProblemSheet.swift).
                    ProblemBox.keep(body, for: state.me?.email)
                    withAnimation(.schifta) { text = ""; sent = T("Geht raus, sobald du wieder Netz hast.") }
                } else { self.error = state.handle(error) }
            }
            busy = false
        }
    }

    private func answer(_ w: WishItem, _ words: String) {
        guard replying == nil else { return }
        replying = w.id; error = nil
        Task {
            defer { replying = nil }
            do {
                _ = try await state.api.raw("POST", "api/wishes", body: ["id": w.id, "text": words])
                Haptics.notify(.success)
                reply[w.id] = nil
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }
}
