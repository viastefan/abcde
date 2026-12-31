import SwiftUI

/// Tarif buchen aus der App heraus (Stefan, 31.12.2026, 05:00: „über Stripe über die Website … geht das dann mit der App auch?
/// Können wir das billiger machen? Bau das mal so ein").
///
/// So läuft es: Die Inhaberin sieht hier Plus und Ultra mit dem Preis für ihre Teamgröße (`GET api/company/tarif`), wählt monatlich
/// oder jährlich und tippt „Im Browser buchen". Der Server legt die Bezahlseite bei Stripe an (`PATCH api/company/tarif`), die App
/// öffnet sie im Browser. Nach der Zahlung schaltet der Server die ganze Firma frei; die App liest den neuen Stand, sobald sie wieder
/// vorn ist. Bezahlt wird nie in der App selbst.
///
/// Nur sichtbar, wenn `AppConfig.planBooking` es erlaubt (ios/STORE.md, Abschnitt Tarif): ein Verweis zum Kauf im Web braucht in der
/// EU Apples Bedingungen für solche Verweise, sonst lehnt die Prüfung die App ab.
struct PlanBookCard: View {
    @EnvironmentObject private var state: AppState
    @State private var open = false

    private var plan: String { state.company?.company?.tarif ?? "free" }
    private var show: Bool { AppConfig.planBooking && state.company?.isOwner == true && state.lens == .admin }

    var body: some View {
        if show {
            Card(rows: true) {
                Button { Haptics.tap(); open = true } label: {
                    RowLabel(symbol: "sparkles", title: T("Tarif"), value: TarifTag.word(plan), showsChevron: true).padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
            }
            .sheet(isPresented: $open, onDismiss: { Task { await state.refreshCompany() } }) {
                PlanBookSheet().presentationDetents(Metrics.tall).schiftaSheet()
            }
        }
    }
}

struct PlanBookSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase

    private struct Offer: Decodable {
        struct Prices: Decodable { var team: Double?; var ultra: Double? }
        var tarif: String?
        var mitarbeiter: Int?
        var buchbar: Bool?
        var preise: Prices?
    }
    private struct Answer: Decodable { var url: String?; var tarif: String?; var unchanged: Bool? }

    @State private var offer: Offer?
    @State private var pick = "team"
    @State private var yearly = 0
    /// Mitarbeitende am Regler. Am Anfang die echte Zahl der Firma.
    @State private var people = 1.0
    @State private var busy = false
    @State private var problem: String?
    /// Die Bezahlseite ist offen: beim Zurückkommen neu nachsehen.
    @State private var away = false

    private var current: String { offer?.tarif ?? state.company?.company?.tarif ?? "free" }
    private var real: Int { offer?.mitarbeiter ?? 0 }
    private var count: Int { Int(people.rounded()) }
    private var soon: Bool { offer?.buchbar == false }

    /// Für die echte Teamgröße gilt der Preis vom Server, beim Schieben rechnet die App mit denselben Zahlen.
    private func month(_ id: String) -> Double {
        if count == max(1, real), let p = id == "ultra" ? offer?.preise?.ultra : offer?.preise?.team, p > 0 { return p }
        return PlanPrice.month(id, count)
    }
    private func total(_ id: String) -> Double { yearly == 1 ? PlanPrice.year(month(id)) : month(id) }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Tarif")).sheetTitle()
                    Text(current == "free" ? T("Deine Firma nutzt Free") : T("Deine Firma nutzt %@", TarifTag.word(current))).font(Typo.body).foregroundStyle(Palette.soft)
                }
                SegmentBar(titles: [T("Monatlich"), T("Jährlich")], at: $yearly)
                VStack(spacing: 10) {
                    tier("team", T("Dienstplan, Aufgaben, Stundenzettel, Chat"))
                    tier("ultra", T("Dazu Nello und die Verbindung zu anderen KIs"))
                }
                slider
                if let problem {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 20)
        } foot: {
            BigButton(title: pick == current ? T("Das ist dein Tarif") : soon ? T("Buchen geht bald") : T("%@ im Browser buchen", TarifTag.word(pick)), busy: busy, go: book)
                .disabled(offer == nil || soon || pick == current || busy)
            Text(T("Ohne Umsatzsteuer. Der Tarif gilt für dein ganzes Team."))
                .font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        }
        .pageBackground()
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
        let on = pick == id, mine = current == id, whole = total(id), m = month(id)
        return Button { Haptics.select(); withAnimation(.spring(response: 0.42, dampingFraction: 0.8)) { pick = id } } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    Text(TarifTag.word(id)).font(.pt(22, .heavy)).tracking(-0.5)
                    if mine { pill(T("Aktiv")) }
                    Spacer(minLength: 0)
                    // Gewählt: voller weißer Punkt, sonst nur der Ring.
                    Circle().strokeBorder(.white.opacity(on ? 1 : 0.55), lineWidth: on ? 7 : 2).frame(width: 22, height: 22)
                }
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                        Text(PlanPrice.euro(whole)).font(.fixed(36, .heavy)).tracking(-1.3).monospacedDigit().contentTransition(.numericText(value: whole))
                        Text(yearly == 1 ? T("im Jahr") : T("im Monat")).font(.pt(17, .medium)).opacity(0.86)
                    }
                    Text(yearly == 1 ? T("%@ im Monat, du sparst %@", PlanPrice.euro((whole / 12 * 100).rounded() / 100), PlanPrice.euro(m * 2))
                                     : T("%@ je Person", PlanPrice.euro((m / Double(max(1, count)) * 100).rounded() / 100)))
                        .font(.pt(15, .medium)).opacity(0.86).contentTransition(.numericText()).fixedSize(horizontal: false, vertical: true)
                }
                .lineLimit(1).minimumScaleFactor(0.8)
                Text(line).font(.pt(15, .medium)).opacity(0.92).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(.white)
            .padding(18).frame(maxWidth: .infinity, alignment: .leading)
            .background { PlanGround(tarif: id) }
            .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
            // Beide behalten ihre volle Farbe: verblasst war Weiß auf Ultra nicht mehr zu lesen.
            .scaleEffect(on ? 1 : 0.965)
            .shadow(color: Palette.startKey.opacity(on ? 0.22 : 0), radius: 16, y: 8)
            .contentShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
        .animation(.snappy(duration: 0.3), value: whole)
    }
    private func pill(_ t: String) -> some View {
        Text(t).font(.pt(14, .semibold)).padding(.horizontal, 9).frame(height: 24).background(.white.opacity(0.22), in: Capsule())
    }

    private func load() async {
        do {
            let o: Offer = try await state.api.get("api/company/tarif")
            let first = offer == nil
            withAnimation(.schifta) { offer = o; if first { people = Double(min(100, max(1, o.mitarbeiter ?? 1))) } }
            if o.tarif == "team" { pick = "ultra" }
        } catch {
            let text = state.handle(error)
            problem = text.isEmpty ? T("Hat nicht geklappt. Tippe noch einmal.") : text
        }
    }

    private func book() {
        guard !busy else { return }
        busy = true; problem = nil
        Haptics.tap()
        Task {
            defer { busy = false }
            do {
                let r: Answer = try await state.api.request("PATCH", "api/company/tarif", body: ["tarif": pick, "interval": yearly == 1 ? "year" : "month"])
                if let u = r.url.flatMap({ URL(string: $0) }) {
                    away = true
                    LeaveApp.ask(u, hostOnly: true)
                } else {
                    // Ohne Bezahlseite sofort umgestellt (Beispiel-Firma, freigegebene Adressen).
                    await back()
                }
            } catch {
                let text = state.handle(error)
                withAnimation(.schifta) { problem = text.isEmpty ? T("Hat nicht geklappt. Tippe noch einmal.") : text }
                Haptics.notify(.error)
            }
        }
    }

    /// Zurück aus dem Browser: Stand neu lesen. Hat sich der Tarif geändert, freut sich Nello.
    private func back() async {
        let before = current
        await state.refreshCompany()
        await load()
        if current != before, current != "free" {
            Haptics.notify(.success)
            state.notice = T("%@ ist gebucht. Dein ganzes Team ist dabei.", TarifTag.word(current))
        }
    }
}
