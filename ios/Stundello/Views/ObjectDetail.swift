import SwiftUI
import MapKit
import QuickLook

// MARK: - Daten der Objekt-Akte (`GET api/objects?id=` → { object })

struct ObjectDetailEnvelope: Decodable { var object: ObjectDetailResponse? }

struct ObjectDetailResponse: Decodable {
    struct Site: Decodable { var name: String; var address: String?; var lat: Double?; var lng: Double?; var clientEmail: String? }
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
    struct Contract: Decodable, Hashable { var billing: String?; var amount: Double?; var startDate: String?; var endDate: String?; var scope: [Scope]?; var special: String? }
    struct Hints: Decodable, Hashable { var access: String?; var alarmHint: String?; var materials: String?; var todo: String?; var wifiName: String?; var wifiPassword: String?; var parking: String?; var onSite: String? }
    struct File: Decodable, Hashable { var customer: Customer?; var contract: Contract?; var hints: Hints?; var demo: Bool? }
    struct Client: Decodable, Hashable { var email: String?; var name: String?; var state: String? }
    struct Economics: Decodable, Hashable { var revenue: Double?; var labor: Double?; var laborComplete: Bool?; var margin: Double?; var marginPct: Double?; var billing: String?; var amount: Double? }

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
                Palette.fill
            }
        }
        .clipped()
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
                DotHouse(size: min(96, g.size.height * 0.54), calm: true).allowsHitTesting(false)
                    .frame(width: g.size.width, height: g.size.height).background(Palette.surface)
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
    let row: ObjectRow
    @State private var detail: ObjectDetailResponse?
    @State private var mine: MineObject?
    @State private var hints: ObjectDetailResponse.Hints?
    @State private var record: SiteRecord?
    @State private var loaded = false
    @State private var sheet: Sheet?
    @State private var file: URL?
    /// Zeichen und Farbe, direkt vom Zeichen im Kopf aus.
    @State private var looking = false
    @State private var lookBefore: (icon: String?, color: UInt32?) = (nil, nil)
    @ObservedObject private var looks = SiteIconStore.shared

    private enum Sheet: String, Identifiable { case edit, task, plan, invite; var id: String { rawValue } }

    private var isAdmin: Bool { state.lens == .admin }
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
                if state.activeShift == nil {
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
                if isAdmin { stats } else { mineCards }
                if isAdmin, let e = detail?.economics { economics(e) }
                if isAdmin { customerCard }
                if isAdmin { teamSection }
                upcoming
                if isAdmin, let tasks = detail?.tasks, !tasks.isEmpty { taskSection(tasks) }
                if isAdmin, let c = detail?.file?.contract { contractCard(c) }
                RoomsSection(site: row.name)
                OnSiteSection(site: row.name)
                hintsCard
                if let docs = detail?.documents, !docs.isEmpty { docsSection(docs) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 4)
            .padding(.bottom, 120)
        }
        .pageBackground()
        .navigationTitle("")
        .headBack()
        .toolbar {
            if isAdmin {
                HeadItem(.topBarTrailing) {
                    Menu {
                        Button { sheet = .edit } label: { Label(T("Bearbeiten"), systemImage: "pencil") }
                        Button { sheet = .edit } label: { Label(T("Foto ändern"), systemImage: "camera") }
                        Button { sheet = .task } label: { Label(T("Aufgaben anlegen"), systemImage: "checklist") }
                        Button { sheet = .plan } label: { Label(T("Einsatz planen"), systemImage: "calendar.badge.plus") }
                        Button { sheet = .invite } label: { Label(T("Mitarbeiter einladen"), systemImage: "person.badge.plus") }
                        Button { openRoute() } label: { Label(T("Route"), systemImage: "arrow.triangle.turn.up.right.diamond") }
                    } label: {
                        HeadIcon("plus")
                    }
                }
            }
        }
        .sheet(item: $sheet, onDismiss: { Task { await load() } }) { s in
            Group {
                switch s {
                case .edit: SiteEditorSheet(existing: record ?? SiteRecord(name: row.name, address: address), onDone: {})
                case .task: NewTaskSheet(presetSite: row.name)
                case .plan: CalendarNewEntrySheet(date: Date(), members: people.map { CalMember(name: $0.display, email: $0.email, role: nil) }, presetSite: row.name) { await state.refreshSchedule() }
                case .invite: InviteSheet()
                }
            }
            .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(isPresented: $looking, onDismiss: saveLook) {
            SiteLookSheet(symbol: looks.kind(for: row.name).symbol, icon: lookIcon, color: lookColor)
                .presentationDetents(Metrics.tall).schiftaSheet()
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

    // Kopf: Bild, Name, Ort
    private var hero: some View {
        ZStack(alignment: .bottomLeading) {
            PlaceImage(name: row.name, imageUrl: detail?.imageUrl ?? record?.imageUrl ?? row.imageUrl, coordinate: coordinate, address: address)
                .frame(height: 250).frame(maxWidth: .infinity)
            LinearGradient(colors: [.clear, .black.opacity(0.65)], startPoint: .center, endPoint: .bottom)
            HStack(alignment: .bottom, spacing: 12) {
                if isAdmin {
                    Button { Haptics.tap(); openLook() } label: { SiteBadge(name: row.name, size: 46).contentShape(Rectangle()) }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Zeichen und Farbe"))
                } else {
                    SiteBadge(name: row.name, size: 46)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.name).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                    if let a = address {
                        Button { openRoute() } label: {
                            HStack(spacing: 5) {
                                Text(a).font(.pt(14, .semibold)).lineLimit(1)
                                Image(systemName: "arrow.up.right").font(.mark(11, .bold))
                            }
                            .foregroundStyle(.white.opacity(0.9)).frame(minHeight: 30).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle()).accessibilityHint(T("Öffnet Google Maps"))
                    }
                }
            }
            .padding(18)
        }
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .overlay(alignment: .topTrailing) {
            if isAdmin {
                Button { sheet = .edit } label: {
                    Image(systemName: "camera.fill").font(.mark(14, .bold)).foregroundStyle(.white)
                        .frame(width: 38, height: 38).background(.ultraThinMaterial.opacity(0.9), in: Circle())
                }
                .padding(14)
            }
        }
        .shadow(color: .black.opacity(0.06), radius: 5, y: 2)
    }

    private var actionRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                action("calendar.badge.plus", T("Planen")) { sheet = .plan }
                action("checklist", T("Aufgaben")) { sheet = .task }
                action("person.badge.plus", T("Einladen")) { sheet = .invite }
                action("arrow.triangle.turn.up.right.diamond.fill", T("Route")) { openRoute() }
                if let p = detail?.file?.customer?.phone, let u = URL(string: "tel:" + p.filter { !$0.isWhitespace }) {
                    action("phone.fill", T("Kunde anrufen")) { openURL(u) }
                }
            }
        }
        .scrollClipDisabled()
    }

    private func action(_ symbol: String, _ title: String, run: @escaping () -> Void) -> some View {
        Button(action: run) {
            HStack(spacing: 7) {
                Image(systemName: symbol).font(.mark(14, .bold)).foregroundStyle(Palette.live)
                Text(title).font(.pt(14.5, .bold)).foregroundStyle(Palette.ink)
            }
            .padding(.horizontal, 14).frame(height: 40)
            .background(Palette.surface, in: Capsule()).environment(\.onCard, true)
        }
        .buttonStyle(PressStyle())
    }

    private var stats: some View {
        HStack(spacing: 8) {
            tile("\(assigned.count)", T("Team"))
            tile("\(detail?.tasks?.filter { ($0.progress?.done ?? 0) < ($0.progress?.total ?? 1) }.count ?? row.openTasks ?? 0)", T("Offen"))
            tile(String(format: "%.0f h", detail?.numbers?.hours ?? row.weekHours), T("30 Tage"))
            tile("\(detail?.numbers?.shifts ?? 0)", T("Einsätze"))
        }
        .redacted(reason: loaded ? [] : .placeholder)
    }

    private func tile(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.pt(19, .heavy)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.92)
            Text(label).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 13)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).environment(\.onCard, true)
    }

    // Wirtschaftlichkeit
    /// Ruhige graue Karte wie alle anderen auf der Seite, Farbe nur für Plus und Minus.
    private func economics(_ e: ObjectDetailResponse.Economics) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline) {
                Text(T("Wirtschaftlichkeit")).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                Text(T("letzte 30 Tage")).font(Typo.small).foregroundStyle(Palette.soft)
            }
            if let m = e.margin {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(Money.eur(m)).font(.pt(36, .heavy)).tracking(-0.8).monospacedDigit().foregroundStyle(m < 0 ? Palette.danger : Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                        if let p = e.marginPct { Text(String(format: "%.0f %%", p)).font(.pt(16, .heavy)).foregroundStyle(p >= 0 ? Color(light: 0x324252, dark: 0x5D7A98) : Palette.danger) }
                    }
                    Text(T("Marge")).font(Typo.body).foregroundStyle(Palette.soft)
                }
            }
            HStack(spacing: 8) {
                if let r = e.revenue { econFact(Money.eur(r), T("Umsatz")) }
                econFact(Money.eur(e.labor ?? 0), T("Lohnkosten"))
            }
            if let b = e.billing, let a = e.amount {
                Text(billingLine(b, a)).font(Typo.small).foregroundStyle(Palette.soft)
            } else {
                Text(T("Für Umsatz und Marge fehlt der Vertragsbetrag. Trag ihn im Web in der Objekt-Akte ein.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            if e.laborComplete == false {
                Label(T("Bei manchen fehlt der Stundenlohn – Kosten sind zu niedrig."), systemImage: "exclamationmark.triangle.fill")
                    .font(.pt(15, .bold)).foregroundStyle(Palette.ink)
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }

    private func billingLine(_ b: String, _ a: Double) -> String {
        switch b {
        case "pauschale": return T("Pauschale %@ pro Monat", Money.eur(a))
        case "einsatz": return T("%@ pro Einsatz", Money.eur(a))
        default: return T("%@ pro Stunde", Money.eur(a))
        }
    }

    private func econFact(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(v).font(.pt(17, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
            Text(l).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
        }
        .padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Palette.lift, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    // Auftraggeber
    @ViewBuilder private var customerCard: some View {
        let c = detail?.file?.customer
        let client = detail?.client
        if c?.company != nil || c?.contactName != nil || client?.email != nil {
            section(T("Auftraggeber")) {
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
        section(T("Team am Objekt")) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 14) {
                    ForEach(assigned) { p in
                        VStack(spacing: 6) {
                            Avatar(name: p.display, size: 58, email: p.email, url: p.avatarUrl)
                            Text(p.display.components(separatedBy: " ").first ?? p.display).font(.pt(14, .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(String(format: "%.1f h", hours(p.email))).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
                            if let r = p.hourlyRate { Text(Money.eur(r) + "/h").font(.pt(14, .semibold)).foregroundStyle(Palette.faint) }
                        }
                        .frame(width: 76)
                    }
                    Button { sheet = .plan } label: {
                        VStack(spacing: 6) {
                            Image(systemName: "calendar.badge.clock").font(.mark(20, .bold)).foregroundStyle(Palette.ink)
                                .frame(width: 58, height: 58).background(Palette.fill, in: Circle())
                            Text(T("Einteilen")).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                        }.frame(width: 76)
                    }.buttonStyle(PressStyle())
                    Button { sheet = .invite } label: {
                        VStack(spacing: 6) {
                            Image(systemName: "person.badge.plus").font(.mark(19, .bold)).foregroundStyle(Palette.ink)
                                .frame(width: 58, height: 58).background(Palette.fill, in: Circle())
                            Text(T("Einladen")).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                        }.frame(width: 76)
                    }.buttonStyle(PressStyle())
                }
            }
            .scrollClipDisabled()
            if assigned.isEmpty && loaded {
                Text(T("Noch niemand eingeteilt. Tippe auf Einteilen, um einen Einsatz zu planen.")).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
    }

    // Nächste Einsätze
    @ViewBuilder private var upcoming: some View {
        let adminEntries = detail?.entries ?? []
        let mineNext = mine?.next ?? []
        if isAdmin ? !adminEntries.isEmpty : !mineNext.isEmpty {
            section(isAdmin ? T("Nächste Einsätze") : T("Meine nächsten Einsätze"), trailing: isAdmin ? (T("Planen"), { sheet = .plan }) : nil, all: isAdmin ? nil : { Haptics.tap(); dismiss(); state.selectedTab = 2 }) {
                VStack(spacing: 0) {
                    if isAdmin {
                        ForEach(Array(adminEntries.prefix(8).enumerated()), id: \.element.key) { i, e in
                            entryRow(date: e.date, from: e.startTime, to: e.endTime, who: person(e.userEmail))
                        }
                    } else {
                        // Nur ein Ausblick auf die nächsten sieben Tage; alles Weitere steht im Plan („Alle“).
                        let until = Fmt.dayKey(Calendar.current.date(byAdding: .day, value: 7, to: Date()) ?? Date())
                        let week = mineNext.filter { $0.date <= until }
                        ForEach(Array((week.isEmpty ? Array(mineNext.prefix(1)) : week).enumerated()), id: \.offset) { i, e in
                            myEntryRow(date: e.date, from: e.startTime, to: e.endTime)
                        }
                    }
                }
                .padding(.vertical, 4)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
            }
        }
    }

    /// Stand eines eigenen Einsatzes an diesem Objekt, aus Plan und echten Schichten.
    private enum Stand { case running, done, now, soon(Int), past, day(Int) }

    private func stand(date: String, from: String?, to: String?, at now: Date) -> Stand {
        let cal = Calendar.current
        guard let day = Fmt.date(fromDayKey: date) else { return .day(0) }
        let away = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: day)).day ?? 0
        func moment(_ hm: String?) -> Date? {
            let p = (hm ?? "").split(separator: ":").compactMap { Int($0) }
            guard p.count >= 2 else { return nil }
            return cal.date(bySettingHour: p[0], minute: p[1], second: 0, of: day)
        }
        let start = moment(from)
        var end = moment(to)
        // Über Mitternacht: das Ende liegt am nächsten Tag.
        if let a = start, let b = end, b <= a { end = cal.date(byAdding: .day, value: 1, to: b) }
        let here = state.shifts.filter { ($0.label ?? "").trimmingCharacters(in: .whitespaces).lowercased() == row.name.lowercased() }
        let open = (start ?? cal.startOfDay(for: day)) <= now && now <= (end ?? .distantFuture)
        if away == 0 || open, here.contains(where: { $0.isActive }) { return .running }
        // Erledigt nur, wenn die beendete Schicht wirklich in dieses Zeitfenster fällt (eine Stunde früher zählt mit).
        if let a = start, let b = end, now >= a.addingTimeInterval(-3600),
           here.contains(where: { sh in
               guard sh.isDone, let x = sh.startDate, let y = sh.endDate else { return false }
               return x < b && y > a.addingTimeInterval(-3600)
           }) { return .done }
        if let a = start, away == 0, now < a { return .soon(max(1, Int((a.timeIntervalSince(now) / 60).rounded(.up)))) }
        if let b = end, now > b { return .past }
        if start != nil, open { return .now }
        return .day(away)
    }

    /// „2 Std." oder „1:30 Std." oder „45 Min."
    private func span(_ minutes: Int) -> String {
        let h = minutes / 60, m = minutes % 60
        if h == 0 { return T("%@ Min.", "\(m)") }
        return (m == 0 ? "\(h)" : String(format: "%d:%02d", h, m)) + " " + T("Std.")
    }

    private func planned(_ from: String?, _ to: String?) -> Int? {
        func min(_ s: String?) -> Int? {
            let p = (s ?? "").split(separator: ":").compactMap { Int($0) }
            return p.count >= 2 ? p[0] * 60 + p[1] : nil
        }
        guard let a = min(from), let b = min(to), a != b else { return nil }
        return b > a ? b - a : b + 1440 - a
    }

    /// Eigener Einsatz (Stefan, 26.12.2026, 08:48: „viel moderner darstellen, Logik auch einbauen"): Tag, Zeit, Dauer und
    /// rechts der Stand von jetzt. Aktualisiert sich selbst, ein Tipp öffnet den Plan.
    private func myEntryRow(date: String, from: String?, to: String?) -> some View {
        TimelineView(.periodic(from: .now, by: 30)) { tl in
            let d = Fmt.date(fromDayKey: date)
            let st = stand(date: date, from: from, to: to, at: tl.date)
            let mark = badge(st)
            let today = date == Fmt.dayKey(tl.date)
            let length = planned(from, to).map { span($0) }
            let dayText = today ? T("Heute") : (d.map { Fmt.dayLong($0) } ?? "")
            Button { Haptics.tap(); dismiss(); state.selectedTab = 2 } label: {
                HStack(spacing: 14) {
                    VStack(spacing: 0) {
                        Text(d.map { Fmt.weekdayShort($0) } ?? "").font(.pt(13, .semibold)).foregroundStyle(mark.strong ? Color.white.opacity(0.85) : Palette.soft)
                        Text(d.map { $0.formatted(.dateTime.day()) } ?? "").font(.pt(20, .bold)).monospacedDigit().foregroundStyle(mark.strong ? Color.white : Palette.ink)
                    }
                    .frame(width: 48, height: 50)
                    .background(mark.strong ? Palette.action : Palette.fill, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        Text([from, to].compactMap { $0 }.joined(separator: " – ")).font(.pt(18, .semibold)).tracking(-0.2).monospacedDigit()
                            .foregroundStyle(mark.quiet ? Palette.soft : Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                        Text([dayText, length].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    }
                    Spacer(minLength: 6)
                    if !mark.text.isEmpty {
                        HStack(spacing: 5) {
                            if mark.check { Image(systemName: "checkmark").font(.mark(12, .bold)) }
                            Text(mark.text).font(.pt(14, .semibold)).monospacedDigit().lineLimit(1)
                        }
                        .foregroundStyle(mark.strong ? Color.white : Palette.ink)
                        .padding(.horizontal, 11).frame(height: 30)
                        .background(mark.strong ? Palette.action : Palette.fill, in: Capsule())
                        .fixedSize()
                    }
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityElement(children: .combine)
        }
    }

    private func badge(_ s: Stand) -> (text: String, strong: Bool, quiet: Bool, check: Bool) {
        switch s {
        case .running: return (T("Läuft"), true, false, false)
        case .done: return (T("Erledigt"), false, true, true)
        case .now: return (T("Jetzt"), true, false, false)
        case .soon(let m): return (T("in %@", span(m)), false, false, false)
        case .past: return (T("Vorbei"), false, true, false)
        case .day(let n):
            if n == 1 { return (T("Morgen"), false, false, false) }
            return (n > 1 ? T("in %d Tagen", n) : "", false, false, false)
        }
    }

    private func entryRow(date: String, from: String?, to: String?, who: ObjectDetailResponse.Person?) -> some View {
        let d = Fmt.date(fromDayKey: date)
        return HStack(spacing: 12) {
            VStack(spacing: 0) {
                Text(d.map { $0.formatted(.dateTime.weekday(.abbreviated)) } ?? "").font(.pt(14, .heavy)).foregroundStyle(Palette.live)
                Text(d.map { $0.formatted(.dateTime.day()) } ?? "").font(.pt(19, .heavy)).foregroundStyle(Palette.ink)
            }
            .frame(width: 44, height: 46).background(Palette.live.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text([from, to].compactMap { $0 }.joined(separator: " – ")).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                if let w = who { Text(w.display).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            Spacer(minLength: 0)
            if let w = who { Avatar(name: w.display, size: 32, email: w.email, url: w.avatarUrl) }
        }
        .padding(.horizontal, 14).padding(.vertical, 9)
    }

    private func taskSection(_ tasks: [ObjectDetailResponse.TaskItem]) -> some View {
        section(T("Aufgaben"), trailing: (T("Neu"), { sheet = .task })) {
            VStack(spacing: 0) {
                ForEach(Array(tasks.prefix(8).enumerated()), id: \.element.id) { i, t in
                    let done = t.progress?.done ?? 0, total = max(1, t.progress?.total ?? 1)
                    HStack(spacing: 12) {
                        ZStack {
                            Circle().stroke(Palette.fill, lineWidth: 3.5)
                            Circle().trim(from: 0, to: Double(done) / Double(total)).stroke(done >= total ? Palette.link : Palette.live, style: StrokeStyle(lineWidth: 3.5, lineCap: .round)).rotationEffect(.degrees(-90))
                            if done >= total { Image(systemName: "checkmark").font(.mark(10, .heavy)).foregroundStyle(Palette.link) }
                        }.frame(width: 26, height: 26)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(t.title).font(Typo.strong).foregroundStyle(done >= total ? Palette.faint : Palette.ink).strikethrough(done >= total, color: Palette.faint).lineLimit(2)
                            Text([person(t.forEmail)?.display, t.date.flatMap { Fmt.date(fromDayKey: $0) }.map { Fmt.dayShort($0) }, "\(done)/\(total)"].compactMap { $0 }.joined(separator: " · "))
                                .font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        Spacer(minLength: 0)
                        if t.priority == "hoch" { Image(systemName: "flame.fill").foregroundStyle(Color(hex: 0xD93A2B)) }
                    }
                    .padding(.horizontal, 14).padding(.vertical, 11)
                }
            }
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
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
            section(T("Vor Ort")) {
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: r.0).font(.mark(14, .bold)).foregroundStyle(Palette.live).frame(width: 30, height: 30).background(Palette.live.opacity(0.12), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.1).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
                                Text(r.2 ?? "").font(Typo.body).foregroundStyle(Palette.ink).textSelection(.enabled)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 11)
                    }
                }
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
            }
        }
    }

    private var hintRows: [(String, String, String?)] {
        let h: ObjectDetailResponse.Hints? = detail?.file?.hints ?? hints
        var wifi: String? = nil
        if let n = h?.wifiName {
            let pw: String = h?.wifiPassword ?? ""
            wifi = pw.isEmpty ? n : n + " · " + pw
        }
        var out: [(String, String, String?)] = []
        out.append(("key.fill", T("Zugang"), h?.access))
        out.append(("car.fill", T("Parken"), h?.parking))
        out.append(("wifi", T("WLAN"), wifi))
        out.append(("shippingbox.fill", T("Material"), h?.materials))
        out.append(("person.fill", T("Vor Ort"), h?.onSite))
        out.append(("list.bullet", T("Zu tun"), h?.todo))
        out.append(("bell.badge.fill", T("Alarm"), h?.alarmHint))
        out.append(("info.circle.fill", T("Hinweis fürs Team"), record?.note))
        return out.filter { r in !(r.2 ?? "").isEmpty }
    }

    /// Verdienst an diesem Objekt (Stefan, 26.12.2026, 08:48): Betrag links, Zeit und Einsätze in einer Zeile darunter.
    /// Der Monat steht nur da, wenn er etwas anderes sagt als die Gesamtzahl. Ohne Stundenlohn zählt die Arbeitszeit.
    private func earnedCard(_ m: MineObject) -> some View {
        let minutes = Int(((m.hours ?? 0) * 60).rounded())
        let count = m.shifts ?? 0
        let worked = count > 0 || minutes > 0
        let time = minutes < 1 ? T("unter 1 Min.") : span(minutes)
        let month = Int(((m.hoursMonth ?? 0) * 60).rounded())
        let otherMonth = m.earnedMonth.map { abs($0 - (m.earned ?? 0)) >= 0.01 } ?? (month != minutes)
        var parts: [String] = []
        if let em = m.earnedMonth { parts.append(Money.eur(em)) }
        if month > 0 || parts.isEmpty { parts.append(span(month)) }
        let monthText = parts.joined(separator: " · ")
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(m.earned == nil ? T("Hier gearbeitet") : T("Hier verdient")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                Spacer(minLength: 8)
                if let r = m.hourlyRate, m.earned != nil {
                    Text(T("%@ pro Std.", Money.eur(r))).font(.pt(14, .medium)).monospacedDigit().foregroundStyle(Palette.soft).lineLimit(1)
                }
            }
            if worked {
                Text(m.earned.map { Money.eur($0) } ?? time)
                    .font(.pt(36, .bold)).tracking(-1).monospacedDigit().foregroundStyle(Palette.ink)
                    .contentTransition(.numericText()).lineLimit(1).minimumScaleFactor(0.6)
                HStack(spacing: 8) {
                    if m.earned != nil { fact("clock", time) }
                    fact("calendar", count == 1 ? T("1 Einsatz") : T("%d Einsätze", count))
                    Spacer(minLength: 0)
                }
                if otherMonth {
                    HStack {
                        Text(T("Diesen Monat")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        Spacer(minLength: 8)
                        Text(monthText)
                            .font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1)
                    }
                }
            } else {
                Text(T("Nach deiner ersten Schicht hier steht dein Verdienst.")).font(.pt(16, .medium)).foregroundStyle(Palette.ink)
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .animation(.schifta, value: m.earned)
    }

    private func fact(_ symbol: String, _ text: String) -> some View {
        HStack(spacing: 7) {
            Image(systemName: symbol).font(.mark(13, .semibold)).foregroundStyle(Palette.soft)
            Text(text).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1)
        }
        .padding(.horizontal, 12).frame(height: 34).background(Palette.fill, in: Capsule())
    }

    // Mitarbeiter: Verdienst, Zeiten, Arbeitgeber
    @ViewBuilder private var mineCards: some View {
        if let m = mine {
            VStack(alignment: .leading, spacing: 12) {
                earnedCard(m)

                if let e = m.employer {
                    Card(padding: 16) {
                        HStack(spacing: 12) {
                            // Ein Tipp öffnet die Profilkarte der Leitung (Stefan, 19.12.2026): jede Person hat ihre Karte.
                            NavigationLink {
                                if let mail = e.email {
                                    PersonProfileView(member: Member(name: e.name ?? e.company, email: mail, role: "lead", memberRole: "admin", avatarUrl: e.avatarUrl, accessState: nil))
                                }
                            } label: {
                                HStack(spacing: 12) {
                                    Avatar(name: e.name ?? e.company ?? "?", size: 46, email: e.email, url: e.avatarUrl)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(T("Arbeitgeber")).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
                                        Text(e.company ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                        if let n = e.name { Text(n).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                                    }
                                    Spacer(minLength: 0)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle()).disabled(e.email == nil)
                            if let p = e.phone, let u = URL(string: "tel:" + p.filter { !$0.isWhitespace }) {
                                Button { openURL(u) } label: { Image(systemName: "phone.fill").font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 40, height: 40).background(Palette.fill, in: Circle()) }
                            }
                            if let mail = e.email, let u = URL(string: "mailto:" + mail) {
                                Button { openURL(u) } label: { Image(systemName: "envelope.fill").font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 40, height: 40).background(Palette.fill, in: Circle()) }
                            }
                        }
                    }
                }
            }
        } else if !loaded {
            SkeletonCards(count: 1, height: 160)
        }
    }

    private var mapCard: some View {
        VStack(spacing: 10) {
            if let c = coordinate {
                // Ein Tipp öffnet Google Maps, lange halten fährt die Karte größer aus, mit zwei Fingern lässt sie sich zoomen.
                Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: 500, longitudinalMeters: 500)), interactionModes: [.zoom]) {
                    Marker(row.name, coordinate: c).tint(Color(hex: SiteIconStore.shared.kind(for: row.name).color))
                }
                .frame(height: mapBig ? 340 : 132)
                .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
                .overlay(alignment: .bottomTrailing) {
                    Text(T("Google Maps")).font(.pt(13, .heavy)).foregroundStyle(.white)
                        .padding(.horizontal, 12).padding(.vertical, 7).background(Palette.ink.opacity(0.85), in: Capsule()).padding(10)
                        .allowsHitTesting(false)
                }
                .contentShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
                .simultaneousGesture(TapGesture().onEnded { openRoute() })
                .simultaneousGesture(LongPressGesture(minimumDuration: 0.4).onEnded { _ in
                    Haptics.firm()
                    withAnimation(.schifta) { mapBig.toggle() }
                })
                .accessibilityLabel(T("Karte"))
                .accessibilityHint(T("Öffnet Google Maps"))
            }
            if let address {
                Button { openRoute() } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "location.fill").foregroundStyle(Palette.live)
                        Text(address).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).lineLimit(2)
                        Spacer(minLength: 0)
                        Image(systemName: "arrow.up.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 13).background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).environment(\.onCard, true)
                }.buttonStyle(PressStyle())
            }
        }
    }

    private func openDoc(_ d: ObjectDetailResponse.Doc) {
        Haptics.tap()
        Task {
            do { file = try await SiteFiles.open(d.id, name: d.fileName ?? d.title, api: state.api) } catch { state.notice = state.handle(error) }
        }
    }

    private func docsSection(_ docs: [ObjectDetailResponse.Doc]) -> some View {
        section(T("Anhänge")) {
            VStack(spacing: 8) {
                ForEach(docs) { d in
                    Button { openDoc(d) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: SiteFiles.symbol(d.fileName ?? d.title)).foregroundStyle(Palette.ink)
                            Text(d.title).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                            Spacer(minLength: 0)
                            Image(systemName: "arrow.up.right").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                        }
                        .padding(14).background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).environment(\.onCard, true)
                    }.buttonStyle(PressStyle())
                }
            }
        }
    }

    private func section<C: View>(_ title: String, trailing: (String, () -> Void)? = nil, all: (() -> Void)? = nil, @ViewBuilder content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(title).font(.pt(21, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                Spacer()
                if let t = trailing {
                    Button(action: t.1) { Label(t.0, systemImage: "plus").font(.pt(14, .bold)).foregroundStyle(Palette.link) }
                }
                if let all {
                    Button(action: all) {
                        HStack(spacing: 4) { Text(T("Alle")); Image(systemName: "chevron.right").font(.mark(11, .heavy)) }
                            .font(.pt(15, .bold)).foregroundStyle(Palette.link).frame(minHeight: 36).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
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

    private func load() async {
        if let s: SitesResponse = try? await state.api.get("api/sites", cacheKey: "sites") {
            record = s.sites?.items.first { $0.name.lowercased() == row.name.lowercased() }
        }
        if isAdmin {
            if let r: ObjectDetailEnvelope = try? await state.api.get("api/objects", query: ["id": row.id]) { withAnimation(.schifta) { detail = r.object } }
        } else {
            async let m: MineEnvelope? = try? await state.api.get("api/objects", query: ["mine": row.name])
            async let h: HintsEnvelope? = try? await state.api.get("api/objects", query: ["hints": row.name])
            let (mm, hh) = await (m, h)
            withAnimation(.schifta) { mine = mm?.mine; hints = hh?.hints }
        }
        loaded = true
    }
}
