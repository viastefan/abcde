import SwiftUI

// Was die verbundenen KI-Dienste dürfen (Stefan, 02.01.2027, Punkt 37: „dort auch Konnektor-Verbindungen, damit Nello deren Anweisungen
// ausführen darf, groß"). Je Dienst eine große Karte: verbunden oder nicht, darunter je Bereich ein Schalter, unten, was zuletzt gemacht
// wurde. Der Server setzt die Schalter durch (`api/connectors/rights`, `lib/ki-rechte`): was aus ist, lehnt der Konnektor ab.
// Nie über einen Dienst, egal wie die Schalter stehen: Schicht starten und beenden, Krankmeldung, Unfall, Lohndaten.

/// Ein Bereich, den ein Dienst darf. Die Kennung kommt vom Server, der Wortlaut steht hier (in allen Sprachen der App).
struct KiRight: Identifiable {
    let id: String
    let symbol: String
    let title: String
    var leadOnly = false

    static var all: [KiRight] {
        [
            KiRight(id: "lesen", symbol: "eye", title: T("Lesen")),
            KiRight(id: "planen", symbol: "calendar.badge.plus", title: T("Einsätze planen")),
            KiRight(id: "aufgaben", symbol: "checklist", title: T("Aufgaben und Notizen")),
            KiRight(id: "nachrichten", symbol: "bubble.left", title: T("Nachrichten und Ansagen")),
            KiRight(id: "eintragen", symbol: "square.and.pencil", title: T("Anträge und Meldungen")),
            KiRight(id: "verwalten", symbol: "building.2", title: T("Team, Objekte und Verträge"), leadOnly: true),
        ]
    }
}

@MainActor
final class KiRightsStore: ObservableObject {
    static let shared = KiRightsStore()
    /// Je Dienst (claude, chatgpt …) und Bereich: erlaubt oder nicht. Leer, solange der Server nichts gesagt hat.
    @Published private(set) var rights: [String: [String: Bool]] = [:]
    /// Der Server kennt die Schalter (ältere Server nicht: dann zeigt die App keine).
    @Published private(set) var known = false
    @Published private(set) var busy: String?

    private struct Answer: Decodable { var rights: [String: [String: Bool]]? }

    func load(_ state: AppState) async {
        guard let a: Answer = try? await state.api.get("api/connectors/rights"), let r = a.rights else { return }
        rights = r; known = true
    }

    func allowed(_ client: String, _ group: String) -> Bool { rights[client]?[group] ?? true }

    /// Sofort umschalten; lehnt der Server ab, springt der Schalter zurück und die Meldung steht oben.
    func set(_ client: String, _ group: String, _ on: Bool, _ state: AppState) {
        guard busy == nil else { return }
        let before = rights
        rights[client, default: [:]][group] = on
        busy = client + group
        Haptics.select()
        Task {
            defer { busy = nil }
            do {
                let a: Answer = try await state.api.request("POST", "api/connectors/rights", body: ["client": client, "group": group, "on": on])
                if let r = a.rights { rights = r }
            } catch { rights = before; state.notice = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Der Abschnitt auf „Nello und Sprachmodell": verbundene Dienste groß, die übrigen leise darunter mit dem Weg zum Verbinden.
struct KiServices: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var ki = KiStore.shared
    @ObservedObject private var store = KiRightsStore.shared
    @State private var proof: KiEntry?

    private var brands: [KiBrand] { ["claude", "chatgpt", "gemini", "muse", "cursor"].compactMap { KiBrand.of($0) } }
    private var linked: [KiBrand] { brands.filter { ki.linked.contains($0.key) } }
    private var open: [KiBrand] { brands.filter { !ki.linked.contains($0.key) } }
    private var groups: [KiRight] { KiRight.all.filter { !$0.leadOnly || state.lens == .admin } }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Verbundene KI")).sectionHead()
            ForEach(linked) { b in service(b) }
            if !open.isEmpty { others }
            Text(T("Diese Dienste führen aus, was du ihnen dort sagst. Was aus ist, lehnt Stundello ab."))
                .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        .animation(.schifta, value: ki.linked)
        .task(id: state.livePulse) { await ki.load(state); await store.load(state) }
        .sheet(item: $proof) { KiProofSheet(entry: $0).environmentObject(state).schiftaSheet() }
    }

    /// Ein verbundener Dienst: Kopf mit Zeichen und grünem Punkt, je Bereich ein Schalter, unten das Letzte mit Nachweis.
    private func service(_ b: KiBrand) -> some View {
        let last = ki.entries.first { KiBrand.of($0.clientKey)?.key == b.key }
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 14) {
                KiLogo(key: b.key, size: 34).frame(width: 34, height: 34)
                VStack(alignment: .leading, spacing: 1) {
                    Text(b.name).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1)
                    HStack(spacing: 6) {
                        KiDot(size: 8)
                        Text(used(ki.link(b.key))).font(.pt(15, .medium)).foregroundStyle(TagTone.green.ink).lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16).padding(.top, 16).padding(.bottom, store.known ? 8 : 16)
            .accessibilityElement(children: .combine)
            if store.known {
                ForEach(groups) { g in
                    Toggle(isOn: Binding(get: { store.allowed(b.key, g.id) }, set: { store.set(b.key, g.id, $0, state) })) {
                        HStack(spacing: 14) {
                            Image(systemName: g.symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                            Text(g.title).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                        }
                    }
                    .tint(Palette.switchOn).padding(.horizontal, 16).frame(minHeight: 52)
                }
            }
            if let last {
                Button { Haptics.tap(); proof = last } label: {
                    HStack(spacing: 14) {
                        Image(systemName: "clock").font(.mark(18, .regular)).foregroundStyle(Palette.soft).frame(width: 27, height: 27)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Zuletzt gemacht")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                            Text([last.did, last.brief].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(16, .semibold)).foregroundStyle(last.failed ? TagTone.red.ink : Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                        }
                        Spacer(minLength: 6)
                        if let d = last.at { Text(Calendar.current.isDateInToday(d) ? Fmt.time(d) : Fmt.dayShort(d)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize() }
                    }
                    .padding(.horizontal, 16).frame(minHeight: 60).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
            Color.clear.frame(height: 6)
        }
        .cardGround(26).environment(\.onCard, true)
    }

    /// Noch nicht verbunden: blasse Zeichen in einer Karte, ein Tipp führt zu „KI verbinden".
    private var others: some View {
        NavigationLink { ConnectorsNativeView() } label: {
            HStack(spacing: 12) {
                HStack(spacing: 10) { ForEach(open.prefix(4)) { b in KiLogo(key: b.key, size: 24, on: false) } }
                Text(linked.isEmpty ? T("Noch keine KI verbunden") : T("Weitere verbinden")).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 6)
                Text(T("Verbinden")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 15).frame(minHeight: 38).background(Palette.smallKey, in: Capsule())
            }
            .padding(.horizontal, 16).frame(minHeight: 66).cardGround(26).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func used(_ l: KiConnection?) -> String {
        guard let d = ISODate.parse(l?.lastUsedAt) else { return T("Verbunden") }
        return Calendar.current.isDateInToday(d) ? T("Verbunden, %@", Fmt.time(d)) : T("Verbunden")
    }
}

/// „Bleibt immer bei dir" als eine Zeile mit einem Zeichen (Stefan, 02.01.2027: „sieht komisch aus"). Die vier Dinge stehen im Blatt dahinter.
struct KiNeverRow: View {
    @State private var telling = false
    @State private var tall: CGFloat = 320

    private var items: [(String, String)] {
        [("play.circle", T("Schicht starten und beenden")), ("cross.case", T("Krankmeldungen und Unfälle")),
         ("eurosign.circle", T("Lohn und Lohndaten")), ("location", T("Live-Standort"))]
    }

    var body: some View {
        Button { Haptics.tap(); telling = true } label: {
            HStack(spacing: 14) {
                Image(systemName: "lock.fill").font(.mark(17, .semibold)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                Text(T("Bleibt immer bei dir")).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 6)
                Text(T("%d Dinge", items.count)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize()
            }
            .padding(.horizontal, 16).frame(minHeight: 60).cardGround(26).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .sheet(isPresented: $telling) {
            VStack(alignment: .leading, spacing: 18) {
                Text(T("Bleibt immer bei dir")).sheetTitle()
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(items, id: \.1) { symbol, title in
                        HStack(spacing: 14) {
                            Image(systemName: symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                            Text(title).font(Typo.row).foregroundStyle(Palette.ink)
                            Spacer(minLength: 0)
                        }
                    }
                }
                Text(T("Das macht nie Nello und nie eine verbundene KI.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 20)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
            .frame(maxHeight: .infinity, alignment: .top)
            .sheetGround().presentationDetents([.height(tall + Metrics.gripSpace)]).schiftaSheet()
        }
    }
}
