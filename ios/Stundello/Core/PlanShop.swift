import SafariServices
import StoreKit
import SwiftUI

/// Tarif buchen, überall über diese eine Stelle: im Tarif-Blatt und in Nellos Chat (Stefan, 31.12.2026, 12:04: „dass man die dort im
/// Chat gleich buchen könnte, so über den App Store, da eine Logik dahinter einbauen").
///
/// Drei Wege:
/// 0. **Frei zum Testen.** Steht auf dem Server der Schalter `TARIF_TEST_FREI` (src/lib/tarif-test.ts), meldet er `testFrei`. Dann
///    wechselt die Inhaberin direkt im Tarif-Blatt, ohne Preis und ohne Kasse. Der Schalter ist ab Werk aus.
/// 1. **App Store.** Gibt es das passende Produkt in App Store Connect, kauft die App mit StoreKit. Apple unterschreibt den Kauf, der
///    Server prüft die Unterschrift und schaltet die ganze Firma frei (`POST api/company/appstore`). Erst dann gilt der Kauf als erledigt.
/// 2. **Browser.** Ohne Produkt öffnet sich wie bisher die Bezahlseite von Stripe, aber nur wo das erlaubt ist (`AppConfig.planBooking`).
///
/// Welche Größen und Preise es im App Store gibt, legt Stefan dort an: docs/app-store-tarife.md.
@MainActor
final class PlanShop: ObservableObject {
    static let shared = PlanShop()

    struct Offer: Decodable {
        struct Prices: Decodable { var team: Double?; var ultra: Double? }
        struct Size: Decodable { var id: String; var bis: Int? }
        struct Pair: Decodable { var team: Size?; var ultra: Size? }
        struct Running: Decodable { var produkt: String?; var bis: Int?; var ende: String? }
        struct Shelf: Decodable { var token: String?; var month: Pair?; var year: Pair?; var aktiv: Running? }
        struct Contract: Decodable { var status: String?; var interval: String? }
        var tarif: String?
        var mitarbeiter: Int?
        var buchbar: Bool?
        var preise: Prices?
        /// Läuft schon ein Abo über Stripe, wird dort umgestellt. Sonst zahlte die Firma doppelt.
        var abo: Contract?
        var appstore: Shelf?
        /// Der Server lässt gerade jede Inhaberin ohne Zahlung wechseln (Schalter zum Testen).
        var testFrei: Bool?
    }
    enum Way { case free, store, browser, soon }
    enum Outcome { case booked, browser(URL), waiting, cancelled, failed(String) }
    private struct Answer: Decodable { var url: String?; var tarif: String?; var unchanged: Bool? }

    @Published private(set) var offer: Offer?
    @Published private(set) var products: [String: Product] = [:]
    @Published private(set) var busy = false
    private var watcher: Task<Void, Never>?

    var people: Int { max(1, offer?.mitarbeiter ?? 1) }
    /// Läuft der Tarif über den App Store, wird er auch dort geändert und gekündigt.
    var inStore: Bool { offer?.appstore?.aktiv != nil }

    /// Frei zum Testen: wechseln ohne Preis und ohne Kasse.
    var testFree: Bool { offer?.testFrei == true }

    /// Darf hier überhaupt etwas angeboten werden? Im App Store nur, wenn es dort auch zu kaufen ist, oder solange der Test läuft.
    var sells: Bool { AppConfig.planBooking || !products.isEmpty || testFree }

    /// „Tarif verwalten" auf der Website: die Tarife der Web-App, geöffnet im Fenster des Systems (`WebWindow`).
    static var manageURL: URL? {
        var parts = URLComponents(url: AppConfig.baseURL.appendingPathComponent("app"), resolvingAgainstBaseURL: false)
        parts?.queryItems = [URLQueryItem(name: "tarif", value: "verwalten")]
        return parts?.url
    }

    func size(_ tarif: String, yearly: Bool) -> Offer.Size? {
        let pair = yearly ? offer?.appstore?.year : offer?.appstore?.month
        return tarif == "ultra" ? pair?.ultra : pair?.team
    }
    func product(_ tarif: String, yearly: Bool) -> Product? { size(tarif, yearly: yearly).flatMap { products[$0.id] } }

    func way(_ tarif: String, yearly: Bool) -> Way {
        if testFree { return .free }
        if offer?.abo == nil, product(tarif, yearly: yearly) != nil { return .store }
        return AppConfig.planBooking && offer?.buchbar != false && !inStore ? .browser : .soon
    }

    @discardableResult func load(_ state: AppState) async throws -> Offer {
        let o: Offer = try await state.api.get("api/company/tarif")
        offer = o
        let ids = [o.appstore?.month?.team, o.appstore?.month?.ultra, o.appstore?.year?.team, o.appstore?.year?.ultra].compactMap { $0?.id }
        if !ids.isEmpty, let found = try? await Product.products(for: ids) { products = Dictionary(uniqueKeysWithValues: found.map { ($0.id, $0) }) }
        return o
    }

    /// In Bauten für den App Store weiß die App erst nach einem Blick ins Regal, ob es etwas zu kaufen gibt.
    func prepare(_ state: AppState) async {
        guard !AppConfig.planBooking, offer == nil, state.company?.isOwner == true, state.lens == .admin else { return }
        _ = try? await load(state)
    }

    func buy(_ tarif: String, yearly: Bool, state: AppState) async -> Outcome {
        guard !busy else { return .cancelled }
        busy = true
        defer { busy = false }
        let oops = T("Hat nicht geklappt. Tippe noch einmal.")
        switch way(tarif, yearly: yearly) {
        case .soon: return .failed(T("Buchen geht bald"))
        case .store:
            guard let p = product(tarif, yearly: yearly), let token = offer?.appstore?.token.flatMap(UUID.init(uuidString:)) else { return .failed(oops) }
            do {
                switch try await p.purchase(options: [.appAccountToken(token)]) {
                case .success(let proof):
                    if await deliver(proof, state) { return .booked }
                    // Bezahlt ist bezahlt: der Beleg liegt bei Apple und geht beim nächsten Öffnen noch einmal zum Server.
                    return .failed(T("Bezahlt. Die Freischaltung kommt gleich, öffne die App noch einmal."))
                case .pending: return .waiting
                case .userCancelled: return .cancelled
                @unknown default: return .cancelled
                }
            } catch { return .failed(oops) }
        case .browser, .free:
            do {
                let r: Answer = try await state.api.request("PATCH", "api/company/tarif", body: ["tarif": tarif, "interval": yearly ? "year" : "month"])
                if let u = r.url.flatMap({ URL(string: $0) }) { return .browser(u) }
                // Ohne Bezahlseite sofort umgestellt (laufendes Abo, Beispiel-Firma, freigegebene Adressen).
                await state.refreshCompany()
                return .booked
            } catch {
                let text = state.handle(error)
                return .failed(text.isEmpty ? oops : text)
            }
        }
    }

    /// Beleg zum Server. Erst wenn er ihn angenommen hat, ist der Kauf für Apple erledigt; sonst kommt er wieder.
    private func deliver(_ proof: VerificationResult<StoreKit.Transaction>, _ state: AppState) async -> Bool {
        guard case .verified(let t) = proof, t.productID.hasPrefix("de.stundello.") else { return false }
        guard (try? await state.api.request("POST", "api/company/appstore", body: ["beleg": proof.jwsRepresentation]) as Answer) != nil else { return false }
        await t.finish()
        UserDefaults.standard.set("\(t.id)", forKey: Self.sentKey)
        await state.refreshCompany()
        return true
    }
    private static let sentKey = "schifta.kauf.gemeldet"

    /// Verlängert, auf einem anderen Gerät gekauft oder erst später bestätigt: Apple meldet es hier, ohne dass die App nachfragt.
    func watch(_ state: AppState) {
        guard watcher == nil else { return }
        watcher = Task { [weak self, weak state] in
            for await r in StoreKit.Transaction.currentEntitlements {
                guard let self, let state, case .verified(let t) = r else { continue }
                if UserDefaults.standard.string(forKey: Self.sentKey) != "\(t.id)" { _ = await self.deliver(r, state) }
            }
            for await r in StoreKit.Transaction.updates {
                guard let self, let state else { return }
                _ = await self.deliver(r, state)
            }
        }
    }
}

/// Eine Seite von Stundello im Fenster des Systems (Safari in der App), ohne die App zu verlassen. Für „Tarif verwalten": dort meldet
/// man sich an und stuft hoch; bezahlt wird nie in der App selbst.
struct WebWindow: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let page = SFSafariViewController(url: url)
        page.dismissButtonStyle = .close
        return page
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
