import MapKit
import SwiftUI

/// Ein Treffer der Adresssuche: Firma, Haus oder Straße mit Punkt auf der Karte.
struct FoundPlace: Identifiable, Equatable, Sendable {
    /// Leer bei einer reinen Adresse.
    var name: String
    var street: String
    var zip: String
    var city: String
    var lat: Double
    var lng: Double
    /// Die Leitung steht gerade dort: der Punkt gilt als genau, auch ohne Straße, und bleibt, wenn man die Adresse danach ändert.
    var here = false

    var town: String { [zip, city].filter { !$0.isEmpty }.joined(separator: " ") }
    var line: String { [street, town].filter { !$0.isEmpty }.joined(separator: ", ") }
    var id: String { name + "|" + line }
    var spot: [String: Any] {
        var s: [String: Any] = ["lat": lat, "lng": lng, "street": street, "zip": zip, "city": city]
        if here { s["here"] = true }
        return s
    }
}

/// Adresssuche (Stefan, 16.12.2026: „Ultra starke Suche"): Apple Karten kennt Firmen und Adressen
/// in ganz DACH und ist immer aktuell, dazu die eigene Suche vom Server. Beide laufen gleichzeitig,
/// das Passendste steht oben. Wortfolge und Umlaute sind egal („Altötting injoy").
@MainActor
final class AddressFinder: ObservableObject {
    @Published private(set) var hits: [FoundPlace] = []
    @Published private(set) var busy = false
    /// Gesucht und nichts gefunden.
    @Published private(set) var empty = false

    private struct ServerHit: Decodable { var name: String?; var street: String?; var zip: String?; var city: String?; var lat: Double; var lng: Double }
    private struct ServerTown: Decodable { var zip: String?; var place: String?; var lat: Double; var lng: Double }
    private struct Answer: Decodable { var addresses: [ServerHit]?; var results: [ServerTown]? }

    func clear() { hits = []; busy = false; empty = false }

    /// `name` ist der schon getippte Objektname: „Injoy" plus „Altötting" findet das Studio.
    func search(_ text: String, name: String, near: CLLocationCoordinate2D?, state: AppState) async {
        let typed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let title = name.trimmingCharacters(in: .whitespaces)
        let main = typed.isEmpty ? title : typed
        guard main.count >= 3 else { clear(); return }
        try? await Task.sleep(nanoseconds: 300_000_000)
        if Task.isCancelled { return }
        busy = true
        let both = !typed.isEmpty && title.count >= 3 && !typed.contains(where: \.isNumber) && !Self.flat(typed).contains(Self.flat(title)) ? title + " " + typed : ""

        async let first = Self.apple(main, near: near)
        async let second = both.isEmpty ? [] : Self.apple(both, near: near)
        let own = await server(main, near: near, state: state)
        let apple = await first
        let named = await second
        if Task.isCancelled { return }

        let words = both.isEmpty ? main : both
        var seen = Set<String>()
        let all = (named + apple + own).filter { p in
            !p.line.isEmpty && seen.insert(Self.flat(p.street.isEmpty ? p.name + p.town : p.street + p.zip)).inserted
        }
        let ranked = all.enumerated()
            .map { (place: $0.element, score: Self.fit($0.element, words) - Double($0.offset) * 0.004) }
            .filter { $0.score > 0.2 }
            .sorted { $0.score > $1.score }
        withAnimation(.schifta) {
            hits = ranked.prefix(6).map(\.place)
            empty = hits.isEmpty
            busy = false
        }
    }

    private func server(_ q: String, near: CLLocationCoordinate2D?, state: AppState) async -> [FoundPlace] {
        var query = ["q": q, "addr": "1"]
        if let near { query["lat"] = String(format: "%.3f", near.latitude); query["lng"] = String(format: "%.3f", near.longitude) }
        guard let a: Answer = try? await state.api.get("api/places", query: query) else { return [] }
        let found = (a.addresses ?? []).map { FoundPlace(name: $0.name ?? "", street: $0.street ?? "", zip: $0.zip ?? "", city: $0.city ?? "", lat: $0.lat, lng: $0.lng) }
        let towns = (a.results ?? []).prefix(2).map { FoundPlace(name: "", street: "", zip: $0.zip ?? "", city: $0.place ?? "", lat: $0.lat, lng: $0.lng) }
        return found + towns
    }

    /// Firmen gleich neben dem Punkt, die nächste zuerst: „Ich stehe am Objekt" schlägt damit auch den Namen vor.
    nonisolated static func names(at c: CLLocationCoordinate2D) async -> [String] {
        let r = MKLocalPointsOfInterestRequest(center: c, radius: 90)
        guard let found = try? await MKLocalSearch(request: r).start() else { return [] }
        let me = CLLocation(latitude: c.latitude, longitude: c.longitude)
        let near = found.mapItems.compactMap { item -> (name: String, far: Double)? in
            guard let n = item.name, !n.isEmpty else { return nil }
            let p = item.placemark.coordinate
            return (name: n, far: me.distance(from: CLLocation(latitude: p.latitude, longitude: p.longitude)))
        }
        var out: [String] = []
        for n in near.sorted(by: { $0.far < $1.far }) where !out.contains(n.name) && out.count < 4 { out.append(n.name) }
        return out
    }

    private nonisolated static func apple(_ q: String, near: CLLocationCoordinate2D?) async -> [FoundPlace] {
        let r = MKLocalSearch.Request()
        r.naturalLanguageQuery = q
        r.resultTypes = [.address, .pointOfInterest]
        // Ohne bekannten Punkt: ganz Deutschland, Österreich und die Schweiz.
        r.region = near.map { MKCoordinateRegion(center: $0, latitudinalMeters: 120_000, longitudinalMeters: 120_000) }
            ?? MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 50.3, longitude: 11.0), span: MKCoordinateSpan(latitudeDelta: 9.5, longitudeDelta: 11.5))
        guard let found = try? await MKLocalSearch(request: r).start() else { return [] }
        return found.mapItems.compactMap { item in
            let m = item.placemark
            guard let land = m.isoCountryCode, ["DE", "AT", "CH", "LI"].contains(land) else { return nil }
            let street = [m.thoroughfare, m.subThoroughfare].compactMap { $0 }.joined(separator: " ")
            let name = item.pointOfInterestCategory == nil && (item.name ?? "").hasPrefix(m.thoroughfare ?? "–") ? "" : (item.name ?? "")
            return FoundPlace(name: name == street || name == m.locality ? "" : name, street: street, zip: m.postalCode ?? "", city: m.locality ?? "", lat: m.coordinate.latitude, lng: m.coordinate.longitude)
        }
    }

    nonisolated static func flat(_ s: String) -> String {
        s.lowercased()
            .replacingOccurrences(of: "ä", with: "ae").replacingOccurrences(of: "ö", with: "oe")
            .replacingOccurrences(of: "ü", with: "ue").replacingOccurrences(of: "ß", with: "ss")
            .folding(options: .diacriticInsensitive, locale: nil)
            .replacingOccurrences(of: "strasse", with: "str")
            .map { $0.isLetter || $0.isNumber ? String($0) : " " }.joined()
            .split(separator: " ").joined(separator: " ")
    }

    /// Anteil der getippten Wörter, die im Treffer vorkommen.
    private nonisolated static func fit(_ p: FoundPlace, _ q: String) -> Double {
        let hay = " " + flat([p.name, p.street, p.zip, p.city].joined(separator: " "))
        let words = flat(q).split(separator: " ")
        guard !words.isEmpty else { return 0 }
        let sum = words.reduce(0.0) { n, w in n + (hay.contains(" " + w) ? 1 : (w.count > 3 && hay.contains(w) ? 0.6 : 0)) }
        return sum / Double(words.count)
    }
}

/// Die Treffer unter dem Feld: oben der Name, darunter die Adresse.
struct FoundPlaces: View {
    @ObservedObject var finder: AddressFinder
    let pick: (FoundPlace) -> Void

    var body: some View {
        if !finder.hits.isEmpty {
            VStack(spacing: 0) {
                ForEach(finder.hits) { p in
                    Button { Haptics.select(); pick(p) } label: { row(p) }
                        .buttonStyle(PressStyle())
                }
            }
            .padding(.vertical, 8)
            .cardGround().environment(\.onCard, true)
            .transition(.opacity)
        } else if finder.busy {
            HStack(spacing: 10) { ProgressView(); Text(T("Sucht Adressen und Firmen")).font(Typo.body).foregroundStyle(Palette.soft) }
                .padding(.horizontal, 22).padding(.vertical, 12).transition(.opacity)
        } else if finder.empty {
            Text(T("Nichts gefunden. Du kannst die Adresse auch selbst eintragen."))
                .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 22).padding(.vertical, 10).transition(.opacity)
        }
    }

    private func row(_ p: FoundPlace) -> some View {
        HStack(spacing: 14) {
            Image(systemName: p.name.isEmpty ? "mappin" : "building.2.fill").font(.mark(16, .bold)).foregroundStyle(Palette.ink)
                .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(p.name.isEmpty ? (p.street.isEmpty ? p.town : p.street) : p.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                let sub = p.name.isEmpty ? (p.street.isEmpty ? "" : p.town) : p.line
                if !sub.isEmpty { Text(sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 18).frame(minHeight: 60).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
