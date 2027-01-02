import StoreKit
import SwiftUI

/// Tarif buchen aus der App heraus (Stefan, 31.12.2026, 05:00: „über Stripe über die Website … geht das dann mit der App auch?
/// Können wir das billiger machen? Bau das mal so ein").
///
/// So läuft es: Die Inhaberin sieht hier Plus und Ultra mit dem Preis für ihre Teamgröße (`GET api/company/tarif`), wählt monatlich
/// oder jährlich und tippt „Im Browser buchen". Der Server legt die Bezahlseite bei Stripe an (`PATCH api/company/tarif`), die App
/// öffnet sie im Browser. Gibt es den Tarif im App Store, kauft man gleich in der App (`Core/PlanShop.swift`). Nach der Zahlung schaltet der Server die ganze Firma frei; die App liest den neuen Stand, sobald sie wieder
/// vorn ist. Bezahlt wird nie in der App selbst.
///
/// Preise, Kauf und der Weg zur Website stehen nur da, wenn `AppConfig.planBooking` es erlaubt (ios/STORE.md, Abschnitt Tarif): ein
/// Verweis zum Kauf im Web braucht in der EU Apples Bedingungen für solche Verweise, sonst lehnt die Prüfung die App ab.
///
/// 02.01.2027 („Wo stufe ich in der App meinen Vertrag hoch?", „Tarif verwalten mit nativem Fenster zur Website"): Die Zeile heißt
/// „Tarif verwalten" und steht für die Inhaberin immer da. Das Blatt zeigt den Tarif mit Nello (je Tarif anders, `PlanNello`), und je
/// nach Lage: die freie Wahl zum Testen (Schalter am Server, `PlanShop.testFree`), das Buchen wie bisher, oder im Bau für den App Store
/// ohne Produkte nur den Stand, ohne Preis und ohne Verweis.
struct PlanBookCard: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var shop = PlanShop.shared
    @State private var open = false

    private var plan: String { state.company?.company?.tarif ?? "free" }
    private var show: Bool { state.company?.isOwner == true && state.lens == .admin }

    var body: some View {
        Group { if show {
            Card(rows: true) {
                Button { Haptics.tap(); open = true } label: {
                    // Rechts das kleine Zeichen des Tarifs: Raute, bei Plus blau, bei Ultra im Verlauf (kein Stern, kein Funkeln).
                    HStack(spacing: 8) {
                        RowLabel(symbol: "creditcard", title: T("Tarif verwalten"), value: TarifTag.word(plan), showsChevron: true)
                        PlanGem(tarif: plan)
                    }
                    .padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
            }
            .sheet(isPresented: $open, onDismiss: { Task { await state.refreshCompany() } }) {
                PlanBookSheet().fittedSheet()
            }
        } }
        .task { await shop.prepare(state) }
    }
}

struct PlanBookSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase

    @ObservedObject private var shop = PlanShop.shared
    @State private var pick = "team"
    @State private var yearly = 0
    /// Mitarbeitende am Regler. Am Anfang die echte Zahl der Firma.
    @State private var people = 1.0
    @State private var problem: String?
    /// Die Bezahlseite ist offen: beim Zurückkommen neu nachsehen.
    @State private var away = false
    /// Erst nach dem ersten Tipp auf einen Tarif zeigt Nello den gewählten, vorher den, der gerade gilt.
    @State private var touched = false
    /// „Auf der Website verwalten": die Tarife der Web-App im Fenster des Systems.
    @State private var web = false

    private var current: String { state.company?.company?.tarif ?? shop.offer?.tarif ?? "free" }
    private var real: Int { shop.offer?.mitarbeiter ?? 0 }
    private var count: Int { Int(people.rounded()) }
    private var way: PlanShop.Way { shop.way(pick, yearly: yearly == 1) }
    /// Frei zum Testen (Schalter am Server): wählen ohne Preis und ohne Kasse.
    private var testFree: Bool { shop.testFree }
    /// Gibt es hier etwas zu buchen oder zu wechseln? Sonst zeigt das Blatt nur den Stand.
    private var sells: Bool { shop.sells }
    private var bookTitle: String {
        if pick == current { return T("Das ist dein Tarif") }
        switch way {
        case .free: return T("Zu %@ wechseln", TarifTag.word(pick))
        case .soon: return T("Buchen geht bald")
        case .store: return T("%@ buchen", TarifTag.word(pick))
        case .browser: return T("%@ im Browser buchen", TarifTag.word(pick))
        }
    }

    private func month(_ id: String) -> Double { PlanSum.month(id, count) }
    private func total(_ id: String) -> Double { yearly == 1 ? PlanPrice.year(month(id)) : month(id) }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Tarif")).sheetTitle()
                    Text(current == "free" ? T("Deine Firma nutzt Free") : T("Deine Firma nutzt %@", TarifTag.word(current))).font(Typo.body).foregroundStyle(Palette.soft)
                }
                // Nello je Tarif: steht ruhig bei Free, spricht bei Plus, plant bei Ultra die Woche von selbst.
                PlanNello(tarif: touched && sells ? pick : current)
                if sells, !testFree { SegmentBar(titles: [T("Monatlich"), T("Jährlich")], at: $yearly) }
                VStack(spacing: 10) {
                    tier("team", T("Dienstplan, Aufgaben, Stundenzettel, Chat"))
                    tier("ultra", T("Dazu Nello und die Verbindung zu anderen KIs"))
                }
                if sells, !testFree { slider }
                if let problem {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 20)
        } foot: {
            if shop.inStore {
                // Läuft über den App Store: dort wird gewechselt und gekündigt.
                BigButton(title: T("Abo verwalten"), busy: false, go: { Task { await manage() } })
                Text(T("Dein Tarif läuft über den App Store. Dort wechselst und kündigst du ihn.")).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            } else if sells {
                BigButton(title: bookTitle, busy: shop.busy, go: book)
                    .disabled(shop.offer == nil || way == .soon || pick == current || shop.busy)
                if testFree {
                    Text(T("Zum Testen frei: ohne Zahlung, für dein ganzes Team.")).font(Typo.small).foregroundStyle(Palette.soft)
                        .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity)
                } else {
                    PlanFine(tarif: pick, yearly: yearly == 1)
                }
            }
            // Hochstufen und Rechnungen auf der Website, im Fenster des Systems. Nur wo ein Verweis zum Kauf erlaubt ist.
            if AppConfig.planBooking, !shop.inStore, !testFree, PlanShop.manageURL != nil {
                QuietButton(title: T("Auf der Website verwalten")) { Haptics.tap(); web = true }
            }
        }
        .pageBackground()
        .sheet(isPresented: $web, onDismiss: { Task { await back() } }) {
            if let u = PlanShop.manageURL { WebWindow(url: u).ignoresSafeArea() }
        }
        .task { await load() }
        .onChange(of: phase) { _, now in if now == .active, away { away = false; Task { await back() } } }
    }

    /// Wie viele arbeiten mit? Der Preis läuft beim Schieben mit (Stefan, 31.12.2026, 10:50: „live rechnen, mit Schieberegler").
    private var slider: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(T("Mitarbeitende")).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                Text(verbatim: "\(count)").font(.fixed(28, .heavy)).tracking(-0.8).monospacedDigit().foregroundStyle(Palette.ink).contentTransition(.numericText(value: people))
            }
            Slider(value: $people, in: 1...100, step: 1).tint(Palette.calm)
                .sensoryFeedback(.selection, trigger: count)
                .accessibilityLabel(T("Mitarbeitende")).accessibilityValue("\(count)")
            if real > 0, count != real {
                Button { withAnimation(.schifta) { people = Double(max(1, real)) } } label: {
                    Text(T("Gerade sind es %d. Bezahlt wird nach der echten Zahl.", real)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                .buttonStyle(PressStyle()).transition(.opacity)
            }
        }
        .padding(18).cardGround(26).environment(\.onCard, true)
        .animation(.snappy(duration: 0.25), value: count)
    }

    /// Plus in unserem Blau, Ultra lebendig, wie die Karten auf der Website. Die gewählte steht vorn und voll, die andere tritt zurück.
    private func tier(_ id: String, _ line: String) -> some View {
        let on = sells && pick == id, mine = current == id, whole = total(id), m = month(id)
        return Button { Haptics.select(); touched = true; withAnimation(.spring(response: 0.42, dampingFraction: 0.8)) { pick = id } } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    Text(TarifTag.word(id)).font(.pt(22, .heavy)).tracking(-0.5)
                    if mine { pill(T("Aktiv")) }
                    Spacer(minLength: 0)
                    // Gewählt: voller weißer Punkt, sonst nur der Ring. Ohne Wahl (nur der Stand) steht kein Punkt da.
                    if sells { Circle().strokeBorder(.white.opacity(on ? 1 : 0.55), lineWidth: on ? 7 : 2).frame(width: 22, height: 22) }
                }
                if testFree {
                    // Frei zum Testen: kein Preis, keine Kasse.
                    Text(T("Zum Testen frei")).font(.pt(20, .semibold)).tracking(-0.3).lineLimit(1)
                } else if sells {
                    VStack(alignment: .leading, spacing: 2) {
                        PlanSum(tarif: id, yearly: yearly == 1, people: count, beside: true)
                        Text(yearly == 1 ? T("%@ im Monat, du sparst %@", PlanPrice.euro((whole / 12 * 100).rounded() / 100), PlanPrice.euro(m * 2))
                                         : T("%@ je Person", PlanPrice.euro((m / Double(max(1, count)) * 100).rounded() / 100)))
                            .font(.pt(15, .medium)).opacity(0.86).contentTransition(.numericText()).fixedSize(horizontal: false, vertical: true)
                    }
                    .lineLimit(1).minimumScaleFactor(0.8)
                }
                Text(line).font(.pt(15, .medium)).opacity(0.92).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(.white)
            .padding(18).frame(maxWidth: .infinity, alignment: .leading)
            .background { PlanGround(tarif: id) }
            .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
            // Beide behalten ihre volle Farbe: verblasst war Weiß auf Ultra nicht mehr zu lesen.
            .scaleEffect(on || !sells ? 1 : 0.965)
            .shadow(color: Palette.startKey.opacity(on ? 0.22 : 0), radius: 16, y: 8)
            .contentShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
        // Gibt es nichts zu wählen, ist die Karte nur Anzeige.
        .buttonStyle(PressStyle()).allowsHitTesting(sells).accessibilityAddTraits(on ? .isSelected : [])
        .animation(.snappy(duration: 0.3), value: whole)
    }
    private func pill(_ t: String) -> some View {
        Text(t).font(.pt(14, .semibold)).padding(.horizontal, 9).frame(height: 24).background(.white.opacity(0.22), in: Capsule())
    }

    private func load() async {
        do {
            let first = shop.offer == nil || people == 1
            let o = try await shop.load(state)
            withAnimation(.schifta) { if first { people = Double(min(100, max(1, o.mitarbeiter ?? 1))) } }
            if current != "free" { pick = "ultra" }
        } catch {
            let text = state.handle(error)
            problem = text.isEmpty ? T("Hat nicht geklappt. Tippe noch einmal.") : text
        }
    }

    private func book() {
        problem = nil; Haptics.tap()
        let before = current
        Task {
            switch await shop.buy(pick, yearly: yearly == 1, state: state) {
            case .booked: await back(from: before)
            case .browser(let u): away = true; LeaveApp.ask(u, hostOnly: true)
            case .waiting: state.notice = T("Wartet auf Freigabe. Sobald sie da ist, geht es los.")
            case .cancelled: break
            case .failed(let text): withAnimation(.schifta) { problem = text }; Haptics.notify(.error)
            }
        }
    }

    private func manage() async {
        guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        try? await AppStore.showManageSubscriptions(in: scene)
        await back(from: current)
    }

    /// Zurück aus dem Browser: Stand neu lesen. Hat sich der Tarif geändert, freut sich Nello.
    private func back(from old: String? = nil) async {
        let before = old ?? current
        await state.refreshCompany()
        await load()
        if current != before {
            // Nello zeigt wieder den Tarif, der jetzt gilt.
            withAnimation(.schifta) { touched = false }
        }
        if current != before, current != "free" {
            Haptics.notify(.success)
            state.notice = testFree ? T("%@ gilt jetzt. Dein ganzes Team ist dabei.", TarifTag.word(current)) : T("%@ ist gebucht. Dein ganzes Team ist dabei.", TarifTag.word(current))
        }
    }
}
