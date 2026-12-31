import SwiftUI

// Die eigene KI an Stundello (Stefan, 31.12.2026, 10:54): verbunden heißt farbig mit grünem Punkt, nicht verbunden heißt blass.
// Was sie einträgt, steht auf „Heute" mit ihrem Zeichen, und jeder Eintrag hat einen Nachweis: angelegt, verschickt, Prüfnummer.
// Server: `GET api/connectors/activity`. Kein Dauer-Takt: geladen wird beim Öffnen und beim Zurückkommen in die App.

// MARK: - Marke

/// Eine KI, die sich verbinden lässt: Zeichen, Name und wohin ein Satz geschickt wird.
struct KiBrand: Identifiable, Equatable {
    let key: String
    let name: String
    let image: String
    /// Dort wird der Konnektor eingetragen.
    let setup: String
    /// Neues Gespräch mit fertigem Satz; ohne Platz dafür liegt der Satz in der Zwischenablage.
    let chat: String
    let takesText: Bool
    var id: String { key }

    static let all: [KiBrand] = [
        KiBrand(key: "claude", name: "Claude", image: "brand-claude", setup: "https://claude.ai/customize/connectors", chat: "https://claude.ai/new", takesText: true),
        KiBrand(key: "chatgpt", name: "ChatGPT", image: "brand-openai", setup: "https://chatgpt.com/plugins", chat: "https://chatgpt.com/", takesText: true),
        KiBrand(key: "gemini", name: "Gemini", image: "brand-gemini", setup: "https://gemini.google.com/", chat: "https://gemini.google.com/app", takesText: false),
        KiBrand(key: "muse", name: "Muse", image: "brand-meta", setup: "https://muse.ai/", chat: "https://muse.ai/", takesText: false),
        KiBrand(key: "cursor", name: "Cursor", image: "brand-cursor", setup: "https://cursor.com/settings", chat: "https://cursor.com/", takesText: false)
    ]
    static func of(_ key: String?) -> KiBrand? {
        guard let k = key?.lowercased() else { return nil }
        return all.first { $0.key == (k == "codex" ? "chatgpt" : k) }
    }
    /// Aus einem freien Namen, solange der Server das Kürzel noch nicht mitschickt.
    static func guess(_ text: String) -> String {
        let s = text.lowercased()
        if s.contains("muse") || s.contains("meta") { return "muse" }
        if s.contains("claude") || s.contains("anthropic") { return "claude" }
        if s.contains("chatgpt") || s.contains("openai") || s.contains("codex") { return "chatgpt" }
        if s.contains("cursor") { return "cursor" }
        if s.contains("gemini") || s.contains("google") { return "gemini" }
        return "ki"
    }
    func open(with text: String) -> URL? {
        guard takesText, var c = URLComponents(string: chat) else { return URL(string: chat) }
        c.queryItems = [URLQueryItem(name: "q", value: text)]
        return c.url
    }
}

/// Das Zeichen einer KI. Schwarze Zeichen nehmen die Schriftfarbe an; `on == false` ist blass und grau.
struct KiLogo: View {
    let key: String?
    var size: CGFloat = 20
    var on = true
    var body: some View {
        Group {
            if let b = KiBrand.of(key) {
                Image(b.image).renderingMode(["openai", "cursor"].contains(b.image.replacingOccurrences(of: "brand-", with: "")) ? .template : .original).resizable().scaledToFit().foregroundStyle(Palette.ink)
            } else {
                Image(systemName: "powerplug.fill").resizable().scaledToFit().foregroundStyle(Palette.ink).padding(size * 0.12)
            }
        }
        .frame(width: size, height: size)
        .saturation(on ? 1 : 0).opacity(on ? 1 : 0.32)
        .accessibilityHidden(true)
    }
}

/// „Von Claude geplant": klein an Einsatz und Aufgabe.
struct ViaMark: View {
    let via: String?
    var body: some View {
        if let v = via, !v.isEmpty {
            HStack(spacing: 6) {
                KiLogo(key: v, size: 15)
                Text(T("Über %@ geplant", KiBrand.of(v)?.name ?? "KI")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

// MARK: - Modell

struct KiEntry: Codable, Identifiable, Equatable {
    struct Ref: Codable, Equatable { var type: String; var id: String; var email: String; var name: String?; var date: String?; var startTime: String?; var endTime: String?; var place: String?; var told: Bool? }
    struct Proof: Codable, Equatable { var no: Int; var sum: String }
    var id: String
    var kind: String?
    var clientKey: String?
    var client: String?
    var tool: String?
    var title: String
    var text: String?
    var status: String?
    var actorEmail: String?
    var actorName: String?
    var ref: Ref?
    var proof: Proof?
    var createdAt: String?
    var updatedAt: String?

    var at: Date? { ISODate.parse(createdAt ?? updatedAt) }
    var failed: Bool { status == "fehler" }
    var brand: String { KiBrand.of(clientKey)?.name ?? client ?? "KI" }
    /// Kurz, was geschehen ist, ohne den Satz des Servers.
    var did: String {
        if failed { return T("Nicht eingetragen") }
        switch tool {
        case "schifta_schedule_create": return T("Einsatz geplant")
        case "schifta_schedule_move": return T("Einsatz geändert")
        case "schifta_plan_auto", "schifta_plan_propose": return T("Plan erstellt")
        case "schifta_material_order": return T("Material bestellt")
        case "schifta_absence_request": return T("Abwesenheit beantragt")
        case "schifta_site_create": return T("Objekt angelegt")
        case "schifta_correction_create": return T("Korrektur beantragt")
        case "schifta_complaint_create": return T("Reklamation angelegt")
        case "schifta_announcement_create": return T("Aushang geschrieben")
        case "schifta_note_create": return T("Notiz angelegt")
        case "schifta_task_create": return T("Aufgabe angelegt")
        case "schifta_chat_send": return T("Nachricht verschickt")
        default: return ref?.type == "task" ? T("Aufgabe geändert") : ref != nil ? T("Einsatz geändert") : T("Eingetragen")
        }
    }
    /// Die Zeile darunter: wer, wo, wann. Ohne Verweis der Satz des Servers.
    /// Für eine Zeile auf dem Handy: Vorname und Ort, der Rest steht im Nachweis.
    @MainActor var brief: String {
        guard let r = ref else { return title }
        let who = r.name.map { Who.shown($0, r.email) }.map { $0.components(separatedBy: " ").first ?? $0 } ?? ""
        return [who, r.place ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    @MainActor var line: String {
        guard let r = ref else { return title }
        let who = r.name.map { Who.shown($0, r.email) } ?? ""
        let day = r.date.flatMap { Fmt.date(fromDayKey: $0) }.map { Fmt.dayShort($0) } ?? ""
        return [who, r.place ?? "", day, r.startTime ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    }
}

struct KiConnection: Decodable, Identifiable, Equatable {
    var id: String
    var label: String?
    var client: String?
    var key: String?
    var mine: Bool?
    var lastUsedAt: String?
    var brand: String { key ?? KiBrand.guess("\(client ?? "") \(label ?? "")") }
}

@MainActor
final class KiStore: ObservableObject {
    static let shared = KiStore()
    @Published var connections: [KiConnection] = []
    @Published var entries: [KiEntry] = []
    /// Eben erst dazugekommen: das Zeichen federt einmal auf.
    @Published var fresh: String?
    private var loaded = false

    private struct Answer: Decodable { var items: LossyList<KiEntry>?; var connections: LossyList<KiConnection>? }
    private struct Old: Decodable { struct Token: Decodable { var id: String; var label: String?; var client: String?; var active: Bool?; var lastUsedAt: String? }; var tokens: LossyList<Token>? }

    /// Nur eigene Verbindungen färben: die eines Kollegen nützt dieser Person nichts.
    var mine: [KiConnection] { connections.filter { $0.mine != false } }
    func link(_ key: String) -> KiConnection? { mine.filter { $0.brand == key }.max { ($0.lastUsedAt ?? "") < ($1.lastUsedAt ?? "") } }
    var linked: Set<String> { Set(mine.map(\.brand)) }
    var today: [KiEntry] { entries.filter { $0.kind != "bericht" && ($0.at.map { Calendar.current.isDateInToday($0) } ?? false) } }

    func load(_ state: AppState) async {
        let before = linked
        if let a: Answer = try? await state.api.get("api/connectors/activity") {
            connections = a.connections?.items ?? []; entries = a.items?.items ?? []
        } else if let o: Old = try? await state.api.get("api/connectors") {
            // Älterer Server: die Meldungen sieht dort nur die Leitung, die eigenen Zugänge jeder.
            connections = (o.tokens?.items ?? []).filter { $0.active != false }.map { KiConnection(id: $0.id, label: $0.label, client: $0.client, key: nil, mine: true, lastUsedAt: $0.lastUsedAt) }
        } else { return }
        if loaded, let new = linked.subtracting(before).first {
            fresh = new; Haptics.notify(.success)
            Task { try? await Task.sleep(for: .seconds(2)); if fresh == new { fresh = nil } }
        }
        loaded = true
    }

    /// Nach dem Antippen einer KI: kurz nachsehen, ob die Verbindung da ist, höchstens eine halbe Minute.
    func watch(_ key: String, _ state: AppState) async {
        for _ in 0..<6 {
            try? await Task.sleep(for: .seconds(5))
            if Task.isCancelled || linked.contains(key) { return }
            if UIApplication.shared.applicationState == .active { await load(state) }
        }
    }
}

// MARK: - Kacheln „KI verbinden"

/// Blass, solange nichts verbunden ist; farbig mit grünem Punkt, sobald die Verbindung steht.
struct KiTiles: View {
    @ObservedObject private var store = KiStore.shared
    let tap: (KiBrand) -> Void
    private let shown = ["claude", "chatgpt", "gemini", "muse"].compactMap { KiBrand.of($0) }

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 2), spacing: 10) {
            ForEach(shown) { b in tile(b, store.link(b.key)) }
        }
        .animation(.schifta, value: store.linked)
    }

    private func tile(_ b: KiBrand, _ link: KiConnection?) -> some View {
        let on = link != nil
        return Button { tap(b) } label: {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    KiLogo(key: b.key, size: 32, on: on)
                        .scaleEffect(store.fresh == b.key ? 1.22 : 1).animation(.spring(response: 0.42, dampingFraction: 0.5), value: store.fresh)
                    Spacer(minLength: 0)
                    if on { KiDot() }
                }
                Spacer(minLength: 12)
                Text(b.name).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                Text(on ? used(link) : T("Verbinden")).font(.pt(14, .medium)).foregroundStyle(on ? TagTone.green.ink : Palette.soft).contentTransition(.opacity)
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            .padding(16).frame(maxWidth: .infinity, minHeight: 118, alignment: .topLeading)
            .cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(b.name + ", " + (on ? T("Verbunden") : T("Verbinden")))
    }

    private func used(_ l: KiConnection?) -> String {
        guard let d = ISODate.parse(l?.lastUsedAt) else { return T("Verbunden") }
        return Calendar.current.isDateInToday(d) ? T("Verbunden, %@", Fmt.time(d)) : T("Verbunden")
    }
}

/// Grüner Punkt mit ruhigem Atem.
struct KiDot: View {
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var big = false
    var size: CGFloat = 9
    var body: some View {
        Circle().fill(Palette.live).frame(width: size, height: size)
            .opacity(big && !calm ? 0.45 : 1)
            .onAppear { withAnimation(.easeInOut(duration: 1.1).repeatForever(autoreverses: true)) { big = true } }
            .accessibilityHidden(true)
    }
}

// MARK: - So geht es, je KI

/// Jede KI hat ihren eigenen Weg, und nicht jede lässt es überall zu. Das steht hier in drei Schritten, bevor jemand vergeblich sucht
/// (Stand der Anbieter: 31.12.2026). Die Adresse wird beim Öffnen kopiert, bei Muse ein fertiger Satz.
struct KiHowSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let brand: KiBrand
    let address: String
    let open: (URL) -> Void
    @State private var height: CGFloat = 420

    /// ChatGPT und Gemini nehmen eigene Verbindungen nur im Browser am Rechner an.
    private var atDesk: Bool { ["chatgpt", "gemini", "cursor"].contains(brand.key) }
    private var steps: [String] {
        let last = T("Bei Stundello anmelden und erlauben.")
        switch brand.key {
        case "claude": return [T("Auf „Hinzufügen“ tippen, dann auf den eigenen Konnektor."), T("Name Stundello, die Adresse einfügen."), last]
        case "chatgpt": return [T("Am Rechner chatgpt.com/plugins öffnen. In der Handy-App geht es nicht."), T("Plus-Zeichen, „Add custom MCP server“, die Adresse einfügen."), last]
        case "gemini": return [T("Am Rechner gemini.google.com öffnen: Einstellungen, verbundene Apps."), T("Eine eigene App hinzufügen und die Adresse einfügen."), last]
        case "muse": return [T("Den kopierten Satz in ein neues Gespräch mit Muse einfügen."), T("Muse baut die Verbindung und zeigt dir die Anmeldung."), last]
        default: return [T("In den Einstellungen einen MCP-Server hinzufügen."), T("Die Adresse einfügen."), last]
        }
    }
    private var note: String? {
        switch brand.key {
        case "claude": return T("Geht mit jedem Claude-Konto, auch kostenlos.")
        case "chatgpt": return T("Welche Konten das dürfen, legt OpenAI fest. Eintragen geht bisher vor allem mit Business.")
        case "gemini": return T("Google schaltet das bisher vor allem für Konten in den USA frei.")
        default: return nil
        }
    }
    private var words: String { brand.key == "muse" ? T("Erstelle einen eigenen Konnektor zu Stundello. Der MCP-Server ist %@, Anmeldung über OAuth.", address) : address }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 20) {
                HStack(spacing: 14) {
                    KiLogo(key: brand.key, size: 30).frame(width: 56, height: 56).background(Palette.fill, in: Circle())
                    Text(T("%@ verbinden", brand.name)).sheetTitle()
                    Spacer(minLength: 0)
                }
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                        HStack(alignment: .firstTextBaseline, spacing: 14) {
                            Text(verbatim: "\(i + 1)").font(.fixed(20, .bold)).foregroundStyle(Palette.faint).frame(width: 14, alignment: .leading)
                            Text(s).font(.pt(17, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                if let note { Text(note).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        } foot: {
            if atDesk {
                ShareLink(item: address) {
                    Text(T("Adresse an mich schicken")).font(.pt(17, .semibold)).foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 50).background(Palette.action, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
                QuietButton(title: T("Adresse kopieren")) { copy(); dismiss() }
            } else {
                PrimaryButton(title: brand.key == "muse" ? T("Satz kopieren und öffnen") : T("Adresse kopieren und öffnen"), solid: true) {
                    copy()
                    if let u = URL(string: brand.setup) { open(u) }
                    dismiss()
                }
            }
        }
        .sheetGround()
        .presentationDetents([.height(min(780, height + (atDesk ? 170 : 110)))])
    }

    private func copy() {
        UIPasteboard.general.string = words
        Haptics.notify(.success)
        state.notice = T("Kopiert")
    }
}

// MARK: - Heute

/// Was die eigene KI heute eingetragen hat. Ohne Eintrag unsichtbar.
struct KiToday: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = KiStore.shared
    @State private var shown: KiEntry?
    @State private var all = false

    var body: some View {
        let list = store.today
        return VStack(alignment: .leading, spacing: 0) {
            if !list.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(list.prefix(3)) { e in Button { Haptics.tap(); shown = e } label: { KiRow(entry: e) }.buttonStyle(PressStyle()) }
                    if list.count > 3 {
                        Button { Haptics.tap(); all = true } label: {
                            Text(T("%d weitere", list.count - 3)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).padding(.horizontal, 14).frame(maxWidth: .infinity, minHeight: 40, alignment: .leading).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(6).cardGround(Metrics.cardRadius)
                .padding(.bottom, 16)
            }
        }
        .animation(.schifta, value: list)
        .task(id: state.livePulse) { await store.load(state) }
        .sheet(item: $shown) { KiProofSheet(entry: $0).environmentObject(state).schiftaSheet() }
        .sheet(isPresented: $all) { KiHistory().environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet() }
    }
}

struct KiRow: View {
    let entry: KiEntry
    /// In der Liste über mehrere Tage steht der Tag dabei.
    var day = false
    var body: some View {
        HStack(spacing: 12) {
            KiLogo(key: entry.clientKey, size: 24).frame(width: 40, height: 40).background(Palette.fill, in: Circle())
            VStack(alignment: .leading, spacing: 1) {
                Text(entry.did).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(entry.failed ? TagTone.red.ink : Palette.ink)
                Text(entry.brief.isEmpty ? entry.line : entry.brief).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            .lineLimit(1).minimumScaleFactor(0.88)
            Spacer(minLength: 6)
            if let d = entry.at { Text(day && !Calendar.current.isDateInToday(d) ? Fmt.dayShort(d) : Fmt.time(d)).font(.pt(14, .medium)).monospacedDigit().foregroundStyle(Palette.soft).fixedSize() }
        }
        .padding(.horizontal, 8).frame(minHeight: 60).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Alles, was die eigene KI eingetragen hat, neueste zuerst.
struct KiHistory: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = KiStore.shared
    @State private var shown: KiEntry?
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Von deiner KI")).sheetTitle()
                if store.entries.isEmpty { EmptyState(symbol: "powerplug", title: T("Noch keine Einträge"), text: T("Was deine KI einträgt, steht hier mit Nachweis.")).frame(minHeight: 360) }
                VStack(spacing: 4) { ForEach(store.entries) { e in Button { Haptics.tap(); shown = e } label: { KiRow(entry: e, day: true) }.buttonStyle(PressStyle()) } }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 26).padding(.bottom, 32)
        }
        .sheetGround()
        .task { await store.load(state) }
        .sheet(item: $shown) { KiProofSheet(entry: $0).environmentObject(state).schiftaSheet() }
    }
}

// MARK: - Nachweis

/// Beweis, dass es angekommen ist: von welcher KI, für wen, verschickt, im Plan, Prüfnummer. Der Tipp unten öffnet den Einsatz.
struct KiProofSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let entry: KiEntry
    @State private var height: CGFloat = 420
    @State private var target: ShiftTarget?
    @State private var busy = false
    @State private var gone = false

    private struct Info: Decodable { var entry: ScheduleEntry? }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 14) {
                    KiLogo(key: entry.clientKey, size: 30).frame(width: 56, height: 56).background(Palette.fill, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text(entry.did).font(.pt(22, .bold)).tracking(-0.5).foregroundStyle(Palette.ink)
                        Text(entry.at.map { T("%@, %@ Uhr", entry.brand, Fmt.dayShort($0) + " " + Fmt.time($0)) } ?? entry.brand).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    }
                    .lineLimit(1).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                }
                if let r = entry.ref {
                    HStack(spacing: 12) {
                        Avatar(name: r.name ?? r.email, size: 48, email: r.email, opens: false, live: false)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(r.name.map { Who.shown($0, r.email) } ?? r.email).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            Text(r.place ?? "").font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        }
                        .lineLimit(1).minimumScaleFactor(0.85)
                        Spacer(minLength: 6)
                        VStack(alignment: .trailing, spacing: 1) {
                            if let d = r.date.flatMap({ Fmt.date(fromDayKey: $0) }) { Text(Fmt.dayShort(d)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink) }
                            Text([r.startTime, r.endTime].compactMap { $0 }.joined(separator: " – ")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        }
                        .monospacedDigit().lineLimit(1).fixedSize()
                    }
                    .padding(14).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                } else {
                    Text(entry.title).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                }
                if !entry.failed {
                    VStack(alignment: .leading, spacing: 12) {
                        check(entry.ref?.type == "task" ? T("In den Aufgaben") : entry.ref != nil ? T("Im Plan") : T("In Stundello"), entry.at.map { Fmt.time($0) })
                        if entry.ref?.told == true { check(T("An %@ verschickt", entry.ref?.name?.components(separatedBy: " ").first ?? ""), entry.at.map { Fmt.time($0) }) }
                        if let p = entry.proof { check(T("Im Schichtprotokoll, Nr. %d", p.no), p.sum) }
                    }
                }
                if gone { Text(T("Diesen Einsatz gibt es nicht mehr.")).font(.pt(15, .semibold)).foregroundStyle(TagTone.yellow.ink) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        } foot: {
            if entry.ref?.type == "shift", !gone { PrimaryButton(title: T("Einsatz öffnen"), isLoading: busy, solid: true) { open() } }
        }
        .sheetGround()
        .presentationDetents([.height(min(760, height + (entry.ref?.type == "shift" && !gone ? 110 : 40)))])
        .sheet(item: $target) { ShiftDetailSheet(target: $0).environmentObject(state).schiftaSheet() }
    }

    private func check(_ title: String, _ value: String?) -> some View {
        HStack(spacing: 12) {
            Image(systemName: "checkmark").font(.mark(16, .bold)).foregroundStyle(TagTone.green.ink).frame(width: 24)
            Text(title).font(.pt(17, .medium)).foregroundStyle(Palette.ink)
            Spacer(minLength: 8)
            if let value { Text(value).font(.pt(15, .medium)).monospacedDigit().foregroundStyle(Palette.soft) }
        }
        .lineLimit(1).minimumScaleFactor(0.85)
        .accessibilityElement(children: .combine)
    }

    private func open() {
        guard let r = entry.ref, !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            if let i: Info = try? await state.api.get("api/schedule/detail", query: ["id": r.id, "email": r.email]), let e = i.entry { target = .entry(e) }
            else { withAnimation(.schifta) { gone = true } }
        }
    }
}

// MARK: - Über die eigene KI schreiben

/// In Nello: das Zeichen der verbundenen KI. Gewählt, geht der nächste Satz an sie, und was sie einträgt, kommt hier zurück.
struct KiSwitch: View {
    @ObservedObject private var store = KiStore.shared
    @Binding var via: String?
    var body: some View {
        let list = KiBrand.all.filter { store.linked.contains($0.key) }
        if !list.isEmpty {
            HStack(spacing: 6) {
                pick(nil) { AvenIris(size: 22, count: 160, mood: .idle, morphs: false) }
                ForEach(list) { b in pick(b.key) { KiLogo(key: b.key, size: 18, on: via == b.key) } }
                Text(via.flatMap { KiBrand.of($0) }.map { T("Geht an %@", $0.name) } ?? T("Geht an Nello")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).padding(.leading, 4).contentTransition(.opacity)
            }
            .padding(.leading, 4)
            .animation(.schifta, value: via)
        }
    }
    private func pick<C: View>(_ key: String?, @ViewBuilder _ mark: () -> C) -> some View {
        Button { Haptics.tap(); via = key } label: {
            mark().frame(width: 34, height: 34).background(via == key ? Palette.picked : Color.clear, in: Circle()).contentShape(Circle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(key.flatMap { KiBrand.of($0)?.name } ?? "Nello").accessibilityAddTraits(via == key ? .isSelected : [])
    }
}
