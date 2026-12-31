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
    @State private var busy = false
    @State private var problem: String?
    /// Die Bezahlseite ist offen: beim Zurückkommen neu nachsehen.
    @State private var away = false
    @State private var cheer = 0

    private var current: String { offer?.tarif ?? state.company?.company?.tarif ?? "free" }
    private var people: Int { offer?.mitarbeiter ?? 0 }

    private func month(_ id: String) -> Double { (id == "ultra" ? offer?.preise?.ultra : offer?.preise?.team) ?? 0 }
    /// Jährlich: zwölf Monate nutzen, zehn bezahlen (lib/tarif.ts).
    private func price(_ id: String) -> String {
        let m = month(id)
        return yearly == 1 ? T("%@ im Jahr", Fmt.euro(m * 10)) : T("%@ im Monat", Fmt.euro(m))
    }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                HStack(alignment: .center, spacing: 12) {
                    NelloFigure(size: 76, cheer: cheer)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(T("Tarif")).sheetTitle()
                        Text(current == "free" ? T("Deine Firma nutzt Free") : T("Deine Firma nutzt %@", TarifTag.word(current)))
                            .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
                SegmentBar(titles: [T("Monatlich"), T("Jährlich")], at: $yearly)
                VStack(spacing: 8) {
                    tier("team", T("Dienstplan, Aufgaben, Stundenzettel, Chat"))
                    tier("ultra", T("Dazu Nello und die Verbindung zu anderen KIs"))
                }
                if people > 0 {
                    Text((people == 1 ? T("Preis für 1 Mitarbeitenden, ohne Umsatzsteuer.") : T("Preis für %d Mitarbeitende, ohne Umsatzsteuer.", people))
                         + (yearly == 1 ? " " + T("Bei jährlicher Zahlung sind zwei Monate gratis.") : ""))
                        .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                if let problem {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 20)
        } foot: {
            BigButton(title: pick == current ? T("Das ist dein Tarif") : T("Im Browser buchen"), busy: busy, go: book)
                .disabled(offer == nil || offer?.buchbar == false || pick == current || busy)
            Text(T("Bezahlt wird im Browser. Danach gilt der Tarif für dein ganzes Team."))
                .font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        }
        .pageBackground()
        .task { await load() }
        .onChange(of: phase) { _, now in if now == .active, away { away = false; Task { await back() } } }
    }

    private func tier(_ id: String, _ line: String) -> some View {
        let on = pick == id, mine = current == id
        return Button { Haptics.select(); withAnimation(.schifta) { pick = id } } label: {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 8) {
                        Text(TarifTag.word(id)).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                        if mine { Text(T("Aktiv")).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 9).frame(height: 24).background(Palette.surface, in: Capsule()) }
                    }
                    Text(line).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Text(offer == nil ? " " : price(id)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).contentTransition(.numericText()).padding(.top, 4)
                }
                Spacer(minLength: 4)
                // Gewählt: voller Punkt. Kein Haken.
                Circle().strokeBorder(on ? Palette.calm : Palette.ink.opacity(0.22), lineWidth: on ? 7 : 2).frame(width: 22, height: 22)
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background {
                if on { RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Palette.picked) } else { Color.clear.cardGround(24) }
            }
            .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func load() async {
        do {
            let o: Offer = try await state.api.get("api/company/tarif")
            withAnimation(.schifta) { offer = o }
            if o.tarif == "team" { pick = "ultra" }
            if o.buchbar == false { problem = T("Das Buchen wird gerade eingerichtet. Bald geht es hier.") }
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
            cheer += 1
            state.notice = T("%@ ist gebucht. Dein ganzes Team ist dabei.", TarifTag.word(current))
        }
    }
}
