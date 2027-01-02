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

/// Punkte (komplett neu, Stefan, 26.12.2026, 12:37 und 12:51: „viel geiler, oben ein echter Film mit Animation"). Oben steigen Seifenblasen
/// auf und füllen eine große; wie voll sie ist, zeigt den Weg zur nächsten Stufe. Darunter der Weg, die Prämien, die Erfolge und der Verlauf.
struct RewardsView: View {
    @EnvironmentObject private var state: AppState
    @State private var me: GameMe?
    @State private var loaded = false
    @State private var busyId: String?
    @State private var failed = false
    /// Fenster vor dem Einlösen: was es kostet und was dann passiert.
    @State private var asking: ApproveAsk?
    @State private var burst = 0
    @State private var trophy: GameTrophy?
    @State private var allEntries = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                if let me {
                    if me.enabled == false {
                        // Aus ist der Anfang: die Leitung entscheidet, ob es Punkte gibt (Stefan, 02.01.2027).
                        Card { Text(leads ? T("Punkte sind aus. Dein Team sieht nichts davon, bis du sie einschaltest.") : T("Belohnungen sind in deiner Firma ausgeschaltet.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                        if leads { RewardsLead(changed: { await load() }) }
                    } else {
                        film(me)
                        if let st = me.stations?.items, !st.isEmpty { path(st) }
                        // Die Leitung legt Prämien an und entscheidet Anfragen hier; einlösen kann, wem die Firma nicht gehört.
                        if leads { RewardsLead(changed: { await load() }) }
                        if state.company?.company?.id != nil, !leads || (state.company?.isOwner != true && !(me.rewards?.items ?? []).isEmpty) { rewardsSection(me) }
                        trophiesSection(me)
                        if let b = me.bonuses?.items, !b.isEmpty { bonusSection(b) }
                        ledgerSection(me)
                    }
                } else if loaded, failed {
                    LoadFailed { Task { await load() } }.containerRelativeFrame(.vertical, alignment: .center) { h, _ in h * 0.8 }
                } else {
                    SkeletonCards(count: 3, height: 130)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 120)
            .containerRelativeFrame(.horizontal)
        }
        .pageBackground()
        .pageTitle(T("Punkte"))
        .refreshable { await load() }
        .task {
            me = state.api.cached(GameMe.self, key: "game")
            await load()
        }
        .sensoryFeedback(.success, trigger: burst)
        .approveSheet($asking)
        .sheet(item: $trophy) { TrophySheet(trophy: $0).presentationDetents([.height(380)]).schiftaSheet() }
    }

    private var leads: Bool { state.lens == .admin && state.company?.company != nil }

    private func load() async {
        do { let r: GameMe = try await state.api.get("api/game/me", cacheKey: "game"); withAnimation(.schifta) { me = r }; failed = false; RewardsGate.shared.set(r.enabled != false) }
        catch { failed = me == nil && !(error is CancellationError); state.handle(error) }
        loaded = true
    }

    // MARK: Film

    private func film(_ m: GameMe) -> some View {
        let lv = m.level
        return VStack(spacing: 0) {
            BubbleFilm(points: m.available ?? m.balance ?? 0, part: lv?.nextName == nil ? 1 : min(1, max(0, lv?.progress ?? 0))).frame(height: 268)
            VStack(spacing: 2) {
                Text(lv?.name ?? T("Stufe %d", lv?.level ?? 1)).font(.pt(26, .heavy)).tracking(-0.7).lineLimit(1).minimumScaleFactor(0.7)
                Text(lv?.nextName.map { T("Noch %d Punkte bis %@", lv?.toGo ?? 0, $0) } ?? T("Höchste Stufe erreicht.")).font(.pt(15, .medium)).opacity(0.88).lineLimit(1).minimumScaleFactor(0.85)
            }
            .foregroundStyle(Palette.ink).padding(.horizontal, 20).padding(.bottom, 24)
        }
        .frame(maxWidth: .infinity)
        .background { SunkGround(tone: PageTone.points, radius: 32) }
        .accessibilityElement(children: .combine)
    }

    // MARK: Weg

    /// Alle Stufen als Weg von links nach rechts. Erreichte leuchten, die nächste steht groß, der Rest liegt noch im Grau.
    private func path(_ st: [GameStation]) -> some View {
        let now = st.lastIndex { $0.reached == true } ?? 0
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Dein Weg"))
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 0) {
                        ForEach(Array(st.enumerated()), id: \.element.id) { i, s in
                            let got = s.reached == true, here = i == now
                            VStack(spacing: 10) {
                                ZStack {
                                    // Die Strecke zwischen zwei Stufen, gefüllt bis zu dem Punkt, an dem du stehst.
                                    HStack(spacing: 0) {
                                        Rectangle().fill(i == 0 ? .clear : i <= now ? PageTone.points.opacity(0.7) : Palette.ink.opacity(0.09))
                                        Rectangle().fill(i == st.count - 1 ? .clear : i < now ? PageTone.points.opacity(0.7) : Palette.ink.opacity(0.09))
                                    }
                                    .frame(height: 5)
                                    if got || here { GlowIcon(name: "pokal", size: here ? 58 : 46, mark: PageTone.points) }
                                    else {
                                        RoundedRectangle(cornerRadius: 15, style: .continuous).fill(Palette.surface).frame(width: 46, height: 46)
                                            .overlay { SunkIcon(name: "pokal", size: 28) }
                                            .overlay { RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
                                    }
                                }
                                .frame(height: 60)
                                VStack(spacing: 1) {
                                    Text(s.label ?? "").font(.pt(15, here ? .bold : .medium)).foregroundStyle(got || here ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                                    if let sub = s.sub, !sub.isEmpty { Text(sub).font(.pt(14, .medium)).foregroundStyle(Palette.faint).lineLimit(2).multilineTextAlignment(.center) }
                                }
                                .padding(.horizontal, 5)
                            }
                            .frame(width: 112).id(i)
                            .accessibilityElement(children: .combine).accessibilityValue(got ? T("Erreicht") : "")
                        }
                    }
                    .padding(.vertical, 4)
                }
                .padding(.horizontal, -Metrics.pagePadding)
                .onAppear { DispatchQueue.main.async { proxy.scrollTo(now, anchor: .center) } }
            }
        }
    }

    // MARK: Prämien

    private func rewardsSection(_ m: GameMe) -> some View {
        let rewards = (m.rewards?.items ?? []).sorted { ($0.cost ?? 0) < ($1.cost ?? 0) }
        let mine = m.redemptions?.items ?? []
        let have = m.available ?? 0
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Prämien"))
            if rewards.isEmpty {
                HStack(spacing: 16) {
                    SunkIcon(name: "pokal", size: 48)
                    Text(T("Sobald deine Leitung Prämien anlegt, kannst du sie hier einlösen.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .padding(18).cardGround(26)
            }
            // Nur die erste einlösbare Prämie trägt die blaue Taste, die anderen sind grau.
            let open = rewards.filter { r in !mine.contains { $0.title == r.title && $0.status == "angefragt" } }
            let first = open.first { have >= ($0.cost ?? 0) }?.id
            ForEach(rewards) { r in ticket(r, have: have, pending: !open.contains { $0.id == r.id }, main: r.id == first) }
            if !mine.isEmpty {
                VStack(spacing: 0) {
                    ForEach(mine) { r in
                        HStack(spacing: 10) {
                            Text(r.title ?? "").font(Typo.body).foregroundStyle(Palette.ink).lineLimit(1)
                            Spacer(minLength: 8)
                            Text(r.status == "angefragt" ? T("Angefragt") : r.status == "aktiv" ? T("Aktiv") : r.status == "eingeloest" ? T("Eingelöst") : T("Abgelehnt"))
                                .font(.pt(15, .semibold)).foregroundStyle(r.status == "aktiv" ? PageTone.points : r.status == "abgelehnt" ? Palette.danger : Palette.soft)
                        }
                        .padding(.horizontal, 18).frame(minHeight: 50)
                    }
                }
                .padding(.vertical, 4).cardGround(26)
            }
        }
    }

    /// Eine Prämie als Gutschein: links der Preis auf Farbe, rechts, was man bekommt, dazwischen die Abrisskante.
    private func ticket(_ r: GameReward, have: Int, pending: Bool, main: Bool) -> some View {
        let cost = r.cost ?? 0, can = have >= cost && !pending
        return HStack(spacing: 0) {
            VStack(spacing: -1) {
                Text(verbatim: "\(cost)").font(.fixed(26, .heavy)).tracking(-0.7).lineLimit(1).minimumScaleFactor(0.6)
                Text(T("Punkte")).font(.fixed(14, .medium)).opacity(0.88)
            }
            .foregroundStyle(can || pending ? PageTone.points : Palette.soft).padding(.horizontal, 8).frame(width: 92).frame(maxHeight: .infinity)
            .background(Palette.fill)
            VStack(alignment: .leading, spacing: 9) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(r.title ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
                    if let d = r.detail ?? r.description, !d.isEmpty { Text(d).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(3) }
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                if can {
                    Button { Haptics.tap(); asking = ask(r, have: have) } label: {
                        Group { if busyId == r.id { ProgressView().tint(main ? Palette.keyGlyph : Palette.ink) } else { Text(T("Einlösen")) } }
                            .font(.pt(15, .semibold)).foregroundStyle(main ? Palette.keyGlyph : Palette.ink).padding(.horizontal, 18).frame(minWidth: 96).frame(height: 38)
                            .background(main ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busyId != nil)
                } else if pending {
                    Text(T("Angefragt, deine Leitung bestätigt es.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                } else {
                    HStack(spacing: 10) {
                        GeometryReader { g in Capsule().fill(Palette.ink.opacity(0.08)).overlay(alignment: .leading) { Capsule().fill(PageTone.points.gradient).frame(width: max(6, g.size.width * CGFloat(have) / CGFloat(max(1, cost)))) } }.frame(height: 6)
                        Text(T("Noch %d", max(0, cost - have))).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize()
                    }
                }
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(Palette.surface)
        .clipShape(TicketShape(cut: 92), style: FillStyle(eoFill: true))
        .overlay { TicketShape(cut: 92).stroke(Palette.edge, lineWidth: 0.8) }
    }

    // MARK: Erfolge

    private func trophiesSection(_ m: GameMe) -> some View {
        let list = m.trophies?.items ?? [], got = list.filter { $0.unlocked == true }.count
        return VStack(alignment: .leading, spacing: 12) {
            if !list.isEmpty {
                HStack { sectionTitle(T("Erfolge")); Spacer(minLength: 0); Text(T("%d von %d", got, list.count)).font(Typo.small).foregroundStyle(Palette.faint) }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8, alignment: .top), count: 3), spacing: 18) {
                    ForEach(list) { t in
                        Button { Haptics.tap(); trophy = t } label: {
                            VStack(spacing: 8) {
                                TrophyTile(trophy: t, size: 72)
                                Text(t.title ?? "").font(.pt(14, .semibold)).foregroundStyle(t.unlocked == true ? Palette.ink : Palette.soft).lineLimit(2, reservesSpace: true).multilineTextAlignment(.center).minimumScaleFactor(0.9)
                            }
                            .frame(maxWidth: .infinity).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle()).accessibilityHint(t.hint ?? "")
                    }
                }
                .padding(.horizontal, 10).padding(.top, 20).padding(.bottom, 14).cardGround(28)
            }
        }
    }

    private func bonusSection(_ list: [GameBonusItem]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Boni"))
            VStack(spacing: 0) {
                ForEach(list) { b in
                    HStack(spacing: 14) {
                        GlowIcon(name: "geld", tone: PageTone.money, size: 40)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(b.kind == "prozent" ? T("%@ Prozent Bonus", String(format: "%g", b.value ?? 0)) : (b.kind == "freier-tag" ? T("Ein freier Tag") : "\(Int(b.value ?? 0)) " + T("Punkte"))).font(Typo.strong).foregroundStyle(Palette.ink)
                            if let r = b.reason, !r.isEmpty { Text(r).font(Typo.small).foregroundStyle(Palette.soft) }
                        }
                        Spacer(minLength: 0)
                        if let mo = b.month { Text(Fmt.date(fromDayKey: mo + "-01").map { $0.formatted(.dateTime.month(.wide)) } ?? mo).font(Typo.small).foregroundStyle(Palette.faint) }
                    }
                    .padding(.horizontal, 16).padding(.vertical, 10)
                }
            }
            .padding(.vertical, 4).cardGround(26)
        }
    }

    // MARK: Verlauf

    private func ledgerSection(_ m: GameMe) -> some View {
        let list = m.ledger?.items ?? []
        return VStack(alignment: .leading, spacing: 12) {
            sectionTitle(T("Verlauf"))
            if list.isEmpty { Text(T("Noch keine Punkte. Die erste Schicht bringt welche.")).font(Typo.body).foregroundStyle(Palette.soft) }
            else {
                VStack(spacing: 0) {
                    ForEach(list.prefix(allEntries ? 40 : 5)) { e in
                        let n = e.coins ?? 0
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(e.reason ?? "").font(Typo.body).foregroundStyle(Palette.ink).lineLimit(2)
                                if let at = e.at, let d = ISODate.parse(at) { Text(Fmt.dayShort(d)).font(Typo.small).foregroundStyle(Palette.faint) }
                            }
                            Spacer(minLength: 8)
                            Text(verbatim: (n > 0 ? "+" : "") + "\(n)").font(.pt(17, .bold)).foregroundStyle(n >= 0 ? PageTone.points : Palette.soft)
                        }
                        .padding(.horizontal, 18).padding(.vertical, 10)
                    }
                    if list.count > 5 {
                        Button { Haptics.tap(); withAnimation(.schifta) { allEntries.toggle() } } label: {
                            Text(allEntries ? T("Weniger anzeigen") : T("Mehr anzeigen")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 46).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(.vertical, 6).cardGround(26)
            }
        }
    }

    private func sectionTitle(_ t: String) -> some View { Text(t).sectionHead() }

    /// Vor dem Einlösen steht da, was es kostet. Abgebucht wird erst, wenn die Leitung zustimmt (so macht es der Server).
    private func ask(_ r: GameReward, have: Int) -> ApproveAsk {
        let cost = r.cost ?? 0
        return ApproveAsk(title: T("„%@“ einlösen?", r.title ?? ""), rows: [(T("Kostet"), T("%d Punkte", cost)), (T("Danach hast du"), T("%d Punkte", max(0, have - cost)))],
                          effects: [T("Deine Leitung bekommt Bescheid."), T("Stimmt sie zu, gehen die Punkte ab.")], button: T("Einlösen")) { redeem(r) }
    }

    private func redeem(_ r: GameReward) {
        guard busyId == nil else { return }
        busyId = r.id
        Task {
            defer { busyId = nil }
            do {
                struct Res: Decodable { var available: Int? }
                let _: Res = try await state.api.request("POST", "api/game/redeem", body: ["rewardId": r.id])
                burst += 1
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }
}

/// Der Film: Seifenblasen steigen auf, in der Mitte schwebt die große mit deinen Punkten. Das Wasser darin steht so hoch, wie der Weg zur
/// nächsten Stufe schon geschafft ist, und bewegt sich. Alles gezeichnet, nichts zu laden; mit „Bewegung reduzieren" steht es still.
struct BubbleFilm: View {
    let points: Int
    let part: Double
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var level = 0.0
    @State private var shown = 0

    private struct Bubble { let x, r, speed, sway, phase: Double }
    private static let bubbles: [Bubble] = (0..<18).map { i in
        func n(_ k: Int) -> Double { let v = abs(sin(Double(i * 37 + k * 91) * 12.9898) * 43758.5453); return v - v.rounded(.down) }
        return Bubble(x: n(1), r: 4 + n(2) * 13, speed: 0.045 + n(3) * 0.06, sway: 8 + n(4) * 16, phase: n(5))
    }

    var body: some View {
        let side: CGFloat = 188
        ZStack {
            TimelineView(.animation(minimumInterval: 1 / 30, paused: still)) { time in
                let t = still ? 3 : time.date.timeIntervalSinceReferenceDate
                ZStack {
                    Canvas { ctx, size in
                        for b in Self.bubbles {
                            let k = (t * b.speed + b.phase).truncatingRemainder(dividingBy: 1)
                            let y = size.height * (1.06 - 1.16 * k), x = size.width * b.x + sin(t * 0.9 + b.phase * 9) * b.sway
                            let fade = min(1, min(k / 0.15, (1 - k) / 0.2))
                            let box = CGRect(x: x - b.r, y: y - b.r, width: b.r * 2, height: b.r * 2)
                            ctx.fill(Path(ellipseIn: box), with: .radialGradient(Gradient(colors: [PageTone.points.opacity(0.02 * fade), PageTone.points.opacity(0.16 * fade)]), center: CGPoint(x: x, y: y), startRadius: b.r * 0.3, endRadius: b.r))
                            ctx.stroke(Path(ellipseIn: box), with: .color(PageTone.points.opacity(0.26 * fade)), lineWidth: 0.9)
                            ctx.fill(Path(ellipseIn: CGRect(x: x - b.r * 0.55, y: y - b.r * 0.62, width: b.r * 0.42, height: b.r * 0.3)), with: .color(.white.opacity(0.6 * fade)))
                        }
                    }
                    big(t, side)
                        .scaleEffect(x: 1 + 0.014 * sin(t * 1.7), y: 1 - 0.014 * sin(t * 1.7))
                        .offset(y: sin(t * 0.8) * 4)
                }
            }
            VStack(spacing: -4) {
                Text(verbatim: "\(shown)").font(.fixed(58, .heavy)).tracking(-2).contentTransition(.numericText(value: Double(shown))).lineLimit(1).minimumScaleFactor(0.5)
                Text(T("Punkte frei")).font(.fixed(15, .semibold)).opacity(0.9)
            }
            .foregroundStyle(Palette.ink).frame(width: side - 40)
        }
        .onAppear { rise() }
        .onChange(of: points) { _, _ in rise() }
        .accessibilityElement(children: .ignore).accessibilityLabel(T("%d Punkte", points))
    }

    private func rise() {
        if still { level = part; shown = points; return }
        withAnimation(.easeInOut(duration: 1.6).delay(0.2)) { level = part }
        withAnimation(.snappy(duration: 1.1).delay(0.35)) { shown = points }
    }

    private func big(_ t: Double, _ side: CGFloat) -> some View {
        let rim = AngularGradient(colors: [Color(hex: 0xFFC4E4), Color(hex: 0xB9A6FF), Color(hex: 0x9FE3FF), Color(hex: 0xFFF0C2), Color(hex: 0xFFC4E4)], center: .center, angle: .degrees(t * 14))
        return ZStack {
            Circle().fill(RadialGradient(colors: [PageTone.points.opacity(0.03), PageTone.points.opacity(0.12)], center: .center, startRadius: side * 0.2, endRadius: side * 0.5))
            ZStack {
                Wave(level: level, phase: t * 1.4, swing: 5).fill(PageTone.points.opacity(0.13))
                Wave(level: level, phase: t * 1.9 + 2, swing: 4).fill(LinearGradient(colors: [PageTone.points.opacity(0.30), PageTone.points.opacity(0.12)], startPoint: .top, endPoint: .bottom))
            }
            .clipShape(Circle())
            Circle().strokeBorder(rim, lineWidth: 9).blur(radius: 5).opacity(0.75).clipShape(Circle())
            Circle().strokeBorder(rim, lineWidth: 1.4).opacity(0.9)
            Ellipse().fill(.white.opacity(0.55)).frame(width: side * 0.25, height: side * 0.12).rotationEffect(.degrees(-34)).blur(radius: 5).offset(x: -side * 0.25, y: -side * 0.32)
            Ellipse().fill(.white.opacity(0.35)).frame(width: side * 0.1, height: side * 0.05).rotationEffect(.degrees(-34)).blur(radius: 2).offset(x: side * 0.28, y: side * 0.31)
        }
        .frame(width: side, height: side)
    }

    /// Wasserstand mit einer ruhigen Welle.
    private struct Wave: Shape {
        var level: Double
        let phase: Double
        let swing: Double
        var animatableData: Double { get { level } set { level = newValue } }
        func path(in r: CGRect) -> Path {
            var p = Path()
            let y = r.maxY - r.height * CGFloat(max(0.05, min(1, level)))
            p.move(to: CGPoint(x: r.minX, y: r.maxY))
            for i in 0...24 {
                let k = Double(i) / 24
                p.addLine(to: CGPoint(x: r.minX + r.width * CGFloat(k), y: y + CGFloat(sin(k * 6.6 + phase) * swing)))
            }
            p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
            p.closeSubpath()
            return p
        }
    }
}

/// Gutschein: abgerundet, an der Abrisskante oben und unten eingekerbt.
struct TicketShape: Shape {
    let cut: CGFloat
    func path(in r: CGRect) -> Path {
        let notch: CGFloat = 8
        return Path(roundedRect: r, cornerRadius: 24, style: .continuous)
            .subtracting(Path(ellipseIn: CGRect(x: r.minX + cut - notch, y: r.minY - notch, width: notch * 2, height: notch * 2)))
            .subtracting(Path(ellipseIn: CGRect(x: r.minX + cut - notch, y: r.maxY - notch, width: notch * 2, height: notch * 2)))
    }
}

/// Ein Erfolg: leuchtet, sobald er geschafft ist; vorher liegt er grau im Grund.
struct TrophyTile: View {
    let trophy: GameTrophy
    var size: CGFloat = 72
    private static let tones = [PageTone.points, PageTone.ideas, PageTone.keys, PageTone.live, PageTone.messages, PageTone.ai]
    private var tone: Color { Self.tones[trophy.id.unicodeScalars.reduce(0) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF } % Self.tones.count] }
    var body: some View {
        if trophy.unlocked == true {
            ToneTile(size: size, mark: tone) { Text(trophy.glyph ?? "★").font(.fixed(size * 0.40, .heavy)).tracking(-size * 0.012).lineLimit(1).minimumScaleFactor(0.5).frame(width: size * 0.8) }
        } else {
            RoundedRectangle(cornerRadius: size * 0.32, style: .continuous).fill(Palette.fill).frame(width: size, height: size).overlay { SunkIcon(name: "pokal", size: size * 0.5) }
        }
    }
}

private struct TrophySheet: View {
    let trophy: GameTrophy
    var body: some View {
        VStack(spacing: 16) {
            TrophyTile(trophy: trophy, size: 112).padding(.top, 14)
            VStack(spacing: 4) {
                Text(trophy.title ?? "").font(.pt(24, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                Text(trophy.hint ?? "").font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                Text(trophy.unlocked == true ? (trophy.at.flatMap { ISODate.parse($0) }.map { T("Geschafft am %@", Fmt.date($0)) } ?? T("Geschafft")) : T("Noch offen")).font(.pt(15, .semibold)).foregroundStyle(trophy.unlocked == true ? PageTone.points : Palette.faint).padding(.top, 6)
            }
            .multilineTextAlignment(.center)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 28).frame(maxWidth: .infinity)
        .sheetGround()
    }
}

// MARK: - Sind Punkte an?

/// Ob es in der gewählten Firma Punkte und Belohnungen gibt (Stefan, 02.01.2027: „anfangs entscheidet der Admin, ob sie an sind").
/// Die Leitung sieht ihre Seite immer: dort schaltet sie ein. Das Team sieht Punkte nur, wenn sie an sind, sonst nichts davon:
/// keine Karte auf „Heute", keine Zeile in „Mehr", keine Kachel im Schnellzugriff. Gefragt wird einmal je Konto und Firma
/// (`api/game/me`, davor der gemerkte Stand), nie im Takt.
@MainActor
final class RewardsGate: ObservableObject {
    static let shared = RewardsGate()
    /// nil: noch nicht bekannt. Dann sieht das Team vorerst nichts.
    @Published private(set) var on: Bool?
    private var asked = ""

    /// Stehen Punkte für diese Person da?
    func shows(_ state: AppState) -> Bool {
        switch state.lens {
        case .admin: return true
        case .client: return false
        case .worker: return on == true
        }
    }

    func set(_ value: Bool) { if on != value { on = value } }

    func load(_ state: AppState) async {
        guard let firm = state.company?.company?.id else {
            if on != nil { on = nil }
            asked = ""
            return
        }
        let key = (state.me?.email ?? "").lowercased() + "|" + firm
        guard asked != key else { return }
        asked = key
        if let c = state.api.cached(GameMe.self, key: "game") { set(c.enabled != false) } else if on != nil { on = nil }
        if let r: GameMe = try? await state.api.get("api/game/me", cacheKey: "game") { set(r.enabled != false) }
    }
}

// MARK: - Punkte-Chip auf Heute

/// Eigener Abschnitt am Ende von „Heute": Punkte, Stufe und wie weit es bis zur nächsten ist (Stefan, 26.12.2026, 08:32).
struct PointsChip: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var gate = RewardsGate.shared
    @State private var me: GameMe?

    var body: some View {
        // Der Stapel steht immer da, auch leer: sonst liefe das Laden nie, solange die Karte fehlt. Ohne Inhalt ist er null hoch.
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            // Erst wenn feststeht, dass die Leitung Punkte eingeschaltet hat (vorher blitzte die Karte kurz auf).
            if gate.shows(state), me?.enabled == true {
                Text(T("Punkte")).sectionHead()
                NavigationLink { RewardsView() } label: { card }.buttonStyle(PressStyle())
            }
        }
        .task {
            me = state.api.cached(GameMe.self, key: "game")
            if let r: GameMe = try? await state.api.get("api/game/me", cacheKey: "game") { me = r }
            if let me { gate.set(me.enabled != false) }
        }
    }

    /// Die Zahl groß, darunter die Stufe und was bis zur nächsten fehlt, oben rechts der Pokal, angeschnitten.
    /// Ohne Balken und ohne Farbe (Stefan, 26.12.2026, 22:38: „viel geiler, Linie raus").
    private var card: some View {
        let lv = me?.level
        let points = me?.available ?? me?.balance ?? 0
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(points, format: .number).font(.pt(46, .heavy)).tracking(-1.6).foregroundStyle(Palette.ink)
                    .contentTransition(.numericText(value: Double(points))).lineLimit(1).minimumScaleFactor(0.6)
                if let n = lv?.name { Text(n).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1) }
                if let next = lv?.nextName {
                    Text(T("Noch %d Punkte bis %@", lv?.toGo ?? 0, next)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85).padding(.top, 1)
                }
            }
            Spacer(minLength: 0)
        }
        .animation(.schifta, value: points)
        .padding(.leading, 20).padding(.vertical, 16).padding(.trailing, 92)
        .frame(maxWidth: .infinity, minHeight: 112, alignment: .leading)
        // Der Pokal ragt oben rechts zu einem Viertel über den Rand wie auf allen großen Karten (E1, Stefan, 28.12.2026, 15:35).
        .background { SunkGround().cutMark(112, radius: Metrics.cardRadius) { SunkIcon(name: "pokal", size: 112) } }
        .contentShape(Rectangle())
    }
}
