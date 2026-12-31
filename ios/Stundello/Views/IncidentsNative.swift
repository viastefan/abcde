import SwiftUI
import PhotosUI

// MARK: - Unfall melden (`GET/POST/PATCH /api/incidents`, Web: IncidentsView.tsx)
// Stefan, 17.12.2026: Verletzung oder Beinahe-Unfall mit Fotos melden, die Leitung sieht es sofort und setzt den Stand.
// Die App dokumentiert nur und gibt keine Rechtsauskunft.

struct IncidentItem: Decodable, Identifiable, Hashable {
    var id: String
    var kind: String
    var userName: String?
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
    @State private var reporting = false
    @State private var shown: IncidentItem?

    private var lead: Bool { res?.me?.role == "lead" }
    private var items: [IncidentItem] { res?.incidents?.items ?? [] }

    var body: some View {
        AreaShell(title: T("Unfall melden"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, icon: "i3d-unfall",
                  emptyTitle: T("Noch keine Meldung"), emptyText: T("Verletzt oder fast passiert? Melde es mit Fotos. Die Leitung sieht es sofort."),
                  // Leere Seite: keine blaue Taste, dafür Nello (Stefan, 31.12.2026, 03:46). Das Blatt füllt sich aus dem, was man ihm erzählt.
                  emptyMore: AnyView(NelloKey(title: T("Mit Nello melden"), symbol: "mic.fill") { reporting = true }.padding(.top, 18)), onRefresh: load) {
            // Ruhige Taste statt der blauen: Melden bleibt mit einem Tipp erreichbar, das Plus oben tut dasselbe (Stefan, 30.12.2026, 21:13).
            QuietButton(title: T("Unfall melden")) { Haptics.tap(); reporting = true }
            Text(T("Bei einem Notfall zuerst die 112 rufen. Danach meldest du es hier.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.vertical, 4)
            SectionTitle(text: lead ? T("Meldungen der Firma") : T("Deine Meldungen")).padding(.top, 8)
            ForEach(items) { i in
                Button { Haptics.tap(); shown = i } label: {
                    Card(padding: 18) {
                        HStack(alignment: .top, spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(Incident.kind(i.kind) + (lead ? " · " + (i.userName ?? "") : "")).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text([Fmt.stamp(iso: i.occurredAt), i.siteName ?? "", (i.photoCount ?? 0) > 0 ? (i.photoCount == 1 ? T("1 Foto") : T("%d Fotos", i.photoCount ?? 0)) : ""].filter { !$0.isEmpty }.joined(separator: ", "))
                                    .font(Typo.small).foregroundStyle(Palette.soft)
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 8)
                            Text(Incident.status(i.status)).font(.pt(13, .heavy)).foregroundStyle(Palette.ink)
                                .padding(.horizontal, 10).padding(.vertical, 5).background(Palette.fill, in: Capsule())
                        }
                    }
                }.buttonStyle(PressStyle())
            }
        }
        .toolbar {
            HeadItem(.topBarTrailing) {
                Button { Haptics.tap(); reporting = true } label: { HeadIcon("plus") }.accessibilityLabel(T("Unfall melden"))
            }
        }
        .sheet(isPresented: $reporting, onDismiss: { Task { await load() } }) { IncidentReportSheet().presentationDetents(Metrics.tall).schiftaSheet() }
        .sheet(item: $shown, onDismiss: { Task { await load() } }) { i in IncidentDetailSheet(item: i, lead: lead).presentationDetents(Metrics.tall).schiftaSheet() }
        .task { await load() }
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
    private struct Ok: Decodable {}

    private var ready: Bool { !what.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var injured: Bool { kind != "beinahe" }

    var body: some View {
        FormSheet(title: T("Unfall melden"), button: T("Melden"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            Text(T("Bei einem Notfall zuerst die 112 rufen. Danach meldest du es hier.")).font(Typo.body).foregroundStyle(Palette.soft)
            NelloFill(topic: "unfall", hint: T("Um 8 in der Praxis auf der nassen Treppe ausgerutscht, Handgelenk verstaucht, Kerstin war dabei"), live: $hearing, known: { site.isEmpty ? [:] : ["siteName": site] }) { f in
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
            block(T("Art")) { WrapRow(spacing: 8) { ForEach(Incident.kinds, id: \.self) { k in PickChip(Incident.kind(k), on: kind == k) { kind = k } } } }
            block(T("Wann")) { DatePicker("", selection: $when, in: ...Date(), displayedComponents: [.date, .hourAndMinute]).labelsHidden().tint(Palette.ink) }
            block(T("Objekt")) {
                if !state.sites.isEmpty { WrapRow(spacing: 8) { ForEach(state.sites) { s in PickChip(s.name, on: site == s.name) { site = site == s.name ? "" : s.name } } } }
                TextField(T("Wo genau? (Treppe, Raum, Straße …)"), text: $place).fieldStyle()
            }
            block(T("Was ist passiert?")) { FormHero(hint: T("Beschreibe kurz, was passiert ist"), text: $what) }
            if injured {
                block(T("Verletzung")) { TextField(T("Zum Beispiel Handgelenk verstaucht"), text: $injury, axis: .vertical).lineLimit(2...8).fieldStyle() }
                block(T("Wie schlimm?")) { WrapRow(spacing: 8) { ForEach(["leicht", "mittel", "schwer"], id: \.self) { s in PickChip(Incident.severity(s), on: severity == s) { severity = s } } } }
                block(T("Versorgung")) {
                    WrapRow(spacing: 8) { ForEach(["keine", "erstehilfe", "arzt", "krankenhaus"], id: \.self) { c in PickChip(Incident.care(c), on: care == c) { care = c } } }
                    if care == "arzt" || care == "krankenhaus" { TextField(T("Name von Arzt oder Klinik"), text: $careName).fieldStyle() }
                }
                Toggle(isOn: $unfit) { Text(T("Ich bin deswegen arbeitsunfähig")).font(Typo.strong).foregroundStyle(Palette.ink) }.tint(Palette.switchOn)
                block(T("Versicherung")) { TextField(T("Krankenkasse oder Berufsgenossenschaft, wenn bekannt"), text: $insurance).fieldStyle() }
            }
            block(T("Zeugen")) { TextField(T("Name, wenn jemand dabei war"), text: $witnesses).fieldStyle() }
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
                            PhotosPicker(selection: $pick, maxSelectionCount: 4 - photos.count, matching: .images) {
                                Image(systemName: "camera.fill").font(.mark(20, .bold)).foregroundStyle(Palette.ink)
                                    .frame(width: 84, height: 84).background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            }.accessibilityLabel(T("Foto hinzufügen"))
                        }
                    }
                }
                Text(T("Verletzung, Unfallstelle, Gegenstand: bis zu 4 Fotos.")).font(Typo.small).foregroundStyle(Palette.soft)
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
            guard photos.count < 4, let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75) else { continue }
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
            do { let _: Ok = try await state.api.request("POST", "api/incidents", body: body); Haptics.notify(.success); dismiss(); state.notice = T("Gemeldet. Die Leitung hat einen Hinweis bekommen.") }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

struct IncidentPhoto: View {
    let dataURL: String
    var size: CGFloat = 96
    var body: some View {
        Group {
            if let comma = dataURL.firstIndex(of: ","), let d = Data(base64Encoded: String(dataURL[dataURL.index(after: comma)...])), let img = UIImage(data: d) {
                Image(uiImage: img).resizable().scaledToFill()
            } else { Palette.fill }
        }
        .frame(width: size, height: size).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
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

    private var i: IncidentItem { full ?? item }

    var body: some View {
        FormSheet(title: Incident.kind(i.kind), button: T("Speichern"), ready: lead && !busy, busy: busy, error: error, go: save) {
            Text([Fmt.stamp(iso: i.occurredAt), i.siteName ?? "", lead ? (i.userName ?? "") : ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.body).foregroundStyle(Palette.soft)
            Text(i.description).font(Typo.body).foregroundStyle(Palette.ink)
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
                ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { ForEach(Array(photos.enumerated()), id: \.offset) { _, p in IncidentPhoto(dataURL: p, size: 120) } } }
            } else if (item.photoCount ?? 0) > 0, full == nil { ProgressView() }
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
            if let r: One = try? await state.api.get("api/incidents", query: ["id": item.id]), let f = r.incident { full = f; status = f.status; note = f.adminNote ?? "" }
        }
    }

    @ViewBuilder private func row(_ k: String, _ v: String?) -> some View {
        if let v, !v.isEmpty {
            VStack(alignment: .leading, spacing: 1) {
                Text(k).font(Typo.small).foregroundStyle(Palette.soft)
                Text(v).font(Typo.body).foregroundStyle(Palette.ink)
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
