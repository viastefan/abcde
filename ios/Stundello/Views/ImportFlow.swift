import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Daten aus einer anderen App übernehmen (Stefan, 15.12.2026): Quelle wählen, Screenshots
/// oder Datei schicken, kurz prüfen, fertig. Bilder, PDF und kopierten Text liest der Server
/// in Tabellen (`api/admin/import`: read), Dateien über analyze; danach gilt für alles
/// dieselbe Prüfung (check → run). Unbekannte Namen fragt die App einmal je Person ab. Nichts wird ohne Bestätigung geschrieben,
/// jede Übernahme lässt sich rückgängig machen. Nur für die Leitung.

enum ImportKind: String, CaseIterable, Identifiable, Decodable {
    case employees, customers, sites, schedule, tasks, times
    var id: String { rawValue }

    var title: String {
        switch self {
        case .employees: return T("Mitarbeiter")
        case .customers: return T("Kunden")
        case .sites: return T("Objekte")
        case .schedule: return T("Einsätze")
        case .tasks: return T("Aufgaben")
        case .times: return T("Frühere Zeiten")
        }
    }

    var icon: String {
        switch self {
        case .employees: return "i3d-team"
        case .customers: return "i3d-vertrag"
        case .sites: return "i3d-objekte"
        case .schedule: return "i3d-kalender"
        case .tasks: return "i3d-aufgaben"
        case .times: return "i3d-uhr"
        }
    }
}

struct ImportSource: Identifiable, Equatable {
    let id: String
    let name: String
    let preset: String?
    let symbol: String

    static var all: [ImportSource] {
        [ImportSource(id: "pland", name: "Pland", preset: "pland", symbol: "calendar"),
         ImportSource(id: "papershift", name: "Papershift", preset: "papershift", symbol: "doc.text"),
         ImportSource(id: "shyftplan", name: "shyftplan", preset: "shyftplan", symbol: "square.grid.2x2"),
         ImportSource(id: "zeit", name: "Crewmeister", preset: "zeit", symbol: "clock"),
         ImportSource(id: "excel", name: T("Excel oder Liste"), preset: nil, symbol: "tablecells"),
         ImportSource(id: "kalender", name: T("Kalender"), preset: "kalender", symbol: "calendar.circle"),
         ImportSource(id: "andere", name: T("Andere App"), preset: nil, symbol: "app.dashed"),
         ImportSource(id: "papier", name: T("Papier und Fotos"), preset: nil, symbol: "camera")]
    }
}

/// Auswahl der bisherigen App, gleich in der Einführung und im Ablauf.
struct ImportSourceGrid: View {
    let pick: (ImportSource) -> Void

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
            ForEach(ImportSource.all) { s in
                Button { pick(s) } label: {
                    // Zeichen über dem Namen: so steht jeder Name ganz da, auch „Excel oder CSV" (Stefan, 26.12.2026, 12:46).
                    VStack(alignment: .leading, spacing: 10) {
                        Image(systemName: s.symbol).font(.mark(19, .semibold)).foregroundStyle(Palette.link).frame(height: 22)
                        Text(s.name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 14).frame(maxWidth: .infinity, alignment: .leading)
                    .cardGround(22).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
    }
}

// MARK: - Ablauf

@MainActor
final class ImportModel: ObservableObject {
    enum Stage: Equatable { case source, ways, reading, review, done }

    struct Field: Decodable, Equatable { var key: String; var label: String; var required: Bool? }
    struct Duplicate: Decodable, Equatable { var label: String; var inFile: Bool?; var allowNew: Bool? }
    struct Check: Decodable, Equatable {
        var row: Int
        var values: [String: String]
        var errors: [String]
        var warnings: [String]
        var duplicate: Duplicate?
    }
    struct Draft: Equatable {
        var kind: ImportKind
        var fileName: String
        var headers: [String]
        var rows: [[String]]
        var mapping: [String: Int]
    }
    struct Counts: Decodable, Equatable { var created: Int?; var updated: Int?; var skipped: Int?; var failed: Int? }
    struct Finished: Identifiable, Equatable { let id: String; let kind: ImportKind; let counts: Counts; var undone = false }

    @Published var stage: Stage = .source
    @Published var source: ImportSource?
    @Published var drafts: [Draft] = []
    @Published var checks: [Check] = []
    @Published var finished: [Finished] = []
    @Published var busy = false
    @Published var updateExisting = false
    @Published var consent = false
    @Published var status = ""
    @Published var error: String?
    @Published var note: String?
    /// Das Prüfen kam nicht durch: dann „Noch einmal" statt „0 Einträge übernehmen".
    @Published var checkFailed = false
    private var fields: [ImportKind: [Field]] = [:]
    private var job: Task<Void, Never>?
    private var missed = 0
    private let api = APIClient.shared

    private struct KindInfo: Decodable { var kind: String; var fields: [Field]? }
    private struct Info: Decodable { var kinds: [KindInfo]? }
    private struct Analysis: Decodable {
        var fileName: String?; var headers: [String]; var rows: [[String]]; var kind: String; var mapping: [String: Int?]
    }
    private struct CheckReply: Decodable { var checks: [Check] }
    private struct RunReply: Decodable { struct B: Decodable { var counts: Counts? }; var batchId: String; var batch: B? }
    private struct UndoReply: Decodable { var removed: Int?; var kept: [String]? }
    private struct ReadTable: Decodable { var kind: String; var headers: [String]; var rows: [[String]]; var mapping: [String: Int?] }
    private struct ReadReply: Decodable { var tables: [ReadTable]; var complete: Bool? }

    var draft: Draft? { drafts.first }
    func fieldList(_ kind: ImportKind) -> [Field] { fields[kind] ?? [] }
    var missing: [Field] {
        guard let d = draft else { return [] }
        return fieldList(d.kind).filter { $0.required == true && d.mapping[$0.key] == nil }
            // Vor- und Nachname zusammen ersetzen den Namen.
            .filter { !($0.key == "name" && d.kind == .employees && d.mapping["firstName"] != nil && d.mapping["lastName"] != nil) }
    }
    var ready: Int { checks.filter { $0.errors.isEmpty && ($0.duplicate == nil || (updateExisting && $0.duplicate?.inFile != true)) }.count }
    var broken: Int { checks.filter { !$0.errors.isEmpty }.count }
    var known: Int { checks.filter { $0.errors.isEmpty && $0.duplicate != nil }.count }

    func choose(_ s: ImportSource) {
        source = s
        withAnimation(.schifta) { stage = .ways }
    }

    func cancel() { job?.cancel() }

    private func fail(_ e: Error, back: Stage) {
        error = e.localizedDescription
        busy = false
        Haptics.notify(.error)
        withAnimation(.schifta) { stage = back }
    }

    private func loadFields() async throws {
        guard fields.isEmpty else { return }
        let info: Info = try await api.get("api/admin/import")
        for k in info.kinds ?? [] { if let kind = ImportKind(rawValue: k.kind) { fields[kind] = k.fields ?? [] } }
    }

    private func post<R: Decodable>(_ body: [String: Any], timeout: TimeInterval = 90) async throws -> R {
        let (data, _) = try await api.raw("POST", "api/admin/import", body: body, timeout: timeout)
        do { return try JSONDecoder().decode(R.self, from: data) } catch { throw APIError.unreadable }
    }

    private func analyze(_ data: Data, name: String, kind: ImportKind?) async throws -> Draft {
        var body: [String: Any] = ["action": "analyze", "fileName": name, "data": data.base64EncodedString()]
        if let kind { body["kind"] = kind.rawValue }
        if let p = source?.preset { body["preset"] = p }
        return try draft(from: try await post(body))
    }

    private func draft(from a: Analysis) throws -> Draft {
        guard let kind = ImportKind(rawValue: a.kind) else { throw APIError.unreadable }
        let width = max(a.headers.count, a.rows.map(\.count).max() ?? 0)
        let rows = a.rows.map { $0 + Array(repeating: "", count: max(0, width - $0.count)) }
        return Draft(kind: kind, fileName: a.fileName ?? "datei", headers: a.headers + Array(repeating: "", count: max(0, width - a.headers.count)),
                     rows: rows, mapping: a.mapping.compactMapValues { $0 })
    }

    private static func csv(_ rows: [[String]]) -> Data {
        let text = rows.map { r in r.map { "\"" + $0.replacingOccurrences(of: "\"", with: "\"\"") + "\"" }.joined(separator: ";") }.joined(separator: "\r\n")
        return Data(text.utf8)
    }

    // MARK: Datei und Kalender

    /// Bild, PDF oder Text lesen lassen. Ergebnis fließt in `into`, gleiche Arten werden eine Liste.
    private func read(_ payload: [String: Any], name: String, into list: inout [Draft]) async throws -> Bool {
        var body = payload
        body["action"] = "read"
        if let s = source, s.preset != nil { body["source"] = s.name }
        let r: ReadReply = try await post(body, timeout: 130)
        for table in r.tables {
            guard let kind = ImportKind(rawValue: table.kind) else { continue }
            if let i = list.firstIndex(where: { $0.kind == kind && $0.fileName.hasPrefix("Bild") }) {
                for row in table.rows where !list[i].rows.contains(row) { list[i].rows.append(row) }
            } else {
                list.append(Draft(kind: kind, fileName: name, headers: table.headers, rows: table.rows, mapping: table.mapping.compactMapValues { $0 }))
            }
        }
        if r.tables.isEmpty { missed += 1 }
        return r.complete ?? true
    }

    private func close(_ list: [Draft], cut: Bool) async throws {
        try Task.checkCancellation()
        guard !list.isEmpty else {
            throw APIError.server(message: T("Darin habe ich keine Listen gefunden. Am besten klappt ein Screenshot, auf dem Namen, Orte oder Zeiten gut lesbar sind."), reason: nil, status: 0)
        }
        if cut { note = T("Ein Bild war sehr voll. Prüfe bitte, ob alles dabei ist, und schick den Rest als eigenen Ausschnitt.") }
        else if missed > 0 { note = T("%d Bilder konnte ich nicht lesen.", missed) }
        await enter(list)
    }

    func open(files urls: [URL]) {
        begin(T("Ich lese deine Datei."))
        job = Task {
            do {
                try await loadFields()
                var list: [Draft] = []
                var cut = false
                for url in urls {
                    let scoped = url.startAccessingSecurityScopedResource()
                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                    let data = try Data(contentsOf: url)
                    let type = UTType(filenameExtension: url.pathExtension)
                    if type?.conforms(to: .pdf) == true {
                        guard data.count < 2_900_000 else {
                            throw APIError.server(message: T("Das PDF ist zu groß. Bis 3 MB geht es, oder du schickst Screenshots der Seiten."), reason: nil, status: 0)
                        }
                        if try await !read(["images": [["mediaType": "application/pdf", "data": data.base64EncodedString()]]], name: "Bild: " + url.lastPathComponent, into: &list) { cut = true }
                    } else if type?.conforms(to: .image) == true {
                        if try await !readImage(data, into: &list) { cut = true }
                    } else {
                        list.append(try await analyze(data, name: url.lastPathComponent, kind: nil))
                    }
                }
                try await close(list, cut: cut)
            } catch { if !Task.isCancelled { fail(error, back: .ways) } }
        }
    }

    func open(text: String) {
        begin(T("Ich lese deinen Text."))
        job = Task {
            do {
                try await loadFields()
                var list: [Draft] = []
                let whole = try await read(["text": String(text.prefix(20_000))], name: "Bild: Text", into: &list)
                try await close(list, cut: !whole)
            } catch { if !Task.isCancelled { fail(error, back: source == nil ? .source : .ways) } }
        }
    }

    private func readImage(_ data: Data, into list: inout [Draft]) async throws -> Bool {
        guard let url = PhotoEncoder.dataURL(from: data, maxSide: 1800, quality: 0.82), let comma = url.firstIndex(of: ",") else { missed += 1; return true }
        let image = String(url[url.index(after: comma)...])
        return try await read(["images": [["mediaType": "image/jpeg", "data": image]]], name: "Bild: Screenshots", into: &list)
    }

    func open(calendar address: String) {
        begin(T("Ich lese deinen Kalender."))
        job = Task {
            do {
                try await loadFields()
                let a: Analysis = try await post(["action": "analyze", "fileName": "kalender.ics", "icsUrl": address, "kind": "schedule", "preset": "kalender"])
                await enter([try draft(from: a)])
            } catch { if !Task.isCancelled { fail(error, back: .ways) } }
        }
    }

    // MARK: Screenshots

    func open(photos items: [PhotosPickerItem]) {
        begin(T("Ich schaue mir deine Bilder an."))
        job = Task {
            do {
                try await loadFields()
                var list: [Draft] = []
                var cut = false
                for (i, item) in items.enumerated() {
                    status = items.count > 1 ? T("Bild %d von %d", i + 1, items.count) : T("Ich lese dein Bild.")
                    guard let data = try? await item.loadTransferable(type: Data.self) else { missed += 1; continue }
                    if try await !readImage(data, into: &list) { cut = true }
                    Haptics.tick(0.6)
                    try Task.checkCancellation()
                }
                try await close(list, cut: cut)
            } catch { if !Task.isCancelled { fail(error, back: .ways) } }
        }
    }

    // MARK: Prüfen

    private func begin(_ text: String) {
        job?.cancel()
        error = nil; note = nil; missed = 0; status = text; busy = true
        withAnimation(.schifta) { stage = .reading }
    }

    private func enter(_ list: [Draft]) async {
        // Reihenfolge zählt: Einsätze brauchen Personen, also erst Team, dann Objekte.
        let order = ImportKind.allCases
        drafts = list.sorted { (order.firstIndex(of: $0.kind) ?? 0) < (order.firstIndex(of: $1.kind) ?? 0) }
        await check()
        busy = false
        Haptics.notify(.success)
        withAnimation(.schifta) { stage = drafts.isEmpty ? .ways : .review }
    }

    func check() async {
        guard let d = draft else { return }
        guard missing.isEmpty else { checks = []; return }
        do {
            let r: CheckReply = try await post(["action": "check", "kind": d.kind.rawValue, "mapping": d.mapping, "rows": d.rows])
            withAnimation(.schifta) { checks = r.checks; checkFailed = false }
        } catch { self.error = error.localizedDescription; checkFailed = true }
    }

    /// Prüfen noch einmal anstoßen, zum Beispiel wenn das Netz weg war.
    func recheck() {
        busy = true; error = nil
        Task { await check(); busy = false }
    }

    func setColumn(_ key: String, _ column: Int?) {
        guard !drafts.isEmpty else { return }
        if column == -1 {
            // Spalte gibt es in der Datei nicht: leere anlegen und in der Liste ausfüllen.
            drafts[0].headers.append("")
            for i in drafts[0].rows.indices { drafts[0].rows[i].append("") }
            drafts[0].mapping[key] = drafts[0].headers.count - 1
        } else {
            drafts[0].mapping[key] = column
        }
        recheck()
    }

    func setKind(_ kind: ImportKind) {
        guard let d = draft, d.kind != kind else { return }
        busy = true
        Task {
            do {
                drafts[0] = try await analyze(Self.csv([d.headers] + d.rows), name: d.fileName.hasSuffix(".csv") ? d.fileName : d.fileName + ".csv", kind: kind)
                await check()
            } catch { self.error = error.localizedDescription }
            busy = false
        }
    }

    func save(_ index: Int, _ values: [String: String]) {
        guard let d = draft, d.rows.indices.contains(index) else { return }
        for (key, value) in values {
            if drafts[0].mapping[key] == nil {
                if value.isEmpty { continue }
                drafts[0].headers.append("")
                for i in drafts[0].rows.indices { drafts[0].rows[i].append("") }
                drafts[0].mapping[key] = drafts[0].headers.count - 1
            }
            if let c = drafts[0].mapping[key] { drafts[0].rows[index][c] = value }
        }
        recheck()
    }

    /// Namen aus dem Plan, die im Team fehlen: einmal fragen statt in jeder Zeile.
    var strangers: [String] {
        var out: [String] = []
        for c in checks where c.errors.contains(where: { $0.hasPrefix("Mitarbeiter „") }) {
            let n = (c.values["employee"] ?? "").trimmingCharacters(in: .whitespaces)
            if !n.isEmpty, !out.contains(n) { out.append(n) }
        }
        return out
    }

    /// Zuordnung Name → E-Mail. Neue Personen legt der Server zuerst an (ohne Einladung).
    func assign(_ who: [String: String], known: Set<String>, _ state: AppState) {
        guard let d = draft, let column = d.mapping["employee"], !busy else { return }
        let clean = who.compactMapValues { v -> String? in
            let m = v.trimmingCharacters(in: .whitespaces).lowercased()
            return m.contains("@") && m.contains(".") ? m : nil
        }
        guard !clean.isEmpty else { error = T("Bitte eine gültige E-Mail eintragen."); Haptics.notify(.warning); return }
        let fresh = clean.filter { !known.contains($0.value) }
        guard fresh.isEmpty || consent else {
            error = T("Für neue Personen brauche ich erst unten dein Ja, dass du die Daten übertragen darfst.")
            Haptics.notify(.warning)
            return
        }
        busy = true; error = nil
        Task {
            do {
                if !fresh.isEmpty {
                    let rows = fresh.map { [$0.key, $0.value] }
                    let r: RunReply = try await post(["action": "run", "kind": "employees", "mapping": ["name": 0, "email": 1], "rows": rows, "offset": 0,
                                                     "fileName": "Aus der Vorschau ergänzt", "source": source?.id ?? "bild", "rowsTotal": rows.count,
                                                     "consent": true, "defaultDecision": "skip", "final": true], timeout: 120)
                    finished.append(Finished(id: r.batchId, kind: .employees, counts: r.batch?.counts ?? Counts()))
                    await state.refreshCompany()
                }
                for i in drafts[0].rows.indices where drafts[0].rows[i].indices.contains(column) {
                    if let mail = clean[drafts[0].rows[i][column].trimmingCharacters(in: .whitespaces)] { drafts[0].rows[i][column] = mail }
                }
                await check()
                Haptics.notify(.success)
            } catch { self.error = error.localizedDescription; Haptics.notify(.error) }
            busy = false
        }
    }

    func remove(_ index: Int) {
        guard let d = draft, d.rows.indices.contains(index) else { return }
        drafts[0].rows.remove(at: index)
        if drafts[0].rows.isEmpty { next() } else { recheck() }
    }

    // MARK: Übernehmen

    func run(_ state: AppState) {
        guard let d = draft, ready > 0, consent, !busy else { return }
        busy = true; error = nil
        Task {
            var batch: String?
            var counts = Counts()
            do {
                let size = 250
                var offset = 0
                while offset < d.rows.count {
                    let part = Array(d.rows[offset..<min(offset + size, d.rows.count)])
                    let last = offset + size >= d.rows.count
                    var body: [String: Any] = ["action": "run", "kind": d.kind.rawValue, "mapping": d.mapping, "rows": part, "offset": offset,
                                               "fileName": d.fileName, "source": source?.id ?? "excel", "rowsTotal": d.rows.count,
                                               "consent": true, "defaultDecision": updateExisting ? "update" : "skip", "final": last]
                    if let batch { body["batchId"] = batch }
                    let r: RunReply = try await post(body, timeout: 180)
                    batch = r.batchId
                    if let c = r.batch?.counts { counts = c }
                    offset += size
                }
                if let batch { finished.append(Finished(id: batch, kind: d.kind, counts: counts)) }
                Haptics.notify(.success)
                await state.refreshAll()
                busy = false
                next()
            } catch {
                // Ein Teil ist schon drin: er lässt sich rückgängig machen, und die Prüfung zeigt, was noch fehlt.
                if let batch, !finished.contains(where: { $0.id == batch }) { finished.append(Finished(id: batch, kind: d.kind, counts: counts)) }
                let text = error.localizedDescription
                if batch != nil { await check() }
                busy = false
                self.error = text
                Haptics.notify(.error)
            }
        }
    }

    /// Nächste Liste prüfen (jetzt mit den gerade übernommenen Personen und Objekten) oder fertig.
    func next() {
        if !drafts.isEmpty { drafts.removeFirst() }
        checks = []; error = nil; note = nil; updateExisting = false
        guard !drafts.isEmpty else { withAnimation(.schifta) { stage = finished.isEmpty ? .ways : .done }; return }
        recheck()
    }

    /// Eine Ebene zurück: die gelesenen Listen verfallen, Übernommenes bleibt.
    func back() {
        job?.cancel()
        drafts = []; checks = []; error = nil; note = nil; updateExisting = false; checkFailed = false
        withAnimation(.schifta) { stage = .ways }
    }

    func undo(_ f: Finished, _ state: AppState) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                let r: UndoReply = try await post(["action": "undo", "batchId": f.id])
                if let i = finished.firstIndex(where: { $0.id == f.id }) { finished[i].undone = true }
                if let kept = r.kept, !kept.isEmpty { note = T("%d Einträge sind geblieben, weil sie schon benutzt werden.", kept.count) }
                await state.refreshAll()
            } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}

struct ImportFlow: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var start: ImportSource? = nil
    /// Schon gewählte Dateien (aus Aven): sofort lesen statt erst zu fragen.
    var files: [URL] = []
    @StateObject private var model = ImportModel()
    @State private var picks: [PhotosPickerItem] = []
    @State private var choosingFile = false
    @State private var address = ""
    @State private var told = ""
    @State private var hearing = false
    @FocusState private var telling: Bool
    @State private var editing: Row?
    @State private var showColumns = false
    @State private var who: [String: String] = [:]

    private struct Row: Identifiable { let id: Int }

    private var fileTypes: [UTType] {
        [.pdf, .image, .commaSeparatedText, .tabSeparatedText, .plainText, UTType("org.openxmlformats.spreadsheetml.sheet"), UTType("com.apple.ical.ics")].compactMap { $0 }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    switch model.stage {
                    case .source: sourcePage
                    case .ways: waysPage
                    case .reading: readingPage
                    case .review: reviewPage
                    case .done: donePage
                    }
                    if let e = model.error {
                        Label(e, systemImage: "exclamationmark.triangle.fill").font(Typo.strong).foregroundStyle(Palette.danger)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
            }
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom, spacing: 0) { foot }
            .pageBackground()
            .toolbar {
                if model.stage == .review || (model.stage == .ways && start == nil) {
                    HeadItem(.topBarLeading, shift: -10) {
                        Button { Haptics.tap(); if model.stage == .review { model.back() } else { withAnimation(.schifta) { model.error = nil; model.stage = .source } } } label: {
                            HeadIcon("chevron.left")
                        }
                        .accessibilityLabel(T("Zurück")).disabled(model.busy)
                    }
                }
                HeadItem(.topBarTrailing) {
                    Button { dismiss() } label: {
                        HeadIcon("xmark")
                    }
                    .accessibilityLabel(T("Schließen"))
                }
            }
        }
        .onAppear {
            guard model.stage == .source else { return }
            if !files.isEmpty { model.open(files: files) } else if let start { model.choose(start) }
        }
        .onDisappear { model.cancel() }
        .onChange(of: picks) { _, p in
            guard !p.isEmpty else { return }
            model.open(photos: p)
            picks = []
        }
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: fileTypes, allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls): if !urls.isEmpty { model.open(files: urls) }
            case .failure(let e): model.error = e.localizedDescription
            }
        }
        .sheet(item: $editing) { row in
            if let d = model.draft, d.rows.indices.contains(row.id) {
                ImportRowEditor(title: d.kind.title, fields: model.fieldList(d.kind), draft: d, index: row.id,
                                errors: model.checks.indices.contains(row.id) ? model.checks[row.id].errors : [],
                                save: { model.save(row.id, $0) }, remove: { model.remove(row.id) })
                    .presentationDetents(Metrics.tall).schiftaSheet()
            }
        }
        .animation(.schifta, value: hearing)
        .animation(.schifta, value: telling)
        .interactiveDismissDisabled(model.busy)
    }

    /// Die eine Haupttaste bleibt unten angeheftet, auch bei langen Listen (Stefan, 26.12.2026, 17:12).
    @ViewBuilder private var foot: some View {
        if model.stage == .review, model.draft != nil, model.missing.isEmpty, !model.checkFailed {
            footBar {
                Toggle(isOn: $model.consent) { Text(T("Ich darf diese Daten übertragen")).font(Typo.strong).foregroundStyle(Palette.ink) }.tint(Palette.switchOn)
                PrimaryButton(title: model.ready == 1 ? T("1 Eintrag übernehmen") : T("%d Einträge übernehmen", model.ready), isLoading: model.busy,
                              isEnabled: model.ready > 0 && model.consent && !model.busy) { model.run(state) }
            }
        } else if model.stage == .done {
            footBar { PrimaryButton(title: T("Fertig")) { dismiss() } }
        }
    }
    private func footBar<C: View>(@ViewBuilder _ keys: () -> C) -> some View {
        VStack(spacing: 12) { keys() }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 18).padding(.bottom, 8)
            .background {
                LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.96), location: 0.2)], startPoint: .top, endPoint: .bottom)
                    .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
            }
    }

    private func tell() {
        telling = false
        model.open(text: told)
    }

    private func headline(_ strong: String, _ soft: String) -> some View {
        Text("\(Text(strong + " ").foregroundStyle(Palette.ink))\(Text(soft).foregroundStyle(Palette.soft))")
            .font(.pt(26, .heavy)).tracking(-0.6)
            .fixedSize(horizontal: false, vertical: true)
    }

    // MARK: Seiten

    private var sourcePage: some View {
        VStack(alignment: .leading, spacing: 20) {
            if !hearing && !telling { AvenImportArt().transition(.opacity.combined(with: .scale(scale: 0.94))) }
            AvenTalkBox(text: $told, hint: T("Im Team sind Anna und Ben. Wir putzen die Praxis Sommer in der Hauptstraße 5 in Landshut."), button: T("Importieren"), live: $hearing, focus: $telling, go: tell) { EmptyView() }
            headline(T("Oder aus einer App."), T("Dann nehmen wir alles mit."))
            ImportSourceGrid { model.choose($0) }
        }
    }

    private func way(_ symbol: String, _ title: String, _ text: String, main: Bool = false) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.mark(22, .bold)).foregroundStyle(main ? Palette.startGlyph : Palette.live).frame(width: 34)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.pt(19, .heavy)).foregroundStyle(main ? Palette.startGlyph : Palette.ink)
                Text(text).font(Typo.small).foregroundStyle(main ? Palette.startGlyph.opacity(0.75) : Palette.soft).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 0)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(main ? Palette.calm : Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
    }

    private var waysPage: some View {
        VStack(alignment: .leading, spacing: 12) {
            headline(model.source?.name ?? T("Deine Daten"), T("Schick mir, was du hast. Ich trage es für dich ein."))
                .padding(.bottom, 8)
            PhotosPicker(selection: $picks, maxSelectionCount: 10, matching: .images) {
                way("photo.on.rectangle.angled", T("Screenshots"), T("Team, Orte, Pläne oder Zeiten abfotografieren, bis zu 10 Bilder"), main: model.source?.id != "kalender")
            }
            .buttonStyle(PressStyle())
            Button { choosingFile = true } label: { way("tablecells", T("Datei"), T("PDF, Excel, CSV oder Kalender aus der alten App")) }
                .buttonStyle(PressStyle())
            Button {
                if let s = UIPasteboard.general.string, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { model.open(text: s) }
                else { model.error = T("In der Zwischenablage ist gerade kein Text."); Haptics.notify(.warning) }
            } label: { way("doc.on.clipboard", T("Kopierter Text"), T("Aus WhatsApp, Mail oder Notizen kopieren, dann hier tippen")) }
                .buttonStyle(PressStyle())
            NavigationLink { ConnectorsNativeView() } label: { way("powerplug.fill", T("Deine eigene KI"), T("Claude oder ChatGPT verbinden, sie trägt alles ein")) }
                .buttonStyle(PressStyle())
            if model.source?.id == "kalender" {
                VStack(spacing: 10) {
                    TextField(T("Kalender-Adresse (iCal)"), text: $address)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                    PrimaryButton(title: T("Kalender lesen"), isEnabled: address.contains(".")) { model.open(calendar: address) }
                }
                .padding(.top, 8)
            }
        }
    }

    private var readingPage: some View {
        VStack(spacing: 46) {
            AvenIris(size: 170, mood: .thinking)
            Text(model.status).font(.pt(24, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center).contentTransition(.opacity).animation(.schifta, value: model.status)
        }
        .frame(maxWidth: .infinity).padding(.top, 110)
    }

    @ViewBuilder
    private var reviewPage: some View {
        if let d = model.draft {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    Zeichen(name: d.kind.icon, size: 56).id(d.kind)
                    headline("\(d.rows.count) \(d.kind.title).", model.broken > 0 ? T("Bei %d fehlt noch etwas.", model.broken) : T("Passt das so?"))
                }
                if let n = model.note {
                    Label(n, systemImage: "info.circle.fill").font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                if !model.missing.isEmpty || showColumns { columns(d) }
                else {
                    Button { withAnimation(.schifta) { showColumns = true } } label: {
                        Label(T("Spalten oder Art ändern"), systemImage: "slider.horizontal.3").font(Typo.strong).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).padding(.vertical, 10).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
                if model.checkFailed {
                    QuietButton(title: T("Noch einmal"), isLoading: model.busy) { Haptics.tap(); model.recheck() }
                } else if model.missing.isEmpty {
                    if !model.strangers.isEmpty { strangerCard }
                    rowList(d)
                    finish(d)
                }
            }
        }
    }

    private var team: [(name: String, email: String)] {
        var list = (state.company?.members?.items ?? []).filter { $0.memberRole != "client" }.map { (name: $0.displayName, email: $0.email.lowercased()) }
        if let me = state.me, !list.contains(where: { $0.email == me.email.lowercased() }) { list.insert((name: me.name ?? me.email, email: me.email.lowercased()), at: 0) }
        return list
    }

    private var strangerCard: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Wer ist das?")).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                ForEach(model.strangers, id: \.self) { n in
                    let chosen = team.first { $0.email == (who[n] ?? "") }
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(n).font(Typo.strong).foregroundStyle(Palette.ink)
                            Spacer()
                            Menu {
                                Button(T("Neu im Team")) { who[n] = "" }
                                ForEach(team, id: \.email) { p in Button(p.name) { who[n] = p.email } }
                            } label: {
                                HStack(spacing: 6) {
                                    Text(chosen?.name ?? T("Neu im Team")).lineLimit(1)
                                    Image(systemName: "chevron.up.chevron.down").font(.mark(12, .bold))
                                }
                                .font(Typo.strong).foregroundStyle(Palette.ink)
                                .padding(.horizontal, 14).padding(.vertical, 9).background(Palette.fill, in: Capsule())
                            }
                        }
                        if chosen == nil {
                            TextField(T("E-Mail"), text: Binding(get: { who[n] ?? "" }, set: { who[n] = $0 }))
                                .keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                        }
                    }
                }
                if who.contains(where: { model.strangers.contains($0.key) && !$0.value.isEmpty }) {
                    Button {
                        model.assign(who.filter { model.strangers.contains($0.key) }, known: Set(team.map(\.email)), state)
                    } label: {
                        Text(T("Zuordnen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(model.busy)
                }
            }
        }
    }

    private func columns(_ d: ImportModel.Draft) -> some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(T("Das sind")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer()
                    Picker(T("Das sind"), selection: Binding(get: { d.kind }, set: { model.setKind($0) })) {
                        ForEach(ImportKind.allCases) { Text($0.title).tag($0) }
                    }
                }
                ForEach(model.fieldList(d.kind), id: \.key) { f in
                    HStack {
                        Text(f.label + (f.required == true ? " *" : "")).font(Typo.body)
                            .foregroundStyle(f.required == true && d.mapping[f.key] == nil ? Palette.danger : Palette.ink)
                        Spacer()
                        Picker(f.label, selection: Binding(get: { d.mapping[f.key] }, set: { model.setColumn(f.key, $0) })) {
                            Text(T("Keine Spalte")).tag(Int?.none)
                            ForEach(d.headers.indices, id: \.self) { i in
                                Text(d.headers[i].isEmpty ? T("Spalte %d", i + 1) : d.headers[i]).tag(Int?.some(i))
                            }
                            Text(T("Selbst eintragen")).tag(Int?.some(-1))
                        }
                    }
                }
            }
            .tint(Palette.switchOn)
            .disabled(model.busy)
        }
    }

    private func rowList(_ d: ImportModel.Draft) -> some View {
        // Was noch fehlt, steht oben.
        let order = model.checks.indices.sorted { a, b in
            let x = model.checks[a].errors.isEmpty ? 1 : 0, y = model.checks[b].errors.isEmpty ? 1 : 0
            return x == y ? a < b : x < y
        }
        return LazyVStack(spacing: 8) {
            ForEach(order, id: \.self) { i in
                if model.checks.indices.contains(i) {
                    Button { editing = Row(id: i) } label: { rowCard(model.checks[i], d.kind) }.buttonStyle(PressStyle())
                }
            }
        }
        .opacity(model.busy ? 0.5 : 1)
    }

    private func line(_ c: ImportModel.Check, _ kind: ImportKind) -> (String, String) {
        let v = c.values
        func join(_ keys: [String]) -> String { keys.compactMap { v[$0] }.filter { !$0.isEmpty }.joined(separator: ", ") }
        switch kind {
        case .employees:
            let name = v["name"].flatMap { $0.isEmpty ? nil : $0 } ?? [v["firstName"], v["lastName"]].compactMap { $0 }.joined(separator: " ")
            return (name, join(["email", "phone"]))
        case .customers: return (v["name"] ?? "", join(["contact", "city"]))
        case .sites: return (v["name"] ?? "", join(["street", "zip", "city"]))
        case .schedule, .times:
            let span = [v["start"], v["end"]].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "–")
            return (v["employee"] ?? "", [v["date"] ?? "", span, v["site"] ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
        case .tasks: return (v["title"] ?? "", join(["site", "employee", "date"]))
        }
    }

    private func rowCard(_ c: ImportModel.Check, _ kind: ImportKind) -> some View {
        let t = line(c, kind)
        let bad = !c.errors.isEmpty
        return HStack(spacing: 12) {
            Image(systemName: bad ? "exclamationmark.circle.fill" : (c.duplicate != nil ? "equal.circle.fill" : "checkmark.circle.fill"))
                .font(.mark(22, .bold)).foregroundStyle(bad ? Palette.danger : (c.duplicate != nil ? Palette.faint : Palette.live))
            VStack(alignment: .leading, spacing: 2) {
                Text(t.0.isEmpty ? T("Ohne Namen") : t.0).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                if let hint = c.errors.first ?? c.duplicate?.label ?? (t.1.isEmpty ? c.warnings.first : t.1) {
                    Text(hint).font(Typo.small).foregroundStyle(bad ? Palette.danger : Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
            }
            Spacer(minLength: 0)
            Image(systemName: "pencil").font(.mark(14, .bold)).foregroundStyle(Palette.faint)
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(22)
    }

    private func finish(_ d: ImportModel.Draft) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            if model.known > 0 {
                Toggle(isOn: $model.updateExisting) { Text(T("%d gibt es schon, aktualisieren", model.known)).font(Typo.strong).foregroundStyle(Palette.ink) }
            }
            Button { model.next() } label: {
                Text(T("Diese Liste auslassen")).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(PressStyle()).disabled(model.busy)
        }
        .tint(Palette.switchOn)
        .padding(.top, 8)
    }

    private var donePage: some View {
        VStack(alignment: .leading, spacing: 18) {
            Zeichen(name: "i3d-pokal", size: 116).frame(maxWidth: .infinity)
            headline(T("Alles drin."), model.finished.contains { $0.kind == .employees && !$0.undone }
                     ? T("Dein Team ist angelegt, aber noch nicht eingeladen. Das machst du, wenn du so weit bist.")
                     : T("Passt etwas nicht, machst du es hier rückgängig."))
            if let n = model.note { Text(n).font(Typo.small).foregroundStyle(Palette.soft) }
            ForEach(model.finished) { f in
                HStack(spacing: 14) {
                    Image(f.kind.icon).resizable().scaledToFit().frame(width: 40, height: 40).opacity(f.undone ? 0.4 : 1)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(f.kind.title).font(Typo.strong).foregroundStyle(Palette.ink).strikethrough(f.undone)
                        Text(f.undone ? T("Rückgängig gemacht") : result(f.counts)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                    if !f.undone {
                        Button { model.undo(f, state) } label: {
                            Text(T("Rückgängig")).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                                .padding(.horizontal, 14).padding(.vertical, 9).background(Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(model.busy)
                    }
                }
                .padding(16).cardGround(26)
            }
            Button { withAnimation(.schifta) { model.error = nil; model.consent = false; model.stage = .ways } } label: {
                Text(T("Noch etwas übernehmen")).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(PressStyle())
        }
    }

    private func result(_ c: ImportModel.Counts) -> String {
        var parts = [T("%d neu", c.created ?? 0)]
        if let u = c.updated, u > 0 { parts.append(T("%d aktualisiert", u)) }
        if let s = c.skipped, s > 0 { parts.append(T("%d ausgelassen", s)) }
        if let f = c.failed, f > 0 { parts.append(T("%d nicht übernommen", f)) }
        return parts.joined(separator: ", ")
    }
}

/// Eine Zeile ergänzen, z. B. die fehlende E-Mail oder Postleitzahl.
private struct ImportRowEditor: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    let fields: [ImportModel.Field]
    let draft: ImportModel.Draft
    let index: Int
    let errors: [String]
    let save: ([String: String]) -> Void
    let remove: () -> Void
    @State private var values: [String: String] = [:]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(errors, id: \.self) { Label($0, systemImage: "exclamationmark.circle.fill").font(Typo.strong).foregroundStyle(Palette.danger) }
                    ForEach(fields, id: \.key) { f in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(f.label).font(.pt(15, .bold)).foregroundStyle(Palette.soft)
                            TextField(f.label, text: Binding(get: { values[f.key] ?? "" }, set: { values[f.key] = $0 }))
                                .keyboardType(f.key == "email" ? .emailAddress : (f.key == "zip" ? .numberPad : .default))
                                .textContentType(f.key == "email" ? .emailAddress : nil)
                                .textInputAutocapitalization(f.key == "email" ? .never : .words)
                                .autocorrectionDisabled()
                                .fieldStyle()
                        }
                    }
                    Button { remove(); dismiss() } label: {
                        Text(T("Zeile weglassen")).font(Typo.strong).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(PressStyle())
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.vertical, 16)
            }
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                PrimaryButton(title: T("Speichern")) { save(values); dismiss() }
                    .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 8)
                    .background {
                        LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.96), location: 0.24)], startPoint: .top, endPoint: .bottom)
                            .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                    }
            }
            .pageBackground()
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                HeadItem(.topBarTrailing) {
                    Button { dismiss() } label: { HeadIcon("xmark") }
                        .accessibilityLabel(T("Schließen"))
                }
            }
        }
        .onAppear {
            for f in fields { if let c = draft.mapping[f.key], draft.rows[index].indices.contains(c) { values[f.key] = draft.rows[index][c] } }
        }
    }
}
