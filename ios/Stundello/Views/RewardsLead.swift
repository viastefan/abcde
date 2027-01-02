import SwiftUI

// MARK: - Prämien der Leitung (`GET/POST /api/game/admin`), Web: GameView.tsx

/// Was die Leitung auf der Punkte-Seite tut (31.12.2026): Anfragen entscheiden, Prämien anlegen und ändern, Belohnungen an oder aus.
/// Vorher ging das nur am Rechner, und die Mitteilung „Prämie angefragt" führte am iPhone ins Leere.
private struct GameAdmin: Decodable {
    struct Settings: Decodable { var enabled: Bool? }
    struct Ask: Decodable, Identifiable, Equatable {
        var id: String; var title: String?; var cost: Int?; var userEmail: String?; var userName: String?; var status: String?
    }
    var settings: Settings?
    var rewards: LossyList<GameReward>?
    var redemptions: LossyList<Ask>?
}

struct RewardsLead: View {
    @EnvironmentObject private var state: AppState
    /// Die Seite darüber lädt neu, wenn sich etwas geändert hat.
    let changed: () async -> Void
    @State private var data: GameAdmin?
    @State private var asking: ApproveAsk?
    @State private var editing: Edit?
    @State private var busy = false
    @State private var on = true
    private struct Edit: Identifiable { let id = UUID(); let reward: GameReward? }
    private struct Ok: Decodable {}

    private var asks: [GameAdmin.Ask] { (data?.redemptions?.items ?? []).filter { $0.status == "angefragt" } }
    /// Zugesagt, aber noch nicht übergeben.
    private var given: [GameAdmin.Ask] { (data?.redemptions?.items ?? []).filter { $0.status == "aktiv" } }
    private var rewards: [GameReward] { (data?.rewards?.items ?? []).sorted { ($0.cost ?? 0) < ($1.cost ?? 0) } }

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            if data != nil {
                if !asks.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 8) { Text(T("Anfragen")).sectionHead(); CountPill(asks.count) }
                        ForEach(asks) { ask($0) }
                    }
                }
                if !given.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text(T("Zugesagt")).sectionHead()
                        VStack(spacing: 0) { ForEach(given) { open($0) } }.padding(.vertical, 4).cardGround(26)
                    }
                }
                VStack(alignment: .leading, spacing: 12) {
                    Text(T("Prämien fürs Team")).sectionHead()
                    VStack(spacing: 0) {
                        if on { ForEach(rewards) { row($0) }; add }
                        Toggle(isOn: Binding(get: { on }, set: { flip($0) })) { Text(T("Belohnungen")).font(Typo.row).foregroundStyle(Palette.ink) }
                            .tint(Palette.switchOn).padding(.horizontal, 18).frame(minHeight: 56)
                    }
                    .padding(.vertical, 4).cardGround(26)
                }
            }
        }
        .task { await load() }
        .approveSheet($asking)
        .sheet(item: $editing) { e in RewardEditSheet(reward: e.reward) { await reload() }.fittedSheet() }
    }

    /// Eine Anfrage: wer, was, wie viele Punkte. Nur die oberste trägt die blaue Taste.
    private func ask(_ a: GameAdmin.Ask) -> some View {
        let who = a.userName ?? a.userEmail ?? ""
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Avatar(name: who, size: 44, email: a.userEmail)
                VStack(alignment: .leading, spacing: 1) {
                    Text(a.title ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
                    Text(Who.shown(who, a.userEmail) + ", " + T("%d Punkte", a.cost ?? 0)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            HStack(spacing: 8) {
                key(T("Ablehnen"), main: false) { decide(a, yes: false) }
                key(T("Bestätigen"), main: a.id == asks.first?.id) { decide(a, yes: true) }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
    }

    private func open(_ a: GameAdmin.Ask) -> some View {
        HStack(spacing: 12) {
            Avatar(name: a.userName ?? a.userEmail ?? "", size: 38, email: a.userEmail)
            VStack(alignment: .leading, spacing: 1) {
                Text(a.title ?? "").font(.pt(17, .medium)).foregroundStyle(Palette.ink)
                Text(Who.shown(a.userName ?? a.userEmail ?? "", a.userEmail)).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
            }
            .lineLimit(1)
            Spacer(minLength: 8)
            Button { Haptics.tap(); send(["action": "used", "redemptionId": a.id]) } label: {
                Text(T("Übergeben")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(busy)
        }
        .padding(.horizontal, 16).frame(minHeight: 60).environment(\.onCard, true)
    }

    private func row(_ r: GameReward) -> some View {
        Button { Haptics.tap(); editing = Edit(reward: r) } label: {
            HStack(spacing: 10) {
                Text(r.title ?? "").font(Typo.row).foregroundStyle(r.active == false ? Palette.soft : Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 8)
                Text(r.active == false ? T("Pausiert") : T("%d Punkte", r.cost ?? 0)).font(Typo.rowSmall).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
            }
            .padding(.horizontal, 18).frame(minHeight: 52).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var add: some View {
        Button { Haptics.tap(); editing = Edit(reward: nil) } label: {
            HStack(spacing: 10) {
                Image(systemName: "plus").font(.mark(15, .semibold)).foregroundStyle(Palette.ink).frame(width: 22)
                Text(T("Prämie anlegen")).font(Typo.row).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 18).frame(minHeight: 52).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func key(_ t: String, main: Bool, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(15, .semibold)).foregroundStyle(main ? Palette.keyGlyph : Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                .frame(maxWidth: .infinity, minHeight: 44).background(main ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }

    private func decide(_ a: GameAdmin.Ask, yes: Bool) {
        let who = a.userName ?? a.userEmail ?? ""
        asking = ApproveAsk(title: yes ? T("Prämie bestätigen?") : T("Prämie ablehnen?"), name: who, email: a.userEmail, line: a.title,
                            rows: [(T("Punkte"), "\(a.cost ?? 0)")],
                            effects: yes ? [T("Die Punkte werden abgezogen."), T("%@ bekommt Bescheid.", who)] : [T("Die Punkte bleiben auf dem Konto."), T("%@ bekommt Bescheid.", who)],
                            button: yes ? T("Bestätigen") : T("Ablehnen")) {
            send(["action": "decide", "redemptionId": a.id, "decision": yes ? "bestaetigt" : "abgelehnt"])
        }
    }

    private func flip(_ v: Bool) {
        let old = on
        withAnimation(.schifta) { on = v }
        // Was das Team von Punkten sieht, hängt an diesem Schalter (RewardsGate).
        RewardsGate.shared.set(v)
        send(["action": "settings", "settings": ["enabled": v]]) { withAnimation(.schifta) { on = old }; RewardsGate.shared.set(old) }
    }

    private func send(_ body: [String: Any], failed: (() -> Void)? = nil) {
        guard !busy else { failed?(); return }
        busy = true
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/game/admin", body: body); Haptics.notify(.success); await reload() }
            catch { failed?(); state.notice = state.handle(error); await load() }
        }
    }

    private func reload() async { await load(); await changed() }
    private func load() async {
        do { let r: GameAdmin = try await state.api.get("api/game/admin"); withAnimation(.schifta) { data = r; on = r.settings?.enabled != false } }
        catch { if !(error is CancellationError) { state.notice = state.handle(error) } }
    }
}

/// Eine Prämie anlegen oder ändern: Name, Punkte, ein Satz dazu.
private struct RewardEditSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let reward: GameReward?
    let done: () async -> Void
    @State private var title = ""
    @State private var cost = ""
    @State private var text = ""
    @State private var active = true
    @State private var busy = false
    @State private var error: String?
    @State private var askDelete = false
    private struct Ok: Decodable {}

    private var points: Int? { Int(cost.trimmingCharacters(in: .whitespaces)).flatMap { (1...100_000).contains($0) ? $0 : nil } }
    private var ready: Bool { !title.trimmingCharacters(in: .whitespaces).isEmpty && points != nil }

    var body: some View {
        FormSheet(title: reward == nil ? T("Neue Prämie") : T("Prämie ändern"), button: T("Speichern"), ready: ready, busy: busy, error: error, go: save) {
            VStack(spacing: 10) {
                TextField(T("Zum Beispiel Kinogutschein"), text: $title).fieldStyle()
                TextField(T("Punkte"), text: $cost).keyboardType(.numberPad).fieldStyle()
                TextField(T("Ein Satz dazu (freiwillig)"), text: $text, axis: .vertical).lineLimit(2...8).fieldStyle()
            }
            if reward != nil {
                Toggle(isOn: $active) { Text(T("Einlösbar")).font(Typo.row).foregroundStyle(Palette.ink) }
                    .tint(Palette.switchOn).padding(.horizontal, 18).frame(minHeight: 56).cardGround(24)
                Button { askDelete = true } label: {
                    Text(T("Prämie löschen")).font(Typo.strong).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(busy)
            }
        }
        .onAppear {
            guard let r = reward else { return }
            title = r.title ?? ""; cost = r.cost.map { "\($0)" } ?? ""; text = r.description ?? r.detail ?? ""; active = r.active != false
        }
        .confirmationDialog(T("Prämie löschen?"), isPresented: $askDelete, titleVisibility: .visible) {
            Button(T("Löschen"), role: .destructive) { if let r = reward { send(["action": "reward-delete", "id": r.id]) } }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    private func save() {
        guard ready, let points else { return }
        var body: [String: Any] = ["action": reward == nil ? "reward-create" : "reward-update", "title": title.trimmingCharacters(in: .whitespaces),
                                   "cost": points, "description": text.trimmingCharacters(in: .whitespacesAndNewlines), "active": active]
        if let r = reward { body["id"] = r.id }
        send(body)
    }

    private func send(_ body: [String: Any]) {
        guard !busy else { return }
        busy = true; error = nil
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/game/admin", body: body); Haptics.notify(.success); await done(); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
