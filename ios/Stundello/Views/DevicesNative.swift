import AVKit
import PhotosUI
import SwiftUI

// MARK: - Geräte (`GET/POST/PATCH /api/devices`, Web: DevicesView.tsx)

struct DeviceItem: Decodable, Identifiable, Hashable {
    struct Loan: Decodable, Hashable {
        var siteId: String?; var siteName: String; var from: String; var until: String; var back: String?
        var note: String?; var byName: String?; var returnedAt: String?
        var id: String?
    }
    struct Source: Decodable, Hashable { var title: String; var url: String }
    struct Estimate: Decodable, Hashable {
        var cause: String?; var repairFrom: Double?; var repairTo: Double?; var newFrom: Double?; var newTo: Double?
        var currency: String?; var advice: String?; var why: String?; var sources: [Source]?; var at: String?
    }
    struct Defect: Decodable, Identifiable, Hashable {
        var id: String; var text: String; var photoUrl: String?; var video: ChatFileInfo?; var byName: String?; var at: String; var doneAt: String?; var estimate: Estimate?
    }
    var id: String
    var name: String
    var kind: String
    var siteId: String?
    var siteName: String?
    var maintenanceDate: String?
    var note: String?
    var count: Int?
    var brand: String?
    var model: String?
    var photoUrl: String?
    var steps: [String]?
    var care: [String]?
    var safety: String?
    var manualUrl: String?
    var defects: [Defect]?
    var loan: Loan?
    var loans: [Loan]?
    /// ok | bald | faellig
    var due: String?

    var openDefects: [Defect] { (defects ?? []).filter { $0.doneAt == nil } }
    var maker: String { [brand, model].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ") }
    /// Kurzes Schild am Bild: nur wenn etwas zu tun ist.
    var flag: String? {
        if !openDefects.isEmpty { return T("Defekt") }
        return due == "faellig" ? T("Wartung fällig") : due == "bald" ? T("Wartung bald") : nil
    }
}

struct DeviceGuide: Decodable, Hashable { var kind: String; var steps: [String]; var care: [String]; var safety: String }

/// Objekt mit der Kennung vom Server (`JobSite.id` ist in der App nur der Name).
struct SiteRef: Decodable, Identifiable, Hashable { var id: String; var name: String }

struct DeviceListResponse: Decodable {
    struct Company: Decodable { var sites: LossyList<SiteRef>? }
    struct Me: Decodable { var role: String? }
    var company: Company?
    var me: Me?
    var devices: LossyList<DeviceItem>?
    var kinds: [String]?
    var guides: [DeviceGuide]?
}

private enum Loan {
    static let ways = ["abholen", "bringen", "fahrer"]
    static func way(_ k: String?) -> String {
        k == "bringen" ? T("Wird zurückgebracht") : k == "fahrer" ? T("Fahrer nimmt es mit") : T("Dort abholen")
    }
    static func day(_ key: String?) -> String {
        guard let key, let d = Fmt.date(fromDayKey: String(key.prefix(10))) else { return "" }
        return Fmt.dayMonth(d)
    }
}

private func actPill(_ t: String, filled: Bool = false, _ go: @escaping () -> Void) -> some View {
    Button(action: go) {
        Text(t).font(.pt(15, .heavy)).foregroundStyle(filled ? Palette.pickedInk : Palette.ink).lineLimit(1)
            .padding(.horizontal, 18).frame(minHeight: 44).background(filled ? Palette.picked : Palette.fill, in: Capsule())
    }.buttonStyle(PressStyle())
}

/// Foto aufnehmen oder wählen. Zeigt das gewählte Bild gleich groß an.
struct PhotoPickCard: View {
    @Binding var image: UIImage?
    let label: String
    @State private var camera = false
    @State private var choosing = false
    @State private var item: PhotosPickerItem?

    var body: some View {
        Menu {
            Button { camera = true } label: { Label(T("Foto aufnehmen"), systemImage: "camera") }
            Button { choosing = true } label: { Label(T("Aus Fotos wählen"), systemImage: "photo.on.rectangle") }
            if image != nil { Button(role: .destructive) { image = nil } label: { Label(T("Bild entfernen"), systemImage: "trash") } }
        } label: {
            Color.clear.frame(height: image == nil ? 124 : 220)
                .overlay {
                    if let image { Image(uiImage: image).resizable().scaledToFill() } else {
                        VStack(spacing: 10) {
                            Image(systemName: "camera.fill").font(.mark(26, .bold))
                            Text(label).font(Typo.strong)
                        }.foregroundStyle(Palette.ink)
                    }
                }
                .frame(maxWidth: .infinity)
                .background(Palette.surface)
                .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .photosPicker(isPresented: $choosing, selection: $item, matching: .images)
        .onChange(of: item) { _, i in
            guard let i else { return }
            Task {
                if let d = try? await i.loadTransferable(type: Data.self), let ui = UIImage(data: d) { withAnimation(.schifta) { image = ui } }
                item = nil
            }
        }
        .fullScreenCover(isPresented: $camera) {
            CameraView { ui, _ in if let ui { withAnimation(.schifta) { image = ui } } }.ignoresSafeArea()
        }
    }
}

// MARK: Liste

struct DevicesNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: DeviceListResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var site = ""
    @State private var adding = false
    @State private var reporting = false

    private var all: [DeviceItem] { res?.devices?.items ?? [] }
    private var lead: Bool { res?.me?.role == "lead" }
    private var names: [String] { Array(Set(all.compactMap(\.siteName))).sorted() }
    private var shown: [DeviceItem] { site.isEmpty ? all : all.filter { $0.siteName == site } }

    var body: some View {
        AreaShell(title: T("Geräte"), loaded: loaded, isEmpty: all.isEmpty, failed: failed, icon: "i3d-wischmop",
                  emptyTitle: lead ? T("Das erste Gerät") : T("Noch keine Geräte"),
                  emptyText: lead ? T("Ein Foto reicht. Dein Team sieht dann vor Ort, was da ist und wie man es bedient.") : T("Für deine Objekte ist noch nichts hinterlegt."),
                  // Keine blaue Taste: Nello liest das Gerät aus dem Foto (Stefan, 31.12.2026, 03:49).
                  emptyKey: lead ? AnyView(NelloKey(title: T("Mit Nello anlegen"), symbol: "camera.fill") { adding = true }) : AnyView(QuietButton(title: T("Defekt melden")) { Haptics.tap(); reporting = true }),
                  onRefresh: load) {
            if names.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        PickChip(T("Alle"), on: site.isEmpty) { site = "" }
                        ForEach(names, id: \.self) { n in PickChip(n, on: site == n) { site = n } }
                    }.padding(.horizontal, Metrics.pagePadding)
                }.padding(.horizontal, -Metrics.pagePadding)
            }
            // Ein einzelnes Gerät bekommt die ganze Breite.
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: shown.count == 1 ? 1 : 2), spacing: 12) {
                ForEach(shown) { d in
                    NavigationLink { DeviceDetailView(id: d.id, start: d, res: res) } label: { tile(d) }.buttonStyle(PressStyle())
                }
            }
            Button { Haptics.tap(); reporting = true } label: {
                Label(T("Anderes Gerät melden"), systemImage: "video.badge.plus").font(Typo.strong).foregroundStyle(Palette.ink)
                    .padding(.horizontal, 20).padding(.vertical, 13).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle()).frame(maxWidth: .infinity).padding(.top, 8)
        }
        .toolbar {
            if lead {
                HeadItem(.topBarTrailing) {
                    Button { Haptics.tap(); adding = true } label: { HeadIcon("plus") }.accessibilityLabel(T("Gerät anlegen"))
                }
            }
        }
        .sheet(isPresented: $adding, onDismiss: { Task { await load() } }) {
            DeviceFormSheet(existing: nil, res: res).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(isPresented: $reporting, onDismiss: { Task { await load() } }) {
            DeviceDefectSheet(device: nil, site: site).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .task { await load() }
    }

    private func tile(_ d: DeviceItem) -> some View {
        // Wie auf der Website (31.12.2026, 21:55): das Gerät groß auf der weißen Karte, Name und Ort darunter in der ruhigen Zeile.
        VStack(spacing: 10) {
            Color.clear.frame(height: shown.count == 1 ? 230 : 148)
                .overlay { DeviceArt(kind: d.kind, name: d.name, photo: d.photoUrl).padding(6) }
                .frame(maxWidth: .infinity)
                .overlay(alignment: .topTrailing) {
                    if let n = d.count, n > 1 {
                        Text("\(n)×").font(.pt(14, .heavy)).foregroundStyle(Palette.ink).padding(.horizontal, 10).padding(.vertical, 5).background(Palette.fill, in: Capsule()).accessibilityLabel(T("%d Stück", n))
                    }
                }
                .overlay(alignment: .topLeading) {
                    if let f = d.flag {
                        Text(f).font(.pt(14, .heavy)).foregroundStyle(.white).padding(.horizontal, 10).padding(.vertical, 5)
                            .background(d.due == "bald" && d.openDefects.isEmpty ? Palette.soft : Palette.danger, in: Capsule())
                    } else if let l = d.loan {
                        Text(T("bis %@", Loan.day(l.until))).font(.pt(14, .heavy)).foregroundStyle(Palette.ink).padding(.horizontal, 10).padding(.vertical, 5).background(Palette.fill, in: Capsule())
                    }
                }
            DeviceChip(title: d.name, sub: sub(d), site: shown.count == 1 ? d.loan?.siteName ?? d.siteName : nil)
        }
        .padding(8).padding(.top, 4).frame(maxWidth: .infinity)
        .cardGround(28)
    }

    private func sub(_ d: DeviceItem) -> String {
        if let l = d.loan { return l.siteName }
        return d.siteName ?? (d.maker.isEmpty ? T(d.kind) : d.maker)
    }

    private func load() async {
        do { res = try await state.api.get("api/devices", cacheKey: "devices"); failed = false }
        catch {
            if res == nil { res = state.api.cached(DeviceListResponse.self, key: "devices") }
            failed = res == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}

// MARK: Ein Gerät

struct DeviceDetailView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let id: String
    var start: DeviceItem? = nil
    @State var res: DeviceListResponse?
    @State private var device: DeviceItem?
    @State private var missing = false
    @State private var failed = false
    @State private var sheet: Sheet?
    @State private var askDelete = false
    @State private var estimating: String?
    private enum Sheet: String, Identifiable { case defect, loan, edit; var id: String { rawValue } }
    private struct Ok: Decodable {}

    init(id: String, start: DeviceItem? = nil, res: DeviceListResponse? = nil) {
        self.id = id
        self.start = start
        _res = State(initialValue: res)
        _device = State(initialValue: start)
    }

    private var lead: Bool { res?.me?.role == "lead" }
    private var guide: DeviceGuide? { res?.guides?.first { $0.kind == device?.kind } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                if let d = device { content(d) }
                else if missing { EmptyState(symbol: "wrench.and.screwdriver", title: T("Dieses Gerät gibt es nicht mehr.")) }
                else if failed { LoadFailed { Task { await load() } }.midScreen() }
                else { SkeletonCards(count: 3, height: 130) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .pageBackground()
        .pageTitle(device?.name ?? T("Gerät"))
        .toolbar {
            if lead, device != nil {
                HeadItem(.topBarTrailing) {
                    Menu {
                        Button { sheet = .edit } label: { Label(T("Ändern"), systemImage: "pencil") }
                        Button(role: .destructive) { askDelete = true } label: { Label(T("Entfernen"), systemImage: "trash") }
                    } label: { HeadIcon("ellipsis") }.accessibilityLabel(T("Mehr"))
                }
            }
        }
        .confirmationDialog(T("Gerät entfernen?"), isPresented: $askDelete, titleVisibility: .visible) {
            Button(T("Entfernen"), role: .destructive) { Task { if await patch(["action": "delete"], reload: false) { dismiss() } } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Anleitung, Meldungen und Verleih dieses Geräts sind dann weg.")) }
        .sheet(item: $sheet, onDismiss: { Task { await load() } }) { s in
            Group {
                if let d = device {
                    switch s {
                    case .defect: DeviceDefectSheet(device: d)
                    case .loan: DeviceLoanSheet(device: d, sites: res?.company?.sites?.items ?? [])
                    case .edit: DeviceFormSheet(existing: d, res: res)
                    }
                }
            }.presentationDetents(Metrics.tall).schiftaSheet()
        }
        .refreshable { await load() }
        .task { await load() }
    }

    /// Nie zwei blaue Tasten auf einer Seite (Stefan, 30.12.2026, 03:04): blau ist nur die eine, die gerade am meisten zählt.
    /// Ein offener Defekt der Leitung zuerst, dann die Rückgabe, sonst „Defekt melden".
    private var mainAct: String {
        guard let d = device else { return "melden" }
        if lead, let open = (d.defects ?? []).first(where: { $0.doneAt == nil }) { return "defekt-" + open.id }
        return d.loan != nil ? "zurueck" : "melden"
    }

    @ViewBuilder private func content(_ d: DeviceItem) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            DeviceStage(device: d)
            HStack(spacing: 8) {
                actPill(T("Defekt melden"), filled: mainAct == "melden") { sheet = .defect }
                if d.loan == nil { actPill(T("Ausleihen")) { sheet = .loan } }
            }
            facts(d)
        }
        if let l = d.loan { loan(l) }
        if !(d.defects ?? []).isEmpty {
            section(T("Gemeldet")) { ForEach(d.defects ?? []) { x in defect(x) } }
        }
        let steps = (d.steps ?? []).isEmpty ? guide?.steps ?? [] : d.steps ?? []
        if !steps.isEmpty {
            section(T("So geht es")) {
                // Jeder Schritt eine ruhige Zeile: Nummer in einer kleinen blauen Kachel, Text in normaler Stärke daneben (Stefan, 30.12.2026, 02:46).
                Card {
                    VStack(alignment: .leading, spacing: 16) {
                        ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                            HStack(alignment: .top, spacing: 14) {
                                Text("\(i + 1)").font(.fixed(15, .bold)).monospacedDigit().foregroundStyle(Spark.blue)
                                    .frame(width: 30, height: 30)
                                    .background(Spark.blue.opacity(0.12), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                Text(s).font(.pt(16, .regular)).foregroundStyle(Palette.ink).lineSpacing(3)
                                    .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.top, 4)
                            }
                        }
                    }
                }
                if let warn = (d.safety?.isEmpty == false ? d.safety : guide?.safety) {
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: "exclamationmark.triangle.fill").font(.mark(16, .bold)).foregroundStyle(Palette.danger).padding(.top, 2)
                        Text(warn).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).lineSpacing(2)
                            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 14)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
        }
        let care = (d.care ?? []).isEmpty ? guide?.care ?? [] : d.care ?? []
        if !care.isEmpty {
            section(T("Pflege")) {
                Card { VStack(alignment: .leading, spacing: 12) { ForEach(care, id: \.self) { c in Text(c).font(.pt(16, .regular)).foregroundStyle(Palette.ink).lineSpacing(3).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading) } } }
            }
        }
        if let m = d.manualUrl, let u = URL(string: m) {
            Link(destination: u) { Text(T("Anleitung des Herstellers öffnen")).font(Typo.strong).foregroundStyle(Palette.link) }
        }
        if let past = d.loans, !past.isEmpty {
            section(T("Unterwegs gewesen")) {
                Card {
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(Array(past.prefix(6).enumerated()), id: \.offset) { _, l in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(l.siteName).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(T("%1$@ bis %2$@", Loan.day(l.from), Loan.day(l.returnedAt ?? l.until)) + (l.byName.map { ", " + $0 } ?? "")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                        }
                    }
                }
            }
        }
    }

    private func section<C: View>(_ t: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 12) { SectionTitle(text: t); c() }
    }

    private func facts(_ d: DeviceItem) -> some View {
        var rows: [(String, String)] = [(T("Art"), d.maker.isEmpty ? T(d.kind) : d.maker + ", " + T(d.kind)), (T("Anzahl"), "\(d.count ?? 1)")]
        // Steht es an seinem Platz, sagt das schon die Zeile unter dem Bild.
        if let s = d.siteName, d.loan != nil { rows.append((T("Objekt"), s)) }
        if let m = d.maintenanceDate { rows.append((T("Nächste Wartung"), Loan.day(m))) }
        if let n = d.note, !n.isEmpty { rows.append((T("Notiz"), n)) }
        return FormCard {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, r in
                HStack(alignment: .firstTextBaseline, spacing: 14) {
                    Text(r.0).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer(minLength: 0)
                    Text(r.1).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.trailing)
                }.padding(.horizontal, 20).padding(.vertical, 11)
            }
        }
    }

    private func loan(_ l: DeviceItem.Loan) -> some View {
        let late = l.until < Fmt.dayKey(Date())
        return Card {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 14) {
                    SitePhotoBadge(name: l.siteName, size: 52)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(late ? T("Sollte schon zurück sein") : T("Wieder da am %@", Loan.day(l.until))).font(Typo.strong).foregroundStyle(late ? Palette.danger : Palette.ink)
                        Text(T("Gerade in %1$@, seit %2$@", l.siteName, Loan.day(l.from)) + (l.byName.map { ", " + $0 } ?? "")).font(Typo.small).foregroundStyle(Palette.soft)
                        Text(Loan.way(l.back)).font(Typo.small).foregroundStyle(Palette.soft)
                        if let n = l.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft) }
                    }
                }
                HStack(spacing: 8) {
                    actPill(T("Ist zurück"), filled: mainAct == "zurueck") { Task { await patch(["action": "loanReturn"]) } }
                    actPill(T("Verlängern")) { sheet = .loan }
                }
            }
        }
    }

    private func defect(_ x: DeviceItem.Defect) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top, spacing: 14) {
                    if let u = absoluteURL(x.photoUrl) {
                        SitePicture(url: u) { Palette.fill }.frame(width: 72, height: 72).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        Text(x.text).font(Typo.strong).foregroundStyle(x.doneAt == nil ? Palette.ink : Palette.soft).textMenu(x.text)
                        Text([x.byName ?? "", Loan.day(x.at)].filter { !$0.isEmpty }.joined(separator: ", ") + (x.doneAt == nil ? "" : ", " + T("repariert am %@", Loan.day(x.doneAt)))).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                }
                if let v = x.video { DefectVideoCard(file: v) }
                if let e = x.estimate { estimate(e) }
                if lead, x.doneAt == nil {
                    HStack(spacing: 8) {
                        actPill(T("Ist repariert"), filled: mainAct == "defekt-" + x.id) { Task { await patch(["action": "defectDone", "defectId": x.id]) } }
                        actPill(estimating == x.id ? T("Nello sucht Preise") : x.estimate == nil ? T("Kosten schätzen") : T("Neu schätzen")) { price(x) }.disabled(estimating != nil)
                    }
                }
            }
        }
    }

    @ViewBuilder private func estimate(_ e: DeviceItem.Estimate) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let c = e.cause { Text(c).font(Typo.body).foregroundStyle(Palette.ink) }
            HStack(alignment: .firstTextBaseline) { Text(T("Reparieren")).font(Typo.body).foregroundStyle(Palette.soft); Spacer(); Text(span(e.repairFrom, e.repairTo, e.currency)).font(Typo.strong).foregroundStyle(Palette.ink) }
            HStack(alignment: .firstTextBaseline) { Text(T("Neu kaufen")).font(Typo.body).foregroundStyle(Palette.soft); Spacer(); Text(span(e.newFrom, e.newTo, e.currency)).font(Typo.strong).foregroundStyle(Palette.ink) }
            if let w = e.why { Text(w).font(Typo.body).foregroundStyle(Palette.ink) }
            Text(T("Schätzung von Nello, %@.", Loan.day(e.at))).font(Typo.small).foregroundStyle(Palette.soft)
            ForEach(e.sources ?? [], id: \.url) { s in if let u = URL(string: s.url) { Link(s.title, destination: u).font(.pt(15, .semibold)).foregroundStyle(Palette.link) } }
        }
        .padding(16).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func span(_ a: Double?, _ b: Double?, _ cur: String?) -> String {
        guard let lo = a ?? b, let hi = b ?? a else { return T("nicht gefunden") }
        let unit = cur == "CHF" ? "CHF" : "€"
        let f: (Double) -> String = { $0.formatted(.number.precision(.fractionLength(0...2))) }
        return lo == hi ? f(lo) + " " + unit : T("%1$@ bis %2$@", f(lo), f(hi)) + " " + unit
    }

    private func price(_ x: DeviceItem.Defect) {
        estimating = x.id
        Task {
            do { _ = try await state.api.raw("POST", "api/devices/ai", body: ["action": "estimate", "id": id, "defectId": x.id], timeout: 120); await load() }
            catch { state.notice = state.handle(error) }
            estimating = nil
        }
    }

    @discardableResult
    private func patch(_ extra: [String: Any], reload: Bool = true) async -> Bool {
        var body = extra
        body["id"] = id
        do {
            let _: Ok = try await state.api.request("PATCH", "api/devices", body: body)
            Haptics.notify(.success)
            if reload { await load() }
            return true
        } catch { state.notice = state.handle(error); return false }
    }

    private func load() async {
        // Ohne Netz gilt der gemerkte Stand; gibt es keinen, steht das da statt endlos grauer Karten.
        let fresh: DeviceListResponse? = try? await state.api.get("api/devices", cacheKey: "devices")
        guard let r = fresh ?? (res == nil ? state.api.cached(DeviceListResponse.self, key: "devices") : nil) else { failed = device == nil; return }
        failed = false
        res = r
        let hit = r.devices?.items.first { $0.id == id }
        withAnimation(.schifta) { device = hit; missing = hit == nil }
    }
}

// MARK: Fenster

private struct DeviceDefectSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    /// `nil` = ein Gerät, das noch nicht in der Liste steht (Name wird mit abgefragt).
    let device: DeviceItem?
    var site = ""
    @State private var name = ""
    @State private var text = ""
    @State private var photo: UIImage?
    @State private var video: ChatDraftFile?
    @State private var progress: Double?
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    var body: some View {
        FormSheet(title: T("Was ist kaputt?"), button: T("An die Leitung melden"), ready: (device != nil || !name.trimmingCharacters(in: .whitespaces).isEmpty) && (video != nil || photo != nil || !text.trimmingCharacters(in: .whitespaces).isEmpty), busy: busy, error: error, go: send) {
            if let device {
                Text([device.name, device.siteName ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.body).foregroundStyle(Palette.soft)
            } else {
                TextField(T("Welches Gerät? (z. B. Staubsauger)"), text: $name).fieldStyle()
            }
            DefectVideoPick(video: $video, busy: busy, progress: progress)
            if video == nil { PhotoPickCard(image: $photo, label: T("Oder Foto aufnehmen")) }
            FormHero(hint: T("Zum Beispiel: geht an, saugt aber nicht mehr"), text: $text)
        }
    }
    private func send() {
        guard !busy else { return }
        busy = true; error = nil; progress = nil
        var b: [String: Any] = device.map { ["action": "defect", "id": $0.id, "text": text] } ?? ["action": "defectNew", "name": name, "text": text]
        if device == nil, !site.isEmpty { b["siteName"] = site }
        if let photo, let url = PhotoEncoder.dataURL(from: photo, maxSide: 1400, quality: 0.78) { b["photo"] = url }
        let clip = video
        let base = b
        Task {
            defer { busy = false; progress = nil }
            do {
                var body = base
                if let clip {
                    progress = 0
                    let up = try await ChatFiles.upload(clip, to: "defekt", path: "api/devices/video", api: state.api) { progress = $0 }
                    body["videoId"] = up.id
                }
                let _: Ok = try await state.api.request(device == nil ? "POST" : "PATCH", "api/devices", body: body)
                Haptics.notify(.success); dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Video zur Defekt-Meldung: filmen (höchstens 30 Sekunden) oder aus den Fotos wählen.
struct DefectVideoPick: View {
    @EnvironmentObject private var state: AppState
    @Binding var video: ChatDraftFile?
    let busy: Bool
    let progress: Double?
    @State private var camera = false
    @State private var choosing = false
    @State private var item: PhotosPickerItem?
    @State private var working = false

    var body: some View {
        Group {
            if let video { clip(video) } else { empty }
        }
        .photosPicker(isPresented: $choosing, selection: $item, matching: .videos)
        .onChange(of: item) { _, i in
            guard let i else { return }
            Task {
                working = true
                if let m = try? await i.loadTransferable(type: Movie.self) { await take(m.url) }
                working = false; item = nil
            }
        }
        .fullScreenCover(isPresented: $camera) {
            CameraView(video: true, seconds: 30) { _, url in
                if let url { Task { working = true; await take(url); working = false } }
            }.ignoresSafeArea()
        }
    }

    private func take(_ url: URL) async {
        guard let f = await ChatFiles.video(url) else { state.notice = T("Das Video konnte nicht gelesen werden."); return }
        guard f.data.count <= ChatFiles.limit else { state.notice = T("Das Video ist zu lang. Bitte höchstens 30 Sekunden filmen."); return }
        Haptics.tap()
        withAnimation(.schifta) { video = f }
    }

    private var empty: some View {
        Menu {
            Button { camera = true } label: { Label(T("Video aufnehmen"), systemImage: "video") }
            Button { choosing = true } label: { Label(T("Aus Fotos wählen"), systemImage: "photo.on.rectangle") }
        } label: {
            VStack(spacing: 10) {
                if working { ProgressView().tint(Palette.ink) } else { Image(systemName: "video.fill").font(.mark(28, .bold)) }
                Text(working ? T("Video wird vorbereitet") : T("Video aufnehmen")).font(Typo.strong)
                Text(T("So sieht die Leitung sofort, was los ist")).font(Typo.small).foregroundStyle(Palette.soft)
            }
            // Ruhige Fläche wie beim Foto darunter: blau ist nur die eine Taste unten (Stefan, 30.12.2026, 03:04).
            .foregroundStyle(Palette.ink)
            .frame(maxWidth: .infinity).frame(height: 150)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(working)
    }

    private func clip(_ v: ChatDraftFile) -> some View {
        ZStack {
            if let t = v.thumb { Image(uiImage: t).resizable().scaledToFill() } else { Palette.fill }
            Color.black.opacity(0.28)
            if let progress {
                VStack(spacing: 8) {
                    ProgressView(value: progress).tint(.white).frame(width: 140)
                    Text(T("Wird gesendet")).font(Typo.small).foregroundStyle(.white)
                }
            } else {
                Image(systemName: "play.fill").font(.mark(26, .bold)).foregroundStyle(.white)
                    .frame(width: 60, height: 60).background(.ultraThinMaterial, in: Circle())
            }
        }
        .frame(maxWidth: .infinity).frame(height: 220).clipped()
        .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .overlay(alignment: .topTrailing) {
            if !busy {
                Button { withAnimation(.schifta) { video = nil } } label: {
                    Image(systemName: "xmark").font(.mark(13, .bold)).foregroundStyle(.white)
                        .frame(width: 34, height: 34).background(.black.opacity(0.5), in: Circle())
                }
                .padding(10).accessibilityLabel(T("Video entfernen"))
            }
        }
    }
}

/// Video in der Meldung: Tipp lädt es und spielt es groß ab.
private struct DefectVideoCard: View {
    @EnvironmentObject private var state: AppState
    let file: ChatFileInfo
    @State private var loading = false
    @State private var playing: Playing?
    private struct Playing: Identifiable { let url: URL; var id: String { url.absoluteString } }

    var body: some View {
        Button(action: open) {
            HStack(spacing: 12) {
                ZStack {
                    if loading { ProgressView().tint(.white) } else { Image(systemName: "play.fill").font(.mark(16, .bold)).foregroundStyle(.white) }
                }
                .frame(width: 44, height: 44).background(Palette.calm, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Video ansehen")).font(Typo.strong).foregroundStyle(Palette.ink)
                    if let s = file.sizeLine { Text(s).font(Typo.small).foregroundStyle(Palette.soft) }
                }
                Spacer(minLength: 0)
            }
            .padding(10)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .disabled(loading)
        .fullScreenCover(item: $playing) { u in
            ZStack(alignment: .topTrailing) {
                Color.black.ignoresSafeArea()
                VideoPlayer(player: AVPlayer(url: u.url)).ignoresSafeArea()
                Button { playing = nil } label: {
                    Image(systemName: "xmark").font(.mark(15, .bold)).foregroundStyle(.white)
                        .frame(width: 40, height: 40).background(.black.opacity(0.55), in: Circle())
                }
                .padding(16).accessibilityLabel(T("Schließen"))
            }
        }
    }

    private func open() {
        Haptics.tap()
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("defekt-" + file.id, isDirectory: true)
        let to = dir.appendingPathComponent("Video.mp4")
        if FileManager.default.fileExists(atPath: to.path) { playing = Playing(url: to); return }
        loading = true
        Task {
            defer { loading = false }
            do {
                let (data, _) = try await state.api.raw("GET", "api/devices/video", query: ["id": file.id], timeout: 120)
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                try data.write(to: to)
                playing = Playing(url: to)
            } catch { state.notice = state.handle(error) }
        }
    }
}


private struct DeviceLoanSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let device: DeviceItem
    let sites: [SiteRef]
    @State private var site: SiteRef?
    @State private var until = Date()
    @State private var back = "abholen"
    @State private var note = ""
    @State private var open = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private func plus(_ n: Int) -> Date { Calendar.current.date(byAdding: .day, value: n, to: Date()) ?? Date() }
    private var quick: [(String, Int)] { [(T("Heute"), 0), (T("Morgen"), 1), (T("3 Tage"), 3), (T("1 Woche"), 7)] }

    var body: some View {
        FormSheet(title: device.loan == nil ? T("Wohin geht es?") : T("Länger ausleihen"), button: T("Eintragen"), ready: site != nil, busy: busy, error: error, go: send) {
            Text(device.name).font(Typo.body).foregroundStyle(Palette.soft)
            FormCard {
                FormRow(id: "site", symbol: "i3d-objekte", title: T("Objekt"), value: site?.name ?? "", missing: site == nil, open: $open) {
                    WrapRow(spacing: 8) {
                        ForEach(sites.filter { $0.name != device.siteName }) { s in
                            PickChip(title: s.name, on: site?.name == s.name, go: { site = s }) { SitePhotoBadge(name: s.name, size: 28).padding(.leading, -8) }
                        }
                    }
                }
                FormRow(id: "until", symbol: "i3d-kalender", title: T("Bis wann?"), value: Fmt.dayShort(until), open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        WrapRow(spacing: 8) { ForEach(quick, id: \.1) { q in PickChip(q.0, on: Calendar.current.isDate(until, inSameDayAs: plus(q.1))) { until = plus(q.1) } } }
                        DatePicker("", selection: $until, in: Date()..., displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn)
                    }
                }
                FormRow(id: "back", symbol: "i3d-schluessel", title: T("Zurück"), value: Loan.way(back), open: $open) {
                    WrapRow(spacing: 8) { ForEach(Loan.ways, id: \.self) { w in PickChip(Loan.way(w), on: back == w) { back = w } } }
                }
            }
            TextField(T("Wo steht es genau, wer hat den Schlüssel?"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
        }
        .onAppear {
            guard let l = device.loan else { open = "site"; return }
            site = sites.first { $0.name == l.siteName }
            if let d = Fmt.date(fromDayKey: l.until), d > Date() { until = d }
            back = l.back ?? "abholen"; note = l.note ?? ""; open = "until"
        }
    }
    private func send() {
        guard let site, !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["action": "loan", "id": device.id, "siteId": site.id, "siteName": site.name, "until": Fmt.dayKey(until), "back": back, "note": note]
        if let from = device.loan?.from { b["from"] = from }
        let body = b
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("PATCH", "api/devices", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

struct DeviceFormSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let existing: DeviceItem?
    let res: DeviceListResponse?
    @State private var name = ""
    @State private var kind = "Staubsauger"
    @State private var siteId = ""
    @State private var brand = ""
    @State private var model = ""
    @State private var count = 1
    @State private var service = false
    @State private var serviceDay = Calendar.current.date(byAdding: .month, value: 6, to: Date()) ?? Date()
    @State private var steps = ""
    @State private var care = ""
    @State private var safety = ""
    @State private var manual = ""
    @State private var note = ""
    @State private var photo: UIImage?
    @State private var reading = false
    /// Nello konnte nicht lesen (kein Plus, kein Sprachmodell): kein Fehler, das Foto bleibt und der Rest geht von Hand.
    @State private var byHand = false
    @State private var open = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}
    private struct Read: Decodable { var name: String?; var kind: String?; var brand: String?; var model: String?; var steps: [String]?; var care: [String]?; var safety: String? }

    private var sites: [SiteRef] { res?.company?.sites?.items ?? [] }
    /// Jede Art, die ein Bild hat, dazu was die Firma selbst eingetragen hat.
    private var kinds: [String] { DeviceLook.kinds + (DeviceLook.kinds.contains(kind) ? [] : [kind]) }
    private var siteName: String { sites.first { $0.id == siteId }?.name ?? T("Kein Objekt") }
    private func lines(_ s: String) -> [String] { s.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }

    var body: some View {
        FormSheet(title: existing == nil ? T("Neues Gerät") : T("Gerät ändern"), button: T("Speichern"), ready: !name.trimmingCharacters(in: .whitespaces).isEmpty && !reading, busy: busy, error: error, go: save) {
            DeviceScanCard(image: $photo, kind: kind, name: name, saved: existing?.photoUrl, reading: reading)
            if reading { Text(T("Nello schaut sich das Gerät an")).font(Typo.body).foregroundStyle(Palette.soft) }
            else if byHand { Text(T("Das Foto ist dabei. Den Rest trägst du kurz selbst ein.")).font(Typo.body).foregroundStyle(Palette.soft) }
            FormHero(hint: T("Name, zum Beispiel Sauger im Keller"), text: $name)
            FormCard {
                FormRow(id: "kind", symbol: "i3d-wischmop", title: T("Art"), value: T(kind), open: $open) {
                    WrapRow(spacing: 8) { ForEach(kinds, id: \.self) { k in PickChip(T(k), on: kind == k) { kind = k } } }
                }
                FormRow(id: "site", symbol: "i3d-objekte", title: T("Objekt"), value: siteName, open: $open) {
                    WrapRow(spacing: 8) {
                        PickChip(T("Kein Objekt"), on: siteId.isEmpty) { siteId = "" }
                        ForEach(sites) { s in PickChip(s.name, on: siteId == s.id) { siteId = s.id } }
                    }
                }
                FormRow(id: "count", symbol: "i3d-team", title: T("Anzahl"), value: "\(count)", open: $open) {
                    Stepper(value: $count, in: 1...500) { Text("\(count)").font(Typo.strong).foregroundStyle(Palette.ink) }
                }
                FormRow(id: "maker", symbol: "i3d-vertrag", title: T("Marke und Modell"), value: [brand, model].filter { !$0.isEmpty }.joined(separator: " "), open: $open) {
                    VStack(spacing: 10) { TextField(T("Marke"), text: $brand).fieldStyle(); TextField(T("Modell"), text: $model).fieldStyle() }
                }
                FormRow(id: "service", symbol: "i3d-kalender", title: T("Nächste Wartung"), value: service ? Fmt.dayMonth(serviceDay) : T("Ohne"), open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        Toggle(isOn: $service) { Text(T("Termin setzen")).font(Typo.body).foregroundStyle(Palette.ink) }.tint(Palette.switchOn)
                        if service { DatePicker("", selection: $serviceDay, displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn) }
                    }
                }
                FormRow(id: "how", symbol: "i3d-aufgaben", title: T("Anleitung"), value: lines(steps).isEmpty ? T("Ohne") : T("%d Schritte", lines(steps).count), open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        if lines(steps).isEmpty, let g = res?.guides?.first(where: { $0.kind == kind }) {
                            PickChip(T("Vorlage einsetzen"), on: false) { steps = g.steps.joined(separator: "\n"); care = g.care.joined(separator: "\n"); safety = g.safety }
                        }
                        TextField(T("Anleitung, ein Schritt pro Zeile"), text: $steps, axis: .vertical).lineLimit(3...12).fieldStyle()
                        TextField(T("Pflege, ein Punkt pro Zeile"), text: $care, axis: .vertical).lineLimit(2...8).fieldStyle()
                        TextField(T("Warnung"), text: $safety, axis: .vertical).lineLimit(2...8).fieldStyle()
                        TextField(T("Link zur Anleitung des Herstellers"), text: $manual).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                    }
                }
                FormRow(id: "note", symbol: "i3d-chat", title: T("Notiz"), value: note, open: $open) {
                    TextField(T("Notiz, zum Beispiel wo es steht"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
                }
            }
        }
        .onAppear(perform: fill)
        .onChange(of: photo) { _, p in if let p { read(p) } }
    }

    private func fill() {
        guard let d = existing, name.isEmpty else { return }
        name = d.name; kind = d.kind; siteId = d.siteId ?? ""; brand = d.brand ?? ""; model = d.model ?? ""; count = d.count ?? 1
        if let m = Fmt.date(fromDayKey: d.maintenanceDate) { service = true; serviceDay = m }
        steps = (d.steps ?? []).joined(separator: "\n"); care = (d.care ?? []).joined(separator: "\n")
        safety = d.safety ?? ""; manual = d.manualUrl ?? ""; note = d.note ?? ""
    }

    /// Erst schaut das iPhone selbst (sofort, kostenlos, ohne Netz), dann liest Nello Marke, Modell und Bedienung vom Foto.
    /// Klappt das zweite nicht, bleibt, was das iPhone erkannt hat, und der Rest geht von Hand.
    private func read(_ p: UIImage) {
        guard let url = PhotoEncoder.dataURL(from: p, maxSide: 1400, quality: 0.78) else { return }
        reading = true; error = nil; byHand = false
        Task {
            defer { reading = false }
            let seen = await DeviceEye.look(p)
            if existing == nil, let k = seen.kind { kind = k }
            if brand.isEmpty, let b = seen.brand { brand = b }
            do {
                let (data, _) = try await state.api.raw("POST", "api/devices/ai", body: ["action": "read", "photo": url], timeout: 90)
                let r = try JSONDecoder().decode(Read.self, from: data)
                // Schon Getipptes bleibt stehen.
                if name.isEmpty, let n = r.name { name = n }
                if existing == nil, let k = r.kind, !k.isEmpty, k != "Sonstiges" || seen.kind == nil { kind = k }
                Haptics.notify(.success)
                if brand.isEmpty { brand = r.brand ?? "" }
                if model.isEmpty { model = r.model ?? "" }
                if steps.isEmpty { steps = (r.steps ?? []).joined(separator: "\n") }
                if care.isEmpty { care = (r.care ?? []).joined(separator: "\n") }
                if safety.isEmpty { safety = r.safety ?? "" }
            } catch {
                if seen.kind != nil {
                    if name.isEmpty { name = [brand, kind].filter { !$0.isEmpty }.joined(separator: " ") }
                    byHand = true; Haptics.notify(.success)
                } else if let s = (error as? APIError)?.httpStatus, [402, 422, 429, 502, 503].contains(s) { byHand = true } else { self.error = state.handle(error) }
            }
        }
    }

    private func save() {
        guard !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["name": name.trimmingCharacters(in: .whitespaces), "kind": kind, "count": count, "brand": brand, "model": model, "steps": lines(steps), "care": lines(care), "safety": safety, "manualUrl": manual.trimmingCharacters(in: .whitespaces), "note": note]
        if !siteId.isEmpty { b["siteId"] = siteId }
        if service { b["maintenanceDate"] = Fmt.dayKey(serviceDay) }
        if let photo, let url = PhotoEncoder.dataURL(from: photo, maxSide: 1600, quality: 0.8) { b["photo"] = url }
        if let d = existing { b["action"] = "update"; b["id"] = d.id }
        let body = b
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request(existing == nil ? "POST" : "PATCH", "api/devices", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
