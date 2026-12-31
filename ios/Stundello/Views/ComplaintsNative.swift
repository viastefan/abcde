import SwiftUI
import PhotosUI

// MARK: - Beanstandungen (`GET/POST/PATCH /api/complaints`, Web: ComplaintsView.tsx)
// Stefan, 22.12.2026: Etwas ist an einem Objekt nicht in Ordnung. Die Leitung meldet es und gibt es jemandem zum
// Nachbessern, oder das Team meldet es der Leitung. Stand: offen, in Arbeit, erledigt, mit Rückmeldung.

struct ComplaintItem: Decodable, Identifiable, Hashable {
    var id: String
    var fromName: String?
    var siteName: String?
    var room: String?
    var text: String
    var assigneeEmail: String?
    var assigneeName: String?
    var status: String
    var note: String?
    var statusByName: String?
    var statusAt: String?
    var createdAt: String
    var photoCount: Int?
    var photos: [String]?
}

struct ComplaintsResponse: Decodable {
    struct Me: Decodable { var email: String?; var lead: Bool? }
    struct Person: Decodable, Identifiable, Hashable { var email: String; var name: String; var id: String { email } }
    var me: Me?
    var complaints: LossyList<ComplaintItem>?
    var people: [Person]?
    var sites: [String]?
}

private enum ComplaintText {
    static let statuses = ["offen", "in_arbeit", "erledigt"]
    static func status(_ s: String) -> String {
        switch s { case "in_arbeit": return T("In Arbeit"); case "erledigt": return T("Erledigt"); default: return T("Offen") }
    }
    static func place(_ c: ComplaintItem) -> String {
        let p = [c.siteName ?? "", c.room ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
        return p.isEmpty ? T("Ohne Objekt") : p
    }
}

/// Stand als Marke: offen in 10 % Rot, in Arbeit in ruhigem Blau, erledigt grau.
private struct ComplaintTag: View {
    let status: String
    var body: some View {
        let tone: Color = status == "offen" ? Palette.danger : status == "in_arbeit" ? Palette.link : Palette.ink
        Text(ComplaintText.status(status)).font(.pt(13, .heavy)).foregroundStyle(tone).lineLimit(1).fixedSize()
            .padding(.horizontal, 10).padding(.vertical, 5)
            .background(status == "erledigt" ? Palette.fill : tone.opacity(0.10), in: Capsule())
    }
}

struct ComplaintsNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: ComplaintsResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var reporting = false
    @State private var shown: ComplaintItem?

    private var lead: Bool { res?.me?.lead == true }
    private var items: [ComplaintItem] { res?.complaints?.items ?? [] }

    var body: some View {
        AreaShell(title: T("Beanstandungen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, icon: "i3d-beanstandung",
                  emptyTitle: T("Keine Beanstandung"),
                  emptyText: lead ? T("Halte fest, was nicht in Ordnung ist, und gib es jemandem zum Nachbessern.") : T("Etwas ist nicht in Ordnung? Melde es der Leitung, mit Foto."),
                  emptyMore: AnyView(BigButton(title: lead ? T("Beanstandung anlegen") : T("An die Leitung melden"), busy: false) { reporting = true }.padding(.top, 18)), onRefresh: load) {
            // Kein großer blauer Knopf über der Liste: das Plus oben reicht (Stefan, 29.12.2026, 18:43 und 30.12.2026, 21:13).
            SectionTitle(text: lead ? T("Beanstandungen der Firma") : T("Deine Beanstandungen")).padding(.top, 8)
            ForEach(items) { c in
                Button { Haptics.tap(); shown = c } label: {
                    Card(padding: 18) {
                        HStack(alignment: .top, spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(ComplaintText.place(c)).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(c.text).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(2)
                                Text([Fmt.stamp(iso: c.createdAt), T("von %@", c.fromName ?? ""), c.assigneeName.map { T("für %@", $0) } ?? "",
                                      (c.photoCount ?? 0) > 0 ? T("%d Fotos", c.photoCount ?? 0) : ""].filter { !$0.isEmpty }.joined(separator: ", "))
                                    .font(Typo.small).foregroundStyle(Palette.soft)
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 8)
                            ComplaintTag(status: c.status)
                        }
                    }
                }.buttonStyle(PressStyle())
            }
        }
        .toolbar {
            HeadItem(.topBarTrailing) {
                Button { Haptics.tap(); reporting = true } label: { HeadIcon("plus") }.accessibilityLabel(T("Beanstandung anlegen"))
            }
        }
        .sheet(isPresented: $reporting, onDismiss: { Task { await load() } }) {
            ComplaintReportSheet(lead: lead, people: res?.people ?? [], sites: res?.sites ?? state.sites.map(\.name)).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(item: $shown, onDismiss: { Task { await load() } }) { c in
            ComplaintDetailSheet(item: c, lead: lead, mine: (c.assigneeEmail ?? "-").lowercased() == (res?.me?.email ?? "").lowercased(), people: res?.people ?? [])
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .task { await load() }
    }

    private func load() async {
        do { let r: ComplaintsResponse = try await state.api.get("api/complaints", cacheKey: "complaints"); withAnimation(.schifta) { res = r }; failed = false }
        catch {
            if res == nil { res = state.api.cached(ComplaintsResponse.self, key: "complaints") }
            failed = res == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}

// MARK: - Melden

struct ComplaintReportSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let lead: Bool
    let people: [ComplaintsResponse.Person]
    let sites: [String]
    @State private var site: String
    @State private var room: String
    @State private var what = ""
    @State private var who = ""
    @State private var photos: [String] = []
    @State private var pick: [PhotosPickerItem] = []
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?
    /// Aus dem Raum-Schild kommen Objekt und Raum schon mit.
    init(lead: Bool, people: [ComplaintsResponse.Person], sites: [String], site: String = "", room: String = "") {
        self.lead = lead; self.people = people; self.sites = sites
        _site = State(initialValue: site); _room = State(initialValue: room)
    }
    private struct Ok: Decodable {}

    private var ready: Bool { !what.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        FormSheet(title: T("Beanstandung"), button: lead ? T("Anlegen") : T("Melden"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            NelloFill(topic: "beanstandung", hint: T("In der Kita klebt der Boden in der Küche"), live: $hearing, known: { site.isEmpty ? [:] : ["siteName": site] }) { f in
                if let x = f.words("text") { what = x }
                if let x = f.words("siteName"), sites.contains(x) { site = x }
                if let x = f.words("room") { room = x }
            }
            block(T("Was ist nicht in Ordnung?")) { FormHero(hint: T("Beschreibe kurz, was nicht passt"), text: $what) }
            block(T("Objekt")) {
                if !sites.isEmpty { WrapRow(spacing: 8) { ForEach(sites, id: \.self) { s in PickChip(s, on: site == s) { site = site == s ? "" : s } } } }
                TextField(T("Raum oder Stelle"), text: $room).fieldStyle()
            }
            if lead, !people.isEmpty {
                block(T("Wer bessert nach?")) {
                    WrapRow(spacing: 8) {
                        PickChip(T("Noch offen"), on: who.isEmpty) { who = "" }
                        ForEach(people) { p in PickChip(p.name, on: who == p.email) { who = p.email } }
                    }
                }
            }
            block(T("Fotos")) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Array(photos.enumerated()), id: \.offset) { n, p in
                            ZStack(alignment: .topTrailing) {
                                IncidentPhoto(dataURL: p, size: 84)
                                Button { Haptics.tap(); photos.remove(at: n) } label: {
                                    Image(systemName: "xmark").font(.mark(11, .bold)).foregroundStyle(Palette.startGlyph).frame(width: 24, height: 24).background(Palette.calm, in: Circle())
                                }.offset(x: 6, y: -6).accessibilityLabel(T("Foto entfernen"))
                            }.padding(.top, 8).padding(.trailing, 8)
                        }
                        if photos.count < 3 {
                            PhotosPicker(selection: $pick, maxSelectionCount: 3 - photos.count, matching: .images) {
                                Image(systemName: "camera.fill").font(.mark(20, .bold)).foregroundStyle(Palette.ink)
                                    .frame(width: 84, height: 84).background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            }.accessibilityLabel(T("Foto hinzufügen"))
                        }
                    }
                }
            }
        }
        .onChange(of: pick) { _, items in if !items.isEmpty { Task { await add(items) } } }
    }

    private func block<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
            c()
        }
    }

    private func add(_ items: [PhotosPickerItem]) async {
        for item in items {
            guard photos.count < 3, let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75) else { continue }
            photos.append(url)
        }
        pick = []
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["text": what, "photos": photos]
        if !site.isEmpty { b["siteName"] = site }
        if !room.isEmpty { b["room"] = room }
        if lead, !who.isEmpty { b["assigneeEmail"] = who }
        let body = b
        let name = people.first { $0.email == who }?.name
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/complaints", body: body)
                Haptics.notify(.success); dismiss()
                state.notice = !lead ? T("Gemeldet. Die Leitung hat einen Hinweis bekommen.") : name.map { T("Angelegt. %@ hat einen Hinweis bekommen.", $0) } ?? T("Angelegt.")
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

// MARK: - Ansehen, Stand setzen, zuteilen

struct ComplaintDetailSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: ComplaintItem
    let lead: Bool
    /// Mir zugeteilt: ich darf „In Arbeit" und „Erledigt" setzen.
    let mine: Bool
    let people: [ComplaintsResponse.Person]
    private struct One: Decodable { var complaint: ComplaintItem? }
    @State private var full: ComplaintItem?
    @State private var status = ""
    @State private var note = ""
    @State private var who = ""
    @State private var busy = false
    @State private var error: String?

    private var c: ComplaintItem { full ?? item }
    private var canSet: Bool { lead || mine }

    var body: some View {
        FormSheet(title: ComplaintText.place(c), button: T("Speichern"), ready: canSet && !busy, busy: busy, error: error, go: save) {
            Text([Fmt.stamp(iso: c.createdAt), T("von %@", c.fromName ?? ""), c.assigneeName.map { T("für %@", $0) } ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
                .font(Typo.body).foregroundStyle(Palette.soft)
            Text(c.text).font(Typo.body).foregroundStyle(Palette.ink).textMenu(c.text)
            if let photos = full?.photos, !photos.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { ForEach(Array(photos.enumerated()), id: \.offset) { _, p in IncidentPhoto(dataURL: p, size: 120) } } }
            } else if (item.photoCount ?? 0) > 0, full == nil { ProgressView() }
            if canSet {
                Text(T("Stand")).font(Typo.strong).foregroundStyle(Palette.ink)
                WrapRow(spacing: 8) { ForEach(ComplaintText.statuses.filter { lead || $0 != "offen" }, id: \.self) { s in PickChip(ComplaintText.status(s), on: status == s) { status = s } } }
                TextField(T("Rückmeldung schreiben"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
                if lead, !people.isEmpty {
                    Text(T("Wer bessert nach?")).font(Typo.strong).foregroundStyle(Palette.ink)
                    WrapRow(spacing: 8) {
                        PickChip(T("Noch offen"), on: who.isEmpty) { who = "" }
                        ForEach(people) { p in PickChip(p.name, on: who == p.email.lowercased()) { who = p.email.lowercased() } }
                    }
                }
            } else {
                HStack(spacing: 10) { Text(T("Stand")).font(Typo.strong).foregroundStyle(Palette.ink); ComplaintTag(status: c.status) }
                if let n = c.note, !n.isEmpty {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Rückmeldung")).font(Typo.small).foregroundStyle(Palette.soft)
                        Text(n).font(Typo.body).foregroundStyle(Palette.ink)
                    }
                }
            }
        }
        .task {
            status = item.status; note = item.note ?? ""; who = (item.assigneeEmail ?? "").lowercased()
            if let r: One = try? await state.api.get("api/complaints", query: ["id": item.id]), let f = r.complaint {
                full = f; status = f.status; note = f.note ?? ""; who = (f.assigneeEmail ?? "").lowercased()
            }
        }
    }

    private func save() {
        guard canSet, !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["id": item.id, "status": status, "note": note]
        if lead { b["assigneeEmail"] = who }
        let body = b
        Task {
            defer { busy = false }
            do { let _: One = try await state.api.request("PATCH", "api/complaints", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
