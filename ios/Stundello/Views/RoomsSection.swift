import PhotosUI
import SceneKit
import SwiftUI
import UniformTypeIdentifiers

// Räume nach Priorität A bis F: `GET/PUT/POST /api/rooms`. Die Reihenfolge ist die
// Priorität. Gleich wie RoomsPanel.tsx im Web, hier mit echtem 3D, Kamera und Scan.

struct RoomItem: Decodable, Identifiable, Equatable {
    struct Photo: Decodable, Equatable, Identifiable { var id: String; var url: String }
    struct Done: Decodable, Equatable { var name: String?; var at: String?; var photo: String? }
    var id: String
    var name: String
    var focus: String?
    var photos: [Photo]?
    var done: [String: Done]?
}

struct RoomSheetResponse: Decodable {
    var rooms: [RoomItem]
    var today: String?
    var canEdit: Bool?
    var tarif: String?
    var starter: [String]?
}

enum RoomPriority {
    /// Eine Farbe, abgestuft (Stefan, 26.12.2026, 23:23: „stört mich dieses Rot … schlichte Farben, moderner"): A ist volles Hellblau, danach
    /// wird es immer heller. Der Buchstabe sagt die Reihenfolge, die Kraft der Farbe die Dringlichkeit. Gleich in Web (rooms-data.ts) und Android.
    static let colors: [UInt32] = [0x1F7AF0, 0xA9D0F9, 0xCBE2FB, 0xE0EDFC, 0xEAF1F9, 0xEFF1F4]
    private static let force: [Double] = [1, 0.46, 0.28, 0.17, 0.11, 0.07]
    /// Weiß steht nur auf dem vollen Hellblau.
    static func glyph(_ i: Int) -> Color { i == 0 ? .white : Palette.ink }
    static func hex(_ i: Int) -> UInt32 { colors[min(i, 5)] }
    static func color(_ i: Int) -> Color { Palette.calm.opacity(force[min(max(i, 0), 5)]) }
    /// Der Kreis einer Aufgabe in der Kraft ihrer Dringlichkeit: das Erste volles Blau, danach heller, ab dem Vierten ruhiges Grau.
    static func ring(_ i: Int) -> Color { i <= 0 ? Palette.calm : i == 1 ? Palette.calm.opacity(0.6) : i == 2 ? Palette.calm.opacity(0.36) : Palette.faint.opacity(0.42) }
    static func letter(_ i: Int) -> String { ["A", "B", "C", "D", "E", "F"][min(i, 5)] }
}

/// „Zuerst": die eine Marke an dem, womit angefangen wird. Ersetzt die Buchstaben an Aufgaben und auf „Heute" (Stefan, 02.01.2027).
struct FirstTag: View {
    var body: some View {
        Text(T("Zuerst")).font(.pt(14, .semibold)).foregroundStyle(Palette.calm).lineLimit(1).fixedSize()
            .padding(.horizontal, 9).frame(height: 24).background(Palette.calm.opacity(0.12), in: Capsule())
    }
}

struct PrioTag: View {
    let index: Int
    var size: CGFloat = 40
    var body: some View {
        Text(RoomPriority.letter(index)).font(.fixed(size * 0.5, .bold)).foregroundStyle(RoomPriority.glyph(index))
            .frame(width: size, height: size)
            .background(RoomPriority.color(index), in: RoundedRectangle(cornerRadius: size * 0.34, style: .continuous))
            .accessibilityLabel(T("Priorität %@", RoomPriority.letter(index)))
    }
}

@MainActor
final class RoomsModel: ObservableObject {
    @Published var rooms: [RoomItem] = []
    @Published var info: RoomSheetResponse?
    @Published var busy = false
    @Published var error: String?
    private let api = APIClient.shared
    private var pending: Task<Void, Never>?
    private(set) var site = ""

    var today: String { info?.today ?? Fmt.dayKey(Date()) }
    var canEdit: Bool { info?.canEdit == true && info?.tarif != "free" }
    /// Was der Server zum Speichern der Reihenfolge braucht.
    var payload: [[String: Any]] { rooms.map { ["id": $0.id, "name": $0.name, "focus": $0.focus ?? ""] as [String: Any] } }
    func isDone(_ r: RoomItem) -> Bool { r.done?[today] != nil }

    func load(_ name: String) async {
        site = name
        let key = "raeume-" + name.lowercased()
        if info == nil, let old = api.cached(RoomSheetResponse.self, key: key) { info = old; rooms = old.rooms }
        if let r: RoomSheetResponse = try? await api.get("api/rooms", query: ["site": name], cacheKey: key) {
            withAnimation(.schifta) { info = r; rooms = r.rooms }
        }
    }

    /// Nach dem Schieben kurz warten, dann einmal speichern.
    func saveSoon() {
        pending?.cancel()
        pending = Task {
            try? await Task.sleep(nanoseconds: 700_000_000)
            guard !Task.isCancelled else { return }
            // Nicht gespeichert: die alte Reihenfolge kommt zurück, die Meldung bleibt stehen.
            if await !save(payload) { let said = error; await load(site); error = said }
        }
    }

    @discardableResult
    func save(_ list: [[String: Any]]) async -> Bool {
        busy = true; error = nil
        defer { busy = false }
        do {
            let r: RoomSheetResponse = try await api.request("PUT", "api/rooms", body: ["site": site, "rooms": list])
            withAnimation(.schifta) { rooms = r.rooms }
            return true
        } catch { self.error = error.localizedDescription; Haptics.notify(.error); return false }
    }

    @discardableResult
    func act(_ action: String, _ room: String, _ extra: [String: Any] = [:]) async -> Bool {
        busy = true; error = nil
        defer { busy = false }
        do {
            var body: [String: Any] = extra
            body["site"] = site
            body["action"] = action
            body["room"] = room
            let r: RoomSheetResponse = try await api.request("POST", "api/rooms", body: body)
            withAnimation(.schifta) { rooms = r.rooms }
            Haptics.notify(.success)
            return true
        } catch { self.error = error.localizedDescription; Haptics.notify(.error); return false }
    }

    /// Vorschlag von Nello: noch nicht gespeichert.
    struct Draft: Decodable, Identifiable, Equatable {
        var id: String?; var name: String; var focus: String?; var change: String?
        var key: String { id ?? "neu-" + name }
        var body: [String: Any] { ["id": id ?? "", "name": name, "focus": focus ?? ""] }
    }
    struct Plan: Decodable { var draft: [Draft]; var removed: [Draft]? }
    func tell(_ text: String, on list: [Draft]?) async throws -> Plan {
        var body: [String: Any] = ["site": site, "action": "tell", "text": text]
        if let list { body["rooms"] = list.map(\.body) }
        return try await api.request("POST", "api/rooms", body: body)
    }

    struct Idea: Decodable, Identifiable, Equatable { var id: String?; var name: String; var focus: String?; var photo: Int?; var key: String { name } }
    func scan(_ photos: [String]) async -> [Idea]? {
        struct R: Decodable { var proposal: [Idea]? }
        busy = true; error = nil
        defer { busy = false }
        do {
            let r: R = try await api.request("POST", "api/rooms", body: ["site": site, "action": "scan", "photos": photos])
            return r.proposal
        } catch { self.error = error.localizedDescription; return nil }
    }
}

/// Erklärt die Räume nach Priorität, solange der Tarif sie noch nicht enthält: drei Schritte und ein Beispiel.
/// Hier steht nur, dass es zu Plus gehört. Nie sagen, wo man den Tarif wechselt oder kauft (App-Store-Regel 3.1.1, siehe STORE.md).
struct RoomsHow: View {
    let starter: [String]
    private var sample: [String] {
        let list = starter.isEmpty ? [T("Empfang"), T("Sanitär"), T("Büro"), T("Flur")] : starter
        return Array(list.prefix(4))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(T("Räume nach Priorität")).sheetTitle().fixedSize(horizontal: false, vertical: true)
                    Text(T("Dein Team weiß jeden Tag, wo es anfängt.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
                VStack(alignment: .leading, spacing: 18) {
                    step(1, T("Durch das Objekt gehen"), T("Du gehst einmal durch und machst Fotos, Nello schlägt die Räume vor. Du kannst sie auch eintippen."))
                    step(2, T("Reihenfolge festlegen"), T("Zieh die Räume in die richtige Reihenfolge. Oben steht A, damit fängt dein Team an."))
                    step(3, T("Dein Team sieht es"), T("Auf „Heute“ steht, welcher Raum zuerst kommt. Du kannst das jeden Abend ändern."))
                }
                VStack(alignment: .leading, spacing: 12) {
                    Text(T("So sieht es aus")).sectionHead()
                    Card(padding: 8) {
                        VStack(spacing: 0) {
                            ForEach(Array(sample.enumerated()), id: \.offset) { i, name in
                                HStack(spacing: 14) {
                                    PrioTag(index: i, size: 36)
                                    Text(name).font(Typo.rowStrong).foregroundStyle(Palette.ink)
                                    Spacer(minLength: 0)
                                }
                                .padding(.horizontal, 12).frame(minHeight: 56)
                            }
                        }
                    }
                }
                Text(T("Ab Plus dabei."))
                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                PlanDoor()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
        }
    }

    private func step(_ n: Int, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Text("\(n)").font(.fixed(15, .bold)).foregroundStyle(Palette.ink)
                .frame(width: 30, height: 30).background(Palette.fill, in: Circle())
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(text).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// Am Objekt und im Einsatz: 3D-Grundriss, Liste, für die Leitung mit Schieben.
struct RoomsSection: View {
    let site: String
    /// Im Einsatz: nur zeigen, wenn es Räume gibt. Einrichten gehört auf die Objektseite.
    var quiet = false
    /// Als eigenes Blatt: mit Bild und Namen des Objekts darüber.
    var named = false
    /// Auf der Seite steht schon eine blaue Haupttaste: hier dann alles grau.
    var soft = false
    @EnvironmentObject private var state: AppState
    @StateObject private var model = RoomsModel()
    @State private var dragging: RoomItem?
    @State private var picked: RoomItem?
    @State private var adding = ""
    @State private var walk = false
    @State private var how = false
    @State private var telling = false
    @State private var signs = false

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            // Als Blatt: Titel wie bei jedem Blatt, dunkel und groß; das Objekt steht grau darunter (Stefan, 30.12.2026, 04:28).
            if named {
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Räume nach Priorität")).sheetTitle().lineLimit(2).minimumScaleFactor(0.85)
                    HStack(spacing: 10) {
                        SitePhotoBadge(name: site, size: 34)
                        Text(site).font(.pt(17, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                        Spacer(minLength: 0)
                    }
                }
            }
            if model.info != nil, quiet ? !model.rooms.isEmpty && model.info?.tarif != "free" : model.info?.canEdit == true || !model.rooms.isEmpty {
                if !named { SectionTitle(text: T("Räume nach Priorität")) }
                if model.info?.tarif == "free" { locked } else if model.rooms.isEmpty { empty } else { plan }
                if let e = model.error { Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
            }
        }
        // Immer volle Breite und linksbündig: sonst schrumpft der Inhalt beim Laden zu einer schmalen Spalte in der Mitte.
        .frame(maxWidth: .infinity, alignment: .leading)
        .task(id: site) { await model.load(site) }
        .sheet(item: $picked) { r in
            RoomPage(id: r.id, model: model).fittedSheet()
        }
        .sheet(isPresented: $walk) {
            EveningWalk(model: model).fittedSheet()
        }
        .sheet(isPresented: $telling) {
            NelloRooms(model: model).environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(isPresented: $signs) {
            RoomSignsSheet(site: site).environmentObject(state).fittedSheet()
        }
        .sheet(isPresented: $how) {
            RoomsHow(starter: model.info?.starter ?? []).fittedSheet()
        }
    }

    /// Im Tarif Free: keine tote Karte mehr (Stefan, 26.12.2026: „ich kann nicht draufklicken"). Ein Tipp zeigt,
    /// wie die Räume nach Priorität funktionieren und was das Team davon sieht.
    private var locked: some View {
        Button { Haptics.tap(); how = true } label: {
            ladderCard(T("Welcher Raum zuerst?"), T("Von A bis D geordnet weiß dein Team, wo es anfängt.")) {
                HStack(spacing: 6) {
                    Text(T("So funktioniert es")).font(.pt(17, .semibold))
                    Spacer(minLength: 0)
                    Text(T("Ab Plus")).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(height: 30).background(Palette.wellKey, in: Capsule())
                }
                .foregroundStyle(Palette.ink)
            }
        }
        .buttonStyle(PressStyle())
    }

    private var empty: some View {
        ladderCard(T("Welcher Raum zuerst?"), T("Von A bis D geordnet weiß dein Team, wo es anfängt.")) {
            VStack(spacing: 8) {
                Button { Haptics.tap(); telling = true } label: {
                    HStack(spacing: 8) {
                        if model.busy { ProgressView().tint(soft ? Palette.ink : Palette.keyGlyph) } else { Image(systemName: "mic.fill").font(.mark(16, .semibold)) }
                        Text(T("Nello erzählen")).font(.pt(17, .semibold))
                    }
                    .foregroundStyle(soft ? Palette.ink : Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(soft ? Palette.wellKey : Palette.action, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(model.busy)
                Button { Haptics.tap(); walk = true } label: {
                    HStack(spacing: 8) { Image(systemName: "camera.viewfinder").font(.mark(16, .semibold)); Text(T("Durch das Objekt gehen")).font(.pt(17, .semibold)) }
                        .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.wellKey, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(model.busy)
                Button { Task { await model.save((model.info?.starter ?? []).map { ["name": $0] as [String: Any] }) } } label: {
                    Text(T("Mit einem Vorschlag starten")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(model.busy)
            }
        }
    }

    /// Die Karte zeigt, worum es geht, statt es zu erklären: vier Räume als Treppe von A bis D auf dem Blau der App
    /// (Stefan, 26.12.2026, 10:56: „Container Priorität viel moderner, geiler darstellen").
    private func ladderCard<F: View>(_ title: String, _ text: String, @ViewBuilder _ foot: () -> F) -> some View {
        let starter = model.info?.starter ?? []
        let names = Array((starter.count >= 4 ? starter : [T("Empfang"), T("Sanitär"), T("Büro"), T("Flur")]).prefix(4))
        return VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(names.enumerated()), id: \.offset) { i, n in
                    HStack(spacing: 10) {
                        Text(RoomPriority.letter(i)).font(.fixed(15, .heavy)).foregroundStyle(RoomPriority.glyph(i))
                            .frame(width: 30, height: 30).background(RoomPriority.color(i), in: Circle())
                        Text(n).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .padding(6)
                    .background(Palette.ink.opacity(0.085 - Double(i) * 0.015), in: Capsule())
                    .padding(.trailing, CGFloat(i) * 34)
                }
            }
            .accessibilityHidden(true)
            foot()
        }
        .multilineTextAlignment(.leading)
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        // Dieselbe Karte wie alle anderen am Objekt (Stefan, 31.12.2026, 00:03: „alle Container gleich").
        .cardGround(26).environment(\.onCard, true)
        .contentShape(Rectangle())
    }

    private var plan: some View {
        VStack(alignment: .leading, spacing: 10) {
            RoomsScene(rooms: model.rooms, done: Set(model.rooms.filter { model.isDone($0) }.map(\.id))) { id in picked = model.rooms.first { $0.id == id } }
                .frame(maxWidth: .infinity)
                // Kleiner (Stefan, 26.12.2026, 22:22): die Liste darunter ist das, womit man arbeitet.
                .frame(height: 158)
                .accessibilityHidden(true)
            if model.canEdit {
                Button { Haptics.tap(); telling = true } label: {
                    HStack(spacing: 12) {
                        AvenIris(size: 38).frame(width: 38, height: 38)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Mit Nello ordnen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(T("Sag einfach, was zuerst dran ist.")).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        .lineLimit(1).minimumScaleFactor(0.85)
                        Spacer(minLength: 0)
                        Image(systemName: "mic.fill").font(.mark(15, .bold)).foregroundStyle(soft ? Palette.ink : Palette.keyGlyph).frame(width: 38, height: 38).background(soft ? Palette.fill : Palette.action, in: Circle())
                    }
                    .padding(.leading, 14).padding(.trailing, 12).padding(.vertical, 11).cardGround(26).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(model.busy)
            }
            ForEach(Array(model.rooms.enumerated()), id: \.element.id) { i, r in
                row(i, r)
                    .opacity(dragging?.id == r.id ? 0.35 : 1)
                    .modifier(Reorder(on: model.canEdit, room: r, dragging: $dragging, model: model))
                    .accessibilityAction(named: T("Nach oben")) { shift(i, -1) }
                    .accessibilityAction(named: T("Nach unten")) { shift(i, 1) }
            }
            if model.canEdit {
                Text(T("Lange drücken und schieben ändert die Reihenfolge.")).font(Typo.small).foregroundStyle(Palette.soft)
                HStack(spacing: 8) {
                    TextField(T("Raum hinzufügen"), text: $adding).font(Typo.body).foregroundStyle(Palette.ink).submitLabel(.done).onSubmit(add)
                        .padding(.horizontal, 18).frame(height: 48).background(Palette.surface, in: Capsule())
                    // Die Taste hieß bei leerem Feld „Abend-Rundgang" und startete ihn (Stefan, 25.12.2026: „warum steht da Abend-Rundgang").
                    // Jetzt fügt sie nur noch hinzu; der Rundgang hat darunter seine eigene Zeile.
                    Button { add() } label: {
                        Text(T("Hinzufügen")).font(.pt(15, .bold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 18).frame(height: 48).background(Palette.smallKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(model.busy || adding.trimmingCharacters(in: .whitespaces).isEmpty)
                    .opacity(adding.trimmingCharacters(in: .whitespaces).isEmpty ? 0.45 : 1)
                }
                Button { Haptics.tap(); walk = true } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "camera.viewfinder").font(.mark(16, .semibold))
                        Text(T("Räume per Abend-Rundgang erfassen")).font(.pt(15, .semibold))
                        Spacer(minLength: 0)
                    }
                    .foregroundStyle(Palette.link).padding(.horizontal, 6).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(model.busy)
                Button { Haptics.tap(); signs = true } label: {
                    HStack(spacing: 14) {
                        Image("i3d-schild").resizable().scaledToFit().frame(width: 34, height: 34)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(T("Schilder für die Türen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(T("QR-Code je Raum: Kunden melden, dein Team sieht seine Aufgaben")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                        }
                        .multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 14).cardGround(26).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
    }

    private func shift(_ i: Int, _ by: Int) {
        guard model.canEdit, model.rooms.indices.contains(i + by) else { return }
        withAnimation(.schifta) { model.rooms.swapAt(i, i + by) }
        model.saveSoon()
    }

    private func add() {
        let n = adding.trimmingCharacters(in: .whitespaces)
        guard !n.isEmpty else { return }
        Task { if await model.save(model.payload + [["name": n] as [String: Any]]) { adding = "" } }
    }

    private func row(_ i: Int, _ r: RoomItem) -> some View {
        let d = r.done?[model.today]
        return Button { Haptics.tap(); picked = r } label: {
            HStack(spacing: 14) {
                PrioTag(index: i).opacity(d == nil ? 1 : 0.45)
                VStack(alignment: .leading, spacing: 2) {
                    Text(r.name).font(Typo.strong).foregroundStyle(Palette.ink)
                    let line = d.map { [$0.name?.components(separatedBy: " ").first, T("%@ Uhr", Fmt.time(iso: $0.at))].compactMap { $0 }.joined(separator: ", ") } ?? r.focus ?? ""
                    if !line.isEmpty { Text(line).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 0)
                if let u = absoluteURL(d?.photo ?? r.photos?.last?.url) {
                    AsyncImage(url: u) { $0.image?.resizable().scaledToFill() }.frame(width: 46, height: 46).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                if d != nil { Image(systemName: "checkmark").font(.mark(19, .bold)).foregroundStyle(Palette.link).accessibilityLabel(T("Erledigt")) }
            }
            .padding(.horizontal, 14).padding(.vertical, 11).frame(minHeight: 64)
            .cardGround(26)
            .contentShape(.dragPreview, RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }

    /// Anheben und schieben wie auf dem Home-Bildschirm.
    private struct Reorder: ViewModifier {
        let on: Bool
        let room: RoomItem
        @Binding var dragging: RoomItem?
        let model: RoomsModel
        func body(content: Content) -> some View {
            if on {
                content
                    .onDrag { dragging = room; Haptics.firm(); return NSItemProvider(object: room.id as NSString) }
                    .onDrop(of: [UTType.text], delegate: Drop(room: room, dragging: $dragging, model: model))
            } else { content }
        }
    }

    private struct Drop: DropDelegate {
        let room: RoomItem
        @Binding var dragging: RoomItem?
        let model: RoomsModel
        func dropUpdated(info: DropInfo) -> DropProposal? { DropProposal(operation: .move) }
        func performDrop(info: DropInfo) -> Bool { dragging = nil; return true }
        func dropEntered(info: DropInfo) {
            MainActor.assumeIsolated {
                guard let d = dragging, d.id != room.id, let a = model.rooms.firstIndex(where: { $0.id == d.id }), let b = model.rooms.firstIndex(where: { $0.id == room.id }) else { return }
                Haptics.select()
                withAnimation(.snappy(duration: 0.28)) { model.rooms.move(fromOffsets: IndexSet(integer: a), toOffset: b > a ? b + 1 : b) }
                model.saveSoon()
            }
        }
    }
}

/// Grundriss in echtem 3D: jeder Raum ein offener Kasten, A am höchsten. Drehen mit dem Finger.
struct RoomsScene: UIViewRepresentable {
    let rooms: [RoomItem]
    let done: Set<String>
    let open: (String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(open) }

    func makeUIView(context: Context) -> SCNView {
        let v = SCNView()
        v.backgroundColor = .clear
        v.antialiasingMode = .multisampling4X
        v.scene = SCNScene()
        let cam = SCNNode()
        cam.camera = SCNCamera()
        cam.camera?.fieldOfView = 34
        cam.position = SCNVector3(0, 7.4, 8.2)
        cam.look(at: SCNVector3(0, -0.2, 0))
        v.scene?.rootNode.addChildNode(cam)
        let sun = SCNNode()
        sun.light = SCNLight()
        sun.light?.type = .directional
        sun.light?.intensity = 820
        sun.light?.castsShadow = true
        sun.light?.shadowColor = UIColor.black.withAlphaComponent(0.28)
        sun.light?.shadowRadius = 9
        sun.light?.shadowSampleCount = 16
        sun.eulerAngles = SCNVector3(-1.05, 0.7, 0)
        v.scene?.rootNode.addChildNode(sun)
        let sky = SCNNode()
        sky.light = SCNLight()
        sky.light?.type = .ambient
        sky.light?.intensity = 560
        v.scene?.rootNode.addChildNode(sky)
        let pan = UIPanGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.turn(_:)))
        pan.delegate = context.coordinator
        v.addGestureRecognizer(pan)
        v.addGestureRecognizer(UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tap(_:))))
        return v
    }

    func updateUIView(_ v: SCNView, context: Context) {
        context.coordinator.open = open
        let key = rooms.map { $0.id + (done.contains($0.id) ? "1" : "0") }.joined()
        guard context.coordinator.key != key, let root = v.scene?.rootNode else { return }
        let first = context.coordinator.key.isEmpty
        context.coordinator.key = key
        let old = context.coordinator.plate
        let plate = SCNNode()
        plate.eulerAngles = old?.eulerAngles ?? SCNVector3(0, -0.55, 0)
        for (i, b) in Self.layout(rooms.count).enumerated() {
            let r = rooms[i], ready = done.contains(r.id)
            let n = room(i, b, name: r.id, ready: ready)
            plate.addChildNode(n)
            if first && !UIAccessibility.isReduceMotionEnabled {
                n.position.y = 2.6
                n.opacity = 0
                let fall = SCNAction.moveBy(x: 0, y: -2.6, z: 0, duration: 0.6)
                fall.timingMode = .easeOut
                n.runAction(SCNAction.sequence([SCNAction.wait(duration: Double(i) * 0.08), SCNAction.group([SCNAction.fadeIn(duration: 0.3), fall])]))
            }
        }
        old?.removeFromParentNode()
        root.addChildNode(plate)
        context.coordinator.plate = plate
    }

    /// Wie im Web: wichtige Räume zuerst, die Reihen füllen die Fläche.
    static func layout(_ n: Int) -> [CGRect] {
        guard n > 0 else { return [] }
        let rows = n <= 2 ? 1 : n <= 6 ? 2 : n <= 12 ? 3 : 4
        var out: [CGRect] = [], left = n
        for r in 0..<rows {
            let c = max(1, r == rows - 1 ? left : left / (rows - r))
            let w: [Double] = (0..<c).map { 1 + Double((c - $0 + r) % 3) * 0.28 }
            let sum: Double = w.reduce(0, +)
            var x = 0.0
            for k in w { out.append(CGRect(x: x, y: Double(r) / Double(rows), width: k / sum, height: 1 / Double(rows))); x += k / sum }
            left -= c
        }
        return out
    }

    private func room(_ i: Int, _ b: CGRect, name: String, ready: Bool) -> SCNNode {
        let W: Double = 5.6, D: Double = 4.4, t: Double = 0.09, gap: Double = 0.05
        let w: Double = Double(b.width) * W - gap
        let d: Double = Double(b.height) * D - gap
        let h: Double = max(0.34, 0.95 - Double(min(i, 5)) * 0.12)
        let tone = UIColor(hex: ready ? 0xA9A39C : RoomPriority.hex(i))
        let node = SCNNode()
        node.name = name
        node.position = SCNVector3(x: Float((Double(b.midX) - 0.5) * W), y: 0, z: Float((Double(b.midY) - 0.5) * D))
        func part(_ w: Double, _ h: Double, _ l: Double, _ x: Double, _ y: Double, _ z: Double, _ color: UIColor) {
            let g = SCNBox(width: CGFloat(w), height: CGFloat(h), length: CGFloat(l), chamferRadius: 0.03)
            let m = SCNMaterial()
            m.diffuse.contents = color
            m.roughness.contents = 0.75
            m.lightingModel = .physicallyBased
            g.materials = [m]
            let n = SCNNode(geometry: g)
            n.name = name
            n.position = SCNVector3(x: Float(x), y: Float(y), z: Float(z))
            node.addChildNode(n)
        }
        part(w, 0.08, d, 0, 0, 0, tone.mixed(with: .white, 0.45))
        part(w, h, t, 0, h / 2, -d / 2 + t / 2, tone)
        part(w, h, t, 0, h / 2, d / 2 - t / 2, tone)
        part(t, h, d - 2 * t, -w / 2 + t / 2, h / 2, 0, tone)
        part(t, h, d - 2 * t, w / 2 - t / 2, h / 2, 0, tone)
        // Der Buchstabe dreht sich immer zum Auge.
        let text = SCNText(string: ready ? "✓" : RoomPriority.letter(i), extrusionDepth: 0.6)
        text.font = .systemFont(ofSize: 10, weight: .heavy)
        text.flatness = 0.2
        let m = SCNMaterial()
        m.diffuse.contents = UIColor.white
        m.lightingModel = .constant
        text.materials = [m]
        let label = SCNNode(geometry: text)
        label.name = name
        let (lo, hi) = label.boundingBox
        label.pivot = SCNMatrix4MakeTranslation((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0)
        label.scale = SCNVector3(0.078, 0.078, 0.078)
        label.position = SCNVector3(x: 0, y: Float(h + 0.12), z: 0)
        let look = SCNBillboardConstraint()
        look.freeAxes = .all
        label.constraints = [look]
        node.addChildNode(label)
        return node
    }

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        var open: (String) -> Void
        var key = ""
        var plate: SCNNode?
        private var start: Float = 0
        init(_ open: @escaping (String) -> Void) { self.open = open }

        @objc func turn(_ g: UIPanGestureRecognizer) {
            guard let plate else { return }
            if g.state == .began { start = plate.eulerAngles.y; plate.removeAllActions() }
            plate.eulerAngles.y = start + Float(g.translation(in: g.view).x) * 0.009
            if g.state == .ended {
                let spin = SCNAction.rotateBy(x: 0, y: CGFloat(g.velocity(in: g.view).x) * 0.0022, z: 0, duration: 0.9)
                spin.timingMode = .easeOut
                plate.runAction(spin)
            }
        }

        @objc func tap(_ g: UITapGestureRecognizer) {
            guard let v = g.view as? SCNView, let n = v.hitTest(g.location(in: v), options: [.searchMode: SCNHitTestSearchMode.closest.rawValue]).first?.node.name else { return }
            Haptics.tap()
            open(n)
        }

        /// Nur waagerecht drehen, senkrecht scrollt die Seite weiter.
        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
            guard let p = g as? UIPanGestureRecognizer else { return true }
            let v = p.velocity(in: p.view)
            return abs(v.x) > abs(v.y)
        }
    }
}

extension UIColor {
    func mixed(with other: UIColor, _ k: CGFloat) -> UIColor {
        var a: (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0), b = a
        getRed(&a.0, green: &a.1, blue: &a.2, alpha: &a.3)
        other.getRed(&b.0, green: &b.1, blue: &b.2, alpha: &b.3)
        return UIColor(red: a.0 + (b.0 - a.0) * k, green: a.1 + (b.1 - a.1) * k, blue: a.2 + (b.2 - a.2) * k, alpha: 1)
    }
}

/// Ein Raum: worauf es ankommt, Fotos der Leitung, erledigt mit oder ohne Foto.
struct RoomPage: View {
    let id: String
    @ObservedObject var model: RoomsModel
    @Environment(\.dismiss) private var dismiss
    @State private var focusText = ""
    @State private var camera: Shot?
    @State private var removing = false
    private enum Shot: String, Identifiable { case info, done; var id: String { rawValue } }

    private var index: Int { model.rooms.firstIndex { $0.id == id } ?? 0 }
    private var room: RoomItem? { model.rooms.first { $0.id == id } }

    var body: some View {
        FootScroll {
            if let r = room {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 14) {
                        PrioTag(index: index, size: 56)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(r.name).font(.pt(25, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).lineLimit(2)
                            Text(T("Priorität %@", RoomPriority.letter(index))).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        }
                        Spacer(minLength: 0)
                        // Entfernen ist selten: klein oben rechts, mit Rückfrage, statt groß unter den Haupttasten.
                        if model.canEdit {
                            Button { Haptics.tap(); removing = true } label: {
                                Image(systemName: "trash").font(.mark(16, .semibold)).foregroundStyle(Palette.soft).frame(width: 40, height: 40).background(Palette.surface, in: Circle()).frame(width: 44, height: 44).contentShape(Circle())
                            }
                            .buttonStyle(PressStyle()).accessibilityLabel(T("Raum entfernen"))
                        }
                    }
                    VStack(alignment: .leading, spacing: 14) {
                        if model.canEdit {
                            TextField(T("Worauf kommt es hier an?"), text: $focusText, axis: .vertical).lineLimit(2...8).font(.pt(17, .medium)).foregroundStyle(Palette.ink)
                        } else if let f = r.focus, !f.isEmpty {
                            Text(f).font(.pt(17, .medium)).foregroundStyle(Palette.ink)
                        }
                        if model.canEdit || !(r.photos ?? []).isEmpty { photos(r) }
                    }
                    .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
                    if let d = r.done?[model.today] {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack(spacing: 10) {
                                Image(systemName: "checkmark").font(.mark(17, .heavy)).foregroundStyle(Palette.link)
                                Text([T("Erledigt"), d.name ?? "", T("%@ Uhr", Fmt.time(iso: d.at))].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            }
                            if let u = absoluteURL(d.photo) { AsyncImage(url: u) { $0.image?.resizable().scaledToFit() }.clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous)) }
                        }
                        .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround(26)
                    }
                    if let e = model.error { Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous)) }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 8)
            }
        } foot: {
            if room?.done?[model.today] != nil {
                key(T("Doch nicht fertig")) { Task { await model.act("undone", id) } }
            } else {
                HStack(spacing: 10) {
                    key(T("Erledigt")) { Task { if await model.act("done", id) { dismiss() } } }
                    key(T("Mit Foto"), symbol: "camera.fill", main: true) { camera = .done }
                }
            }
        }
        .alert(T("Raum entfernen?"), isPresented: $removing) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Entfernen"), role: .destructive) { Task { if await model.save(model.payload.filter { $0["id"] as? String != id }) { dismiss() } } }
        } message: { Text(T("Notiz und Fotos dieses Raums gehen mit.")) }
        .sheetGround()
        .scrollDismissesKeyboard(.interactively)
        .onAppear { focusText = room?.focus ?? "" }
        .onDisappear {
            let t = focusText.trimmingCharacters(in: .whitespacesAndNewlines)
            guard model.canEdit, let i = model.rooms.firstIndex(where: { $0.id == id }), t != model.rooms[i].focus ?? "" else { return }
            model.rooms[i].focus = t
            model.saveSoon()
        }
        .fullScreenCover(item: $camera) { shot in
            CameraView { image, _ in
                guard let image, let url = PhotoEncoder.dataURL(from: image, maxSide: 1280) else { return }
                Task { if await model.act(shot == .done ? "done" : "photo", id, ["photo": url]), shot == .done { dismiss() } }
            }
            .ignoresSafeArea()
        }
    }

    private func key(_ title: String, symbol: String? = nil, main: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 8) {
                if let symbol { Image(systemName: symbol).font(.mark(16, .semibold)) }
                Text(title).font(.pt(17, .semibold)).lineLimit(1).minimumScaleFactor(0.85)
            }
            .foregroundStyle(main ? Palette.keyGlyph : Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(main ? Palette.action : Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(model.busy).opacity(model.busy ? 0.6 : 1)
    }

    private func photos(_ r: RoomItem) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 8) {
            ForEach(r.photos ?? []) { p in
                Color.clear.aspectRatio(1, contentMode: .fit)
                    .overlay { AsyncImage(url: absoluteURL(p.url)) { $0.image?.resizable().scaledToFill() } }
                    .background(Palette.fill).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .contextMenu { if model.canEdit { Button(role: .destructive) { Task { await model.act("unphoto", id, ["photo": p.id]) } } label: { Label(T("Foto entfernen"), systemImage: "trash") } } }
            }
            if model.canEdit {
                Button { camera = .info } label: {
                    Color.clear.aspectRatio(1, contentMode: .fit)
                        .overlay { VStack(spacing: 6) { Image(systemName: "camera.fill").font(.mark(19, .semibold)); Text(T("Foto")).font(.pt(14, .semibold)) }.foregroundStyle(Palette.ink) }
                        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
                .buttonStyle(PressStyle())
            }
        }
    }
}

/// Abend-Rundgang: Video, Fotos oder genauer 3D-Scan. Aven schlägt vor, was morgen zuerst dran ist.
struct EveningWalk: View {
    @ObservedObject var model: RoomsModel
    @Environment(\.dismiss) private var dismiss
    @State private var shots: [UIImage] = []
    @State private var ideas: [RoomsModel.Idea]?
    @State private var cover: Cover?
    @State private var picks: [PhotosPickerItem] = []
    @State private var reading = false
    private enum Cover: String, Identifiable { case photo, video, scan; var id: String { rawValue } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("\(Text(ideas == nil ? T("Einmal durchgehen.") : T("Das schlägt Nello vor.")).foregroundStyle(Palette.ink)) \(Text(ideas == nil ? T("Nello sagt, was morgen zuerst dran ist.") : T("Du kannst es danach noch verschieben.")).foregroundStyle(Palette.soft))")
                    .font(.pt(28, .heavy)).tracking(-0.7).fixedSize(horizontal: false, vertical: true)
                if let ideas { proposal(ideas) } else { capture }
                if let e = model.error { Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
        }
        .sheetGround()
        .onAppear { model.error = nil }
        .onChange(of: picks) { _, list in
            guard !list.isEmpty else { return }
            Task {
                for p in list { if let d = try? await p.loadTransferable(type: Data.self), let i = UIImage(data: d) { append([i]) } }
                picks = []
            }
        }
        .fullScreenCover(item: $cover) { c in
            switch c {
            case .photo: CameraView { i, _ in if let i { append([i]) } }.ignoresSafeArea()
            case .video: CameraView(video: true) { _, u in
                guard let u else { return }
                reading = true
                Task { append(await VideoFrames.grab(u)); reading = false }
            }.ignoresSafeArea()
            case .scan: RoomScanFlow { names in
                Task {
                    let have = Set(model.rooms.map { $0.name.lowercased() })
                    let fresh = names.filter { !have.contains($0.lowercased()) }
                    if await model.save(model.payload + fresh.map { ["name": $0] as [String: Any] }) { dismiss() }
                }
            }
            }
        }
    }

    private func append(_ list: [UIImage]) { withAnimation(.schifta) { shots = Array((shots + list).prefix(10)) } }

    private var capture: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                way("video.fill", T("Video"), T("bis 2 Minuten")) { cover = .video }
                way("camera.fill", T("Fotos"), T("eins pro Raum")) { cover = .photo }
            }
            if RoomScanFlow.supported { way("cube.transparent", T("Genau vermessen"), T("3D-Scan mit dem Sensor deines iPhone Pro")) { cover = .scan } }
            PhotosPicker(selection: $picks, maxSelectionCount: 10, matching: .images) {
                Text(T("Aus der Mediathek")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 50)
            }
            if reading { HStack(spacing: 10) { ProgressView(); Text(T("Bilder werden aus dem Video geholt")).font(Typo.body).foregroundStyle(Palette.soft) } }
            if !shots.isEmpty {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                    ForEach(Array(shots.enumerated()), id: \.offset) { i, s in
                        Color.clear.aspectRatio(1, contentMode: .fit).overlay { Image(uiImage: s).resizable().scaledToFill() }
                            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                            .overlay(alignment: .topTrailing) {
                                Button { withAnimation(.schifta) { _ = shots.remove(at: i) } } label: { Image(systemName: "xmark").font(.mark(12, .heavy)).foregroundStyle(.white).frame(width: 30, height: 30).background(.black.opacity(0.5), in: Circle()).padding(6) }
                                    .accessibilityLabel(T("Foto entfernen"))
                            }
                    }
                }
                PrimaryButton(title: model.busy ? T("Nello schaut sich um") : T("Auswerten"), isLoading: model.busy) {
                    Task { let list = shots.compactMap { PhotoEncoder.dataURL(from: $0, maxSide: 900, quality: 0.7) }; let r = await model.scan(list)
                        // Nichts erkannt: das sagen, statt eine leere Liste zum Übernehmen zu zeigen. Sie hätte alle Räume gelöscht.
                        if let r, r.isEmpty { model.error = T("Auf den Bildern war kein Raum zu erkennen. Mach je Raum ein Foto.") }
                        withAnimation(.schifta) { ideas = r?.isEmpty == false ? r : nil } }
                }
            }
        }
    }

    private func way(_ symbol: String, _ title: String, _ sub: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            VStack(alignment: .leading, spacing: 10) {
                Image(systemName: symbol).font(.mark(26, .bold)).foregroundStyle(Palette.live)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(sub).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading)
                }
            }
            .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(26)
        }
        .buttonStyle(PressStyle())
    }

    private func proposal(_ list: [RoomsModel.Idea]) -> some View {
        VStack(spacing: 10) {
            ForEach(Array(list.enumerated()), id: \.element.key) { i, x in
                HStack(spacing: 14) {
                    PrioTag(index: i)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(x.name).font(Typo.strong).foregroundStyle(Palette.ink)
                        if let f = x.focus, !f.isEmpty { Text(f).font(Typo.small).foregroundStyle(Palette.soft) }
                    }
                    Spacer(minLength: 0)
                    if let p = x.photo, shots.indices.contains(p) { Image(uiImage: shots[p]).resizable().scaledToFill().frame(width: 50, height: 50).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous)) }
                }
                .padding(14).cardGround(26)
            }
            PrimaryButton(title: T("Für morgen übernehmen"), isLoading: model.busy) {
                Task {
                    guard await model.save(list.map { x in var b: [String: Any] = ["name": x.name, "focus": x.focus ?? ""]; if let id = x.id { b["id"] = id }; return b }) else { return }
                    // Das Foto gehört zum Raum, damit das Team sieht, was gemeint ist.
                    for x in list { if let p = x.photo, shots.indices.contains(p), let r = model.rooms.first(where: { $0.name == x.name }), let u = PhotoEncoder.dataURL(from: shots[p], maxSide: 1280) { await model.act("photo", r.id, ["photo": u]) } }
                    dismiss()
                }
            }
            .padding(.top, 6)
        }
    }
}

/// In der Schicht-Karte auf „Heute" (Stefan, 22.12.2026): die wichtigsten Räume genau dieses Objekts als kleine
/// Marken mit Prioritäts-Buchstaben. Ein Tipp öffnet alle Räume. Ohne Räume steht hier nichts.
struct RoomChips: View {
    private struct R: Decodable { struct Site: Decodable { var site: String; var total: Int?; var rooms: [Item] }; var sites: [Site]? }
    private struct Item: Decodable, Identifiable { var id: String; var name: String; var index: Int; var done: Bool }
    let site: String
    @EnvironmentObject private var state: AppState
    @State private var list: [Item] = []
    @State private var open = false

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            if !list.isEmpty {
                // Eine Zeile so breit wie die Taste darunter (Stefan, 26.12.2026, 20:16): der erste Raum mit Namen, die anderen als
                // kleine Marken in ihrer Farbe. Keine Überschrift, kein „+4"; ein Tipp öffnet alle Räume.
                line.padding(.top, 16)
            }
        }
        .task(id: "\(site)|\(state.livePulse)") { await load() }
        .sheet(isPresented: $open, onDismiss: { Task { await load() } }) {
            RoomsSheet(site: site)
        }
    }

    private var line: some View {
        Button { Haptics.tap(); open = true } label: {
            HStack(spacing: 12) {
                if let first = list.first {
                    // Kein Buchstabe: ein ruhiges Raum-Zeichen, die Zeile darunter sagt „Zuerst".
                    Image(systemName: "door.left.hand.open").font(.mark(15, .semibold)).foregroundStyle(Palette.calm)
                        .frame(width: 34, height: 34).background(Palette.calm.opacity(0.12), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                    // Zwei klare Zeilen statt einer langen (Stefan, 01.01.2027, 14:16: „übersichtlicher, auch Behandlungsräume, Prioritäten").
                    VStack(alignment: .leading, spacing: 1) {
                        Text(first.name).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85).contentTransition(.opacity)
                        Text(list.count > 2 ? T("Zuerst, danach %d weitere", list.count - 1) : list.count == 2 ? T("Zuerst, danach %@", list[1].name) : T("Zuerst dran"))
                            .font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85).contentTransition(.numericText())
                    }
                }
                // Ein Tipp zeigt alle.
                Spacer(minLength: 0)
            }
            // Ohne grauen Kasten: die Karte ist schon die Fläche, und der Name hat Platz (Stefan, 26.12.2026, 20:55).
            .frame(minHeight: 44).frame(maxWidth: .infinity).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .ignore).accessibilityLabel([T("Alle Räume"), list.map(\.name).joined(separator: ", ")].joined(separator: ": ")).accessibilityAddTraits(.isButton)
    }

    private func load() async {
        guard let r: R = try? await state.api.get("api/rooms", query: ["today": "1", "only": site]), let s = r.sites?.first else {
            return
        }
        let next = Array(s.rooms.filter { !$0.done }.prefix(6))
        withAnimation(.schifta) { list = next }
    }
}

/// Womit heute an welchem Objekt angefangen wird, für „Aufgaben" auf „Heute".
@MainActor
final class RoomsNow: ObservableObject {
    struct Item: Decodable, Identifiable, Equatable { var id: String; var name: String; var index: Int; var done: Bool }
    struct Site: Decodable, Identifiable, Equatable { var site: String; var rooms: [Item]; var id: String { site } }
    private struct R: Decodable { var sites: [Site]? }
    @Published private(set) var sites: [Site] = []

    /// `at`: das Objekt, das „Heute" gerade zeigt. `hide`: dieses zeigt schon die Schicht-Karte darüber, hier nicht doppelt.
    func load(_ api: APIClient, at: String?, hide: String?) async {
        guard let r: R = try? await api.get("api/rooms", query: at.map { ["today": "1", "at": $0] } ?? ["today": "1"]) else { return }
        let next = (r.sites ?? []).filter { $0.site.lowercased() != (hide ?? "").lowercased() }
            .map { Site(site: $0.site, rooms: $0.rooms.filter { !$0.done }) }.filter { !$0.rooms.isEmpty }
        withAnimation(.schifta) { sites = next }
    }
}

/// Eine kleine Zeile in der Karte des Objekts: „Zuerst", dann so viele Räume, wie nebeneinander passen. Kein Verlauf, keine eigene
/// Karte (Stefan, 26.12.2026, 22:22: „wo weiß ich, welche Prio wohin gehört, viel kleiner"). Ein Tipp öffnet alle Räume.
struct FirstRooms: View {
    let rooms: [RoomsNow.Item]
    let open: () -> Void
    var body: some View {
        Button { Haptics.tap(); open() } label: {
            HStack(spacing: 0) {
                ViewThatFits(in: .horizontal) { line(3); line(2); line(1) }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 30).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .ignore).accessibilityLabel(T("Zuerst dran") + ": " + rooms.map(\.name).joined(separator: ", ")).accessibilityAddTraits(.isButton)
    }
    private func line(_ n: Int) -> some View {
        // „Zuerst Behandlungsraum 1, dann WC": Worte statt Buchstaben.
        HStack(spacing: 8) {
            FirstTag()
            ForEach(Array(rooms.prefix(n).enumerated()), id: \.element.id) { i, r in
                Text(i == 0 ? r.name : T("dann %@", r.name)).font(.pt(15, .medium)).foregroundStyle(i == 0 ? Palette.ink : Palette.soft).lineLimit(1)
                    .fixedSize(horizontal: n > 1, vertical: false)
            }
        }
    }
}

/// Alle Räume eines Objekts als Blatt: oben steht groß, um welches Objekt es geht.
struct RoomsSheet: View {
    let site: String
    var body: some View {
        ScrollView {
            RoomsSection(site: site, named: true).padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
        }
        .sheetGround().fittedSheet()
    }
}
