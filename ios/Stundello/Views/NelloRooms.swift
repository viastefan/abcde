import SwiftUI

/// Räume und Prioritäten mit Nello (Stefan, 26.12.2026, 17:14: „kann man auch alles super mit Nello einstellen, bau das fett aus").
/// Ein Satz ordnet, ergänzt, benennt um, streicht und sagt, worauf es ankommt. Die Liste ordnet sich sofort sichtbar neu, man kann
/// weiterreden, und gespeichert wird erst mit „Übernehmen". Lesen: `POST api/rooms`, action „tell".
struct NelloRooms: View {
    @ObservedObject var model: RoomsModel
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var draft: [RoomsModel.Draft]?
    @State private var removed: [RoomsModel.Draft] = []
    @State private var live = false
    @State private var working = ""

    private var list: [RoomsModel.Draft] { draft ?? model.rooms.map { .init(id: $0.id, name: $0.name, focus: $0.focus, change: nil) } }

    /// Beispiele mit den echten Räumen dieses Objekts: ein Tipp führt sie gleich aus.
    private var examples: [String] {
        let r = list
        guard r.count > 1, let last = r.last, let first = r.first else { return [T("Empfang, WC, Küche, Flur")] }
        return [T("%@ zuerst", last.name), T("%@ zuletzt", first.name), T("Teeküche dazu")]
    }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Räume mit Nello")).sheetTitle()
                    Text(model.site).font(.pt(15, .medium)).foregroundStyle(Palette.soft).padding(.leading, 4)
                }
                NelloTell(title: T("Sag, was zuerst dran ist"), sub: T("Reihenfolge, neue Räume und Hinweise."), hint: T("Zum Beispiel: Zuerst WC, auf Kalk achten, dann Küche, Flur zuletzt"),
                          button: T("Ordnen"), again: T("So sieht es aus"), live: $live) { try await tell($0) }
                if !live {
                    WrapRow(spacing: 8) {
                        ForEach(examples, id: \.self) { e in
                            Button { Haptics.tap(); run(e) } label: {
                                HStack(spacing: 7) {
                                    if working == e { ProgressView().controlSize(.small) }
                                    Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                }
                                .padding(.horizontal, 15).frame(height: 38).background(Palette.surface, in: Capsule())
                            }
                            .buttonStyle(PressStyle()).disabled(!working.isEmpty)
                        }
                    }
                }
                VStack(spacing: 8) {
                    ForEach(Array(list.enumerated()), id: \.element.key) { i, r in row(i, r) }
                    ForEach(removed, id: \.key) { r in gone(r) }
                }
                .animation(.spring(response: 0.5, dampingFraction: 0.82), value: draft)
                if let e = model.error { Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
                Spacer(minLength: 0)
                if draft != nil, !live {
                    HStack(spacing: 10) {
                        Button { Haptics.tap(); withAnimation(.schifta) { draft = nil; removed = [] } } label: {
                            Text(T("Verwerfen")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.surface, in: Capsule())
                        }
                        Button { save() } label: {
                            Group { if model.busy { ProgressView().tint(Palette.startGlyph) } else { Text(T("Übernehmen")) } }
                                .font(.pt(17, .semibold)).foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
                        }
                    }
                    .buttonStyle(PressStyle()).disabled(model.busy).transition(.opacity)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 30).padding(.bottom, 14)
        }
        .scrollDismissesKeyboard(.interactively)
        .sheetGround()
        #if DEBUG
        .task { if Szenen.aktiv == 62 { try? await Task.sleep(for: .seconds(1)); run(T("Zuerst WC")) } }
        #endif
    }

    private func row(_ i: Int, _ r: RoomsModel.Draft) -> some View {
        HStack(spacing: 13) {
            PrioTag(index: i)
            VStack(alignment: .leading, spacing: 1) {
                Text(r.name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                if let f = r.focus, !f.isEmpty { Text(f).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2) }
            }
            Spacer(minLength: 6)
            if let mark = mark(r.change) {
                HStack(spacing: 5) {
                    if let s = mark.symbol { Image(systemName: s).font(.mark(12, .heavy)) }
                    Text(mark.word).font(.pt(14, .semibold))
                }
                .foregroundStyle(Palette.link).padding(.horizontal, 10).frame(height: 27).background(Palette.link.opacity(0.13), in: Capsule()).fixedSize()
                .transition(.scale(scale: 0.8).combined(with: .opacity))
            }
        }
        .padding(.leading, 12).padding(.trailing, 14).padding(.vertical, 10).frame(minHeight: 60).cardGround(22)
        .accessibilityElement(children: .combine)
    }

    private func gone(_ r: RoomsModel.Draft) -> some View {
        HStack(spacing: 12) {
            Text(r.name).font(.pt(17, .medium)).foregroundStyle(Palette.faint).strikethrough().lineLimit(1)
            Spacer(minLength: 6)
            Button { Haptics.tap(); withAnimation(.schifta) { removed.removeAll { $0.key == r.key }; draft = list + [.init(id: r.id, name: r.name, focus: r.focus, change: nil)] } } label: {
                Text(T("Behalten")).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
        }
        .padding(.horizontal, 16)
    }

    private func mark(_ c: String?) -> (word: String, symbol: String?)? {
        switch c {
        case "neu": return (T("Neu"), nil)
        case "hoch": return (T("Höher"), "arrow.up")
        case "runter": return (T("Tiefer"), "arrow.down")
        case "name": return (T("Umbenannt"), nil)
        case "hinweis": return (T("Hinweis"), nil)
        default: return nil
        }
    }

    private func tell(_ text: String) async throws {
        let p = try await model.tell(text, on: draft)
        withAnimation(.spring(response: 0.5, dampingFraction: 0.82)) { draft = p.draft; removed = p.removed ?? [] }
    }

    private func run(_ text: String) {
        guard working.isEmpty else { return }
        working = text; model.error = nil
        Task {
            defer { working = "" }
            do { try await tell(text); Haptics.notify(.success) } catch { model.error = state.handle(error) }
        }
    }

    private func save() {
        guard let draft else { return }
        Haptics.firm()
        Task { if await model.save(draft.map(\.body)) { Haptics.notify(.success); dismiss() } }
    }
}
