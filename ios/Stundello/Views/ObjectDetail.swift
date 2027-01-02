import SwiftUI
import MapKit
import QuickLook

// MARK: - Daten der Objekt-Akte (`GET api/objects?id=` → { object })

struct ObjectDetailEnvelope: Decodable { var object: ObjectDetailResponse? }

struct ObjectDetailResponse: Decodable {
    struct Site: Decodable { var id: String?; var name: String; var address: String?; var lat: Double?; var lng: Double?; var clientEmail: String? }
    struct Person: Decodable, Identifiable, Hashable { var email: String; var name: String?; var avatarUrl: String?; var hourlyRate: Double?; var assigned: Bool?; var id: String { email }; var display: String { (name?.isEmpty == false ? name : nil) ?? email } }
    struct Progress: Decodable, Hashable { var done: Int?; var total: Int? }
    struct TaskItem: Decodable, Identifiable, Hashable { var id: String; var title: String; var date: String?; var forEmail: String?; var priority: String?; var progress: Progress? }
    struct Doc: Decodable, Identifiable, Hashable { var id: String; var title: String; var fileName: String?; var fileUrl: String? }
    struct PersonHours: Decodable, Hashable { var email: String; var minutes: Double?; var shifts: Int? }
    struct Numbers: Decodable, Hashable { var shifts: Int?; var hours: Double?; var byPerson: [PersonHours]? }
    struct Entry: Decodable, Hashable, Identifiable { var id: String?; var date: String; var startTime: String?; var endTime: String?; var userEmail: String?; var label: String?; var title: String?
        var key: String { (id ?? "") + date + (startTime ?? "") + (userEmail ?? "") }
    }
    struct Customer: Decodable, Hashable { var company: String?; var contactName: String?; var phone: String?; var email: String?; var billingAddress: String? }
    struct Scope: Decodable, Hashable { var area: String?; var interval: String? }
    struct Contract: Decodable, Hashable { var billing: String?; var amount: Double?; var term: String?; var noticeAmount: Double?; var noticeUnit: String?; var renewal: String?; var renewalMonths: Double?; var startDate: String?; var endDate: String?; var scope: [Scope]?; var special: String? }
    struct Hints: Decodable, Hashable { var access: String?; var alarmHint: String?; var materials: String?; var todo: String?; var wifiName: String?; var wifiPassword: String?; var parking: String?; var onSite: String? }
    struct File: Decodable, Hashable { var customer: Customer?; var contract: Contract?; var hints: Hints?; var demo: Bool? }
    struct Client: Decodable, Hashable { var email: String?; var name: String?; var state: String? }
    struct Economics: Decodable, Hashable { var revenue: Double?; var labor: Double?; var laborComplete: Bool?; var margin: Double?; var marginPct: Double?; var billing: String?; var amount: Double?
        /// Einsätze der letzten 30 Tage; zwei Leute beim selben Termin zählen einmal.
        var visits: Int?
    }
    /// Was sonst an diesem Objekt abgelegt ist: Anzahl, davon offen.
    struct Filed: Decodable, Hashable {
        struct Part: Decodable, Hashable { var count: Int?; var open: Int?; var at: String? }
        var inspections: Part?; var complaints: Part?; var forms: Part?; var keys: Part?
    }

    var site: Site?
    var imageUrl: String?
    var city: String?
    var areas: [String]?
    var people: [Person]?
    var tasks: [TaskItem]?
    var documents: [Doc]?
    var numbers: Numbers?
    var entries: [Entry]?
    var file: File?
    var client: Client?
    var economics: Economics?
    var filed: Filed?
}

struct MineEnvelope: Decodable { var mine: MineObject? }
struct MineObject: Decodable {
    struct Employer: Decodable { var company: String?; var name: String?; var email: String?; var phone: String?; var avatarUrl: String? }
    struct Next: Decodable, Hashable { var date: String; var startTime: String?; var endTime: String? }
    var site: String?
    var address: String?
    var employer: Employer?
    var shifts: Int?
    var hours: Double?
    var hoursMonth: Double?
    var hourlyRate: Double?
    var earned: Double?
    var earnedMonth: Double?
    var lastAt: String?
    var next: [Next]?
}
struct HintsEnvelope: Decodable { var hints: ObjectDetailResponse.Hints? }

// MARK: - Echtes Bild vom Objekt

/// Hochgeladenes Foto, sonst Apple „Umsehen" (Straßenansicht) am Standort,
/// sonst Satelliten-Ausschnitt. Ergebnisse bleiben im Speicher.
@MainActor
final class PlaceImageCache {
    static let shared = PlaceImageCache()
    var images: [String: UIImage] = [:]
    var misses: Set<String> = []
    var places: [String: CLLocationCoordinate2D] = [:]
    var maps: [String: UIImage] = [:]

    /// Nach dem Speichern: Bild, Karte und Ort neu holen, die Adresse kann eine andere sein.
    func forget(_ name: String) {
        let n = name.lowercased()
        for k in [n, n + "#badge"] { images[k] = nil; misses.remove(k) }
        for k in [n + "-d", n + "-h"] { maps[k] = nil }
        places[n] = nil
    }

    /// Kein Standort gespeichert: aus der Adresse ermitteln (nur mit Hausnummer, sonst wäre es irgendwo im Ort).
    func locate(_ key: String, address: String?) async -> CLLocationCoordinate2D? {
        if let hit = places[key] { return hit }
        guard let address, address.contains(where: \.isNumber) else { return nil }
        guard let c = try? await CLGeocoder().geocodeAddressString(address).first?.location?.coordinate else { return nil }
        places[key] = c
        return c
    }

    /// Kleine Karte mit dem Standort in der Mitte.
    func map(for key: String, coordinate: CLLocationCoordinate2D, dark: Bool) async -> UIImage? {
        let k = key + (dark ? "-d" : "-h")
        if let hit = maps[k] { return hit }
        let o = MKMapSnapshotter.Options()
        o.region = MKCoordinateRegion(center: coordinate, latitudinalMeters: 320, longitudinalMeters: 320)
        o.size = CGSize(width: 120, height: 120)
        o.traitCollection = UITraitCollection(userInterfaceStyle: dark ? .dark : .light)
        let snap = try? await MKMapSnapshotter(options: o).start()
        maps[k] = snap?.image
        return snap?.image
    }

    func image(for key: String, coordinate: CLLocationCoordinate2D, size: CGSize) async -> UIImage? {
        if let hit = images[key] { return hit }
        if misses.contains(key) { return nil }
        if let scene = try? await MKLookAroundSceneRequest(coordinate: coordinate).scene {
            let opts = MKLookAroundSnapshotter.Options()
            opts.size = size
            if let snap = try? await MKLookAroundSnapshotter(scene: scene, options: opts).snapshot {
                images[key] = snap.image
                return snap.image
            }
        }
        let o = MKMapSnapshotter.Options()
        o.region = MKCoordinateRegion(center: coordinate, latitudinalMeters: 140, longitudinalMeters: 140)
        o.size = size
        o.preferredConfiguration = MKImageryMapConfiguration(elevationStyle: .realistic)
        if let snap = try? await MKMapSnapshotter(options: o).start() {
            images[key] = snap.image
            return snap.image
        }
        misses.insert(key)
        return nil
    }
}

struct PlaceImage: View {
    let name: String
    var imageUrl: String?
    var coordinate: CLLocationCoordinate2D?
    var size = CGSize(width: 800, height: 520)
    var address: String? = nil
    /// Meldet, dass es kein Bild gibt und das Gebäude in 3D dasteht.
    var bareNow: Binding<Bool>? = nil
    @State private var auto: UIImage?
    @ObservedObject private var store = SiteIconStore.shared
    @State private var settled = false
    private var bare: Bool { store.bare.contains(name.lowercased()) }
    private var photo: URL? { absoluteURL(imageUrl?.isEmpty == false ? imageUrl : store.photos[name.lowercased()]) }

    var body: some View {
        // Das Bild füllt nur den Rahmen und bestimmt NIE die Breite: sonst wird die Seite
        // breiter als der Bildschirm und lässt sich seitlich schieben (Stefan, 15.12.2026).
        Color.clear.overlay {
            if let url = photo {
                SitePicture(url: url) { fallback }
            } else if let img = auto ?? PlaceImageCache.shared.images[name.lowercased()], !bare {
                Image(uiImage: img).resizable().scaledToFill().transition(.opacity)
            } else if bare || settled {
                fallback
            } else {
                // Noch nicht klar, ob es ein Bild gibt: kein Zeichen, das gleich wieder verschwindet.
                // Die Farbe des Objekts statt Grau: weiße Schrift davor bleibt lesbar.
                DoneGlow(tone: store.color(for: name))
            }
        }
        .clipped()
        .onChange(of: photo == nil && auto == nil && PlaceImageCache.shared.images[name.lowercased()] == nil && (bare || settled), initial: true) { _, now in
            if bareNow?.wrappedValue != now { withAnimation(.schifta) { bareNow?.wrappedValue = now } }
        }
        .task(id: "\(name)|\(photo?.absoluteString ?? "")|\(address ?? "")|\(bare)|\(store.ready)") {
            guard photo == nil, !bare, store.ready else { return }
            defer { if !Task.isCancelled { withAnimation(.schifta) { settled = true } } }
            var place = coordinate
            if place == nil { place = await PlaceImageCache.shared.locate(name.lowercased(), address: address) }
            guard let c = place else { return }
            let img = await PlaceImageCache.shared.image(for: name.lowercased(), coordinate: c, size: size)
            withAnimation(.schifta) { auto = img }
        }
    }

    private var fallback: some View {
        // Das Zeichen richtet sich nach der Fläche und passt immer ganz hinein.
        GeometryReader { g in
            // Genug Platz: das Zeichen für Objekte, wie beim Anlegen.
            if min(g.size.width, g.size.height) >= 110 {
                // Ohne Bild steht das Gebäude frei auf dem Grund der Seite, ohne weiße Fläche (Stefan, 26.12.2026, 10:47).
                DotHouse(size: g.size.height / 1.4, calm: true, kind: store.kind(for: name).id).allowsHitTesting(false)
                    .frame(width: g.size.width, height: g.size.height)
                    .background(bareNow == nil ? Palette.surface : .clear)
            } else {
            BigSiteIcon(symbol: store.kind(for: name).symbol, color: store.colorHex(for: name), size: min(72, min(g.size.width, g.size.height) * 0.42))
                .frame(width: g.size.width, height: g.size.height)
            }
        }
    }
}

/// Der Standort als kleine Karte; ein Tipp öffnet ihn in Google Maps.
struct PlaceMapThumb: View {
    let name: String
    var address: String?
    var coordinate: CLLocationCoordinate2D?
    var side: CGFloat = 62
    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL
    @State private var map: UIImage?
    @State private var place: CLLocationCoordinate2D?

    var body: some View {
        Group {
            if let map, let place {
                Button {
                    Haptics.tap()
                    if let u = URL(string: "https://www.google.com/maps/search/?api=1&query=\(place.latitude),\(place.longitude)") { openURL(u) }
                } label: {
                    Image(uiImage: map).resizable().scaledToFill()
                        .frame(width: side, height: side)
                        .overlay { Image(systemName: "mappin.circle.fill").font(.mark(22, .bold)).symbolRenderingMode(.palette).foregroundStyle(.white, Color(hex: 0xE0483A)) }
                        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(.white, lineWidth: 3))
                        .shadow(color: .black.opacity(0.06), radius: 5, y: 2)
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(T("In Google Maps öffnen"))
                .transition(.scale(scale: 0.7).combined(with: .opacity))
            }
        }
        .task(id: "\(name)\(scheme == .dark)") {
            var c = coordinate
            if c == nil { c = await PlaceImageCache.shared.locate(name.lowercased(), address: address) }
            guard let c else { return }
            let img = await PlaceImageCache.shared.map(for: name.lowercased(), coordinate: c, dark: scheme == .dark)
            withAnimation(.schifta) { place = c; map = img }
        }
    }
}

// MARK: - Objekt-Seite

struct ObjectDetailView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss
    /// Karte am Objekt: flach, lange halten fährt sie aus.
    @State private var mapBig = false
    @ObservedObject private var inviteLook = InviteLook.shared
    let row: ObjectRow
    @State private var detail: ObjectDetailResponse?
    /// Kennung am Server. Aus einer Aufgabe oder Schicht heraus ist zuerst nur der Name bekannt.
    @State private var knownId: String?
    private var siteId: String { detail?.site?.id ?? knownId ?? row.id }
    @State private var mine: MineObject?
    @State private var hints: ObjectDetailResponse.Hints?
    @State private var record: SiteRecord?
    @State private var loaded = false
    /// Die Akte kam nicht an: nie Nullen zeigen, sondern sagen, woran es liegt.
    @State private var failed = false
    @State private var sheet: Sheet?
    @State private var openTask: String?
    private struct IdBox: Identifiable { let id: String }
    @State private var file: URL?
    /// Zeichen und Farbe, direkt vom Zeichen im Kopf aus.
    @State private var looking = false
    @State private var lookBefore: (icon: String?, color: UInt32?) = (nil, nil)
    @ObservedObject private var looks = SiteIconStore.shared
    /// Kein Bild am Objekt: das Gebäude steht frei, der Name in Tinte darunter.
    @State private var bareHero = false

    private enum Sheet: String, Identifiable { case edit, task, plan, invite, money, people, hints, customer, end, leads; var id: String { rawValue } }
    /// Vorgewählte Person beim Einteilen aus „Hinzufügen".
    @State private var planWho = ""

    private var isAdmin: Bool { state.lens == .admin }
    private var isClient: Bool { state.lens == .client }
    @State private var visits: [ClientVisit] = []
    private var jobSite: JobSite? { state.sites.first { $0.name.lowercased() == row.name.lowercased() } }
    private var coordinate: CLLocationCoordinate2D? {
        let lat = detail?.site?.lat ?? jobSite?.lat, lng = detail?.site?.lng ?? jobSite?.lng
        guard let lat, let lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }
    private var address: String? { detail?.site?.address ?? mine?.address ?? row.address ?? jobSite?.addressLine }
    private var people: [ObjectDetailResponse.Person] { detail?.people ?? [] }
    private var assigned: [ObjectDetailResponse.Person] { people.filter { $0.assigned == true } }
    private func hours(_ email: String) -> Double { ((detail?.numbers?.byPerson ?? []).first { $0.email == email.lowercased() }?.minutes ?? 0) / 60 }
    private func person(_ email: String?) -> ObjectDetailResponse.Person? { people.first { $0.email == (email ?? "").lowercased() } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                hero
                // Zuerst: wer ist gerade hier? (Stefan, 26.12.2026, 22:17)
                if !HereNow.people(row.name, state, known: row.liveNow ?? []).isEmpty {
                    HereNow(site: row.name, known: row.liveNow ?? [], face: 42).padding(16).cardGround(26).environment(\.onCard, true).transition(.opacity)
                }
                if state.activeShift == nil, !isClient {
                    Button { Haptics.firm(); dismiss(); state.startHere(row.name) } label: {
                        HStack(spacing: 9) {
                            Image(systemName: "play.fill").font(.mark(16, .heavy))
                            Text(T("Schicht hier starten")).font(.pt(18, .bold))
                        }
                        .foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
                // Der Standort steht gleich unter dem Kopf (Stefan, 19.12.2026, 21:07 Uhr), flach; lange halten fährt die Karte aus.
                mapCard
                if isAdmin { actionRow }
                if failed { retryCard }
                if isAdmin { if !failed || detail != nil { stats } } else if isClient { clientCards } else { mineCards }
                if isAdmin, let e = detail?.economics { EconomicsCard(e: e) { sheet = .money } }
                if isAdmin { customerCard }
                if isAdmin, detail != nil { teamSection }
                upcoming
                if isAdmin, let tasks = detail?.tasks, !tasks.isEmpty { taskSection(tasks) }
                if isAdmin, let c = detail?.file?.contract, c.startDate != nil || !(c.scope ?? []).isEmpty || !(c.special ?? "").isEmpty { contractCard(c) }
                RoomsSection(site: row.name, soft: state.activeShift == nil)
                if !isClient { FocusSection(site: row.name) }
                OnSiteSection(site: row.name)
                hintsCard
                openLines
                SiteDocsSection(site: row.name, filed: detail?.filed)
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 4)
            .padding(.bottom, 120)
            // Immer genau so breit wie die Seite: nie seitlich schiebbar (Stefan, 26.12.2026, 12:36), wie auf „Heute".
            .containerRelativeFrame(.horizontal)
        }
        .pageBackground()
        .navigationTitle("")
        .foldingHead(row.name, sub: address, after: 200, width: 200)
        .toolbar {
            if isAdmin {
                HeadItem(.topBarTrailing) {
                    Menu {
                        Button { sheet = .edit } label: { Label(T("Bearbeiten"), systemImage: "pencil") }
                        Button { sheet = .edit } label: { Label(T("Foto ändern"), systemImage: "camera") }
                        Button { sheet = .task } label: { Label(T("Aufgaben anlegen"), systemImage: "checklist") }
                        Button { sheet = .plan } label: { Label(T("Einsatz planen"), systemImage: "calendar.badge.plus") }
                        Button { sheet = .invite } label: { Label(T("Mitarbeiter einladen"), systemImage: "person.badge.plus") }
                        // Wer an diesem Objekt Ansprechperson ist, auch mehrere (SiteLeads.swift).
                        Button { sheet = .leads } label: { Label(T("Leitung am Objekt"), systemImage: "person.2") }
                        Button { openRoute() } label: { Label(T("Route"), systemImage: "arrow.triangle.turn.up.right.diamond") }
                        // Objekt gekündigt oder aufgegeben (Stefan, 30.12.2026, 05:17): erst die Vorschau, dann das Ende.
                        Button(role: .destructive) { sheet = .end } label: { Label(T("Objekt beenden"), systemImage: "archivebox") }
                    } label: {
                        HeadIcon("plus")
                    }
                    .accessibilityLabel(T("Mehr"))
                }
            }
        }
        .sheet(item: $sheet, onDismiss: { if sheet == nil { planWho = "" }; Task { await load() } }) { s in
            Group {
                switch s {
                case .edit: SiteEditorSheet(existing: record ?? SiteRecord(name: row.name, address: address), onDone: {})
                case .task: NewTaskSheet(presetSite: row.name)
                case .plan: CalendarNewEntrySheet(date: Date(), members: people.map { CalMember(name: $0.display, email: $0.email, role: nil) }, presetSite: row.name, presetWho: planWho) { await state.refreshSchedule() }
                case .invite: InviteSheet(site: row.name)
                case .people:
                    SitePeopleSheet(siteId: siteId, site: row.name, assigned: Set(assigned.map { $0.email.lowercased() }), client: detail?.site?.clientEmail?.lowercased()) { mail in
                        sheet = nil
                        // Erst das eine Blatt schließen lassen. Die Person gilt nur für dieses eine Mal.
                        Task { try? await Task.sleep(for: .milliseconds(450)); planWho = mail; sheet = .plan }
                    }
                case .hints: SiteHintsSheet(siteId: siteId, hints: detail?.file?.hints)
                case .customer: SiteCustomerSheet(siteId: siteId, customer: detail?.file?.customer)
                case .money: if let detail { EconomicsSheet(siteId: siteId, site: row.name, detail: detail) { await load() } }
                case .end: EndSheet(what: .site(id: siteId, name: row.name)) { dismiss() }
                case .leads: SiteLeadsSheet(site: row.name)
                }
            }
            .modifier(DetailDetents(low: s == .invite && inviteLook.sent)).schiftaSheet()
        }
        .sheet(isPresented: $looking, onDismiss: saveLook) {
            SiteLookSheet(symbol: looks.kind(for: row.name).symbol, icon: lookIcon, color: lookColor)
                .fittedSheet()
        }
        .quickLookPreview($file)
        .task { await load() }
        .refreshable { await load() }
    }

    // Zeichen und Farbe: jede Wahl ist sofort überall zu sehen, gespeichert wird beim Schließen.
    private var lookIcon: Binding<String> {
        Binding(get: { looks.kind(for: row.name).id }, set: { looks.set(row.name, $0) })
    }
    private var lookColor: Binding<UInt32> {
        Binding(get: { looks.colorHex(for: row.name) }, set: { looks.setColor(row.name, $0) })
    }
    private func openLook() {
        let key = row.name.lowercased()
        lookBefore = (looks.icons[key], looks.colors[key])
        looking = true
    }
    private func saveLook() {
        let key = row.name.lowercased()
        let before = lookBefore
        let icon = looks.icons[key], color = looks.colors[key]
        guard icon != before.icon || color != before.color else { return }
        var b: [String: Any] = ["name": row.name]
        if let icon { b["icon"] = icon }
        if let color { b["color"] = SiteIconStore.hexString(color) }
        let body = b
        Task {
            struct Ignore: Decodable {}
            do {
                let _: Ignore = try await state.api.request("POST", "api/sites", body: body)
                Haptics.notify(.success)
                // Frisch vom Server, sonst zeigt „Bearbeiten" noch die alte Farbe.
                await load()
            } catch {
                // Nicht gespeichert: zurück auf den alten Stand, nichts vortäuschen.
                looks.icons[key] = before.icon
                looks.colors[key] = before.color
                state.notice = state.handle(error)
            }
        }
    }

    // Auftraggeber: die nächsten Termine (ohne Namen) und der Weg zur Leitung.
    @ViewBuilder private var clientCards: some View {
        let here = visits.filter { $0.site.lowercased() == row.name.lowercased() }
        if !here.isEmpty {
            section(T("Nächste Termine")) {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(here.prefix(4), id: \.self) { v in
                        Text(v.line).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 18).padding(.vertical, 13)
                    }
                }
                .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
            }
        }
        if state.leadPerson != nil { ClientMessageKey() }
    }

    // Kopf: Bild, Name, Ort
    private var hero: some View {
        ZStack(alignment: .bottomLeading) {
            PlaceImage(name: row.name, imageUrl: detail?.imageUrl ?? record?.imageUrl ?? row.imageUrl, coordinate: coordinate, address: address, bareNow: $bareHero)
                .frame(height: bareHero ? 262 : 250).frame(maxWidth: .infinity)
                .padding(.bottom, bareHero ? 84 : 0)
            // Nur so viel Schatten, dass der Name lesbar bleibt (Stefan, 26.12.2026, 10:55: „schwarz hier weniger").
            if !bareHero {
                LinearGradient(stops: [.init(color: .black.opacity(0), location: 0.52), .init(color: .black.opacity(0.42), location: 1)], startPoint: .top, endPoint: .bottom)
            }
            HStack(alignment: .center, spacing: 12) {
                if isAdmin {
                    Button { Haptics.tap(); openLook() } label: { SiteBadge(name: row.name, size: 46, onColor: !bareHero).contentShape(Rectangle()) }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Zeichen und Farbe"))
                } else {
                    SiteBadge(name: row.name, size: 46, onColor: !bareHero)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.name).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(bareHero ? Palette.ink : .white).lineLimit(1).minimumScaleFactor(0.7)
                        .shadow(color: .black.opacity(bareHero ? 0 : 0.35), radius: 8)
                    // Die Adresse steht gleich darunter an der Karte, hier nicht noch einmal.
                }
            }
            .padding(.horizontal, bareHero ? 2 : 18).padding(.bottom, bareHero ? 6 : 18)
        }
        .clipShape(RoundedRectangle(cornerRadius: bareHero ? 0 : 26, style: .continuous))
        .overlay(alignment: .topTrailing) {
            if isAdmin {
                Button { sheet = .edit } label: {
                    // Auf dem Foto weiß auf dunklem Glas, ohne Foto Tinte auf Weiß: vorher war es weiß auf weiß (Stefan, 26.12.2026, 10:47).
                    Image(systemName: "camera.fill").font(.mark(14, .bold)).foregroundStyle(bareHero ? Palette.ink : .white)
                        .frame(width: 40, height: 40).background(bareHero ? AnyShapeStyle(Palette.surface) : AnyShapeStyle(Color.black.opacity(0.35)), in: Circle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Foto ändern"))
                .padding(.top, bareHero ? 4 : 14).padding(.trailing, bareHero ? 0 : 14)
            }
        }
        .shadow(color: .black.opacity(bareHero ? 0 : 0.06), radius: 5, y: 2)
    }

    private var actionRow: some View {
        // Alle Tasten stehen fest nebeneinander, nichts muss mehr zur Seite geschoben werden (Stefan, 26.12.2026, 12:36).
        HStack(spacing: 8) {
            action("calendar.badge.plus", T("Planen")) { sheet = .plan }
            action("checklist", T("Aufgaben")) { sheet = .task }
            action("person.badge.plus", T("Einladen")) { sheet = .invite }
            action("arrow.triangle.turn.up.right.diamond", T("Route")) { openRoute() }
        }
    }

    private func action(_ symbol: String, _ title: String, run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            VStack(spacing: 7) {
                Image(systemName: symbol).font(.mark(19, .semibold)).foregroundStyle(Palette.ink).frame(height: 24)
                Text(title).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
            }
            .frame(maxWidth: .infinity).padding(.top, 13).padding(.bottom, 11).padding(.horizontal, 4)
            .cardGround(26).environment(\.onCard, true).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var stats: some View {
        // Vier Zahlen in einer Karte statt in vier Kästchen.
        HStack(spacing: 0) {
            tile("\(assigned.count)", T("Team"))
            tile("\(detail?.tasks?.filter { ($0.progress?.done ?? 0) < ($0.progress?.total ?? 1) }.count ?? row.openTasks ?? 0)", T("Offen"))
            tile(String(format: "%.0f h", detail?.numbers?.hours ?? row.weekHours), T("30 Tage"))
            tile("\(detail?.economics?.visits ?? detail?.numbers?.shifts ?? 0)", T("Einsätze"))
        }
        .padding(.vertical, 14).padding(.horizontal, 6)
        .cardGround(26).environment(\.onCard, true)
        .redacted(reason: loaded ? [] : .placeholder)
    }

    private func tile(_ value: String, _ label: String) -> some View {
        VStack(spacing: 1) {
            Text(value).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
            Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
        }
        .frame(maxWidth: .infinity)
    }

    // Auftraggeber
    @ViewBuilder private var customerCard: some View {
        let c = detail?.file?.customer
        let client = detail?.client
        if c?.company != nil || c?.contactName != nil || client?.email != nil {
            section(T("Auftraggeber"), trailing: (T("Ändern"), { sheet = .customer }, nil)) {
                Card(padding: 16) {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 12) {
                            Avatar(name: c?.company ?? client?.name ?? "?", size: 46, email: client?.email)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(c?.company ?? client?.name ?? client?.email ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                                if let n = c?.contactName { Text(n).font(Typo.small).foregroundStyle(Palette.soft) }
                            }
                            Spacer(minLength: 0)
                            switch client?.state {
                            case "active": statePill(T("Hat Zugang"), Palette.live)
                            case "invited": statePill(T("Eingeladen"), Palette.faint)
                            default: EmptyView()
                            }
                        }
                        HStack(spacing: 8) {
                            if let p = c?.phone, let u = URL(string: "tel:" + p.filter { !$0.isWhitespace }) { contactButton("phone.fill", p) { openURL(u) } }
                            if let m = c?.email ?? client?.email, let u = URL(string: "mailto:" + m) { contactButton("envelope.fill", T("E-Mail")) { openURL(u) } }
                        }
                        if detail?.file?.demo == true { Text(T("Beispiel-Daten")).font(.pt(14, .bold)).foregroundStyle(Palette.faint) }
                    }
                }
            }
        }
    }

    private func statePill(_ t: String, _ c: Color) -> some View {
        Text(t).font(.pt(14, .heavy)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.14), in: Capsule())
    }

    private func contactButton(_ s: String, _ t: String, run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Label(t, systemImage: s).font(.pt(14, .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                .padding(.horizontal, 14).frame(height: 40).background(Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    // Team am Objekt
    private var teamSection: some View {
        section(T("Menschen am Objekt")) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 10) {
                    ForEach(assigned) { p in
                        // Ein Tipp öffnet die Karte der Person, wie überall.
                        if let m = state.company?.members?.items.first(where: { $0.email.lowercased() == p.email.lowercased() }) {
                            NavigationLink { PersonProfileView(member: m) } label: { face(p) }.buttonStyle(PressStyle())
                        } else { face(p) }
                    }
                    Button { planWho = ""; sheet = .plan } label: {
                        VStack(spacing: 6) {
                            Image(systemName: "calendar.badge.clock").font(.mark(20, .bold)).foregroundStyle(Palette.ink)
                                .frame(width: 58, height: 58).background(Palette.fill, in: Circle())
                            Text(T("Einteilen")).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                        }.frame(width: 76)
                    }.buttonStyle(PressStyle())
                    Button { sheet = .people } label: {
                        VStack(spacing: 6) {
                            Image(systemName: "person.badge.plus").font(.mark(19, .bold)).foregroundStyle(Palette.ink)
                                .frame(width: 58, height: 58).background(Palette.fill, in: Circle())
                            Text(T("Hinzufügen")).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                        }.frame(width: 76)
                    }.buttonStyle(PressStyle())
                }
                .padding(.horizontal, Metrics.pagePadding)
            }
            .padding(.horizontal, -Metrics.pagePadding)
        }
    }

    private func face(_ p: ObjectDetailResponse.Person) -> some View {
        let h = hours(p.email)
        return VStack(spacing: 6) {
            Avatar(name: p.display, size: 58, email: p.email, url: p.avatarUrl)
            Text(Who.short(p.display, p.email, among: assigned.map(\.display))).font(.pt(14, .bold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
            // Ohne Stunden steht nichts da statt „0,0".
            if h > 0 { Text(String(format: "%.1f", h).replacingOccurrences(of: ".", with: ",") + " " + T("Std.")).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8) }
            if let r = p.hourlyRate { Text(Money.eur(r) + "/h").font(.pt(14, .semibold)).foregroundStyle(Palette.faint).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .frame(width: 76).contentShape(Rectangle())
    }

    // Nächste Einsätze
    @ViewBuilder private var upcoming: some View {
        let adminEntries = detail?.entries ?? []
        let mineNext = mine?.next ?? []
        if isAdmin ? !adminEntries.isEmpty : !mineNext.isEmpty {
            section(isAdmin ? T("Nächste Einsätze") : T("Meine nächsten Einsätze"), trailing: isAdmin ? (T("Planen"), { sheet = .plan }, "plus") : nil, all: isAdmin ? nil : { dismiss(); state.selectedTab = 2 }) {
                VStack(spacing: 8) {
                    if isAdmin {
                        ForEach(Array(adminEntries.prefix(8).enumerated()), id: \.element.key) { i, e in
                            entryRow(date: e.date, from: e.startTime, to: e.endTime, who: person(e.userEmail), id: e.id, mail: e.userEmail)
                        }
                    } else {
                        // Nur ein Ausblick auf die nächsten sieben Tage; alles Weitere steht im Plan („Alle“).
                        let until = Fmt.dayKey(Calendar.current.date(byAdding: .day, value: 7, to: Date()) ?? Date())
                        let week = mineNext.filter { $0.date <= until }
                        ForEach(Array((week.isEmpty ? Array(mineNext.prefix(1)) : week).enumerated()), id: \.offset) { i, e in
                            entryRow(date: e.date, from: e.startTime, to: e.endTime, who: nil)
                        }
                    }
                }
                .padding(8)
                .cardGround(26).environment(\.onCard, true)
            }
        }
    }

    /// Ein Einsatz: Tag als Feld, Zeit, darunter was gerade gilt („Läuft bis 09:30", „Beginnt in 40 Min.", „In 3 Tagen").
    /// Ein Tipp öffnet den Einsatz mit allen Einzelheiten.
    private func entryRow(date: String, from: String?, to: String?, who: ObjectDetailResponse.Person?, id: String? = nil, mail: String? = nil) -> some View {
        let d = Fmt.date(fromDayKey: date)
        let entry = state.schedule.first { $0.date == date && ($0.startTime ?? "") == (from ?? "") && ($0.label ?? $0.title ?? "").lowercased() == row.name.lowercased() }
        return Button {
            Haptics.tap()
            // Einsätze anderer stehen nicht im eigenen Plan: die Leitung holt sie über Kennung und Person (31.12.2026, vorher tat der Tipp nichts).
            if let id, let mail, isAdmin { state.openShift(id, mail) } else if let entry { state.noteTarget = .shift(.entry(entry)) }
        } label: {
            HStack(spacing: 14) {
                // Der Tag liegt weiß auf der grauen Zeile, auch heute, wie in der Schichtkarte (Stefan, 31.12.2026, 11:24: „warum ist das blau?").
                DayTile(date: d ?? Date(), size: 52, ground: Palette.surface)
                VStack(alignment: .leading, spacing: 1) {
                    Text([from, to].compactMap { $0 }.joined(separator: "–")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                    Text([who.map { Who.shown($0.display, $0.email) }, moment(date, from, to)].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                }
                Spacer(minLength: 0)
                if let w = who { Avatar(name: w.display, size: 34, email: w.email, url: w.avatarUrl) }
                else if let l = length(from, to) { Text(l).font(.pt(15, .semibold)).foregroundStyle(Palette.soft) }
            }
            .padding(8).padding(.trailing, 8).background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(entry == nil && (id == nil || mail == nil))
    }

    private func minutes(_ t: String?) -> Int? {
        guard let p = t?.split(separator: ":").compactMap({ Int($0) }), p.count == 2 else { return nil }
        return p[0] * 60 + p[1]
    }
    private func length(_ from: String?, _ to: String?) -> String? {
        guard let a = minutes(from), let b = minutes(to) else { return nil }
        let n = b > a ? b - a : b + 1440 - a
        return n % 60 == 0 ? "\(n / 60) " + T("Std.") : String(format: "%d:%02d", n / 60, n % 60) + " " + T("Std.")
    }
    private func moment(_ date: String, _ from: String?, _ to: String?) -> String {
        guard let d = Fmt.date(fromDayKey: date) else { return "" }
        let cal = Calendar.current
        let n = cal.dateComponents([.day], from: cal.startOfDay(for: Date()), to: cal.startOfDay(for: d)).day ?? 0
        if n == 1 { return T("Morgen") }
        if n > 1 { return T("In %d Tagen", n) }
        if n < 0 { return "" }
        let now = cal.component(.hour, from: Date()) * 60 + cal.component(.minute, from: Date())
        if !isAdmin, let s = state.activeShift, (s.label ?? "").lowercased() == row.name.lowercased() { return T("Deine Schicht läuft") }
        // Heute hier schon gearbeitet und nichts läuft mehr: erledigt.
        if !isAdmin, state.shifts.contains(where: { $0.isDone && ($0.label ?? "").lowercased() == row.name.lowercased() && ($0.startDate.map { cal.isDateInToday($0) } ?? false) }) { return T("Heute schon erledigt") }
        guard let a = minutes(from) else { return T("Heute") }
        if now < a { let left = a - now; return left >= 60 ? T("Beginnt in %@", String(format: "%d:%02d", left / 60, left % 60) + " " + T("Std.")) : T("Beginnt in %@", "\(left) " + T("Min.")) }
        if let b = minutes(to), now > (b > a ? b : b + 1440) { return T("War bis %@ geplant", to ?? "") }
        return to.map { T("Geplant bis %@", $0) } ?? T("Heute")
    }

    /// Jede Aufgabe mit dem Gesicht der Person, Stand als Zahl und einem Tipp in die Aufgabe (Stefan, 26.12.2026, 17:11). Die leeren Ringe
    /// sahen aus wie Kästchen zum Abhaken und waren im Dunkeln kaum zu sehen.
    private func taskSection(_ tasks: [ObjectDetailResponse.TaskItem]) -> some View {
        section(T("Aufgaben"), trailing: (T("Neu"), { sheet = .task }, "plus")) {
            VStack(spacing: 10) {
                ForEach(tasks.prefix(8)) { t in
                    let done = t.progress?.done ?? 0, total = max(1, t.progress?.total ?? 1), full = done >= total
                    let who = person(t.forEmail)?.display
                    Button { Haptics.tap(); openTask = t.id } label: {
                        HStack(spacing: 13) {
                            if let who { Avatar(name: who, size: 42, email: t.forEmail, live: false) }
                            else { Image(systemName: "checklist").font(.mark(17, .semibold)).foregroundStyle(Palette.soft).frame(width: 42, height: 42).background(Palette.fill, in: Circle()) }
                            VStack(alignment: .leading, spacing: 2) {
                                Text(t.title).font(.pt(17, .semibold)).foregroundStyle(full ? Palette.soft : Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                                Text([who?.components(separatedBy: " ").first ?? T("Noch niemand"), t.date.map { $0 == Fmt.dayKey(Date()) ? T("Heute") : Fmt.date(fromDayKey: $0).map { Fmt.dayShort($0) } ?? "" } ?? "", t.priority == "hoch" ? T("Wichtig") : ""].filter { !$0.isEmpty }.joined(separator: ", "))
                                    .font(.pt(15, .medium)).foregroundStyle(t.priority == "hoch" && !full ? Spark.orange : Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                            }
                            Spacer(minLength: 8)
                            if full { Image(systemName: "checkmark").font(.mark(16, .heavy)).foregroundStyle(Palette.link).accessibilityLabel(T("Erledigt")) }
                            else { TaskCountChip(done: done, total: total) }
                        }
                        .padding(.leading, 14).padding(.trailing, 16).padding(.vertical, 13).frame(maxWidth: .infinity, alignment: .leading)
                        .cardGround(26).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .environment(\.onCard, true)
        }
        .sheet(item: Binding(get: { openTask.map { IdBox(id: $0) } }, set: { openTask = $0?.id })) { box in
            NavigationStack { TaskDetailView(taskId: box.id) }.environmentObject(state).fittedSheet()
        }
    }

    private func contractCard(_ c: ObjectDetailResponse.Contract) -> some View {
        section(T("Vertrag & Leistung")) {
            Card(padding: 16) {
                VStack(alignment: .leading, spacing: 10) {
                    if let s = c.startDate.flatMap({ Fmt.date(fromDayKey: $0) }) {
                        Label(T("Laufzeit") + ": " + Fmt.dayShort(s) + (c.endDate.flatMap { Fmt.date(fromDayKey: $0) }.map { " – " + Fmt.dayShort($0) } ?? ""), systemImage: "calendar")
                            .font(Typo.body).foregroundStyle(Palette.ink)
                    }
                    ForEach(Array((c.scope ?? []).enumerated()), id: \.offset) { _, s in
                        HStack { Text(s.area ?? "").font(.pt(17, .semibold)).foregroundStyle(Palette.ink); Spacer(); Text(s.interval ?? "").font(.pt(15, .bold)).foregroundStyle(Palette.live) }
                    }
                    if let sp = c.special, !sp.isEmpty { Text(sp).font(Typo.small).foregroundStyle(Palette.soft) }
                }
            }
        }
    }

    @ViewBuilder private var hintsCard: some View {
        let rows = hintRows
        if !rows.isEmpty {
            section(T("Vor Ort"), trailing: isAdmin && detail != nil ? (T("Ändern"), { sheet = .hints }, nil) : nil) {
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                        HStack(alignment: .firstTextBaseline, spacing: 14) {
                            Image(systemName: r.0).font(.mark(17, .regular)).foregroundStyle(Palette.ink).frame(width: 26)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(r.1).font(Typo.small).foregroundStyle(Palette.soft)
                                Text(r.2 ?? "").font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).textMenu(r.2 ?? "")
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 16).padding(.vertical, 10)
                    }
                }
                .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
            }
        }
    }

    /// Was am Objekt noch niemand eingetragen hat, eng in einer Karte (nur Leitung): Zugang fürs Team und der Auftraggeber.
    @ViewBuilder private var openLines: some View {
        if isAdmin, detail != nil {
            let noHints = detail?.file?.hints == nil
            let c = detail?.file?.customer
            let noCustomer = c?.company == nil && c?.contactName == nil && detail?.client?.email == nil
            if noHints || noCustomer {
                VStack(spacing: 0) {
                    if noHints { openLine("key", T("Zugang und Alarm eintragen")) { sheet = .hints } }
                    if noCustomer { openLine("person.text.rectangle", T("Auftraggeber eintragen")) { sheet = .customer } }
                }
                .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
            }
        }
    }
    private func openLine(_ symbol: String, _ title: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: { SiteLine(symbol: symbol, title: title) }.buttonStyle(PressStyle())
    }

    private var hintRows: [(String, String, String?)] {
        let h: ObjectDetailResponse.Hints? = detail?.file?.hints ?? hints
        var wifi: String? = nil
        if let n = h?.wifiName {
            let pw: String = h?.wifiPassword ?? ""
            wifi = pw.isEmpty ? n : n + ", " + pw
        }
        var out: [(String, String, String?)] = []
        out.append(("key", T("Zugang"), h?.access))
        out.append(("car", T("Parken"), h?.parking))
        out.append(("wifi", T("WLAN"), wifi))
        out.append(("shippingbox", T("Material"), h?.materials))
        out.append(("person", T("Ansprechperson"), h?.onSite))
        out.append(("list.bullet", T("Zu tun"), h?.todo))
        out.append(("bell.badge", T("Alarm"), h?.alarmHint))
        out.append(("info.circle", T("Hinweis fürs Team"), record?.note))
        return out.filter { r in !(r.2 ?? "").isEmpty }
    }

    // Mitarbeiter: Verdienst, Zeiten, Arbeitgeber
    /// Zeit in Worten; angebrochene Minuten heißen nicht „0 min".
    private func worked(_ h: Double?) -> String {
        let m = (h ?? 0) * 60
        if m > 0, m < 1 { return T("unter 1 Min.") }
        let n = Int(m.rounded())
        return n >= 60 ? String(format: "%d:%02d", n / 60, n % 60) + " " + T("Std.") : "\(n) " + T("Min.")
    }

    @ViewBuilder private var mineCards: some View {
        if let m = mine {
            VStack(alignment: .leading, spacing: 10) {
                // Verdienst an diesem Objekt (neu 26.12.2026, 09:01): Betrag groß, drei Werte frei nebeneinander, darunter der
                // Monat, sobald er sich vom Ganzen unterscheidet. Ein Tipp öffnet den ganzen Verdienst.
                NavigationLink { EarningsView() } label: {
                    VStack(alignment: .leading, spacing: 18) {
                        // Zahl groß, daneben die letzten 14 Tage an diesem Objekt als Säulen, darunter ein Satz statt loser Zahlen
                        // (Stefan, 31.12.2026, 11:24: „den noch viel geiler machen").
                        HStack(alignment: .bottom, spacing: 16) {
                            VStack(alignment: .leading, spacing: 0) {
                                Text(m.earned == nil ? T("Hier gearbeitet") : T("Hier verdient")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                                Text(m.earned.map { Money.eur($0) } ?? worked(m.hours)).font(.pt(38, .heavy)).tracking(-1.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                                    .contentTransition(.numericText())
                            }
                            .layoutPriority(1)
                            Spacer(minLength: 0)
                            WorkBars(days: workDays)
                        }
                        Text(workLine(m)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                        if let em = m.earnedMonth, let all = m.earned, all - em > 0.005 {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(T("Davon diesen Monat")).foregroundStyle(Palette.soft)
                                    Spacer(minLength: 8)
                                    Text(Money.eur(em)).fontWeight(.semibold).foregroundStyle(Palette.ink)
                                }
                                .font(.pt(15, .medium)).lineLimit(1)
                                GeometryReader { g in
                                    ZStack(alignment: .leading) {
                                        Capsule().fill(Palette.fill)
                                        Capsule().fill(Palette.calm).frame(width: max(em > 0 ? 8 : 0, g.size.width * CGFloat(em / max(all, 0.01))))
                                    }
                                }
                                .frame(height: 8)
                            }
                        }
                    }
                    .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                    .cardGround(26)
                }
                .buttonStyle(PressStyle())

                if let e = m.employer { employerCard(e) }
            }
        } else if !loaded {
            SkeletonCards(count: 1, height: 160)
        }
    }

    /// Minuten je Tag an diesem Objekt, die letzten 14 Tage, heute rechts.
    private var workDays: [Double] {
        let cal = Calendar.current, today = cal.startOfDay(for: Date()), name = row.name.lowercased()
        var out = Array(repeating: 0.0, count: 14)
        for s in state.shifts where (s.label ?? "").lowercased() == name {
            guard let d = s.startDate, let back = cal.dateComponents([.day], from: cal.startOfDay(for: d), to: today).day, (0..<14).contains(back) else { continue }
            out[13 - back] += s.netMs() / 60_000
        }
        return out
    }
    private func workLine(_ m: MineObject) -> String {
        let n = m.shifts ?? 0
        var parts = ["\(n) " + (n == 1 ? T("Einsatz") : T("Einsätze"))]
        if m.earned != nil { parts.append(worked(m.hours)) }
        if let r = m.hourlyRate, r > 0 { parts.append(Money.eur(r) + " " + T("pro Stunde")) }
        if let d = ISODate.parse(m.lastAt) { parts.append(T("zuletzt %@", Calendar.current.isDateInToday(d) ? T("heute") : Fmt.dayShort(d))) }
        return parts.joined(separator: ", ")
    }

    /// Der Mensch zuerst, wie auf „Heute": Bild, Name, Firma ganz ausgeschrieben, darunter schreiben, anrufen, mailen.
    private func employerCard(_ e: MineObject.Employer) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            // Ein Tipp öffnet die Profilkarte der Leitung (Stefan, 19.12.2026): jede Person hat ihre Karte.
            NavigationLink {
                if let mail = e.email {
                    PersonProfileView(member: Member(name: e.name ?? e.company, email: mail, role: "lead", memberRole: "admin", avatarUrl: e.avatarUrl, accessState: nil))
                }
            } label: {
                HStack(spacing: 14) {
                    Avatar(name: e.name ?? e.company ?? "?", size: 56, email: e.email, url: e.avatarUrl)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(e.name ?? e.company ?? "").font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                        Text(T("Dein Arbeitgeber")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        if e.name != nil, let c = e.company { Text(c).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).disabled(e.email == nil)
            HStack(spacing: 8) {
                contact("bubble.left.fill", T("Nachricht")) { dismiss(); state.openChat() }
                if let p = e.phone, let u = URL(string: "tel:" + p.filter { !$0.isWhitespace }) { contact("phone.fill", T("Anrufen")) { openURL(u) } }
                if let mail = e.email, let u = URL(string: "mailto:" + mail) { contact("envelope.fill", T("E-Mail")) { openURL(u) } }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
    }
    private func contact(_ symbol: String, _ title: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 6) {
                Image(systemName: symbol).font(.mark(13, .semibold))
                Text(title).font(.pt(15, .semibold)).lineLimit(1)
            }
            .foregroundStyle(Palette.ink).frame(maxWidth: .infinity).frame(height: 42).background(Palette.smallKey, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    /// Karte und Adresse sind EINE Kachel wie überall (M119). Ein Tipp öffnet Google Maps, lange halten fährt die Karte aus.
    @ViewBuilder private var mapCard: some View {
        if coordinate != nil || address != nil {
            VStack(spacing: 0) {
                if let c = coordinate {
                    Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: 500, longitudinalMeters: 500)), interactionModes: [.zoom]) {
                        Annotation(row.name, coordinate: c, anchor: .bottom) { GlassPin() }.annotationTitles(.hidden)
                    }
                    // Ein neuer Punkt (Adresse geändert) baut die Karte neu, sonst bliebe sie am alten Ort stehen.
                    .id("\(c.latitude)|\(c.longitude)")
                    .frame(height: mapBig ? 340 : 132)
                    .contentShape(Rectangle())
                    .simultaneousGesture(TapGesture().onEnded { openRoute() })
                    .simultaneousGesture(LongPressGesture(minimumDuration: 0.4).onEnded { _ in
                        Haptics.firm()
                        withAnimation(.schifta) { mapBig.toggle() }
                    })
                    .accessibilityLabel(T("Karte"))
                    .accessibilityHint(T("Öffnet Google Maps"))
                }
                Button { openRoute() } label: {
                    HStack(spacing: 14) {
                        Image(systemName: "location").font(.mark(17, .regular)).foregroundStyle(Palette.ink).frame(width: 26)
                        Text(address ?? T("Route")).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).lineLimit(2)
                        Spacer(minLength: 0)
                        Image(systemName: "arrow.up.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 12).frame(minHeight: 54).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityHint(T("Öffnet Google Maps"))
            }
            .cardGround(26).environment(\.onCard, true)
            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        } else if isAdmin {
            Button { Haptics.tap(); sheet = .edit } label: { SiteLine(symbol: "mappin.and.ellipse", title: T("Adresse eintragen")).cardGround(26).environment(\.onCard, true) }
                .buttonStyle(PressStyle())
        }
    }

    /// Kein Netz oder ein Fehler: ruhig sagen und noch einmal versuchen lassen, statt leere Zahlen zu zeigen.
    private var retryCard: some View {
        HStack(spacing: 14) {
            Image(systemName: "wifi.slash").font(.mark(17, .regular)).foregroundStyle(Palette.ink).frame(width: 26)
            Text(T("Nicht alles geladen")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 8)
            SectionKey(title: T("Noch einmal")) { Task { await load() } }
        }
        .padding(.horizontal, 16).frame(minHeight: 58).cardGround(26).environment(\.onCard, true)
    }

    private func section<C: View>(_ title: String, trailing: (String, () -> Void, String?)? = nil, all: (() -> Void)? = nil, @ViewBuilder content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(title).sectionHead()
                Spacer()
                if let t = trailing {
                    SectionKey(title: t.0, symbol: t.2, go: t.1)
                }
                if let all {
                    SectionKey(title: T("Alle"), go: all)
                }
            }
            content()
        }
    }

    /// Adresse antippen: Google Maps (Stefan, 19.12.2026). Der Link öffnet die Google-Maps-App, wenn sie installiert ist, sonst den Browser.
    private func openRoute() {
        var comps = URLComponents(string: "https://www.google.com/maps/search/")
        let query = address ?? coordinate.map { "\($0.latitude),\($0.longitude)" }
        guard let query else { return }
        comps?.queryItems = [URLQueryItem(name: "api", value: "1"), URLQueryItem(name: "query", value: query)]
        if let url = comps?.url { Haptics.tap(); openURL(url) }
    }

    private func findId() async {
        guard detail == nil, knownId == nil, row.id.lowercased() == row.name.lowercased() else { return }
        var list = state.api.cached(ObjectsResponse.self, key: "objects")?.objects ?? []
        let hit: (ObjectRow) -> Bool = { $0.name.lowercased() == row.name.lowercased() }
        if !list.contains(where: hit), let r: ObjectsResponse = try? await state.api.get("api/objects", cacheKey: "objects") { list = r.objects ?? [] }
        knownId = list.first(where: hit)?.id
    }

    private func load() async {
        if let s: SitesResponse = try? await state.api.get("api/sites", cacheKey: "sites") {
            record = s.sites?.items.first { $0.name.lowercased() == row.name.lowercased() }
        }
        do {
            if isAdmin {
                await findId()
                let r: ObjectDetailEnvelope = try await state.api.get("api/objects", query: ["id": siteId])
                withAnimation(.schifta) { detail = r.object; failed = false }
            } else if isClient {
                if let next = await ClientVisit.load(state.api) { withAnimation(.schifta) { visits = next } }
            } else {
                async let m: MineEnvelope = try await state.api.get("api/objects", query: ["mine": row.name])
                async let h: HintsEnvelope? = try? await state.api.get("api/objects", query: ["hints": row.name])
                let hh = await h
                let mm = try await m
                withAnimation(.schifta) { mine = mm.mine; hints = hh?.hints ?? hints; failed = false }
            }
        } catch {
            // Wer die Seite verlässt, bekommt keine Fehlermeldung.
            if !(error is CancellationError) {
                state.handle(error)
                withAnimation(.schifta) { failed = true }
            }
        }
        loaded = true
    }
}

/// Höhe der Blätter an der Objekt-Seite: groß, nach dem Einladen und Anlegen nach dem Inhalt.
private struct DetailDetents: ViewModifier {
    let low: Bool
    @ObservedObject private var fit = SiteFit.shared
    private var detents: Set<PresentationDetent> {
        if low { return [.height(430)] }
        if let h = fit.height { return [.height(h)] }
        return Metrics.tall
    }
    func body(content: Content) -> some View { content.presentationDetents(detents) }
}

// MARK: - Menschen am Objekt (M24, 30.12.2026): vorhandene Person wählen oder neu einladen

/// Eine Kraft kommt über einen Einsatz ans Objekt, ein Auftraggeber wird dem Objekt direkt zugeordnet (`site.client`).
struct SitePeopleSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let siteId: String
    let site: String
    let assigned: Set<String>
    let client: String?
    /// Kraft gewählt: Das Planen öffnet sich mit dieser Person.
    let plan: (String) -> Void

    @State private var role = "worker"
    @State private var inviting = false
    @State private var busy = false
    @State private var error: String?

    private var people: [Member] {
        (state.company?.members?.items ?? []).filter { ($0.memberRole == "client") == (role == "client") }
    }

    var body: some View {
        if inviting {
            InviteSheet(site: site, role: role)
                .overlay(alignment: .topLeading) {
                    Button { Haptics.tap(); withAnimation(.schifta) { inviting = false } } label: { HeadIcon("chevron.left") }
                        .buttonStyle(.plain).accessibilityLabel(T("Zurück")).padding(.leading, 16).padding(.top, 4)
                }
        } else {
            list
        }
    }

    private var list: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Hinzufügen")).sheetTitle().padding(.bottom, 8)
                HStack(spacing: 4) {
                    ForEach([("worker", T("Kraft")), ("client", T("Auftraggeber"))], id: \.0) { r in
                        let on = role == r.0
                        Button { Haptics.select(); withAnimation(.schifta) { role = r.0; error = nil } } label: {
                            Text(r.1).font(.pt(16, .bold)).lineLimit(1).foregroundStyle(on ? Palette.ink : Palette.soft)
                                .frame(maxWidth: .infinity, minHeight: 46)
                                .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.06), radius: 5, y: 2) } }
                                .contentShape(Capsule())
                        }
                        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                .padding(4).background(Palette.fill, in: Capsule()).padding(.bottom, 6)
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
                ForEach(people, id: \.email) { m in
                    let mail = m.email.lowercased()
                    let there = role == "client" ? client == mail : assigned.contains(mail)
                    Button { pick(mail) } label: {
                        HStack(spacing: 14) {
                            Avatar(name: m.displayName, size: 46, email: m.email, opens: false)
                            Text(Who.shown(m.displayName, m.email)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                            Spacer(minLength: 0)
                            if there { Image(systemName: "checkmark").font(.mark(16, .heavy)).foregroundStyle(Palette.link) }
                        }
                        .padding(.horizontal, 14).frame(minHeight: 66).cardGround(26).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || (role == "client" && there))
                }
                if people.isEmpty {
                    Text(role == "client" ? T("Noch kein Auftraggeber in der Firma.") : T("Noch niemand im Team.")).font(Typo.body).foregroundStyle(Palette.soft).padding(.top, 6)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 16)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            BigButton(title: T("Neu einladen"), busy: false) { withAnimation(.schifta) { inviting = true } }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 8).sheetGround()
        }
        .pageBackground()
    }

    private func pick(_ mail: String) {
        if role == "worker" { plan(mail); return }
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                struct Done: Decodable {}
                let _: Done = try await state.api.request("POST", "api/company", body: ["action": "site.client", "siteId": siteId, "clientEmail": mail])
                Haptics.notify(.success)
                await state.refreshCompany()
                dismiss()
            } catch { self.error = state.handle(error) }
        }
    }
}

/// Kleine Säulen der letzten Tage. Ein Tag ohne Arbeit ist ein Punkt, heute ist kräftig blau.
struct WorkBars: View {
    let days: [Double]
    var height: CGFloat = 52
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var up = false
    var body: some View {
        let top = max(days.max() ?? 0, 1)
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(Array(days.enumerated()), id: \.offset) { i, v in
                Capsule().fill(v > 0 ? (i == days.count - 1 ? Palette.calm : Palette.calm.opacity(0.42)) : Palette.ink.opacity(0.10))
                    .frame(width: 5, height: v > 0 ? max(10, height * CGFloat(v / top) * (up || calm ? 1 : 0.1)) : 5)
                    .animation(.spring(response: 0.6, dampingFraction: 0.76).delay(Double(i) * 0.02), value: up)
            }
        }
        .frame(height: height, alignment: .bottom)
        .onAppear { up = true }
        .accessibilityHidden(true)
    }
}
