import SwiftUI
import MapKit

// MARK: - Modelle (`GET /api/objects`, `GET /api/objects?id=`)

struct ObjectsResponse: Decodable { var objects: [ObjectRow]? }

struct ObjPerson: Decodable, Hashable, Identifiable {
    var name: String
    var email: String
    var avatarUrl: String?
    var startAt: String?
    var paused: Bool?
    var id: String { email }
    var first: String { name.split(separator: " ").first.map(String.init) ?? name }
}

struct ObjDeadline: Decodable, Hashable {
    var remind: Bool?
    var daysLeft: Int?
}

struct ObjectRow: Decodable, Identifiable, Hashable {
    var id: String
    var name: String
    var city: String?
    var address: String?
    var imageUrl: String?
    var customer: String?
    var team: Int?
    var openTasks: Int?
    var absent: Int?
    var weekMs: Double?
    var todayTasks: Int?
    var todayDone: Int?
    var crew: [ObjPerson]?
    var liveNow: [ObjPerson]?
    var deadline: ObjDeadline?

    var weekHours: Double { ((weekMs ?? 0) / 3_600_000 * 10).rounded() / 10 }
}

struct ObjectDetailResponse: Decodable {
    struct Site: Decodable { var name: String; var address: String?; var lat: Double?; var lng: Double? }
    struct Person: Decodable, Identifiable, Hashable { var email: String; var name: String; var avatarUrl: String?; var assigned: Bool?; var id: String { email } }
    struct Progress: Decodable, Hashable { var done: Int?; var total: Int? }
    struct TaskItem: Decodable, Identifiable, Hashable { var id: String; var title: String; var progress: Progress? }
    struct Doc: Decodable, Identifiable, Hashable { var id: String; var title: String; var fileUrl: String? }
    struct Numbers: Decodable, Hashable { var shifts: Int?; var hours: Double? }
    var site: Site?
    var imageUrl: String?
    var city: String?
    var areas: [String]?
    var people: [Person]?
    var tasks: [TaskItem]?
    var documents: [Doc]?
    var numbers: Numbers?
}

func absoluteURL(_ raw: String?) -> URL? {
    guard let raw, !raw.isEmpty else { return nil }
    if raw.hasPrefix("http") { return URL(string: raw) }
    return URL(string: raw, relativeTo: AppConfig.baseURL)?.absoluteURL
}

// MARK: - Abschnitt „Objekte“ im Dashboard

/// Objekte direkt im Dashboard wie im Web (Stefan, 15.12.2026): große Container mit
/// Bild, wer vor Ort ist, Mitwirkenden, Standort und Zahlen. Leitung: echte Objekt-Akten,
/// Mitarbeiter: die eigenen Einsatzorte.
struct HomeObjectsSection: View {
    @EnvironmentObject private var state: AppState
    @State private var rows: [ObjectRow]?
    @State private var showAll = false
    private let limit = 3

    private var isLead: Bool { state.lens == .admin }

    var body: some View {
        Group {
            if isLead {
                if let rows, !rows.isEmpty { leadList(rows) }
            } else if !state.sites.isEmpty {
                workerList
            }
        }
        .task { await load() }
    }

    private func header(count: Int) -> some View {
        HStack {
            Text(T("Objekte")).font(Typo.section).foregroundStyle(Palette.ink)
            Text("\(count)").font(Typo.section).foregroundStyle(Palette.faint)
            Spacer()
        }
    }

    private func leadList(_ rows: [ObjectRow]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            header(count: rows.count)
            ForEach(showAll ? rows : Array(rows.prefix(limit))) { row in
                NavigationLink { ObjectDetailView(row: row) } label: { ObjectCardView(row: row) }
                    .buttonStyle(PressStyle())
            }
            if rows.count > limit {
                Button { withAnimation(.schifta) { showAll.toggle() } } label: {
                    Text(showAll ? T("Weniger anzeigen") : T("Alle Objekte"))
                        .font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
    }

    private var workerList: some View {
        VStack(alignment: .leading, spacing: 12) {
            header(count: state.sites.count)
            ForEach(showAll ? state.sites : Array(state.sites.prefix(limit))) { site in
                NavigationLink {
                    ObjectDetailView(row: ObjectRow(id: site.id, name: site.name, city: site.city, address: site.addressLine))
                } label: {
                    Card(padding: 16) {
                        HStack(spacing: 14) {
                            Image(systemName: "building.2.fill")
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundStyle(Palette.ink)
                                .frame(width: 44, height: 44)
                                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(site.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(site.addressLine ?? T("Kein Einsatz geplant")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.faint)
                        }
                    }
                }
                .buttonStyle(PressStyle())
            }
            if state.sites.count > limit {
                Button { withAnimation(.schifta) { showAll.toggle() } } label: {
                    Text(showAll ? T("Weniger anzeigen") : T("Mehr anzeigen"))
                        .font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
    }

    private func load() async {
        guard isLead else { return }
        if rows == nil, let cached = state.api.cached(ObjectsResponse.self, key: "objects") { rows = cached.objects }
        if let res: ObjectsResponse = try? await state.api.get("api/objects", cacheKey: "objects") { rows = res.objects ?? [] }
    }
}

// MARK: - Container

struct ObjectCardView: View {
    let row: ObjectRow

    private var live: [ObjPerson] { row.liveNow ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                Rectangle().fill(Palette.fill)
                if let url = absoluteURL(row.imageUrl) {
                    AsyncImage(url: url) { phase in
                        if let image = phase.image { image.resizable().scaledToFill() } else { Color.clear }
                    }
                } else {
                    Image(systemName: "building.2.fill").font(.system(size: 34, weight: .semibold)).foregroundStyle(Palette.faint)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                if !live.isEmpty {
                    HStack(spacing: 6) {
                        StatusDot(color: Palette.live, size: 8)
                        Text(T("%d live", live.count)).font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.ink)
                    }
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .background(.ultraThinMaterial, in: Capsule())
                    .padding(12)
                }
            }
            .frame(height: 140)
            .clipped()

            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.name).font(Typo.title).foregroundStyle(Palette.ink).multilineTextAlignment(.leading)
                    Text([row.city, row.customer].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", "))
                        .font(Typo.small).foregroundStyle(Palette.soft)
                }
                if !live.isEmpty {
                    HStack(spacing: 14) {
                        ForEach(live.prefix(3)) { p in
                            HStack(spacing: 8) {
                                Avatar(name: p.name, size: 34, email: p.email, url: p.avatarUrl)
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(p.first).font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.ink)
                                    Text((p.paused ?? false) ? T("Pause") : T("seit %@", Fmt.time(iso: p.startAt ?? "")))
                                        .font(.system(size: 12, weight: .medium)).foregroundStyle(Palette.soft)
                                }
                            }
                        }
                        if live.count > 3 { Text("+\(live.count - 3)").font(Typo.small).foregroundStyle(Palette.soft) }
                    }
                }
                if let crew = row.crew, !crew.isEmpty {
                    HStack(spacing: -8) {
                        ForEach(crew.prefix(4)) { p in
                            Avatar(name: p.name, size: 30, email: p.email, url: p.avatarUrl)
                                .overlay(Circle().strokeBorder(Palette.surface, lineWidth: 2))
                        }
                        if (row.team ?? 0) > 4 {
                            Text("+\((row.team ?? 0) - 4)")
                                .font(.system(size: 12, weight: .bold)).foregroundStyle(Palette.soft)
                                .frame(width: 30, height: 30).background(Palette.fill, in: Circle())
                                .overlay(Circle().strokeBorder(Palette.surface, lineWidth: 2))
                        }
                    }
                }
                HStack(spacing: 0) {
                    fact((row.todayTasks ?? 0) > 0 ? "\(row.todayDone ?? 0)/\(row.todayTasks ?? 0)" : "–", T("Heute"))
                    fact(row.weekHours > 0 ? String(format: "%.1f h", row.weekHours).replacingOccurrences(of: ".", with: ",") : "–", T("Woche"))
                    fact((row.openTasks ?? 0) > 0 ? "\(row.openTasks ?? 0)" : "–", T("Offen"))
                }
                let warn = warnings
                if !warn.isEmpty {
                    HStack(spacing: 8) {
                        ForEach(warn, id: \.self) { w in
                            Text(w).font(.system(size: 13, weight: .semibold)).foregroundStyle(Palette.danger)
                                .padding(.horizontal, 10).padding(.vertical, 5)
                                .background(Palette.danger.opacity(0.12), in: Capsule())
                        }
                    }
                }
            }
            .padding(18)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }

    private var warnings: [String] {
        var w: [String] = []
        if let a = row.absent, a > 0 { w.append(a == 1 ? T("1 fällt aus") : T("%d fallen aus", a)) }
        if row.deadline?.remind == true, let d = row.deadline?.daysLeft { w.append(T("Frist in %d T.", d)) }
        return w
    }

    private func fact(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(value).font(.system(size: 18, weight: .heavy)).foregroundStyle(Palette.ink)
            Text(label).font(.system(size: 12, weight: .semibold)).foregroundStyle(Palette.faint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Objekt-Akte

struct ObjectDetailView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    let row: ObjectRow
    @State private var detail: ObjectDetailResponse?
    @State private var record: SiteRecord?
    @State private var editing = false
    @State private var photoOpen = false

    private var coordinate: CLLocationCoordinate2D? {
        let site = state.sites.first { $0.name.lowercased() == row.name.lowercased() }
        let lat = detail?.site?.lat ?? site?.lat
        let lng = detail?.site?.lng ?? site?.lng
        guard let lat, let lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }

    private var address: String? { detail?.site?.address ?? row.address ?? state.sites.first { $0.name.lowercased() == row.name.lowercased() }?.addressLine }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let url = absoluteURL(detail?.imageUrl ?? record?.imageUrl ?? row.imageUrl) {
                    AsyncImage(url: url) { ph in
                        if let img = ph.image { img.resizable().scaledToFill() } else { Rectangle().fill(Palette.fill) }
                    }
                    .frame(height: 210).frame(maxWidth: .infinity).clipShape(RoundedRectangle(cornerRadius: 32, style: .continuous))
                    .onTapGesture { photoOpen = true }
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(row.name).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                    if let c = detail?.city ?? row.city, !c.isEmpty { Text(c).font(Typo.body).foregroundStyle(Palette.soft) }
                }
                let n = detail?.numbers
                HStack(spacing: 10) {
                    statTile("\(detail?.people?.count ?? row.team ?? 0)", T("Team"))
                    statTile("\(detail?.tasks?.count ?? row.openTasks ?? 0)", T("Aufgaben"))
                    statTile(n?.hours.map { String(format: "%.0f", $0) } ?? String(format: "%.0f", row.weekHours), T("Stunden"))
                    statTile("\(n?.shifts ?? 0)", T("Schichten"))
                }
                if let note = record?.note, !note.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Label(T("Hinweis fürs Team"), systemImage: "info.circle.fill").font(.system(size: 13, weight: .heavy)).foregroundStyle(Palette.live)
                        Text(note).font(Typo.body).foregroundStyle(Palette.ink)
                    }
                    .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.live.opacity(0.1), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                }

                if let c = coordinate {
                    VStack(spacing: 0) {
                        Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: 500, longitudinalMeters: 500))) {
                            Marker(row.name, coordinate: c)
                        }
                        .frame(height: 190)
                        .allowsHitTesting(false)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                    .overlay(alignment: .bottomTrailing) {
                        Text(T("Route")).font(.system(size: 13, weight: .heavy)).foregroundStyle(.white)
                            .padding(.horizontal, 14).padding(.vertical, 8).background(Palette.ink.opacity(0.85), in: Capsule()).padding(12)
                    }
                    .contentShape(Rectangle())
                    .onTapGesture { openRoute() }
                }
                if let address {
                    Button { openRoute() } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "location.fill").foregroundStyle(Palette.ink)
                            Text(address).font(Typo.body).foregroundStyle(Palette.ink).multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Text(T("Route")).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink)
                        }
                        .padding(16)
                        .background(Palette.fill, in: RoundedRectangle(cornerRadius: Metrics.fieldRadius, style: .continuous))
                    }
                    .buttonStyle(PressStyle())
                }

                if let people = detail?.people, !people.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionTitle(text: T("Mitwirkende"))
                        ForEach(people) { p in
                            HStack(spacing: 12) {
                                Avatar(name: p.name, size: 40, email: p.email, url: p.avatarUrl)
                                Text(p.name).font(Typo.body.weight(.semibold)).foregroundStyle(Palette.ink)
                                Spacer(minLength: 0)
                                if p.assigned == true { Text(T("eingeteilt")).font(Typo.small).foregroundStyle(Palette.soft) }
                            }
                        }
                    }
                }
                if let tasks = detail?.tasks, !tasks.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionTitle(text: T("Aufgaben"))
                        ForEach(tasks) { t in
                            Card(padding: 14) {
                                HStack {
                                    Text(t.title).font(Typo.body.weight(.semibold)).foregroundStyle(Palette.ink).lineLimit(2)
                                    Spacer(minLength: 8)
                                    Text("\(t.progress?.done ?? 0)/\(t.progress?.total ?? 0)").font(Typo.small.weight(.bold)).foregroundStyle(Palette.soft)
                                }
                            }
                        }
                    }
                }
                if let areas = detail?.areas, !areas.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionTitle(text: T("Bereiche"))
                        Text(areas.joined(separator: " · ")).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                }
                if let docs = detail?.documents, !docs.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionTitle(text: T("Dokumente"))
                        ForEach(docs) { d in
                            Button { if let u = absoluteURL(d.fileUrl) { openURL(u) } } label: {
                                HStack(spacing: 12) {
                                    Image(systemName: "doc.text.fill").foregroundStyle(Palette.ink)
                                    Text(d.title).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(1)
                                    Spacer(minLength: 0)
                                }
                                .padding(14)
                                .background(Palette.fill, in: RoundedRectangle(cornerRadius: Metrics.fieldRadius, style: .continuous))
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(row.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if state.lens == .admin {
                ToolbarItem(placement: .topBarTrailing) { Button(T("Bearbeiten")) { editing = true } }
            }
        }
        .sheet(isPresented: $editing) {
            SiteEditorSheet(existing: record ?? SiteRecord(name: row.name, address: address), onDone: { Task { await load() } })
                .presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
        .task { await load() }
    }

    private func statTile(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.system(size: 22, weight: .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
            Text(label).font(.system(size: 12, weight: .semibold)).foregroundStyle(Palette.soft)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 14)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func openRoute() {
        var comps = URLComponents(string: "https://maps.apple.com/")
        if let c = coordinate {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: "\(c.latitude),\(c.longitude)"), URLQueryItem(name: "q", value: row.name)]
        } else if let a = address {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: a)]
        }
        if let url = comps?.url { openURL(url) }
    }

    private func load() async {
        if let s: SitesResponse = try? await state.api.get("api/sites", cacheKey: "sites") {
            record = s.sites?.items.first { $0.name.lowercased() == row.name.lowercased() }
        }
        guard state.lens == .admin else { return }
        let res: ObjectDetailResponse? = try? await state.api.get("api/objects", query: ["id": row.id])
        detail = res
    }
}

// MARK: - Standort bei laufender Schicht

/// Karte mit Objekt (falls bekannt) und eigenem Standort unter der Stoppuhr;
/// darunter die Adresse. Ohne Objekt-Koordinaten zeigt sie nur den eigenen Standort.
struct ShiftMapPreview: View {
    let site: JobSite?
    @State private var fullscreen = false
    @State private var position: MapCameraPosition = .automatic

    private var coordinate: CLLocationCoordinate2D? {
        guard let lat = site?.lat, let lng = site?.lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }

    private var initial: MapCameraPosition {
        if let c = coordinate { return .region(MKCoordinateRegion(center: c, latitudinalMeters: 450, longitudinalMeters: 450)) }
        return .userLocation(fallback: .automatic)
    }

    private func map(full: Bool) -> some View {
        Map(initialPosition: initial, interactionModes: full ? .all : [.zoom]) {
            if let c = coordinate { Marker(site?.name ?? "", coordinate: c) }
            UserAnnotation()
        }
        .mapControls {
            MapUserLocationButton()
            if full { MapCompass(); MapScaleView() }
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            map(full: false)
                .frame(height: 170)
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(alignment: .topTrailing) {
                    Button { fullscreen = true } label: {
                        Image(systemName: "arrow.up.left.and.arrow.down.right")
                            .font(.system(size: 13, weight: .bold)).foregroundStyle(.white)
                            .frame(width: 34, height: 34)
                            .background(.black.opacity(0.45), in: Circle())
                    }
                    .padding(8)
                    .accessibilityLabel(T("Karte vergrößern"))
                }
            if let line = site?.addressLine {
                Label(line, systemImage: "mappin.and.ellipse")
                    .font(Typo.small).foregroundStyle(.white.opacity(0.9)).lineLimit(1)
            }
        }
        .fullScreenCover(isPresented: $fullscreen) {
            NavigationStack {
                map(full: true)
                    .ignoresSafeArea(edges: .bottom)
                    .navigationTitle(site?.name ?? T("Karte"))
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button(T("Fertig")) { fullscreen = false } } }
            }
        }
    }
}
