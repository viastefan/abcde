import SwiftUI

// MARK: - Standort im Einsatz (`GET /api/admin/live`, Web: LiveWhere.tsx)
// Stefan, 22.12.2026: Die Leitung sieht je laufender Schicht, ob die Person am Objekt ist. Wer daheim startet oder
// das Objekt verlässt, fällt hier auf. Live gibt es nur mit der Vereinbarung von beiden Seiten: die Leitung gibt
// frei, die Person stimmt in ihrer App zu. Fehlt etwas, steht hier, was.
// 31.12.2026: kein eigener Abschnitt mehr. Vorher standen dieselben Leute zweimal untereinander, einmal hier und einmal unter
// „Im Einsatz". Jetzt trägt die Karte der Person ihren Standort selbst.

@MainActor
final class LiveWhereModel: ObservableObject {
    struct Site: Decodable, Equatable { var name: String?; var distanceM: Double?; var within: Bool? }
    struct Pos: Decodable, Equatable { var at: String?; var distanceM: Double?; var within: Bool?; var awaySince: String? }
    struct Row: Decodable, Equatable {
        var email: String
        var status: String
        var site: Site?
        var livePos: Pos?
        var liveWhy: String?
    }
    private struct R: Decodable { var live: LossyList<Row>? }
    private struct Ok: Decodable {}

    @Published private(set) var rows: [String: Row] = [:]
    /// Eben bestätigt: gilt sofort, der Server zieht nach.
    @Published private(set) var allowed: Set<String> = []

    func row(_ email: String) -> Row? { rows[email.lowercased()] }

    func load(_ state: AppState) async {
        guard let r: R = try? await state.api.get("api/admin/live") else { return }
        var next: [String: Row] = [:]
        for x in r.live?.items ?? [] { next[x.email.lowercased()] = x }
        if next != rows { withAnimation(.schifta) { rows = next } }
    }
    func clear() { if !rows.isEmpty { rows = [:] } }

    func allow(_ email: String, _ state: AppState) {
        guard !allowed.contains(email) else { return }
        withAnimation(.schifta) { _ = allowed.insert(email) }
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/location-consent", body: ["action": "decide", "approve": true, "email": email])
                Haptics.notify(.success)
            } catch {
                withAnimation(.schifta) { _ = allowed.remove(email) }
                state.notice = state.handle(error)
            }
        }
    }
}

/// Der Standort einer laufenden Schicht, unten in der Karte der Person: „Am Objekt", „Nicht am Objekt" mit Entfernung, oder warum es
/// keinen Live-Standort gibt.
struct LiveWhereLine: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject var model: LiveWhereModel
    let email: String

    var body: some View {
        if let e = model.row(email) { content(e) }
    }

    @ViewBuilder private func content(_ e: LiveWhereModel.Row) -> some View {
        let p = e.livePos
        let away = p != nil && p?.within == false && e.status == "running"
        let why: String? = p != nil ? nil : (model.allowed.contains(e.email) && e.liveWhy == "asked" ? "optin" : e.liveWhy)
        let farStart = p == nil && e.site?.within == false
        if away || farStart || p != nil || why != nil {
            VStack(alignment: .leading, spacing: 10) {
                if away {
                    note(T("Nicht am Objekt"), T("%@ entfernt", far(p?.distanceM)) + (p?.awaySince != nil ? ", " + T("seit %@ Uhr", Fmt.time(iso: p?.awaySince)) : ""))
                } else if farStart {
                    note(T("Start nicht am Objekt"), T("%@ entfernt", far(e.site?.distanceM)))
                } else if p != nil {
                    StateTag(text: p?.within == true ? T("Am Objekt") : T("Live an"), tone: .green)
                }
                if let why {
                    Text(reason(why)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    if why == "asked" {
                        Button { Haptics.tap(); model.allow(e.email, state) } label: {
                            Text(T("Bestätigen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 44).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func far(_ m: Double?) -> String {
        let v = m ?? 0
        if v >= 1000 { return String(format: "%.1f km", v / 1000).replacingOccurrences(of: ".", with: Locale.current.decimalSeparator ?? ",") }
        return "\(Int(v.rounded())) m"
    }

    /// Hinweis in leichtem Rot, wie alle Fehlermeldungen.
    private func note(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.pt(15, .semibold))
            Text(text).font(.pt(14, .medium)).opacity(0.9)
        }
        .foregroundStyle(Palette.danger)
        .padding(.horizontal, 14).padding(.vertical, 9)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func reason(_ why: String) -> String {
        switch why {
        case "consent": return T("Kein Live-Standort. Die Person kann in ihrer App darum bitten.")
        case "asked": return T("Bittet um den Live-Standort für die Schicht.")
        case "optin": return T("Freigegeben. Zustimmung in der App fehlt noch.")
        case "hidden": return T("Die Person zeigt ihren Standort niemandem.")
        default: return T("Seit über 5 Minuten kein Signal.")
        }
    }
}
