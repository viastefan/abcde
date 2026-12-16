import SwiftUI

// MARK: - Zeiten freigeben (Leitung): `GET/PATCH /api/admin/times`

/// Gegenstück zu TimeApprovals.tsx (Stefan, 16.12.2026). Was passt, geht mit einer Taste.
/// Was die Prüfung bemerkt hat, steht mit Grund da und wird einzeln entschieden.
struct ApprovalsView: View {
    struct Row: Decodable, Identifiable, Hashable {
        struct Approval: Decodable, Hashable { var status: String? }
        var id: String; var userEmail: String; var userName: String
        var startAt: String; var endAt: String?; var label: String?
        var netMinutes: Int; var breakMinutes: Int?
        var approval: Approval?; var check: ProtectionData.Check?; var note: String?; var own: Bool?
        var hints: [ProtectionData.Point] { (check?.points ?? []).filter { $0.level == "hinweis" } }
    }
    private struct Listing: Decodable { var times: LossyList<Row>? }
    private struct Ok: Decodable { var decided: Int? }
    private struct Person: Identifiable { var id: String; var name: String; var rows: [Row] }

    @EnvironmentObject private var state: AppState
    @State private var rows: [Row] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var busy = false
    @State private var open: String?
    @State private var back: Row?

    private var people: [Person] {
        var order: [String] = []
        var map: [String: [Row]] = [:]
        for r in rows {
            if map[r.userEmail] == nil { order.append(r.userEmail) }
            map[r.userEmail, default: []].append(r)
        }
        return order.map { Person(id: $0, name: map[$0]?.first?.userName ?? $0, rows: map[$0] ?? []) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                if !loaded { SkeletonCards(count: 3, height: 110) }
                else if failed && rows.isEmpty {
                    EmptyState(symbol: "wifi.slash", title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen."))
                } else if rows.isEmpty {
                    EmptyState(symbol: "checkmark.circle", title: T("Alles freigegeben"), text: T("Neue Zeiten stehen hier, sobald jemand eine Schicht beendet."))
                }
                ForEach(people) { p in personSection(p) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .pageBackground()
        .pageTitle(T("Zeiten freigeben"))
        .refreshable { await load() }
        .task { await load() }
        .sheet(item: $back) { r in SendBackSheet(row: r) { Task { await load() } } }
    }

    private func personSection(_ p: Person) -> some View {
        let look = p.rows.filter { !$0.hints.isEmpty }
        let fine = p.rows.filter { $0.hints.isEmpty }
        let own = p.rows.contains { $0.own == true }
        let sum = p.rows.reduce(0) { $0 + $1.netMinutes }
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Avatar(name: p.name, size: 46, email: p.id)
                VStack(alignment: .leading, spacing: 2) {
                    Text(p.name).font(Typo.section).foregroundStyle(Palette.ink).lineLimit(1)
                    Text((p.rows.count == 1 ? T("1 Schicht offen") : T("%d Schichten offen", p.rows.count)) + ", " + Money.hours(sum)).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            if own {
                Text(T("Deine eigenen Zeiten gibt die Inhaberin oder eine andere Leitung frei.")).font(Typo.body).foregroundStyle(Palette.soft)
            } else {
                ForEach(look) { r in card(r) }
                if !fine.isEmpty {
                    BigButton(title: look.isEmpty ? T("Alle %d freigeben", fine.count) : T("%d passende freigeben", fine.count), busy: busy) { decide(fine.map(\.id)) }
                    Button { withAnimation(.schifta) { open = open == p.id ? nil : p.id } } label: {
                        Text(open == p.id ? T("Weniger zeigen") : T("%d passende zeigen", fine.count)).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44)
                    }.buttonStyle(PressStyle())
                    if open == p.id { ForEach(fine) { r in card(r) } }
                }
            }
        }
    }

    private func card(_ r: Row) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(r.label ?? T("Ohne Objekt")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(when(r)).font(Typo.small).foregroundStyle(Palette.soft)
                        ForEach(r.hints, id: \.self) { h in Text(Say.point(h)).font(Typo.body.weight(.semibold)).foregroundStyle(Palette.ink) }
                        if let n = r.note { Text(T("Antwort: %@", n)).font(Typo.body).foregroundStyle(Palette.soft) }
                    }
                    Spacer(minLength: 0)
                    Text(Money.hours(r.netMinutes)).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                }
                HStack(spacing: 8) {
                    pill(r.hints.isEmpty ? T("Freigeben") : T("Trotzdem freigeben")) { decide([r.id]) }
                    pill(T("Zurückschicken")) { back = r }
                }.disabled(busy)
            }
        }
    }

    private func when(_ r: Row) -> String {
        let pause = r.breakMinutes ?? 0
        return Say.weekday(r.startAt) + ", " + Fmt.time(iso: r.startAt) + "–" + Fmt.time(iso: r.endAt) + (pause > 0 ? ", " + T("%d min Pause", pause) : "")
    }

    private func pill(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                .padding(.horizontal, 16).frame(minHeight: 44).background(Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    private func decide(_ ids: [String]) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                // Die Route nimmt höchstens 200 auf einmal.
                for start in stride(from: 0, to: ids.count, by: 200) {
                    let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: ["decision": "freigegeben", "ids": Array(ids[start..<min(start + 200, ids.count)])])
                }
                Haptics.notify(.success)
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        do {
            let r: Listing = try await state.api.get("api/admin/times")
            withAnimation(.schifta) { rows = (r.times?.items ?? []).filter { $0.approval == nil } }
            failed = false
        } catch { failed = true; if !rows.isEmpty { state.notice = state.handle(error) } }
        loaded = true
    }
}

/// Zurückschicken braucht einen Satz, sonst weiß niemand, was zu tun ist.
private struct SendBackSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let row: ApprovalsView.Row
    let done: () -> Void
    @State private var why = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    var body: some View {
        FormSheet(title: T("Zurückschicken"), button: T("Senden"), ready: why.trimmingCharacters(in: .whitespaces).count >= 3, busy: busy, error: error, go: send) {
            Text(row.userName + ", " + Say.weekday(row.startAt)).font(Typo.body).foregroundStyle(Palette.soft)
            TextField(T("Was soll geändert werden?"), text: $why, axis: .vertical).lineLimit(2...5).fieldStyle()
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["decision": "zurueck", "ids": [row.id], "comment": why.trimmingCharacters(in: .whitespaces)]
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: body); Haptics.notify(.success); dismiss(); done() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
