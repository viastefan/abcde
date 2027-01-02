import SwiftUI

// MARK: - Beanstandungen (`GET/POST/PATCH /api/complaints`, Web: ComplaintsView.tsx)
// Stefan, 22.12.2026: Etwas ist an einem Objekt nicht in Ordnung. Die Leitung meldet es und gibt es jemandem zum
// Nachbessern, oder das Team meldet es der Leitung. Stand: offen, in Arbeit, erledigt, mit Rückmeldung.

struct ComplaintItem: Decodable, Identifiable, Hashable {
    var id: String
    var fromName: String?
    var fromEmail: String?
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

/// Wer es gemeldet hat: Gesicht, „Ich" oder der Name, dahinter wann, für wen und wie viele Fotos. Eine Zeile.
private struct ComplaintBy: View {
    let c: ComplaintItem
    var photos = true
    /// „für mich" oder „für Anna", leer solange niemand zuständig ist.
    private var target: String {
        guard let name = c.assigneeName, !name.isEmpty else { return "" }
        return Who.shown(name, c.assigneeEmail) == name ? T("für %@", name) : T("für mich")
    }
    var body: some View {
        let name = c.fromName ?? ""
        let more = [Fmt.stamp(iso: c.createdAt), target,
                    photos && (c.photoCount ?? 0) > 0 ? T("%d Fotos", c.photoCount ?? 0) : ""].filter { !$0.isEmpty }.joined(separator: " · ")
        HStack(spacing: 8) {
            if !name.isEmpty {
                Avatar(name: name, size: 24, email: c.fromEmail, opens: false, live: false)
                Text(Who.shown(name, c.fromEmail)).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).layoutPriority(1)
            }
            Text(more).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }
    }
}

struct ComplaintsNativeView: View {
    /// Vom Objekt aus geöffnet: nur, was dort steht.
    var only: String? = nil
    @EnvironmentObject private var state: AppState
    @State private var res: ComplaintsResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var reporting = false
    @State private var shown: ComplaintItem?

    private var lead: Bool { res?.me?.lead == true }
    private var items: [ComplaintItem] {
        let all = res?.complaints?.items ?? []
        guard let only else { return all }
        return all.filter { ($0.siteName ?? "").caseInsensitiveCompare(only) == .orderedSame }
    }

    var body: some View {
        AreaShell(title: T("Beanstandungen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, emptyTitle: T("Keine Beanstandung"),
                  emptyText: lead ? T("Halte fest, was nicht in Ordnung ist, und gib es jemandem zum Nachbessern.") : T("Etwas ist nicht in Ordnung? Melde es der Leitung, mit Foto."),
                  ways: [NelloWay(lead ? T("Beanstandung anlegen") : T("Beanstandung melden")) { reporting = true }], onRefresh: load) {
            // Kein großer blauer Knopf über der Liste: das Plus oben reicht (Stefan, 29.12.2026, 18:43 und 30.12.2026, 21:13).
            SectionTitle(text: lead ? T("Beanstandungen der Firma") : T("Deine Beanstandungen")).padding(.top, 8)
            ForEach(items) { c in
                Button { Haptics.tap(); shown = c } label: {
                    // Neu gesetzt (Stefan, 31.12.2026, 03:39: „besser darstellen"): oben Objekt mit Bild und Stand, darunter der Satz über
                    // die ganze Breite, unten wer und wann. Vorher drückte die Marke rechts den Text in eine schmale Spalte.
                    Card(padding: 16) {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack(spacing: 12) {
                                if let site = c.siteName, !site.isEmpty { SitePhotoBadge(name: site, size: 40, mark: true) }
                                Text(ComplaintText.place(c)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                                Spacer(minLength: 8)
                                ComplaintTag(status: c.status)
                            }
                            Text(c.text).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(3).multilineTextAlignment(.leading)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            ComplaintBy(c: c)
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
            ComplaintReportSheet(lead: lead, people: res?.people ?? [], sites: res?.sites ?? state.sites.map(\.name)).fittedSheet()
        }
        .sheet(item: $shown, onDismiss: { Task { await load() } }) { c in
            ComplaintDetailSheet(item: c, lead: lead, mine: (c.assigneeEmail ?? "-").lowercased() == (res?.me?.email ?? "").lowercased(), people: res?.people ?? [])
                .fittedSheet()
        }
        .task { await load() }
        // Die Pille unten ist hier Nellos Eingabefeld (NelloDesk, 02.01.2027): der Satz füllt das Blatt vor.
        .nelloInput(T("Sag Nello, was nicht stimmt"), topic: "beanstandung") { _ in reporting = true }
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
    @State private var open = ""
    @State private var guessed = false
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
        FormSheet(title: "", button: lead ? T("Anlegen") : T("Melden"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            NelloFill(topic: "beanstandung", ask: T("Was stimmt nicht?"), hint: T("In der Kita klebt der Boden in der Küche"), live: $hearing, known: { site.isEmpty ? [:] : ["siteName": site] }) { f in
                if let x = f.words("text") { what = x }
                if let x = f.words("siteName"), sites.contains(x) { site = x }
                if let x = f.words("room") { room = x }
            }
            VStack(spacing: 8) {
                TextField(T("Beschreibe kurz, was nicht passt"), text: $what, axis: .vertical).lineLimit(3...10).fieldStyle()
                FormCard {
                    if !sites.isEmpty {
                        FormRow(id: "site", symbol: "i3d-objekte", title: T("Objekt"), value: site, open: $open) {
                            WrapRow(spacing: 8) { ForEach(sites, id: \.self) { s in PickChip(title: s, on: site == s, go: { site = site == s ? "" : s; open = "" }) { SitePhotoBadge(name: s, size: 28).padding(.leading, -8) } } }
                        }
                    }
                    if lead, !people.isEmpty {
                        FormRow(id: "who", symbol: "i3d-team", title: T("Wer bessert nach?"), value: people.first { $0.email == who }?.name ?? T("Noch offen"), open: $open) {
                            WrapRow(spacing: 8) {
                                PickChip(T("Noch offen"), on: who.isEmpty) { who = ""; open = "" }
                                ForEach(people) { p in FaceChip(name: p.name, email: p.email, on: who == p.email) { who = p.email; open = "" } }
                            }
                        }
                    }
                }
                TextField(T("Raum oder Stelle"), text: $room).fieldStyle()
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
                            PhotoMenu(most: 3 - photos.count, take: { add($0) }) {
                                Image(systemName: "camera.fill").font(.mark(20, .bold)).foregroundStyle(Palette.ink)
                                    .frame(width: 84, height: 84).background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            }
                        }
                    }
                }
            }
        }
        .onAppear {
            // Wer gerade irgendwo arbeitet, meldet fast immer dieses Objekt.
            guard !guessed, site.isEmpty else { return }
            guessed = true
            if let here = state.activeShift?.label, sites.contains(here) { site = here } else if sites.count == 1 { site = sites[0] }
        }
    }

    private func block<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).sectionHead()
            c()
        }
    }

    private func add(_ images: [UIImage]) {
        for image in images where photos.count < 3 {
            guard let url = PhotoEncoder.dataURL(from: image, maxSide: 1400, quality: 0.75) else { error = T("Das Foto ließ sich nicht speichern."); continue }
            withAnimation(.schifta) { photos.append(url) }
        }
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
    /// Das Nachladen der Fotos ging schief: sagen und anbieten, statt den Ladekreis ewig drehen zu lassen.
    @State private var missed = false
    @State private var viewer: AreaPhoto?

    private var c: ComplaintItem { full ?? item }
    private var canSet: Bool { lead || mine }

    var body: some View {
        // Ohne Recht, den Stand zu setzen, steht auch keine Taste da (vorher eine graue, die nie ging).
        FormSheet(title: (c.siteName ?? "").isEmpty ? T("Ohne Objekt") : c.siteName ?? "", button: T("Speichern"), ready: canSet && !busy, busy: busy, error: error, quiet: !canSet, go: save) {
            if let room = c.room, !room.isEmpty { Text(room).font(.pt(17, .semibold)).foregroundStyle(Palette.soft).padding(.top, -16) }
            // Wer und wann mit Gesicht, der Satz in einer ruhigen Fläche (Stefan, 31.12.2026, 03:39).
            HStack(spacing: 10) {
                ComplaintBy(c: c, photos: false)
                if !canSet { ComplaintTag(status: c.status) }
            }
            .padding(.top, -10)
            Text(c.text).font(.pt(17, .medium)).foregroundStyle(Palette.ink).lineSpacing(2).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(16).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                .textMenu(c.text)
            if let photos = full?.photos, !photos.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Array(photos.enumerated()), id: \.offset) { n, p in
                            Button { viewer = AreaPhoto(id: "\(n)", url: p) } label: { IncidentPhoto(dataURL: p, size: 120) }
                                .buttonStyle(PressStyle()).accessibilityLabel(T("Foto ansehen"))
                        }
                    }
                }
            } else if (item.photoCount ?? 0) > 0, full == nil {
                if missed { QuietButton(title: T("Fotos noch einmal laden")) { Task { await fetch() } } } else { ProgressView() }
            }
            if canSet {
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Stand")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                    // Alle gleich breit in einer Reihe.
                    HStack(spacing: 8) {
                        ForEach(ComplaintText.statuses.filter { lead || $0 != "offen" }, id: \.self) { s in
                            Button { Haptics.select(); withAnimation(.schifta) { status = s } } label: {
                                Text(ComplaintText.status(s)).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
                                    .foregroundStyle(status == s ? Palette.pickedInk : Palette.ink)
                                    .frame(maxWidth: .infinity, minHeight: 42)
                                    .background(status == s ? Palette.picked : Palette.fill, in: Capsule())
                            }
                            .buttonStyle(PressStyle()).accessibilityAddTraits(status == s ? .isSelected : [])
                        }
                    }
                }
                if lead, !people.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(T("Wer bessert nach?")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                        WrapRow(spacing: 8) {
                            PickChip(T("Noch offen"), on: who.isEmpty) { who = "" }
                            ForEach(people) { p in
                                PickChip(title: p.name, on: who == p.email.lowercased(), go: { who = p.email.lowercased() }) {
                                    Avatar(name: p.name, size: 24, email: p.email, opens: false, live: false).padding(.leading, -8)
                                }
                            }
                        }
                    }
                }
                TextField(T("Rückmeldung schreiben"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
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
            await fetch()
        }
        .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
    }

    /// Die ganze Beanstandung mit Fotos. Was inzwischen schon eingetippt wurde, bleibt stehen.
    private func fetch() async {
        missed = false
        do {
            let r: One = try await state.api.get("api/complaints", query: ["id": item.id])
            guard let f = r.complaint else { missed = true; return }
            let untouched = status == item.status && note == (item.note ?? "") && who == (item.assigneeEmail ?? "").lowercased()
            withAnimation(.schifta) { full = f }
            if untouched { status = f.status; note = f.note ?? ""; who = (f.assigneeEmail ?? "").lowercased() }
        } catch {
            if !(error is CancellationError) { missed = true }
            state.handle(error)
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
