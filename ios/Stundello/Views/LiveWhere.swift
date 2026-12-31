import SwiftUI

// MARK: - Standort im Einsatz (`GET /api/admin/live`, Web: LiveWhere.tsx)
// Stefan, 22.12.2026: Die Leitung sieht je laufender Schicht, ob die Person am Objekt ist. Wer daheim startet oder
// das Objekt verlässt, fällt hier auf. Live gibt es nur mit der Vereinbarung von beiden Seiten: die Leitung gibt
// frei, die Person stimmt in ihrer App zu. Fehlt etwas, steht hier, was. Steht nur da, wenn gerade jemand arbeitet.

struct LiveWhereSection: View {
    private struct R: Decodable { var live: LossyList<Row>? }
    private struct Site: Decodable, Hashable { var name: String?; var distanceM: Double?; var within: Bool? }
    private struct Pos: Decodable, Hashable { var at: String?; var distanceM: Double?; var within: Bool?; var awaySince: String? }
    private struct Row: Decodable, Identifiable, Hashable {
        var email: String
        var name: String
        var status: String
        var startAt: String?
        var label: String?
        var site: Site?
        var livePos: Pos?
        var liveWhy: String?
        var id: String { email }
    }
    private struct Ok: Decodable {}
    @EnvironmentObject private var state: AppState
    @State private var rows: [Row] = []
    @State private var allowed: Set<String> = []
    /// Abstand der Abschnitte im Elternstapel: steht hier nichts, darf auch keine Lücke bleiben.
    var gap: CGFloat = 26

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            if !rows.isEmpty {
                SectionTitle(text: T("Standort im Einsatz"))
                VStack(spacing: 10) { ForEach(rows) { row($0) } }
            }
        }
        .padding(.top, rows.isEmpty ? -gap : 0)
        .task(id: state.livePulse) { await load() }
    }

    private func far(_ m: Double?) -> String {
        let v = m ?? 0
        if v >= 1000 { return String(format: "%.1f km", v / 1000).replacingOccurrences(of: ".", with: Locale.current.decimalSeparator ?? ",") }
        return "\(Int(v.rounded())) m"
    }

    @ViewBuilder private func row(_ e: Row) -> some View {
        let p = e.livePos
        let away = p != nil && p?.within == false && e.status == "running"
        let why: String? = p != nil ? nil : (allowed.contains(e.email) && e.liveWhy == "asked" ? "optin" : e.liveWhy)
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Avatar(name: e.name, size: 40, email: e.email)
                VStack(alignment: .leading, spacing: 1) {
                    Text(e.name).font(.pt(16, .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text([e.site?.name ?? e.label ?? "", e.status == "paused" ? T("in Pause") : T("seit %@ Uhr", Fmt.time(iso: e.startAt))].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.pt(14, .semibold)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 6)
                if p != nil, !away {
                    Text(p?.within == true ? T("Am Objekt") : T("Live an")).font(.pt(13, .heavy)).foregroundStyle(Palette.link).lineLimit(1).fixedSize()
                        .padding(.horizontal, 11).padding(.vertical, 5).background(Palette.link.opacity(0.10), in: Capsule())
                }
            }
            if away {
                note(T("Nicht am Objekt"), T("%@ entfernt", far(p?.distanceM)) + (p?.awaySince != nil ? ", " + T("seit %@ Uhr", Fmt.time(iso: p?.awaySince)) : ""))
            } else if p == nil, let s = e.site, s.within == false {
                note(T("Start nicht am Objekt"), T("%@ entfernt", far(s.distanceM)))
            }
            if let why {
                Text(reason(why)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if why == "asked" {
                    Button { Haptics.tap(); allow(e.email) } label: {
                        Text(T("Bestätigen")).font(.pt(14, .bold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).frame(minHeight: 36).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(22)
    }

    /// Hinweis in 10 % Rot, wie alle Fehlermeldungen.
    private func note(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.pt(14, .bold))
            Text(text).font(.pt(14, .semibold)).opacity(0.9)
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

    private func allow(_ email: String) {
        allowed.insert(email)
        Task {
            do { let _: Ok = try await state.api.request("POST", "api/location-consent", body: ["action": "decide", "approve": true, "email": email]) }
            catch { allowed.remove(email); state.handle(error) }
        }
    }

    private func load() async {
        guard let r: R = try? await state.api.get("api/admin/live") else { return }
        withAnimation(.schifta) { rows = r.live?.items ?? [] }
    }
}
