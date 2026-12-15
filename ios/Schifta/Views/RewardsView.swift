import SwiftUI

// MARK: - Punkte und Belohnungen (`GET /api/game/me`, `POST /api/game/redeem`)

struct GameLevel: Decodable, Equatable {
    var level: Int?
    var name: String?
    var from: Int?
    var nextAt: Int?
    var nextName: String?
    var progress: Double?
    var toGo: Int?
}

struct GameLedgerEntry: Decodable, Identifiable, Equatable {
    var id: String
    var kind: String?
    var coins: Int?
    var reason: String?
    var at: String?
}

struct GameTrophy: Decodable, Identifiable, Equatable {
    var id: String
    var title: String?
    var hint: String?
    var glyph: String?
    var unlocked: Bool?
    var at: String?
}

struct GameStation: Decodable, Identifiable, Equatable {
    var key: String
    var label: String?
    var sub: String?
    var reached: Bool?
    var current: Bool?
    var id: String { key }
}

struct GameReward: Decodable, Identifiable, Equatable {
    var id: String
    var title: String?
    var cost: Int?
    var detail: String?
    var description: String?
    var active: Bool?
}

struct GameRedemption: Decodable, Identifiable, Equatable {
    var id: String
    var title: String?
    var cost: Int?
    var status: String?
    var message: String?
}

struct GameBonusItem: Decodable, Identifiable, Equatable {
    var id: String
    var kind: String?
    var value: Double?
    var reason: String?
    var month: String?
}

struct GameMe: Decodable, Equatable {
    var enabled: Bool?
    var balance: Int?
    var available: Int?
    var lifetime: Int?
    var level: GameLevel?
    var ledger: LossyList<GameLedgerEntry>?
    var trophies: LossyList<GameTrophy>?
    var stations: LossyList<GameStation>?
    var rewards: LossyList<GameReward>?
    var redemptions: LossyList<GameRedemption>?
    var bonuses: LossyList<GameBonusItem>?
}

struct RewardsView: View {
    @EnvironmentObject private var state: AppState
    @State private var me: GameMe?
    @State private var loaded = false
    @State private var busyId: String?
    @State private var message: String?
    @State private var burst = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if let me {
                    if me.enabled == false {
                        Card { Text(T("Belohnungen sind in deiner Firma ausgeschaltet.")).font(Typo.body).foregroundStyle(Palette.soft) }
                    } else {
                        levelCard(me)
                        if let m = message { Text(m).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.live).padding(.horizontal, 4) }
                        rewardsSection(me)
                        trophiesSection(me)
                        if let b = me.bonuses?.items, !b.isEmpty { bonusSection(b) }
                        ledgerSection(me)
                    }
                } else if loaded {
                    Card { Text(T("Gerade nicht erreichbar. Zieh zum Aktualisieren.")).font(Typo.body).foregroundStyle(Palette.soft) }
                } else {
                    SkeletonCards(count: 3, height: 130)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .navigationTitle(T("Punkte"))
        .navigationBarTitleDisplayMode(.large)
        .refreshable { await load() }
        .task {
            me = state.api.cached(GameMe.self, key: "game")
            await load()
        }
        .sensoryFeedback(.success, trigger: burst)
    }

    private func load() async {
        if let r: GameMe = try? await state.api.get("api/game/me", cacheKey: "game") { me = r }
        loaded = true
    }

    private func levelCard(_ m: GameMe) -> some View {
        let lv = m.level
        return VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Stufe %d", lv?.level ?? 1)).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(.white.opacity(0.75))
                    Text(lv?.name ?? "").font(.system(size: 30, weight: .heavy)).tracking(-0.8).foregroundStyle(.white)
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 2) {
                    Text("\(m.available ?? m.balance ?? 0)").font(.system(size: 34, weight: .heavy)).monospacedDigit().foregroundStyle(.white)
                    Text(T("Punkte frei")).font(.system(size: 12, weight: .bold)).foregroundStyle(.white.opacity(0.75))
                }
            }
            if let next = lv?.nextName {
                VStack(alignment: .leading, spacing: 8) {
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.white.opacity(0.22))
                            Capsule().fill(Color.white).frame(width: max(10, g.size.width * CGFloat(min(1, max(0, lv?.progress ?? 0)))))
                        }
                    }
                    .frame(height: 10)
                    Text(T("Noch %d Punkte bis %@", lv?.toGo ?? 0, next)).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white.opacity(0.85))
                }
            } else {
                Text(T("Höchste Stufe erreicht.")).font(.system(size: 14, weight: .bold)).foregroundStyle(.white.opacity(0.9))
            }
            if let st = m.stations?.items, !st.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(st) { s in
                            HStack(spacing: 6) {
                                Image(systemName: s.reached == true ? "checkmark.circle.fill" : (s.current == true ? "circle.dotted" : "circle")).font(.system(size: 13, weight: .bold))
                                Text(s.label ?? "").font(.system(size: 13, weight: .bold))
                            }
                            .foregroundStyle(s.reached == true || s.current == true ? .white : .white.opacity(0.55))
                            .padding(.horizontal, 12).padding(.vertical, 7)
                            .background(Color.white.opacity(s.current == true ? 0.28 : 0.14), in: Capsule())
                        }
                    }
                }
            }
        }
        .padding(24).frame(maxWidth: .infinity, alignment: .leading)
        .background(LinearGradient(colors: [Color(hex: 0xD96D2F), Color(hex: 0xC2581F), Color(hex: 0xA3441A)], startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .shadow(color: Color(hex: 0x963C12).opacity(0.3), radius: 20, y: 12)
    }

    private func rewardsSection(_ m: GameMe) -> some View {
        let rewards = m.rewards?.items ?? []
        let mine = m.redemptions?.items ?? []
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Prämien"))
            if rewards.isEmpty {
                Card { Text(T("Dein Chef hat noch keine Prämien angelegt.")).font(Typo.body).foregroundStyle(Palette.soft) }
            }
            ForEach(rewards) { r in
                let cost = r.cost ?? 0
                let avail = m.available ?? 0
                let pending = mine.contains { $0.title == r.title && $0.status == "angefragt" }
                Card {
                    HStack(spacing: 14) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(r.title ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                            if let d = r.detail ?? r.description, !d.isEmpty { Text(d).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2) }
                            Text(T("%d Punkte", cost)).font(.system(size: 13, weight: .heavy)).foregroundStyle(Palette.live)
                        }
                        Spacer(minLength: 0)
                        Button { redeem(r) } label: {
                            Group {
                                if busyId == r.id { ProgressView().tint(.white) }
                                else { Text(pending ? T("Angefragt") : (avail >= cost ? T("Anfragen") : T("Noch %d", max(0, cost - avail)))) }
                            }
                            .font(.system(size: 14, weight: .heavy)).foregroundStyle(.white)
                            .padding(.horizontal, 16).padding(.vertical, 10)
                            .background(pending || avail < cost ? Palette.faint.opacity(0.6) : Palette.live, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                        .disabled(pending || avail < cost || busyId != nil)
                    }
                }
            }
            ForEach(mine) { r in
                HStack(spacing: 10) {
                    Image(systemName: r.status == "aktiv" ? "checkmark.seal.fill" : (r.status == "abgelehnt" ? "xmark.circle.fill" : "hourglass")).foregroundStyle(r.status == "aktiv" ? Palette.live : Palette.faint)
                    Text(r.title ?? "").font(Typo.body).foregroundStyle(Palette.ink)
                    Spacer(minLength: 0)
                    Text(r.status == "angefragt" ? T("Angefragt") : (r.status == "aktiv" ? T("Aktiv") : (r.status == "eingeloest" ? T("Eingelöst") : T("Abgelehnt")))).font(Typo.small.weight(.bold)).foregroundStyle(Palette.soft)
                }
                .padding(.horizontal, 6)
            }
        }
    }

    private func trophiesSection(_ m: GameMe) -> some View {
        let list = m.trophies?.items ?? []
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Erfolge"))
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(list) { t in
                    let on = t.unlocked == true
                    VStack(alignment: .leading, spacing: 6) {
                        Text(on ? (t.glyph ?? "★") : "🔒").font(.system(size: 26))
                        Text(t.title ?? "").font(Typo.strong).foregroundStyle(on ? Palette.ink : Palette.faint).lineLimit(2)
                        Text(t.hint ?? "").font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2)
                    }
                    .padding(16).frame(maxWidth: .infinity, minHeight: 120, alignment: .leading)
                    .background(on ? Palette.live.opacity(0.1) : Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                    .opacity(on ? 1 : 0.7)
                }
            }
        }
    }

    private func bonusSection(_ list: [GameBonusItem]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Boni"))
            ForEach(list) { b in
                Card(padding: 16) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(b.kind == "prozent" ? "\(String(format: "%g", b.value ?? 0)) % Bonus" : (b.kind == "freier-tag" ? T("Ein freier Tag") : "\(Int(b.value ?? 0)) " + T("Punkte"))).font(Typo.strong).foregroundStyle(Palette.ink)
                            if let r = b.reason, !r.isEmpty { Text(r).font(Typo.small).foregroundStyle(Palette.soft) }
                        }
                        Spacer(minLength: 0)
                        if let mo = b.month { Text(mo).font(Typo.small.weight(.bold)).foregroundStyle(Palette.faint) }
                    }
                }
            }
        }
    }

    private func ledgerSection(_ m: GameMe) -> some View {
        let list = m.ledger?.items ?? []
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Verlauf"))
            if list.isEmpty { Text(T("Noch keine Punkte. Die erste Schicht bringt welche.")).font(Typo.body).foregroundStyle(Palette.soft).padding(.horizontal, 4) }
            Card(padding: 8) {
                VStack(spacing: 0) {
                    ForEach(list.prefix(15)) { e in
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(e.reason ?? "").font(Typo.body).foregroundStyle(Palette.ink).lineLimit(2)
                                if let at = e.at, let d = ISODate.parse(at) { Text(Fmt.dayShort(d)).font(Typo.small).foregroundStyle(Palette.faint) }
                            }
                            Spacer(minLength: 8)
                            Text("\((e.coins ?? 0) > 0 ? "+" : "")\(e.coins ?? 0)").font(Typo.strong).monospacedDigit().foregroundStyle((e.coins ?? 0) >= 0 ? Palette.live : Palette.danger)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 10)
                    }
                }
            }
        }
    }

    private func sectionTitle(_ t: String) -> some View {
        Text(t).font(.system(size: 22, weight: .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).padding(.horizontal, 4)
    }

    private func redeem(_ r: GameReward) {
        busyId = r.id
        Task {
            defer { busyId = nil }
            do {
                struct Res: Decodable { var available: Int? }
                let _: Res = try await state.api.request("POST", "api/game/redeem", body: ["rewardId": r.id])
                message = T("Angefragt. Dein Chef bestätigt es.")
                burst += 1
                await load()
            } catch { state.handle(error) }
        }
    }
}

// MARK: - Punkte-Chip auf Heute

struct PointsChip: View {
    @EnvironmentObject private var state: AppState
    @State private var me: GameMe?

    var body: some View {
        NavigationLink { RewardsView() } label: {
            HStack(spacing: 8) {
                Image(systemName: "star.circle.fill").foregroundStyle(Palette.live).font(.system(size: 20))
                Text("\(me?.available ?? me?.balance ?? 0)").font(.system(size: 17, weight: .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
                if let n = me?.level?.name { Text(n).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft) }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, 16).padding(.vertical, 12)
            .background(Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle())
        .task {
            me = state.api.cached(GameMe.self, key: "game")
            if let r: GameMe = try? await state.api.get("api/game/me", cacheKey: "game") { me = r }
        }
        .opacity(me?.enabled == false ? 0 : 1)
        .frame(height: me?.enabled == false ? 0 : nil)
    }
}
