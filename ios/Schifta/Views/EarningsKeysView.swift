import SwiftUI

// MARK: - Verdienst (`GET /api/wages/summary`)

struct WageSummaryResponse: Decodable {
    var role: String?
    var month: String?
    var rows: [WageRow]?
}

struct WageRow: Decodable, Identifiable, Hashable {
    var email: String
    var name: String?
    var hourlyRate: Double?
    var minutes: Int?
    var nightMinutes: Int?
    var sundayMinutes: Int?
    var holidayMinutes: Int?
    var baseAmount: Double?
    var nightAmount: Double?
    var sundayAmount: Double?
    var holidayAmount: Double?
    var bonusPct: Double?
    var bonusAmount: Double?
    var freeDays: Int?
    var totalAmount: Double?
    var shiftsApproved: Int?
    var shiftsOpen: Int?
    var id: String { email }
}

enum Money {
    static func eur(_ v: Double?) -> String {
        guard let v else { return "–" }
        let f = NumberFormatter()
        f.numberStyle = .currency
        f.currencyCode = "EUR"
        f.locale = Locale(identifier: "de_DE")
        return f.string(from: NSNumber(value: v)) ?? "\(v) €"
    }
    static func hours(_ minutes: Int?) -> String {
        let m = minutes ?? 0
        return String(format: "%d:%02d h", m / 60, m % 60)
    }
}

/// Verdienst des laufenden Monats: die eigene Zeile, bei der Leitung alle Personen.
struct EarningsView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: WageSummaryResponse?
    @State private var loaded = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let month = res?.month {
                    Text(month)
                        .font(Typo.small.weight(.semibold))
                        .foregroundStyle(Palette.soft)
                }
                if !loaded && res == nil { SkeletonCards(count: 3, height: 170) }
                ForEach(res?.rows ?? []) { row in
                    Card(padding: 20) {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text(row.name ?? row.email).font(Typo.section).foregroundStyle(Palette.ink)
                                Spacer()
                                Text(Money.eur(row.totalAmount))
                                    .font(.system(size: 22, weight: .heavy))
                                    .foregroundStyle(Palette.ink)
                            }
                            line(T("Stunden"), Money.hours(row.minutes))
                            if let r = row.hourlyRate { line(T("Stundenlohn"), Money.eur(r)) }
                            if (row.nightMinutes ?? 0) > 0 { line(T("Nachtzuschlag"), Money.eur(row.nightAmount)) }
                            if (row.sundayMinutes ?? 0) > 0 { line(T("Sonntagszuschlag"), Money.eur(row.sundayAmount)) }
                            if (row.holidayMinutes ?? 0) > 0 { line(T("Feiertagszuschlag"), Money.eur(row.holidayAmount)) }
                            if (row.bonusPct ?? 0) > 0 { line(T("Bonus"), Money.eur(row.bonusAmount)) }
                            if (row.freeDays ?? 0) > 0 { line(T("Freie Tage"), "\(row.freeDays ?? 0)") }
                            if (row.shiftsOpen ?? 0) > 0 {
                                Text(T("%d Schichten warten noch auf Freigabe.", row.shiftsOpen ?? 0))
                                    .font(Typo.small).foregroundStyle(Palette.soft)
                            }
                        }
                    }
                }
                if loaded && (res?.rows ?? []).isEmpty {
                    EmptyState(symbol: "eurosign.circle", title: T("Noch kein Verdienst"), text: T("Sobald Schichten freigegeben sind, steht er hier."))
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(T("Verdienst"))
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func line(_ a: String, _ b: String) -> some View {
        HStack {
            Text(a).font(Typo.body).foregroundStyle(Palette.soft)
            Spacer()
            Text(b).font(Typo.body.weight(.semibold)).foregroundStyle(Palette.ink)
        }
    }

    private func load() async {
        if res == nil, let cached = state.api.cached(WageSummaryResponse.self, key: "wages") { res = cached }
        do { res = try await state.api.get("api/wages/summary", cacheKey: "wages") } catch { _ = state.handle(error) }
        loaded = true
    }
}

// MARK: - Schlüssel (`GET /api/keys`)

struct KeysResponse: Decodable {
    var role: String?
    var keys: [KeyItem]?
}

struct KeyItem: Decodable, Identifiable, Hashable {
    var id: String
    var siteName: String
    var label: String
    var holderName: String?
    var holderEmail: String?
    var issuedAt: String?
    var note: String?
}

/// Schlüssel: Mitarbeitende sehen ihre eigenen, die Leitung alle und wer sie hat.
struct KeysView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [KeyItem] = []
    @State private var loaded = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(items) { key in
                    Card(padding: 16) {
                        HStack(spacing: 14) {
                            Image(systemName: "key.fill")
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundStyle(Palette.ink)
                                .frame(width: 40, height: 40)
                                .background(Palette.fill, in: Circle())
                            VStack(alignment: .leading, spacing: 3) {
                                Text(key.label).font(Typo.body.weight(.bold)).foregroundStyle(Palette.ink)
                                Text(key.siteName).font(Typo.small).foregroundStyle(Palette.soft)
                                if state.lens == .admin {
                                    Text(key.holderName.map { T("bei %@", $0) } ?? T("im Schlüsselkasten"))
                                        .font(Typo.small.weight(.semibold))
                                        .foregroundStyle(key.holderName == nil ? Palette.faint : Palette.ink)
                                }
                                if let n = key.note, !n.isEmpty {
                                    Text(n).font(Typo.small).foregroundStyle(Palette.soft)
                                }
                            }
                            Spacer(minLength: 0)
                        }
                    }
                }
                if loaded && items.isEmpty {
                    EmptyState(symbol: "key", title: T("Keine Schlüssel"), text: state.lens == .admin ? T("Schlüssel legst du in der Web-App an.") : T("Dir sind keine Schlüssel zugeordnet."))
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(T("Schlüssel"))
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        do {
            let r: KeysResponse = try await state.api.get("api/keys")
            items = r.keys ?? []
        } catch { _ = state.handle(error) }
        loaded = true
    }
}
