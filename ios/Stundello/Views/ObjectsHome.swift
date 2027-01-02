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
    /// Zwei Sätze der Leitungs-Übersicht („Hier arbeitet Anna Mo bis Fr ab 06:00.") und wann zuletzt etwas geschah.
    var summary: [String]? = nil
    var lastActivity: String? = nil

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
            Text(T("Objekte")).sectionHead().homeHead(.objekte)
            CountPill(count)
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
            // Bildkacheln, immer zwei nebeneinander.
            // Bleibt eine übrig, geht sie über die ganze Breite, so entsteht nie eine Lücke.
            let list = showAll ? state.sites : Array(state.sites.prefix(max(limit, 4)))
            VStack(spacing: 8) {
                ForEach(Array(stride(from: 0, to: list.count, by: 2)), id: \.self) { i in
                    HStack(spacing: 8) {
                        photoTile(list[i])
                        if i + 1 < list.count { photoTile(list[i + 1]) }
                    }
                    // Beide Karten einer Reihe sind gleich hoch, auch wenn eine keine Adresse hat.
                    .fixedSize(horizontal: false, vertical: true)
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
            // Weiße Karte, das Foto sauber darin, die Schrift darunter statt auf einem dunklen Verlauf (Stefan, 26.12.2026, 22:37: „moderner").
            VStack(alignment: .leading, spacing: 0) {
                Color.clear.frame(maxWidth: .infinity).frame(height: 112)
                    .overlay { PlaceImage(name: site.name, imageUrl: SiteIconStore.shared.photos[site.name.lowercased()], coordinate: site.spot, address: site.addressLine).id(site.id) }
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                VStack(alignment: .leading, spacing: 1) {
                    Text(site.name).font(.pt(15, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1)
                    if let a = site.addressParts {
                        Text(a.street).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                        if !a.town.isEmpty { Text(a.town).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
                    }
                }
                .padding(.horizontal, 8).padding(.top, 10).padding(.bottom, 8)
            }
            .padding(6)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .cardGround(24)
            .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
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
    @ObservedObject private var colors = SiteIconStore.shared
    let row: ObjectRow

    private var site: JobSite? { state.sites.first { $0.name.lowercased() == row.name.lowercased() } }
    private var street: String? { row.address ?? site?.addressLine }
    private var spot: CLLocationCoordinate2D? { site?.spot }

    private var live: [ObjPerson] { row.liveNow ?? [] }

    /// Kein Foto: das Gebäude steht dann auf dem Verlauf der Objektfarbe.
    @State private var bare = false

    /// Neu (Stefan, 26.12.2026, 12:36): Name und Ort stehen im Bild, auf der Farbe des Objekts; darüber, wer gerade da ist. Darunter bleibt
    /// nur, was es wirklich zu sagen gibt: Zahlen ohne Wert fallen weg, statt als Strich dazustehen.
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .bottomLeading) {
                if bare { SiteGlow(name: row.name) }
                PlaceImage(name: row.name, imageUrl: row.imageUrl, coordinate: spot, address: street, bareNow: $bare)
                    .padding(.bottom, bare ? 62 : 0)
                if !bare {
                    let c = colors.color(for: row.name).mix(with: Color(hex: 0x0D0F11), by: 0.72)
                    LinearGradient(stops: [.init(color: c.opacity(0), location: 0.34), .init(color: c.opacity(0.66), location: 0.72), .init(color: c.opacity(0.92), location: 1)], startPoint: .top, endPoint: .bottom)
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text(row.name).font(.pt(22, .heavy)).tracking(-0.5).lineLimit(1).minimumScaleFactor(0.75)
                    let sub = [row.city, row.customer].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
                    if !sub.isEmpty { Text(sub).font(.pt(15, .medium)).opacity(0.88).lineLimit(1) }
                }
                .foregroundStyle(.white).padding(.horizontal, 18).padding(.bottom, 15)
            }
            .frame(maxWidth: .infinity).frame(height: 204)
            .clipped()
            .overlay(alignment: .topLeading) {
                if !live.isEmpty {
                    HStack(spacing: 8) {
                        HStack(spacing: -8) { ForEach(live.prefix(3)) { p in Avatar(name: p.name, size: 28, email: p.email, url: p.avatarUrl, live: false) } }
                        LiveDot(size: 8)
                        Text(live.count == 1 ? T("%@ ist da", live[0].first) : T("%d sind da", live.count)).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    }
                    .padding(.leading, 5).padding(.trailing, 12).frame(height: 38)
                    .background(.regularMaterial, in: Capsule())
                    .padding(12)
                }
            }
            .overlay(alignment: .topTrailing) { PlaceMapThumb(name: row.name, address: street, coordinate: spot, side: 52).padding(12) }

            if !facts.isEmpty || !(row.crew ?? []).isEmpty || !warnings.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 14) {
                        ForEach(facts, id: \.1) { f in
                            VStack(alignment: .leading, spacing: 0) {
                                Text(f.0).font(.pt(17, .bold)).foregroundStyle(Palette.ink)
                                Text(f.1).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                            }
                            .lineLimit(1).fixedSize()
                        }
                        Spacer(minLength: 0)
                        if let crew = row.crew, !crew.isEmpty {
                            HStack(spacing: -9) {
                                ForEach(crew.prefix(3)) { p in Avatar(name: p.name, size: 34, email: p.email, url: p.avatarUrl, live: false).background { Circle().fill(Palette.surface).padding(-2) } }
                                if (row.team ?? 0) > 3 {
                                    Text(verbatim: "+\((row.team ?? 0) - 3)").font(.fixed(14, .semibold)).foregroundStyle(Palette.soft)
                                        .frame(width: 34, height: 34).background(Palette.fill, in: Circle()).background { Circle().fill(Palette.surface).padding(-2) }
                                }
                            }
                        }
                    }
                    if !warnings.isEmpty {
                        HStack(spacing: 8) {
                            ForEach(warnings, id: \.self) { w in
                                Text(w).font(.pt(14, .semibold)).foregroundStyle(Palette.danger).lineLimit(1)
                                    .padding(.horizontal, 11).padding(.vertical, 6).background(Palette.danger.opacity(0.10), in: Capsule())
                            }
                        }
                    }
                }
                .padding(.horizontal, 18).padding(.vertical, 14)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .cardGround(28).environment(\.onCard, true)
        .contentShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
    }

    private var facts: [(String, String)] {
        var out: [(String, String)] = []
        if (row.todayTasks ?? 0) > 0 { out.append((T("%d von %d", row.todayDone ?? 0, row.todayTasks ?? 0), T("Heute"))) }
        if row.weekHours > 0 { out.append((String(format: "%.1f", row.weekHours).replacingOccurrences(of: ".", with: ",") + " " + T("Std."), T("Woche"))) }
        if (row.openTasks ?? 0) > 0 { out.append(("\(row.openTasks ?? 0)", T("Offen"))) }
        return out
    }

    private var warnings: [String] {
        var w: [String] = []
        if let a = row.absent, a > 0 { w.append(a == 1 ? T("1 fällt aus") : T("%d fallen aus", a)) }
        if row.deadline?.remind == true, let d = row.deadline?.daysLeft { w.append(T("Frist in %d T.", d)) }
        return w
    }

}

// MARK: - Karte in der Liste „Objekte"

/// Ein Objekt in der Liste (Stefan, 02.01.2027: „sieht schlecht aus, wenn nur der Titel drin steht. Mehr rein, mit Logik, auch im
/// Putzkonto"). Oben der Name in einer Zeile über die ganze Breite, nie abgeschnitten; daneben, wer gerade da ist. Darunter Bild,
/// Adresse und was zählt: der nächste Einsatz (Tag, Zeit, in der Leitungssicht wer), offene Aufgaben, Reinigungsart mit Rhythmus,
/// letzter Besuch. Die Karte ist so hoch wie ihr Inhalt, nicht mehr fest 156.
/// In der Mitarbeitersicht steht nur Eigenes da: mein nächster Einsatz, meine Aufgaben, mein letzter Besuch, nie der Plan anderer.
struct SiteListCard: View {
    @EnvironmentObject private var state: AppState
    let name: String
    let address: String?
    var imageUrl: String? = nil
    /// Was die Leitung vom Server über das Objekt weiß (`GET /api/objects`); in der Mitarbeitersicht leer.
    var row: ObjectRow? = nil
    /// Reinigungsart und Rhythmus, z. B. „Unterhaltsreinigung, täglich" (`GET /api/onsite`, einmal geladen und gemerkt).
    @State private var service: String?

    private var lead: Bool { state.lens == .admin }
    private var key: String { name.trimmingCharacters(in: .whitespaces).lowercased() }
    private var mail: String { (state.me?.email ?? "").lowercased() }
    private var spot: CLLocationCoordinate2D? { state.sites.first { $0.name.lowercased() == key }?.spot }

    /// Der nächste Einsatz hier. Fremde Einsätze zählen nur in der Leitungssicht.
    private var next: ScheduleEntry? {
        let today = Fmt.dayKey(Date()), now = Fmt.time(Date())
        let list = state.schedule.filter { e in
            guard e.place(state.sites).lowercased() == key, let d = e.date, d >= today else { return false }
            if !lead, let who = e.userEmail, who.lowercased() != mail { return false }
            if d == today, let end = e.endTime, !end.isEmpty, end < now { return false }
            return true
        }
        return list.min { a, b in (a.date ?? "", a.startTime ?? "") < (b.date ?? "", b.startTime ?? "") }
    }
    private var nextLine: String? {
        guard let e = next, let key = e.date, let d = Fmt.date(fromDayKey: key) else { return nil }
        let cal = Calendar.current
        let day = cal.isDateInToday(d) ? T("Heute") : cal.isDateInTomorrow(d) ? T("Morgen") : Fmt.dayShort(d)
        var parts = [day]
        if !e.timeRange.isEmpty { parts.append(e.timeRange) }
        // Wer: nur in der Leitungssicht und nur, wenn es nicht der eigene Einsatz ist.
        if lead, let who = e.userEmail, who.lowercased() != mail {
            let full = state.company?.members?.items.first { $0.email.lowercased() == who.lowercased() }?.displayName ?? ""
            if let first = full.components(separatedBy: " ").first, !first.isEmpty { parts.append(first) }
        }
        return parts.joined(separator: ", ")
    }
    /// Offene Aufgaben: bei der Leitung die des Objekts, sonst nur die eigenen.
    private var open: Int {
        if lead, let n = row?.openTasks { return n }
        return state.tasks.filter { t in
            let who = (t.forEmail ?? "").lowercased()
            return (t.siteName ?? "").trimmingCharacters(in: .whitespaces).lowercased() == key && t.needsWork && (who.isEmpty || who == mail)
        }.count
    }
    /// Letzter Besuch: die eigene letzte beendete Schicht hier, bei der Leitung das Letzte, was am Objekt geschah.
    private var last: String? {
        let own = state.shifts.filter { $0.isDone && ($0.label ?? "").trimmingCharacters(in: .whitespaces).lowercased() == key }.compactMap(\.startDate).max()
        let seen = lead ? (ISODate.parse(row?.lastActivity) ?? Fmt.date(fromDayKey: row?.lastActivity.map { String($0.prefix(10)) })) : nil
        guard let d = [own, seen].compactMap({ $0 }).max() else { return nil }
        let cal = Calendar.current
        return cal.isDateInToday(d) ? T("Zuletzt heute") : cal.isDateInYesterday(d) ? T("Zuletzt gestern") : T("Zuletzt am %@", Fmt.dayMonth(d))
    }
    private var here: [HereNow.Who] {
        let known = HereNow.people(name, state, known: row?.liveNow ?? [])
        if !known.isEmpty || lead { return known }
        // In der Mitarbeitersicht weiß die App nur von der eigenen laufenden Schicht.
        if let a = state.activeShift, (a.label ?? "").trimmingCharacters(in: .whitespaces).lowercased() == key {
            return [HereNow.Who(name: state.me?.name ?? "", email: state.me?.email ?? "", photo: nil, since: a.startAt, paused: a.isPaused)]
        }
        return []
    }

    var body: some View {
        let crew = lead ? row?.crew ?? [] : []
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center, spacing: 10) {
                // Eine Zeile, nie abgeschnitten: wird es eng, wird die Schrift etwas kleiner.
                Text(name).font(Typo.section).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let p = here.first {
                    HStack(spacing: 6) {
                        LiveDot(size: 8)
                        Text(here.count > 1 ? T("%d sind da", here.count) : p.email.lowercased() == mail ? T("Du bist da") : T("%@ ist da", p.name.components(separatedBy: " ").first ?? p.name))
                            .font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    }
                    .fixedSize()
                }
            }
            HStack(alignment: .top, spacing: 14) {
                PlaceImage(name: name, imageUrl: imageUrl, coordinate: spot, size: CGSize(width: 300, height: 300), address: address)
                    .frame(width: 92, height: 92).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                VStack(alignment: .leading, spacing: 6) {
                    // Straße und Ort untereinander, nichts abgeschnitten.
                    if let a = address, !a.isEmpty {
                        Text(a.replacingOccurrences(of: ", ", with: "\n", range: a.range(of: ", "))).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).lineSpacing(1).multilineTextAlignment(.leading)
                    } else if lead {
                        Text(T("Adresse fehlt")).font(.pt(15, .medium)).foregroundStyle(Palette.faint)
                    }
                    if let n = nextLine { fact("calendar", n, strong: true) }
                    else if lead, let line = row?.summary?.first, !line.isEmpty { fact("calendar", line) }
                    else { fact("calendar", lead ? T("Noch niemand eingeteilt") : T("Kein Einsatz geplant"), faint: true) }
                    if open > 0 { fact("checklist", open == 1 ? T("1 Aufgabe offen") : T("%d Aufgaben offen", open)) }
                    if let s = service { fact("repeat", s) }
                    if let l = last { fact("clock.arrow.circlepath", l) }
                    if !crew.isEmpty {
                        HStack(spacing: -7) { ForEach(crew.prefix(4)) { p in Avatar(name: p.name, size: 26, email: p.email, url: p.avatarUrl, opens: false, live: false) } }.padding(.top, 2)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(28).contentShape(Rectangle())
        .task(id: key) { await loadService() }
        .accessibilityElement(children: .combine)
    }

    /// Eine Zeile mit kleinem Zeichen davor, immer einzeilig.
    private func fact(_ symbol: String, _ text: String, strong: Bool = false, faint: Bool = false) -> some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).font(.mark(13, .semibold)).foregroundStyle(faint ? Palette.faint : Palette.soft).frame(width: 18)
            Text(text).font(.pt(15, strong ? .semibold : .medium)).foregroundStyle(faint ? Palette.faint : strong ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
    }

    private static let services: [String: String] = ["unterhalt": "Unterhaltsreinigung", "grund": "Grundreinigung", "fenster": "Fensterreinigung", "treppenhaus": "Treppenhaus", "sanitaer": "Sanitärreinigung",
                                                     "praxis": "Praxis und Hygiene", "kueche": "Küche und Gastro", "teppich": "Teppich und Polster", "bau": "Bauendreinigung", "fassade": "Fassade und Photovoltaik",
                                                     "aussen": "Außen und Winterdienst", "sonder": "Sonderreinigung"]

    /// Reinigungsart mit Rhythmus. Erst der Merkzettel; nur wenn es ihn für dieses Objekt noch nicht gibt, fragt die Karte einmal nach.
    private func loadService() async {
        let cacheKey = "vorort-" + name.lowercased()
        var data = state.api.cached(OnSiteResponse.self, key: cacheKey)
        if data == nil, let fresh: OnSiteResponse = try? await state.api.get("api/onsite", query: ["site": name], cacheKey: cacheKey) { data = fresh }
        guard let first = data?.onsite.services?.items.first else { return }
        let kind = Self.services[first.id].map { T($0) } ?? ""
        let rhythm = (first.rhythm ?? "").trimmingCharacters(in: .whitespaces)
        let line = [kind, rhythm.isEmpty ? "" : (kind.isEmpty ? rhythm : rhythm.lowercased())].filter { !$0.isEmpty }.joined(separator: ", ")
        if !line.isEmpty { service = line }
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
    @State private var bigPosition: MapCameraPosition = .automatic
    @State private var position: MapCameraPosition = .automatic
    @ObservedObject private var live = LiveShare.shared
    @Environment(\.accessibilityReduceMotion) private var still
    /// Die Fahrt zum eigenen Standort (Stefan, 26.12.2026, 23:42): die Nadel hebt ab, die Karte fliegt darunter weg wie im Film, dann setzt sie
    /// bei dir auf und trägt dein Gesicht.
    private enum Stage { case rest, lift, fly, land, here }
    @State private var stage: Stage = .rest
    @State private var trip: Trip?
    @State private var flown = 0
    private struct Trip: Equatable {
        let id: Int; let from: CLLocationCoordinate2D; let to: CLLocationCoordinate2D; let far: Double
        static func == (a: Trip, b: Trip) -> Bool { a.id == b.id }
    }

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

    private var aloft: Bool { stage == .lift || stage == .fly || stage == .land }

    @MapContentBuilder private var marks: some MapContent {
        // Der Name steht schon über der Karte, an der Nadel fehlt er deshalb. Während der Fahrt ist die Nadel in der Luft (`flying`).
        if let c = coordinate, !aloft { Annotation(site?.name ?? "", coordinate: c, anchor: .bottom) { GlassPin() }.annotationTitles(.hidden) }
        if live.on, stage != .rest || coordinate == nil {
            if !aloft, let h = here { Annotation(T("Ich"), coordinate: h.coordinate, anchor: .bottom) { me }.annotationTitles(.hidden) }
        } else if !aloft { UserAnnotation() }
    }
    private var me: some View {
        GlassPin(size: 46, drop: false) { Avatar(name: state.me?.name ?? "", size: 36, email: state.me?.email, opens: false, live: false) }
            .background(alignment: .bottom) { LiveHalo(size: 34).scaleEffect(y: 0.5).offset(y: 17) }
    }

    /// Große Karte: oben rechts steht nur das X. „Mein Standort" liegt unten rechts in derselben Glas-Taste, auf derselben Linie wie das X
    /// (Stefan, 30.12.2026, 02:44: die System-Taste saß schief unter dem X).
    private var bigMap: some View {
        Map(position: $bigPosition, interactionModes: .all) { marks }
            .mapControls { MapCompass(); MapScaleView() }
            .onAppear { bigPosition = initial }
            .safeAreaInset(edge: .bottom, alignment: .trailing, spacing: 0) {
                Button {
                    Haptics.tap()
                    withAnimation(.schifta) { bigPosition = .userLocation(fallback: .automatic) }
                } label: { HeadDisc("location.fill") }
                    .buttonStyle(PressStyle())
                    .accessibilityLabel(T("Mein Standort"))
                    .padding(.trailing, 16).padding(.bottom, 12)
            }
    }

    private var smallMap: some View {
        // Mit zwei Fingern zoomen, drehen und kippen (Stefan, 27.12.2026, 00:47). Ein Finger scrollt weiter die Seite, so bleibt die Nadel in der Mitte.
        Map(position: $position, interactionModes: [.zoom, .rotate, .pitch]) { marks }
            .mapStyle(.standard(elevation: live.on ? .realistic : .flat))
            .mapControls {}
            .mapCameraKeyframeAnimator(trigger: trip?.id ?? 0) { now in
                let from = trip?.from ?? now.centerCoordinate, to = trip?.to ?? now.centerCoordinate, far = trip?.far ?? now.distance
                KeyframeTrack(\MapCamera.centerCoordinate) {
                    LinearKeyframe(from, duration: 0.7)
                    CubicKeyframe(to, duration: 1.9)
                    LinearKeyframe(to, duration: 1.1)
                }
                KeyframeTrack(\MapCamera.distance) {
                    CubicKeyframe(far * 0.8, duration: 0.9)
                    CubicKeyframe(far, duration: 0.8)
                    CubicKeyframe(Self.near, duration: 2.0)
                }
                KeyframeTrack(\MapCamera.pitch) {
                    CubicKeyframe(0, duration: 1.3)
                    CubicKeyframe(20, duration: 0.9)
                    CubicKeyframe(56, duration: 1.5)
                }
                KeyframeTrack(\MapCamera.heading) {
                    LinearKeyframe(0, duration: 1.7)
                    CubicKeyframe(28, duration: 2.0)
                }
            }
            .overlay { if aloft { flying } }
    }
    private static let near: Double = 460

    /// Die Nadel in der Luft: sie bleibt in der Mitte stehen, die Karte zieht darunter weg. Beim Aufsetzen laufen Wellen über den Boden.
    private var flying: some View {
        let up = stage != .land, tall = 46 * PinDrop.ratio
        return ZStack {
            Ellipse().fill(.black.opacity(up ? 0.14 : 0.26)).frame(width: up ? 34 : 18, height: up ? 11 : 6).blur(radius: up ? 5 : 2)
            ForEach(0..<3, id: \.self) { i in
                Ellipse().stroke(Palette.calm.opacity(up ? 0 : 0.0), lineWidth: 2).frame(width: 30, height: 15)
                    .background { Ellipse().stroke(Palette.calm, lineWidth: 2).scaleEffect(up ? 0.2 : 4.2).opacity(up ? 0.9 : 0) }
                    .animation(up ? nil : .easeOut(duration: 1.1).delay(Double(i) * 0.16), value: up)
            }
            GlassPin(size: 46, drop: false) {
                ZStack {
                    PinCore(size: 18).opacity(up ? 1 : 0).scaleEffect(up ? 1 : 0.4)
                    Avatar(name: state.me?.name ?? "", size: 36, email: state.me?.email, opens: false, live: false).opacity(up ? 0 : 1).scaleEffect(up ? 0.5 : 1)
                }
            }
            .rotationEffect(.degrees(stage == .fly ? -7 : 0), anchor: .bottom)
            .scaleEffect(up ? 1.12 : 1, anchor: .bottom)
            .offset(y: -tall / 2 - (up ? 30 : 0))
        }
        .allowsHitTesting(false)
    }

    private func fly() async {
        guard live.on, flown != live.flight, Date().timeIntervalSince(live.flightAt) < 12 else {
            if live.on, stage == .rest { settle() }
            return
        }
        flown = live.flight
        await state.location.glance()
        // Der erste Punkt braucht manchmal einen Moment.
        for _ in 0..<24 where state.location.here == nil { try? await Task.sleep(for: .milliseconds(250)) }
        guard live.on, let h = state.location.here else { return }
        here = h
        guard !still else { settle(); return }
        let from = coordinate ?? h.coordinate
        let m = h.distance(from: CLLocation(latitude: from.latitude, longitude: from.longitude))
        Haptics.firm()
        withAnimation(.spring(response: 0.55, dampingFraction: 0.62)) { stage = .lift }
        try? await Task.sleep(for: .milliseconds(420))
        withAnimation(.easeInOut(duration: 0.6)) { stage = .fly }
        trip = Trip(id: live.flight, from: from, to: h.coordinate, far: max(1500, m * 1.9))
        for k in 0..<8 { try? await Task.sleep(for: .milliseconds(430)); Haptics.tick(0.2 + 0.05 * CGFloat(k)) }
        try? await Task.sleep(for: .milliseconds(180))
        Haptics.notify(.success)
        withAnimation(.spring(response: 0.42, dampingFraction: 0.58)) { stage = .land }
        try? await Task.sleep(for: .milliseconds(1150))
        position = .camera(MapCamera(centerCoordinate: h.coordinate, distance: Self.near, heading: 28, pitch: 56))
        stage = .here
    }
    /// Ohne Fahrt gleich beim eigenen Standort.
    private func settle() {
        guard let h = here ?? state.location.here else { return }
        here = h; stage = .here
        withAnimation(.easeInOut(duration: 0.8)) { position = .camera(MapCamera(centerCoordinate: h.coordinate, distance: Self.near, heading: 28, pitch: 56)) }
    }

    /// „Live" als Glas oben links. Ein Tipp schaltet den Standort wieder aus.
    private var liveKey: some View {
        Menu {
            if !live.approved { Text(T("Deine Leitung muss den Live-Standort einmal freigeben. Sie hat schon Bescheid bekommen.")) }
            Button(role: .destructive) { LiveShare.shared.decline(state) } label: { Label(T("Live-Standort ausschalten"), systemImage: "location.slash") }
        } label: {
            HStack(spacing: 7) {
                LiveDot(size: 8)
                Text(live.approved ? T("Live") : T("Nur für dich sichtbar")).font(.pt(14, .semibold)).foregroundStyle(Palette.ink)
            }
            .padding(.horizontal, 12).frame(height: 34)
            .modifier(GlassSurface(shape: Capsule()))
            .contentShape(Capsule())
        }
        .padding(8)
    }

    private func routeKey(_ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            HStack(spacing: 6) {
                Image(systemName: "location.north.fill").font(.mark(12, .bold))
                Text(T("Route")).font(.pt(14, .bold)).lineLimit(1).fixedSize()
            }
            .foregroundStyle(Palette.ink)
            .padding(.horizontal, 14).frame(height: 36)
            .background(Palette.surface, in: Capsule())
            .padding(.vertical, 4).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        // Karte und Adresse sind EINE Kachel (Stefan, 31.12.2026, 03:36: die Zeile darunter „sieht komisch aus, auch der Abstand"):
        // unten in der Kachel ein ruhiger Fuß mit Adresse und Route, statt einer losen Zeile unter der Karte.
        VStack(alignment: .leading, spacing: 0) {
            smallMap
                .frame(height: live.on ? 230 : 170)
                .animation(.spring(response: 0.6, dampingFraction: 0.86), value: live.on)
                // Ein Tipp auf die Karte öffnet sie groß. Während der Fahrt zur eigenen Nadel bleibt sie unberührt.
                .onTapGesture { Haptics.tap(); fullscreen = true }
                .allowsHitTesting(!aloft)
                .overlay(alignment: .topTrailing) {
                    Button { Haptics.tap(); fullscreen = true } label: {
                        Image(systemName: "arrow.up.left.and.arrow.down.right").font(.mark(12, .semibold)).foregroundStyle(Palette.ink)
                            .frame(width: 32, height: 32).background(Palette.surface.opacity(0.92), in: Circle()).padding(8).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Karte vergrößern"))
                }
                .overlay(alignment: .topLeading) { if live.on { liveKey.transition(.scale(scale: 0.6).combined(with: .opacity)) } }
            // Die Adresse klein, daneben die Route, alles in einer Zeile unter der Karte (Stefan, 26.12.2026, 11:21).
            if line != nil || onRoute != nil || onPlace != nil {
                HStack(spacing: 10) {
                    if let line {
                        // Immer höchstens zwei ruhige Zeilen (Stefan, 02.01.2027, 00:53: „anders machen, passt nicht rein"): oben die Straße,
                        // darunter leise Ort und Entfernung. Drei Zeilen neben der Route waren zu viel für den Fuß.
                        let parts = line.components(separatedBy: ", ")
                        let under = [parts.count > 1 ? parts.dropFirst().joined(separator: ", ") : "", distance?.text ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                        VStack(alignment: .leading, spacing: 2) {
                            Text(parts.first ?? line).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                            if !under.isEmpty { Text(under).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8).contentTransition(.opacity) }
                        }
                    }
                    Spacer(minLength: 0)
                    if let onRoute { routeKey(onRoute) }
                    if let onPlace {
                        Button { Haptics.tap(); onPlace() } label: {
                            Text(T("Ort ändern")).font(.pt(14, .bold)).foregroundStyle(Palette.link).lineLimit(1).fixedSize()
                                .padding(.vertical, 13).padding(.leading, 8).contentShape(Rectangle())
                                .padding(.vertical, -13)
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                // Auch mit drei Zeilen klebt nichts am Rand (Stefan, 01.01.2027, 14:16).
                .padding(.leading, 16).padding(.trailing, 9).padding(.vertical, 12).frame(minHeight: 54)
            }
        }
        .background(Palette.fill)
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .task(id: site?.id ?? "") { if !live.on { position = initial }; await findPlace() }
        .onReceive(state.location.$here) { now in
            guard !aloft else { return }
            // Beim Gehen bleibt die Karte bei der Person.
            if live.on, stage == .here, let now, let old = here, now.distance(from: old) > 30 {
                withAnimation(.easeInOut(duration: 1.2)) { position = .camera(MapCamera(centerCoordinate: now.coordinate, distance: Self.near, heading: 28, pitch: 56)) }
            }
            here = now
        }
        .task(id: "\(live.flight)|\(live.on)") { await fly() }
        .onChange(of: live.on) { _, on in
            guard !on else { return }
            stage = .rest
            withAnimation(.easeInOut(duration: 0.9)) { position = initial }
        }
        .task(id: "\(showsDistance)|\(scenePhase == .active)|\(site?.id ?? "")") {
            if showsDistance, scenePhase == .active { await state.location.glance() }
        }
        .fullScreenCover(isPresented: $fullscreen) {
            NavigationStack {
                bigMap
                    .ignoresSafeArea(edges: .bottom)
                    .navigationTitle(site?.name ?? T("Karte"))
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { HeadItem(.topBarTrailing) { Button { fullscreen = false } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            }
        }
    }
}
