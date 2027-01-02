import SwiftUI

// „Ausfall und Planung" nativ (Stefan, 15.12.2026), vorher eine Web-Ansicht.
// Oben, was Aven bei einem Ausfall tun soll, dann laufende Ausfälle, der Plan der
// Woche mit offenen Vorschlägen, der Bedarf je Objekt und wer wann kann.
// Server: /api/autopilot, /api/automations, /api/admin/assignment-runs,
// /api/admin/demands, /api/admin/planning-settings. Wie AssignView und AutopilotPanel.

struct PilotEvent: Decodable, Identifiable, Equatable {
    struct Other: Decodable, Equatable, Identifiable { var email: String; var name: String; var reasons: [String]?; var id: String { email } }
    struct Move: Decodable, Equatable, Identifiable {
        struct Entry: Decodable, Equatable { var date: String?; var startTime: String?; var endTime: String?; var title: String?; var label: String?
            var place: String { (label ?? "").isEmpty ? (title ?? "") : (label ?? "") } }
        var id: String
        var entry: Entry
        var fromName: String?
        /// "vorschlag" | "offen" | "gebucht" | "zurueck" | "markt" (jemand aus dem Marktplatz übernimmt)
        var state: String
        var toEmail: String?
        var toName: String?
        var reasons: [String]?
        var others: [Other]?
        /// Auftrag im Marktplatz für diesen Einsatz.
        var gigId: String?
    }
    var id: String
    var personName: String
    var personEmail: String
    var from: String
    var to: String
    var undoneAt: String?
    var moves: [Move]
}

struct PlanRun: Decodable, Identifiable, Equatable {
    struct Candidate: Decodable, Equatable, Identifiable { var email: String; var name: String; var reasons: [String]?; var id: String { email } }
    struct Proposal: Decodable, Equatable, Identifiable {
        var id: String
        var date: String
        var startTime: String
        var endTime: String?
        var siteName: String?
        var candidates: [Candidate]?
        var status: String
    }
    var id: String
    var status: String
    var proposals: [Proposal]
}

struct SiteDemand: Decodable, Identifiable, Equatable {
    var id: String
    var siteName: String
    var weekdays: [Int]
    var startTime: String
    var endTime: String
    var headcount: Int
    var active: Bool?
}

@MainActor
final class PlanningModel: ObservableObject {
    struct Person: Decodable, Equatable, Identifiable { var name: String; var email: String; var id: String { email } }
    struct Pilot: Decodable { var mode: String?; var weekPlan: Bool?; var tarif: String?; var canSet: Bool?; var today: String?; var events: LossyList<PilotEvent>?; var people: LossyList<Person>? }
    private struct Runs: Decodable { var runs: LossyList<PlanRun>? }
    private struct Demands: Decodable { var demands: LossyList<SiteDemand>? }
    private struct Made: Decodable { struct Run: Decodable { var proposals: LossyList<PlanRun.Proposal>? }; var booked: Int?; var open: Int?; var created: Int?; var run: Run? }
    struct Day: Decodable, Equatable { var date: String; var status: String }
    private struct Strip: Decodable { var days: [Day]? }
    private struct Ok: Decodable {}

    @Published var mode = ""
    @Published var weekPlan = false
    @Published var tarif = ""
    @Published var canSet = false
    @Published var events: [PilotEvent] = []
    @Published var people: [Person] = []
    @Published var runs: [PlanRun] = []
    @Published var demands: [SiteDemand] = []
    @Published var strips: [String: [Day]] = [:]
    @Published var loaded = false
    @Published var busy = ""
    @Published var note = ""
    private let api = APIClient.shared

    var ultra: Bool { tarif == "ultra" }
    var live: [PilotEvent] {
        let today = Fmt.dayKey(Date())
        return events.filter { e in e.undoneAt == nil && e.to >= today && e.moves.contains { ($0.entry.date ?? "") >= today } }
    }
    struct OpenRow: Identifiable { var run: String; var item: PlanRun.Proposal; var id: String { run + item.id } }
    var open: [OpenRow] {
        var out: [OpenRow] = []
        for r in runs where r.status != "abgeschlossen" && r.status != "verworfen" {
            for p in r.proposals where p.status == "vorgeschlagen" { out.append(OpenRow(run: r.id, item: p)) }
        }
        return out.sorted { ($0.item.date, $0.item.startTime) < ($1.item.date, $1.item.startTime) }
    }

    func load() async {
        if let p: Pilot = try? await api.get("api/autopilot") {
            withAnimation(.schifta) {
                mode = p.mode ?? "aus"; weekPlan = p.weekPlan ?? false; tarif = p.tarif ?? "free"; canSet = p.canSet ?? false
                events = p.events?.items ?? []; people = p.people?.items ?? []
            }
        }
        if ultra {
            if let r: Runs = try? await api.get("api/admin/assignment-runs") { withAnimation(.schifta) { runs = r.runs?.items ?? [] } }
            if let d: Demands = try? await api.get("api/admin/demands") { withAnimation(.schifta) { demands = d.demands?.items ?? [] } }
        }
        withAnimation(.schifta) { loaded = true }
        guard ultra else { return }
        for p in people where strips[p.email] == nil {
            let path = "api/admin/members/" + (p.email.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? p.email) + "/availability"
            if let s: Strip = try? await api.get(path) { withAnimation(.schifta) { strips[p.email] = s.days ?? [] } }
        }
    }

    /// Führt eine Änderung aus, lädt neu und sagt bei einem Fehler, woran es lag.
    private func run(_ key: String, _ work: () async throws -> String?) async {
        busy = key; note = ""
        do {
            let said = try await work()
            Haptics.notify(.success)
            await load()
            withAnimation(.schifta) { note = said ?? "" }
        } catch {
            Haptics.notify(.error)
            withAnimation(.schifta) { note = (error as? LocalizedError)?.errorDescription ?? T("Das hat nicht geklappt. Versuch es gleich noch einmal.") }
        }
        busy = ""
    }

    func set(_ body: [String: Any], _ key: String) async {
        await run(key) { let _: Ok = try await api.request("PUT", "api/automations", body: body); return nil }
    }
    func pilot(_ body: [String: Any], _ key: String) async {
        await run(key) { let _: Ok = try await api.request("POST", "api/autopilot", body: body); return nil }
    }
    func plan(from: Date, book: Bool) async {
        let end = Calendar.current.date(byAdding: .day, value: 6, to: from) ?? from
        var body: [String: Any] = ["from": Fmt.dayKey(from), "to": Fmt.dayKey(end)]
        if book { body["action"] = "auto" }
        let send = body
        await run(book ? "auto" : "vorschlag") {
            let r: Made = try await api.request("POST", "api/admin/assignment-runs", body: send)
            if book {
                let n = r.booked ?? 0, left = r.open ?? 0
                if n == 0 && left == 0 { return T("Diese Woche ist schon alles besetzt.") }
                return n == 0 ? T("Für %d Einsätze ist niemand frei.", left) : left == 0 ? T("%d Einsätze eingeteilt. Das Team weiß Bescheid.", n) : T("%d Einsätze eingeteilt, %d noch offen.", n, left)
            }
            return (r.run?.proposals?.items ?? []).isEmpty ? T("Diese Woche ist schon alles besetzt.") : nil
        }
    }
    func decide(_ runId: String, _ p: PlanRun.Proposal, _ decision: String, email: String? = nil) async {
        var body: [String: Any] = ["action": "decide", "runId": runId, "proposalId": p.id, "decision": decision]
        if let email { body["chosenEmail"] = email }
        let send = body
        await run(p.id) { let _: Ok = try await api.request("POST", "api/admin/assignment-runs", body: send); return nil }
    }
    func derive() async {
        await run("ableiten") {
            let r: Made = try await api.request("POST", "api/admin/demands", body: ["action": "derive"])
            return (r.created ?? 0) > 0 ? nil : T("Alle Putzpläne sind schon übernommen.")
        }
    }
    func add(_ body: [String: Any]) async -> Bool {
        do { let _: Ok = try await api.request("POST", "api/admin/demands", body: body); Haptics.notify(.success); await load(); return true }
        catch { Haptics.notify(.error); return false }
    }
    func remove(_ d: SiteDemand) async {
        withAnimation(.schifta) { demands.removeAll { $0.id == d.id } }
        _ = try? await api.raw("DELETE", "api/admin/demands", query: ["id": d.id])
        await load()
    }
}

struct PlanningView: View {
    @EnvironmentObject private var state: AppState
    @StateObject private var m = PlanningModel()
    @State private var week = PlanningView.monday(Date())
    @State private var sheet: Pick?
    @State private var plans = false
    @State private var cheer = 0

    private enum Pick: Identifiable {
        case need, rules
        case proposal(String, PlanRun.Proposal)
        case move(String, PilotEvent.Move)
        var id: String {
            switch self {
            case .need: return "need"
            case .rules: return "rules"
            case .proposal(_, let p): return "p" + p.id
            case .move(let e, let mv): return "m" + e + mv.id
            }
        }
    }

    static func monday(_ d: Date) -> Date {
        let c = Calendar.current
        let back = (c.component(.weekday, from: d) + 5) % 7
        return c.startOfDay(for: c.date(byAdding: .day, value: -back, to: d) ?? d)
    }
    private func shift(_ n: Int) { Haptics.select(); withAnimation(.schifta) { week = Calendar.current.date(byAdding: .day, value: n * 7, to: week) ?? week; m.note = "" } }
    private var weekName: String {
        let now = PlanningView.monday(Date())
        let diff = Calendar.current.dateComponents([.day], from: now, to: week).day ?? 0
        return diff == 0 ? T("Diese Woche") : diff == 7 ? T("Nächste Woche") : diff == -7 ? T("Letzte Woche") : T("Woche")
    }
    private var weekSpan: String {
        let end = Calendar.current.date(byAdding: .day, value: 6, to: week) ?? week
        return week.formatted(.dateTime.day().month(.abbreviated)) + " " + T("bis") + " " + end.formatted(.dateTime.day().month(.abbreviated))
    }

    /// Nur eine blaue Taste: Ausfall zuerst, dann offene Vorschläge, dann der Wochenplan.
    private var mainKey: String {
        let today = Fmt.dayKey(Date())
        if let e = m.live.first(where: { $0.moves.contains { $0.state == "vorschlag" } }) { return "pilot-" + e.id }
        if state.marketOn {
            for e in m.live {
                if let mv = e.moves.first(where: { ($0.entry.date ?? "") >= today && $0.state == "offen" && $0.gigId == nil && $0.entry.startTime != nil && !($0.entry.endTime ?? "").isEmpty }) { return "markt-" + e.id + mv.id }
            }
        }
        guard m.ultra else { return "" }
        if let row = m.open.first { return "vorschlag-" + row.id }
        return m.demands.isEmpty ? "ableiten" : "woche"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.sectionGap) {
                if !m.loaded { SkeletonCards(count: 3, height: 150) } else {
                    ForEach(m.live) { out($0) }
                    modes
                    // Die ganze Woche in einem Satz (Stefan, 02.01.2027): Nello schlägt vor, hier gibt man nur frei oder ändert. Geht ab Plus.
                    if let site = state.sites.first?.name { NelloHint(say: [T("Plane nächste Woche %@", site), T("Sag den Einsatz morgen bei %@ ab", site)]) }
                    if m.ultra {
                        weekCard
                        if !m.open.isEmpty { proposals }
                        needs
                        team
                        rulesRow
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Ausfall und Planung"))
        .refreshable { await m.load() }
        .task { await m.load() }
        .sheet(item: $sheet) { s in
            Group {
                switch s {
                case .need: NeedSheet(m: m)
                case .rules: PlanRulesSheet()
                case .proposal(let run, let p):
                    PeoplePick(title: p.siteName ?? T("Einsatz"), sub: when(p.date, p.startTime, p.endTime),
                               list: candidates(p),
                               skip: T("Offen lassen"), onSkip: { Task { await m.decide(run, p, "offen-geblieben") } }) { mail in Task { await m.decide(run, p, "bestaetigt", email: mail) } }
                case .move(let event, let mv):
                    PeoplePick(title: mv.entry.place, sub: when(mv.entry.date ?? "", mv.entry.startTime ?? "", mv.entry.endTime), list: choices(event, mv), skip: nil, onSkip: {}) { mail in
                        Task { await m.pilot(["action": "confirm", "event": event, "move": mv.id, "email": mail], mv.id) }
                    }
                }
            }
            .presentationDetents([.medium, .fraction(0.88)]).schiftaSheet()
        }
        .alert(T("Dafür brauchst du Ultra"), isPresented: $plans) { Button(T("Verstanden"), role: .cancel) {} }
    }

    private func when(_ day: String, _ a: String, _ b: String?) -> String {
        let d = Fmt.date(fromDayKey: day).map { Calendar.current.isDateInToday($0) ? T("Heute") : Fmt.dayShort($0) } ?? day
        return d + ", " + a + ((b ?? "").isEmpty ? "" : " " + T("bis") + " " + (b ?? ""))
    }
    private func firstName(_ n: String) -> String { n.components(separatedBy: " ").first ?? n }
    private func title(_ t: String) -> some View { Text(t).sectionHead() }

    // MARK: Ausfall

    private func out(_ e: PilotEvent) -> some View {
        let today = Fmt.dayKey(Date())
        let waiting = e.moves.filter { $0.state == "vorschlag" }.count
        return Card(padding: 18, tint: e.moves.contains { $0.state != "gebucht" && $0.state != "markt" } ? Palette.tintCopper : nil) {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 14) {
                    Avatar(name: e.personName, size: 56, email: e.personEmail)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("%@ fällt aus", firstName(e.personName))).font(Typo.title).foregroundStyle(Palette.ink)
                        Text(AbsencesView.range(e.from, e.to)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                }
                ForEach(e.moves) { mv in
                    let past = (mv.entry.date ?? "") < today
                    HStack(spacing: 12) {
                        SitePhotoBadge(name: mv.entry.place, size: 46, mark: true)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(mv.entry.place).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(when(mv.entry.date ?? "", mv.entry.startTime ?? "", mv.entry.endTime)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
                        }
                        Spacer(minLength: 6)
                        Button { Haptics.tap(); sheet = .move(e.id, mv) } label: {
                            HStack(spacing: 7) {
                                if let n = mv.toName, mv.state != "zurueck" { Avatar(name: n, size: 30, email: mv.toEmail); Text(firstName(n)) }
                                else { Text(mv.state == "zurueck" ? firstName(e.personName) : T("Wählen")).padding(.leading, 8) }
                            }
                            .font(.pt(15, .bold)).foregroundStyle(Palette.ink).lineLimit(1)
                            .padding(.leading, 5).padding(.trailing, 14).frame(height: 42).background(Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(past || mv.state == "zurueck" || mv.state == "markt" || !m.busy.isEmpty)
                    }
                    .opacity(past ? 0.5 : 1)
                    if !past, mv.state == "markt" || mv.gigId != nil {
                        Text(mv.state == "markt" ? T("Aus dem Marktplatz") : T("Im Marktplatz angefragt")).font(Typo.small).foregroundStyle(Palette.soft).padding(.leading, 58).padding(.top, -12)
                    } else if state.marketOn, !past, mv.state == "offen" || mv.state == "vorschlag", let day = mv.entry.date, let a = mv.entry.startTime, let b = mv.entry.endTime, !b.isEmpty {
                        // Im Team frei: nur ein Weg daneben. Niemand frei: der Marktplatz sucht gleich mit.
                        MarketCoverBox(need: CoverNeed(site: mv.entry.place, date: day, start: a, end: b, event: e.id, move: mv.id), auto: mv.state == "offen", main: mainKey == "markt-" + e.id + mv.id) { Task { await m.load() } }
                    }
                }
                if waiting > 0 {
                    if mainKey == "pilot-" + e.id {
                        PrimaryButton(title: waiting == 1 ? T("So einteilen") : T("Alle %d einteilen", waiting), isLoading: m.busy == e.id) { Task { await m.pilot(["action": "confirm", "event": e.id], e.id) } }
                    } else {
                        QuietButton(title: waiting == 1 ? T("So einteilen") : T("Alle %d einteilen", waiting), isLoading: m.busy == e.id) { Task { await m.pilot(["action": "confirm", "event": e.id], e.id) } }
                    }
                } else if e.moves.contains(where: { $0.state == "gebucht" && ($0.entry.date ?? "") >= today }) {
                    Button { Haptics.tap(); Task { await m.pilot(["action": "undo", "event": e.id], e.id) } } label: {
                        Text(T("Umplanung zurücknehmen")).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 40)
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }

    private func why(_ r: [String]?) -> String { (r ?? []).prefix(2).joined(separator: ", ") }
    private func candidates(_ p: PlanRun.Proposal) -> [PickRow] { (p.candidates ?? []).map { c in PickRow(email: c.email, name: c.name, why: why(c.reasons)) } }
    private func choices(_ event: String, _ mv: PilotEvent.Move) -> [PickRow] {
        var skip: Set<String> = [(mv.toEmail ?? "").lowercased(), (m.events.first { $0.id == event }?.personEmail ?? "").lowercased()]
        var out: [PickRow] = []
        for o in mv.others ?? [] where !skip.contains(o.email.lowercased()) { out.append(PickRow(email: o.email, name: o.name, why: why(o.reasons))); skip.insert(o.email.lowercased()) }
        for p in m.people where !skip.contains(p.email.lowercased()) { out.append(PickRow(email: p.email, name: p.name, why: T("Vorher kurz fragen"))) }
        return out
    }

    private var modes: some View {
        // Neu gesetzt (Stefan, 31.12.2026, 03:52: „geiler darstellen"): Nello fragt selbst, darunter drei eigene Karten. Die gewählte
        // trägt den hellen Ton mit dunkler Schrift; vorher stand ihr Zeichen weiß auf Hellblau und war nicht zu sehen.
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 12) {
                NelloFigure(size: 84, cheer: cheer)
                Text(T("Was soll ich tun, wenn jemand ausfällt?")).font(.pt(22, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            VStack(spacing: 8) {
                modeRow("aus", "hand.raised", T("Nichts tun"), T("Du planst selbst um."), nil)
                modeRow("vorschlag", "person.2", T("Ersatz vorschlagen"), T("Nello sucht sofort, du bestätigst."), "team")
                modeRow("auto", "arrow.triangle.2.circlepath", T("Selbst umplanen"), T("Der Plan stellt sich um, alle wissen Bescheid."), "ultra")
            }
            if !m.canSet { Text(T("Das stellt die Inhaberin oder der Inhaber ein.")).font(Typo.small).foregroundStyle(Palette.soft) }
        }
    }
    private func modeRow(_ id: String, _ symbol: String, _ name: String, _ sub: String, _ needs: String?) -> some View {
        let on = m.mode == id
        let rank = ["free": 0, "team": 1, "ultra": 2]
        let locked = (rank[m.tarif] ?? 0) < (rank[needs ?? "free"] ?? 0)
        return Button {
            if locked { plans = true; return }
            guard !on else { return }
            Haptics.select()
            let before = m.mode
            withAnimation(.schifta) { m.mode = id }
            Task {
                await m.set(["sickMode": id], id)
                if !m.note.isEmpty { withAnimation(.schifta) { m.mode = before } } else { cheer += 1 }
            }
        } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.mark(18, .semibold)).foregroundStyle(Palette.ink)
                    .frame(width: 46, height: 46).background(on ? Palette.surface : Palette.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    Text(sub).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 4)
                if locked, let needs { TarifTag(tarif: needs) } else {
                    // Gewählt: voller Punkt. Kein Haken.
                    Circle().strokeBorder(on ? Palette.calm : Palette.ink.opacity(0.22), lineWidth: on ? 7 : 2).frame(width: 22, height: 22)
                }
            }
            .padding(.leading, 12).padding(.trailing, 16).padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
            .background {
                if on { RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Palette.picked) } else { Color.clear.cardGround(24) }
            }
            .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(PressStyle()).disabled(!m.canSet || !m.busy.isEmpty).accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Woche

    private var weekCard: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            title(T("Wochenplan"))
            Card(padding: 18) {
                VStack(spacing: 18) {
                    HStack {
                        arrow("chevron.backward", T("Woche davor")) { shift(-1) }
                        VStack(spacing: 1) {
                            Text(weekName).font(Typo.title).foregroundStyle(Palette.ink)
                            Text(weekSpan).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        .frame(maxWidth: .infinity).contentTransition(.opacity)
                        arrow("chevron.forward", T("Woche danach")) { shift(1) }
                    }
                    if !m.note.isEmpty { Text(m.note).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(14).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).transition(.opacity) }
                    VStack(spacing: 8) {
                        if mainKey == "woche" {
                            PrimaryButton(title: T("Woche planen"), isLoading: m.busy == "auto") { Task { await m.plan(from: week, book: true) } }
                        } else {
                            QuietButton(title: T("Woche planen"), isLoading: m.busy == "auto") { Task { await m.plan(from: week, book: true) } }
                        }
                        Button { Haptics.tap(); Task { await m.plan(from: week, book: false) } } label: {
                            Group { if m.busy == "vorschlag" { ProgressView() } else { Text(T("Erst Vorschläge zeigen")) } }
                                .font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 46)
                        }
                        .buttonStyle(PressStyle())
                    }
                    .disabled(!m.busy.isEmpty)
                    Toggle(isOn: Binding(get: { m.weekPlan }, set: { v in m.weekPlan = v; Task { await m.set(["weekPlan": v], "week") } })) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Nächste Woche von selbst planen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(T("Jeden Donnerstag, automatisch.")).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                    }
                    .tint(Palette.switchOn).disabled(!m.canSet || !m.busy.isEmpty)
                }
            }
        }
    }
    private func arrow(_ s: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button(action: go) { Image(systemName: s).font(.fixed(16, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).background(Palette.fill, in: Circle()) }
            .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private var proposals: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            HStack(spacing: 10) { title(T("Vorschläge")); CountPill(m.open.count) }
            VStack(spacing: 8) {
                ForEach(m.open) { row in
                    let p = row.item
                    let best = p.candidates?.first
                    HStack(spacing: 12) {
                        SitePhotoBadge(name: p.siteName ?? "", size: 48, mark: true)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(p.siteName ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(when(p.date, p.startTime, p.endTime)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
                            Button { Haptics.tap(); sheet = .proposal(row.run, p) } label: {
                                HStack(spacing: 6) {
                                    if let best { Avatar(name: best.name, size: 24, email: best.email); Text(firstName(best.name)) } else { Text(T("Niemand frei")) }
                                    Image(systemName: "chevron.down").font(.fixed(10, .heavy))
                                }
                                .font(.pt(15, .bold)).foregroundStyle(best == nil ? Palette.danger : Palette.ink).padding(.top, 5)
                            }
                            .buttonStyle(PressStyle())
                        }
                        Spacer(minLength: 0)
                        if let best {
                            Button { Haptics.firm(); Task { await m.decide(row.run, p, "bestaetigt", email: best.email) } } label: {
                                Group { if m.busy == p.id { ProgressView().tint(mainKey == "vorschlag-" + row.id ? Palette.pickedInk : Palette.ink) } else { Image(systemName: "checkmark").font(.fixed(18, .heavy)) } }
                                    .foregroundStyle(mainKey == "vorschlag-" + row.id ? Palette.pickedInk : Palette.ink).frame(width: 50, height: 50).background(mainKey == "vorschlag-" + row.id ? Palette.picked : Palette.fill, in: Circle())
                            }
                            .buttonStyle(PressStyle()).disabled(!m.busy.isEmpty).accessibilityLabel(T("%@ einteilen", firstName(best.name)))
                        }
                    }
                    .padding(14).cardGround().environment(\.onCard, true)
                    .transition(.asymmetric(insertion: .opacity, removal: .scale(scale: 0.94).combined(with: .opacity)))
                }
            }
        }
    }

    // MARK: Bedarf und Team

    private var needs: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            HStack { title(T("Wer wird wo gebraucht")); Spacer(); if !m.demands.isEmpty { arrow("plus", T("Bedarf anlegen")) { Haptics.tap(); sheet = .need } } }
            if m.demands.isEmpty {
                Card {
                    VStack(alignment: .leading, spacing: 16) {
                        Text(T("Sag einmal, wo wann wie viele Leute nötig sind. Danach plant sich die Woche fast von selbst.")).font(Typo.body).foregroundStyle(Palette.soft)
                        if mainKey == "ableiten" {
                            PrimaryButton(title: T("Aus Putzplänen übernehmen"), isLoading: m.busy == "ableiten") { Task { await m.derive() } }
                        } else {
                            QuietButton(title: T("Aus Putzplänen übernehmen"), isLoading: m.busy == "ableiten") { Task { await m.derive() } }
                        }
                        Button { Haptics.tap(); sheet = .need } label: { Text(T("Selbst anlegen")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 44) }.buttonStyle(PressStyle())
                    }
                }
            } else {
                VStack(spacing: 2) {
                    ForEach(m.demands) { d in
                        HStack(spacing: 14) {
                            SitePhotoBadge(name: d.siteName, size: 48, mark: true)
                            VStack(alignment: .leading, spacing: 6) {
                                Text(d.siteName).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                WeekDots(on: d.weekdays, color: SiteIconStore.shared.color(for: d.siteName))
                            }
                            Spacer(minLength: 0)
                            VStack(alignment: .trailing, spacing: 2) {
                                Text(d.startTime + "–" + d.endTime).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                                HStack(spacing: 4) { Image(systemName: "person.fill").font(.fixed(11, .bold)); Text("\(d.headcount)") }.font(Typo.small).foregroundStyle(Palette.soft).accessibilityLabel(T("%d Personen", d.headcount))
                            }
                            .fixedSize()
                        }
                        .padding(12).contentShape(Rectangle()).opacity(d.active == false ? 0.5 : 1)
                        .contextMenu { Button(role: .destructive) { Task { await m.remove(d) } } label: { Label(T("Löschen"), systemImage: "trash") } }
                    }
                    Button { Haptics.tap(); Task { await m.derive() } } label: {
                        Group { if m.busy == "ableiten" { ProgressView() } else { Text(T("Aus Putzplänen ergänzen")) } }.font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 48)
                    }
                    .buttonStyle(PressStyle()).disabled(!m.busy.isEmpty)
                }
                .padding(6).cardGround(26).environment(\.onCard, true)
            }
        }
    }

    private var team: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            title(T("Wer kann wann"))
            Card(padding: 18) {
                VStack(spacing: 20) {
                    ForEach(m.people) { p in
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 10) { Avatar(name: p.name, size: 34, email: p.email); Text(firstName(p.name)).font(Typo.strong).foregroundStyle(Palette.ink) }
                            HStack(spacing: 4) {
                                ForEach(Array((m.strips[p.email] ?? []).prefix(14).enumerated()), id: \.offset) { _, d in
                                    RoundedRectangle(cornerRadius: 6, style: .continuous).fill(tone(d.status)).frame(height: 30)
                                        .accessibilityLabel((Fmt.date(fromDayKey: d.date).map { Fmt.dayShort($0) } ?? d.date) + ", " + word(d.status))
                                }
                                if m.strips[p.email] == nil { RoundedRectangle(cornerRadius: 6).fill(Palette.fill).frame(height: 30) }
                            }
                        }
                    }
                    HStack(spacing: 14) { legend("verfuegbar"); legend("off"); legend("abwesend"); Spacer(minLength: 0) }
                    Text(T("Die nächsten 14 Tage, links ist heute.")).font(Typo.small).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
    private func tone(_ s: String) -> Color { s == "verfuegbar" ? Palette.good : s == "abwesend" ? Color(hex: 0xD4462B) : s == "off" ? Palette.ink.opacity(0.24) : Palette.fill }
    private func word(_ s: String) -> String { s == "verfuegbar" ? T("kann") : s == "abwesend" ? T("fehlt") : s == "off" ? T("kann nicht") : T("keine Angabe") }
    private func legend(_ s: String) -> some View { HStack(spacing: 6) { Circle().fill(tone(s)).frame(width: 10, height: 10); Text(word(s)) }.font(Typo.small).foregroundStyle(Palette.soft) }

    private var rulesRow: some View {
        Button { Haptics.tap(); sheet = .rules } label: {
            HStack(spacing: 14) {
                Image("i3d-einstellungen").resizable().scaledToFit().frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Regeln für die Planung")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(T("Ruhezeit, Stunden je Woche, Fehlzeiten")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            .padding(16).cardGround().environment(\.onCard, true).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

/// Mo bis So als sieben kleine Felder, gefüllt an den Tagen, die zählen.
struct WeekDots: View {
    let on: [Int]
    var color: Color = Palette.live
    static var names: [String] { [T("Mo"), T("Di"), T("Mi"), T("Do"), T("Fr"), T("Sa"), T("So")] }
    var body: some View {
        HStack(spacing: 4) {
            ForEach(0..<7, id: \.self) { i in
                Capsule().fill(on.contains(i) ? color : Palette.ink.opacity(0.1)).frame(width: 13, height: 7)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(on.sorted().compactMap { WeekDots.names.indices.contains($0) ? WeekDots.names[$0] : nil }.joined(separator: ", "))
    }
}

private struct PickRow: Identifiable { var email: String; var name: String; var why: String; var id: String { email } }

/// Eine Person für einen Einsatz wählen, die passenden zuerst, mit Grund.
private struct PeoplePick: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    let sub: String
    let list: [PickRow]
    let skip: String?
    let onSkip: () -> Void
    let onPick: (String) -> Void
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 14) {
                    SitePhotoBadge(name: title, size: 56, mark: true)
                    VStack(alignment: .leading, spacing: 1) { Text(title).font(Typo.title).foregroundStyle(Palette.ink); Text(sub).font(Typo.small).foregroundStyle(Palette.soft) }
                }
                if list.isEmpty { Text(T("Gerade ist niemand frei.")).font(Typo.body).foregroundStyle(Palette.soft) }
                VStack(spacing: 2) {
                    ForEach(list) { p in
                        Button { Haptics.firm(); onPick(p.email); dismiss() } label: {
                            HStack(spacing: 14) {
                                Avatar(name: p.name, size: 46, email: p.email, opens: false)
                                VStack(alignment: .leading, spacing: 1) { Text(p.name).font(Typo.strong).foregroundStyle(Palette.ink); if !p.why.isEmpty { Text(p.why).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) } }
                                Spacer(minLength: 0)
                            }
                            .padding(10).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                if let skip { Button { Haptics.tap(); onSkip(); dismiss() } label: { Text(skip).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()) }.buttonStyle(PressStyle()) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 30)
        }
        .sheetGround()
    }
}

/// Bedarf anlegen: Objekt, Tage, Zeit, Personen.
private struct NeedSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var m: PlanningModel
    @State private var site = ""
    @State private var days: Set<Int> = [0, 1, 2, 3, 4]
    @State private var from = Calendar.current.date(bySettingHour: 8, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var to = Calendar.current.date(bySettingHour: 12, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var count = 1
    @State private var busy = false
    @State private var failed = false

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 24) {
                Text(T("Wer wird wo gebraucht?")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(state.sites) { s in
                            let on = site == s.name
                            Button { Haptics.select(); site = s.name } label: {
                                HStack(spacing: 8) { SitePhotoBadge(name: s.name, size: 28); Text(s.name).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink) }
                                    .padding(.leading, 7).padding(.trailing, 16).frame(height: 46).background(on ? Palette.picked : Palette.fill, in: Capsule())
                            }
                            .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
                .scrollClipDisabled()
                HStack(spacing: 6) {
                    ForEach(0..<7, id: \.self) { i in
                        let on = days.contains(i)
                        Button { Haptics.select(); if on { days.remove(i) } else { days.insert(i) } } label: {
                            Text(WeekDots.names[i]).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink).frame(maxWidth: .infinity).frame(height: 48)
                                .background(on ? Palette.picked : Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                VStack(spacing: 0) {
                    DatePicker(T("Von"), selection: $from, displayedComponents: .hourAndMinute).frame(minHeight: 56)
                    DatePicker(T("Bis"), selection: $to, displayedComponents: .hourAndMinute).frame(minHeight: 56)
                    Stepper(value: $count, in: 1...20) { Text(count == 1 ? T("1 Person") : T("%d Personen", count)).contentTransition(.numericText()) }.frame(minHeight: 56)
                }
                .font(Typo.strong).foregroundStyle(Palette.ink).tint(Palette.switchOn)
                .padding(.horizontal, 18).cardGround(30).environment(\.onCard, true)
                if failed { Text(T("Prüfe Tage und Zeiten. Die Endzeit muss nach dem Anfang liegen.")).font(Typo.small).foregroundStyle(Palette.danger) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 8)
        } foot: {
            PrimaryButton(title: T("Anlegen"), isLoading: busy, isEnabled: !site.isEmpty && !days.isEmpty) { save() }
        }
        .sheetGround()
        .onAppear { if site.isEmpty { site = state.sites.first?.name ?? "" } }
    }
    private func save() {
        busy = true; failed = false
        Task {
            let ok = await m.add(["siteName": site, "startTime": Fmt.time(from), "endTime": Fmt.time(to), "headcount": count, "weekdays": days.sorted()])
            busy = false
            if ok { dismiss() } else { withAnimation(.schifta) { failed = true } }
        }
    }
}

/// Ruhezeit, Stunden je Woche und wie Fehlzeiten zählen. Speichert beim Schließen.
private struct PlanRulesSheet: View {
    private struct R: Decodable { struct P: Decodable { var restHours: Int?; var weeklyCapHours: Int?; var absenceMode: String?; var roundingDurationMinutes: Int? }; var planning: P? }
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var rest = 11
    @State private var cap = 48
    @State private var full = false
    @State private var round = 5
    @State private var ready = false
    @State private var busy = false

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 22) {
                Text(T("Regeln für die Planung")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                VStack(spacing: 0) {
                    Stepper(value: $rest, in: 0...24) { line(T("Ruhe zwischen zwei Schichten"), T("%d Stunden", rest)) }.padding(.vertical, 12)
                    Stepper(value: $cap, in: 0...80) { line(T("Höchstens je Woche"), T("%d Stunden", cap)) }.padding(.vertical, 12)
                    Toggle(isOn: $full) { line(T("Fehltage voll anrechnen"), T("Krank und Urlaub zählen wie gearbeitet")) }.padding(.vertical, 12)
                    HStack {
                        line(T("Zeiten runden"), T("Auf Minuten genau oder gröber"))
                        Spacer(minLength: 8)
                        Picker("", selection: $round) { ForEach([0, 1, 5, 10, 15], id: \.self) { n in Text(n == 0 ? T("Nein") : T("%d min", n)).tag(n) } }.labelsHidden().tint(Palette.ink)
                    }
                    .padding(.vertical, 12)
                }
                .tint(Palette.switchOn).padding(.horizontal, 18).cardGround(30).environment(\.onCard, true)
                .opacity(ready ? 1 : 0.4).disabled(!ready)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 8)
        } foot: {
            PrimaryButton(title: T("Speichern"), isLoading: busy, isEnabled: ready) { save() }
        }
        .sheetGround()
        .task {
            if let r: R = try? await state.api.get("api/admin/planning-settings") {
                rest = r.planning?.restHours ?? 11; cap = r.planning?.weeklyCapHours ?? 48
                full = r.planning?.absenceMode == "kompensieren"; round = r.planning?.roundingDurationMinutes ?? 5
                withAnimation(.schifta) { ready = true }
            }
        }
    }
    private func line(_ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 1) { Text(a).font(Typo.strong).foregroundStyle(Palette.ink); Text(b).font(Typo.small).foregroundStyle(Palette.soft) }
    }
    private func save() {
        busy = true
        Task {
            do {
                _ = try await state.api.raw("PUT", "api/admin/planning-settings", body: ["restHours": rest, "weeklyCapHours": cap, "absenceMode": full ? "kompensieren" : "reduzieren", "roundingDurationMinutes": round])
                Haptics.notify(.success); busy = false; dismiss()
            } catch { busy = false; state.notice = state.handle(error) }
        }
    }
}
