import SwiftUI
import PhotosUI

// MARK: - Unfall melden (`GET/POST/PATCH /api/incidents`, Web: IncidentsView.tsx)
// Stefan, 17.12.2026: Verletzung oder Beinahe-Unfall mit Fotos melden, die Leitung sieht es sofort und setzt den Stand.
// Die App dokumentiert nur und gibt keine Rechtsauskunft.

struct IncidentItem: Decodable, Identifiable, Hashable {
    var id: String
    var kind: String
    var userName: String?
    var userEmail: String?
    var occurredAt: String
    var siteName: String?
    var place: String?
    var description: String
    var injury: String?
    var severity: String?
    var care: String?
    var careName: String?
    var unfit: Bool?
    var witnesses: String?
    var insurance: String?
    var status: String
    var adminNote: String?
    var photoCount: Int?
    var photos: [String]?
}

struct IncidentsResponse: Decodable {
    struct Me: Decodable { var role: String? }
    var me: Me?
    var incidents: LossyList<IncidentItem>?
}

private enum Incident {
    static let kinds = ["unfall", "wegeunfall", "beinahe"]
    static func kind(_ k: String) -> String {
        switch k { case "wegeunfall": return T("Wegeunfall"); case "beinahe": return T("Beinahe-Unfall"); default: return T("Arbeitsunfall") }
    }
    static let statuses = ["neu", "pruefung", "versicherung", "abgeschlossen"]
    static func status(_ s: String) -> String {
        switch s { case "pruefung": return T("In Prüfung"); case "versicherung": return T("Bei Versicherung gemeldet"); case "abgeschlossen": return T("Abgeschlossen"); default: return T("Neu") }
    }
    static func tone(_ s: String) -> TagTone { s == "neu" ? .yellow : s == "abgeschlossen" ? .green : .blue }
    static func severity(_ s: String?) -> String {
        switch s { case "mittel": return T("Mittel"); case "schwer": return T("Schwer"); default: return T("Leicht") }
    }
    static func care(_ c: String?) -> String {
        switch c { case "erstehilfe": return T("Erste Hilfe"); case "arzt": return T("Beim Arzt"); case "krankenhaus": return T("Krankenhaus"); default: return T("Nichts nötig") }
    }
}

struct IncidentsNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: IncidentsResponse?
    @State private var loaded = false
    @State private var failed = false
    /// Offenes Blatt mit der Art, mit der es anfängt.
    @State private var reporting: Report?
    private struct Report: Identifiable { var id: String }
    @State private var shown: IncidentItem?

    private var lead: Bool { res?.me?.role == "lead" }
    private var items: [IncidentItem] { res?.incidents?.items ?? [] }

    var body: some View {
        AreaShell(title: T("Unfall melden"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, emptyTitle: T("Noch keine Meldung"), emptyText: T("Verletzt oder fast passiert? Melde es mit Fotos. Die Leitung sieht es sofort."),
                  ways: [NelloWay(T("Unfall melden")) { reporting = Report(id: "unfall") }, NelloWay(T("Beinahe-Unfall")) { reporting = Report(id: "beinahe") },
                         NelloWay(T("Wegeunfall")) { reporting = Report(id: "wegeunfall") }], onRefresh: load) {
            // Ruhige Taste statt der blauen: Melden bleibt mit einem Tipp erreichbar, das Plus oben tut dasselbe (Stefan, 30.12.2026, 21:13).
            QuietButton(title: T("Unfall melden")) { Haptics.tap(); reporting = Report(id: "unfall") }
            Text(T("Bei einem Notfall zuerst die 112 rufen. Danach meldest du es hier.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.vertical, 4)
            SectionTitle(text: lead ? T("Meldungen der Firma") : T("Deine Meldungen")).padding(.top, 8)
            ForEach(items) { i in
                Button { Haptics.tap(); shown = i } label: {
                    Card(padding: 18) {
                        HStack(alignment: .top, spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(Incident.kind(i.kind) + (lead ? " · " + Who.shown(i.userName ?? "", i.userEmail) : "")).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text([Fmt.stamp(iso: i.occurredAt), i.siteName ?? "", i.photoCount == 1 ? T("1 Foto") : (i.photoCount ?? 0) > 1 ? T("%d Fotos", i.photoCount ?? 0) : ""].filter { !$0.isEmpty }.joined(separator: ", "))
                                    .font(Typo.small).foregroundStyle(Palette.soft)
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 8)
                            // Neu ist gelb, fertig grün, dazwischen blau: dieselben Schilder wie in den Nachrichten.
                            StateTag(text: Incident.status(i.status), tone: Incident.tone(i.status))
                        }
                    }
                }.buttonStyle(PressStyle())
            }
        }
        .toolbar {
            HeadItem(.topBarTrailing) {
                Button { Haptics.tap(); reporting = Report(id: "unfall") } label: { HeadIcon("plus") }.accessibilityLabel(T("Unfall melden"))
            }
        }
        .sheet(item: $reporting, onDismiss: { Task { await load() } }) { r in IncidentReportSheet(start: r.id).fittedSheet() }
        .sheet(item: $shown, onDismiss: { Task { await load() } }) { i in IncidentDetailSheet(item: i, lead: lead).fittedSheet() }
        .task { await load() }
        // Die Pille unten nimmt den Satz entgegen (NelloDesk, 02.01.2027). Unfälle bleiben auf dem Gerät: nur Diktat, kein Modell.
        .nelloInput(T("Sprich oder schreib, was passiert ist"), topic: "unfall", field: "description") { _ in reporting = Report(id: "unfall") }
    }

    private func load() async {
        do { let r: IncidentsResponse = try await state.api.get("api/incidents", cacheKey: "incidents"); withAnimation(.schifta) { res = r }; failed = false }
        catch {
            if res == nil { res = state.api.cached(IncidentsResponse.self, key: "incidents") }
            failed = res == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}

// MARK: - Melden

struct IncidentReportSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    /// Mit welcher Art das Blatt anfängt.
    var start = "unfall"
    @State private var kind = "unfall"
    @State private var when = Date()
    @State private var site = ""
    @State private var place = ""
    @State private var what = ""
    @State private var injury = ""
    @State private var severity = "leicht"
    @State private var care = "keine"
    @State private var careName = ""
    @State private var unfit = false
    @State private var witnesses = ""
    @State private var insurance = ""
    @State private var photos: [String] = []
    @State private var pick: [PhotosPickerItem] = []
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?
    @State private var sent = false
    @State private var camera = false
    @State private var library = false
    @State private var open = ""
    private struct Ok: Decodable {}
    /// Angefangenes überlebt ein weggewischtes Blatt, nur im Arbeitsspeicher.
    private struct Kept {
        var kind, site, place, what, injury, severity, care, careName, witnesses, insurance: String
        var when: Date; var unfit: Bool; var photos: [String]
    }

    private var ready: Bool { !what.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var injured: Bool { kind != "beinahe" }
    private var dayName: String { Calendar.current.isDateInToday(when) ? T("Heute") : Calendar.current.isDateInYesterday(when) ? T("Gestern") : Fmt.dayShort(when) }

    var body: some View {
        FormSheet(title: "", button: T("Melden"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            NelloFill(topic: "unfall", ask: T("Was ist passiert?"), hint: T("Um 8 in der Praxis auf der nassen Treppe ausgerutscht, Handgelenk verstaucht, Kerstin war dabei"), live: $hearing, known: { site.isEmpty ? [:] : ["siteName": site] }) { f in
                if let k = f.words("kind") { kind = k }
                if let t = f.words("occurredAt").flatMap({ ISODate.parse($0) }), t <= Date() { when = t }
                if let n = f.words("siteName") { site = n }
                if let x = f.words("place") { place = x }
                if let x = f.words("description") { what = x }
                if let x = f.words("injury") { injury = x }
                if let x = f.words("severity") { severity = x }
                if let x = f.words("care") { care = x }
                if let x = f.words("careName") { careName = x }
                if let x = f.yes("unfit") { unfit = x }
                if let x = f.words("witnesses") { witnesses = x }
            }
            Text(T("Bei einem Notfall zuerst die 112 rufen. Danach meldest du es hier.")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
            VStack(spacing: 8) {
                FormPair(left: FormCell(id: "kind", label: T("Art"), value: Incident.kind(kind)), right: injured ? FormCell(id: "bad", label: T("Wie schlimm?"), value: Incident.severity(severity)) : nil, open: $open) { o in
                    if o == "kind" { TileChoices(items: Incident.kinds.map { ($0, Incident.kind($0)) }, at: kind, columns: 1) { kind = $0; open = "" } }
                    else { TileChoices(items: ["leicht", "mittel", "schwer"].map { ($0, Incident.severity($0)) }, at: severity) { severity = $0; open = "" } }
                }
                FormPair(left: FormCell(id: "time", label: T("Uhrzeit"), value: Fmt.time(when), big: true), right: FormCell(id: "day", label: T("Tag"), value: dayName), open: $open) { o in
                    if o == "time" {
                        DatePicker("", selection: $when, in: ...Date(), displayedComponents: .hourAndMinute).datePickerStyle(.wheel).labelsHidden().frame(maxWidth: .infinity).frame(height: 160).clipped()
                    } else {
                        DatePicker("", selection: $when, in: ...Date(), displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn).frame(height: 340, alignment: .top).transaction { $0.animation = nil }
                    }
                }
                if !state.sites.isEmpty {
                    FormCard {
                        FormRow(id: "site", symbol: "i3d-objekte", title: T("Objekt"), value: site, open: $open) {
                            WrapRow(spacing: 8) { ForEach(state.sites) { s in PickChip(title: s.name, on: site == s.name, go: { site = site == s.name ? "" : s.name; open = "" }) { SitePhotoBadge(name: s.name, size: 28).padding(.leading, -8) } } }
                        }
                    }
                }
                TextField(T("Wo genau? (Treppe, Raum, Straße …)"), text: $place).fieldStyle()
                TextField(T("Beschreibe kurz, was passiert ist"), text: $what, axis: .vertical).lineLimit(3...10).fieldStyle()
            }
            if injured {
                VStack(alignment: .leading, spacing: 12) {
                    Text(T("Verletzung")).sectionHead()
                    VStack(spacing: 8) {
                        TextField(T("Zum Beispiel Handgelenk verstaucht"), text: $injury, axis: .vertical).lineLimit(1...8).fieldStyle()
                        FormCard {
                            FormRow(id: "care", symbol: "i3d-unfall", title: T("Versorgung"), value: Incident.care(care), open: $open) {
                                TileChoices(items: ["keine", "erstehilfe", "arzt", "krankenhaus"].map { ($0, Incident.care($0)) }, at: care, columns: 2) { care = $0; open = "" }
                            }
                        }
                        if care == "arzt" || care == "krankenhaus" { TextField(T("Name von Arzt oder Klinik"), text: $careName).fieldStyle().transition(.opacity) }
                        FormToggle(title: T("Ich bin deswegen arbeitsunfähig"), on: $unfit)
                        TextField(T("Krankenkasse oder Berufsgenossenschaft, wenn bekannt"), text: $insurance, axis: .vertical).lineLimit(1...3).fieldStyle()
                    }
                }
            }
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Zeugen")).sectionHead()
                TextField(T("Name, wenn jemand dabei war"), text: $witnesses).fieldStyle()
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
                        if photos.count < 4 {
                            // Direkt nach dem Unfall zählt die Kamera; die Mediathek steht daneben.
                            Menu {
                                Button { camera = true } label: { Label(T("Foto aufnehmen"), systemImage: "camera") }
                                Button { library = true } label: { Label(T("Foto wählen"), systemImage: "photo.on.rectangle") }
                            } label: {
                                Image(systemName: "camera.fill").font(.mark(20, .bold)).foregroundStyle(Palette.ink)
                                    .frame(width: 84, height: 84).background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain).menuOrder(.fixed).accessibilityLabel(T("Foto hinzufügen"))
                        }
                    }
                }
                Text(T("Verletzung, Unfallstelle, Gegenstand: bis zu 4 Fotos.")).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
        .onChange(of: pick) { _, items in if !items.isEmpty { Task { await add(items) } } }
        .photosPicker(isPresented: $library, selection: $pick, maxSelectionCount: max(1, 4 - photos.count), matching: .images)
        .fullScreenCover(isPresented: $camera) {
            CameraView { image, _ in
                guard let image, photos.count < 4 else { return }
                if let url = PhotoEncoder.dataURL(from: image, maxSide: 1400, quality: 0.75) { photos.append(url) } else { error = T("Das Foto ließ sich nicht speichern.") }
            }
            .ignoresSafeArea()
        }
        .onAppear { kind = start; recall() }
        .onDisappear {
            Unsent.keep("unfall", sent || (what.isEmpty && injury.isEmpty && place.isEmpty && photos.isEmpty) ? nil
                        : Kept(kind: kind, site: site, place: place, what: what, injury: injury, severity: severity, care: care, careName: careName, witnesses: witnesses, insurance: insurance, when: when, unfit: unfit, photos: photos))
        }
    }

    private func recall() {
        guard let k = Unsent.take("unfall", as: Kept.self) else { return }
        kind = k.kind; site = k.site; place = k.place; what = k.what; injury = k.injury; severity = k.severity; care = k.care; careName = k.careName
        witnesses = k.witnesses; insurance = k.insurance; when = k.when; unfit = k.unfit; photos = k.photos
    }

    private func block<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).sectionHead()
            c()
        }
    }

    private func add(_ items: [PhotosPickerItem]) async {
        for item in items {
            guard photos.count < 4 else { break }
            // Ein Bild, das sich nicht lesen lässt, fehlt nicht still.
            guard let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75) else { error = T("Das Foto ließ sich nicht speichern."); continue }
            photos.append(url)
        }
        pick = []
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["kind": kind, "occurredAt": ISO8601DateFormatter().string(from: when), "description": what, "photos": photos, "witnesses": witnesses]
        if !site.isEmpty { b["siteName"] = site }
        if !place.isEmpty { b["place"] = place }
        if injured {
            b["injury"] = injury; b["severity"] = severity; b["care"] = care; b["unfit"] = unfit; b["insurance"] = insurance
            if care == "arzt" || care == "krankenhaus" { b["careName"] = careName }
        }
        let body = b
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/incidents", body: body); Haptics.notify(.success); sent = true; dismiss(); state.notice = T("Gemeldet. Die Leitung hat einen Hinweis bekommen.") }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

struct IncidentPhoto: View {
    let dataURL: String
    var size: CGFloat = 96
    static func image(_ dataURL: String) -> UIImage? {
        guard let comma = dataURL.firstIndex(of: ","), let d = Data(base64Encoded: String(dataURL[dataURL.index(after: comma)...])) else { return nil }
        return UIImage(data: d)
    }
    var body: some View {
        Group {
            if let img = IncidentPhoto.image(dataURL) {
                Image(uiImage: img).resizable().scaledToFill()
            } else { Palette.fill }
        }
        .frame(width: size, height: size).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// Fotos groß ansehen: blättern, X schließt. Nur aus dem Arbeitsspeicher, nichts landet auf der Platte.
struct IncidentShot: Identifiable { let id = UUID(); let all: [String]; let at: Int }

struct IncidentViewer: View {
    let shot: IncidentShot
    @State private var page: Int
    @Environment(\.dismiss) private var dismiss
    init(shot: IncidentShot) { self.shot = shot; _page = State(initialValue: shot.at) }
    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            TabView(selection: $page) {
                ForEach(Array(shot.all.enumerated()), id: \.offset) { n, p in
                    Group {
                        if let img = IncidentPhoto.image(p) { Image(uiImage: img).resizable().scaledToFit() } else { Image(systemName: "photo").font(.mark(40, .regular)).foregroundStyle(.white.opacity(0.5)) }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity).tag(n)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: shot.all.count > 1 ? .always : .never))
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(.mark(16, .bold)).foregroundStyle(.white)
                    .frame(width: 42, height: 42).background(.white.opacity(0.2), in: Circle())
            }
            .padding(20).accessibilityLabel(T("Schließen"))
        }
    }
}

// MARK: - Ansehen und (Leitung) bearbeiten

struct IncidentDetailSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: IncidentItem
    let lead: Bool
    private struct One: Decodable { var incident: IncidentItem? }
    private struct Ok: Decodable {}
    @State private var full: IncidentItem?
    @State private var status = ""
    @State private var note = ""
    @State private var busy = false
    @State private var error: String?
    /// Die Fotos kamen nicht: sagen und noch einmal anbieten, statt ewig zu drehen.
    @State private var missing = false
    @State private var zoom: IncidentShot?

    private var i: IncidentItem { full ?? item }

    var body: some View {
        FormSheet(title: Incident.kind(i.kind), button: T("Speichern"), ready: lead && !busy, busy: busy, error: error, quiet: !lead, go: save) {
            Text([Fmt.stamp(iso: i.occurredAt), i.siteName ?? "", lead ? Who.shown(i.userName ?? "", i.userEmail) : ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.body).foregroundStyle(Palette.soft)
            Text(i.description).font(Typo.body).foregroundStyle(Palette.ink).lineSpacing(2).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                .textMenu(i.description)
            VStack(alignment: .leading, spacing: 10) {
                row(T("Ort"), i.place)
                row(T("Verletzung"), i.injury)
                if i.kind != "beinahe" {
                    row(T("Wie schlimm?"), Incident.severity(i.severity))
                    row(T("Versorgung"), [Incident.care(i.care), i.careName ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
                }
                row(T("Arbeitsunfähig"), i.unfit == true ? T("Ja") : nil)
                row(T("Zeugen"), i.witnesses)
                row(T("Versicherung"), i.insurance)
                if !lead { row(T("Notiz der Leitung"), i.adminNote) }
            }
            if let photos = full?.photos, !photos.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { ForEach(Array(photos.enumerated()), id: \.offset) { n, p in
                    Button { Haptics.tap(); zoom = IncidentShot(all: photos, at: n) } label: { IncidentPhoto(dataURL: p, size: 120) }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Foto %d", n + 1))
                } } }
            } else if (item.photoCount ?? 0) > 0, full == nil {
                if missing { QuietButton(title: T("Fotos noch einmal laden")) { Task { await load() } } } else { ProgressView() }
            }
            if lead {
                Text(T("Stand")).font(Typo.strong).foregroundStyle(Palette.ink)
                WrapRow(spacing: 8) { ForEach(Incident.statuses, id: \.self) { s in PickChip(Incident.status(s), on: status == s) { status = s } } }
                TextField(T("Notiz, zum Beispiel Aktenzeichen der Versicherung"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
            } else {
                row(T("Stand"), Incident.status(i.status))
            }
        }
        .task {
            status = item.status; note = item.adminNote ?? ""
            await load()
        }
        .fullScreenCover(item: $zoom) { IncidentViewer(shot: $0) }
    }

    private func load() async {
        missing = false
        do {
            let r: One = try await state.api.get("api/incidents", query: ["id": item.id])
            guard let f = r.incident else { missing = true; return }
            // Schon Getipptes bleibt stehen, wenn die Antwort erst danach kommt.
            if status == item.status { status = f.status }
            if note == item.adminNote ?? "" { note = f.adminNote ?? "" }
            full = f
        } catch {
            state.handle(error)
            missing = !(error is CancellationError)
        }
    }

    @ViewBuilder private func row(_ k: String, _ v: String?) -> some View {
        if let v, !v.isEmpty {
            VStack(alignment: .leading, spacing: 1) {
                Text(k).font(Typo.small).foregroundStyle(Palette.soft)
                Text(v).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).textMenu(v)
            }
        }
    }

    private func save() {
        guard lead, !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["id": item.id, "status": status, "adminNote": note]
        Task {
            defer { busy = false }
            do { let _: One = try await state.api.request("PATCH", "api/incidents", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
