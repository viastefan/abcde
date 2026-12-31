import StoreKit
import SwiftUI

/// Nello kann es, der Tarif noch nicht: dann stehen die Tarife gleich im Chat, farbig, und sind dort buchbar (Stefan, 31.12.2026, 12:04).
/// Nach dem Buchen macht Nello mit dem Wunsch weiter, ohne dass man ihn noch einmal schreibt.
struct PlanChatCards: View {
    let need: String
    var booked: (String) -> Void

    @EnvironmentObject private var state: AppState
    @Environment(\.scenePhase) private var phase
    @ObservedObject private var shop = PlanShop.shared
    @State private var pick = ""
    @State private var yearly = 0
    @State private var problem: String?
    /// Im Browser zum Bezahlen: beim Zurückkommen neu nachsehen.
    @State private var away = false

    private var current: String { state.company?.company?.tarif ?? shop.offer?.tarif ?? "free" }
    private var shown: [String] { current == "team" || need == "ultra" ? ["ultra"] : ["team", "ultra"] }
    private var chosen: String { shown.contains(pick) ? pick : shown[0] }
    private var way: PlanShop.Way { shop.way(chosen, yearly: yearly == 1) }

    var body: some View {
        VStack(spacing: 12) {
            // Nur so hoch wie der Inhalt: im Sprech-Fenster zogen sich die Karten sonst über den ganzen Bildschirm.
            HStack(spacing: 10) { ForEach(shown, id: \.self) { card($0) } }.fixedSize(horizontal: false, vertical: true)
            SegmentBar(titles: [T("Monatlich"), T("Jährlich")], at: $yearly)
            if let problem {
                Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
            BigButton(title: way == .soon ? T("Buchen geht bald") : T("%@ buchen", TarifTag.word(chosen)), busy: shop.busy, go: buy)
                .disabled(shop.offer == nil || way == .soon || shop.busy)
            PlanFine(tarif: chosen, yearly: yearly == 1)
        }
        .task { if shop.offer == nil { do { try await shop.load(state) } catch { problem = state.handle(error) } } }
        .onChange(of: phase) { _, now in if now == .active, away { away = false; Task { await back() } } }
        .animation(.snappy(duration: 0.3), value: yearly)
        .accessibilityElement(children: .contain)
    }

    private func card(_ id: String) -> some View {
        let on = chosen == id, alone = shown.count == 1
        return Button { Haptics.select(); withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) { pick = id } } label: {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) {
                    Text(TarifTag.word(id)).font(.pt(21, .heavy)).tracking(-0.5)
                    Spacer(minLength: 0)
                    if !alone { Circle().strokeBorder(.white.opacity(on ? 1 : 0.55), lineWidth: on ? 6 : 2).frame(width: 20, height: 20) }
                }
                Text(id == "ultra" ? T("Nello plant ganze Wochen") : T("Nello legt Einsätze und Aufgaben an"))
                    .font(.pt(15, .medium)).opacity(0.94).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).padding(.top, 5)
                Spacer(minLength: 16)
                PlanSum(tarif: id, yearly: yearly == 1, size: 29)
            }
            .foregroundStyle(.white)
            .padding(16).frame(maxWidth: .infinity, minHeight: alone ? 140 : 172, alignment: .topLeading)
            .background { PlanGround(tarif: id) }
            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
            .scaleEffect(on ? 1 : 0.95)
            .shadow(color: Palette.startKey.opacity(on ? 0.2 : 0), radius: 14, y: 7)
            .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func buy() {
        problem = nil; Haptics.tap()
        Task {
            switch await shop.buy(chosen, yearly: yearly == 1, state: state) {
            case .booked: done()
            case .browser(let u): away = true; LeaveApp.ask(u, hostOnly: true)
            case .waiting: withAnimation(.schifta) { problem = nil }; state.notice = T("Wartet auf Freigabe. Sobald sie da ist, geht es los.")
            case .cancelled: break
            case .failed(let text): withAnimation(.schifta) { problem = text }; Haptics.notify(.error)
            }
        }
    }

    private func back() async {
        await state.refreshCompany()
        if current != "free", current == chosen { done() }
    }
    private func done() { Haptics.notify(.success); booked(current == "free" ? chosen : current) }
}

/// Preis eines Tarifs: was der App Store verlangt, steht genau so da wie dort. Sonst der Preis für die eigene Teamgröße.
struct PlanSum: View {
    let tarif: String
    let yearly: Bool
    var size: CGFloat = 36
    /// Zahl am Regler; ohne sie gilt die echte Teamgröße.
    var people: Int? = nil
    /// Zeitraum neben dem Preis statt darunter.
    var beside = false
    @ObservedObject private var shop = PlanShop.shared

    static func month(_ tarif: String, _ n: Int) -> Double {
        let shop = PlanShop.shared
        if n == shop.people, let p = tarif == "ultra" ? shop.offer?.preise?.ultra : shop.offer?.preise?.team, p > 0 { return p }
        return PlanPrice.month(tarif, n)
    }

    var body: some View {
        let n = people ?? shop.people, m = Self.month(tarif, n), whole = yearly ? PlanPrice.year(m) : m
        let store = people == nil || people == shop.people ? shop.way(tarif, yearly: yearly) == .store ? shop.product(tarif, yearly: yearly)?.displayPrice : nil : nil
        let lay = beside ? AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 7)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 1))
        lay {
            Text(store ?? PlanPrice.euro(whole)).font(.fixed(size, .heavy)).tracking(-1.1).monospacedDigit().contentTransition(.numericText(value: whole))
            Text(yearly ? T("im Jahr") : T("im Monat")).font(.pt(beside ? 17 : 15, .medium)).opacity(0.88)
        }
        .lineLimit(1).minimumScaleFactor(0.7)
        .animation(.snappy(duration: 0.3), value: whole)
    }
}

/// Das Kleingedruckte, das zum gewählten Weg gehört. Beim App Store verlangt Apple Zeitraum, Kündigung, AGB und Datenschutz an dieser Stelle.
struct PlanFine: View {
    let tarif: String
    let yearly: Bool
    @ObservedObject private var shop = PlanShop.shared

    var body: some View {
        VStack(spacing: 6) {
            if yearly { Text(T("Jährlich sind zwei Monate gratis.")) }
            if shop.way(tarif, yearly: yearly) == .store {
                Text(T("Für bis zu %d Mitarbeitende. Verlängert sich von selbst, kündbar jederzeit in deinen Abos.", shop.size(tarif, yearly: yearly)?.bis ?? shop.people))
                HStack(spacing: 18) {
                    Link(T("AGB"), destination: AppConfig.termsURL)
                    Link(T("Datenschutz"), destination: AppConfig.privacyURL)
                }
                .font(.pt(14, .semibold)).tint(Palette.ink)
            } else {
                Text(T("Ohne Umsatzsteuer. Der Tarif gilt für dein ganzes Team."))
            }
        }
        .font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity)
    }
}

/// Tür zum Tarif, wo eine Funktion erst ab Plus geht: ein ruhiger Knopf, der das Tarif-Blatt öffnet. Nur für die Inhaberin, sonst unsichtbar.
struct PlanDoor: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var shop = PlanShop.shared
    @State private var open = false
    static func allowed(_ state: AppState) -> Bool { state.company?.isOwner == true && state.lens == .admin && PlanShop.shared.sells }

    var body: some View {
        Group {
            if Self.allowed(state) {
                QuietButton(title: T("Tarif ansehen")) { Haptics.tap(); open = true }
                    .sheet(isPresented: $open, onDismiss: { Task { await state.refreshCompany() } }) { PlanBookSheet().presentationDetents(Metrics.tall).schiftaSheet() }
            }
        }
        .task { await shop.prepare(state) }
    }
}
