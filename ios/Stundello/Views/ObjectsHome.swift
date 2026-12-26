import SwiftUI
import MapKit
import CoreLocation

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
            Text(T("Objekte")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
            Text("\(count)").font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.faint)
            Spacer()
        }
    }

    private func leadList(_ rows: [ObjectRow]) -> some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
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
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            header(count: state.sites.count)
            // Bildkacheln, immer zwei nebeneinander, Name und Adresse stehen im Bild (Stefan, 26.12.2026, 08:31).
            // Bleibt eine übrig, geht sie über die ganze Breite, so entsteht nie eine Lücke.
            let list = showAll ? state.sites : Array(state.sites.prefix(max(limit, 4)))
            VStack(spacing: 8) {
                ForEach(Array(stride(from: 0, to: list.count, by: 2)), id: \.self) { i in
                    HStack(spacing: 8) {
                        photoTile(list[i])
                        if i + 1 < list.count { photoTile(list[i + 1]) }
                    }
                }
            }
            if state.sites.count > max(limit, 4) {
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

    private func photoTile(_ site: JobSite) -> some View {
        NavigationLink {
            ObjectDetailView(row: ObjectRow(id: site.id, name: site.name, city: site.city, address: site.addressLine))
        } label: {
            Color.clear.frame(maxWidth: .infinity).frame(height: 148)
                .overlay { PlaceImage(name: site.name, imageUrl: SiteIconStore.shared.photos[site.name.lowercased()], coordinate: site.spot, address: site.addressLine).id(site.id) }
                .overlay {
                    // Dunkelblau von unten, damit die weiße Schrift auf jedem Bild lesbar bleibt.
                    LinearGradient(stops: [.init(color: Color(hex: 0x0A132A).opacity(0), location: 0.25), .init(color: Color(hex: 0x0A132A).opacity(0.62), location: 0.62),
                                           .init(color: Color(hex: 0x0A132A).opacity(0.86), location: 1)], startPoint: .top, endPoint: .bottom)
                }
                .overlay(alignment: .bottomLeading) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(site.name).font(.pt(15, .semibold)).tracking(-0.2).foregroundStyle(.white).lineLimit(1)
                        if let line = site.addressLine { Text(line).font(.pt(14, .medium)).foregroundStyle(.white.opacity(0.86)).lineLimit(2).multilineTextAlignment(.leading) }
                    }
                    .padding(.horizontal, 13).padding(.bottom, 12)
                }
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel([site.name, site.addressLine].compactMap { $0 }.joined(separator: ", "))
    }

    private func load() async {
        guard isLead else { return }
        if rows == nil, let cached = state.api.cached(ObjectsResponse.self, key: "objects") { rows = cached.objects }
        if let res: ObjectsResponse = try? await state.api.get("api/objects", cacheKey: "objects") { rows = res.objects ?? [] }
    }
}

// MARK: - Container

extension JobSite {
    /// Gespeicherter Standort, falls es einen gibt.
    var spot: CLLocationCoordinate2D? {
        guard let la = lat, let ln = lng, !(la == 0 && ln == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: la, longitude: ln)
    }
}

struct ObjectCardView: View {
    @EnvironmentObject private var state: AppState
    let row: ObjectRow

    private var site: JobSite? { state.sites.first { $0.name.lowercased() == row.name.lowercased() } }
    private var street: String? { row.address ?? site?.addressLine }
    private var spot: CLLocationCoordinate2D? { site?.spot }

    private var live: [ObjPerson] { row.liveNow ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                // Echtes Bild: hochgeladen, sonst die Straßenansicht oder das Luftbild am Standort.
                PlaceImage(name: row.name, imageUrl: row.imageUrl, coordinate: spot, address: street)
                    .frame(maxWidth: .infinity).frame(height: 168)
                if !live.isEmpty {
                    HStack(spacing: 6) {
                        StatusDot(color: Palette.live, size: 8)
                        Text(T("%d live", live.count)).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                    }
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .background(.ultraThinMaterial, in: Capsule())
                    .padding(12)
                }
            }
            .frame(height: 168)
            .clipped()
            .overlay(alignment: .bottomTrailing) { PlaceMapThumb(name: row.name, address: street, coordinate: spot).padding(12) }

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
                                    Text(p.first).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                                    Text((p.paused ?? false) ? T("Pause") : T("seit %@", Fmt.time(iso: p.startAt ?? "")))
                                        .font(.pt(14, .medium)).foregroundStyle(Palette.soft)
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
                                .font(.pt(14, .bold)).foregroundStyle(Palette.soft)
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
                            Text(w).font(.pt(14, .semibold)).foregroundStyle(Palette.danger)
                                .padding(.horizontal, 10).padding(.vertical, 5)
                                .background(Palette.danger.opacity(0.12), in: Capsule())
                        }
                    }
                }
            }
            .padding(18)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)).environment(\.onCard, true)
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
            Text(value).font(.pt(18, .heavy)).foregroundStyle(Palette.ink)
            Text(label).font(.pt(14, .semibold)).foregroundStyle(Palette.faint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Objekt-Akte

// MARK: - Standort bei laufender Schicht

/// Karte mit Objekt (falls bekannt) und eigenem Standort unter der Stoppuhr;
/// darunter die Adresse. Ohne Objekt-Koordinaten zeigt sie nur den eigenen Standort.
struct ShiftMapPreview: View {
    let site: JobSite?
    /// Entfernung zum Objekt unter der Karte („850 m entfernt" oder „Am Objekt", Stefan 23.12.2026).
    /// Gerechnet nur auf dem Gerät, nichts davon geht an den Server. Ohne Standort-Erlaubnis fehlt die Angabe.
    var showsDistance = false
    /// Der Weg dorthin: kleine Taste neben der Adresse. Ohne Ziel fehlt sie.
    var onRoute: (() -> Void)? = nil
    /// „Ort ändern" steht rechts neben der Adresse.
    var onPlace: (() -> Void)? = nil
    @EnvironmentObject private var state: AppState
    @Environment(\.scenePhase) private var scenePhase
    @State private var here: CLLocation?
    /// Straße und Ort aus den Koordinaten, wenn am Objekt keine Adresse steht.
    @State private var found: String?
    @State private var fullscreen = false
    @State private var position: MapCameraPosition = .automatic

    private var distance: (text: String, there: Bool)? {
        guard showsDistance, let c = coordinate, let here else { return nil }
        let m = here.distance(from: CLLocation(latitude: c.latitude, longitude: c.longitude))
        if m <= (site?.radiusM ?? 150) + 50 { return (T("Am Objekt"), true) }
        return (T("%@ entfernt", ShiftMapPreview.far(m)), false)
    }

    static func far(_ m: Double) -> String {
        if m < 1000 { return "\(max(10, Int((m / 10).rounded()) * 10)) m" }
        return String(format: m < 10_000 ? "%.1f km" : "%.0f km", locale: Locale.current, m / 1000)
    }

    private var coordinate: CLLocationCoordinate2D? {
        guard let lat = site?.lat, let lng = site?.lng, !(lat == 0 && lng == 0) else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }

    private var initial: MapCameraPosition {
        if let c = coordinate { return .region(MKCoordinateRegion(center: c, latitudinalMeters: 450, longitudinalMeters: 450)) }
        return .userLocation(fallback: .automatic)
    }

    private var line: String? {
        if let p = site?.addressParts { return p.town.isEmpty ? p.street : p.street + ", " + p.town }
        return found
    }
    private static var places: [String: String] = [:]
    /// Nur wenn keine Adresse hinterlegt ist: Straße und Ort zu den Koordinaten, einmal je Objekt.
    private func findPlace() async {
        found = nil
        guard site?.addressParts == nil, let c = coordinate else { return }
        let key = String(format: "%.4f|%.4f", c.latitude, c.longitude)
        if let known = Self.places[key] { found = known; return }
        guard let p = try? await CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: c.latitude, longitude: c.longitude)).first else { return }
        let street = [p.thoroughfare, p.subThoroughfare].compactMap { $0 }.joined(separator: " ")
        let text = [street, p.locality ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
        guard !text.isEmpty, !Task.isCancelled else { return }
        Self.places[key] = text
        withAnimation(.schifta) { found = text }
    }

    private func map(full: Bool) -> some View {
        Map(initialPosition: initial, interactionModes: full ? .all : [.zoom]) {
            if let c = coordinate { Marker(site?.name ?? "", coordinate: c) }
            UserAnnotation()
        }
        .mapControls {
            // Klein nur „Vergrößern", sonst liegen beide Knöpfe übereinander.
            if full { MapUserLocationButton(); MapCompass(); MapScaleView() }
        }
    }

    private func routeKey(_ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            HStack(spacing: 6) {
                Image(systemName: "location.north.fill").font(.mark(12, .bold))
                Text(T("Route")).font(.pt(14, .bold)).lineLimit(1).fixedSize()
            }
            .foregroundStyle(Palette.smallKeyGlyph)
            .padding(.horizontal, 14).frame(height: 36)
            .background(Palette.smallKey, in: Capsule())
            .padding(.vertical, 4).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            map(full: false)
                .frame(height: 170)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay(alignment: .topTrailing) {
                    Button { fullscreen = true } label: {
                        Image(systemName: "arrow.up.left.and.arrow.down.right")
                            .font(.mark(13, .bold)).foregroundStyle(.white)
                            .frame(width: 34, height: 34)
                            .background(.black.opacity(0.45), in: Circle())
                    }
                    .padding(8)
                    .accessibilityLabel(T("Karte vergrößern"))
                }
                .overlay(alignment: .bottomTrailing) { if let onRoute { routeKey(onRoute).padding(.trailing, 8).padding(.bottom, 4) } }
                // Wie weit es ist, steht auf der Karte selbst.
                .overlay(alignment: .topLeading) {
                    if let dist = distance {
                        Text(dist.text).font(.pt(14, .bold)).monospacedDigit().lineLimit(1)
                            .foregroundStyle(dist.there ? Palette.link : Palette.ink)
                            .padding(.horizontal, 12).frame(height: 34)
                            .background(Palette.surface, in: Capsule())
                            .padding(8)
                            .transition(.opacity)
                    }
                }
            // Der Ort klein, daneben „Ort ändern", alles in einer Zeile unter der Karte (Stefan, 26.12.2026, 11:04).
            if line != nil || onPlace != nil {
                HStack(spacing: 10) {
                    if let line {
                        HStack(spacing: 6) {
                            Image(systemName: "mappin.and.ellipse").font(.mark(13, .semibold))
                            Text(line).font(.pt(14, .medium)).lineLimit(1).minimumScaleFactor(0.85)
                        }
                        .foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                    if let onPlace {
                        Button { Haptics.tap(); onPlace() } label: {
                            Text(T("Ort ändern")).font(.pt(14, .bold)).foregroundStyle(Palette.link).lineLimit(1).fixedSize()
                                .padding(.vertical, 13).padding(.leading, 8).contentShape(Rectangle())
                                .padding(.vertical, -13)
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(.top, 4)
            }
        }
        .task(id: site?.id ?? "") { await findPlace() }
        .onReceive(state.location.$here) { here = $0 }
        .task(id: "\(showsDistance)|\(scenePhase == .active)|\(site?.id ?? "")") {
            if showsDistance, scenePhase == .active { await state.location.glance() }
        }
        .fullScreenCover(isPresented: $fullscreen) {
            NavigationStack {
                map(full: true)
                    .ignoresSafeArea(edges: .bottom)
                    .navigationTitle(site?.name ?? T("Karte"))
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { HeadItem(.topBarTrailing) { Button { fullscreen = false } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            }
        }
    }
}
