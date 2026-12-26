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
                        if let m = message { Text(m).font(.pt(15, .semibold)).foregroundStyle(Palette.live).padding(.horizontal, 4) }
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
        .pageTitle(T("Punkte"))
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
                    Text(T("Stufe %d", lv?.level ?? 1)).font(.pt(14, .heavy)).foregroundStyle(.white.opacity(0.75))
                    Text(lv?.name ?? "").font(.pt(30, .heavy)).tracking(-0.8).foregroundStyle(.white)
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 2) {
                    Text("\(m.available ?? m.balance ?? 0)").font(.pt(34, .heavy)).monospacedDigit().foregroundStyle(.white)
                    Text(T("Punkte frei")).font(.pt(14, .bold)).foregroundStyle(.white.opacity(0.75))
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
                    Text(T("Noch %d Punkte bis %@", lv?.toGo ?? 0, next)).font(.pt(14, .semibold)).foregroundStyle(.white.opacity(0.85))
                }
            } else {
                Text(T("Höchste Stufe erreicht.")).font(.pt(14, .bold)).foregroundStyle(.white.opacity(0.9))
            }
            if let st = m.stations?.items, !st.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(st) { s in
                            HStack(spacing: 6) {
                                Image(systemName: s.reached == true ? "checkmark.circle.fill" : (s.current == true ? "circle.dotted" : "circle")).font(.mark(13, .bold))
                                Text(s.label ?? "").font(.pt(14, .bold))
                            }
                            .foregroundStyle(s.reached == true || s.current == true ? .white : .white.opacity(0.55))
                            .padding(.horizontal, 12).padding(.vertical, 7)
                            .background(Color.white.opacity(s.current == true ? 0.28 : 0.14), in: Capsule())
                        }
                    }
                    .padding(.horizontal, 24)
                }
                // Läuft bis an den Rand der Karte, statt mitten drin abgeschnitten zu werden.
                .padding(.horizontal, -24)
            }
        }
        .padding(24).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.hero,
                    in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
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
                            if let d = r.detail ?? r.description, !d.isEmpty { Text(d).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                            Text(T("%d Punkte", cost)).font(.pt(14, .heavy)).foregroundStyle(Palette.live)
                        }
                        Spacer(minLength: 0)
                        Button { redeem(r) } label: {
                            Group {
                                if busyId == r.id { ProgressView().tint(Palette.ink) }
                                else { Text(pending ? T("Angefragt") : (avail >= cost ? T("Anfragen") : T("Noch %d", max(0, cost - avail)))) }
                            }
                            .font(.pt(15, .semibold)).foregroundStyle(pending || avail < cost ? Palette.soft : Palette.smallKeyGlyph).lineLimit(1)
                            .padding(.horizontal, pending || avail < cost ? 0 : 16).frame(minHeight: 40).fixedSize()
                            .background(pending || avail < cost ? AnyShapeStyle(Color.clear) : Palette.smallKey, in: Capsule())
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
                    Text(r.status == "angefragt" ? T("Angefragt") : (r.status == "aktiv" ? T("Aktiv") : (r.status == "eingeloest" ? T("Eingelöst") : T("Abgelehnt")))).font(.pt(15, .bold)).foregroundStyle(Palette.soft)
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
                    VStack(alignment: .leading, spacing: 4) {
                        Group {
                            if on { Text(t.glyph ?? "★") } else { Image(systemName: "lock.fill").foregroundStyle(Palette.faint) }
                        }
                        .font(.pt(22, .heavy)).foregroundStyle(Palette.ink).frame(height: 30, alignment: .leading)
                        Text(t.title ?? "").font(.pt(15, .semibold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1)
                        Text(t.hint ?? "").font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(3)
                    }
                    .padding(16).frame(maxWidth: .infinity, minHeight: 128, alignment: .topLeading)
                    .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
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
                        if let mo = b.month { Text(mo).font(.pt(15, .bold)).foregroundStyle(Palette.faint) }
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
        Text(t).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).padding(.horizontal, 4)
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
            } catch { state.notice = state.handle(error) }
        }
    }
}

// MARK: - Punkte-Chip auf Heute

/// Eigener Abschnitt am Ende von „Heute": Punkte, Stufe und wie weit es bis zur nächsten ist (Stefan, 26.12.2026, 08:32).
struct PointsChip: View {
    @EnvironmentObject private var state: AppState
    @State private var me: GameMe?
    @State private var filled = false

    var body: some View {
        if me?.enabled != false {
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                Text(T("Punkte")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                NavigationLink { RewardsView() } label: { card }.buttonStyle(PressStyle())
            }
            .task {
                me = state.api.cached(GameMe.self, key: "game")
                if let r: GameMe = try? await state.api.get("api/game/me", cacheKey: "game") { me = r }
            }
        }
    }

    private var card: some View {
        let lv = me?.level
        let part = CGFloat(min(1, max(0, lv?.progress ?? 0)))
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("\(me?.available ?? me?.balance ?? 0)").font(.pt(28, .heavy)).tracking(-0.6).monospacedDigit().foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
                if let n = lv?.name { Text(n).font(.pt(15, .semibold)).foregroundStyle(Palette.send) }
            }
            if let next = lv?.nextName {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Palette.fill)
                        Capsule().fill(LinearGradient(colors: [Color(hex: 0x2C4A6E), Color(hex: 0x5D7A98), Color(hex: 0x7AC3FF)], startPoint: .leading, endPoint: .trailing))
                            .frame(width: filled ? max(8, g.size.width * part) : 8)
                    }
                }
                .frame(height: 8)
                .onAppear { withAnimation(.easeOut(duration: 0.9).delay(0.15)) { filled = true } }
                Text(T("Noch %d Punkte bis %@", lv?.toGo ?? 0, next)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .contentShape(Rectangle())
    }
}
