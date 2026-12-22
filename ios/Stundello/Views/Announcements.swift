import SwiftUI

/// Ansagen der Leitung mit Lesebestätigung (Stefan, 22.12.2026).
/// Leitung: schreibt an alle und sieht je Ansage, wer gelesen hat und wer noch fehlt.
/// Team: liest und bestätigt mit einem Tipp. Daten: `GET /api/chat/ansagen`,
/// gelesen: `POST /api/chat/ansagen { id }`, neue Ansage: `POST /api/chat { broadcast: true, body }`.
struct AnnouncementsView: View {
    @EnvironmentObject private var state: AppState

    @State private var data: AnnData?
    @State private var failed = false
    /// Ansage, die gerade bestätigt wird.
    @State private var busy: String?
    /// Ansage, deren Namen aufgeklappt sind.
    @State private var open: String?
    @State private var draft = ""
    @State private var sending = false
    @FocusState private var focused: Bool

    private var lead: Bool { data?.lead == true }
    private var trimmed: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let data {
                    if data.list.isEmpty {
                        EmptyState(
                            symbol: "megaphone",
                            title: lead ? T("Noch keine Ansage") : T("Noch keine Ansage von der Leitung"),
                            text: lead ? T("Schreib unten, was alle wissen müssen. Du siehst danach, wer es gelesen hat.") : nil
                        )
                    }
                    ForEach(data.list) { card($0) }
                } else if failed {
                    LoadFailed { Task { await load() } }.padding(.top, 80)
                } else {
                    // Beim Laden nie eine leere Seite: dieselben ruhigen Platzhalter wie in der Chat-Liste.
                    SkeletonCards(count: 3, height: 120)
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 12)
            .padding(.bottom, 32)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .safeAreaInset(edge: .bottom) { if lead { composer } }
        .navigationTitle(T("Ansagen"))
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { state.hideSearch = true }
        .onDisappear { state.hideSearch = false }
        .refreshable { await load() }
        .task {
            if data == nil { data = state.api.cached(AnnData.self, key: "chat-ansagen") }
            await load()
        }
    }

    private func card(_ a: AnnItem) -> some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    if a.isNew { StatusDot(color: Color(hex: 0x2F7DE1), size: 10).accessibilityLabel(T("Noch offen")) }
                    Text(a.mine == true ? T("Du") : (a.fromName ?? "")).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Spacer(minLength: 8)
                    Text(Fmt.stamp(iso: a.createdAt)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft)
                }
                Text(a.body ?? "")
                    .font(Typo.body).foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 6)
                if a.needsMe == true {
                    if let at = a.readAt {
                        // Der Haken steht frei, nie in einem Kreis.
                        HStack(spacing: 8) {
                            Image(systemName: "checkmark").font(.mark(14, .heavy)).foregroundStyle(Palette.link)
                            Text(T("Bestätigt: %@", Fmt.stamp(iso: at))).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                        }
                        .padding(.top, 12)
                        .accessibilityElement(children: .combine)
                    } else {
                        Button { confirm(a) } label: {
                            HStack(alignment: .center, spacing: 8) {
                                if busy == a.id { ProgressView().tint(Palette.startGlyph) }
                                else { Image(systemName: "checkmark").font(.mark(14, .heavy)) }
                                Text(T("Gelesen")).font(Typo.strong)
                            }
                            .foregroundStyle(Palette.startGlyph)
                            .padding(.horizontal, 22).frame(minHeight: 46)
                            .background(Palette.action, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                        .disabled(busy != nil)
                        .padding(.top, 14)
                    }
                }
                if lead, let total = a.total { readers(a, total: total) }
            }
        }
    }

    /// Nur Leitung: „x von y haben gelesen“ mit Balken; ein Tipp zeigt die Namen.
    private func readers(_ a: AnnItem, total: Int) -> some View {
        let n = a.read?.count ?? 0
        let shown = open == a.id && total > 0
        let line = total == 0 ? T("Noch niemand im Team") : n >= total ? T("Alle haben gelesen") : T("%d von %d haben gelesen", n, total)
        return VStack(alignment: .leading, spacing: 0) {
            Button {
                guard total > 0 else { return }
                Haptics.tap()
                withAnimation(.schifta) { open = shown ? nil : a.id }
            } label: {
                HStack(spacing: 10) {
                    Text(line).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    if total > 0 {
                        Image(systemName: "chevron.down").font(.mark(13, .bold)).foregroundStyle(Palette.soft)
                            .rotationEffect(.degrees(shown ? 180 : 0))
                    }
                }
                .frame(minHeight: 32)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if total > 0 {
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Palette.ink.opacity(0.1))
                        Capsule().fill(Palette.link).frame(width: geo.size.width * min(1, Double(n) / Double(total)))
                    }
                }
                .frame(height: 4)
                .padding(.top, 4)
                .accessibilityHidden(true)
            }
            if shown {
                VStack(alignment: .leading, spacing: 0) {
                    if let waiting = a.open, !waiting.isEmpty {
                        Text(T("Noch offen")).font(Typo.small.weight(.bold)).foregroundStyle(Palette.soft).padding(.top, 14)
                        ForEach(Array(waiting.enumerated()), id: \.offset) { _, p in
                            Text(p.name ?? "").font(Typo.body).foregroundStyle(Palette.ink).padding(.top, 8)
                        }
                    }
                    if let done = a.read, !done.isEmpty {
                        Text(T("Gelesen")).font(Typo.small.weight(.bold)).foregroundStyle(Palette.soft).padding(.top, 14)
                        ForEach(Array(done.enumerated()), id: \.offset) { _, p in
                            HStack(alignment: .firstTextBaseline, spacing: 12) {
                                Text(p.name ?? "").font(Typo.body).foregroundStyle(Palette.ink)
                                Spacer(minLength: 8)
                                Text(Fmt.stamp(iso: p.at)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft)
                            }
                            .padding(.top, 8)
                        }
                    }
                }
                .transition(.opacity)
            }
        }
        .padding(.top, 12)
    }

    /// Nur Leitung: „Ansage an alle“. Senden erscheint erst, wenn etwas dasteht.
    private var composer: some View {
        HStack(alignment: .bottom, spacing: 6) {
            TextField(T("Ansage an alle"), text: $draft, axis: .vertical)
                .lineLimit(1...5)
                .focused($focused)
                .font(Typo.body)
                .foregroundStyle(Palette.ink)
                .padding(.leading, 14)
                .padding(.trailing, 6)
                .padding(.vertical, 9)
                .frame(minHeight: 40)
            if !trimmed.isEmpty || sending {
                Button { send() } label: {
                    Group {
                        if sending { ProgressView().tint(Palette.startGlyph) }
                        else { Image(systemName: "arrow.up").font(.mark(17, .heavy)).foregroundStyle(Palette.startGlyph) }
                    }
                    .frame(width: 40, height: 40).background(Palette.action, in: Circle())
                }
                .buttonStyle(PressStyle())
                .disabled(sending)
                .accessibilityLabel(T("Ansage senden"))
                .transition(.scale(scale: 0.5).combined(with: .opacity))
            }
        }
        .padding(6)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
        .padding(.horizontal, Metrics.pagePadding)
        .padding(.vertical, 10)
        .background(Palette.paper)
        .animation(.schifta, value: trimmed.isEmpty)
    }

    private func load() async {
        do {
            let fresh: AnnData = try await state.api.get("api/chat/ansagen", cacheKey: "chat-ansagen")
            data = fresh
            failed = false
        } catch {
            // Kein Zutritt (Auftraggeber sehen keine Team-Ansagen): das ist kein Fehler, hier gibt es nur nichts.
            if (error as? APIError)?.httpStatus == 403 {
                data = AnnData(lead: false, items: nil)
                failed = false
                return
            }
            // Mit einem gemerkten Stand bleibt die Liste stehen und sagt nur, dass es gerade nicht ging.
            if data == nil { failed = true; state.handle(error) } else { state.notice = state.handle(error) }
        }
    }

    private func confirm(_ a: AnnItem) {
        guard busy == nil else { return }
        busy = a.id
        Task {
            do {
                _ = try await state.api.raw("POST", "api/chat/ansagen", body: ["id": a.id])
                Haptics.notify(.success)
                await load()
            } catch {
                state.notice = state.handle(error)
            }
            busy = nil
        }
    }

    private func send() {
        let text = String(trimmed.prefix(2000))
        guard !text.isEmpty, !sending else { return }
        sending = true
        Task {
            do {
                _ = try await state.api.raw("POST", "api/chat", body: ["broadcast": true, "body": text])
                Haptics.notify(.success)
                draft = ""
                await load()
            } catch {
                // Der Text bleibt im Feld stehen.
                state.notice = state.handle(error)
            }
            sending = false
        }
    }
}
