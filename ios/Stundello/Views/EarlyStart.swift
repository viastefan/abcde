import SwiftUI

// Vor der geplanten Zeit anfangen (Stefan, 01.01.2027, 14:24): „Jetzt schon starten?", kurze Anfrage an die Leitung, sie bekommt eine
// Mitteilung und gibt frei. Nello prüft Plan und Ruhezeit und fragt einmal nach, wenn niemand antwortet. Server: api/shifts/release.

/// Eine Bitte um einen früheren Start, meine oder (Leitung) die aus dem Team.
struct EarlyAsk: Decodable, Identifiable, Equatable {
    struct Plan: Decodable, Equatable { var entryId: String; var date: String; var startTime: String; var endTime: String? }
    struct Check: Decodable, Equatable { var ok: Bool; var text: String }
    var id: String
    var userName: String?
    var userEmail: String?
    var site: String?
    var why: String?
    var whyText: String?
    var note: String?
    var distanceM: Double?
    var plan: Plan?
    var check: Check?
    var remindedAt: String?
    var at: String?
    var status: String?
    var byName: String?
    var usedAt: String?
    var canPin: Bool?
}

@MainActor
final class EarlyStore: ObservableObject {
    static let shared = EarlyStore()
    @Published private(set) var mine: EarlyAsk?
    @Published private(set) var open: [EarlyAsk] = []
    private struct Look: Decodable { var open: LossyList<EarlyAsk>?; var mine: EarlyAsk? }

    /// Meine noch nicht eingelöste Bitte zu genau diesem Einsatz.
    func ask(_ entry: ScheduleEntry?) -> EarlyAsk? {
        guard let m = mine, m.why == "frueher", m.usedAt == nil, let e = entry, m.plan?.entryId == e.id else { return nil }
        return m
    }
    func load(_ state: AppState) async {
        guard !state.isDemo, state.lens != .client, let r: Look = try? await state.api.get("api/shifts/release") else { return }
        withAnimation(.schifta) { mine = r.mine; open = r.open?.items ?? [] }
    }
    func drop(_ id: String) { withAnimation(.schifta) { open.removeAll { $0.id == id } } }
    #if DEBUG
    func show(_ rows: [EarlyAsk]) { open = rows }
    #endif
}

/// Das Fenster in der Mitte: zwei Zeiten nebeneinander, eine klare Frage, danach Nello, der sich kümmert.
struct EarlyPopup: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.closePopup) private var close
    @ObservedObject private var store = EarlyStore.shared
    let entry: ScheduleEntry
    let starts: Date
    /// Freigegeben oder selbst Leitung: nach dem Schließen geht es mit dem Start weiter.
    let start: () -> Void

    private enum Stage { case ask, wait, free, no }
    @State private var stage: Stage = .ask
    @State private var busy = false
    @State private var fail: String?
    @State private var check: EarlyAsk.Check?
    @State private var again = false
    init(entry: ScheduleEntry, starts: Date, sample: Int = 0, start: @escaping () -> Void) {
        self.entry = entry; self.starts = starts; self.start = start
        if sample == 1 { _stage = State(initialValue: .wait); _check = State(initialValue: .init(ok: true, text: "Plan und Ruhezeit passen.")) }
        if sample == 2 { _stage = State(initialValue: .free) }
    }

    private var lead: Bool { state.lens == .admin }
    private var site: String { entry.place(state.sites) }
    private var who: String {
        if let n = store.ask(entry)?.byName, !n.isEmpty { return n.split(separator: " ").first.map(String.init) ?? n }
        return state.leadPerson?.name == nil ? T("Deine Leitung") : state.leadFirstName
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                if stage == .wait { AvenIris(size: 84, mood: .thinking).allowsHitTesting(false).transition(.scale(scale: 0.7).combined(with: .opacity)) }
                else if stage == .free || stage == .no { NelloFigure(size: 104, cheer: stage == .free ? 1 : 0, waves: stage == .free).transition(.scale(scale: 0.7).combined(with: .opacity)) }
                else if !site.isEmpty { SitePhotoBadge(name: site, size: 64) }
            }
            .frame(minHeight: 64)
            Text(title).font(.pt(25, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .padding(.top, 14).accessibilityAddTraits(.isHeader).contentTransition(.opacity)
            if let line { Text(line).font(.pt(16, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.top, 4) }
            times.padding(.top, 18)
            if let check, stage == .wait {
                HStack(spacing: 8) {
                    Image(systemName: check.ok ? "checkmark" : "exclamationmark").font(.mark(14, .bold)).foregroundStyle(check.ok ? TagTone.green.ink : TagTone.yellow.ink)
                    Text(T("Nello hat geprüft: %@", check.text).neat).font(.pt(15, .medium)).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
                .background(check.ok ? TagTone.green.fill : TagTone.yellow.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).padding(.top, 10)
            }
            if let fail {
                Text(fail).font(.pt(15, .medium)).foregroundStyle(Palette.danger).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 20, style: .continuous)).padding(.top, 10)
            }
            keys.padding(.top, 18)
        }
        .frame(maxWidth: .infinity)
        .animation(.spring(response: 0.45, dampingFraction: 0.85), value: stage)
        .task { if stage == .ask { await store.load(state); take() } }
        .task(id: stage) {
            // Nur solange das Fenster offen ist und gewartet wird: alle acht Sekunden nachsehen.
            guard stage == .wait, !state.isDemo else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(8))
                if Task.isCancelled { return }
                await store.load(state); take()
                await remind()
            }
        }
    }

    private var title: String {
        switch stage {
        case .ask: return T("Jetzt schon starten?")
        case .wait: return T("%@ ist gefragt", who)
        case .free: return T("Du kannst starten")
        case .no: return T("Bitte wie geplant")
        }
    }
    private var line: String? {
        switch stage {
        case .ask: return lead ? T("Geplant ist es später.") : T("Ist das mit %@ abgestimmt? Ich frage kurz an.", who)
        case .wait: return again ? T("Ich habe gerade noch einmal nachgefragt.") : T("Du bekommst eine Mitteilung, sobald die Antwort da ist.")
        case .free: return T("%@ hat es freigegeben.", who)
        case .no: return T("%@ möchte, dass du zur geplanten Zeit anfängst.", who)
        }
    }

    /// Jetzt und geplant nebeneinander, dazwischen, wie viel früher es wäre.
    private var times: some View {
        EverySecond { now in
            HStack(spacing: 0) {
                time(T("Jetzt"), now, strong: true)
                Text(ShiftCard.brief(max(1, Int(starts.timeIntervalSince(now) / 60)))).font(.pt(14, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                    .padding(.horizontal, 11).frame(height: 28).background(Palette.popup, in: Capsule()).contentTransition(.numericText())
                time(T("Geplant"), starts, strong: false)
            }
            .padding(.vertical, 14).background(Palette.popupKey, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(T("Geplant ist %@ Uhr.", Fmt.time(starts)))
    }
    private func time(_ label: String, _ d: Date, strong: Bool) -> some View {
        VStack(spacing: 1) {
            Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
            Text(Fmt.time(d)).font(.fixed(29, .heavy)).tracking(-1).monospacedDigit().foregroundStyle(strong ? Palette.ink : Palette.soft).contentTransition(.numericText())
        }
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder private var keys: some View {
        switch stage {
        case .ask:
            if lead { PopupKeys(title: T("Jetzt starten"), tone: .go) { Haptics.firm(); close(); start() } }
            else {
                HStack(spacing: 10) {
                    Button { Haptics.tap(); close() } label: { grey(T("Abbrechen")) }
                    Button { Task { await ask() } } label: { if busy { ProgressView().tint(Palette.ink).frame(maxWidth: .infinity, minHeight: 50).background(Palette.action, in: Capsule()) } else { grey(T("Anfragen"), main: true) } }.disabled(busy)
                }
                .buttonStyle(PressStyle())
            }
        case .free: PopupKeys(title: T("Jetzt starten"), tone: .go) { Haptics.firm(); close(); start() }
        case .wait, .no: Button { Haptics.tap(); close() } label: { grey(T("In Ordnung")) }.buttonStyle(PressStyle())
        }
    }
    private func grey(_ t: String, main: Bool = false) -> some View {
        Text(t).font(.pt(17, .semibold)).foregroundStyle(main ? Palette.keyGlyph : Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, minHeight: 50).background(main ? Palette.action : Palette.popupKey, in: Capsule()).contentShape(Capsule())
    }

    /// Steht schon eine Antwort oder eine offene Bitte da, zeigt das Fenster gleich den Stand.
    private func take() {
        guard !lead, let m = store.ask(entry) else { return }
        check = m.check; again = m.remindedAt != nil
        let next: Stage = m.status == "frei" ? .free : m.status == "nein" ? .no : .wait
        if next != stage { if next == .free { Haptics.notify(.success) }; stage = next }
    }
    private func ask() async {
        busy = true; fail = nil
        defer { busy = false }
        struct R: Decodable { struct Rel: Decodable { var id: String; var check: EarlyAsk.Check? }; var release: Rel? }
        do {
            let r: R = try await state.api.request("POST", "api/shifts/release", body: ["why": "frueher", "entryId": entry.id, "site": site])
            check = r.release?.check
            Haptics.notify(.success)
            stage = .wait
            await store.load(state)
        } catch { Haptics.notify(.error); fail = error.localizedDescription }
    }
    /// Nach fünf Minuten ohne Antwort fragt Nello die Leitung genau einmal nach.
    private func remind() async {
        guard !again, let m = store.ask(entry), m.status == "offen", let at = ISODate.parse(m.at ?? ""), Date().timeIntervalSince(at) > 305 else { return }
        struct R: Decodable { var asked: Bool? }
        if let r: R = try? await state.api.request("POST", "api/shifts/release", body: ["again": m.id]), r.asked == true { withAnimation(.schifta) { again = true } }
    }
}

/// Leitung: Wer möchte früher anfangen oder steht nicht am Objekt? Eine Karte je Bitte ganz oben auf „Heute", entschieden mit einem Tipp.
struct StartAsks: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = EarlyStore.shared
    @State private var busy: String?

    var body: some View {
        VStack(spacing: 10) { ForEach(store.open) { a in card(a) } }
            .task(id: state.livePulse) { await store.load(state) }
    }

    private func first(_ a: EarlyAsk) -> String { (a.userName ?? "").split(separator: " ").first.map(String.init) ?? T("Jemand") }
    private func line(_ a: EarlyAsk) -> String {
        if let p = a.plan { return [a.site ?? "", T("geplant %@ Uhr", p.startTime)].filter { !$0.isEmpty }.joined(separator: ", ") }
        return [a.site ?? "", a.distanceM.map { T("%@ entfernt", FarStartSheet.far($0)) } ?? "", a.whyText ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    private func card(_ a: EarlyAsk) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 13) {
                Avatar(name: a.userName ?? "", size: 46, email: a.userEmail, opens: false, live: false)
                VStack(alignment: .leading, spacing: 2) {
                    Text(a.why == "frueher" ? T("%@ möchte jetzt schon anfangen", first(a)) : T("%@ möchte starten, ist aber nicht am Objekt", first(a))).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(line(a).neat).font(Typo.small).foregroundStyle(Palette.soft)
                    if let n = a.note, !n.isEmpty { Text("„" + n + "“").font(Typo.small).foregroundStyle(Palette.ink) }
                    if let c = a.check { StateTag(text: c.ok ? T("Nello: passt in den Plan") : T("Nello: bitte ansehen"), tone: c.ok ? .green : .yellow).padding(.top, 6) }
                    if let c = a.check, !c.ok { Text(c.text.neat).font(Typo.small).foregroundStyle(Palette.soft) }
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            HStack(spacing: 10) {
                key(T("Nein"), Palette.fill, Palette.ink) { decide(a, false) }
                key(T("Freigeben"), Palette.go, .white) { decide(a, true) }
            }
            .disabled(busy != nil).opacity(busy == a.id ? 0.6 : 1)
        }
        .padding(16).cardGround(28).transition(.scale(scale: 0.96).combined(with: .opacity))
    }
    private func key(_ t: String, _ ground: Color, _ ink: Color, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.firm(); go() } label: { Text(t).font(Typo.strong).foregroundStyle(ink).frame(maxWidth: .infinity, minHeight: 46).background(ground, in: Capsule()).contentShape(Capsule()) }.buttonStyle(PressStyle())
    }
    private func decide(_ a: EarlyAsk, _ ok: Bool) {
        busy = a.id
        struct R: Decodable { struct Rel: Decodable { var status: String? }; var release: Rel? }
        Task {
            do {
                let _: R = try await state.api.request("PATCH", "api/shifts/release", body: ["id": a.id, "ok": ok])
                Haptics.notify(.success); store.drop(a.id)
                state.notice = ok ? T("%@ kann jetzt starten.", first(a)) : T("%@ weiß Bescheid.", first(a))
            } catch { state.notice = state.handle(error); await store.load(state) }
            busy = nil
        }
    }
}

extension ScheduleEntry {
    /// Geplanter Beginn als Zeitpunkt.
    var startsAt: Date? {
        guard let d = date, let day = Fmt.date(fromDayKey: d), let m = ShiftCard.minutes(startTime) else { return nil }
        return Calendar.current.date(bySettingHour: m / 60, minute: m % 60, second: 0, of: day)
    }
}
