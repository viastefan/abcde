import SwiftUI

/// Material → „Vorhanden" (Stefan, 30.12.2026, 21:12: „alles Vorhandene, Putzmittel, Geräte, Tücher in einem unter Material").
/// Je Objekt, was dort steht: Putzmittel, Tücher mit ihrer Aufgabe und die Geräte. Eingetragen wird wie bisher am Objekt.
struct StockView: View {
    @EnvironmentObject private var state: AppState
    @State private var stock: [String: OnSiteResponse] = [:]
    @State private var devices: [DeviceRow] = []
    @State private var loaded = false
    /// Gar nichts kam an und nichts lag auf dem Gerät: dann sagt es die Seite, statt „Noch nichts eingetragen" zu behaupten.
    @State private var failed = false

    private var names: [String] { state.sites.map(\.name) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if names.isEmpty {
                    EmptyState(symbol: "building.2", title: T("Noch keine Objekte"), text: T("Sobald es ein Objekt gibt, steht hier, was dort vorhanden ist."))
                }
                if failed && stock.isEmpty && !names.isEmpty {
                    LoadFailed { failed = false; Task { await load() } }.padding(.top, 60)
                } else {
                    ForEach(names, id: \.self) { name in card(name) }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Material"))
        .refreshable { await load() }
        .task { await load() }
    }

    private func card(_ name: String) -> some View {
        let data = stock[name.lowercased()]
        let supplies = data?.onsite.supplies?.items ?? []
        let cloths = (data?.options?.cloths?.items ?? []).filter { !(data?.onsite.cloths?[$0.id] ?? "").isEmpty }
        let tools = devices.filter { ($0.loan?.siteName ?? $0.siteName ?? "").caseInsensitiveCompare(name) == .orderedSame }
        let nothing = supplies.isEmpty && cloths.isEmpty && tools.isEmpty
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                SitePhotoBadge(name: name, size: 44, mark: true)
                // Objektnamen stehen in einer Zeile.
                Text(name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                Spacer(minLength: 0)
            }
            if data == nil {
                if loaded { Text(T("Gerade nicht zu laden.")).font(Typo.small).foregroundStyle(Palette.soft) } else { ProgressView().frame(maxWidth: .infinity, minHeight: 30) }
            } else if nothing {
                Text(T("Noch nichts eingetragen. Das geht am Objekt.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            } else {
                if !supplies.isEmpty { part(T("Putzmittel"), supplies.map(\.name)) }
                if !cloths.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(T("Tücher")).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
                        ForEach(cloths) { c in
                            HStack(spacing: 10) {
                                ClothView(color: c.id, size: 26)
                                Text(c.name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                Text(data?.onsite.cloths?[c.id] ?? "").font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                            }
                        }
                    }
                }
                if !tools.isEmpty { part(T("Geräte"), tools.map { $0.name ?? $0.kind ?? T("Gerät") }) }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
    }

    private func part(_ title: String, _ words: [String]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
            WrapRow(spacing: 8) {
                ForEach(Array(words.enumerated()), id: \.offset) { _, w in
                    Text(w).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                        .padding(.horizontal, 13).frame(minHeight: 36).background(Palette.ink.opacity(0.06), in: Capsule())
                }
            }
        }
    }

    /// Erst, was das Gerät schon kennt; dann je Objekt einmal frisch. Kein Nachladen im Takt.
    private func load() async {
        for name in names {
            if let c = state.api.cached(OnSiteResponse.self, key: "vorort-" + name.lowercased()) { stock[name.lowercased()] = c }
        }
        if let d: DevicesResponse = try? await state.api.get("api/devices") { devices = d.devices?.items ?? [] }
        var missed = 0
        for name in names {
            if Task.isCancelled { return }
            if let o: OnSiteResponse = try? await state.api.get("api/onsite", query: ["site": name], cacheKey: "vorort-" + name.lowercased()) {
                withAnimation(.schifta) { stock[name.lowercased()] = o }
            } else { missed += 1 }
        }
        if Task.isCancelled { return }
        failed = missed == names.count && !names.isEmpty
        loaded = true
    }
}
